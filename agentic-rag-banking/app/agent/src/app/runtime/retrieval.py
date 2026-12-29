"""Join owned customer rows with pgvector similarity results in one query."""

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import async_sessionmaker

from banking_shared.ai_tables import documents
from banking_shared.models import Customer
from banking_shared.privacy import redact_user_text
from app.runtime.models import Models


class Retrieval:
    def __init__(self, sessions: async_sessionmaker, models: Models) -> None:
        self.sessions, self.models = sessions, models

    async def add(self, customer_id: str, source: str, content: str) -> str:
        content = redact_user_text(content)
        vector = await self.models.embed(content)
        identifier = str(uuid4())
        async with self.sessions.begin() as session:
            exists = await session.scalar(select(Customer.customer_id).where(Customer.customer_id == customer_id))
            if not exists:
                raise PermissionError("Customer unavailable")
            await session.execute(insert(documents).values(
                id=identifier, customer_id=customer_id, source=source,
                content=content, embedding=vector, created_at=datetime.now(timezone.utc),
            ))
        return identifier

    async def search(self, customer_id: str, query: str, limit: int = 5) -> list[dict]:
        vector = await self.models.embed(redact_user_text(query))
        distance = documents.c.embedding.cosine_distance(vector)
        statement = (
            select(documents.c.id, documents.c.source, documents.c.content, distance.label("distance"))
            .join(Customer, Customer.customer_id == documents.c.customer_id)
            .where(Customer.customer_id == customer_id)
            .order_by(distance).limit(min(max(limit, 1), 10))
        )
        async with self.sessions() as session:
            return [dict(row) for row in (await session.execute(statement)).mappings()]
