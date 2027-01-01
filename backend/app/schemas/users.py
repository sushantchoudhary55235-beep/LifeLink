"""Pydantic schemas for authentication and user endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models.enums import UserRole


class RegisterRequest(BaseModel):
    """Request body for user registration."""

    email: EmailStr = Field(
        ...,
        description="User email address",
        examples=["dispatcher1@lifelink.demo"],
    )
    password: Annotated[
        str,
        Field(
            ...,
            min_length=8,
            max_length=128,
            description="User password",
        ),
    ]
    first_name: Annotated[
        str,
        Field(
            ...,
            min_length=1,
            max_length=100,
            description="User first name",
        ),
    ]
    last_name: Annotated[
        str,
        Field(
            ...,
            min_length=1,
            max_length=100,
            description="User last name",
        ),
    ]
    phone: str | None = Field(default=None, max_length=20)
    role: UserRole = Field(default=UserRole.PATIENT)
    hospital_id: UUID | None = Field(default=None)


class LoginRequest(BaseModel):
    """Request body for user login."""

    email: EmailStr = Field(
        ...,
        description="Registered email address",
        examples=["dispatcher1@lifelink.demo"],
    )
    password: Annotated[
        str,
        Field(
            ...,
            min_length=1,
            max_length=128,
            description="User password",
        ),
    ]
    role: UserRole | None = Field(default=None)
    selected_role: UserRole | None = Field(
        default=None,
        description="Portal role selected on the frontend; used only for verification",
    )


class RefreshRequest(BaseModel):
    """Request body for token refresh."""

    refresh_token: str = Field(
        ...,
        description="A valid refresh token issued during login or registration",
    )


class TokenResponse(BaseModel):
    """Response body returned after successful authentication."""

    access_token: str
    refresh_token: str
    token_type: str = "Bearer"
    expires_in: int


class UserResponse(BaseModel):
    """Public user representation returned by authenticated endpoints."""

    id: UUID
    email: str
    role: UserRole
    first_name: str | None
    last_name: str | None
    phone: str | None
    is_active: bool
    last_login_at: datetime | None
    hospital_id: UUID | None


class TokenPayload(BaseModel):
    """Internal JWT payload used by dependencies."""

    sub: str
    role: str
    exp: int
    iat: int
    jti: str


class ErrorDetail(BaseModel):
    """Standard error body for auth endpoints."""

    detail: str


class StaffRegisterRequest(BaseModel):
    """Request body for staff (dispatcher, EMT, hospital staff) registration."""

    email: EmailStr = Field(
        ...,
        description="User email address",
        examples=["dispatcher1@lifelink.demo"],
    )
    password: Annotated[
        str,
        Field(
            ...,
            min_length=8,
            max_length=128,
            description="User password",
        ),
    ]
    first_name: Annotated[
        str,
        Field(
            ...,
            min_length=1,
            max_length=100,
            description="User first name",
        ),
    ]
    last_name: Annotated[
        str,
        Field(
            ...,
            min_length=1,
            max_length=100,
            description="User last name",
        ),
    ]
    phone: str | None = Field(default=None, max_length=20)
    role: UserRole = Field(
        ...,
        description="Staff role: DISPATCHER, EMT, or HOSPITAL_STAFF",
    )
    hospital_id: UUID | None = Field(default=None, description="Required for hospital staff")
