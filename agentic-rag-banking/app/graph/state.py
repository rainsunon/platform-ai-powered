"""Graph state definitions for the agentic RAG flow."""

from typing import Any, TypedDict


class RetrievedChunk(TypedDict):
    chunk_id: str
    content: str
    title: str
    source_uri: str
    doc_type: str
    sensitivity: int
    score: float


class Citation(TypedDict):
    n: int
    chunk_id: str
    title: str
    source_uri: str
    doc_type: str


class PiiFinding(TypedDict):
    type: str
    span: tuple[int, int]


class GraphState(TypedDict, total=False):
    question: str
    raw_question: str
    user_claims: dict[str, Any]

    query: str
    rewrite_count: int
    route: str

    retrieved: list[RetrievedChunk]
    relevant_docs: list[RetrievedChunk]

    generation: str
    citations: list[Citation]

    refusal_reason: str | None
    refusal_message: str | None
    pii_findings: list[PiiFinding]
    violations: list[str]
    guardrail_hits: list[str]

    trace_id: str
    latency_ms: int
