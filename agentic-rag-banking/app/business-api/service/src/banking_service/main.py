import os
import logging
from banking_service.observability.logging_config import configure_logging
from banking_service.mcp_tools import mcp
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from banking_service.actions import router as actions_router
from banking_shared.http_limits import RequestBodyLimitMiddleware
from fastapi.middleware.cors import CORSMiddleware
from banking_shared.tracing import create_meter_provider, create_tracer_provider
import uvicorn

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    # Initialize logging for the app
    configure_logging()
    logger = logging.getLogger(__name__)

    # Add mcp server to the FastAPI app
    mcp_app = mcp.http_app(path="/sse", transport="sse")
    app = FastAPI(
        title="Service API and MCP server",
        lifespan=mcp_app.lifespan,
        telemetry={
            "tracer_provider": create_tracer_provider(
                "banking-assistant-service",
                os.environ.get("APPLICATIONINSIGHTS_CONNECTION_STRING"),
            ),
            "meter_provider": create_meter_provider(
                "banking-assistant-service",
                os.environ.get("APPLICATIONINSIGHTS_CONNECTION_STRING"),
            ),
            "operation_spans": False,
        },
    )
    app.mount("/mcp", mcp_app)
    app.include_router(actions_router)
    app.add_middleware(RequestBodyLimitMiddleware)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError):
        return JSONResponse({"detail": {"code": "INVALID_REQUEST"}}, status_code=422)

    @app.middleware("http")
    async def private_receipts(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/actions"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
        return response

    allowed_origins = [
        origin.strip()
        for origin in os.environ.get(
            "CORS_ALLOWED_ORIGINS", "http://localhost:5170"
        ).split(",")
        if origin.strip()
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    logger.info("FastAPI application created successfully")
    return app


app = create_app()

if __name__ == "__main__":
    profile = os.environ.get("PROFILE", "prod")
    port = 8072 if profile == "dev" else 8080
    logger.info(
        f"Starting service operations server with profile: {profile}, port: {port}"
    )
    # App Service terminates TLS at its own front end and forwards plain HTTP to
    # the container, so Uvicorn must trust X-Forwarded-Proto to avoid generating
    # http:// redirects (e.g. the mounted MCP app's trailing-slash redirect).
    uvicorn.run(
        "banking_service.main:app",
        host="0.0.0.0",
        port=port,
        proxy_headers=True,
        forwarded_allow_ips="*",
    )
