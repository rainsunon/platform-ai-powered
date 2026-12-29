"""Canonical encrypted intent ledger; registered for Alembic and runtime."""

from datetime import UTC
from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.types import TypeDecorator
from sqlmodel import SQLModel


class UTCDateTime(TypeDecorator):
    """Preserve instants in PostgreSQL and the isolated SQLite test ledger."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is None:
            raise ValueError("Timezone-aware action instants are required")
        return value.astimezone(UTC) if value is not None else None

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            # SQLite discards timezone information from UTC values at storage.
            if dialect.name != "sqlite":
                raise ValueError("Action instant lost its timezone")
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC) if value is not None else None


metadata = SQLModel.metadata
actions = Table(
    "bank_actions",
    metadata,
    Column("action_id", String(36), primary_key=True),
    Column("owner_key", String(300), nullable=False),
    Column("customer_id", String(200), nullable=False),
    Column("identity_version", Integer, nullable=False),
    Column("operation", String(40), nullable=False),
    Column("idempotency_key", String(36), nullable=False),
    Column("fingerprint", String(64), nullable=False),
    Column("encrypted_payload", Text, nullable=False),
    Column("summary", Text, nullable=False),
    Column("status", String(30), nullable=False),
    Column("version", Integer, nullable=False),
    Column("created_at", UTCDateTime(), nullable=False),
    Column("expires_at", UTCDateTime(), nullable=False),
    Column("bank_reference", String(200)),
    Column("data_source", String(30)),
    UniqueConstraint("owner_key", "idempotency_key", name="uq_bank_action_idempotency"),
    schema="support",
)
ACTIVE_STATUSES = ("AWAITING_CONSENT", "EXECUTING", "UNCERTAIN", "ACCEPTED")
Index(
    "uq_bank_action_active_intent",
    actions.c.owner_key,
    actions.c.customer_id,
    actions.c.fingerprint,
    unique=True,
    postgresql_where=actions.c.status.in_(ACTIVE_STATUSES),
    sqlite_where=actions.c.status.in_(ACTIVE_STATUSES),
)


events = Table(
    "bank_action_events",
    metadata,
    Column("event_id", String(36), primary_key=True),
    Column(
        "action_id",
        String(36),
        ForeignKey("support.bank_actions.action_id"),
        nullable=False,
    ),
    Column("status", String(30), nullable=False),
    Column("version", Integer, nullable=False),
    Column("created_at", UTCDateTime(), nullable=False),
    UniqueConstraint("action_id", "version", name="uq_bank_action_event_version"),
    schema="support",
)
