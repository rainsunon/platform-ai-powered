"""Gateway policy, real SDK admission, routing and durable concurrent allowances."""

import asyncio
from decimal import Decimal
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

from agent_framework import Agent, ChatContext, Content, Message, tool
import httpx
from openai import AsyncOpenAI
import pytest

from app.adapters.self_hosted_chat import WorkflowOpenAIChatClient
from app.gateways.agent import AgentGateway
from app.gateways.budget import BudgetLedger
from app.gateways.llm import LLMAdmissionMiddleware, LLMGateway
from app.gateways.mcp import MCPGateway
from app.gateways.policy import AgentPolicy, GatewayPolicy, load_policy
from app.config.settings import Settings


def test_agent_gateway_builds_only_registered_coordinator_routes() -> None:
    coordinator = SimpleNamespace(name="triage_agent")
    specialists = [SimpleNamespace(name=name) for name in AgentGateway.SPECIALISTS]
    builder = MagicMock()
    AgentGateway().build(
        coordinator, specialists, lambda _: False, builder_factory=builder
    )
    builder.return_value.with_start_agent.assert_called_once_with(coordinator)
    builder.return_value.with_start_agent.return_value.add_handoff.assert_called_once_with(
        coordinator, specialists
    )


@pytest.mark.parametrize(
    "names",
    [
        [],
        ["AccountAgent"],
        ["AccountAgent", "AccountAgent", "ServiceAgent"],
        ["AccountAgent", "TransactionHistoryAgent", "PaymentAgent"],
    ],
)
def test_agent_gateway_rejects_unregistered_or_duplicate_routes(
    names: list[str],
) -> None:
    with pytest.raises(ValueError, match="AGENT_GATEWAY_INVALID_ROUTES"):
        AgentGateway().build(
            SimpleNamespace(name="triage_agent"),
            [SimpleNamespace(name=name) for name in names],
            lambda _: False,
        )


@pytest.mark.parametrize(
    "agent,service",
    [
        ("triage_agent", "account"),
        ("AccountAgent", "transaction"),
        ("ServiceAgent", "account"),
        ("unknown", "service"),
    ],
)
def test_mcp_gateway_denies_cross_specialist_routes(agent: str, service: str) -> None:
    with pytest.raises(ValueError, match="MCP_GATEWAY_ROUTE_DENIED"):
        MCPGateway("synthetic", {}).tool_for(agent, service)


def test_mcp_gateway_scopes_tools_and_reuses_only_within_request() -> None:
    endpoints = {
        "account": "http://localhost:8070/mcp/",
        "transaction": "http://localhost:8071/mcp/",
    }
    gateway = MCPGateway("synthetic", endpoints)
    first = gateway.tool_for("AccountAgent", "account")
    assert gateway.tool_for("TransactionHistoryAgent", "account") is first
    assert gateway.tool_for("ServiceAgent", "service") is None
    assert (
        MCPGateway("synthetic", endpoints).tool_for("AccountAgent", "account")
        is not first
    )
    with pytest.raises(ValueError, match="ENDPOINT_REQUIRED"):
        MCPGateway("synthetic", {}).tool_for("AccountAgent", "account")
    with pytest.raises(ValueError, match="UNKNOWN_SERVICE"):
        MCPGateway("synthetic", {"arbitrary": "http://localhost"})


@pytest.mark.parametrize(
    "document",
    [
        "agents: {ServiceAgent: {max_tokens_per_request: 0}}",
        "agents: {ServiceAgent: {max_tokens_per_request: true}}",
        "agents: {ServiceAgent: {monthly_budget: 500}}",
        "agents: {ServiceAgent: {reservation_usd: 0.1}}",
        "agents: {ServiceAgent: {monthly_budget: .inf, reservation_usd: 0.1}}",
        "agents: {ServiceAgent: {monthly_budget: 5, reservation_usd: 0.0000001}}",
        "agents: {ServiceAgent: {provider: unsupported}}",
        "agents: {ServiceAgnet: {max_tokens_per_request: 8000}}",
        "agents: {ServiceAgent: {max_tokens_per_request: 1, max_tokens_per_request: 8000}}",
        "agents: {}\nagents: {}",
        "!!python/object/apply:os.system ['exit 0']",
        "[]",
        "",
        "version: 1",
        "x" * 65537,
    ],
)
def test_policy_rejects_invalid_or_unsafe_configuration(
    tmp_path: Path, document: str
) -> None:
    path = tmp_path / "policy.yaml"
    path.write_text(document)
    with pytest.raises(ValueError, match="GATEWAY_POLICY_INVALID"):
        load_policy(str(path))


