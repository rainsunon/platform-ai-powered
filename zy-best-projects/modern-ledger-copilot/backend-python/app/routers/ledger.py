"""General Ledger & JSONB query endpoints (Java LedgerController parity)."""

import itertools
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from ..deps import DbSession, Principal, client_scope, require_roles
from ..models import EntryType, LedgerEntry, Role, TransactionStatus
from ..schemas import (
    BalanceSummary,
    CostCenterTotal,
    DoubleEntryRequest,
    LedgerEntryResponse,
    PostResult,
    StatusUpdateRequest,
)

router = APIRouter(prefix="/api/v1/ledger", tags=["General Ledger & JSONB"])

_entry_seq: dict[int, itertools.count] = {}


def _to_response(entry: LedgerEntry) -> LedgerEntryResponse:
    return LedgerEntryResponse(
        id=entry.id,
        entryNumber=entry.entry_number,
        timestamp=entry.timestamp,
        accountNumber=entry.account_number,
        accountName=entry.account_name,
        accountCategory=entry.account_category,
        description=entry.description,
        entryType=entry.entry_type,
        amount=entry.amount,
        currency=entry.currency,
        status=entry.status,
        clientId=entry.client_id,
        clientName=entry.client_name,
        metadata=entry.metadata_json or {},
        createdAt=entry.created_at,
    )


async def _visible_entries(
    session: AsyncSession, scope: uuid.UUID | None
) -> list[LedgerEntry]:
    if scope is None:
        result = await session.execute(
            select(LedgerEntry).order_by(LedgerEntry.timestamp.desc()).limit(200)
        )
        return list(result.scalars())
    own = await session.execute(
        select(LedgerEntry)
        .where(LedgerEntry.client_id == scope)
        .order_by(LedgerEntry.timestamp.desc())
    )
    entries = list(own.scalars())
    general_cash = await session.execute(
        select(LedgerEntry)
        .where(LedgerEntry.account_name.ilike("%cash%"))
        .order_by(LedgerEntry.timestamp.desc())
    )
    seen: set[uuid.UUID] = {e.id for e in entries}
    for e in general_cash.scalars():
        if e.id not in seen:
            entries.append(e)
    entries.sort(key=lambda e: e.timestamp, reverse=True)
    return entries


async def _get_entry(session: AsyncSession, entry_id: uuid.UUID) -> LedgerEntry:
    entry = await session.get(LedgerEntry, entry_id)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ledger entry not found: {entry_id}",
        )
    return entry


@router.get("/entries", response_model=list[LedgerEntryResponse])
async def get_entries(session: DbSession, principal: Principal) -> list[LedgerEntryResponse]:
    entries = await _visible_entries(session, client_scope(principal))
    return [_to_response(e) for e in entries]


@router.get("/entries/{entry_id}", response_model=LedgerEntryResponse)
async def get_entry(entry_id: uuid.UUID, session: DbSession, principal: Principal):
    entry = await _get_entry(session, entry_id)
    scope = client_scope(principal)
    if scope is not None and entry.client_id not in (None, scope) and "cash" not in (
        entry.account_name or ""
    ).lower():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ledger entry not found in client scope: {entry_id}",
        )
    return _to_response(entry)


@router.get("/summary", response_model=BalanceSummary)
async def summary(session: DbSession, principal: Principal) -> BalanceSummary:
    entries = await _visible_entries(session, client_scope(principal))
    debits = sum(
        (Decimal(str(e.amount)) for e in entries if e.entry_type == EntryType.DEBIT.value),
        Decimal("0"),
    )
    credits = sum(
        (Decimal(str(e.amount)) for e in entries if e.entry_type == EntryType.CREDIT.value),
        Decimal("0"),
    )
    difference = abs(debits - credits)
    return BalanceSummary(
        totalDebits=debits,
        totalCredits=credits,
        isBalanced=difference < Decimal("0.01"),
        difference=difference,
    )


@router.post("/query-jsonb", response_model=list[LedgerEntryResponse],
             dependencies=[require_roles(Role.ADMIN, Role.MEMBER)])
async def query_by_jsonb(body: dict, session: DbSession):
    """Advanced PostgreSQL JSONB containment (@>) query using the GIN index.

    Example payload: {"department": "Revenue & Growth"}
    """
    import json

    criteria_json = json.dumps(body)
    result = await session.execute(
        text(
            "SELECT * FROM ledger_entries "
            "WHERE metadata @> cast(:criteria AS jsonb) "
            "ORDER BY timestamp DESC"
        ).bindparams(criteria=criteria_json),
    )
    rows = result.mappings().all()
    return [_row_to_response(row) for row in rows]


