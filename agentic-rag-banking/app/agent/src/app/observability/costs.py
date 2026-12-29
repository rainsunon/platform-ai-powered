"""Usage-based cost estimates and optional durable monthly aggregates, without content."""

from __future__ import annotations

import argparse
import asyncio
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
import json
import os
from pathlib import Path
from typing import Any

from sqlalchemy import Integer, String, URL, create_engine, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.schema import CreateTable

from app.gateways.policy import ModelPricing


@dataclass(frozen=True)
class UsageCost:
    input_tokens: int | None
    output_tokens: int | None
    cached_tokens: int
    cache_write_tokens: int
    estimated_usd: Decimal | None
    status: str


def estimate_usage(
    usage: dict[str, Any] | None, pricing: ModelPricing | None
) -> UsageCost:
    usage = usage or {}

    def tokens(key: str) -> int | None:
        value = usage.get(key)
        return value if type(value) is int and 0 <= value <= 1000000000 else None

    input_count, output_count = (
        tokens("input_token_count"),
        tokens("output_token_count"),
    )
    cached, written = (
        tokens("cache_read_input_token_count") or 0,
        tokens("cache_creation_input_token_count") or 0,
    )
    cost = None
    status = "unpriced"
    if input_count is None or output_count is None:
        status = "missing_usage"
    elif any(
        key in usage and usage[key] is not None and tokens(key) is None
        for key in ("cache_read_input_token_count", "cache_creation_input_token_count")
    ):
        status = "invalid_usage"
    elif cached + written > input_count:
        status = "invalid_usage"
    elif pricing is not None:
        if (cached and pricing.cached_input_usd_per_million is None) or (
            written and pricing.cache_write_usd_per_million is None
        ):
            status = "incomplete_cache_pricing"
        else:
            cost = (
                Decimal(input_count - cached - written) * pricing.input_usd_per_million
                + Decimal(output_count) * pricing.output_usd_per_million
                + Decimal(cached) * (pricing.cached_input_usd_per_million or Decimal(0))
                + Decimal(written) * (pricing.cache_write_usd_per_million or Decimal(0))
            ) / Decimal(1000000)
            status = "estimated"
    return UsageCost(input_count, output_count, cached, written, cost, status)


class _CostBase(DeclarativeBase):
    pass


class _MonthlyCost(_CostBase):
    __tablename__ = "ai_monthly_usage"
    month: Mapped[str] = mapped_column(String, primary_key=True)
    agent: Mapped[str] = mapped_column(String, primary_key=True)
    provider: Mapped[str] = mapped_column(String, primary_key=True)
    model: Mapped[str] = mapped_column(String, primary_key=True)
    pricing_version: Mapped[str] = mapped_column(String, primary_key=True)
    status: Mapped[str] = mapped_column(String, primary_key=True)
    calls: Mapped[int] = mapped_column(Integer)
    input_tokens: Mapped[int] = mapped_column(Integer)
    output_tokens: Mapped[int] = mapped_column(Integer)
    cached_tokens: Mapped[int] = mapped_column(Integer)
    cost_nanos: Mapped[int] = mapped_column(Integer)


class CostLedger:
    def __init__(self, path: str) -> None:
        if not path.strip() or path == ":memory:":
            raise ValueError("AI_COST_REQUIRES_PERSISTENT_PATH")
        target = Path(path).resolve()
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        descriptor = os.open(target, os.O_CREAT | os.O_WRONLY, 0o600)
        os.close(descriptor)
        self._engine = create_engine(
            URL.create("sqlite", database=str(target)), connect_args={"timeout": 5}
        )
        with self._engine.begin() as connection:
            connection.execute(CreateTable(_MonthlyCost.__table__, if_not_exists=True))

    async def record(
        self,
        agent: str,
        provider: str,
        model: str,
        pricing_version: str,
        usage: UsageCost,
    ) -> None:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        await asyncio.to_thread(
            self._record, month, agent, provider, model, pricing_version, usage
        )

    def _record(
        self,
        month: str,
        agent: str,
        provider: str,
        model: str,
        version: str,
        usage: UsageCost,
    ) -> None:
        nanos = (
            int(
                (usage.estimated_usd * 1000000000).quantize(
                    Decimal(1), rounding=ROUND_HALF_UP
                )
            )
            if usage.estimated_usd is not None
            else 0
        )
        statement = insert(_MonthlyCost).values(
            month=month,
            agent=agent,
            provider=provider,
            model=model,
            pricing_version=version,
            status=usage.status,
            calls=1,
            input_tokens=usage.input_tokens or 0,
            output_tokens=usage.output_tokens or 0,
            cached_tokens=usage.cached_tokens,
            cost_nanos=nanos,
        )
        with Session(self._engine) as session, session.begin():
            session.execute(
                statement.on_conflict_do_update(
                    index_elements=[
                        "month",
                        "agent",
                        "provider",
                        "model",
                        "pricing_version",
                        "status",
                    ],
                    set_={
                        key: getattr(_MonthlyCost, key)
                        + getattr(statement.excluded, key)
                        for key in (
                            "calls",
                            "input_tokens",
                            "output_tokens",
                            "cached_tokens",
                            "cost_nanos",
                        )
                    },
                )
            )


def report(path: str, month: str) -> list[dict[str, Any]]:
    target = Path(path).resolve()
    engine = create_engine(
        URL.create(
            "sqlite", database=target.as_uri(), query={"mode": "ro", "uri": "true"}
        )
    )
    try:
        with Session(engine) as session:
            rows = session.scalars(
                select(_MonthlyCost)
                .where(_MonthlyCost.month == month)
                .order_by(
                    _MonthlyCost.agent,
                    _MonthlyCost.provider,
                    _MonthlyCost.model,
                    _MonthlyCost.pricing_version,
                    _MonthlyCost.status,
                )
            )
            return [
                {
                    "month": row.month,
                    "agent": row.agent,
                    "provider": row.provider,
                    "model": row.model,
                    "pricing_version": row.pricing_version,
                    "status": row.status,
                    "calls": row.calls,
                    "input_tokens": row.input_tokens,
                    "output_tokens": row.output_tokens,
                    "cached_tokens": row.cached_tokens,
                    "estimated_usd": str(Decimal(row.cost_nanos) / 1000000000)
                    if row.status == "estimated"
                    else None,
                }
                for row in rows
            ]
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Read content-free AI cost aggregates (never creates a database)."
    )
    parser.add_argument("--database", required=True)
    parser.add_argument("--month", default=datetime.now(timezone.utc).strftime("%Y-%m"))
    arguments = parser.parse_args()
    print(json.dumps(report(arguments.database, arguments.month), indent=2))


if __name__ == "__main__":
    main()
