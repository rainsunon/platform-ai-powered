"""Sanitize per-call model context, including untrusted MCP result prose."""

from collections.abc import Awaitable, Callable
from copy import copy
import json
from typing import Any

from agent_framework import ChatContext, ChatMiddleware, Content
from banking_shared.privacy import redact_user_text
from app.observability.runtime import observer

# These values are operational capabilities/identifiers, not display prose.
# Service ownership and consent validation remain authoritative.
_PROTOCOL_FIELDS = frozenset(
    {
        "proposalToken",
        "proposal_token",
        "previewToken",
        "preview_token",
        "product_number",
        "lookup_product_number",
        "accountNumber",
        "accountId",
        "productId",
        "transactionId",
        "caseId",
        "call_id",
        "request_id",
    }
)
_PERSONAL_FIELDS = frozenset(
    {
        "email",
        "phone",
        "telephone",
        "address",
        "first_name",
        "last_name",
        "customer_name",
        "password",
        "authorization",
        "api_key",
        "ssn",
        "document_number",
        "secret",
        "client_secret",
        "access_token",
        "refresh_token",
        "id_token",
        "pin",
        "cvv",
        "otp",
        "street",
        "postal_code",
        "pan", "card_number", "cardnumber", "national_id", "tax_id", "bank_api_key", "jwt_secret_key", "action_encryption_key", "action_fingerprint_key", "verification_reference",
        "accountholderfullname",
        "username",
        "fullname",
        "full_name",
    }
)


def sanitize(value: Any, key: str = "") -> Any:
    if key.lower() in _PERSONAL_FIELDS:
        return "[REDACTED_PERSONAL_DATA]"
    if key in _PROTOCOL_FIELDS:
        if key in {
            "product_number",
            "lookup_product_number",
            "accountNumber",
            "accountId",
        } and isinstance(value, str):
            return redact_user_text(value)
        return value
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except (ValueError, TypeError):
            return redact_user_text(value)
        if isinstance(decoded, (dict, list)):
            return json.dumps(sanitize(decoded), ensure_ascii=False)
        return redact_user_text(value)
    if isinstance(value, list):
        return [sanitize(item) for item in value]
    if isinstance(value, dict):
        return {field: sanitize(item, field) for field, item in value.items()}
    if isinstance(value, Content):
        item = copy(value)
        if item.type == "text" and item.text:
            item.text = sanitize(item.text)
        return item
    return value


class ModelInputPrivacyMiddleware(ChatMiddleware):
    """Copy model-bound context; never alter caller-owned protocol messages."""

    async def process(
        self, context: ChatContext, call_next: Callable[[], Awaitable[None]]
    ) -> None:
        messages = []
        for source in context.messages:
            message = copy(source)
            message.contents = []
            for original in source.contents:
                content = copy(original)
                if content.type == "text" and content.text:
                    content.text = redact_user_text(content.text)
                elif content.type == "function_result":
                    content.result = sanitize(content.result)
                message.contents.append(content)
            messages.append(message)
        changes = sum(original.to_dict() != sanitized.to_dict() for original, sanitized in zip(context.messages, messages))
        if changes:
            observer.event("pii", "model_input_redacted", changes)
        context.messages = messages
        await call_next()
