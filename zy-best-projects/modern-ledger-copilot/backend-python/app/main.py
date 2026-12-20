"""FastAPI application mirroring the backend-java Spring Boot service."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import init_db, session_factory
from .routers import (
    admin,
    auth,
    health,
    invoices,
    ledger,
    portfolio,
    postgres_lab,
    reconcile,
)
from .seed import seed_all


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    async with session_factory() as session:
        await seed_all(session)
    yield


app = FastAPI(
    title="Modern Ledger Copilot API",
    description=(
        "Python/FastAPI implementation of the Modern Ledger Copilot backend "
        "(API-compatible with the Spring Boot 4 reference backend)."
    ),
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for router in (
    health.router,
    auth.router,
    ledger.router,
    reconcile.router,
    invoices.router,
    portfolio.router,
    admin.router,
    postgres_lab.router,
):
    app.include_router(router)
