"""Authenticated proxy for a local or Foundry Responses agent."""

from __future__ import annotations

import hashlib
from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response, StreamingResponse

from banking_shared.privacy import redact_responses_payload

from bff.clients.continuation import completed_token, stream_with_continuation
from bff.clients.responses import read_response, send_response
from bff.config.settings import Settings
from bff.identity.chat_input import validate_chat_payload
from bff.identity.authentication import get_customer_user
from bff.identity.conversation import _previous_response
from bff.identity.internal_identity import conversation_scope
from bff.identity.models import AuthenticatedUser
from bff.identity.responses import _upstream_headers


router = APIRouter(prefix="/responses")


@router.post("")
async def create_response(
    payload: dict[str, Any],
    request: Request,
    user: Annotated[AuthenticatedUser, Depends(get_customer_user)],
) -> Response:
    """Forward a Responses request to the configured trusted upstream."""
    if "previous_response_id" in payload or "agent_session_id" in payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_REQUEST"},
        )

    validate_chat_payload(payload)
    requested_conversation = payload.get("conversation")
    if requested_conversation is not None and not isinstance(
        requested_conversation, str
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_REQUEST"},
        )

    settings: Settings = request.app.state.settings
    owner_scope = conversation_scope(user)
    upstream_payload = redact_responses_payload(payload)
    upstream_payload.pop("conversation", None)
    if requested_conversation is not None:
        upstream_payload["previous_response_id"] = _previous_response(
            requested_conversation, owner_scope, settings
        )

    if settings.responses_upstream_mode == "local":
        # The local host scopes workflow checkpoints by session; without a stable one,
        # each turn derives a different session and cannot restore the previous checkpoint.
        upstream_payload["agent_session_id"] = hashlib.sha256(
            f"local-session:{owner_scope}".encode()
        ).hexdigest()

    client: httpx.AsyncClient = request.app.state.http_client
    upstream_request = client.build_request(
        "POST",
        settings.responses_agent_endpoint,
        json=upstream_payload,
        headers=await _upstream_headers(request, user, bool(payload.get("stream"))),
    )
    upstream = await send_response(client, upstream_request)

    response_headers: dict[str, str] = {}
    content_type = upstream.headers.get("content-type", "application/json")
    if content_type.startswith("text/event-stream"):
        return StreamingResponse(
            stream_with_continuation(upstream, owner_scope, settings),
            status_code=upstream.status_code,
            media_type="text/event-stream",
            headers=response_headers,
        )

    content = await read_response(upstream)
    if upstream.is_success:
        token = completed_token(content, owner_scope, settings)
        if not token:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={"code": "SERVICE_UNAVAILABLE"},
            )
        response_headers["X-Conversation-Id"] = token
    return Response(
        content=content,
        status_code=upstream.status_code,
        media_type=content_type,
        headers=response_headers,
    )
