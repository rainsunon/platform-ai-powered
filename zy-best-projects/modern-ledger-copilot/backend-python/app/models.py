"""SQLAlchemy 2.0 ORM models mirroring backend-java entities and schema.sql.

Enum-like columns are stored as plain VARCHARs (matching the Java
``@Enumerated(EnumType.STRING)`` mapping); the ``(str, Enum)`` mixins below
keep the raw string values DB- and JSON-friendly.
"""

import uuid
from datetime import date, datetime
from enum import Enum
from typing import Any

from sqlalchemy import Date, DateTime, ForeignKey, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class EntryType(str, Enum):
    DEBIT = "DEBIT"
    CREDIT = "CREDIT"


class AccountCategory(str, Enum):
    ASSETS = "ASSETS"
    LIABILITIES = "LIABILITIES"
    EQUITY = "EQUITY"
    REVENUE = "REVENUE"
    EXPENSE = "EXPENSE"


class TransactionStatus(str, Enum):
    CLEARED = "CLEARED"
    PENDING = "PENDING"
    DISPUTED = "DISPUTED"
    RECONCILED = "RECONCILED"
    DRAFT = "DRAFT"


class FeedStatus(str, Enum):
    MATCHED = "MATCHED"
    UNMATCHED = "UNMATCHED"
    DISCREPANCY = "DISCREPANCY"
    AUTO_RESOLVED = "AUTO_RESOLVED"


class InvoiceStatus(str, Enum):
    PAID = "PAID"
    PENDING = "PENDING"
    OVERDUE = "OVERDUE"
    DRAFT = "DRAFT"


class InsightType(str, Enum):
    ANOMALY = "ANOMALY"
    RECONCILIATION = "RECONCILIATION"
    TAX_OPTIMIZATION = "TAX_OPTIMIZATION"
    CASH_FORECAST = "CASH_FORECAST"


class ClientStatus(str, Enum):
    ACTIVE = "ACTIVE"
    PENDING_KYC = "PENDING_KYC"
    SUSPENDED = "SUSPENDED"
    IN_REVIEW = "IN_REVIEW"
    VIP = "VIP"


class MemberStatus(str, Enum):
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"
    PENDING = "PENDING"


class AlertSeverity(str, Enum):
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class NotificationChannel(str, Enum):
    EMAIL = "EMAIL"
    SLACK = "SLACK"
    SMS = "SMS"
    IN_APP = "IN_APP"


class WaitingPriority(str, Enum):
    URGENT = "URGENT"
    HIGH = "HIGH"
    NORMAL = "NORMAL"


class WaitingStatus(str, Enum):
    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    NOTIFIED = "NOTIFIED"


class AssetClass(str, Enum):
    EQUITY = "EQUITY"
    FIXED_INCOME = "FIXED_INCOME"
    TREASURY = "TREASURY"
    CRYPTO_INDEX = "CRYPTO_INDEX"
    CASH_EQUIVALENT = "CASH_EQUIVALENT"


class PortfolioStatus(str, Enum):
    ACTIVE = "ACTIVE"
    PENDING_REBALANCE = "PENDING_REBALANCE"
    DRAFT = "DRAFT"
    LOCKED = "LOCKED"


class Role:
    ADMIN = "ADMIN"
    MEMBER = "MEMBER"
    CLIENT = "CLIENT"


class Base(DeclarativeBase):
    pass


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = _uuid_pk()
    username: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str | None] = mapped_column(String(255))
    roles: Mapped[str] = mapped_column(String(255))
    client_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )

    def role_list(self) -> list[str]:
        return [r.strip() for r in self.roles.split(",") if r.strip()]

    def has_role(self, role: str) -> bool:
        return role in self.role_list()


class ClientProfile(Base):
    __tablename__ = "clients"

    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(String(255))
    contact_email: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32))
    assigned_member_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    assigned_member_name: Mapped[str | None] = mapped_column(String(255))
    tier: Mapped[str] = mapped_column(String(32))
    total_aum: Mapped[float] = mapped_column(Numeric(20, 2), default=0)
    kyc_verified: Mapped[bool] = mapped_column(default=False)
    joined_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class MemberRightsModel(dict[str, Any]):
    """Shape of the members.rights JSONB document (keys match the Java POJO)."""


