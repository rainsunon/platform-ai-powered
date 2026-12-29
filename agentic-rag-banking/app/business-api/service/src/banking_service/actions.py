"""The browser, never the LLM, approves exact bank actions."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException

from banking_shared.jwt_identity import get_jwt_customer_principal as customer
from banking_shared.jwt_identity import CustomerPrincipal as Principal
from banking_service.action_store import (
    ActionConflict,
    get_action_store as _get_action_store,
)
from banking_service.bank_gateway import (
    BankRejected,
    BankUnavailable,
    BankUncertain,
    get_gateway,
)
from banking_shared.service_action_schemas import ActionDecision, ActionPreview
from banking_service.action_config import get_settings

router = APIRouter(prefix="/api")
Customer = Annotated[Principal, Depends(customer)]


def get_action_store():
    try:
        return _get_action_store()
    except (RuntimeError, ValueError):
        raise HTTPException(503, detail={"code": "SERVICE_UNAVAILABLE"}) from None


@router.get("/actions")
async def recent_actions(principal: Customer) -> list[dict]:
    return await get_action_store().recent(principal)


@router.post("/actions/preview")
async def preview(intent: ActionPreview, principal: Customer) -> dict:
    if (
        get_settings().bank_backend != "http"
        or not get_settings().bank_base_url
        or not get_settings().bank_api_key
        or not get_settings().action_encryption_key
        or len(get_settings().action_fingerprint_key) < 32
    ):
        raise HTTPException(503, detail={"code": "BANK_UNAVAILABLE"})
    try:
        await get_gateway().authorize(
            intent.operation, principal.customer_id, intent.parameters
        )
        # No address/document/free-text data enters the display summary or a prompt.
        summary = (
            intent.operation.replace("_", " ")
            + "; bank-side completion requires a verified bank receipt"
        )
        row = await get_action_store().create(intent, principal, summary)
        return get_action_store().public(row)
    except PermissionError:
        raise HTTPException(403, detail={"code": "ACCESS_DENIED"}) from None
    except ActionConflict:
        raise HTTPException(409, detail={"code": "ACTION_CONFLICT"}) from None
    except (BankUnavailable, BankRejected):
        raise HTTPException(503, detail={"code": "BANK_UNAVAILABLE"}) from None


@router.get("/actions/{action_id}")
async def get_action(action_id: UUID, principal: Customer) -> dict:
    try:
        return get_action_store().public(
            await get_action_store().get(str(action_id), principal)
        )
    except PermissionError:
        raise HTTPException(403, detail={"code": "ACCESS_DENIED"}) from None


@router.get("/actions/{action_id}/events")
async def action_events(action_id: UUID, principal: Customer) -> list[dict]:
    try:
        return await get_action_store().history(str(action_id), principal)
    except PermissionError:
        raise HTTPException(403, detail={"code": "ACCESS_DENIED"}) from None


@router.post("/actions/{action_id}/decision")
async def decide(
    action_id: UUID, decision: ActionDecision, principal: Customer
) -> dict:
    store = get_action_store()
    try:
        row, dispatch = await store.claim(str(action_id), principal, decision.approve)
        if not dispatch:
            return store.public(row)
        # EXECUTING is durably committed before dispatch. A crash/timeout never
        # becomes permission to resend. Recovery is a read of this same action.
        reference = source = None
        try:
            result = await get_gateway().execute(
                row["operation"],
                principal.customer_id,
                store.payload(row),
                row["action_id"],
            )
            status = {
                "completed": "COMPLETED",
                "accepted": "ACCEPTED",
            }[result["status"]]
            reference, source = result["reference"], result.get("data_source")
        except (BankRejected, BankUnavailable, PermissionError):
            status = "FAILED"
        except BankUncertain:
            status = "UNCERTAIN"
        except Exception:  # noqa: BLE001 - unknown connector failures never permit a resend.
            status = "UNCERTAIN"
        # A ledger-write error propagates; it cannot overwrite a known bank
        # success or send the bank operation again.
        row = await store.finish(row["action_id"], principal, status, reference, source)
        return store.public(row)
    except PermissionError:
        raise HTTPException(403, detail={"code": "ACCESS_DENIED"}) from None
    except ActionConflict:
        raise HTTPException(409, detail={"code": "ACTION_CONFLICT"}) from None
