"""OTel instrumentation that never records prompt, argument, result or exception bodies."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Sequence
import hashlib
import re
from time import perf_counter
from typing import Any

from agent_framework import (
    AgentContext,
    AgentMiddleware,
    FunctionInvocationContext,
    FunctionMiddleware,
    ResponseStream,
)
from opentelemetry import metrics, trace
from opentelemetry.trace import Status, StatusCode


_NAME = re.compile(r"[A-Za-z0-9_.:/-]{1,128}\Z")


def label(value: Any) -> str:
    return value if isinstance(value, str) and _NAME.fullmatch(value) else "unknown"


class Observer:
    def __init__(self, *, tracer: Any = None, meter: Any = None) -> None:
        self.tracer = tracer or trace.get_tracer("banking.execution")
        self.meter = meter or metrics.get_meter("banking.execution")
        self.calls = self.meter.create_counter("banking.execution.calls", unit="{call}")
        self.duration = self.meter.create_histogram(
            "banking.execution.duration", unit="s"
        )
        self.events = self.meter.create_counter("banking.safety.events", unit="{event}")
        self.tokens = self.meter.create_counter("banking.ai.tokens", unit="{token}")
        self.cost = self.meter.create_counter("banking.ai.estimated_cost", unit="USD")
        self.usage_status = self.meter.create_counter(
            "banking.ai.usage", unit="{inference}"
        )
        self.input_size = self.meter.create_histogram(
            "banking.prompt.input_bytes", unit="By"
        )

    def event(self, category: str, outcome: str, count: int = 1) -> None:
        self.events.add(count, {"category": label(category), "outcome": label(outcome)})

    async def call(
        self,
        context: Any,
        call_next: Callable[[], Awaitable[None]],
        *,
        kind: str,
        name: str,
        attributes: dict[str, Any] | None = None,
        completed: Callable[[Any, str], Awaitable[None]] | None = None,
    ) -> None:
        attrs = {
            "banking.operation": kind,
            "banking.name": label(name),
            **(attributes or {}),
        }
        started = perf_counter()
        span = self.tracer.start_span(f"banking.{kind} {label(name)}", attributes=attrs)
        finished = False

        async def finish(status: str, result: Any = None) -> None:
            nonlocal finished
            if finished:
                return
            finished = True
            tags = {**attrs, "banking.outcome": status}
            span.set_attribute("banking.outcome", status)
            if status == "error":
                span.set_status(Status(StatusCode.ERROR))
            try:
                if completed is not None:
                    await completed(result, status)
            finally:
                self.calls.add(1, tags)
                self.duration.record(perf_counter() - started, tags)
                span.end()

        try:
            with trace.use_span(
                span,
                end_on_exit=False,
                record_exception=False,
                set_status_on_exception=False,
            ):
                await call_next()
        except BaseException as error:
            await finish(
                "cancelled"
                if isinstance(error, (asyncio.CancelledError, GeneratorExit))
                else "error"
            )
            raise
        source = context.result
        if not isinstance(source, ResponseStream):
            await finish("ok", source)
            return

        source.with_pull_context_manager(
            lambda: trace.use_span(
                span,
                end_on_exit=False,
                record_exception=False,
                set_status_on_exception=False,
            )
        )

        async def updates() -> Any:
            try:
                async for update in source:
                    yield update
                result = await source.get_final_response()
                await finish("ok", result)
            except BaseException as error:
                await finish(
                    "cancelled"
                    if isinstance(error, (asyncio.CancelledError, GeneratorExit))
                    else "error"
                )
                raise
            finally:
                if not finished:
                    await finish("cancelled")

        async def finalize(_updates: Sequence[Any]) -> Any:
            return await source.get_final_response()

        async def cleanup() -> None:
            try:
                await source.close()
            finally:
                if not finished:
                    await finish("cancelled")

        context.result = ResponseStream(
            updates(), finalizer=finalize
        ).with_cleanup_hook(cleanup)


observer = Observer()


class AgentObservationMiddleware(AgentMiddleware):
    async def process(
        self, context: AgentContext, call_next: Callable[[], Awaitable[None]]
    ) -> None:
        # Hash only the static source template, never runtime/customer messages.
        template = context.agent.default_options.get("instructions", "")
        version = (
            hashlib.sha256(template.encode()).hexdigest()[:16]
            if isinstance(template, str)
            else "unknown"
        )
        await observer.call(
            context,
            call_next,
            kind="agent",
            name=context.agent.name,
            attributes={"banking.prompt.version": version},
        )


class ToolObservationMiddleware(FunctionMiddleware):
    async def process(
        self,
        context: FunctionInvocationContext,
        call_next: Callable[[], Awaitable[None]],
    ) -> None:
        await observer.call(context, call_next, kind="tool", name=context.function.name)
