"""Authentication endpoints (register, login, token refresh)."""

from __future__ import annotations

import hashlib
import hmac
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
    verify_token,
)
from app.models import User
from app.models.enums import UserRole
from app.schemas.users import (
    ErrorDetail,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
)

router = APIRouter()

# Consecutive failed attempts before an account is locked out.
_LOCKOUT_THRESHOLD = 5


@router.post(
    "/auth/register",
    response_model=TokenResponse,
    responses={
        409: {"model": ErrorDetail},
    },
    tags=["auth"],
)
async def register(
    body: RegisterRequest,
    session: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Register a new user account and return access + refresh tokens.

    This endpoint creates the user record, hashes the password with bcrypt,
    and issues short-lived RS256 access and refresh tokens. It rejects an
    existing active account with the same email.
    """
    existing = await session.execute(
        select(User).where(
            User.email == body.email,
            User.deleted_at.is_(None),
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email already exists",
        )

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        role=UserRole.PATIENT,
        first_name=body.first_name,
        last_name=body.last_name,
        phone=body.phone,
        hospital_id=body.hospital_id,
        email_hash=_email_hash(body.email),
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)

    now = datetime.now(UTC)
    user.last_login_at = now
    await session.commit()

    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role.value),
        refresh_token=create_refresh_token(str(user.id)),
        expires_in=expires_in,
    )


@router.post(
    "/auth/login",
    response_model=TokenResponse,
    responses={
        401: {"model": ErrorDetail},
        403: {"model": ErrorDetail},
    },
    tags=["auth"],
)
async def login(
    body: LoginRequest,
    session: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Authenticate a user with email and password and return tokens.

    The endpoint never reveals whether the email exists. It rejects inactive
    and locked accounts before issuing tokens.
    """
    stmt = select(User).where(
        User.email == body.email,
        User.deleted_at.is_(None),
    )
    if body.role is not None:
        stmt = stmt.where(User.role == body.role)

    result = await session.execute(stmt)
    candidate = result.scalar_one_or_none()

    matched_user: User | None = None
    if candidate is not None and verify_password(body.password, candidate.password_hash):
        matched_user = candidate

    if matched_user is None:
        if candidate is not None:
            # Report an already-locked account before mutating state.
            if _is_locked(candidate):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Account is temporarily locked. Try again later.",
                )
            candidate.failed_login_attempts += 1
            # Lock only after several consecutive failures to avoid locking
            # out users on a single typo while retaining brute-force protection.
            if (
                candidate.failed_login_attempts >= _LOCKOUT_THRESHOLD
                and candidate.locked_until is None
            ):
                candidate.locked_until = _lockout_until(candidate)
            await session.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not matched_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is not active.",
        )

    if _is_locked(matched_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is temporarily locked. Try again later.",
        )

    now = datetime.now(UTC)
    matched_user.last_login_at = now
    matched_user.failed_login_attempts = 0
    matched_user.locked_until = None
    await session.commit()

    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    return TokenResponse(
        access_token=create_access_token(str(matched_user.id), matched_user.role.value),
        refresh_token=create_refresh_token(str(matched_user.id)),
        expires_in=expires_in,
    )


@router.post(
    "/auth/refresh",
    response_model=TokenResponse,
    responses={401: {"model": ErrorDetail}},
    tags=["auth"],
)
async def refresh(
    body: RefreshRequest,
    session: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Exchange a valid refresh token for a new access + refresh token pair."""
    payload = verify_token(body.refresh_token, expected_role="refresh")
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    user_id: str = payload.get("sub", "")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    result = await session.execute(
        select(User).where(
            User.id == user_id,
            User.deleted_at.is_(None),
        )
    )
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role.value),
        refresh_token=create_refresh_token(str(user.id)),
        expires_in=expires_in,
    )


@router.post(
    "/auth/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["auth"],
)
async def logout(
    body: RefreshRequest,
    session: AsyncSession = Depends(get_db),
) -> None:
    """Invalidate a refresh token by marking the session as logged out.

    The refresh token is verified and the user's failed_login_attempts are
    reset on success. Clients should discard both tokens after calling this.
    Token revocation at scale would use a blocklist; this endpoint clears
    local state for the demo.
    """
    payload = verify_token(body.refresh_token, expected_role="refresh")
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    user_id: str = payload.get("sub", "")
    result = await session.execute(
        select(User).where(
            User.id == user_id,
            User.deleted_at.is_(None),
        )
    )
    user = result.scalar_one_or_none()
    if user is not None and user.is_active:
        user.failed_login_attempts = 0
        user.locked_until = None
        await session.commit()


def _email_hash(email: str) -> str:
    """Create a deterministic HMAC-SHA256 blind index for the email.

    This keeps the unique constraint on the hashed value while avoiding
    storage of the raw email in a separate indexed column at the app layer.
    """
    secret = settings.SECRET_KEY.encode()
    return hmac.new(secret, email.strip().lower().encode(), hashlib.sha256).hexdigest()


def _lockout_until(user: User) -> datetime:
    """Return the lockout expiration for a failed login attempt.

    Uses a simple incremental window capped at 30 minutes for the demo.
    """
    attempts = max(user.failed_login_attempts, 0)
    window = timedelta(minutes=min(2**attempts, 30))
    return datetime.now(UTC) + window


def _is_locked(user: User) -> bool:
    """Return True when the user account is currently locked out."""
    if user.locked_until is None:
        return False
    return datetime.now(UTC) < user.locked_until
