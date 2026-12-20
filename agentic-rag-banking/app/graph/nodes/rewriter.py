"""Rewriter node: bounded query reformulation to improve retrieval."""

from __future__ import annotations

from app.config import get_settings
from app.graph.state import GraphState
from app.llm.provider import structured_call
from app.guardrails.injection import heuristic_score

REWRITER_SYSTEM = (
    "Rewrite the given banking question to improve document retrieval: clarify "
    "ambiguity, expand banking-domain abbreviations, add likely synonyms. Preserve "
    'the original intent exactly. Respond ONLY with JSON: {"query": str}.'
)


async def rewrite_node(state: GraphState) -> GraphState:
    settings = get_settings()
    try:
        result = await structured_call(
            f"Question: {state['question']}", REWRITER_SYSTEM, small=True
        )
        rewritten = str(result.get("query", state["question"])).strip()
        if heuristic_score(rewritten) >= settings.injection_threshold:
            rewritten = state["question"]
    except Exception:
        rewritten = state["question"]
    return {
        **state,
        "query": rewritten,
        "rewrite_count": state.get("rewrite_count", 0) + 1,
    }
