"""PII detection and redaction for the agentic banking pipeline.

Two enforcement points share this engine:

1. Input redaction (``redact_user_text``): applied to every user-authored text
   message when a Responses request is converted into a workflow turn, before
   the text becomes model-visible context, a workflow checkpoint or persisted
   conversation evidence.
2. Output masking (``mask_agent_text``): applied by the agent-level guardrail
   middleware to model-generated text, so a full card number or credential that
   slipped through instruction-level rules never reaches the client.

Business-authorized identifiers are deliberately preserved: bank account
product numbers (short digit or alphanumeric values such as ``100001`` or
``ACCOUNT-SOURCE-NUMBER``) and already-masked card numbers pass through
untouched. Only Luhn-valid 13-19 digit card numbers, emails, phone numbers,
government identifiers, credentials and IPv4 addresses are redacted. A redacted
card number keeps only its final four digits so card suffix discovery
(``discoverCardsBySuffix``) remains usable.
"""

from __future__ import annotations

import re
import json

REDACTED_EMAIL = "[REDACTED_EMAIL]"
REDACTED_PHONE = "[REDACTED_PHONE]"
REDACTED_GOVERNMENT_ID = "[REDACTED_GOVERNMENT_ID]"
REDACTED_CREDENTIAL = "[REDACTED_CREDENTIAL]"
REDACTED_IP = "[REDACTED_IP]"

_MASKED_CARD_TEMPLATE = "**** **** **** {last_four}"

# 13-19 digits, optionally separated by single spaces or dashes, not embedded
# in a longer digit, word or dash-delimited run. Luhn validation plus
# card-style grouping (contiguous or four-digit groups) separates card numbers
# from account identifiers and transaction references.
_CARD_CANDIDATE = re.compile(r"(?<![\w-])\d(?:[ -]?\d){12,18}(?![\w-])")

_EMAIL = re.compile(
    r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b"
)
# SSN-style government identifiers and CPF-style national identifiers.
_GOVERNMENT_ID = re.compile(r"(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)")
_CPF = re.compile(r"(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)")
# Phone numbers require separator-delimited groups (a leading plus, dashes,
# spaces or parentheses). Bare digit runs are never treated as phone numbers so
# account numbers and amounts are untouched. The leading group is 2-3 digits,
# which excludes calendar dates such as 2026-06-11.
_PHONE = re.compile(
    r"(?<![\w+.\d-])(?!\d{1,3}\.\d{2}\b)(?:\+\d{1,3}[ .-]?)?\(?\d{2,3}\)?[ .-]\d{2,4}[ .-]\d{2,4}(?:[ .-]\d{2,4})?(?!\d)"
)
_IPV4 = re.compile(
    r"(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}"
    r"(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d.])"
)
# Signed JWTs, long bearer values, OpenAI-style keys and explicit key/value
# credentials. Values under 16 characters are not treated as bearer material.
_JWT = re.compile(r"\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{6,}\b")
_BEARER = re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._~+/-]+\b")
_SECRET_KEY = re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}\b")
_KEY_VALUE = re.compile(
    r"(?i)\b(password|passwd|contraseña|senha|secret|api[_-]?key|access[_-]?token|pin|cvv|otp)\b\s*(?:[=:]|is\b)\s*"
    r"(\"[^\"\n]{1,}\"|'[^'\n]{1,}'|[^\s,;\"']{1,})"
)


def _luhn_valid(digits: str) -> bool:
    total = 0
    double = False
    for char in reversed(digits):
        value = ord(char) - 48
        if double:
            value *= 2
            if value > 9:
                value -= 9
        total += value
        double = not double
    return total % 10 == 0


def _is_card_pan(candidate: str) -> bool:
    compact = candidate.replace(" ", "").replace("-", "")
    if not 13 <= len(compact) <= 19:
        return False
    if " " in candidate or "-" in candidate:
        groups = [group for group in re.split(r"[ -]", candidate) if group]
        if not (
            all(len(group) == 4 for group in groups)
            or [len(group) for group in groups]
            in ([4, 6, 5], [4, 6, 4], [4, 4, 4, 4, 3])
        ):
            return False
    return _luhn_valid(compact)


def _mask_card(match: re.Match[str]) -> str:
    candidate = match.group(0)
    if not _is_card_pan(candidate):
        return candidate
    compact = candidate.replace(" ", "").replace("-", "")
    return _MASKED_CARD_TEMPLATE.format(last_four=compact[-4:])


# Bounded contextual detectors; structured private action data never enters chat.
_PRIVATE_KEY = re.compile(
    r"-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----|\Z)"
)
_CONNECTION = re.compile(
    r"\b(?:postgres(?:ql)?(?:\+\w+)?|mysql|mongodb(?:\+srv)?|redis)://[^\s\"']+", re.I
)
_CONTEXT_PERSON = re.compile(
    r"(?i)\b(?:my name is|me llamo|meu nome é)\s+[^\n,;.!?]{2,100}"
)
_CONTEXT_ADDRESS = re.compile(
    r"(?i)\b(?:my address is|new address[:=]|mi dirección es|meu endereço é)\s*[^\n;]{3,200}"
)
_EXTRA_SECRET = re.compile(
    r"(?i)\b(?:password|passwd|api[_-]?key|access[_-]?token|refresh_token|id_token|client_secret|database_url|secret|pin|cvv|otp)\b[\"']?\s*(?:[:=]|is\b)\s*(?:\"[^\"\n]+\"|'[^'\n]+'|[^\s,;]+)"
)
_IBAN = re.compile(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){10,30}\b")


