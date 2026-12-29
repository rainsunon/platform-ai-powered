"""Explicit checkpoint migration: python -m app.runtime.setup."""

import asyncio

from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool
from sqlalchemy.engine import make_url

from app.runtime.settings import RuntimeSettings


async def setup() -> None:
    settings = RuntimeSettings()
    url = make_url(settings.database_url.get_secret_value()).set(drivername="postgresql")
    if url.host not in {"localhost", "127.0.0.1", "::1"}:
        raise RuntimeError("This local setup command requires a verified loopback database")
    async with AsyncConnectionPool(url.render_as_string(hide_password=False), kwargs={
        "autocommit": True, "prepare_threshold": 0, "options": "-c search_path=langgraph,public",
    }) as pool:
        await AsyncPostgresSaver(pool).setup()


if __name__ == "__main__":
    asyncio.run(setup())
