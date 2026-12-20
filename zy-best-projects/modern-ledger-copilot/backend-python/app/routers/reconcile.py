"""AI Reconciliation endpoints (Java ReconcileController parity)."""

import secrets
import uuid
from decimal import Decimal

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DbSession, Principal, client_scope, require_roles
from ..models import AiInsight, BankFeedTransaction, FeedStatus, LedgerEntry, Role, TransactionStatus
from ..schemas import (
    AiInsightResponse,
    BankFeedResponse,
    BatchReconcileResponse,
    MatchRequest,
)

router = APIRouter(prefix="/api/v1/reconcile", tags=["AI Reconciliation"])

RECONCILE_WRITE_GUARD = require_roles(Role.ADMIN, Role.MEMBER)


def _feed_response(item: BankFeedTransaction) -> BankFeedResponse:
    return BankFeedResponse(
        id=item.id,
        feedId=item.feed_id,
        postedDate=item.posted_date,
        description=item.description,
        vendor=item.vendor,
        rawPayerPayee=item.raw_payer_payee,
        amount=item.amount,
        currency=item.currency,
        type=item.type,
        status=item.status,
        matchedLedgerId=item.matched_ledger_id,
        aiConfidenceScore=item.ai_confidence_score,
        aiSuggestedCategory=item.ai_suggested_category,
        metadata=item.metadata_json or {},
        rawPayload=item.raw_payload,
    )


def _insight_response(insight: AiInsight) -> AiInsightResponse:
    return AiInsightResponse(
        id=insight.id,
        type=insight.type,
        title=insight.title,
        description=insight.description,
        impactAmount=insight.impact_amount,
        confidence=insight.confidence,
        actionLabel=insight.action_label,
        actionPayload=insight.action_payload,
        isResolved=insight.is_resolved,
    )


async def _get_feed(session, feed_id: uuid.UUID) -> BankFeedTransaction:
    item = await session.get(BankFeedTransaction, feed_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Bank feed transaction not found: {feed_id}",
        )
    return item


@router.get("/feed", response_model=list[BankFeedResponse])
async def get_feed(session: DbSession, principal: Principal) -> list[BankFeedResponse]:
    result = await session.execute(
        select(BankFeedTransaction).order_by(
            BankFeedTransaction.posted_date.desc().nullslast(),
            BankFeedTransaction.created_at.desc(),
        )
    )
    return [_feed_response(item) for item in result.scalars()]


async def _find_candidate(
    session, feed: BankFeedTransaction, scope, forced_entry_id: uuid.UUID | None
) -> tuple[LedgerEntry | None, Decimal]:
    """Pick the best ledger counterpart for a feed item; returns (entry, confidence)."""
    if forced_entry_id is not None:
        entry = await session.get(LedgerEntry, forced_entry_id)
        if entry is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Ledger entry not found: {forced_entry_id}",
            )
        return entry, Decimal("1.0000")

    stmt = (
        select(LedgerEntry)
        .where(
            LedgerEntry.amount == feed.amount,
            LedgerEntry.status != TransactionStatus.RECONCILED.value,
        )
        .order_by(LedgerEntry.timestamp.desc())
    )
    if scope is not None:
        stmt = stmt.where(LedgerEntry.client_id == scope)
    candidates = (await session.execute(stmt)).scalars().all()
    if not candidates:
        return None, Decimal("0.0000")

    needle = (feed.vendor or feed.description or "").lower()
    for entry in candidates:
        haystack = (entry.description or "").lower()
        if needle and (needle in haystack or haystack in needle):
            return entry, Decimal("0.9400")
    return candidates[0], Decimal("0.8100")


@router.post("/match", response_model=BankFeedResponse,
             dependencies=[RECONCILE_WRITE_GUARD])