def redact_user_text(text: str) -> str:
    """Minimize prose without preserving partial overlapping secrets or PANs."""
    if not text:
        return text
    if len(text) > 1_000_000:
        raise ValueError("PII_INPUT_LIMIT")
    try:
        structured = json.loads(text)
    except (ValueError, TypeError):
        structured = None
    if isinstance(structured, (dict, list)):
        private = {
            "email",
            "phone",
            "telephone",
            "address",
            "street",
            "postal_code",
            "first_name",
            "last_name",
            "customer_name",
            "full_name",
            "fullname",
            "accountholderfullname",
            "username",
            "password",
            "secret",
            "authorization",
            "api_key",
            "access_token",
            "refresh_token",
            "client_secret",
            "id_token",
            "ssn",
            "document_number",
            "pan", "card_number", "cardnumber", "national_id", "tax_id", "bank_api_key", "jwt_secret_key", "action_encryption_key", "action_fingerprint_key", "verification_reference",
            "pin",
            "cvv",
        }

        def clean(value):
            if isinstance(value, dict):
                return {
                    key: "[REDACTED_PERSONAL_DATA]"
                    if key.lower() in private
                    else clean(item)
                    for key, item in value.items()
                }
            if isinstance(value, list):
                return [clean(item) for item in value]
            return redact_user_text(value) if isinstance(value, str) else value

        cleaned = clean(structured)
        return (
            json.dumps(cleaned, ensure_ascii=False) if cleaned != structured else text
        )
    spans = []
    for pattern, replacement in (
        (_PRIVATE_KEY, REDACTED_CREDENTIAL),
        (_CONNECTION, REDACTED_CREDENTIAL),
        (_JWT, REDACTED_CREDENTIAL),
        (_BEARER, REDACTED_CREDENTIAL),
        (_SECRET_KEY, REDACTED_CREDENTIAL),
        (_EXTRA_SECRET, REDACTED_CREDENTIAL),
        (_CPF, REDACTED_GOVERNMENT_ID),
        (_GOVERNMENT_ID, REDACTED_GOVERNMENT_ID),
        (_EMAIL, REDACTED_EMAIL),
        (_PHONE, REDACTED_PHONE),
        (_IPV4, REDACTED_IP),
        (_CONTEXT_PERSON, "[REDACTED_PERSON]"),
        (_CONTEXT_ADDRESS, "[REDACTED_ADDRESS]"),
    ):
        spans.extend((m.start(), m.end(), replacement) for m in pattern.finditer(text))
    for m in _KEY_VALUE.finditer(text):
        spans.append((m.start(), m.end(), f"{m.group(1)}={REDACTED_CREDENTIAL}"))
    for m in _CARD_CANDIDATE.finditer(text):
        if _is_card_pan(m.group()):
            spans.append((m.start(), m.end(), _mask_card(m)))
    for m in _IBAN.finditer(text):
        compact = m.group().replace(" ", "")
        if not 15 <= len(compact) <= 34:
            continue
        rem = 0
        for char in compact[4:] + compact[:4]:
            for digit in str(int(char, 36)):
                rem = (rem * 10 + int(digit)) % 97
        if rem == 1:
            spans.append((m.start(), m.end(), "[REDACTED_IBAN]"))
    merged = []
    for start, end, replacement in sorted(spans, key=lambda item: (item[0], -item[1])):
        if merged and start < merged[-1][1]:
            left, right, old = merged[-1]
            merged[-1] = (
                left,
                max(right, end),
                replacement
                if end - start > right - left
                or (start == left and end == right and "=" in replacement)
                else old,
            )
        else:
            merged.append((start, end, replacement))
    result, cursor = [], 0
    for start, end, replacement in merged:
        result.extend((text[cursor:start], replacement))
        cursor = end
    result.append(text[cursor:])
    return "".join(result)


def mask_agent_text(text: str) -> str:
    """Apply the same privacy policy to generated prose as to user input.

    Structured protocol capabilities are handled separately by the caller.
    """
    return redact_user_text(text)


def redact_responses_payload(payload: dict[str, object]) -> dict[str, object]:
    """Copy and sanitize conversation text without rewriting protocol identifiers.

    No arbitrary recursive string replacement: call IDs, signed continuation and
    consent tokens must survive byte-for-byte. Only allowlisted text fields are
    considered customer/model prose. Other input types are rejected by the BFF.
    """
    from copy import deepcopy

    result = deepcopy(payload)
    source = result.get("input")
    if isinstance(source, str):
        result["input"] = redact_user_text(source)
    elif isinstance(source, list):
        for item in source:
            if not isinstance(item, dict):
                continue
            content = item.get("content")
            if isinstance(content, str):
                item["content"] = redact_user_text(content)
            elif isinstance(content, list):
                for part in content:
                    if (
                        isinstance(part, dict)
                        and part.get("type") in {"input_text", "output_text", "text"}
                        and isinstance(part.get("text"), str)
                    ):
                        part["text"] = redact_user_text(part["text"])
    return result
