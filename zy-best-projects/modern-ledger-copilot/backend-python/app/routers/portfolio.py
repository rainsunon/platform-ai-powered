"""Investment Portfolio endpoints (Java PortfolioController parity)."""

import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from ..deps import DbSession, Principal, client_scope, require_roles
from ..models import MemberProfile, PortfolioItem, PortfolioStatus, Role
from ..schemas import PortfolioCreate, PortfolioResponse, PortfolioUpdate, RebalanceRequest

router = APIRouter(prefix="/api/v1/portfolio", tags=["Investment Portfolio"])


async def member_has_right(session, principal, right_key: str) -> bool:
    """ADMIN principals bypass; MEMBER principals are checked against the
    rights JSONB of their member profile (matched by email == username)."""
    if principal.has_role(Role.ADMIN):
        return True
    member = (
        await session.execute(
            select(MemberProfile).where(MemberProfile.email == principal.username)
        )
    ).scalar_one_or_none()
    if member is None:
        return True
    return bool((member.rights or {}).get(right_key, False))


def rights_guard(right_key: str):
    async def _guard(session: DbSession, principal: Principal) -> None:
        if not await member_has_right(session, principal, right_key):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Member rights do not permit: {right_key}",
            )

    return Depends(_guard)


def _to_response(item: PortfolioItem) -> PortfolioResponse:
    return PortfolioResponse(
        id=item.id,
        clientId=item.client_id,
        clientName=item.client_name,
        assetName=item.asset_name,
        ticker=item.ticker,
        assetClass=item.asset_class,
        allocationAmount=item.allocation_amount,
        targetPercentage=item.target_percentage,
        currentPercentage=item.current_percentage,
        status=item.status,
        lastRebalanced=item.last_rebalanced,
        notes=item.notes,
        metadata=item.metadata_json or {},
    )


async def _get_item(session, item_id: uuid.UUID) -> PortfolioItem:
    item = await session.get(PortfolioItem, item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Portfolio item not found: {item_id}",
        )
    return item


def _assert_scope(item: PortfolioItem, scope: uuid.UUID | None) -> None:
    if scope is not None and item.client_id != scope:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Portfolio item not found in client scope: {item.id}",
        )


@router.get("", response_model=list[PortfolioResponse])
async def list_portfolio(session: DbSession, principal: Principal) -> list[PortfolioResponse]:
    stmt = select(PortfolioItem).order_by(PortfolioItem.created_at.desc())
    scope = client_scope(principal)
    if scope is not None:
        stmt = stmt.where(PortfolioItem.client_id == scope)
    return [_to_response(i) for i in (await session.execute(stmt)).scalars()]


@router.get("/{item_id}", response_model=PortfolioResponse)
async def get_portfolio_item(item_id: uuid.UUID, session: DbSession, principal: Principal):
    item = await _get_item(session, item_id)
    _assert_scope(item, client_scope(principal))
    return _to_response(item)


@router.post("", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[rights_guard("canAddPortfolioItems")])
async def create_portfolio_item(body: PortfolioCreate, session: DbSession):
    item = PortfolioItem(
        client_id=body.clientId,
        client_name=body.clientName,
        asset_name=body.assetName,
        ticker=body.ticker.upper(),
        asset_class=body.assetClass.value,
        allocation_amount=body.allocationAmount,
        target_percentage=body.targetPercentage,
        current_percentage=body.currentPercentage,
        status=(body.status or PortfolioStatus.ACTIVE).value,
        notes=body.notes,
        metadata_json=body.metadata,
    )
    session.add(item)
    await session.commit()
    await session.refresh(item)
    return _to_response(item)


@router.put("/{item_id}", response_model=PortfolioResponse,
            dependencies=[rights_guard("canEditPortfolio")])
async def update_portfolio_item(
    item_id: uuid.UUID, body: PortfolioUpdate, session: DbSession
):
    item = await _get_item(session, item_id)
    if body.assetName is not None:
        item.asset_name = body.assetName
    if body.ticker is not None:
        item.ticker = body.ticker.upper()
    if body.assetClass is not None:
        item.asset_class = body.assetClass.value
    if body.allocationAmount is not None:
        item.allocation_amount = body.allocationAmount
    if body.targetPercentage is not None:
        item.target_percentage = body.targetPercentage
    if body.currentPercentage is not None:
        item.current_percentage = body.currentPercentage
    if body.status is not None:
        item.status = body.status.value
    if body.notes is not None:
        item.notes = body.notes
    if body.metadata is not None:
        item.metadata_json = body.metadata
    await session.commit()
    await session.refresh(item)
    return _to_response(item)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[require_roles(Role.ADMIN)])
async def delete_portfolio_item(item_id: uuid.UUID, session: DbSession) -> None:
    item = await _get_item(session, item_id)
    await session.delete(item)
    await session.commit()


@router.post("/{item_id}/rebalance", response_model=PortfolioResponse,
             dependencies=[rights_guard("canRebalancePortfolio")])
async def rebalance_portfolio_item(
    item_id: uuid.UUID, body: RebalanceRequest, session: DbSession
):
    item = await _get_item(session, item_id)
    drift = abs(float(item.current_percentage) - float(body.targetPercentage))
    item.target_percentage = body.targetPercentage
    item.current_percentage = body.targetPercentage
    item.status = (
        PortfolioStatus.PENDING_REBALANCE.value
        if drift > 1.5
        else PortfolioStatus.ACTIVE.value
    )
    item.last_rebalanced = date.today()
    await session.commit()
    await session.refresh(item)
    return _to_response(item)
