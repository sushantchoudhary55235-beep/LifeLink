"""User management endpoints (current user, role-gated resources)."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.dependencies import get_current_user
from app.models import User
from app.schemas.users import UserResponse

router = APIRouter()


@router.get(
    "/users/me",
    response_model=UserResponse,
    tags=["users"],
)
async def read_current_user(current_user: User = Depends(get_current_user)) -> User:
    """Return the authenticated user's profile.

    Sensitive fields such as password_hash, mfa_secret, email_hash, and
    phone_hash are not included in the response model.
    """
    return current_user
