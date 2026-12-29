"""Fixed, customer-only facade. The service independently revalidates identity."""

from typing import Annotated
from uuid import UUID
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials
from banking_shared.service_action_schemas import ActionPreview, ActionDecision
from bff.identity.authentication import bearer_scheme, get_customer_user

router = APIRouter(prefix="/service-actions", dependencies=[Depends(get_customer_user)])
Credentials = Annotated[HTTPAuthorizationCredentials, Depends(bearer_scheme)]


async def forward(
    request: Request,
    credentials: HTTPAuthorizationCredentials,
    method: str,
    path: str,
    payload=None,
):
    base = request.app.state.settings.service_api_endpoint
    if not base:
        raise HTTPException(503, detail={"code": "SERVICE_UNAVAILABLE"})
    try:
        # Never use the long streamed-model timeout for bank mutations, or follow redirects with credentials.
        response = await request.app.state.http_client.request(
            method,
            base + "/api/actions" + path,
            headers={"Authorization": "Bearer " + credentials.credentials},
            json=payload,
            timeout=25,
            follow_redirects=False,
        )
        if response.status_code >= 400:
            code = {
                401: "AUTH_REQUIRED",
                403: "ACCESS_DENIED",
                409: "ACTION_CONFLICT",
                422: "INVALID_REQUEST",
            }.get(response.status_code, "SERVICE_UNAVAILABLE")
            raise HTTPException(
                response.status_code
                if response.status_code in {401, 403, 409, 422}
                else 503,
                detail={"code": code},
            )
        if response.status_code != 200 or len(response.content) > 1_000_000:
            raise ValueError()
        return response.json()
    except (httpx.HTTPError, ValueError):
        # Client recovers the owned action list; this facade never retries a POST.
        raise HTTPException(503, detail={"code": "SERVICE_UNAVAILABLE"}) from None


@router.get("")
async def recent(request: Request, credentials: Credentials):
    return await forward(request, credentials, "GET", "")


@router.post("/preview")
async def preview(payload: ActionPreview, request: Request, credentials: Credentials):
    return await forward(
        request, credentials, "POST", "/preview", payload.model_dump(mode="json")
    )


@router.get("/{action_id}")
async def get_action(action_id: UUID, request: Request, credentials: Credentials):
    return await forward(request, credentials, "GET", "/" + str(action_id))


@router.get("/{action_id}/events")
async def events(action_id: UUID, request: Request, credentials: Credentials):
    return await forward(request, credentials, "GET", "/" + str(action_id) + "/events")


@router.post("/{action_id}/decision")
async def decision(
    action_id: UUID, payload: ActionDecision, request: Request, credentials: Credentials
):
    return await forward(
        request,
        credentials,
        "POST",
        "/" + str(action_id) + "/decision",
        payload.model_dump(),
    )
