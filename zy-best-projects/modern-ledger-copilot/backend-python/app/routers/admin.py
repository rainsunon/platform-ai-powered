"""Admin endpoints: clients, members, rights, alert rules, waiting list
(Java AdminController parity). All routes require the ADMIN role."""

import uuid

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DbSession, require_roles
from ..models import (
    AlertRule,
    ClientProfile,
    MemberProfile,
    NotificationChannel,
    RIGHT_CHECKS,
    WaitingListItem,
    WaitingPriority,
    WaitingStatus,
)
from ..schemas import (
    AlertRulePatch,
    AlertRuleResponse,
    AssignMemberRequest,
    BatchRightsRequest,
    ClientResponse,
    ClientStatusRequest,
    MemberResponse,
    MemberRightsPatch,
    MemberStatusRequest,
    WaitingListCreateRequest,
    WaitingListPriorityRequest,
    WaitingListResponse,
    WaitingListStatusRequest,
)

router = APIRouter(prefix="/api/v1/admin", tags=["Administrative Control Plane"])
ADMIN_ONLY = require_roles("ADMIN")


def _client_response(client: ClientProfile) -> ClientResponse:
    return ClientResponse(
        id=client.id,
        name=client.name,
        contactEmail=client.contact_email,
        status=client.status,
        assignedMemberId=client.assigned_member_id,
        assignedMemberName=client.assigned_member_name,
        tier=client.tier,
        totalAum=client.total_aum,
        kycVerified=client.kyc_verified,
        joinedDate=client.joined_date,
    )


def _member_response(member: MemberProfile) -> MemberResponse:
    return MemberResponse(
        id=member.id,
        name=member.name,
        email=member.email,
        roleTitle=member.role_title,
        status=member.status,
        assignedClientsCount=member.assigned_clients_count,
        rights=member.rights or {},
    )


def _alert_response(rule: AlertRule) -> AlertRuleResponse:
    return AlertRuleResponse(
        id=rule.id,
        title=rule.title,
        metric=rule.metric,
        thresholdValue=rule.threshold_value,
        unit=rule.unit,
        enabled=rule.enabled,
        severity=rule.severity,
        notificationChannels=rule.notification_channels or [],
        lastTriggered=rule.last_triggered,
    )


def _waiting_response(entry: WaitingListItem) -> WaitingListResponse:
    return WaitingListResponse(
        id=entry.id,
        clientName=entry.client_name,
        contactEmail=entry.contact_email,
        entityType=entry.entity_type,
        requestedAllocation=entry.requested_allocation,
        priority=entry.priority,
        status=entry.status,
        submittedAt=entry.submitted_at,
        notes=entry.notes,
    )


async def _get_client(session, client_id: uuid.UUID) -> ClientProfile:
    client = await session.get(ClientProfile, client_id)
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Client not found: {client_id}",
        )
    return client


async def _get_member(session, member_id: uuid.UUID) -> MemberProfile:
    member = await session.get(MemberProfile, member_id)
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Member not found: {member_id}",
        )
    return member


# ----- Clients -----

@router.get("/clients", response_model=list[ClientResponse],
            dependencies=[ADMIN_ONLY])
async def list_clients(session: DbSession) -> list[ClientResponse]:
    result = await session.execute(
        select(ClientProfile).order_by(ClientProfile.joined_date.desc())
    )
    return [_client_response(c) for c in result.scalars()]


@router.patch("/clients/{client_id}/status", response_model=ClientResponse,
              dependencies=[ADMIN_ONLY])
async def set_client_status(
    client_id: uuid.UUID, body: ClientStatusRequest, session: DbSession
):
    client = await _get_client(session, client_id)
    client.status = body.status.value
    await session.commit()
    await session.refresh(client)
    return _client_response(client)


@router.patch("/clients/{client_id}/assign", response_model=ClientResponse,
              dependencies=[ADMIN_ONLY])
async def assign_member(
    client_id: uuid.UUID, body: AssignMemberRequest, session: DbSession
):
    client = await _get_client(session, client_id)
    member = await _get_member(session, body.memberId)
    client.assigned_member_id = member.id
    client.assigned_member_name = member.name
    await session.commit()
    await session.refresh(client)
    return _client_response(client)


# ----- Members & rights -----

@router.get("/members", response_model=list[MemberResponse],
            dependencies=[ADMIN_ONLY])
async def list_members(session: DbSession) -> list[MemberResponse]:
    result = await session.execute(
        select(MemberProfile).order_by(MemberProfile.created_at.desc())
    )
    return [_member_response(m) for m in result.scalars()]


@router.patch("/members/{member_id}/status", response_model=MemberResponse,
              dependencies=[ADMIN_ONLY])
async def set_member_status(
    member_id: uuid.UUID, body: MemberStatusRequest, session: DbSession
):
    member = await _get_member(session, member_id)
    member.status = body.status.value
    await session.commit()
    await session.refresh(member)
    return _member_response(member)


@router.patch("/members/{member_id}/rights", response_model=MemberResponse,
              dependencies=[ADMIN_ONLY])
async def patch_member_rights(
    member_id: uuid.UUID, body: MemberRightsPatch, session: DbSession
):
    member = await _get_member(session, member_id)
    rights = dict(member.rights or {})
    for key, value in body.rights.items():
        if key not in RIGHT_CHECKS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unknown member right: {key}",
            )
        rights[key] = bool(value)
    member.rights = rights
    await session.commit()
    await session.refresh(member)
    return _member_response(member)


@router.post("/members/{member_id}/presets/{preset}", response_model=MemberResponse,
             dependencies=[ADMIN_ONLY])
