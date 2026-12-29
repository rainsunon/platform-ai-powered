"""Compatibility exports for the shared banking privacy policy."""
from banking_shared.privacy import (
    REDACTED_EMAIL, REDACTED_PHONE, REDACTED_GOVERNMENT_ID,
    REDACTED_CREDENTIAL, REDACTED_IP, mask_agent_text, redact_user_text,
)

__all__ = [
    "REDACTED_EMAIL", "REDACTED_PHONE", "REDACTED_GOVERNMENT_ID",
    "REDACTED_CREDENTIAL", "REDACTED_IP", "mask_agent_text", "redact_user_text",
]
