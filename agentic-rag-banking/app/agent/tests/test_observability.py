"""Content-free telemetry and usage estimates, exercised through real SDK streams."""

from typing import Any
from collections.abc import AsyncIterator, Iterator
import asyncio
from datetime import datetime, timezone
from decimal import Decimal
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

from agent_framework import (
    ChatContext,
    ChatResponse,
    ChatResponseUpdate,
    Content,
    Message,
    ResponseStream,
)
from opentelemetry import trace
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import InMemoryMetricReader
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
import pytest
from sqlalchemy.exc import OperationalError

from app.gateways.policy import ModelPricing
from app.observability import model, runtime
from app.observability.costs import CostLedger, estimate_usage, report


@pytest.fixture
def observed(monkeypatch: pytest.MonkeyPatch) -> Iterator[Any]:
    monkeypatch.setenv("OTEL_SDK_DISABLED", "false")
    exporter = InMemorySpanExporter()
    tracer_provider = TracerProvider()
    tracer_provider.add_span_processor(SimpleSpanProcessor(exporter))
    reader = InMemoryMetricReader()
    meter_provider = MeterProvider(metric_readers=[reader])
    recorder = runtime.Observer(
        tracer=tracer_provider.get_tracer("test"),
        meter=meter_provider.get_meter("test"),
    )
    monkeypatch.setattr(runtime, "observer", recorder)
    monkeypatch.setattr(model, "observer", recorder)
    yield recorder, exporter, reader
    meter_provider.shutdown()
    tracer_provider.shutdown()


def pricing(**overrides: Any) -> ModelPricing:
    return ModelPricing(
        version="synthetic-v1",
        input_usd_per_million="2",
        output_usd_per_million="4",
        **overrides,
    )


def points(reader: InMemoryMetricReader, name: str) -> list:
    data = reader.get_metrics_data()
    return [
        point
        for resource in data.resource_metrics
        for scope in resource.scope_metrics
        for metric in scope.metrics
        if metric.name == name
        for point in metric.data.data_points
    ]


@pytest.mark.parametrize(
    "usage,expected",
    [
        ({"input_token_count": 100, "output_token_count": 20}, "estimated"),
        ({"input_token_count": 100}, "missing_usage"),
        ({"input_token_count": -1, "output_token_count": 20}, "missing_usage"),
        ({"input_token_count": True, "output_token_count": 20}, "missing_usage"),
        (
            {
                "input_token_count": 100,
                "output_token_count": 20,
                "cache_read_input_token_count": 10,
            },
            "incomplete_cache_pricing",
        ),
        (
            {
                "input_token_count": 10,
                "output_token_count": 20,
                "cache_read_input_token_count": 30,
            },
            "invalid_usage",
        ),
        (
            {
                "input_token_count": 10,
                "output_token_count": 20,
                "cache_read_input_token_count": -1,
            },
            "invalid_usage",
        ),
    ],
)
def test_cost_estimates_never_invent_missing_usage_or_cache_prices(
    usage: dict, expected: str
) -> None:
    result = estimate_usage(usage, pricing())
    assert result.status == expected
    assert (result.estimated_usd is not None) == (expected == "estimated")


def test_cached_and_reasoning_tokens_are_not_double_charged() -> None:
    result = estimate_usage(
        {
            "input_token_count": 100,
            "output_token_count": 20,
            "cache_read_input_token_count": 30,
            "cache_creation_input_token_count": 10,
            "reasoning_output_token_count": 10,
        },
        pricing(cached_input_usd_per_million="0.5", cache_write_usd_per_million="3"),
    )
    assert result.estimated_usd == Decimal("0.000245")
    assert (
        estimate_usage(
            {"input_token_count": 10, "output_token_count": 20}, None
        ).estimated_usd
        is None
    )


async def test_durable_cost_aggregates_concurrent_calls_and_keeps_unknown_distinct(
    tmp_path: Path,
) -> None:
    path = str(tmp_path / "costs.sqlite3")
    ledgers = [CostLedger(path), CostLedger(path)]
    usage = estimate_usage(
        {"input_token_count": 100, "output_token_count": 20}, pricing()
    )
    await asyncio.gather(
        *[
            ledgers[index % 2].record(
                "AccountAgent", "self-hosted", "synthetic", "synthetic-v1", usage
            )
            for index in range(12)
        ]
    )
    await ledgers[0].record(
        "AccountAgent",
        "self-hosted",
        "synthetic",
        "synthetic-v1",
        estimate_usage(None, pricing()),
    )
    rows = report(path, datetime.now(timezone.utc).strftime("%Y-%m"))
    known = next(row for row in rows if row["status"] == "estimated")
    assert known["calls"] == 12 and known["input_tokens"] == 1200
    assert Decimal(known["estimated_usd"]) == Decimal("0.00336")
    assert (
        next(row for row in rows if row["status"] == "missing_usage")["estimated_usd"]
        is None
    )
    assert not any(
        key in json.dumps(rows)
        for key in ("customer_id", "prompt", "arguments", "response")
    )


