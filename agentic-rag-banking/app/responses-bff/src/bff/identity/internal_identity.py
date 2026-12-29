"""Signed identity envelope for trusted internal service calls."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json

from bff.identity.models import AuthenticatedUser
from bff.identity.oauth_client import OAuthGrant


def conversation_scope(user: AuthenticatedUser) -> str:
    """Bind checkpoint and continuation custody to the current customer revision."""
    return json.dumps(
        [user.sub, user.customer_id, user.identity_version], separators=(",", ":")
    )


def create_platform_user_id(user: AuthenticatedUser, secret: str) -> str:
    """Derive a stable non-PII Foundry session partition identifier."""
    message = ("foundry-user-v2:" + conversation_scope(user)).encode()
    return "banking." + hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def create_internal_identity(
    user: AuthenticatedUser,
    secret: str,
    grant: OAuthGrant | None = None,
) -> str:
    """Sign verified banking identity and an optional server-owned OAuth grant."""
    claims = {
        "customer_id": user.customer_id,
        "sub": user.sub,
        "email": user.email,
        "locale": user.locale,
    }
    if grant is not None:
        claims.update(
            oauth_access_token=grant.access_token, oauth_expires_at=grant.expires_at
        )
    payload = json.dumps(
        claims,
        separators=(",", ":"),
        sort_keys=True,
    ).encode()
    encoded_payload = base64.urlsafe_b64encode(payload).rstrip(b"=").decode()
    signature = hmac.new(
        secret.encode(), encoded_payload.encode(), hashlib.sha256
    ).hexdigest()
    return f"v1.{encoded_payload}.{signature}"
