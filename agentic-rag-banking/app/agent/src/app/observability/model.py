"""Per-inference usage/cost observation, finalized once after streaming completes."""

from collections.abc import Awaitable, Callable
from dataclasses import replace
from typing import Any

from agent_framework import ChatContext, ChatMiddleware
from sqlalchemy.exc import SQLAlchemyError

from app.gateways.policy import ModelPricing
from app.observability.costs import CostLedger, estimate_usage
from app.observability.runtime import label, observer


class ModelObservationMiddleware(ChatMiddleware):
    def __init__(
        self,
        agent: str,
        *,
        provider: str = "unknown",
        model: str = "unknown",
        pricing: ModelPricing | None = None,
        ledger: CostLedger | None = None,
    ) -> None:
        self._agent, self._provider, self._model = agent, label(provider), label(model)
        self._pricing, self._ledger = pricing, ledger

    async def process(
        self, context: ChatContext, call_next: Callable[[], Awaitable[None]]
    ) -> None:
        tags = {
            "banking.agent": self._agent,
            "gen_ai.provider.name": self._provider,
            "gen_ai.request.model": self._model,
        }

        async def completed(result: Any, status: str) -> None:
            usage = estimate_usage(
                getattr(result, "usage_details", None), self._pricing
            )
            if status != "ok":
                usage = replace(usage, status="incomplete", estimated_usd=None)
            outcome = usage.status
            observer.usage_status.add(1, {**tags, "banking.cost.status": outcome})
            for direction, count in (
                ("input", usage.input_tokens),
                ("output", usage.output_tokens),
                ("cached_input", usage.cached_tokens),
            ):
                if count is not None:
                    observer.tokens.add(count, {**tags, "gen_ai.token.type": direction})
            if usage.estimated_usd is not None:
                observer.cost.add(
                    float(usage.estimated_usd),
                    {**tags, "banking.pricing.version": self._pricing.version},
                )
            if self._ledger is not None:
                try:
                    await self._ledger.record(
                        self._agent,
                        self._provider,
                        self._model,
                        self._pricing.version if self._pricing else "unpriced",
                        usage,
                    )
                except (SQLAlchemyError, OSError, OverflowError):
                    # A failed audit write must not replay or discard an already-completed inference.
                    observer.event("cost_persistence", "unavailable")

        await observer.call(
            context,
            call_next,
            kind="model",
            name=self._agent,
            attributes=tags,
            completed=completed,
        )