async def apply_rights_preset(
    member_id: uuid.UUID, preset: str, session: DbSession
):
    member = await _get_member(session, member_id)
    preset_rights = RIGHT_CHECKS.get(preset)
    if preset_rights is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown rights preset: {preset}",
        )
    member.rights = dict(preset_rights)
    await session.commit()
    await session.refresh(member)
    return _member_response(member)


@router.patch("/members/rights/batch", response_model=list[MemberResponse],
              dependencies=[ADMIN_ONLY])
async def batch_update_rights(body: BatchRightsRequest, session: DbSession):
    if body.rightKey not in RIGHT_CHECKS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown member right: {body.rightKey}",
        )
    members = (
        await session.execute(select(MemberProfile).order_by(MemberProfile.name))
    ).scalars().all()
    for member in members:
        rights = dict(member.rights or {})
        rights[body.rightKey] = body.value
        member.rights = rights
    await session.commit()
    return [_member_response(m) for m in members]


# ----- Alert rules -----

@router.get("/alert-rules", response_model=list[AlertRuleResponse],
            dependencies=[ADMIN_ONLY])
async def list_alert_rules(session: DbSession) -> list[AlertRuleResponse]:
    result = await session.execute(
        select(AlertRule).order_by(AlertRule.created_at.desc())
    )
    return [_alert_response(r) for r in result.scalars()]


async def _get_alert_rule(session, rule_id: uuid.UUID) -> AlertRule:
    rule = await session.get(AlertRule, rule_id)
    if rule is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Alert rule not found: {rule_id}",
        )
    return rule


@router.patch("/alert-rules/{rule_id}", response_model=AlertRuleResponse,
              dependencies=[ADMIN_ONLY])
async def patch_alert_rule(
    rule_id: uuid.UUID, body: AlertRulePatch, session: DbSession
):
    rule = await _get_alert_rule(session, rule_id)
    if body.thresholdValue is not None:
        rule.threshold_value = body.thresholdValue
    if body.enabled is not None:
        rule.enabled = body.enabled
    if body.severity is not None:
        rule.severity = body.severity.value
    if body.notificationChannels is not None:
        rule.notification_channels = [c.value for c in body.notificationChannels]
    await session.commit()
    await session.refresh(rule)
    return _alert_response(rule)


@router.post("/alert-rules/{rule_id}/toggle", response_model=AlertRuleResponse,
             dependencies=[ADMIN_ONLY])
async def toggle_alert_rule(rule_id: uuid.UUID, session: DbSession):
    rule = await _get_alert_rule(session, rule_id)
    rule.enabled = not rule.enabled
    await session.commit()
    await session.refresh(rule)
    return _alert_response(rule)


# ----- Waiting list -----

@router.get("/waiting-list", response_model=list[WaitingListResponse],
            dependencies=[ADMIN_ONLY])
async def list_waiting_list(session: DbSession) -> list[WaitingListResponse]:
    result = await session.execute(
        select(WaitingListItem).order_by(WaitingListItem.submitted_at.desc())
    )
    return [_waiting_response(w) for w in result.scalars()]


@router.post("/waiting-list", response_model=WaitingListResponse,
             status_code=status.HTTP_201_CREATED, dependencies=[ADMIN_ONLY])
async def add_waiting_list_entry(
    body: WaitingListCreateRequest, session: DbSession
):
    entry = WaitingListItem(
        client_name=body.clientName,
        contact_email=body.contactEmail,
        entity_type=body.entityType,
        requested_allocation=body.requestedAllocation,
        priority=body.priority.value,
        status=WaitingStatus.PENDING_REVIEW.value,
        notes=body.notes,
    )
    session.add(entry)
    await session.commit()
    await session.refresh(entry)
    return _waiting_response(entry)


async def _get_waiting_entry(session, entry_id: uuid.UUID) -> WaitingListItem:
    entry = await session.get(WaitingListItem, entry_id)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Waiting list entry not found: {entry_id}",
        )
    return entry


@router.patch("/waiting-list/{entry_id}/status", response_model=WaitingListResponse,
              dependencies=[ADMIN_ONLY])
async def set_waiting_status(
    entry_id: uuid.UUID, body: WaitingListStatusRequest, session: DbSession
):
    entry = await _get_waiting_entry(session, entry_id)
    entry.status = body.status.value
    if body.notes is not None:
        entry.notes = body.notes
    await session.commit()
    await session.refresh(entry)
    return _waiting_response(entry)


@router.patch("/waiting-list/{entry_id}/priority", response_model=WaitingListResponse,
              dependencies=[ADMIN_ONLY])
async def set_waiting_priority(
    entry_id: uuid.UUID, body: WaitingListPriorityRequest, session: DbSession
):
    entry = await _get_waiting_entry(session, entry_id)
    entry.priority = body.priority.value
    await session.commit()
    await session.refresh(entry)
    return _waiting_response(entry)


@router.post("/waiting-list/{entry_id}/notify", response_model=WaitingListResponse,
             dependencies=[ADMIN_ONLY])
async def notify_waiting_entry(entry_id: uuid.UUID, session: DbSession):
    entry = await _get_waiting_entry(session, entry_id)
    entry.status = WaitingStatus.NOTIFIED.value
    entry.notes = ((entry.notes + "\n") if entry.notes else "") + (
        f"Notification dispatched via {NotificationChannel.EMAIL.value.lower()} at "
        "onboarding desk"
    )
    await session.commit()
    await session.refresh(entry)
    return _waiting_response(entry)
