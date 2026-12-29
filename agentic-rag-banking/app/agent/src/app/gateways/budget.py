"""Durable USD allocation counters, separate from operational banking persistence.

The configured per-call reservation is an allocation, not a provider cost estimate.
All workers enforcing one allowance must use the same persistent ledger file.
"""

import asyncio
from datetime import datetime, timezone
from decimal import Decimal
import os
from pathlib import Path

from sqlalchemy import Integer, String, URL, create_engine, update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.schema import CreateTable


class _LedgerBase(DeclarativeBase):
    pass


class _Allocation(_LedgerBase):
    __tablename__ = "allocations"

    month: Mapped[str] = mapped_column(String, primary_key=True)
    agent: Mapped[str] = mapped_column(String, primary_key=True)
    micros: Mapped[int] = mapped_column(Integer, nullable=False)


class BudgetLedger:
    def __init__(self, path: str) -> None:
        if not path.strip() or path == ":memory:":
            raise ValueError("GATEWAY_BUDGET_REQUIRES_PERSISTENT_PATH")
        ledger_path = Path(path).resolve()
        ledger_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        descriptor = os.open(ledger_path, os.O_CREAT | os.O_WRONLY, 0o600)
        os.close(descriptor)
        self._engine = create_engine(
            URL.create("sqlite", database=str(ledger_path)),
            connect_args={"timeout": 5},
        )
        with self._engine.begin() as connection:
            connection.execute(CreateTable(_Allocation.__table__, if_not_exists=True))

    async def reserve(self, agent: str, budget: Decimal, amount: Decimal) -> None:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        await asyncio.to_thread(self._reserve, month, agent, budget, amount)

    def _reserve(
        self, month: str, agent: str, budget: Decimal, amount: Decimal
    ) -> None:
        limit = int(budget * 1000000)
        charge = int(amount * 1000000)
        if limit < 0 or charge <= 0:
            raise ValueError("GATEWAY_BUDGET_INVALID_ALLOCATION")
        try:
            with Session(self._engine) as session, session.begin():
                session.execute(
                    insert(_Allocation)
                    .values(
                        month=month,
                        agent=agent,
                        micros=0,
                    )
                    .on_conflict_do_nothing()
                )
                result = session.execute(
                    update(_Allocation)
                    .where(
                        _Allocation.month == month,
                        _Allocation.agent == agent,
                        _Allocation.micros <= limit - charge,
                    )
                    .values(micros=_Allocation.micros + charge)
                )
                if result.rowcount != 1:
                    raise ValueError("LLM_GATEWAY_BUDGET_EXCEEDED")
        except SQLAlchemyError:
            raise RuntimeError("LLM_GATEWAY_BUDGET_UNAVAILABLE") from None
