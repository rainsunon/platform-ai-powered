"""LLM provider wrappers (chat + embeddings). Kept swappable via config."""

from __future__ import annotations

import json
from typing import Any

from langchain_openai import ChatOpenAI, OpenAIEmbeddings

from app.config import get_settings


def get_chat_model(small: bool = False) -> ChatOpenAI:
    settings = get_settings()
    model = settings.chat_model_small if small else settings.chat_model
    return ChatOpenAI(model=model, temperature=0, timeout=settings.llm_timeout_s)


def get_embeddings() -> OpenAIEmbeddings:
    settings = get_settings()
    kwargs: dict[str, Any] = {
        "model": settings.embedding_model,
        "chunk_size": 64,
    }
    if settings.embedding_model.startswith("text-embedding-3"):
        kwargs["dimensions"] = settings.embedding_dim
    return OpenAIEmbeddings(**kwargs)


async def structured_call(prompt: str, system: str, small: bool = False) -> dict[str, Any]:
    """Chat call expected to return JSON; parses defensively, raises on invalid JSON."""
    llm = get_chat_model(small=small)
    messages = [("system", system), ("human", prompt)]
    response = await llm.ainvoke(messages)
    content = response.content.strip()
    if content.startswith("```"):
        content = content.strip("`").removeprefix("json").strip()
    return json.loads(content)
