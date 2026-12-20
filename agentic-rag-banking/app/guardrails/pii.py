"""PII detection, masking, and token vault (banking-focused).

Fail-closed: detector errors propagate; content never passes unscreened.
"""

from __future__ import annotations

import re
import time
import uuid
from dataclasses import dataclass

from app.graph.state import PiiFinding

PAN_RE = re.compile(r"\b(?:\d[ -]?){13,19}\b")
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}(?:[A-Z0-9]{10,30})\b")
SWIFT_RE = re.compile(r"\b[A-Z]{6}[A-Z0-9]{2}[A-Z0-9]{3}\b")
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
ACCOUNT_CONTEXT_RE = re.compile(
    r"(?i)(?:acct|account|a/c)\s*(?:no\.?|number|#)?\s*[:#]?\s*(\d{6,17})\b"
)
EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
PHONE_RE = re.compile(r"(?:\+\d{1,3}[- .]?)?\(?\d{3}\)?[- .]?\d{3}[- .]?\d{4}\b")
CVV_CONTEXT_RE = re.compile(r"(?i)\bcvv\d?\b[:\s]*\d{3,4}\b")
IP_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")


def _luhn_ok(digits: str) -> bool:
    total = 0
    parity = len(digits) % 2
    for i, ch in enumerate(digits):
        d = int(ch)
        if i % 2 == parity:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def _iban_mod97_ok(value: str) -> bool:
    rearranged = value[4:] + value[:4]
    numerator = int("".join(str(int(c, 36)) for c in rearranged))
    return numerator % 97 == 1


@dataclass
class MaskResult:
    masked_text: str
    findings: list[PiiFinding]
    token_map: dict[str, str]  # token -> original (kept in vault only, never logged)


class PiiDetector:
    """Regex-based banking PII detector with checksum validation to cut false positives."""

    def detect_and_mask(self, text: str) -> MaskResult:
        findings: list[PiiFinding] = []
        replacements: list[tuple[str, int, int]] = []
        token_map: dict[str, str] = {}
        counters: dict[str, int] = {}

        def register(entity: str, start: int, end: int, replacement: str) -> None:
            counters[entity] = counters.get(entity, 0) + 1
            token = f"[{entity}_{counters[entity]}]"
            token_map[token] = replacement
            replacements.append((token, start, end))
            findings.append(PiiFinding(type=entity, span=(start, end)))

        for m in PAN_RE.finditer(text):
            digits = re.sub(r"\D", "", m.group(0))
            if 13 <= len(digits) <= 19 and _luhn_ok(digits):
                register("PAN", m.start(), m.end(), m.group(0))

        for m in IBAN_RE.finditer(text):
            value = m.group(0).replace(" ", "")
            if _iban_mod97_ok(value):
                register("IBAN", m.start(), m.end(), m.group(0))

        for m in SWIFT_RE.finditer(text):
            register("SWIFT", m.start(), m.end(), m.group(0))

        for m in SSN_RE.finditer(text):
            register("SSN", m.start(), m.end(), m.group(0))

        for m in CVV_CONTEXT_RE.finditer(text):
            register("CVV", m.start(), m.end(), m.group(0))

        for m in ACCOUNT_CONTEXT_RE.finditer(text):
            register("ACCOUNT", m.start(1), m.end(1), m.group(1))

        for m in EMAIL_RE.finditer(text):
            register("EMAIL", m.start(), m.end(), m.group(0))

        for m in PHONE_RE.finditer(text):
            digits = re.sub(r"\D", "", m.group(0))
            if 10 <= len(digits) <= 13:
                register("PHONE", m.start(), m.end(), m.group(0))

        for m in IP_RE.finditer(text):
            if all(0 <= int(o) <= 255 for o in m.group(0).split(".")):
                register("IP", m.start(), m.end(), m.group(0))

        masked = text
        for token, start, end in sorted(replacements, key=lambda r: -r[1]):
            masked = masked[:start] + token + masked[end:]
        return MaskResult(masked_text=masked, findings=findings, token_map=token_map)


class TokenVault:
    """In-memory, TTL-bound token map keyed by trace_id. Never persisted or logged."""

    def __init__(self, ttl_s: int) -> None:
        self._ttl_s = ttl_s
        self._store: dict[str, tuple[float, dict[str, str]]] = {}

    def put(self, trace_id: str, token_map: dict[str, str]) -> None:
        self._store[str(trace_id)] = (time.monotonic(), token_map)
        self._evict()

    def lookup(self, trace_id: str) -> dict[str, str] | None:
        entry = self._store.get(str(trace_id))
        if not entry:
            return None
        stored_at, token_map = entry
        if time.monotonic() - stored_at > self._ttl_s:
            del self._store[str(trace_id)]
            return None
        return token_map

    def _evict(self) -> None:
        now = time.monotonic()
        expired = [k for k, (t, _) in self._store.items() if now - t > self._ttl_s]
        for k in expired:
            del self._store[k]

    @staticmethod
    def new_trace_id() -> str:
        return str(uuid.uuid4())