def _row_to_response(row) -> LedgerEntryResponse:
    return LedgerEntryResponse(
        id=row["id"],
        entryNumber=row["entry_number"],
        timestamp=row["timestamp"],
        accountNumber=row["account_number"],
        accountName=row["account_name"],
        accountCategory=row["account_category"],
        description=row["description"],
        entryType=row["entry_type"],
        amount=row["amount"],
        currency=row["currency"],
        status=row["status"],
        clientId=row["client_id"],
        clientName=row["client_name"],
        metadata=row["metadata"] or {},
        createdAt=row["created_at"],
    )


@router.get("/by-department", response_model=list[LedgerEntryResponse])
async def by_department(department: str, session: DbSession, principal: Principal):
    result = await session.execute(
        text(
            "SELECT * FROM ledger_entries "
            "WHERE metadata->>'department' = :department "
            "ORDER BY timestamp DESC"
        ).bindparams(department=department),
    )
    return [_row_to_response(row) for row in result.mappings().all()]


@router.get("/cost-center-total", response_model=CostCenterTotal)
async def cost_center_total(costCenter: str, session: DbSession, principal: Principal):
    result = await session.execute(
        text(
            "SELECT COALESCE(SUM(amount), 0) FROM ledger_entries "
            "WHERE entry_type = 'DEBIT' AND metadata->>'cost_center' = :cost_center"
        ).bindparams(cost_center=costCenter),
    )
    total = result.scalar_one()
    return CostCenterTotal(costCenter=costCenter, totalExpenses=Decimal(total or 0))


@router.get("/high-value-line-items", response_model=list[LedgerEntryResponse],
            dependencies=[require_roles(Role.ADMIN, Role.MEMBER)])
async def high_value_line_items(
    session: DbSession, minAmount: Decimal = Decimal("5000")
):
    result = await session.execute(
        text(
            "SELECT e.* FROM ledger_entries e, "
            "jsonb_array_elements(e.metadata->'line_items') AS line "
            "WHERE (line->>'total')::numeric >= :min_amount "
            "ORDER BY e.timestamp DESC"
        ).bindparams(min_amount=minAmount),
    )
    return [_row_to_response(row) for row in result.mappings().all()]


def _next_entry_number() -> str:
    year = datetime.now(timezone.utc).year
    counter = _entry_seq.get(year)
    if counter is None:
        counter = itertools.count(845)
        _entry_seq[year] = counter
    return f"JE-{year}-{next(counter):04d}"


@router.post("/entries/double-entry", response_model=PostResult,
             status_code=status.HTTP_201_CREATED,
             dependencies=[require_roles(Role.ADMIN, Role.MEMBER)])
async def post_double_entry(body: DoubleEntryRequest, session: DbSession):
    """Enforces the fundamental GAAP mathematical invariant:
    sum(Debit) == sum(Credit). Posts both sides atomically."""
    if body.debit.amount != body.credit.amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Double-entry out of balance: debit {body.debit.amount} != "
                f"credit {body.credit.amount}"
            ),
        )
    if (body.debit.currency or "USD").lower() != (body.credit.currency or "USD").lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Double-entry sides must share the same currency",
        )

    entry_number = body.debit.entryNumber or _next_entry_number()
    now = datetime.now(timezone.utc)

    def side_row(side, entry_type: EntryType) -> LedgerEntry:
        return LedgerEntry(
            entry_number=entry_number,
            account_number=side.accountNumber,
            account_name=side.accountName,
            account_category=side.category.value,
            description=side.description,
            entry_type=entry_type.value,
            amount=side.amount,
            currency=(side.currency or "USD").upper(),
            status=TransactionStatus.CLEARED.value,
            metadata_json=side.metadata or {},
            timestamp=now,
        )

    session.add_all([side_row(body.debit, EntryType.DEBIT), side_row(body.credit, EntryType.CREDIT)])
    await session.commit()

    return PostResult(
        status="BALANCED_POSTED", entryNumber=entry_number, amount=body.debit.amount
    )


@router.patch("/entries/{entry_id}/status", response_model=LedgerEntryResponse,
              dependencies=[require_roles(Role.ADMIN, Role.MEMBER)])
async def change_status(
    entry_id: uuid.UUID, body: StatusUpdateRequest, session: DbSession
):
    entry = await _get_entry(session, entry_id)
    entry.status = body.status.value
    await session.commit()
    return _to_response(entry)


@router.delete("/entries/{entry_id}", dependencies=[require_roles(Role.ADMIN)])
async def delete_entry(entry_id: uuid.UUID, session: DbSession):
    entry = await _get_entry(session, entry_id)
    await session.delete(entry)
    await session.commit()
    return {"status": "DELETED", "id": str(entry_id)}
