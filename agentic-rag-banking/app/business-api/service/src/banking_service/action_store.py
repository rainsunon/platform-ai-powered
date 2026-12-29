"""Encrypted intent custody and atomic single-dispatch consent transitions."""

import asyncio
import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from cryptography.fernet import Fernet
from sqlalchemy import insert, select, update
from sqlalchemy.exc import IntegrityError

from banking_shared.jwt_identity import CustomerPrincipal as Principal
from banking_shared.service_action_schemas import ActionPreview
from banking_service.action_config import get_settings
from banking_service.action_database import get_sessionmaker
from banking_shared.service_action_tables import actions, events, ACTIVE_STATUSES


class ActionConflict(Exception):
    pass


class ActionStore:
    def __init__(self, memory: bool = False) -> None:
        self.memory = memory
        settings = get_settings()
        key = settings.action_encryption_key
        if not key and not memory:
            raise RuntimeError("ACTION_ENCRYPTION_KEY_REQUIRED")
        self._key = key.encode() if key else Fernet.generate_key()
        self._cipher = Fernet(self._key)
        fingerprint_key = settings.action_fingerprint_key
        if not memory and len(fingerprint_key) < 32:
            raise RuntimeError("ACTION_FINGERPRINT_KEY_REQUIRED")
        self._fingerprint_key = (
            fingerprint_key.encode() if fingerprint_key else self._key
        )
        self._rows: dict[str, dict[str, Any]] = {}
        self._events: dict[str, list[dict[str, Any]]] = {}
        self._lock = asyncio.Lock()

    def payload(self, row: dict[str, Any]) -> dict[str, Any]:
        return json.loads(
            self._cipher.decrypt(row["encrypted_payload"].encode()).decode()
        )

    @staticmethod
    def public(row: dict[str, Any]) -> dict[str, Any]:
        return {
            key: row[key]
            for key in (
                "action_id",
                "operation",
                "status",
                "version",
                "summary",
                "created_at",
                "expires_at",
                "bank_reference",
                "data_source",
            )
        }

    @staticmethod
    def _event(row: dict[str, Any]) -> dict[str, Any]:
        return {
            "event_id": str(uuid4()),
            "action_id": row["action_id"],
            "status": row["status"],
            "version": row["version"],
            "created_at": datetime.now(UTC),
        }

    @staticmethod
    def _owned(row: dict[str, Any] | None, principal: Principal) -> dict[str, Any]:
        if (
            row is None
            or row["owner_key"] != principal.owner_key
            or row["customer_id"] != principal.customer_id
        ):
            raise PermissionError("ACTION_UNAVAILABLE")
        return dict(row)

    async def expire(self, principal: Principal) -> None:
        """Discard expired private previews when this owner's ledger is accessed."""
        now = datetime.now(UTC)
        if self.memory:
            async with self._lock:
                for row in self._rows.values():
                    if (
                        row["owner_key"] == principal.owner_key
                        and row["customer_id"] == principal.customer_id
                        and row["status"] == "AWAITING_CONSENT"
                        and row["expires_at"] <= now
                    ):
                        row.update(
                            status="EXPIRED",
                            version=row["version"] + 1,
                            encrypted_payload="",
                        )
                        self._events[row["action_id"]].append(self._event(row))
            return
        async with get_sessionmaker()() as session:
            expired = (
                (
                    await session.execute(
                        update(actions)
                        .where(
                            actions.c.owner_key == principal.owner_key,
                            actions.c.customer_id == principal.customer_id,
                            actions.c.status == "AWAITING_CONSENT",
                            actions.c.expires_at <= now,
                        )
                        .values(
                            status="EXPIRED",
                            version=actions.c.version + 1,
                            encrypted_payload="",
                        )
                        .returning(actions)
                    )
                )
                .mappings()
                .all()
            )
            for row in expired:
                await session.execute(insert(events).values(**self._event(dict(row))))
            await session.commit()

    async def create(
        self, intent: ActionPreview, principal: Principal, summary: str
    ) -> dict[str, Any]:
        await self.expire(principal)
        serialized = json.dumps(
            intent.parameters, sort_keys=True, separators=(",", ":")
        )
        fingerprint = hmac.new(
            self._fingerprint_key,
            (intent.operation + serialized).encode(),
            hashlib.sha256,
        ).hexdigest()
        now = datetime.now(UTC)
        row = {
            "action_id": str(uuid4()),
            "owner_key": principal.owner_key,
            "customer_id": principal.customer_id,
            "identity_version": principal.identity_version,
            "operation": intent.operation,
            "idempotency_key": str(intent.idempotency_key),
            "fingerprint": fingerprint,
            "encrypted_payload": self._cipher.encrypt(serialized.encode()).decode(),
            "summary": summary,
            "status": "AWAITING_CONSENT",
            "version": 1,
            "created_at": now,
            "expires_at": now + timedelta(seconds=get_settings().action_ttl_s),
            "bank_reference": None,
            "data_source": None,
        }

        def same(existing: dict[str, Any]) -> dict[str, Any]:
            if not hmac.compare_digest(existing["fingerprint"], fingerprint):
                raise ActionConflict("IDEMPOTENCY_CONFLICT")
            return self._owned(existing, principal)

        if self.memory:
            async with self._lock:
                existing = next(
                    (
                        item
                        for item in self._rows.values()
                        if item["owner_key"] == principal.owner_key
                        and item["idempotency_key"] == row["idempotency_key"]
                    ),
                    None,
                )
                if existing:
                    return same(existing)
                active = next(
                    (
                        item
                        for item in self._rows.values()
                        if item["owner_key"] == principal.owner_key
                        and item["customer_id"] == principal.customer_id
                        and item["fingerprint"] == fingerprint
                        and item["status"] in ACTIVE_STATUSES
                    ),
                    None,
                )
                if active:
                    return same(active)
                if len(self._rows) >= 1000:
                    raise ActionConflict("ACTION_CAPACITY")
                self._rows[row["action_id"]] = row
                self._events[row["action_id"]] = [self._event(row)]
                return dict(row)
        async with get_sessionmaker()() as session:
            try:
                await session.execute(insert(actions).values(**row))
                await session.execute(insert(events).values(**self._event(row)))
                await session.commit()
                return row
            except IntegrityError:
                await session.rollback()
                existing = (
                    (
                        await session.execute(
                            select(actions).where(
                                actions.c.owner_key == principal.owner_key,
                                actions.c.idempotency_key == row["idempotency_key"],
                            )
                        )
                    )
                    .mappings()
                    .first()
                )
                if existing is None:
                    existing = (
                        (
                            await session.execute(
                                select(actions).where(
                                    actions.c.owner_key == principal.owner_key,
                                    actions.c.customer_id == principal.customer_id,
                                    actions.c.fingerprint == fingerprint,
                                    actions.c.status.in_(ACTIVE_STATUSES),
                                )
                            )
                        )
                        .mappings()
                        .first()
                    )
                if existing is None:
                    raise ActionConflict("ACTION_CONFLICT") from None
                return same(dict(existing))

    async def get(self, action_id: str, principal: Principal) -> dict[str, Any]:
        if self.memory:
            return self._owned(self._rows.get(action_id), principal)
        async with get_sessionmaker()() as session:
            row = (
                (
                    await session.execute(
                        select(actions).where(actions.c.action_id == action_id)
                    )
                )
                .mappings()
                .first()
            )
            return self._owned(dict(row) if row else None, principal)

    async def recent(self, principal: Principal) -> list[dict[str, Any]]:
        await self.expire(principal)
        if self.memory:
            rows = sorted(
                (
                    row
                    for row in self._rows.values()
                    if row["owner_key"] == principal.owner_key
                    and row["customer_id"] == principal.customer_id
                ),
                key=lambda row: row["created_at"],
                reverse=True,
            )[:100]
        else:
            async with get_sessionmaker()() as session:
                rows = (
                    (
                        await session.execute(
                            select(actions)
                            .where(
                                actions.c.owner_key == principal.owner_key,
                                actions.c.customer_id == principal.customer_id,
                            )
                            .order_by(actions.c.created_at.desc(), actions.c.action_id)
                            .limit(100)
                        )
                    )
                    .mappings()
                    .all()
                )
        return [self.public(dict(row)) for row in rows]

    async def claim(
        self, action_id: str, principal: Principal, approve: bool
    ) -> tuple[dict[str, Any], bool]:
        def decide(row: dict[str, Any]) -> bool:
            if row["status"] != "AWAITING_CONSENT":
                return False
            if approve and row["identity_version"] != principal.identity_version:
                raise ActionConflict("CONSENT_IDENTITY_CHANGED")
            if row["expires_at"] <= datetime.now(UTC):
                row["status"] = "EXPIRED"
                row["encrypted_payload"] = ""
            else:
                row["status"] = "EXECUTING" if approve else "DECLINED"
                if not approve:
                    row["encrypted_payload"] = ""
            row["version"] += 1
            return row["status"] == "EXECUTING"

        if self.memory:
            async with self._lock:
                row = self._owned(self._rows.get(action_id), principal)
                dispatch = decide(row)
                if row["version"] != self._rows[action_id]["version"]:
                    self._rows[action_id] = row
                    self._events[action_id].append(self._event(row))
                return row, dispatch
        async with get_sessionmaker()() as session:
            source = (
                (
                    await session.execute(
                        select(actions).where(actions.c.action_id == action_id)
                    )
                )
                .mappings()
                .first()
            )
            row = self._owned(dict(source) if source else None, principal)
            version = row["version"]
            dispatch = decide(row)
            if row["version"] == version:
                return row, False
            changed = (
                (
                    await session.execute(
                        update(actions)
                        .where(
                            actions.c.action_id == action_id,
                            actions.c.owner_key == principal.owner_key,
                            actions.c.customer_id == principal.customer_id,
                            actions.c.status == "AWAITING_CONSENT",
                            actions.c.version == version,
                        )
                        .values(
                            status=row["status"],
                            version=row["version"],
                            encrypted_payload=row["encrypted_payload"]
                            if dispatch
                            else "",
                        )
                        .returning(actions)
                    )
                )
                .mappings()
                .first()
            )
            if changed is None:
                await session.rollback()
                return await self.get(action_id, principal), False
            row = dict(changed)
            await session.execute(insert(events).values(**self._event(row)))
            await session.commit()
            return row, dispatch

    async def finish(
        self,
        action_id: str,
        principal: Principal,
        status: str,
        reference: str | None = None,
        source: str | None = None,
    ) -> dict[str, Any]:
        if status not in {"COMPLETED", "ACCEPTED", "FAILED", "UNCERTAIN"}:
            raise ValueError("ACTION_STATUS")
        if self.memory:
            async with self._lock:
                row = self._owned(self._rows.get(action_id), principal)
                if row["status"] != "EXECUTING":
                    raise ActionConflict("ACTION_CONFLICT")
                row.update(
                    status=status,
                    version=row["version"] + 1,
                    bank_reference=reference,
                    data_source=source,
                    encrypted_payload="",
                )
                self._rows[action_id] = row
                self._events[action_id].append(self._event(row))
                return row
        async with get_sessionmaker()() as session:
            changed = (
                (
                    await session.execute(
                        update(actions)
                        .where(
                            actions.c.action_id == action_id,
                            actions.c.owner_key == principal.owner_key,
                            actions.c.customer_id == principal.customer_id,
                            actions.c.status == "EXECUTING",
                        )
                        .values(
                            status=status,
                            version=actions.c.version + 1,
                            bank_reference=reference,
                            data_source=source,
                            encrypted_payload="",
                        )
                        .returning(actions)
                    )
                )
                .mappings()
                .first()
            )
            if changed is None:
                raise ActionConflict("ACTION_CONFLICT")
            row = dict(changed)
            await session.execute(insert(events).values(**self._event(row)))
            await session.commit()
            return row

    async def history(
        self, action_id: str, principal: Principal
    ) -> list[dict[str, Any]]:
        await self.get(action_id, principal)
        if self.memory:
            rows = self._events[action_id]
        else:
            async with get_sessionmaker()() as session:
                rows = (
                    (
                        await session.execute(
                            select(events)
                            .where(events.c.action_id == action_id)
                            .order_by(events.c.version)
                        )
                    )
                    .mappings()
                    .all()
                )
        return [
            {key: row[key] for key in ("status", "version", "created_at")}
            for row in rows
        ]


_store: ActionStore | None = None


def get_action_store() -> ActionStore:
    global _store
    if _store is None:
        _store = ActionStore(memory=False)
    return _store
