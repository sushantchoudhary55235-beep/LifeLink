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
from app.models.ambulances import Ambulance
from app.models.dispatches import Dispatch
from app.models.emergency_requests import EmergencyRequest
from app.models.enums import AmbulanceStatus, DispatchStatus, ReadinessStatus, RequestStatus, UserRole, WardType
from app.models.hospitals import Hospital
from app.models.hospital_workflow import Handover, IncomingPatient
from app.models.users import User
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


async def _get_authenticated_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    session: AsyncSession,
) -> User:
    """Resolve and verify an authenticated user from the Bearer token."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = verify_token(credentials.credentials)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        )
    user_id_str = payload.get("sub", "")
    if not user_id_str:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )
    try:
        user_uuid = UUID(user_id_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user ID",
        )
    result = await session.execute(
        select(User).where(User.id == user_uuid, User.deleted_at.is_(None))
    )
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )
    return user


async def _verify_hospital_access(
    session: AsyncSession,
    user: User,
    hospital_id: UUID,
) -> None:
    """Verify hospital access based on user role."""
    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    # DISPATCHER and ADMIN can access any hospital
    if role_val in ("DISPATCHER", "ADMIN"):
        return
    # HOSPITAL_STAFF can only access their own hospital
    if role_val != "HOSPITAL_STAFF":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only hospital staff, dispatchers, and admins can access hospital information",
        )
    if user.hospital_id != hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only access your own hospital's information",
        )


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

    # Verify hospital access for HOSPITAL_STAFF
    from sqlalchemy.ext.asyncio import AsyncSession as AsyncSessionTy
    from sqlalchemy import select
    user_result = await session.execute(select(User).where(User.id == actor_id))
    user = user_result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Actor not found",
        )

    # HOSPITAL_STAFF can only update their own hospital
    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    if role_val == "HOSPITAL_STAFF" and user.hospital_id != hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own hospital's capacity",
        )
    # Other roles must be DISPATCHER or ADMIN
    if role_val not in ("HOSPITAL_STAFF", "DISPATCHER", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only hospital staff, dispatchers, and admins can update capacity",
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


# ---------------------------------------------------------------------------
# Hospital incoming emergency workflow
# ---------------------------------------------------------------------------

@router.get(
    "/hospitals/{hospital_id}/incoming",
    tags=["hospitals"],
)
async def list_incoming_emergencies(
    hospital_id: UUID,
    session: AsyncSession = Depends(get_db),
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> list[dict]:
    """List incoming emergencies for a hospital (hospital staff only)."""
    user = await _get_authenticated_user(credentials, session)
    await _verify_hospital_access(session, user, hospital_id)

    stmt = (
        select(IncomingPatient)
        .where(IncomingPatient.hospital_id == hospital_id)
        .order_by(IncomingPatient.eta.desc())
    )
    result = await session.execute(stmt)
    incoming_list = list(result.scalars().all())

    responses = []
    for inc in incoming_list:
        try:
            dispatch = await session.get(Dispatch, inc.dispatch_id)
            req = await session.get(EmergencyRequest, dispatch.request_id) if dispatch else None
            amb = await session.get(Ambulance, dispatch.ambulance_id) if dispatch else None
            responses.append({
                "incoming_id": str(inc.id),
                "dispatch_id": str(inc.dispatch_id),
                "request_id": str(dispatch.request_id) if dispatch else None,
                "hospital_id": str(inc.hospital_id),
                "readiness_status": inc.readiness_status.value if hasattr(inc.readiness_status, "value") else str(inc.readiness_status),
                "readiness_reason": inc.readiness_reason,
                "eta": inc.eta.isoformat() if inc.eta else None,
                "ward_type": inc.ward_type.value if hasattr(inc.ward_type, "value") else str(inc.ward_type),
                "acknowledged_at": inc.acknowledged_at.isoformat() if inc.acknowledged_at else None,
                "ready_at": inc.ready_at.isoformat() if inc.ready_at else None,
                "priority": req.priority.value if req and hasattr(req.priority, "value") else (str(req.priority) if req else None),
                "chief_complaint": req.patient_info.get("chief_complaint") if req and req.patient_info else None,
                "ambulance_call_sign": amb.call_sign if amb else None,
                "ambulance_status": amb.status.value if amb and hasattr(amb.status, "value") else (str(amb.status) if amb else None),
                "ambulance_location_lng": (
                    amb.location.get("coordinates", [None, None])[0]
                    if amb and isinstance(amb.location, dict)
                    else None
                ),
                "ambulance_location_lat": (
                    amb.location.get("coordinates", [None, None])[1]
                    if amb and isinstance(amb.location, dict)
                    else None
                ),
                "simulated": True,
            })
        except Exception:
            logger.warning("Error building incoming emergency response", exc_info=True)
            continue
    return responses


@router.post(
    "/hospitals/{hospital_id}/incoming/{dispatch_id}/acknowledge",
    tags=["hospitals"],
)
async def acknowledge_incoming(
    hospital_id: UUID,
    dispatch_id: UUID,
    session: AsyncSession = Depends(get_db),
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> dict:
    """Acknowledge an incoming emergency (hospital staff only)."""
    user = await _get_authenticated_user(credentials, session)
    await _verify_hospital_access(session, user, hospital_id)

    stmt = select(IncomingPatient).where(
        IncomingPatient.hospital_id == hospital_id,
        IncomingPatient.dispatch_id == dispatch_id,
    )
    result = await session.execute(stmt)
    incoming = result.scalar_one_or_none()
    if incoming is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No incoming emergency for dispatch {dispatch_id}",
        )

    now = datetime.now(UTC)
    incoming.readiness_status = ReadinessStatus.ACKNOWLEDGED
    incoming.acknowledged_by = user.id
    incoming.acknowledged_at = now
    await session.commit()

    try:
        await manager.broadcast_to_topic(
            "requests",
            {
                "type": "hospital_acknowledged",
                "hospital_id": str(hospital_id),
                "dispatch_id": str(dispatch_id),
                "readiness_status": "acknowledged",
                "timestamp": now.isoformat(),
                "simulated": True,
            },
        )
    except Exception:
        logger.warning("WebSocket broadcast failed for hospital acknowledgement", exc_info=True)

    return {
        "dispatch_id": str(dispatch_id),
        "hospital_id": str(hospital_id),
        "readiness_status": "acknowledged",
        "acknowledged_at": now.isoformat(),
        "message": "Incoming emergency acknowledged",
    }


@router.post(
    "/hospitals/{hospital_id}/incoming/{dispatch_id}/readiness",
    tags=["hospitals"],
)
async def update_readiness(
    hospital_id: UUID,
    dispatch_id: UUID,
    body: dict,
    session: AsyncSession = Depends(get_db),
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> dict:
    """Update readiness status for an incoming emergency (hospital staff only)."""
    user = await _get_authenticated_user(credentials, session)
    await _verify_hospital_access(session, user, hospital_id)

    stmt = select(IncomingPatient).where(
        IncomingPatient.hospital_id == hospital_id,
        IncomingPatient.dispatch_id == dispatch_id,
    )
    result = await session.execute(stmt)
    incoming = result.scalar_one_or_none()
    if incoming is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No incoming emergency for dispatch {dispatch_id}",
        )

    new_status_str = body.get("status", "ready")
    reason = body.get("reason")

    try:
        new_status = ReadinessStatus(new_status_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid readiness status: {new_status_str}",
        )

    valid_transitions = {
        ReadinessStatus.NOTIFIED: [ReadinessStatus.ACKNOWLEDGED, ReadinessStatus.READY, ReadinessStatus.STANDBY, ReadinessStatus.DIVERT],
        ReadinessStatus.ACKNOWLEDGED: [ReadinessStatus.READY, ReadinessStatus.STANDBY, ReadinessStatus.DIVERT],
        ReadinessStatus.READY: [ReadinessStatus.STANDBY, ReadinessStatus.DIVERT],
        ReadinessStatus.STANDBY: [ReadinessStatus.READY, ReadinessStatus.DIVERT],
        ReadinessStatus.DIVERT: [ReadinessStatus.READY, ReadinessStatus.STANDBY],
    }
    current = incoming.readiness_status
    if new_status != current and new_status not in valid_transitions.get(current, []):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid readiness transition from {current} to {new_status}",
        )

    now = datetime.now(UTC)
    incoming.readiness_status = new_status
    incoming.readiness_reason = reason
    if new_status == ReadinessStatus.READY:
        incoming.ready_at = now
    elif new_status == ReadinessStatus.DIVERT:
        incoming.divert_at = now
    await session.commit()

    try:
        await manager.broadcast_to_topic(
            "requests",
            {
                "type": "hospital_readiness_updated",
                "hospital_id": str(hospital_id),
                "dispatch_id": str(dispatch_id),
                "readiness_status": new_status.value,
                "readiness_reason": reason,
                "timestamp": now.isoformat(),
                "simulated": True,
            },
        )
    except Exception:
        logger.warning("WebSocket broadcast failed for hospital readiness update", exc_info=True)

    return {
        "dispatch_id": str(dispatch_id),
        "hospital_id": str(hospital_id),
        "readiness_status": new_status.value,
        "readiness_reason": reason,
        "message": f"Readiness updated to {new_status.value}",
    }


@router.post(
    "/hospitals/{hospital_id}/handover/{dispatch_id}/complete",
    tags=["hospitals"],
)
async def complete_handover(
    hospital_id: UUID,
    dispatch_id: UUID,
    body: dict | None = None,
    session: AsyncSession = Depends(get_db),
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> dict:
    """Complete patient handover (hospital staff confirms receipt)."""
    user = await _get_authenticated_user(credentials, session)
    await _verify_hospital_access(session, user, hospital_id)

    stmt = select(Dispatch).where(Dispatch.id == dispatch_id)
    result = await session.execute(stmt)
    dispatch = result.scalar_one_or_none()
    if dispatch is None:
        stmt = select(Dispatch).where(Dispatch.request_id == dispatch_id)
        result = await session.execute(stmt)
        dispatch = result.scalar_one_or_none()
    if dispatch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Dispatch {dispatch_id} not found",
        )

    if dispatch.hospital_id != hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Dispatch does not belong to this hospital",
        )

    stmt = select(Handover).where(Handover.dispatch_id == dispatch.id)
    result = await session.execute(stmt)
    existing_handover = result.scalar_one_or_none()
    if existing_handover is not None and existing_handover.handoff_time is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Handover already completed for this dispatch",
        )

    request = await session.get(EmergencyRequest, dispatch.request_id)
    if request is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Request {dispatch.request_id} not found",
        )

    req_status = request.status.value if hasattr(request.status, "value") else str(request.status)
    if req_status != "at_hospital":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Cannot complete handover: request is in {req_status} status. Expected at_hospital.",
        )

    now = datetime.now(UTC)

    if existing_handover is None:
        handover = Handover(
            dispatch_id=dispatch.id,
            nurse_id=user.id,
            door_time=now,
            handoff_time=now,
            receiving_notes=(body or {}).get("notes") if body else None,
        )
        session.add(handover)
    else:
        existing_handover.nurse_id = user.id
        existing_handover.door_time = existing_handover.door_time or now
        existing_handover.handoff_time = now
        if body and body.get("notes"):
            existing_handover.receiving_notes = body.get("notes")

    request.status = RequestStatus.CLOSED
    request.last_status_change_at = now

    dispatch.status = DispatchStatus.COMPLETED
    dispatch.completed_at = now

    ambulance = await session.get(Ambulance, dispatch.ambulance_id)
    if ambulance is not None:
        ambulance.status = AmbulanceStatus.RETURNING

    await session.commit()

    try:
        await manager.broadcast_to_topic(
            "requests",
            {
                "type": "handover_completed",
                "hospital_id": str(hospital_id),
                "dispatch_id": str(dispatch.id),
                "request_id": str(dispatch.request_id),
                "timestamp": now.isoformat(),
                "simulated": True,
            },
        )
        await manager.broadcast_to_topic(
            "ambulances",
            {
                "type": "ambulance_status_changed",
                "ambulance_id": str(dispatch.ambulance_id),
                "status": "returning",
                "timestamp": now.isoformat(),
                "simulated": True,
            },
        )
    except Exception:
        logger.warning("WebSocket broadcast failed for handover completion", exc_info=True)

    return {
        "dispatch_id": str(dispatch.id),
        "request_id": str(dispatch.request_id),
        "hospital_id": str(hospital_id),
        "status": "completed",
        "handoff_time": now.isoformat(),
        "message": "Patient handover completed, emergency closed",
    }
