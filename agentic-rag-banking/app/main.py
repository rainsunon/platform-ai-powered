"""FastAPI application factory with lifespan (DB bootstrap) and middleware."""

from __future__ import annotations

import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.config import get_settings
from app.db.database import init_db
from app.observability.logging import configure_logging


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    configure_logging(settings.log_level)
    logging.getLogger(__name__).info("starting %s (%s)", settings.app_name, settings.environment)
    if settings.environment != "test":
        await init_db()
    yield
    logging.getLogger(__name__).info("shutting down")


def create_app() -> FastAPI:
    app = FastAPI(
        title="Agentic RAG Banking",
        description=(
            "Agentic RAG for banking: LangGraph orchestration, pgvector hybrid "
            "retrieval, and PII/policy guardrails."
        ),
        version="0.1.0",
        lifespan=lifespan,
    )
    app.include_router(router)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        start = time.monotonic()
        response = await call_next(request)
        duration_ms = int((time.monotonic() - start) * 1000)
        response.headers["x-request-id"] = request_id
        logging.getLogger("access").info(
            "method=%s path=%s status=%s duration_ms=%s",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
        return response

    @app.exception_handler(Exception)
    async def unhandled_exception(request: Request, exc: Exception) -> JSONResponse:
        # Generic body only; details go to internal logs (fail closed).
        logging.getLogger(__name__).exception("unhandled error")
        return JSONResponse(status_code=500, content={"detail": "Internal error"})

    return app


app = create_app()
