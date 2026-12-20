"""Authentication endpoints: token issuance, registration, principal info."""

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DbSession, Principal
from ..models import Role, User
from ..schemas import (
    LoginRequest,
    MeResponse,
    RegisterRequest,
    TokenResponse,
    UserInfo,
)
from ..security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication & OAuth"])

ALLOWED_ROLES = {Role.ADMIN, Role.MEMBER, Role.CLIENT}
TOKEN_TTL_SECONDS = 86_400


def _token_response(user: User) -> TokenResponse:
    roles = user.role_list()
    return TokenResponse(
        access_token=create_access_token(user.username, roles, user.client_id),
        refresh_token=create_refresh_token(user.username, roles, user.client_id),
        token_type="Bearer",
        expires_in_seconds=TOKEN_TTL_SECONDS,
        user=UserInfo(
            username=user.username, displayName=user.display_name, roles=roles
        ),
    )


@router.post("/token", response_model=TokenResponse)
async def issue_token(body: LoginRequest, session: DbSession) -> TokenResponse:
    """POST /api/v1/auth/token — exchange credentials for a JWT bearer token."""
    user = (
        await session.execute(select(User).where(User.username == body.username))
    ).scalar_one_or_none()

    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    return _token_response(user)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, session: DbSession) -> TokenResponse:
    existing = (
        await session.execute(select(User).where(User.username == body.username))
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Username already registered: {body.username}",
        )

    requested = [r.upper() for r in body.roles] if body.roles else [Role.CLIENT]
    invalid = [r for r in requested if r not in ALLOWED_ROLES]
    if invalid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported role(s): {', '.join(invalid)}",
        )

    user = User(
        username=body.username,
        password_hash=hash_password(body.password),
        display_name=body.display_name,
        roles=",".join(requested),
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return _token_response(user)


@router.get("/me", response_model=MeResponse)
async def me(principal: Principal) -> MeResponse:
    return MeResponse(
        username=principal.username, roles=principal.roles, client_id=principal.client_id
    )