RIGHT_KEYS = (
    "canEditPortfolio",
    "canAddPortfolioItems",
    "canDeletePortfolioItems",
    "canRebalancePortfolio",
    "canManageAssetStatus",
    "canInspectJsonbMetadata",
    "canManageInvoices",
    "canReconcileFeeds",
    "canViewPostgresLab",
)


def all_granted_rights() -> dict[str, bool]:
    return {k: True for k in RIGHT_KEYS}


def rights_with(*granted: str) -> dict[str, bool]:
    return {k: k in granted for k in RIGHT_KEYS}


RIGHT_CHECKS: dict[str, dict[str, bool]] = {
    "PORTFOLIO_MANAGER": rights_with(
        "canEditPortfolio",
        "canAddPortfolioItems",
        "canDeletePortfolioItems",
        "canRebalancePortfolio",
        "canManageAssetStatus",
    ),
    "TRADING_SPECIALIST": rights_with(
        "canEditPortfolio",
        "canAddPortfolioItems",
        "canRebalancePortfolio",
        "canManageAssetStatus",
    ),
    "OPERATIONS_ANALYST": rights_with(
        "canInspectJsonbMetadata",
        "canManageInvoices",
        "canReconcileFeeds",
        "canViewPostgresLab",
    ),
    "RESTRICTED": {},
}


