"""JWT token provider and password hashing (bcrypt, 12 rounds)."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from .config import settings

ALGORITHM = "HS256"


def hash_password(raw: str) -> str:
    return bcrypt.hashpw(raw.encode(), bcrypt.gensalt(rounds=12)).decode()


def verify_password(raw: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(raw.encode(), password_hash.encode())
    except ValueError:
        return False


def _build_claims(
    username: str,
    roles: list[str],
    client_id: uuid.UUID | None,
    expires_ms: int,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    claims: dict[str, Any] = {
        "sub": username,
        "roles": roles,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(milliseconds=expires_ms)).timestamp()),
    }
    if client_id is not None:
        claims["client_id"] = str(client_id)
    return claims


def create_access_token(
    username: str, roles: list[str], client_id: uuid.UUID | None = None
) -> str:
    return jwt.encode(
        _build_claims(username, roles, client_id, settings.access_token_expire_ms),
        settings.jwt_secret,
        algorithm=ALGORITHM,
    )


def create_refresh_token(
    username: str, roles: list[str], client_id: uuid.UUID | None = None
) -> str:
    return jwt.encode(
        _build_claims(username, roles, client_id, settings.refresh_token_expire_ms),
        settings.jwt_secret,
        algorithm=ALGORITHM,
    )


def decode_token(token: str) -> dict[str, Any]:
    """Raises jwt.PyJWTError subclasses on invalid/expired tokens."""
    return jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