def test_yaml_policy_loads_and_missing_files_fail_closed(tmp_path: Path) -> None:
    path = tmp_path / "policy.yaml"
    path.write_text(
        'version: 2\nagents:\n  ServiceAgent:\n    provider: self-hosted\n    model: private-model\n    monthly_budget: 500\n    reservation_usd: "0.25"\n    max_tokens_per_request: 8000\n'
    )
    policy = load_policy(str(path))
    assert policy.for_agent("ServiceAgent").monthly_budget == Decimal("500")
    assert policy.for_agent("AccountAgent").max_tokens_per_request == 8000
    with pytest.raises(ValueError, match="GATEWAY_POLICY_INVALID"):
        load_policy(str(tmp_path / "missing"))


@pytest.mark.parametrize(
    "requested,expected",
    [(None, 8000), (100, 100), (999999, 8000), (-1, 8000), (True, 8000)],
)
async def test_admission_caps_each_inference_without_mutating_caller_options(
    requested: int | None, expected: int
) -> None:
    options = {"max_tokens": requested}
    context = ChatContext(
        client=MagicMock(),
        messages=[Message(role="user", contents=[Content.from_text("Hello")])],
        options=options,
    )
    proceed = AsyncMock()
    await LLMAdmissionMiddleware("ServiceAgent", AgentPolicy(), None).process(
        context, proceed
    )
    assert context.options["max_tokens"] == expected
    assert options["max_tokens"] == requested
    proceed.assert_awaited_once()


async def test_input_limit_includes_function_schemas_and_precedes_budget_charge(
    tmp_path: Path,
) -> None:
    @tool
    def large_tool(value: str) -> str:
        """A tool with schema overhead."""
        return value

    policy = AgentPolicy(max_input_bytes=100, monthly_budget=1, reservation_usd=1)
    ledger = BudgetLedger(str(tmp_path / "budget.sqlite3"))
    context = ChatContext(
        client=MagicMock(),
        messages=[Message(role="user", contents=[Content.from_text("Hello")])],
        options={"tools": [large_tool]},
    )
    proceed = AsyncMock()
    with pytest.raises(ValueError, match="LLM_GATEWAY_INPUT_LIMIT"):
        await LLMAdmissionMiddleware("ServiceAgent", policy, ledger).process(
            context, proceed
        )
    proceed.assert_not_awaited()
    await ledger.reserve("ServiceAgent", Decimal("1"), Decimal("1"))


async def test_ledger_concurrent_reservations_restart_isolation_and_utc_rollover(
    tmp_path: Path,
) -> None:
    path = str(tmp_path / "budget.sqlite3")
    ledgers = [BudgetLedger(path) for _ in range(2)]
    outcomes = await asyncio.gather(
        *[
            ledgers[index % 2].reserve("ServiceAgent", Decimal("1"), Decimal("0.1"))
            for index in range(20)
        ],
        return_exceptions=True,
    )
    assert sum(result is None for result in outcomes) == 10
    assert sum(isinstance(result, ValueError) for result in outcomes) == 10
    restarted = BudgetLedger(path)
    with pytest.raises(ValueError, match="BUDGET_EXCEEDED"):
        await restarted.reserve("ServiceAgent", Decimal("1"), Decimal("0.1"))
    await restarted.reserve("AccountAgent", Decimal("1"), Decimal("1"))
    # Buckets are keyed by UTC month, not a rolling interval or local timezone.
    await asyncio.to_thread(
        restarted._reserve, "2000-01", "ServiceAgent", Decimal("1"), Decimal("1")
    )
    await asyncio.to_thread(
        restarted._reserve, "2000-02", "ServiceAgent", Decimal("1"), Decimal("1")
    )


