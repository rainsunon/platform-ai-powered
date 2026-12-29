"""Account, transaction and service workflow for the Foundry Responses host."""

from collections.abc import Sequence

from agent_framework import (
    Agent,
    BaseChatClient,
    Message,
    Workflow,
    MCPStreamableHTTPTool,
    ChatMiddleware,
)
from mcp import Client

from app.agents.azure_chat.account_agent import AccountAgent
from app.agents.azure_chat.guardrails import BANKING_GUARDRAILS
from app.agents.azure_chat.service_agent import ServiceAgent
from app.agents.azure_chat.transaction_agent import TransactionHistoryAgent
from app.adapters.checkpointed_handoff import (
    CheckpointedHandoffBuilder as HandoffBuilder,
)
from app.adapters.handoff_middleware import HandoffNarrationMiddleware
from app.adapters.no_history_provider import NoHistoryProvider
from app.adapters.refusal_locale_middleware import RefusalLocaleMiddleware
from app.context.user_profile_provider import UserProfileProvider
from app.guardrails.pii_output_middleware import PIIOutputGuardrailMiddleware
from app.guardrails.model_input import ModelInputPrivacyMiddleware
from app.gateways.agent import AgentGateway
from app.gateways.mcp import MCPGateway
from app.gateways.llm import LLMAdmissionMiddleware
from app.gateways.policy import AgentPolicy
from app.guardrails.execution import execution_middlewares
from app.context.session_memory import configured_memory_providers


TRIAGE_INSTRUCTIONS = (
    BANKING_GUARDRAILS
    + """
You are a banking customer support agent triaging requests about bank accounts,
transactions and banking service operations.
Evaluate the whole conversation and hand off to AccountAgent,
TransactionHistoryAgent or ServiceAgent when the request belongs to one of
those areas.

# Triage rules
- For account information such as balances, cards, and beneficiaries, call
  handoff_to_AccountAgent.
- For banking movements, transaction history, transaction disputes, support-case lists,
  case status, timelines, and follow-up questions about a dispute, call
  handoff_to_TransactionHistoryAgent. Statement requests also belong to TransactionHistoryAgent.
- For banking service requests such as change of address, cheque book requests
  and KYC updates, call handoff_to_ServiceAgent.
- ServiceAgent retains compatibility for statement requests, change of address,
  cheque book requests and KYC updates; prefer TransactionHistoryAgent for statements.
- When routing, call the handoff tool without a transfer announcement or other text.
- For payment initiation, invoice processing, or any unrelated request, explain that this
  assistant cannot help with that request.
"""
)


def _has_completed_agent_response(conversation: Sequence[Message]) -> bool:
    if not conversation:
        return False

    message = conversation[-1]
    if message.role != "assistant":
        return False
    # A consent challenge ends the turn; the client resumes it with a new request.
    if any(content.type == "oauth_consent_request" for content in message.contents):
        return True
    return any(
        content.type == "text" and content.text and content.text.strip()
        for content in message.contents
    ) and not any(content.type == "function_call" for content in message.contents)


def build_hosted_workflow(
    chat_client: BaseChatClient,
    account_mcp_server_url: str,
    transaction_mcp_server_url: str,
    internal_identity_secret: str,
    *,
    account_chat_client: BaseChatClient | None = None,
    transaction_chat_client: BaseChatClient | None = None,
    service_chat_client: BaseChatClient | None = None,
    account_mcp_client: Client | None = None,
    transaction_mcp_client: Client | None = None,
    service_mcp_client: Client | None = None,
    account_tool: MCPStreamableHTTPTool | None = None,
    transaction_tool: MCPStreamableHTTPTool | None = None,
    service_tool: MCPStreamableHTTPTool | None = None,
    service_mcp_server_url: str | None = None,
    llm_middlewares: dict[str, ChatMiddleware] | None = None,
) -> Workflow:
    """Build the workflow with checkpoints owned by the Responses hosting runtime."""
    middlewares = {
        name: LLMAdmissionMiddleware(name, AgentPolicy(), None)
        for name in (
            "triage_agent",
            "AccountAgent",
            "TransactionHistoryAgent",
            "ServiceAgent",
        )
    }
    middlewares.update(llm_middlewares or {})
    mcp_gateway = MCPGateway(
        internal_identity_secret,
        {
            "account": account_mcp_server_url,
            "transaction": transaction_mcp_server_url,
            "service": service_mcp_server_url,
        },
        tools={
            name: tool
            for name, tool in (
                ("account", account_tool),
                ("transaction", transaction_tool),
                ("service", service_tool),
            )
            if tool is not None
        },
        sessions={
            name: session
            for name, session in (
                ("account", account_mcp_client),
                ("transaction", transaction_mcp_client),
                ("service", service_mcp_client),
            )
            if session is not None
        },
    )
    account_tool = mcp_gateway.tool_for("AccountAgent", "account")
    transaction_account_tool = mcp_gateway.tool_for(
        "TransactionHistoryAgent", "account"
    )
    transaction_tool = mcp_gateway.tool_for("TransactionHistoryAgent", "transaction")
    service_tool = mcp_gateway.tool_for("ServiceAgent", "service")
    triage_agent = Agent(
        client=chat_client,
        instructions=TRIAGE_INSTRUCTIONS.strip(),
        name="triage_agent",
        description="Routes banking requests to the account, transaction or service specialist.",
        require_per_service_call_history_persistence=True,
        context_providers=[
            NoHistoryProvider(),
            UserProfileProvider(internal_identity_secret),
            *configured_memory_providers(internal_identity_secret),
        ],
        middleware=[
            *execution_middlewares("triage_agent", internal_identity_secret),
            HandoffNarrationMiddleware(),
            RefusalLocaleMiddleware(internal_identity_secret),
            PIIOutputGuardrailMiddleware(),
            ModelInputPrivacyMiddleware(),
            *([middlewares["triage_agent"]] if "triage_agent" in middlewares else []),
        ],
    )
    account_agent = AccountAgent(
        account_chat_client if account_chat_client is not None else chat_client,
        account_mcp_server_url,
        internal_identity_secret,
        account_mcp_client=account_mcp_client,
        account_tool=account_tool,
        llm_middleware=middlewares.get("AccountAgent"),
    ).build_af_agent()
    transaction_agent = TransactionHistoryAgent(
        transaction_chat_client if transaction_chat_client is not None else chat_client,
        account_mcp_server_url,
        transaction_mcp_server_url,
        internal_identity_secret,
        account_mcp_client=account_mcp_client,
        transaction_mcp_client=transaction_mcp_client,
        account_tool=transaction_account_tool,
        transaction_tool=transaction_tool,
        llm_middleware=middlewares.get("TransactionHistoryAgent"),
    ).build_af_agent()
    service_agent = ServiceAgent(
        service_chat_client if service_chat_client is not None else chat_client,
        service_mcp_server_url,
        internal_identity_secret,
        service_mcp_client=service_mcp_client,
        service_tool=service_tool,
        llm_middleware=middlewares.get("ServiceAgent"),
    ).build_af_agent()

    return AgentGateway().build(
        triage_agent,
        [account_agent, transaction_agent, service_agent],
        _has_completed_agent_response,
        builder_factory=HandoffBuilder,
    )
