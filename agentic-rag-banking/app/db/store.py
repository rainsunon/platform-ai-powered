"""pgvector hybrid retrieval (semantic + lexical with RRF fusion) and persistence."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from sqlalchemy import text

from app.config import get_settings
from app.db.database import get_sessionmaker
from app.graph.state import RetrievedChunk
from app.llm.provider import get_embeddings

HYBRID_SQL = """
WITH semantic AS (
    SELECT c.id, ROW_NUMBER() OVER (ORDER BY c.embedding <=> :query_vec) AS rank
    FROM chunks c JOIN documents d ON d.id = c.document_id
    WHERE d.tenant_id = :tenant
      AND d.sensitivity <= :clearance
      AND (d.acl = '{}' OR d.acl && :entitlements)
    LIMIT :k
),
lexical AS (
    SELECT c.id, ROW_NUMBER() OVER (
        ORDER BY ts_rank_cd(c.tokens, websearch_to_tsquery('english', :query)) DESC
    ) AS rank
    FROM chunks c JOIN documents d ON d.id = c.document_id
    WHERE d.tenant_id = :tenant
      AND d.sensitivity <= :clearance
      AND c.tokens @@ websearch_to_tsquery('english', :query)
    LIMIT :k
)
SELECT c.id, c.content, c.metadata, d.title, d.source_uri, d.doc_type, d.sensitivity,
       (1.0 / (60 + semantic.rank) + COALESCE(1.0 / (60 + lexical.rank), 0.0)) AS rrf_score
FROM chunks c
JOIN documents d ON d.id = c.document_id
JOIN semantic ON semantic.id = c.id
LEFT JOIN lexical ON lexical.id = c.id
ORDER BY rrf_score DESC
LIMIT :k;
"""


def _vec_literal(vector: list[float]) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in vector) + "]"


async def hybrid_search(
    query: str,
    tenant: str = "default",
    clearance: int = 2,
    entitlements: list[str] | None = None,
    k: int = 8,
) -> list[RetrievedChunk]:
    settings = get_settings()
    embeddings = get_embeddings()
    query_vec = await embeddings.aembed_query(query)
    if len(query_vec) != settings.embedding_dim:
        raise ValueError(
            f"embedding_dim_mismatch: model={settings.embedding_model} returned "
            f"dim={len(query_vec)}, configured={settings.embedding_dim}"
        )
    sessionmaker = get_sessionmaker()
    async with sessionmaker() as session:
        result = await session.execute(
            text(HYBRID_SQL),
            {
                "query_vec": _vec_literal(query_vec),
                "query": query,
                "tenant": tenant,
                "clearance": clearance,
                "entitlements": entitlements or [],
                "k": k,
            },
        )
        rows = result.mappings().all()
    return [
        RetrievedChunk(
            chunk_id=str(row["id"]),
            content=row["content"],
            title=row["title"],
            source_uri=row["source_uri"],
            doc_type=row["doc_type"],
            sensitivity=int(row["sensitivity"]),
            score=float(row["rrf_score"]),
        )
        for row in rows
    ]


AUDIT_SQL = """
INSERT INTO audit_log
    (trace_id, user_sub, tenant_id, question_hash, route, rewrite_count,
     cited_chunk_ids, answer_hash, refusal_reason, guardrail_hits, latency_ms)
VALUES
    (:trace_id, :user_sub, :tenant_id, :question_hash, :route, :rewrite_count,
     :cited_chunk_ids, :answer_hash, :refusal_reason,
     CAST(:guardrail_hits AS jsonb), :latency_ms);
"""


async def write_audit(
    trace_id: str,
    user_sub: str,
    tenant_id: str,
    question: str,
    route: str,
    rewrite_count: int,
    cited_chunk_ids: list[str],
    answer: str,
    refusal_reason: str | None,
    guardrail_hits: list[str],
    latency_ms: int,
) -> None:
    sessionmaker = get_sessionmaker()
    async with sessionmaker() as session:
        await session.execute(
            text(AUDIT_SQL),
            {
                "trace_id": trace_id,
                "user_sub": user_sub,
                "tenant_id": tenant_id,
                "question_hash": hashlib.sha256(question.encode()).hexdigest(),
                "route": route,
                "rewrite_count": rewrite_count,
                "cited_chunk_ids": cited_chunk_ids,
                "answer_hash": hashlib.sha256(answer.encode()).hexdigest(),
                "refusal_reason": refusal_reason,
                "guardrail_hits": json.dumps(guardrail_hits),
                "latency_ms": latency_ms,
            },
        )
        await session.commit()