async def test_failed_or_cancelled_inference_keeps_reservation_and_never_retries(
    tmp_path: Path,
) -> None:
    ledger = BudgetLedger(str(tmp_path / "budget.sqlite3"))
    middleware = LLMAdmissionMiddleware(
        "ServiceAgent", AgentPolicy(monthly_budget=1, reservation_usd=1), ledger
    )
    context = ChatContext(
        client=MagicMock(),
        messages=[Message(role="user", contents=[Content.from_text("Hello")])],
        options={},
    )
    proceed = AsyncMock(side_effect=asyncio.CancelledError)
    with pytest.raises(asyncio.CancelledError):
        await middleware.process(context, proceed)
    with pytest.raises(ValueError, match="BUDGET_EXCEEDED"):
        await middleware.process(context, proceed)
    assert proceed.await_count == 1


async def test_real_sdk_tool_followup_calls_each_pass_through_llm_gateway() -> None:
    requests = []

    @tool
    def read_balance() -> str:
        """Return a synthetic balance."""
        return "USD 12.00"

    def respond(request: httpx.Request) -> httpx.Response:
        requests.append(json.loads(request.content))
        message = {"role": "assistant", "content": "USD 12.00"}
        if len(requests) == 1:
            message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": "call-1",
                        "type": "function",
                        "function": {"name": "read_balance", "arguments": "{}"},
                    }
                ],
            }
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-synthetic",
                "object": "chat.completion",
                "created": 1,
                "model": "test-model",
                "choices": [
                    {
                        "index": 0,
                        "message": message,
                        "finish_reason": "tool_calls" if len(requests) == 1 else "stop",
                    }
                ],
            },
        )

    client = WorkflowOpenAIChatClient(
        model="test-model", base_url="http://localhost:11434/v1", api_key="synthetic"
    )
    client.client = AsyncOpenAI(
        base_url="http://localhost:11434/v1",
        api_key="synthetic",
        max_retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(respond)),
    )
    agent = Agent(
        client=client,
        name="ServiceAgent",
        tools=[read_balance],
        middleware=[
            LLMAdmissionMiddleware(
                "ServiceAgent", AgentPolicy(max_tokens_per_request=37), None
            )
        ],
    )
    try:
        result = await agent.run("Show a synthetic balance")
        assert result.text == "USD 12.00"
        assert len(requests) == 2
        assert all(
            request.get("max_completion_tokens", request.get("max_tokens")) == 37
            for request in requests
        )
    finally:
        await client.client.close()


def test_gateway_policy_overrides_env_model_selection_and_requires_budget_store() -> (
    None
):
    settings = Settings(
        _env_file=None,
        MODEL_DEPLOYMENT_NAME="shared",
        CHAT_PROVIDER="third_party",
        OPENAI_API_KEY="synthetic",
    )
    policy = GatewayPolicy(
        agents={
            "ServiceAgent": AgentPolicy(provider="self-hosted", model="private-model")
        }
    )
    gateway = LLMGateway(
        settings, policy, foundry_factory=MagicMock(), openai_factory=MagicMock()
    )
    assert gateway.route_for(
        "ServiceAgent", "environment-model", "SERVICE_MODEL_DEPLOYMENT_NAME"
    ) == ("self-hosted", "private-model")
    budget_policy = GatewayPolicy(
        agents={"ServiceAgent": AgentPolicy(monthly_budget=500, reservation_usd="0.1")}
    )
    with pytest.raises(ValueError, match="GATEWAY_BUDGET_DB_PATH"):
        LLMGateway(
            settings,
            budget_policy,
            foundry_factory=MagicMock(),
            openai_factory=MagicMock(),
        )


