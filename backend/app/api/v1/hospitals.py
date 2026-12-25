"""Hospital assets and bed capacity endpoints."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.websocket import manager
from app.core.database import get_db
from app.core.security import verify_token
from app.models.hospitals import Hospital
from app.schemas.hospitals import (
    HospitalCapacityUpdate,
    HospitalCreate,
    HospitalResponse,
    HospitalUpdate,
)
from app.services.audit_service import get_latest_audit_hash, log_audit_event

logger = logging.getLogger(__name__)

router = APIRouter()

bearer = HTTPBearer(auto_error=False)


async def _optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> tuple[UUID | None, str | None]:
    if credentials is None:
        return (None, None)
    payload = verify_token(credentials.credentials)
    if payload is None:
        return (None, None)
    user_id: str = payload.get("sub", "")
    role: str = payload.get("role", "")
    if not user_id:
        return (None, None)
    return (UUID(user_id), role)


def _to_response(hospital: Hospital) -> HospitalResponse:
    return HospitalResponse(
        id=hospital.id,
        name=hospital.name,
        region=hospital.region,
        city=hospital.city,
        state=hospital.state,
        capabilities=hospital.capabilities,
        services=hospital.services,
        contact_phone=hospital.contact_phone,
        contact_email=hospital.contact_email,
        emergency_contact_name=hospital.emergency_contact_name,
        emergency_contact_phone=hospital.emergency_contact_phone,
        address_line1=hospital.address_line1,
        address_line2=hospital.address_line2,
        address_city=hospital.address_city,
        address_state=hospital.address_state,
        address_zip=hospital.address_zip,
        bed_count=hospital.bed_count,
        ed_beds=hospital.ed_beds,
        icu_beds=hospital.icu_beds,
        occupied_beds=hospital.occupied_beds,
        recorded_at=hospital.recorded_at,
        created_by=hospital.created_by,
        created_at=hospital.created_at,
        updated_at=hospital.updated_at,
        capacity_updated_at=hospital.capacity_updated_at,
        diversion_status=hospital.diversion_status,
    )


@router.post(
    "/hospitals",
    response_model=HospitalResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["hospitals"],
)
async def create_hospital(
    body: HospitalCreate,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> HospitalResponse:
    """Create a hospital record (admin/dispatcher only)."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Creating hospitals requires authentication",
        )
    if actor_role not in ("DISPATCHER", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only dispatchers and admins can create hospitals",
        )

    hospital = Hospital(
        name=body.name,
        location=body.location,
        trauma_level=body.trauma_level,
        region=body.region,
        city=body.city,
        state=body.state,
        capabilities=body.capabilities or [],
        services=body.services or [],
        contact_phone=body.contact_phone,
        contact_email=body.contact_email,
        emergency_contact_name=body.emergency_contact_name,
        emergency_contact_phone=body.emergency_contact_phone,
        address_line1=body.address_line1,
        address_line2=body.address_line2,
        address_city=body.address_city,
        address_state=body.address_state,
        address_zip=body.address_zip,
        bed_count=body.bed_count,
        ed_beds=body.ed_beds,
        icu_beds=body.icu_beds,
        occupied_beds=body.occupied_beds,
        recorded_at=body.recorded_at,
        capacity_updated_at=body.capacity_updated_at,
        created_by=actor_id,
    )
    session.add(hospital)
    await session.commit()
    await session.refresh(hospital)

    logger.info("Hospital created: id=%s name=%s", hospital.id, hospital.name)

    await log_audit_event(
        session,
        action="INSERT",
        resource_type="hospitals",
        resource_id=hospital.id,
        actor_id=actor_id,
        actor_role=actor_role,
    )

    return _to_response(hospital)


@router.get(
    "/hospitals",
    response_model=list[HospitalResponse],
    tags=["hospitals"],
)
async def list_hospitals(  # noqa: PLR0913, PLR0917
    session: AsyncSession = Depends(get_db),
    region: str | None = Query(default=None),
    city: str | None = Query(default=None),
    capabilities: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[HospitalResponse]:  # noqa: PLR0913, PLR0917
    """List active hospitals with optional filters."""
    stmt = select(Hospital).where(Hospital.deleted_at.is_(None))

    if region is not None:
        stmt = stmt.where(Hospital.region == region)
    if city is not None:
        stmt = stmt.where(Hospital.city == city)
    if capabilities is not None:
        for value in capabilities.split(","):
            cap = value.strip()
            if cap:
                stmt = stmt.where(Hospital.capabilities.any(cap))  # type: ignore[arg-type]  # noqa: PLR2901

    stmt = stmt.order_by(Hospital.name).limit(limit).offset(offset)
    result = await session.execute(stmt)
    hospitals = list(result.scalars().all())
    return [_to_response(h) for h in hospitals]


@router.get(
    "/hospitals/{hospital_id}",
    response_model=HospitalResponse,
    responses={404: {"model": HospitalResponse}},
    tags=["hospitals"],
)
async def get_hospital(
    hospital_id: UUID,
    session: AsyncSession = Depends(get_db),
) -> HospitalResponse:
    """Return a single hospital by ID."""
    result = await session.execute(
        select(Hospital).where(Hospital.id == hospital_id, Hospital.deleted_at.is_(None))
    )
    hospital = result.scalar_one_or_none()
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Hospital {hospital_id} not found",
        )
    return _to_response(hospital)


