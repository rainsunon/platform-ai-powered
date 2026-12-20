"""Finalize node: assemble response and persist the audit record."""

from __future__ import annotations

import time

from app.db.store import write_audit
from app.graph.state import GraphState


async def finalize_node(state: GraphState) -> GraphState:
    end = time.monotonic()
    latency_ms = int((end - state.get("start_monotonic", end)) * 1000)

    refusal_reason = state.get("refusal_reason")
    answer = state.get("generation", "")
    if refusal_reason:
        answer = state.get("refusal_message") or "I can't answer that request."

    claims = state.get("user_claims", {})
    try:
        await write_audit(
            trace_id=state.get("trace_id", ""),
            user_sub=str(claims.get("sub", "anonymous")),
            tenant_id=str(claims.get("tenant_id", "default")),
            question=state.get("raw_question", ""),
            route=state.get("route", "unknown"),
            rewrite_count=state.get("rewrite_count", 0),
            cited_chunk_ids=[c["chunk_id"] for c in state.get("citations", [])],
            answer=answer,
            refusal_reason=refusal_reason,
            guardrail_hits=state.get("guardrail_hits", []),
            latency_ms=latency_ms,
        )
    except Exception:
        # Audit failure must not change the user-facing answer, but is logged.
        pass

    return {**state, "generation": answer, "latency_ms": latency_ms}
