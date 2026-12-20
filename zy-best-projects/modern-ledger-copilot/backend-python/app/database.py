"""Async SQLAlchemy engine, session factory, and schema bootstrap.

The DDL in ``schema.sql`` is shared verbatim with the Java backend, so both
services can point at the same PostgreSQL 17 database.
"""

from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from .config import settings

engine = create_async_engine(
    settings.database_url,
    echo=False,
    pool_size=20,
    max_overflow=0,
    pool_pre_ping=True,
)

session_factory = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

SCHEMA_PATH = Path(__file__).resolve().parent.parent / "schema.sql"


async def init_db() -> None:
    """Create tables/indexes if they do not exist (idempotent)."""
    statements = [
        s.strip()
        for s in SCHEMA_PATH.read_text().split(";")
        if s.strip() and not s.strip().startswith("--")
    ]
    async with engine.begin() as conn:
        for stmt in statements:
            await conn.execute(text(stmt))


async def dispose_engine() -> None:
    await engine.dispose()
