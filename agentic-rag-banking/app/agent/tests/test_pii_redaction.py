"""PII redaction engine contracts for the agentic banking pipeline."""

import pytest

from app.guardrails.pii import mask_agent_text, redact_user_text


@pytest.mark.parametrize("card,masked", [
    ("4111111111111111", "**** **** **** 1111"),
    ("4111 1111 1111 1111", "**** **** **** 1111"),
    ("5500 0000 0000 0004", "**** **** **** 0004"),
    ("340000000000009", "**** **** **** 0009"),
    ("4111111111111111.", "**** **** **** 1111."),
])
def test_full_card_numbers_are_masked_to_their_suffix(card: str, masked: str) -> None:
    assert redact_user_text(card) == masked


def test_embedded_card_number_is_masked_in_place() -> None:
    assert redact_user_text("card 4111111111111111 ok") == "card **** **** **** 1111 ok"


@pytest.mark.parametrize("text,expected", [
    ("My email is jane.doe@bank.com", "My email is [REDACTED_EMAIL]"),
    ("write to john_smith-1@sub.example.org now", "write to [REDACTED_EMAIL] now"),
    ("call +34 600 123 456 today", "call [REDACTED_PHONE] today"),
    ("phone 555-123-4567", "phone [REDACTED_PHONE]"),
    ("dial (555) 123-4567", "dial [REDACTED_PHONE]"),
    ("SSN 123-45-6789 here", "SSN [REDACTED_GOVERNMENT_ID] here"),
    ("CPF 123.456.789-10", "CPF [REDACTED_GOVERNMENT_ID]"),
    ("password=hunter2secret", "password=[REDACTED_CREDENTIAL]"),
    ("api_key: sk-proj-abcdefghijklmnop123", "api_key=[REDACTED_CREDENTIAL]"),
    ("use Bearer abcdefghijklmnop123456 now", "use [REDACTED_CREDENTIAL] now"),
    ("server 10.0.0.1 is down", "server [REDACTED_IP] is down"),
])
def test_sensitive_categories_are_replaced_with_placeholders(
    text: str, expected: str,
) -> None:
    assert redact_user_text(text) == expected


def test_signed_jwt_is_redacted() -> None:
    text = (
        "token eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
        "eyJzdWIiOiIxMjM0NTY3ODkwIn0."
        "dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0GEsUlU"
    )

    assert "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" not in redact_user_text(text)
    assert "[REDACTED_CREDENTIAL]" in redact_user_text(text)


@pytest.mark.parametrize("text", [
    "No reconozco el cargo de $120.00 en Mercado Azul de la cuenta 100001; quiero reportarlo.",
    "2026-06-11, credit card ending 7036, USD 52.10",
    "account 100001 and account 100002",
    "ACCOUNT-SOURCE-NUMBER",
    "**** **** **** 1234",
    "**** 1234",
    "Show my balance for product NUMBER-42",
    "The amount was 123456.78 USD",
])
def test_business_authorized_identifiers_amounts_and_dates_are_untouched(
    text: str,
) -> None:
    assert redact_user_text(text) == text


@pytest.mark.parametrize("text", [
    "1234567812345678",  # Luhn-invalid 16 digits
    "100001 100002 100003",  # Multiple 6-digit accounts are not one card
    "2026-06-11",  # Calendar date
    "12345",  # Short number
])
def test_non_card_digit_runs_are_not_masked(text: str) -> None:
    assert redact_user_text(text) == text


def test_redaction_is_idempotent() -> None:
    text = "card 4111111111111111 email a@b.com phone +1 555 123 4567"
    once = redact_user_text(text)
    twice = redact_user_text(once)

    assert once == twice
    assert "[REDACTED_EMAIL]" in once
    assert "[REDACTED_PHONE]" in once
    assert "**** **** **** 1111" in once


def test_mask_agent_text_masks_all_recognized_personal_data() -> None:
    assert mask_agent_text("Your card 4111111111111111") == "Your card **** **** **** 1111"
    assert mask_agent_text("key api_key=supersecretvalue123") == (
        "key api_key=[REDACTED_CREDENTIAL]"
    )
    # Output and input apply the same conservative privacy policy.
    assert mask_agent_text("Contact support at help@bank.com") == (
        "Contact support at [REDACTED_EMAIL]"
    )
    assert mask_agent_text("Your balance is USD 120.00") == "Your balance is USD 120.00"
    assert mask_agent_text("") == ""


def test_mask_agent_text_is_idempotent() -> None:
    once = mask_agent_text("Card 4111111111111111 and token=abcdef1234567890")

    assert mask_agent_text(once) == once


@pytest.mark.parametrize("value", ["password=a", "password is short", "senha=x", "contraseña=secreto", "cvv=123", "pin=1234", "Bearer short-token"])
def test_short_and_localized_credentials_are_never_echoed(value: str) -> None:
    assert "[REDACTED_CREDENTIAL]" in redact_user_text(value)
    assert redact_user_text(value) == mask_agent_text(value)
