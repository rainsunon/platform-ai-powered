"""Output guardrail node: PII scrub, policy rules, citation verification."""

from __future__ import annotations

import re

from app.config import get_settings
from app.graph.state import GraphState
from app.guardrails.pii import PiiDetector
from app.guardrails.policy import check_banned, citation_set, uncited_fact_ratio

HIGH_SEVERITY = {"fraud_facilitation", "prompt_leak"}


async def guardrails_out_node(state: GraphState) -> GraphState:
    settings = get_settings()
    generation: str = state.get("generation", "")
    citations = state.get("citations", [])
    hits = state.get("guardrail_hits", [])
    violations: list[str] = []

    # 1. PII scrub on the generated answer.
    detector = PiiDetector()
    pii_result = detector.detect_and_mask(generation)
    if pii_result.findings:
        violations.append("pii_output")
        hits.append("pii_output")
        generation = pii_result.masked_text

    # 2. Banned content rules.
    banned = check_banned(generation)
    violations.extend(banned)
    hits.extend(f"policy:{v}" for v in banned)

    # 3. Citation verification.
    provided_ns = {c["n"] for c in citations}
    cited = citation_set(generation)
    invalid_citations = cited - provided_ns
    if invalid_citations:
        violations.append("invalid_citations")
        hits.append("invalid_citations")
        for n in invalid_citations:
            generation = re.sub(rf"\[{n}\]", "", generation)

    ratio, uncited, factual = uncited_fact_ratio(generation, provided_ns)
    if citations and ratio > settings.uncited_ratio_limit:
        violations.append(f"uncited_ratio:{ratio:.2f}")
        hits.append(f"uncited_ratio:{uncited}/{factual}")

    high_severity = any(v in HIGH_SEVERITY for v in violations)
    if high_severity or "pii_output" in violations:
        return {
            **state,
            "generation": generation,
            "violations": violations,
            "guardrail_hits": hits,
            "refusal_reason": "output_policy_violation",
            "refusal_message": "I can't provide that response.",
        }

    return {
        **state,
        "generation": generation,
        "violations": violations,
        "guardrail_hits": hits,
    }
