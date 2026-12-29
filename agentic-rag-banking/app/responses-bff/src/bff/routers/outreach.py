"""Allowlisted staff API facade; provider credentials never reach the browser."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
import httpx

from bff.identity.authentication import get_authenticated_user
from bff.identity.models import UserProfile

router = APIRouter(prefix="/outreach")


async def staff(user: Annotated[UserProfile, Depends(get_authenticated_user)]) -> UserProfile:
    if user.role not in {"admin", "operator"}:
        raise HTTPException(403, detail={"code": "STAFF_REQUIRED"})
    return user


async def proxy(request: Request, path: str, payload: dict | None = None) -> Response:
    base = request.app.state.settings.responses_agent_endpoint.removesuffix("/responses")
    try:
        response = await request.app.state.http_client.request(
            "GET" if payload is None else "POST", base+path, json=payload,
            headers={"Authorization": request.headers.get("Authorization", "")},
        )
    except httpx.HTTPError:
        raise HTTPException(503, detail={"code": "SERVICE_UNAVAILABLE"}) from None
    return Response(content=response.content, status_code=response.status_code,
                    media_type="application/json", headers={"Cache-Control": "no-store"})


@router.get("")
async def queue(request: Request, user: Annotated[UserProfile, Depends(staff)], offset: Annotated[int, Query(ge=0)] = 0) -> Response:
    return await proxy(request, f"/outreach?offset={offset}")


@router.post("")
async def create(payload: dict, request: Request, user: Annotated[UserProfile, Depends(staff)]) -> Response:
    return await proxy(request, "/outreach", payload)


@router.post("/draft")
async def draft(payload: dict, request: Request, user: Annotated[UserProfile, Depends(staff)]) -> Response:
    return await proxy(request, "/outreach/draft", payload)


@router.post("/{identifier}/decision")
async def decide(identifier: UUID, payload: dict, request: Request, user: Annotated[UserProfile, Depends(staff)]) -> Response:
    return await proxy(request, f"/outreach/{identifier}/decision", payload)
