"""Grader node: batch relevance scoring of retrieved chunks (strict banking standard)."""

from __future__ import annotations

from app.graph.state import GraphState, RetrievedChunk
from app.llm.provider import structured_call

GRADER_SYSTEM = (
    "You are a strict relevance grader for a banking knowledge assistant. A document "
    "chunk is relevant ONLY if it can directly ground a correct answer to the "
    "question — not if it merely shares keywords. Respond ONLY with JSON: "
    '{"scores": [{"chunk_id": str, "relevant": bool, "reason": str}]}.'
)


async def grade_node(state: GraphState) -> GraphState:
    retrieved: list[RetrievedChunk] = state.get("retrieved", [])
    if not retrieved:
        return {**state, "relevant_docs": []}

    docs_block = "\n".join(
        f"CHUNK {c['chunk_id']} (source: {c['title']}, type: {c['doc_type']}):\n"
        f"{c['content']}\n"
        for c in retrieved
    )
    prompt = f"Question: {state['question']}\n\nDocuments:\n{docs_block}"

    relevant: list[RetrievedChunk] = []
    try:
        result = await structured_call(prompt, GRADER_SYSTEM, small=True)
        scores = {s["chunk_id"]: bool(s["relevant"]) for s in result.get("scores", [])}
        relevant = [c for c in retrieved if scores.get(c["chunk_id"], False)]
    except Exception:
        # Fail closed for grading errors: treat as no evidence found.
        relevant = []
    return {**state, "relevant_docs": relevant}
