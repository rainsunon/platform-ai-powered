from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

from cryptography.fernet import Fernet
from fastapi import HTTPException
import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from banking_shared.ai_tables import outreach, outreach_events, tool_runs
from banking_shared.models import Customer
from app.runtime.mutations import MutationStore
from app.runtime.outreach import Decision, Draft, OutreachStore
from pydantic import SecretStr


@pytest.fixture
async def store(tmp_path):
    # Isolated test ledger only; production requires PostgreSQL and its row locks.
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/ledger.db")
    async with engine.begin() as connection:
        for table in (Customer.__table__, outreach, outreach_events, tool_runs):
            await connection.run_sync(table.create)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions.begin() as session:
        await session.execute(insert(Customer).values(customer_id="c1", email="person@example.com"))
    providers = AsyncMock()
    providers.available = lambda channel: True
    providers.send.return_value = "receipt-1"
    settings = SimpleNamespace(outreach_encryption_key=SecretStr(Fernet.generate_key().decode()))
    yield OutreachStore(sessions, settings, providers), providers, sessions
    await engine.dispose()


def draft(**changes):
    return Draft(customer_id="c1", channel="email", recipient="person@example.com", subject="Your request", body="Exact reviewed message", idempotency_key=changes.pop("key", uuid4()), **changes)


@pytest.mark.asyncio
async def test_pending_draft_is_encrypted_and_never_sends(store):
    ledger, providers, sessions = store
    item = await ledger.create(draft(), "author")
    assert item["status"] == "PENDING"
    providers.send.assert_not_awaited()
    async with sessions() as session:
        raw = (await session.execute(select(outreach))).mappings().one()
        assert "Exact reviewed message" not in raw["encrypted_payload"]
        assert "person@example.com" not in raw["encrypted_payload"]


@pytest.mark.asyncio
async def test_only_independent_human_can_send_once(store):
    ledger, providers, _ = store
    item = await ledger.create(draft(), "author")
    with pytest.raises(HTTPException) as error:
        await ledger.decide(item["id"], Decision(approve=True, version=1), "author")
    assert error.value.status_code == 403
    providers.send.assert_not_awaited()
    sent = await ledger.decide(item["id"], Decision(approve=True, version=1), "reviewer")
    assert sent["status"] == "SENT"
    assert providers.send.await_args.args[0].body == "Exact reviewed message"
    with pytest.raises(HTTPException) as error:
        await ledger.decide(item["id"], Decision(approve=True, version=1), "reviewer")
    assert error.value.status_code == 409
    providers.send.assert_awaited_once()


@pytest.mark.asyncio
async def test_rejection_and_uncertainty_never_resend(store):
    ledger, providers, _ = store
    first = await ledger.create(draft(), "author")
    rejected = await ledger.decide(first["id"], Decision(approve=False, version=1), "reviewer")
    assert rejected["status"] == "REJECTED"
    providers.send.assert_not_awaited()
    second = await ledger.create(draft(), "author")
    providers.send.side_effect = TimeoutError()
    uncertain = await ledger.decide(second["id"], Decision(approve=True, version=1), "reviewer")
    assert uncertain["status"] == "UNCERTAIN"
    with pytest.raises(HTTPException):
        await ledger.decide(second["id"], Decision(approve=True, version=3), "reviewer")
    providers.send.assert_awaited_once()


@pytest.mark.asyncio
async def test_idempotency_rejects_edited_payload(store):
    ledger, _, _ = store
    value = draft()
    original = await ledger.create(value, "author")
    assert (await ledger.create(value, "author"))["id"] == original["id"]
    with pytest.raises(HTTPException) as error:
        await ledger.create(value.model_copy(update={"body": "Changed after submission"}), "author")
    assert error.value.status_code == 409


@pytest.mark.asyncio
async def test_mutation_dispatch_is_not_repeated_after_ambiguous_failure(store):
    _, _, sessions = store
    mutations = MutationStore(sessions)
    call = AsyncMock(side_effect=TimeoutError())
    with pytest.raises(TimeoutError):
        await mutations.execute("owner", "call", call)
    result = await mutations.execute("owner", "call", call)
    assert result == {"error": "UNCERTAIN", "retry_allowed": False}
    call.assert_awaited_once()