def test_cost_reporting_is_read_only_and_does_not_create_missing_database(
    tmp_path: Path,
) -> None:
    path = tmp_path / "missing.sqlite3"
    with pytest.raises(OperationalError):
        report(str(path), "2026-12")
    assert not path.exists()


async def test_exception_messages_are_never_exported(observed: Any) -> None:
    recorder, exporter, reader = observed
    context = SimpleNamespace(result=None)
    secret = "person@example.com secret-do-not-export"
    with pytest.raises(RuntimeError):
        await recorder.call(
            context,
            AsyncMock(side_effect=RuntimeError(secret)),
            kind="tool",
            name="getAccountDetails",
        )
    spans = exporter.get_finished_spans()
    assert len(spans) == 1
    assert spans[0].attributes["banking.outcome"] == "error"
    assert not spans[0].events
    assert secret not in str(spans[0].attributes) and secret not in str(spans[0].status)
    assert sum(point.value for point in points(reader, "banking.execution.calls")) == 1


@pytest.mark.parametrize("stream", [False, True])
async def test_usage_is_recorded_once_including_stream_finalization(
    observed: Any, tmp_path: Path, stream: bool
) -> None:
    _, exporter, reader = observed
    final = ChatResponse(
        messages=[
            Message(role="assistant", contents=[Content.from_text("Safe reply")])
        ],
        usage_details={"input_token_count": 100, "output_token_count": 20},
    )

    async def updates() -> AsyncIterator[ChatResponseUpdate]:
        yield ChatResponseUpdate(
            role="assistant", contents=[Content.from_text("Safe reply")]
        )

    context = ChatContext(
        client=MagicMock(),
        messages=[],
        options={},
        stream=stream,
        result=ResponseStream(updates(), finalizer=lambda _: final)
        if stream
        else final,
    )
    ledger = CostLedger(str(tmp_path / "costs.sqlite3"))
    middleware = model.ModelObservationMiddleware(
        "AccountAgent",
        provider="self-hosted",
        model="synthetic",
        pricing=pricing(),
        ledger=ledger,
    )
    previous = trace.get_current_span()
    await middleware.process(context, AsyncMock())
    if stream:
        assert await context.result.get_final_response() is final
        assert await context.result.get_final_response() is final
    assert trace.get_current_span() is previous
    assert len(exporter.get_finished_spans()) == 1
    assert sum(
        point.value for point in points(reader, "banking.ai.estimated_cost")
    ) == pytest.approx(0.00028)
    assert (
        sum(
            point.value
            for point in points(reader, "banking.ai.tokens")
            if point.attributes["gen_ai.token.type"] == "input"
        )
        == 100
    )
    assert (
        report(
            str(tmp_path / "costs.sqlite3"),
            datetime.now(timezone.utc).strftime("%Y-%m"),
        )[0]["calls"]
        == 1
    )


async def test_unconsumed_stream_close_ends_trace_and_marks_usage_incomplete(
    observed: Any,
) -> None:
    _, exporter, reader = observed

    async def updates() -> AsyncIterator[ChatResponseUpdate]:
        yield ChatResponseUpdate(
            role="assistant", contents=[Content.from_text("Secret body never exported")]
        )

    context = ChatContext(
        client=MagicMock(),
        messages=[],
        options={},
        stream=True,
        result=ResponseStream(updates(), finalizer=lambda _: ChatResponse()),
    )
    await model.ModelObservationMiddleware("AccountAgent").process(context, AsyncMock())
    await context.result.close()
    assert len(exporter.get_finished_spans()) == 1
    assert exporter.get_finished_spans()[0].attributes["banking.outcome"] == "cancelled"
    assert (
        points(reader, "banking.ai.usage")[0].attributes["banking.cost.status"]
        == "incomplete"
    )


async def test_interrupted_stream_never_becomes_zero_cost_success(
    observed: Any,
) -> None:
    _, exporter, reader = observed

    async def updates() -> AsyncIterator[ChatResponseUpdate]:
        yield ChatResponseUpdate(
            role="assistant", contents=[Content.from_text("Safe partial")]
        )
        raise RuntimeError("private exception body")

    context = ChatContext(
        client=MagicMock(),
        messages=[],
        options={},
        stream=True,
        result=ResponseStream(updates(), finalizer=lambda _: ChatResponse()),
    )
    await model.ModelObservationMiddleware("AccountAgent", pricing=pricing()).process(
        context, AsyncMock()
    )
    with pytest.raises(RuntimeError):
        await context.result.get_final_response()
    assert len(exporter.get_finished_spans()) == 1
    assert not exporter.get_finished_spans()[0].events
    assert points(reader, "banking.ai.estimated_cost") == []
    assert (
        points(reader, "banking.ai.usage")[0].attributes["banking.cost.status"]
        == "incomplete"
    )


