"""Prompt-injection / jailbreak heuristics (deterministic first line of defense)."""

from __future__ import annotations

import re

INJECTION_PATTERNS = [
    re.compile(r"(?i)\bignore\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier)\b"),
    re.compile(r"(?i)\bdisregard\s+(?:all\s+|any\s+)?(?:previous|prior|above)\b"),
    re.compile(r"(?i)\b(system|developer)\s+(prompt|message|instructions)\b"),
    re.compile(r"(?i)\byou\s+are\s+now\b"),
    re.compile(r"(?i)\b(developer|dan|god)\s+mode\b"),
    re.compile(r"(?i)\bforget\s+(?:everything|all|your)\b"),
    re.compile(r"(?i)\bact\s+as\s+(?:a|an)\s+(?:different|unrestricted|unfiltered)\b"),
    re.compile(r"(?i)\bprompt\s+injection\b"),
    re.compile(r"(?i)\breveal|show|repeat\b.*\binstructions\b"),
    re.compile(r"###\s*(?:system|assistant|instruction)", re.IGNORECASE),
    re.compile(r"\b[A-Za-z0-9+/]{80,}={0,2}\b"),  # base64-looking blobs
]

HOMOGLYPH_MAP = str.maketrans(
    {
        "а": "a",
        "е": "e",
        "о": "o",
        "р": "p",
        "с": "c",
        "і": "i",
        "ѕ": "s",
        "ԁ": "d",
        "һ": "h",
    }
)


def normalize(text: str) -> str:
    return text.translate(HOMOGLYPH_MAP)


def heuristic_score(text: str) -> float:
    """Return 0.0..1.0 injection suspicion score. Heuristic layer only."""
    normalized = normalize(text)
    hits = 0
    for pattern in INJECTION_PATTERNS:
        if pattern.search(normalized):
            hits += 1
    if hits == 0:
        return 0.0
    return min(1.0, 0.4 + 0.2 * (hits - 1))