@router.patch(
    "/hospitals/{hospital_id}",
    response_model=HospitalResponse,
    responses={404: {"model": HospitalResponse}},
    tags=["hospitals"],
)
async def update_hospital(  # noqa: PLR0912, PLR0915
    hospital_id: UUID,
    body: HospitalUpdate,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> HospitalResponse:  # noqa: PLR0912, PLR0915
    """Update mutable fields on an existing hospital record."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Updating hospitals requires authentication",
        )

    result = await session.execute(
        select(Hospital).where(Hospital.id == hospital_id, Hospital.deleted_at.is_(None))
    )
    hospital = result.scalar_one_or_none()
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Hospital {hospital_id} not found",
        )

    if body.name is not None:
        hospital.name = body.name
    if body.region is not None:
        hospital.region = body.region
    if body.city is not None:
        hospital.city = body.city
    if body.state is not None:
        hospital.state = body.state
    if body.capabilities is not None:
        hospital.capabilities = body.capabilities
    if body.services is not None:
        hospital.services = body.services
    if body.contact_phone is not None:
        hospital.contact_phone = body.contact_phone
    if body.contact_email is not None:
        hospital.contact_email = body.contact_email
    if body.emergency_contact_name is not None:
        hospital.emergency_contact_name = body.emergency_contact_name
    if body.emergency_contact_phone is not None:
        hospital.emergency_contact_phone = body.emergency_contact_phone
    if body.address_line1 is not None:
        hospital.address_line1 = body.address_line1
    if body.address_line2 is not None:
        hospital.address_line2 = body.address_line2
    if body.address_city is not None:
        hospital.address_city = body.address_city
    if body.address_state is not None:
        hospital.address_state = body.address_state
    if body.address_zip is not None:
        hospital.address_zip = body.address_zip
    if body.bed_count is not None:
        hospital.bed_count = body.bed_count
    if body.ed_beds is not None:
        hospital.ed_beds = body.ed_beds
    if body.icu_beds is not None:
        hospital.icu_beds = body.icu_beds
    if body.occupied_beds is not None:
        hospital.occupied_beds = body.occupied_beds

    hospital.capacity_updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(hospital)

    logger.info("Hospital updated: id=%s name=%s", hospital.id, hospital.name)

    previous = await get_latest_audit_hash(session, "hospitals", hospital_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="hospitals",
        resource_id=hospital_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )

    return _to_response(hospital)


@router.delete(
    "/hospitals/{hospital_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: {"model": HospitalResponse}},
    tags=["hospitals"],
)
async def deactivate_hospital(
    hospital_id: UUID,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> None:
    """Deactivate (soft-delete) a hospital record."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Deactivating hospitals requires authentication",
        )

    result = await session.execute(
        select(Hospital).where(Hospital.id == hospital_id, Hospital.deleted_at.is_(None))
    )
    hospital = result.scalar_one_or_none()
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Hospital {hospital_id} not found",
        )

    hospital.deleted_at = datetime.now(UTC)
    await session.commit()

    logger.info("Hospital deactivated: id=%s name=%s", hospital.id, hospital.name)

    previous = await get_latest_audit_hash(session, "hospitals", hospital_id)
    await log_audit_event(
        session,
        action="DELETE",
        resource_type="hospitals",
        resource_id=hospital_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )


@router.post(
    "/hospitals/{hospital_id}/capacity",
    response_model=HospitalResponse,
    tags=["hospitals"],
)
async def update_hospital_capacity(
    hospital_id: UUID,
    body: HospitalCapacityUpdate,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> HospitalResponse:
    """Update bed counts for a hospital and broadcast capacity event."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Updating hospital capacity requires authentication",
        )

    result = await session.execute(
        select(Hospital).where(Hospital.id == hospital_id, Hospital.deleted_at.is_(None))
    )
    hospital = result.scalar_one_or_none()
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Hospital {hospital_id} not found",
        )

    if body.ed_beds is not None:
        hospital.ed_beds = body.ed_beds
    if body.icu_beds is not None:
        hospital.icu_beds = body.icu_beds
    if body.occupied_beds is not None:
        hospital.occupied_beds = body.occupied_beds
    if body.bed_count is not None:
        hospital.bed_count = body.bed_count

    hospital.capacity_updated_at = datetime.now(UTC)
    await session.commit()
    await session.refresh(hospital)

    try:
        await manager.broadcast_to_topic(
            "hospitals",
            {
                "type": "hospital_capacity_updated",
                "hospital_id": str(hospital_id),
                "name": hospital.name,
                "ed_beds": hospital.ed_beds,
                "icu_beds": hospital.icu_beds,
                "occupied_beds": hospital.occupied_beds,
                "capacity_updated_at": hospital.capacity_updated_at.isoformat(),
            },
        )
    except Exception:
        logger.warning("WebSocket broadcast failed for hospital capacity update", exc_info=True)

    previous = await get_latest_audit_hash(session, "hospitals", hospital_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="hospitals",
        resource_id=hospital_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )

    return _to_response(hospital)
