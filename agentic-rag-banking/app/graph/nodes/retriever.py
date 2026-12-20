"""Retrieve node: hybrid pgvector search on the active (possibly rewritten) query."""

from __future__ import annotations

from app.config import get_settings
from app.db.store import hybrid_search
from app.graph.state import GraphState


async def retrieve_node(state: GraphState) -> GraphState:
    settings = get_settings()
    claims = state.get("user_claims", {})
    retrieved = await hybrid_search(
        query=state["query"],
        tenant=claims.get("tenant_id", "default"),
        clearance=int(claims.get("clearance", 2)),
        entitlements=claims.get("entitlements", []),
        k=state.get("top_k", settings.top_k),
    )
    return {**state, "retrieved": retrieved}