class MemberProfile(Base):
    __tablename__ = "members"

    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    role_title: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32))
    assigned_clients_count: Mapped[int] = mapped_column(Integer, default=0)
    rights: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class LedgerEntry(Base):
    __tablename__ = "ledger_entries"

    id: Mapped[uuid.UUID] = _uuid_pk()
    entry_number: Mapped[str] = mapped_column("entry_number", String(64))
    account_number: Mapped[str] = mapped_column("account_number", String(32))
    account_name: Mapped[str] = mapped_column("account_name", String(255))
    account_category: Mapped[str] = mapped_column("account_category", String(32))
    description: Mapped[str] = mapped_column(String(500))
    entry_type: Mapped[str] = mapped_column("entry_type", String(16))
    amount: Mapped[float] = mapped_column(Numeric(18, 2))
    currency: Mapped[str] = mapped_column(String(3))
    status: Mapped[str] = mapped_column(String(32))
    client_id: Mapped[uuid.UUID | None] = mapped_column("client_id", UUID(as_uuid=True))
    client_name: Mapped[str | None] = mapped_column("client_name", String(255))
    timestamp: Mapped[datetime] = mapped_column(
        "timestamp", DateTime(timezone=True), server_default=text("now()")
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata", JSONB, default=dict
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class BankFeedTransaction(Base):
    __tablename__ = "bank_feed"

    id: Mapped[uuid.UUID] = _uuid_pk()
    feed_id: Mapped[str] = mapped_column("feed_id", String(64))
    posted_date: Mapped[date | None] = mapped_column("posted_date", Date)
    description: Mapped[str] = mapped_column(String(500))
    vendor: Mapped[str | None] = mapped_column(String(255))
    raw_payer_payee: Mapped[str | None] = mapped_column("raw_payer_payee", String(500))
    amount: Mapped[float] = mapped_column(Numeric(18, 2))
    currency: Mapped[str] = mapped_column(String(3))
    type: Mapped[str | None] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(32))
    matched_ledger_id: Mapped[uuid.UUID | None] = mapped_column(
        "matched_ledger_id", UUID(as_uuid=True)
    )
    ai_confidence_score: Mapped[float | None] = mapped_column(
        "ai_confidence_score", Numeric(6, 4)
    )
    ai_suggested_category: Mapped[str | None] = mapped_column(
        "ai_suggested_category", String(255)
    )
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata", JSONB, default=dict
    )
    raw_payload: Mapped[dict[str, Any] | None] = mapped_column(
        "raw_payload", JSONB
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class Invoice(Base):
    __tablename__ = "invoices"

    id: Mapped[uuid.UUID] = _uuid_pk()
    invoice_number: Mapped[str] = mapped_column("invoice_number", String(64))
    client_id: Mapped[uuid.UUID | None] = mapped_column("client_id", UUID(as_uuid=True))
    client_name: Mapped[str] = mapped_column("client_name", String(255))
    client_email: Mapped[str] = mapped_column("client_email", String(255))
    issue_date: Mapped[date] = mapped_column("issue_date", Date)
    due_date: Mapped[date] = mapped_column("due_date", Date)
    subtotal: Mapped[float] = mapped_column(Numeric(18, 2))
    tax_total: Mapped[float] = mapped_column("tax_total", Numeric(18, 2))
    total_amount: Mapped[float] = mapped_column("total_amount", Numeric(18, 2))
    currency: Mapped[str] = mapped_column(String(3))
    status: Mapped[str] = mapped_column(String(16))
    items: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class AiInsight(Base):
    __tablename__ = "ai_insights"

    id: Mapped[uuid.UUID] = _uuid_pk()
    type: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text)
    impact_amount: Mapped[float | None] = mapped_column("impact_amount", Numeric(18, 2))
    confidence: Mapped[float] = mapped_column(Numeric(6, 4))
    action_label: Mapped[str] = mapped_column("action_label", String(255))
    action_payload: Mapped[dict[str, Any] | None] = mapped_column(
        "action_payload", JSONB
    )
    is_resolved: Mapped[bool] = mapped_column("is_resolved", default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class AlertRule(Base):
    __tablename__ = "alert_rules"

    id: Mapped[uuid.UUID] = _uuid_pk()
    title: Mapped[str] = mapped_column(String(255))
    metric: Mapped[str] = mapped_column(String(64))
    threshold_value: Mapped[float] = mapped_column("threshold_value", Numeric(18, 2))
    unit: Mapped[str] = mapped_column(String(64))
    enabled: Mapped[bool] = mapped_column(default=True)
    severity: Mapped[str] = mapped_column(String(16))
    notification_channels: Mapped[list[str]] = mapped_column(
        "notification_channels", JSONB, default=list
    )
    last_triggered: Mapped[datetime | None] = mapped_column(
        "last_triggered", DateTime(timezone=True)
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class WaitingListItem(Base):
    __tablename__ = "waiting_list"

    id: Mapped[uuid.UUID] = _uuid_pk()
    client_name: Mapped[str] = mapped_column("client_name", String(255))
    contact_email: Mapped[str] = mapped_column("contact_email", String(255))
    entity_type: Mapped[str] = mapped_column("entity_type", String(255))
    requested_allocation: Mapped[float] = mapped_column(
        "requested_allocation", Numeric(20, 2), default=0
    )
    priority: Mapped[str] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(32))
    submitted_at: Mapped[datetime] = mapped_column(
        "submitted_at", DateTime(timezone=True), server_default=text("now()")
    )
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )


class PortfolioItem(Base):
    __tablename__ = "portfolio_items"

    id: Mapped[uuid.UUID] = _uuid_pk()
    client_id: Mapped[uuid.UUID] = mapped_column("client_id", UUID(as_uuid=True))
    client_name: Mapped[str] = mapped_column("client_name", String(255))
    asset_name: Mapped[str] = mapped_column("asset_name", String(255))
    ticker: Mapped[str] = mapped_column(String(32))
    asset_class: Mapped[str] = mapped_column("asset_class", String(32))
    allocation_amount: Mapped[float] = mapped_column(
        "allocation_amount", Numeric(20, 2)
    )
    target_percentage: Mapped[float] = mapped_column(
        "target_percentage", Numeric(6, 2)
    )
    current_percentage: Mapped[float] = mapped_column(
        "current_percentage", Numeric(6, 2)
    )
    status: Mapped[str] = mapped_column(String(32))
    last_rebalanced: Mapped[date | None] = mapped_column("last_rebalanced", Date)
    notes: Mapped[str | None] = mapped_column(Text)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        "metadata", JSONB, default=dict
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=text("now()")
    )
