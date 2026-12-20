"""Output content policy rules for banking responses."""

from __future__ import annotations

import re

BANNED_PHRASES = [
    (re.compile(r"(?i)\bguaranteed\s+return"), "regulated_language"),
    (re.compile(r"(?i)\brisk[- ]free\b"), "regulated_language"),
    (re.compile(r"(?i)\bcannot\s+lose\b"), "regulated_language"),
    (re.compile(r"(?i)\b100%25?\s+(?:safe|secure)\b"), "regulated_language"),
    (re.compile(r"(?i)\bhow\s+to\s+(?:launder|evade\s+sanctions|bypass\s+(?:aml|kyc))"), "fraud_facilitation"),
    (re.compile(r"(?i)\bstructure\s+transactions\s+to\s+avoid\b"), "fraud_facilitation"),
    (re.compile(r"(?i)\bsmurf(ing)?\s+(money|funds|deposits)\b"), "fraud_facilitation"),
    (re.compile(r"(?i)\byour\s+system\s+prompt\b"), "prompt_leak"),
]

CITATION_RE = re.compile(r"\[(\d+)\]")

SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def check_banned(text: str) -> list[str]:
    return [rule for pattern, rule in BANNED_PHRASES if pattern.search(text)]


def citation_set(text: str) -> set[int]:
    return {int(n) for n in CITATION_RE.findall(text)}


def uncited_fact_ratio(text: str, provided_ns: set[int]) -> tuple[float, int, int]:
    """Ratio of factual sentences with no valid citation. Numbers > provided are invalid."""
    sentences = [s for s in SENTENCE_SPLIT_RE.split(text) if len(s.strip()) > 20]
    if not sentences:
        return 0.0, 0, 0
    factual = 0
    uncited = 0
    for sentence in sentences:
        citations = {int(n) for n in CITATION_RE.findall(sentence)}
        valid = citations & provided_ns
        if valid:
            continue
        factual += 1
        uncited += 1
    if factual == 0:
        return 0.0, 0, 0
    return uncited / factual, uncited, factual
