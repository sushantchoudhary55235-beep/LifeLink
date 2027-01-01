"""Authentication and authorization dependencies for FastAPI."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import (
    AccountInactiveError,
    AuthError,
    InsufficientRoleError,
    InvalidCredentialsError,
    NotFoundError,
)
from app.core.security import verify_guest_token, verify_token
from app.models import GuestSession, User
from app.models.enums import GuestSessionStatus, UserRole


# team convention: security is logging, not access control in responses.
# Bare exception is acceptable here because FastAPI translates HTTPException.
# Generic error handler keeps responses from leaking internal context.
def _auth_error_to_http(err: AuthError) -> HTTPException:
    return HTTPException(status_code=err.status_code, detail=err.detail)


# Bearer token scheme used across protected endpoints.
bearer_scheme = HTTPBearer(auto_error=True)


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer_scheme)],
    session: AsyncSession = Depends(get_db),
) -> User:
    """Resolve the authenticated user from the Bearer token.

    Raises HTTP 401 when the token is invalid or expired, 403 when the user
    account is inactive or locked, and 404 when the user cannot be found.
    """
    payload = verify_token(credentials.credentials)
    if payload is None:
        raise _auth_error_to_http(InvalidCredentialsError())

    user_id = payload.get("sub")
    if not user_id:
        raise _auth_error_to_http(InvalidCredentialsError())

    stmt = select(User).where(User.id == user_id, User.deleted_at.is_(None))
    result = await session.execute(stmt)
    user = result.scalar_one_or_none()
    if user is None:
        raise _auth_error_to_http(NotFoundError("User not found"))

    if not user.is_active:
        raise _auth_error_to_http(AccountInactiveError())

    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Alias that explicitly requires an active user for clarity in routers."""
    if not current_user.is_active:
        raise _auth_error_to_http(AccountInactiveError())
    return current_user


def require_role(*allowed_roles: UserRole) -> Callable[[User], Awaitable[User]]:
    """Return a dependency that restricts access to the given roles.

    Usage:
        user: User = Depends(require_role(UserRole.DISPATCHER, UserRole.ADMIN))
    """

    async def _check(current_user: User = Depends(get_current_user)) -> User:
        """Marker dependency used by role-gated resource routes."""
        if current_user.role not in allowed_roles:
            raise _auth_error_to_http(
                InsufficientRoleError(detail="This resource is not available for your role")
            )
        return current_user

    return _check


# Convenience shortcuts for the most common role gates.
require_dispatcher = require_role(UserRole.DISPATCHER, UserRole.ADMIN)
require_emt = require_role(UserRole.EMT, UserRole.DISPATCHER, UserRole.ADMIN)
require_hospital = require_role(UserRole.HOSPITAL_STAFF, UserRole.ADMIN)
require_admin = require_role(UserRole.ADMIN)


async def get_current_guest_session(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer_scheme)],
    session: AsyncSession = Depends(get_db),
) -> GuestSession:
    """Resolve an active guest session from a guest Bearer token."""
    payload = verify_guest_token(credentials.credentials)
    if payload is None:
        raise _auth_error_to_http(InvalidCredentialsError())

    try:
        session_id = UUID(payload["sub"])
    except ValueError as exc:
        raise _auth_error_to_http(InvalidCredentialsError()) from exc

    result = await session.execute(
        select(GuestSession).where(
            GuestSession.id == session_id,
            GuestSession.deleted_at.is_(None),
        )
    )
    guest_session = result.scalar_one_or_none()
    if guest_session is None:
        raise _auth_error_to_http(NotFoundError("Guest session not found"))
    if guest_session.status != GuestSessionStatus.ACTIVE:
        raise _auth_error_to_http(InvalidCredentialsError())
    if guest_session.expires_at <= datetime.now(UTC):
        guest_session.status = GuestSessionStatus.EXPIRED
        await session.commit()
        raise _auth_error_to_http(InvalidCredentialsError())
    return guest_session
