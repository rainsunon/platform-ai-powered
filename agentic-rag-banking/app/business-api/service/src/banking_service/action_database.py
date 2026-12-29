"""Async access to the existing bank database, never auto-creates tables."""

from functools import lru_cache
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from banking_shared.database import get_database_url


@lru_cache(maxsize=1)
def get_sessionmaker():
    url = get_database_url()
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    engine = create_async_engine(url, pool_pre_ping=True)
    return async_sessionmaker(engine, expire_on_commit=False)
