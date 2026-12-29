"""Owner-scoped retrieval documents and immutable outreach approvals."""

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    CheckConstraint, Column, ForeignKey, Index, Integer, String, Table, Text,
    UniqueConstraint,
)
from sqlmodel import SQLModel

from banking_shared.service_action_tables import UTCDateTime

documents = Table(
    "knowledge_documents", SQLModel.metadata,
    Column("id", String(36), primary_key=True),
    Column("customer_id", String(64), ForeignKey("customers.customer_id"), nullable=False),
    Column("source", String(200), nullable=False),
    Column("content", Text, nullable=False),
    Column("embedding", Vector(1536), nullable=False),
    Column("created_at", UTCDateTime(), nullable=False),
    Index("ix_knowledge_owner", "customer_id"),
)

outreach = Table(
    "outreach_approvals", SQLModel.metadata,
    Column("id", String(36), primary_key=True),
    Column("customer_id", String(64), ForeignKey("customers.customer_id"), nullable=False),
    Column("created_by", String(36), nullable=False),
    Column("channel", String(16), nullable=False),
    Column("encrypted_payload", Text, nullable=False),
    Column("status", String(20), nullable=False),
    Column("version", Integer, nullable=False),
    Column("idempotency_key", String(36), nullable=False),
    Column("reviewed_by", String(36)),
    Column("created_at", UTCDateTime(), nullable=False),
    Column("reviewed_at", UTCDateTime()),
    Column("provider_reference", String(200)),
    CheckConstraint("channel IN ('email', 'whatsapp')", name="ck_outreach_channel"),
    CheckConstraint("status IN ('PENDING', 'SENDING', 'SENT', 'REJECTED', 'UNCERTAIN', 'FAILED')", name="ck_outreach_status"),
    UniqueConstraint("created_by", "idempotency_key", name="uq_outreach_idempotency"),
    Index("ix_outreach_queue", "status", "created_at"),
)

outreach_events = Table(
    "outreach_events", SQLModel.metadata,
    Column("id", String(36), primary_key=True),
    Column("approval_id", String(36), ForeignKey("outreach_approvals.id"), nullable=False),
    Column("status", String(20), nullable=False),
    Column("actor", String(36), nullable=False),
    Column("version", Integer, nullable=False),
    Column("created_at", UTCDateTime(), nullable=False),
    UniqueConstraint("approval_id", "version", name="uq_outreach_event_version"),
)

tool_runs = Table(
    "agent_tool_runs", SQLModel.metadata,
    Column("id", String(64), primary_key=True),
    Column("status", String(20), nullable=False),
    Column("result", JSON),
    Column("created_at", UTCDateTime(), nullable=False),
)
