import json
import pytest
from banking_shared.privacy import redact_user_text
from app.guardrails.model_input import sanitize


@pytest.mark.parametrize(
    "text,secret",
    [
        ('{"password":"shortsecret"}', "shortsecret"),
        (
            '{"first_name":"PrivatePerson","street":"123 Private Street"}',
            "PrivatePerson",
        ),
        (
            "-----BEGIN PRIVATE KEY-----\nprivate-material\n-----END PRIVATE KEY-----",
            "private-material",
        ),
        ("postgresql://privateuser:privatepassword@localhost/db", "privatepassword"),
        ('refresh_token="private-refresh-token"', "private-refresh-token"),
        ("my address is 123 Private Street", "Private Street"),
        ("4111 1111 1111 1111 phone 555-123-4567", "4111 1111 1111 1111"),
    ],
)
def test_private_context_is_minimized_idempotently(text, secret):
    safe = redact_user_text(text)
    assert secret not in safe
    assert redact_user_text(safe) == safe


def test_model_tool_pan_is_not_preserved_as_protocol_identifier():
    safe = sanitize(
        {
            "lookup_product_number": "4111111111111111",
            "product_number": "cardref_opaque",
            "accountHolderFullName": "Private Person",
        }
    )
    assert "4111111111111111" not in json.dumps(safe)
    assert "Private Person" not in json.dumps(safe)
    assert safe["product_number"] == "cardref_opaque"


def test_amount_date_and_account_are_not_phone():
    text = "account 100001 USD 120.00 2026-12-26"
    assert redact_user_text(text) == text


def test_explicit_card_and_runtime_secret_fields_are_always_private():
    raw = {"pan": "not-a-luhn-value", "bank_api_key": "synthetic-private-config", "action_encryption_key": "synthetic-private-key"}
    safe = redact_user_text(json.dumps(raw))
    assert all(value not in safe for value in raw.values())
    assert all(value not in json.dumps(sanitize(raw)) for value in raw.values())
