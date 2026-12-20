"""Router node: intent classification with deterministic fast path."""

from __future__ import annotations

import json

from app.graph.state import GraphState
from app.llm.provider import structured_call

ROUTER_SYSTEM = (
    "Classify the user question for a banking knowledge assistant. Respond ONLY "
    'with JSON: {"route": "knowledge_rag" | "structured" | "refusal", "topic": str, '
    '"confidence": number}. Use "refusal" for non-banking, harmful, or personal-'
    'account-specific questions requiring live data. Use "structured" only for '
    "questions about a specific account's balances or transactions. Use "
    '"knowledge_rag" for policy, product, and compliance questions.'
)


async def router_node(state: GraphState) -> GraphState:
    if state.get("refusal_reason"):
        return state

    try:
        result = await structured_call(
            f"Question: {state['question']}", ROUTER_SYSTEM, small=True
        )
        route = result.get("route", "knowledge_rag")
        confidence = float(result.get("confidence", 0.0))
        if route not in {"knowledge_rag", "structured", "refusal"}:
            route = "knowledge_rag"
        if confidence < 0.5:
            route = "knowledge_rag"
    except (json.JSONDecodeError, ValueError, KeyError):
        route = "knowledge_rag"

    if route == "refusal":
        return {
            **state,
            "route": "refusal",
            "refusal_reason": "router_refusal",
            "refusal_message": (
                "I can't help with that request. I answer banking policy, product, "
                "and compliance questions."
            ),
        }
    if route == "structured":
        return {
            **state,
            "route": "refusal",
            "refusal_reason": "unsupported_feature",
            "refusal_message": (
                "Live account data queries are not supported in this version. "
                "Please contact your relationship manager or use online banking."
            ),
        }
    return {**state, "route": "knowledge_rag"}
