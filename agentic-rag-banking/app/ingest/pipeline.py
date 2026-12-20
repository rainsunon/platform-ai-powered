"""Ingestion pipeline: extract -> chunk -> embed -> upsert (idempotent by content hash)."""

from __future__ import annotations

import hashlib
import json
import uuid

from sqlalchemy import text

from app.config import get_settings
from app.db.database import get_sessionmaker
from app.ingest.chunking import chunk_documents, token_length
from app.llm.provider import get_embeddings


def extract_text(filename: str, raw: bytes) -> str:
    if filename.lower().endswith(".pdf"):
        import io

        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(raw))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    if filename.lower().endswith(".docx"):
        import io

        from docx import Document

        document = Document(io.BytesIO(raw))
        return "\n".join(p.text for p in document.paragraphs)
    if filename.lower().endswith((".html", ".htm")):
        from bs4 import BeautifulSoup

        return BeautifulSoup(raw.decode("utf-8", errors="replace"), "html.parser").get_text("\n")
    return raw.decode("utf-8", errors="replace")


async def ingest_document(
    filename: str,
    raw: bytes,
    title: str,
    doc_type: str,
    tenant_id: str = "default",
    sensitivity: int = 1,
    acl: list[str] | None = None,
) -> tuple[str, int]:
    """Returns (document_id, n_chunks). Raises ValueError on duplicate content."""
    settings = get_settings()
    content = extract_text(filename, raw)
    content_hash = hashlib.sha256(content.encode()).hexdigest()

    sessionmaker = get_sessionmaker()
    embeddings = get_embeddings()
    docs = chunk_documents(content)
    chunks = [d.page_content for d in docs]
    vectors = await embeddings.aembed_documents(chunks) if chunks else []

    if vectors and len(vectors[0]) != settings.embedding_dim:
        raise ValueError(
            f"embedding_dim_mismatch: model={settings.embedding_model} returned "
            f"dim={len(vectors[0])}, configured={settings.embedding_dim}"
        )

    document_id = str(uuid.uuid4())
    async with sessionmaker() as session:
        existing = await session.execute(
            text("SELECT id FROM documents WHERE tenant_id = :t AND content_hash = :h"),
            {"t": tenant_id, "h": content_hash},
        )
        if existing.first() is not None:
            raise ValueError("duplicate_document")
        await session.execute(
            text(
                """INSERT INTO documents (id, tenant_id, source_uri, title, doc_type,
                   content_hash, sensitivity, acl)
                   VALUES (:id, :tenant, :uri, :title, :doc_type, :hash, :sens, :acl)"""
            ),
            {
                "id": document_id,
                "tenant": tenant_id,
                "uri": f"upload://{filename}",
                "title": title,
                "doc_type": doc_type,
                "hash": content_hash,
                "sens": sensitivity,
                "acl": acl or [],
            },
        )
        for index, (doc, vector) in enumerate(zip(docs, vectors, strict=True)):
            meta = {
                "start_index": doc.metadata.get("start_index"),
                "chunk_tokens": token_length(doc.page_content),
            }
            vec_literal = "[" + ",".join(f"{x:.6f}" for x in vector) + "]"
            await session.execute(
                text(
                    """INSERT INTO chunks (id, document_id, chunk_index, content,
                       embedding, tokens, metadata)
                       VALUES (:id, :doc_id, :idx, :content, CAST(:vec AS vector),
                               to_tsvector('english', :content), CAST(:meta AS jsonb))"""
                ),
                {
                    "id": str(uuid.uuid4()),
                    "doc_id": document_id,
                    "idx": index,
                    "content": doc.page_content,
                    "vec": vec_literal,
                    "meta": json.dumps(meta),
                },
            )
        await session.commit()
    return document_id, len(chunks)
