"""Health/readiness probe (public, mirrors GET /health of the Java backend)."""

from fastapi import APIRouter

from ..config import settings
from ..database import session_factory
from sqlalchemy import text

router = APIRouter(tags=["Health"])


@router.get("/health")
async def health() -> dict:
    database: str = "DOWN"
    try:
        async with session_factory() as session:
            await session.execute(text("SELECT 1"))
        database = "UP"
    except Exception:
        database = "DOWN"
    return {
        "status": "UP" if database == "UP" else "DEGRADED",
        "service": settings.app_name,
        "version": settings.app_version,
        "database": database,
    }
