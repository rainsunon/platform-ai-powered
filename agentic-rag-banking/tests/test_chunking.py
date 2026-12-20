"""Tests for token-aware chunking and embedding dimension consistency."""

from __future__ import annotations

from app.config import get_settings
from app.db.init_sql import get_init_sql
from app.ingest.chunking import CHUNK_TOKENS, chunk_documents, token_length


def test_default_embedding_is_popular_choice():
    settings = get_settings()
    assert settings.embedding_model == "text-embedding-3-small"
    assert settings.embedding_dim == 1536


def test_init_sql_matches_configured_dimension():
    settings = get_settings()
    sql = get_init_sql()
    assert f"vector({settings.embedding_dim})" in sql
    assert "{embedding_dim}" not in sql
    assert "USING hnsw" in sql
    assert "DEFAULT '{}'" in sql


def test_token_length_counts_real_tokens():
    short = token_length("hello world")
    long = token_length("word " * 2000)
    assert 1 < short < 5
    assert 1500 < long < 3500


def test_chunks_respect_token_budget():
    text = "\n\n".join(" ".join(f"policy{i}" for i in range(200)) for _ in range(10))
    docs = chunk_documents(text)
    assert len(docs) > 1
    for doc in docs:
        assert token_length(doc.page_content) <= CHUNK_TOKENS


def test_overlap_between_consecutive_chunks():
    text = " ".join(f"unique{i}" for i in range(5000))
    docs = chunk_documents(text)
    assert len(docs) > 2
    first, second = docs[0].page_content.split(), docs[1].page_content.split()
    assert set(first[-60:]) & set(second[:60])


def test_paragraph_boundaries_preferred():
    para1 = " ".join(f"alpha{i}" for i in range(180))
    para2 = " ".join(f"beta{i}" for i in range(180))
    text = para1 + "\n\n" + para2
    docs = chunk_documents(text)
    assert len(docs) == 2
    assert docs[0].page_content == para1
    assert docs[1].page_content == para2
    assert docs[1].metadata["start_index"] == len(para1) + 2


def test_start_index_metadata_monotonic():
    text = " ".join(f"gamma{i}" for i in range(2000))
    docs = chunk_documents(text)
    starts = [d.metadata.get("start_index") for d in docs]
    assert starts[0] == 0
    assert all(s >= 0 for s in starts)
    assert starts == sorted(starts)
    for doc in docs:
        s = doc.metadata["start_index"]
        assert text[s : s + len(doc.page_content)] == doc.page_content


def test_short_text_single_chunk():
    text = "Wire transfers cut off at 2 PM local time."
    docs = chunk_documents(text)
    assert len(docs) == 1
    assert docs[0].page_content == text


def test_empty_text_yields_no_chunks():
    assert chunk_documents("   ") == []
