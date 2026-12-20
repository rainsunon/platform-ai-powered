"""Pydantic schemas. Response field names use camelCase to match the Java API
and the React client's expected payload shapes exactly."""

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field

from .models import (
    AccountCategory,
    AlertSeverity,
    AssetClass,
    ClientStatus,
    EntryType,
    InsightType,
    InvoiceStatus,
    MemberStatus,
    NotificationChannel,
    PortfolioStatus,
    TransactionStatus,
    WaitingPriority,
    WaitingStatus,
)


# ----- Auth -----

class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: str
    password: str
    roles: list[str] = []
    display_name: str | None = None


class UserInfo(BaseModel):
    username: str
    displayName: str | None = None
    roles: list[str]


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in_seconds: int
    user: UserInfo


class MeResponse(BaseModel):
    username: str
    roles: list[str]
    client_id: uuid.UUID | None = None


# ----- Ledger -----

class LedgerEntryResponse(BaseModel):
    id: uuid.UUID
    entryNumber: str
    timestamp: datetime
    accountNumber: str
    accountName: str
    accountCategory: str
    description: str
    entryType: str
    amount: Decimal
    currency: str
    status: str
    clientId: uuid.UUID | None = None
    clientName: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    createdAt: datetime | None = None


class SingleSideEntry(BaseModel):
    entryNumber: str | None = None
    accountNumber: str
    accountName: str
    category: AccountCategory
    description: str
    amount: Decimal = Field(gt=0)
    currency: str | None = None
    metadata: dict[str, Any] | None = None


class DoubleEntryRequest(BaseModel):
    debit: SingleSideEntry
    credit: SingleSideEntry


class PostResult(BaseModel):
    status: str
    entryNumber: str
    amount: Decimal


class StatusUpdateRequest(BaseModel):
    status: TransactionStatus


class BalanceSummary(BaseModel):
    totalDebits: Decimal
    totalCredits: Decimal
    isBalanced: bool
    difference: Decimal


class CostCenterTotal(BaseModel):
    costCenter: str
    totalExpenses: Decimal


# ----- Reconciliation -----

class BankFeedResponse(BaseModel):
    id: uuid.UUID
    feedId: str | None = None
    postedDate: date | None = None
    description: str
    vendor: str | None = None
    rawPayerPayee: str | None = None
    amount: Decimal
    currency: str
    type: str | None = None
    status: str
    matchedLedgerId: uuid.UUID | None = None
    aiConfidenceScore: Decimal | None = None
    aiSuggestedCategory: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    rawPayload: dict[str, Any] | None = None


class MatchRequest(BaseModel):
    bankFeedId: uuid.UUID
    ledgerEntryId: uuid.UUID | None = None


class BatchReconcileResponse(BaseModel):
    status: str
    itemsReconciled: int
    clearedAmount: Decimal
    auditLogId: str


class AiInsightResponse(BaseModel):
    id: uuid.UUID
    type: str
    title: str
    description: str
    impactAmount: Decimal | None = None
    confidence: Decimal
    actionLabel: str
    actionPayload: dict[str, Any] | None = None
    isResolved: bool = False


# ----- Invoices -----

class InvoiceItemSchema(BaseModel):
    id: str
    description: str
    quantity: Decimal
    unitPrice: Decimal
    taxRate: Decimal
    total: Decimal


class InvoiceCreate(BaseModel):
    invoiceNumber: str | None = None
    clientId: uuid.UUID | None = None
    clientName: str
    clientEmail: str
    issueDate: date | None = None
    dueDate: date | None = None
    subtotal: Decimal
    taxTotal: Decimal
    totalAmount: Decimal
    currency: str = "USD"
    status: InvoiceStatus = InvoiceStatus.DRAFT
    items: list[InvoiceItemSchema] = []
    payload: dict[str, Any] | None = None


class InvoiceUpdate(BaseModel):
    clientName: str | None = None
    clientEmail: str | None = None
    issueDate: date | None = None
    dueDate: date | None = None
    subtotal: Decimal | None = None
    taxTotal: Decimal | None = None
    totalAmount: Decimal | None = None
    currency: str | None = None
    items: list[InvoiceItemSchema] | None = None
    payload: dict[str, Any] | None = None


