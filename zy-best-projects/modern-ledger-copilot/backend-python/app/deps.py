"""FastAPI dependencies: DB session, authentication principal, role guards."""

import uuid
from dataclasses import dataclass, field
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from .database import session_factory
from .models import Role
from .security import decode_token

bearer_scheme = HTTPBearer(auto_error=False)


async def get_db() -> AsyncSession:
    """Yield an AsyncSession per request; closed after the request completes."""
    async with session_factory() as session:
        yield session


DbSession = Annotated[AsyncSession, Depends(get_db)]


@dataclass
class AuthPrincipal:
    username: str
    roles: list[str] = field(default_factory=list)
    client_id: uuid.UUID | None = None

    def has_role(self, role: str) -> bool:
        return role in self.roles


async def get_principal(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> AuthPrincipal:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        claims: dict[str, Any] = decode_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired"
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token"
        )

    roles = [str(r).upper() for r in claims.get("roles", [])]
    raw_client_id = claims.get("client_id")
    return AuthPrincipal(
        username=str(claims.get("sub", "")),
        roles=roles,
        client_id=uuid.UUID(raw_client_id) if raw_client_id else None,
    )


Principal = Annotated[AuthPrincipal, Depends(get_principal)]


def require_roles(*roles: str):
    """Dependency guard allowing any of the given roles."""

    async def _guard(principal: Principal) -> AuthPrincipal:
        if not any(principal.has_role(r) for r in roles):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient privileges for this operation",
            )
        return principal

    return Depends(_guard)


def is_client_scoped(principal: AuthPrincipal) -> bool:
    """CLIENT principals see only their own records; ADMIN/MEMBER see all."""
    return principal.has_role(Role.CLIENT) and not principal.has_role(Role.ADMIN)


def client_scope(principal: AuthPrincipal) -> uuid.UUID | None:
    """The client scope for the current request; None means unrestricted."""
    if is_client_scoped(principal):
        return principal.client_id
    return None
