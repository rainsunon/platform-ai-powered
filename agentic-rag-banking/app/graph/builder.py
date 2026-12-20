"""LangGraph assembly: nodes, edges, and conditional routing."""

from __future__ import annotations

from langgraph.graph import END, StateGraph

from app.config import get_settings
from app.graph.nodes.finalize import finalize_node
from app.graph.nodes.grader import grade_node
from app.graph.nodes.guardrails_in import guardrails_in_node
from app.graph.nodes.guardrails_out import guardrails_out_node
from app.graph.nodes.retriever import retrieve_node
from app.graph.nodes.rewriter import rewrite_node
from app.graph.nodes.router import router_node
from app.graph.nodes.synthesizer import synthesize_node
from app.graph.state import GraphState


def route_decision(state: GraphState) -> str:
    if state.get("refusal_reason") or state.get("route") != "knowledge_rag":
        return "finalize"
    return "retrieve"


def grade_decision(state: GraphState) -> str:
    settings = get_settings()
    if state.get("relevant_docs"):
        return "synthesize"
    if state.get("rewrite_count", 0) < settings.max_rewrites:
        return "rewrite"
    return "finalize"


def give_up_reason(state: GraphState) -> GraphState:
    return {
        **state,
        "refusal_reason": "insufficient_evidence",
        "refusal_message": "I don't have enough information to answer this reliably.",
    }


def grade_decision_with_reason(state: GraphState) -> str:
    decision = grade_decision(state)
    if decision == "finalize" and not state.get("refusal_reason"):
        give_up_reason(state)
    return decision


def output_decision(state: GraphState) -> str:
    return "finalize"


def build_graph():
    builder = StateGraph(GraphState)
    builder.add_node("input_guard", guardrails_in_node)
    builder.add_node("router", router_node)
    builder.add_node("retrieve", retrieve_node)
    builder.add_node("grade", grade_node)
    builder.add_node("rewrite", rewrite_node)
    builder.add_node("synthesize", synthesize_node)
    builder.add_node("output_guard", guardrails_out_node)
    builder.add_node("finalize", finalize_node)

    builder.set_entry_point("input_guard")
    builder.add_edge("input_guard", "router")
    builder.add_conditional_edges("router", route_decision)
    builder.add_edge("retrieve", "grade")
    builder.add_conditional_edges("grade", grade_decision)
    builder.add_edge("rewrite", "retrieve")
    builder.add_edge("synthesize", "output_guard")
    builder.add_edge("output_guard", "finalize")
    builder.add_edge("finalize", END)
    return builder.compile()


GRAPH = None


def get_graph():
    global GRAPH
    if GRAPH is None:
        GRAPH = build_graph()
    return GRAPH