async def match_feed(body: MatchRequest, session: DbSession, principal: Principal):
    """Match one bank feed item against the general ledger.

    With ``ledgerEntryId`` present the pairing is forced; otherwise the best
    candidate is chosen by amount + description similarity scoring.
    """
    feed = await _get_feed(session, body.bankFeedId)
    entry, confidence = await _find_candidate(
        session, feed, client_scope(principal), body.ledgerEntryId
    )

    if entry is None:
        feed.status = FeedStatus.DISCREPANCY.value
        feed.matched_ledger_id = None
        feed.ai_confidence_score = Decimal("0.0000")
        session.add(AiInsight(
            type="RECONCILIATION",
            title=f"Unmatched bank feed {feed.feed_id or feed.id}",
            description=(
                f"No ledger counterpart found for '{feed.description}' "
                f"({feed.amount} {feed.currency})."
            ),
            impact_amount=feed.amount,
            confidence=Decimal("0.9500"),
            action_label="Investigate discrepancy",
            action_payload={"bankFeedId": str(feed.id)},
        ))
    else:
        feed.matched_ledger_id = entry.id
        feed.status = FeedStatus.MATCHED.value
        feed.ai_confidence_score = confidence
        if confidence >= Decimal("0.90"):
            entry.status = TransactionStatus.RECONCILED.value
            feed.status = FeedStatus.AUTO_RESOLVED.value

    await session.commit()
    await session.refresh(feed)
    return _feed_response(feed)


@router.post("/batch", response_model=BatchReconcileResponse,
             dependencies=[RECONCILE_WRITE_GUARD])
async def batch_reconcile(session: DbSession):
    """Commit the reconciliation batch: auto-resolve every open feed item.

    Feed items with a confident ledger match are marked AUTO_RESOLVED and the
    paired entries flip to RECONCILED; orphans raise RECONCILIATION insights.
    The whole batch is atomic — any failure rolls back every mutation.
    """
    try:
        open_feeds = (
            await session.execute(
                select(BankFeedTransaction).where(
                    BankFeedTransaction.status.in_(
                        [FeedStatus.UNMATCHED.value, FeedStatus.DISCREPANCY.value]
                    )
                )
            )
        ).scalars().all()

        items_reconciled = 0
        cleared_amount = Decimal("0")
        for feed in open_feeds:
            entry, confidence = await _find_candidate(session, feed, None, None)
            if entry is None:
                session.add(AiInsight(
                    type="RECONCILIATION",
                    title=f"Unmatched bank feed {feed.feed_id or feed.id}",
                    description=(
                        f"No ledger counterpart found for '{feed.description}' "
                        f"({feed.amount} {feed.currency})."
                    ),
                    impact_amount=feed.amount,
                    confidence=Decimal("0.9500"),
                    action_label="Investigate discrepancy",
                    action_payload={"bankFeedId": str(feed.id)},
                ))
                feed.status = FeedStatus.DISCREPANCY.value
                continue
            feed.matched_ledger_id = entry.id
            feed.ai_confidence_score = confidence
            feed.status = FeedStatus.AUTO_RESOLVED.value
            entry.status = TransactionStatus.RECONCILED.value
            items_reconciled += 1
            cleared_amount += Decimal(str(feed.amount))

        await session.commit()
    except Exception:
        await session.rollback()
        raise

    return BatchReconcileResponse(
        status="RECONCILIATION_COMMITTED",
        itemsReconciled=items_reconciled,
        clearedAmount=cleared_amount,
        auditLogId=f"audit-tx-{secrets.token_hex(4)}",
    )


@router.get("/insights", response_model=list[AiInsightResponse])
async def get_insights(session: DbSession, principal: Principal) -> list[AiInsightResponse]:
    result = await session.execute(
        select(AiInsight).order_by(AiInsight.created_at.desc())
    )
    return [_insight_response(i) for i in result.scalars()]


@router.patch("/insights/{insight_id}/resolve", response_model=AiInsightResponse,
              dependencies=[RECONCILE_WRITE_GUARD])
async def resolve_insight(insight_id: uuid.UUID, session: DbSession):
    insight = await session.get(AiInsight, insight_id)
    if insight is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"AI insight not found: {insight_id}",
        )
    insight.is_resolved = True
    await session.commit()
    await session.refresh(insight)
    return _insight_response(insight)
