"""API routes: query, ingest, feedback, health."""

from __future__ import annotations

import time
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.api.schemas import (
    FeedbackRequest,
    FeedbackResponse,
    IngestResponse,
    QueryRequest,
    RagResponse,
    RefusalOut,
    CitationOut,
)
from app.config import get_settings
from app.db.database import get_engine
from app.graph.builder import get_graph
from app.guardrails.pii import TokenVault
from app.ingest.pipeline import ingest_document

router = APIRouter(prefix="/api/v1")

_vault = TokenVault(get_settings().token_vault_ttl_s)
_feedback: list[dict] = []  # v1: in-memory; production persists to eval store


def _current_user_claims() -> dict:
    """Placeholder auth: in production, decode/verify JWT and return claims."""
    return {"sub": "dev-user", "tenant_id": "default", "clearance": 2, "entitlements": []}


@router.post("/query", response_model=RagResponse)
async def query(request: QueryRequest, claims: dict = Depends(_current_user_claims)) -> RagResponse:
    trace_id = _vault.new_trace_id()
    graph = get_graph()
    initial_state = {
        "raw_question": request.question,
        "question": request.question,
        "query": request.question,
        "user_claims": claims,
        "rewrite_count": 0,
        "trace_id": trace_id,
        "start_monotonic": time.monotonic(),
        "guardrail_hits": [],
        "top_k": request.top_k,
    }
    try:
        result = await graph.ainvoke(initial_state)
    except Exception as exc:
        # Fail closed: guardrail/infra errors never leak content or details.
        raise HTTPException(status_code=500, detail="Internal error") from exc

    refusal = None
    if result.get("refusal_reason"):
        refusal = RefusalOut(
            reason=result["refusal_reason"],
            message=result.get("refusal_message") or "I can't answer that request.",
        )
    citations = [
        CitationOut(
            n=c["n"],
            chunk_id=c["chunk_id"],
            title=c["title"],
            source_uri=c["source_uri"],
            doc_type=c["doc_type"],
        )
        for c in result.get("citations", [])
    ]
    return RagResponse(
        answer=result.get("generation", ""),
        citations=citations,
        refusal=refusal,
        trace_id=trace_id,
        latency_ms=result.get("latency_ms", 0),
    )


@router.post("/ingest", response_model=IngestResponse, status_code=201)
async def ingest(
    file: UploadFile = File(...),
    title: str = Form(...),
    doc_type: str = Form("policy"),
    tenant_id: str = Form("default"),
    sensitivity: int = Form(1, ge=0, le=2),
    claims: dict = Depends(_current_user_claims),
) -> IngestResponse:
    settings = get_settings()
    allowed = set(settings.allowed_ingest_types.split(","))
    if file.content_type and file.content_type not in allowed:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    raw = await file.read()
    if len(raw) > settings.max_ingest_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large")
    try:
        document_id, chunks = await ingest_document(
            file.filename or "document", raw, title, doc_type, tenant_id, sensitivity
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail="Duplicate document content") from exc
    return IngestResponse(document_id=document_id, chunks=chunks)


@router.post("/feedback", response_model=FeedbackResponse)
async def feedback(request: FeedbackRequest) -> FeedbackResponse:
    _feedback.append(request.model_dump())
    return FeedbackResponse(status="recorded")


@router.get("/health")
async def health() -> dict:
    return {"status": "ok", "app": get_settings().app_name}


@router.get("/ready")
async def ready() -> dict:
    from sqlalchemy import text

    engine = get_engine()
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail="database unavailable") from exc
    return {"status": "ready"}
