"""Durable at-most-once dispatch; uncertain banking writes are never replayed."""

from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert

from banking_shared.ai_tables import tool_runs
from app.runtime.cache import digest


class MutationStore:
    def __init__(self, sessions) -> None:
        self.sessions = sessions

    async def execute(self, owner: str, call_id: str, call) -> dict:
        identifier = digest([owner, call_id])
        async with self.sessions.begin() as session:
            claimed = await session.scalar(insert(tool_runs).values(
                id=identifier, status="RUNNING", created_at=datetime.now(timezone.utc),
            ).on_conflict_do_nothing().returning(tool_runs.c.id))
            if not claimed:
                row = (await session.execute(select(tool_runs).where(tool_runs.c.id == identifier))).mappings().one()
                return row["result"] if row["status"] == "DONE" else {"error": "UNCERTAIN", "retry_allowed": False}
        try:
            result = await call()
        except BaseException:
            async with self.sessions.begin() as session:
                await session.execute(update(tool_runs).where(tool_runs.c.id == identifier).values(status="UNCERTAIN"))
            raise
        async with self.sessions.begin() as session:
            await session.execute(update(tool_runs).where(tool_runs.c.id == identifier).values(status="DONE", result=result))
        return result
