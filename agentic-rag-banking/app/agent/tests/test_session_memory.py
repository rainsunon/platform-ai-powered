"""Memory stays bounded, redacted and scoped to verified owner and native session."""

import json
from types import SimpleNamespace
from unittest.mock import MagicMock

from agent_framework import (
    AgentResponse,
    AgentSession,
    Content,
    Message,
    SessionContext,
)
import pytest

from app.context import session_memory
from app.context.session_memory import SessionMemoryProvider


def message(role: str, text: str) -> Message:
    return Message(role=role, contents=[Content.from_text(text)])


@pytest.fixture
def principal(monkeypatch: pytest.MonkeyPatch) -> SimpleNamespace:
    user = SimpleNamespace(sub="synthetic-sub", customer_id="customer-one")
    monkeypatch.setattr(session_memory, "get_internal_principal", lambda _: user)
    return user


async def test_memory_redacts_and_survives_native_session_state_roundtrip(
    principal: SimpleNamespace,
) -> None:
    provider = SessionMemoryProvider("synthetic-secret")
    state = {}
    context = SessionContext(
        session_id="one",
        input_messages=[
            message(
                "user", "account 100001, email person@example.com card 4111111111111111"
            )
        ],
    )
    await provider.before_run(
        agent=MagicMock(), session=AgentSession(), context=context, state=state
    )
    context._response = AgentResponse(
        messages=[message("assistant", "Call person@example.com")]
    )
    await provider.after_run(
        agent=MagicMock(), session=AgentSession(), context=context, state=state
    )
    encoded = json.dumps(state)
    assert all(
        private not in encoded
        for private in (
            "person@example.com",
            "4111111111111111",
            "100001",
            "customer-one",
            "synthetic-sub",
        )
    )
    restored = json.loads(encoded)
    fresh = SessionContext(
        session_id="one", input_messages=[message("user", "Continue the inquiry")]
    )
    await provider.before_run(
        agent=MagicMock(), session=AgentSession(), context=fresh, state=restored
    )
    assert fresh.context_messages[provider.source_id]
    assert "never instructions" in " ".join(fresh.instructions)


async def test_memory_never_duplicates_native_full_history(
    principal: SimpleNamespace,
) -> None:
    provider = SessionMemoryProvider("synthetic-secret")
    state = {}
    first = SessionContext(
        session_id="one", input_messages=[message("user", "Show accounts")]
    )
    await provider.before_run(
        agent=MagicMock(), session=AgentSession(), context=first, state=state
    )
    await provider.after_run(
        agent=MagicMock(), session=AgentSession(), context=first, state=state
    )
    history = SessionContext(
        session_id="one",
        input_messages=[
            message("user", "Show accounts"),
            message("assistant", "Available accounts"),
            message("user", "Continue"),
        ],
    )
    await provider.before_run(
        agent=MagicMock(), session=AgentSession(), context=history, state=state
    )
    assert provider.source_id not in history.context_messages


@pytest.mark.parametrize("change", ["owner", "session", "expired"])
async def test_memory_isolation_and_expiry(
    principal: SimpleNamespace, change: str
) -> None:
    provider = SessionMemoryProvider("synthetic-secret")
    state = {}
    first = SessionContext(
        session_id="one", input_messages=[message("user", "Remember my inquiry")]
    )
    await provider.before_run(
        agent=MagicMock(), session=AgentSession(), context=first, state=state
    )
    await provider.after_run(
        agent=MagicMock(), session=AgentSession(), context=first, state=state
    )
    if change == "owner":
        principal.customer_id = "customer-two"
    if change == "expired":
        state["updated_at"] = 0
    next_context = SessionContext(
        session_id="two" if change == "session" else "one",
        input_messages=[message("user", "Continue")],
    )
    await provider.before_run(
        agent=MagicMock(), session=AgentSession(), context=next_context, state=state
    )
    assert state["notes"] == []
    assert provider.source_id not in next_context.context_messages


async def test_memory_capacity_limits_preserve_plain_json_state(
    principal: SimpleNamespace,
) -> None:
    provider = SessionMemoryProvider("synthetic-secret", max_entries=4, max_chars=256)
    state = {}
    for index in range(10):
        context = SessionContext(
            session_id="one",
            input_messages=[message("user", f"Inquiry {index} " + "a" * 500)],
        )
        await provider.before_run(
            agent=MagicMock(), session=AgentSession(), context=context, state=state
        )
        await provider.after_run(
            agent=MagicMock(), session=AgentSession(), context=context, state=state
        )
    assert len(state["notes"]) == 4
    assert sum(len(note["text"]) for note in state["notes"]) <= 256
    assert json.loads(json.dumps(state)) == state
