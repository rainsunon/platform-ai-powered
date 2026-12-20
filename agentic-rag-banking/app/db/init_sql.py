"""pgvector DDL: extensions, tables, indexes.

Kept free of SQLAlchemy imports so config/DDL consistency is testable without
the database stack. Braces in SQL literals are doubled because the template is
str.format-ed with the embedding dimension.
"""

from __future__ import annotations

INIT_SQL = """
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS documents (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id     TEXT NOT NULL DEFAULT 'default',
    source_uri    TEXT NOT NULL,
    title         TEXT NOT NULL,
    doc_type      TEXT NOT NULL,
    content_hash  TEXT NOT NULL,
    sensitivity   SMALLINT NOT NULL DEFAULT 1,
    acl           TEXT[] NOT NULL DEFAULT '{{}}',
    effective_date DATE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS docs_hash_uniq ON documents (tenant_id, content_hash);

CREATE TABLE IF NOT EXISTS chunks (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index   INT  NOT NULL,
    content       TEXT NOT NULL,
    embedding     vector({embedding_dim}) NOT NULL,
    tokens        TSVECTOR NOT NULL,
    metadata      JSONB NOT NULL DEFAULT '{{}}',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS chunks_hnsw_idx ON chunks USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);
CREATE INDEX IF NOT EXISTS chunks_tokens_idx ON chunks USING GIN (tokens);
CREATE INDEX IF NOT EXISTS chunks_doc_idx ON chunks (document_id);

CREATE TABLE IF NOT EXISTS audit_log (
    id             BIGSERIAL PRIMARY KEY,
    trace_id       UUID NOT NULL,
    user_sub       TEXT NOT NULL,
    tenant_id      TEXT NOT NULL,
    question_hash  TEXT NOT NULL,
    route          TEXT NOT NULL,
    rewrite_count  SMALLINT NOT NULL,
    cited_chunk_ids UUID[] NOT NULL DEFAULT '{{}}',
    answer_hash    TEXT NOT NULL,
    refusal_reason TEXT,
    guardrail_hits JSONB NOT NULL DEFAULT '[]',
    latency_ms     INT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_trace_idx ON audit_log (trace_id);
CREATE INDEX IF NOT EXISTS audit_time_idx ON audit_log (created_at);
"""


def get_init_sql() -> str:
    from app.config import get_settings

    return INIT_SQL.format(embedding_dim=get_settings().embedding_dim)
