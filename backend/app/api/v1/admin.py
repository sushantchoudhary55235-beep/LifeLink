"""Admin-only endpoints for provisioning staff accounts.

Only authenticated ADMIN users may call these endpoints. Public registration
remains PATIENT-only. The role is assigned on the backend; the frontend
never determines permissions.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import hash_password
from app.dependencies import require_admin
from app.models import CrewMember, User
from app.models.enums import ApprovalStatus, CrewRole, UserRole
from app.schemas.users import UserResponse

router = APIRouter()


class StaffCreateRequest(BaseModel):
    """Request body for creating a staff account (admin only)."""

    email: EmailStr = Field(..., description="Staff email address")
    password: str = Field(..., min_length=8, max_length=128)
    first_name: str = Field(..., min_length=1, max_length=100)
    last_name: str = Field(..., min_length=1, max_length=100)
    role: UserRole = Field(..., description="DISPATCHER, EMT, or HOSPITAL_STAFF")
    hospital_id: uuid.UUID | None = Field(default=None, description="Required for HOSPITAL_STAFF")
    phone: str | None = Field(default=None, max_length=20)


@router.post(
    "/admin/users",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["admin"],
)
async def create_staff_user(
    body: StaffCreateRequest,
    session: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> User:
    """Create a DISPATCHER, EMT, or HOSPITAL_STAFF account (admin only)."""

    if body.role not in (UserRole.DISPATCHER, UserRole.EMT, UserRole.HOSPITAL_STAFF):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Only DISPATCHER, EMT, or HOSPITAL_STAFF accounts may be created here.",
        )

    if body.role == UserRole.HOSPITAL_STAFF and body.hospital_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="hospital_id is required for HOSPITAL_STAFF accounts.",
        )

    existing = await session.execute(
        select(User).where(User.email == body.email, User.deleted_at.is_(None))
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email already exists",
        )

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        role=body.role,
        first_name=body.first_name,
        last_name=body.last_name,
        phone=body.phone,
        hospital_id=body.hospital_id if body.role == UserRole.HOSPITAL_STAFF else None,
        is_active=True,
        approval_status=ApprovalStatus.APPROVED,
        email_hash=None,
    )
    session.add(user)
    await session.flush()

    # EMTs get a crew member record linked to their user account.
    if body.role == UserRole.EMT:
        crew = CrewMember(
            first_name=body.first_name,
            last_name=body.last_name,
            email=body.email,
            phone=body.phone,
            role=CrewRole.DRIVER,
            is_active=True,
            user_id=user.id,
        )
        session.add(crew)

    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account creation failed",
        ) from None

    await session.refresh(user)
    return user

@router.get(
    "/admin/users/approval-requests",
    tags=["admin"],
)
async def list_approval_requests(
    session: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> list[dict[str, object]]:
    """List all staff accounts pending admin approval."""
    result = await session.execute(
        select(User).where(User.approval_status == ApprovalStatus.PENDING)
    )
    users = result.scalars().all()

    return [
        {
            "id": str(u.id),
            "email": u.email,
            "role": u.role.value,
            "first_name": u.first_name,
            "last_name": u.last_name,
            "phone": u.phone,
            "hospital_id": str(u.hospital_id) if u.hospital_id else None,
            "approval_status": u.approval_status.value if u.approval_status is not None else "",
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.post(
    "/admin/users/{user_id}/approve",
    status_code=status.HTTP_200_OK,
    tags=["admin"],
)
async def approve_staff_user(
    user_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    _admin=Depends(require_admin),
) -> dict[str, object]:
    """Approve a pending staff account, enabling login."""
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if user.approval_status != ApprovalStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User approval status is {user.approval_status.value if user.approval_status is not None else 'unknown'}, cannot approve",
        )

    user.approval_status = ApprovalStatus.APPROVED
    user.is_active = True
    await session.commit()

    if user.role == UserRole.EMT:
        crew_exists = await session.execute(
            select(CrewMember).where(CrewMember.user_id == user.id)
        )
        if crew_exists.scalar_one_or_none() is None:
            crew = CrewMember(
                first_name=user.first_name,
                last_name=user.last_name,
                email=user.email,
                phone=user.phone,
                role=CrewRole.DRIVER,
                is_active=True,
                user_id=user.id,
            )
            session.add(crew)
            await session.commit()

    return {
        "id": str(user.id),
        "email": user.email,
        "role": user.role.value,
        "approval_status": user.approval_status.value if user.approval_status is not None else "",
        "is_active": user.is_active,
        "message": f"User {user.role.value} account approved successfully.",
    }


@router.post(
    "/admin/users/{user_id}/reject",
    status_code=status.HTTP_200_OK,
    tags=["admin"],
)
async def reject_staff_user(
    user_id: uuid.UUID,
    session: AsyncSession = Depends(get_db),
    _admin=Depends(require_admin),
) -> dict[str, object]:
    """Reject a pending staff account, preventing login."""
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if user.approval_status != ApprovalStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"User approval status is {user.approval_status.value if user.approval_status is not None else 'unknown'}, cannot reject",
        )

    user.approval_status = ApprovalStatus.REJECTED
    user.is_active = False
    await session.commit()

    return {
        "id": str(user.id),
        "email": user.email,
        "role": user.role.value,
        "approval_status": user.approval_status.value if user.approval_status is not None else "",
        "is_active": user.is_active,
        "message": f"User {user.role.value} account rejected.",
    }