class InvoiceResponse(BaseModel):
    id: uuid.UUID
    invoiceNumber: str
    clientId: uuid.UUID | None = None
    clientName: str
    clientEmail: str
    issueDate: date
    dueDate: date
    subtotal: Decimal
    taxTotal: Decimal
    totalAmount: Decimal
    currency: str
    status: str
    items: list[dict[str, Any]] = Field(default_factory=list)
    payload: dict[str, Any] | None = None


class InvoiceStatusRequest(BaseModel):
    status: InvoiceStatus


# ----- Portfolio -----

class PortfolioCreate(BaseModel):
    clientId: uuid.UUID
    clientName: str
    assetName: str
    ticker: str
    assetClass: AssetClass
    allocationAmount: Decimal
    targetPercentage: Decimal
    currentPercentage: Decimal
    status: PortfolioStatus | None = None
    notes: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class PortfolioUpdate(BaseModel):
    assetName: str | None = None
    ticker: str | None = None
    assetClass: AssetClass | None = None
    allocationAmount: Decimal | None = None
    targetPercentage: Decimal | None = None
    currentPercentage: Decimal | None = None
    status: PortfolioStatus | None = None
    notes: str | None = None
    metadata: dict[str, Any] | None = None


class PortfolioResponse(BaseModel):
    id: uuid.UUID
    clientId: uuid.UUID
    clientName: str
    assetName: str
    ticker: str
    assetClass: str
    allocationAmount: Decimal
    targetPercentage: Decimal
    currentPercentage: Decimal
    status: str
    lastRebalanced: date | None = None
    notes: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class RebalanceRequest(BaseModel):
    targetPercentage: Decimal


# ----- Clients / Members / Admin -----

class ClientResponse(BaseModel):
    id: uuid.UUID
    name: str
    contactEmail: str
    status: str
    assignedMemberId: uuid.UUID | None = None
    assignedMemberName: str | None = None
    tier: str
    totalAum: Decimal
    kycVerified: bool
    joinedDate: date


class MemberRightsSchema(BaseModel):
    canEditPortfolio: bool = False
    canAddPortfolioItems: bool = False
    canDeletePortfolioItems: bool = False
    canRebalancePortfolio: bool = False
    canManageAssetStatus: bool = False
    canInspectJsonbMetadata: bool = False
    canManageInvoices: bool = False
    canReconcileFeeds: bool = False
    canViewPostgresLab: bool = False


class MemberResponse(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    roleTitle: str | None = None
    status: str
    assignedClientsCount: int
    rights: dict[str, Any]


class ClientStatusRequest(BaseModel):
    status: ClientStatus


class AssignMemberRequest(BaseModel):
    memberId: uuid.UUID


class MemberStatusRequest(BaseModel):
    status: MemberStatus


class MemberRightsPatch(BaseModel):
    rights: dict[str, bool]


class BatchRightsRequest(BaseModel):
    rightKey: str
    value: bool


class AlertRuleResponse(BaseModel):
    id: uuid.UUID
    title: str
    metric: str
    thresholdValue: Decimal
    unit: str
    enabled: bool
    severity: str
    notificationChannels: list[Any]
    lastTriggered: datetime | None = None


class AlertRulePatch(BaseModel):
    thresholdValue: Decimal | None = None
    enabled: bool | None = None
    severity: AlertSeverity | None = None
    notificationChannels: list[NotificationChannel] | None = None


class WaitingListResponse(BaseModel):
    id: uuid.UUID
    clientName: str
    contactEmail: str
    entityType: str
    requestedAllocation: Decimal
    priority: str
    status: str
    submittedAt: datetime
    notes: str | None = None


class WaitingListCreateRequest(BaseModel):
    clientName: str
    contactEmail: str
    entityType: str
    requestedAllocation: Decimal = Decimal("0")
    priority: WaitingPriority
    notes: str | None = None


class WaitingListStatusRequest(BaseModel):
    status: WaitingStatus
    notes: str | None = None


class WaitingListPriorityRequest(BaseModel):
    priority: WaitingPriority


# ----- Postgres Lab -----

class JsonbQueryRequest(BaseModel):
    criteria: dict[str, Any]
