"""OpenTelemetry setup (no-op when OTLP endpoint is unset)."""

from __future__ import annotations

import logging

from app.config import get_settings


def setup_tracing() -> None:
    settings = get_settings()
    if not settings.otel_endpoint:
        logging.getLogger(__name__).info("OTel endpoint unset; tracing disabled")
        return
    try:
        from opentelemetry import trace
        from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import (
            OTLPSpanExporter,
        )
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor

        resource = Resource.create({"service.name": settings.app_name})
        provider = TracerProvider(resource=resource)
        provider.add_span_processor(
            BatchSpanProcessor(OTLPSpanExporter(endpoint=settings.otel_endpoint))
        )
        trace.set_tracer_provider(provider)
    except Exception:
        logging.getLogger(__name__).warning("tracing setup failed; continuing without")
