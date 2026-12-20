"""API request/response schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class QueryRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    top_k: int = Field(default=8, ge=1, le=20)


class CitationOut(BaseModel):
    n: int
    chunk_id: str
    title: str
    source_uri: str
    doc_type: str


class RefusalOut(BaseModel):
    reason: str
    message: str


class RagResponse(BaseModel):
    answer: str
    citations: list[CitationOut]
    refusal: RefusalOut | None
    trace_id: str
    latency_ms: int


class IngestResponse(BaseModel):
    document_id: str
    chunks: int


class FeedbackRequest(BaseModel):
    trace_id: str
    rating: str = Field(pattern="^(up|down)$")
    comment: str | None = None


class FeedbackResponse(BaseModel):
    status: str