async def test_streaming_admission_consumes_allowance_before_sdk_dispatch(
    tmp_path: Path,
) -> None:
    captured: list[dict] = []

    def respond(request: httpx.Request) -> httpx.Response:
        captured.append(json.loads(request.content))
        chunks = [
            {
                "id": "chatcmpl-stream",
                "object": "chat.completion.chunk",
                "created": 1,
                "model": "test-model",
                "choices": [
                    {
                        "index": 0,
                        "delta": {"role": "assistant", "content": "Safe reply"},
                        "finish_reason": None,
                    }
                ],
            },
            {
                "id": "chatcmpl-stream",
                "object": "chat.completion.chunk",
                "created": 1,
                "model": "test-model",
                "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}],
            },
        ]
        body = (
            "".join(f"data: {json.dumps(chunk)}\n\n" for chunk in chunks)
            + "data: [DONE]\n\n"
        )
        return httpx.Response(
            200, text=body, headers={"content-type": "text/event-stream"}
        )

    client = WorkflowOpenAIChatClient(
        model="test-model", base_url="http://localhost:11434/v1", api_key="synthetic"
    )
    client.client = AsyncOpenAI(
        base_url="http://localhost:11434/v1",
        api_key="synthetic",
        max_retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(respond)),
    )
    ledger = BudgetLedger(str(tmp_path / "allowance.sqlite3"))
    agent = Agent(
        client=client,
        name="ServiceAgent",
        middleware=[
            LLMAdmissionMiddleware(
                "ServiceAgent",
                AgentPolicy(
                    max_tokens_per_request=23, monthly_budget=1, reservation_usd=1
                ),
                ledger,
            )
        ],
    )
    try:
        reply = await agent.run("Hello", stream=True).get_final_response()
        assert reply.text == "Safe reply"
        with pytest.raises(ValueError, match="BUDGET_EXCEEDED"):
            await agent.run("Hello again", stream=True).get_final_response()
        assert len(captured) == 1
        assert (
            captured[0].get("max_completion_tokens", captured[0].get("max_tokens"))
            == 23
        )
    finally:
        await client.client.close()


async def test_budget_ledger_failure_prevents_inference() -> None:
    ledger = MagicMock()
    ledger.reserve = AsyncMock(
        side_effect=RuntimeError("LLM_GATEWAY_BUDGET_UNAVAILABLE")
    )
    middleware = LLMAdmissionMiddleware(
        "ServiceAgent", AgentPolicy(monthly_budget=1, reservation_usd=1), ledger
    )
    proceed = AsyncMock()
    context = ChatContext(client=MagicMock(), messages=[], options={})
    with pytest.raises(RuntimeError, match="BUDGET_UNAVAILABLE"):
        await middleware.process(context, proceed)
    proceed.assert_not_awaited()


async def test_budget_ledger_initializes_safely_across_workers(tmp_path: Path) -> None:
    path = str(tmp_path / "parallel-start.sqlite3")
    ledgers = await asyncio.gather(
        *[asyncio.to_thread(BudgetLedger, path) for _ in range(8)]
    )
    outcomes = await asyncio.gather(
        *[
            ledger.reserve("ServiceAgent", Decimal("1"), Decimal("1"))
            for ledger in ledgers
        ],
        return_exceptions=True,
    )
    assert sum(result is None for result in outcomes) == 1
    assert sum(isinstance(result, ValueError) for result in outcomes) == 7


def test_all_workflow_participants_receive_llm_admission() -> None:
    from unittest.mock import patch
    from app.agents.azure_chat.hosted_workflow import build_hosted_workflow

    with patch("app.agents.azure_chat.hosted_workflow.HandoffBuilder") as builder:
        build_hosted_workflow(
            MagicMock(),
            "http://127.0.0.1:1/mcp/",
            "http://127.0.0.1:2/mcp/",
            "synthetic",
        )
    participants = builder.call_args.kwargs["participants"]
    assert len(participants) == 4
    for participant in participants:
        assert (
            sum(
                isinstance(item, LLMAdmissionMiddleware)
                for item in participant.middleware
            )
            == 1
        )