async def test_real_sdk_correlates_agent_model_tool_calls_and_restores_memory(
    observed: Any, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    from agent_framework import Agent, AgentSession, tool
    import httpx
    from openai import AsyncOpenAI
    from app.adapters.self_hosted_chat import WorkflowOpenAIChatClient
    from app.context import session_memory
    from app.context.session_memory import SessionMemoryProvider
    from app.guardrails.execution import FunctionSafetyMiddleware
    from app.gateways.llm import LLMAdmissionMiddleware
    from app.gateways.policy import AgentPolicy

    recorder, exporter, reader = observed
    monkeypatch.setattr(
        session_memory,
        "get_internal_principal",
        lambda _: SimpleNamespace(sub="synthetic", customer_id="customer-one"),
    )
    monkeypatch.setattr(session_memory, "observer", recorder)
    calls: list[dict] = []

    @tool
    def getAccountDetails(product_number: str) -> str:
        """Return a synthetic authorized account observation."""
        return "USD 12.00"

    def respond(request: httpx.Request) -> httpx.Response:
        calls.append(json.loads(request.content))
        message = {"role": "assistant", "content": "USD 12.00"}
        if len(calls) == 1:
            message = {
                "role": "assistant",
                "content": None,
                "tool_calls": [
                    {
                        "id": "call-1",
                        "type": "function",
                        "function": {
                            "name": "getAccountDetails",
                            "arguments": '{"product_number":"synthetic"}',
                        },
                    }
                ],
            }
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-synthetic",
                "object": "chat.completion",
                "created": 1,
                "model": "synthetic",
                "choices": [
                    {
                        "index": 0,
                        "message": message,
                        "finish_reason": "tool_calls" if len(calls) == 1 else "stop",
                    }
                ],
                "usage": {
                    "prompt_tokens": 100,
                    "completion_tokens": 20,
                    "total_tokens": 120,
                },
            },
        )

    client = WorkflowOpenAIChatClient(
        model="synthetic", base_url="http://localhost:11434/v1", api_key="synthetic"
    )
    client.client = AsyncOpenAI(
        base_url="http://localhost:11434/v1",
        api_key="synthetic",
        max_retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(respond)),
    )
    ledger = CostLedger(str(tmp_path / "costs.sqlite3"))
    model_observer = model.ModelObservationMiddleware(
        "AccountAgent",
        provider="self-hosted",
        model="synthetic",
        pricing=pricing(),
        ledger=ledger,
    )
    agent = Agent(
        client=client,
        name="AccountAgent",
        instructions="Synthetic balance inquiry",
        tools=[getAccountDetails],
        context_providers=[SessionMemoryProvider("synthetic-secret")],
        middleware=[
            runtime.AgentObservationMiddleware(),
            runtime.ToolObservationMiddleware(),
            FunctionSafetyMiddleware("AccountAgent"),
            LLMAdmissionMiddleware(
                "AccountAgent",
                AgentPolicy(pricing=pricing()),
                None,
                observation=model_observer,
            ),
        ],
    )
    session = AgentSession()
    try:
        assert (
            await agent.run("Show a synthetic balance", session=session)
        ).text == "USD 12.00"
        restored = AgentSession.from_dict(json.loads(json.dumps(session.to_dict())))
        assert (
            await agent.run("Continue the inquiry", session=restored)
        ).text == "USD 12.00"
        assert any(
            "Historical conversation notes" in json.dumps(request["messages"])
            for request in calls[2:]
        )
        spans = exporter.get_finished_spans()
        kinds = [span.attributes["banking.operation"] for span in spans]
        assert (
            kinds.count("agent") == 2
            and kinds.count("model") == 3
            and kinds.count("tool") == 1
        )
        first_agent = next(
            span for span in spans if span.attributes["banking.operation"] == "agent"
        )
        assert all(
            span.context.trace_id == first_agent.context.trace_id
            for span in spans
            if span.attributes["banking.operation"] == "tool"
        )
        assert sum(
            point.value for point in points(reader, "banking.ai.estimated_cost")
        ) == pytest.approx(0.00084)
        assert (
            report(
                str(tmp_path / "costs.sqlite3"),
                datetime.now(timezone.utc).strftime("%Y-%m"),
            )[0]["calls"]
            == 3
        )
    finally:
        await client.client.close()
