"""The real SQLAlchemy ledger is checked on an isolated local SQLite database.

These checks cover atomic CAS and encryption, not PostgreSQL deployment acceptance.
"""

import asyncio
from uuid import uuid4

import pytest
from cryptography.fernet import Fernet
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from banking_shared.jwt_identity import CustomerPrincipal as Principal
from banking_service.action_store import ActionStore
from banking_shared.service_action_tables import metadata, actions, events
from banking_shared.service_action_schemas import ActionPreview


async def test_durable_ledger_dispatches_once_under_concurrent_approval(
    tmp_path, monkeypatch, isolated_settings
):
    isolated_settings.action_encryption_key = Fernet.generate_key().decode()
    engine = create_async_engine(
        "sqlite+aiosqlite:///" + str(tmp_path / "ledger.sqlite"),
        connect_args={"timeout": 30},
        execution_options={"schema_translate_map": {"support": None}},
    )
    maker = async_sessionmaker(engine, expire_on_commit=False)
    from banking_service import action_store

    monkeypatch.setattr(action_store, "get_sessionmaker", lambda: maker)
    async with engine.begin() as connection:
        await connection.run_sync(
            lambda conn: metadata.create_all(conn, tables=[actions, events])
        )
    store = ActionStore(memory=False)
    principal = Principal("user-1", "customer-1", 1, "en")
    intent = ActionPreview(
        operation="change_address",
        parameters={
            "street": "123 Private Street",
            "city": "Toronto",
            "postal_code": "M1M1M1",
            "country": "CA",
        },
        idempotency_key=uuid4(),
    )
    row = await store.create(intent, principal, "Change address")
    assert "Private Street" not in row["encrypted_payload"]
    assert store.payload(row)["street"] == "123 Private Street"
    results = await asyncio.gather(
        *(store.claim(row["action_id"], principal, True) for _ in range(8))
    )
    assert sum(dispatch for _, dispatch in results) == 1
    duplicate_intent = ActionPreview(
        operation=intent.operation,
        parameters=intent.parameters,
        idempotency_key=uuid4(),
    )
    duplicate = await store.create(duplicate_intent, principal, "Change address")
    assert duplicate["action_id"] == row["action_id"]
    complete = await store.finish(
        row["action_id"], principal, "COMPLETED", "BANK-REF", "BANK_ADAPTER"
    )
    assert complete["encrypted_payload"] == ""
    resumed = ActionStore(memory=False)
    recovered = await resumed.get(row["action_id"], principal)
    assert recovered["status"] == "COMPLETED"
    _, dispatch = await resumed.claim(row["action_id"], principal, True)
    assert not dispatch
    history = await store.history(row["action_id"], principal)
    assert [event["status"] for event in history] == [
        "AWAITING_CONSENT",
        "EXECUTING",
        "COMPLETED",
    ]
    other = Principal("user-2", "customer-2", 1, "en")
    with pytest.raises(PermissionError):
        await resumed.get(row["action_id"], other)
    await engine.dispose()
