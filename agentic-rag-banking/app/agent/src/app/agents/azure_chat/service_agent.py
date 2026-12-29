import logging

from agent_framework import Agent, BaseChatClient, MCPStreamableHTTPTool, ChatMiddleware
from mcp import Client

from app.agents.azure_chat.guardrails import BANKING_GUARDRAILS
from app.adapters.runtime_tools import build_mcp_tool, SERVICE_TOOLS
from app.adapters.tool_error_middleware import OwnershipErrorMiddleware
from app.adapters.refusal_locale_middleware import RefusalLocaleMiddleware
from app.adapters.toolbox_consent_middleware import (
    ToolboxCallConsentMiddleware,
    ToolboxConsentMiddleware,
)
from app.context.user_profile_provider import UserProfileProvider
from app.guardrails.pii_output_middleware import PIIOutputGuardrailMiddleware
from app.guardrails.model_input import ModelInputPrivacyMiddleware
from app.guardrails.execution import execution_middlewares
from app.context.session_memory import configured_memory_providers


logger = logging.getLogger(__name__)


class ServiceAgent:
    instructions = (
        BANKING_GUARDRAILS
        + """
    Help with statement, address change, cheque book and KYC service inquiries.
    Call the relevant read-only service tool to check integration availability.
    Direct customers to /service-requests for protected forms and explicit approval.
    MCP tools cannot submit actions. A chat message, model tool call, or generic tool approval
    does not approve a bank mutation. Only the protected form's exact consent can submit it.
    AWAITING_CONSENT is not submission; ACCEPTED is pending bank processing;
    only COMPLETED with a verified bank receipt confirms completion.
    EXECUTING or UNCERTAIN must be reconciled with the bank, never retried automatically.
    If tools report an unconfigured or unavailable integration, never claim a request was submitted, queued, processed or scheduled, or invent a reference or date.
    Never infer success from a tool name or HTTP success: report only recorded tool outcomes.
    Any bank-side mutation requires explicit customer consent to the exact operation and
    the integration's own verification controls; MCP access consent alone is insufficient.
    Explain returned guidance in the authenticated locale without changing its
    meaning. Preserve machine-readable structured availability codes exactly.
    Never collect addresses, phone numbers, identity documents or credentials
    in chat. Direct customers to the bank's official secure channels.
    Do not create a support case, dispute or any persisted record as a substitute for these operations.
    """
    )
    name = "ServiceAgent"
    description = "This agent handles banking service requests such as statements, address changes, cheque books and KYC updates."

    def __init__(
        self,
        azure_chat_client: BaseChatClient,
        service_mcp_server_url: str | None,
        internal_identity_secret: str,
        *,
        service_mcp_client: Client | None = None,
        service_tool: MCPStreamableHTTPTool | None = None,
        llm_middleware: ChatMiddleware | None = None,
    ) -> None:
        self.llm_middleware = llm_middleware
        self.azure_chat_client = azure_chat_client
        self.service_mcp_server_url = service_mcp_server_url
        self.internal_identity_secret = internal_identity_secret
        self.service_mcp_client = service_mcp_client
        self.service_tool = service_tool

    def build_af_agent(self) -> Agent:

        logger.info("Building request scoped service agent run ")

        service_mcp_server = None
        if self.service_tool is not None:
            service_mcp_server = self.service_tool
        elif self.service_mcp_server_url:
            logger.info("Initializing Service MCP server tools for ServiceAgent ")
            service_mcp_server = build_mcp_tool(
                "Service MCP server client",
                self.service_mcp_server_url,
                self.internal_identity_secret,
                self.service_mcp_client,
                allowed_tools=SERVICE_TOOLS,
            )

        tools = [] if service_mcp_server is None else [service_mcp_server]
        consent_middlewares = (
            [ToolboxConsentMiddleware([service_mcp_server])]
            if service_mcp_server is not None
            else []
        )

        return Agent(
            client=self.azure_chat_client,
            instructions=ServiceAgent.instructions.strip(),
            name=ServiceAgent.name,
            require_per_service_call_history_persistence=True,
            tools=tools,
            middleware=[
                *consent_middlewares,
                ToolboxCallConsentMiddleware(),
                    *execution_middlewares("ServiceAgent", self.internal_identity_secret),
                OwnershipErrorMiddleware(),
                RefusalLocaleMiddleware(self.internal_identity_secret),
                PIIOutputGuardrailMiddleware(),
                ModelInputPrivacyMiddleware(),
                *([self.llm_middleware] if self.llm_middleware is not None else []),
            ],
            context_providers=[UserProfileProvider(self.internal_identity_secret),
                    *configured_memory_providers(self.internal_identity_secret)],
        )
