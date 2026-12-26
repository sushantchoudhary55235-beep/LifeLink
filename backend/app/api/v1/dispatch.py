"""Dispatch assignment API.

Links ambulances to emergency requests, updates both statuses consistently,
and creates Dispatch records as the source of truth for assignments.
"""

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
from app.core.errors import NotFoundError
from app.core.security import verify_token
from app.models import Ambulance, Dispatch, EmergencyRequest
from app.models.enums import AmbulanceStatus, DispatchStatus, RequestStatus
from app.schemas.dispatch import (
    AvailableAmbulanceView,
    DispatchCreate,
    DispatchResponse,
)
from app.services.audit_service import get_latest_audit_hash, log_audit_event

logger = logging.getLogger(__name__)

router = APIRouter()

bearer = HTTPBearer(auto_error=False)

_COORD_MIN = 2


async def _authenticated_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> tuple[UUID, str]:
    """Require an authenticated dispatcher or admin for dispatch actions."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Dispatch actions require authentication",
        )
    payload = verify_token(credentials.credentials)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token",
        )
    user_id: str = payload.get("sub", "")
    role: str = payload.get("role", "")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )
    if role not in ("DISPATCHER", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only dispatchers and admins can assign ambulances",
        )
    return (UUID(user_id), role)


def _location_coords(
    geography: dict[str, object] | None,
) -> tuple[float | None, float | None]:
    """Extract lng, lat from a location dict or None."""
    if geography is None:
        return (None, None)
    coords = geography.get("coordinates")
    if coords is None or not isinstance(coords, list) or len(coords) < 2:  # noqa: PLR2004, TRY003
        raise ValueError("Invalid location: missing coordinates")  # noqa: TRY003
    lng = float(coords[0])
    lat = float(coords[1])
    return (lng, lat)


def _to_response(
    dispatch: Dispatch, request: EmergencyRequest, ambulance: Ambulance
) -> DispatchResponse:
    """Map a Dispatch + related entities to the response schema."""
    req_lng, req_lat = _location_coords(request.location)
    amb_lng, amb_lat = _location_coords(ambulance.location)
    return DispatchResponse(
        id=dispatch.id,
        request_id=dispatch.request_id,
        ambulance_id=dispatch.ambulance_id,
        hospital_id=dispatch.hospital_id,
        status=dispatch.status,
        request_status=request.status,
        ambulance_status=ambulance.status,
        priority=request.priority,
        address_text=request.address_text,
        chief_complaint=request.patient_info.get("chief_complaint"),
        is_dead_unresponsive=request.patient_info.get("is_dead_unresponsive", False),
        request_location_lng=req_lng,
        request_location_lat=req_lat,
        ambulance_call_sign=ambulance.call_sign,
        ambulance_vehicle_id=ambulance.vehicle_id,
        ambulance_location_lng=amb_lng,
        ambulance_location_lat=amb_lat,
        assigned_at=dispatch.assigned_at,
    )


# ---------------------------------------------------------------------------
# Dispatch assignment
# ---------------------------------------------------------------------------


@router.post(
    "/dispatch/assign",
    response_model=DispatchResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        404: {"model": DispatchResponse},
        422: {"model": DispatchResponse},
    },
    tags=["dispatch"],
)
async def assign_ambulance_to_request(
    body: DispatchCreate,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID, str] = Depends(_authenticated_user),
) -> DispatchResponse:
    """Assign an available ambulance to a pending emergency request.

    Effects:
    - Creates a Dispatch record linking request + ambulance
    - Transitions the request to ASSIGNED
    - Transitions the ambulance to ASSIGNED
    - Broadcasts the assignment via WebSocket (topic: requests)

    Raises 422 if the request is not in a assignable state or the ambulance
    is not available.
    """
    actor_id, actor_role = actor
    actor_uuid: UUID | None = actor_id if isinstance(actor_id, UUID) else None

    # Load both entities
    request = await _get_request(session, body.request_id)
    ambulance = await _get_ambulance(session, body.ambulance_id)

    # Validate states
    if request.status != RequestStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(f"Request is in {request.status} status, cannot assign. Expected PENDING."),
        )

    if ambulance.status != AmbulanceStatus.AVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Ambulance is in {ambulance.status} status, cannot assign. Expected AVAILABLE."
            ),
        )

    # Check for existing dispatch for this request
    existing = await session.execute(select(Dispatch).where(Dispatch.request_id == body.request_id))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Request {body.request_id} already has a dispatch",
        )

    # Prevent double-assignment of the same ambulance
    amb_existing = await session.execute(
        select(Dispatch).where(
            Dispatch.ambulance_id == body.ambulance_id,
            Dispatch.cancelled_at.is_(None),
        )
    )
    if amb_existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ambulance {body.ambulance_id} already has an active dispatch",
        )

    # Create the dispatch record
    dispatch = Dispatch(
        request_id=body.request_id,
        ambulance_id=body.ambulance_id,
        hospital_id=body.hospital_id,
        status=DispatchStatus.ASSIGNED,
        assigned_at=datetime.now(UTC),
        override_reason=body.override_reason,
        override_notes=body.override_notes,
    )
    session.add(dispatch)

    # Transition request to ASSIGNED
    request.status = RequestStatus.ASSIGNED

    # Transition ambulance to ASSIGNED
    ambulance.status = AmbulanceStatus.ASSIGNED

    await session.commit()
    await session.refresh(dispatch)

    logger.info(
        "Dispatch assigned: request=%s ambulance=%s by user=%s",
        body.request_id,
        body.ambulance_id,
        actor_uuid,
    )

    # Audit trail for dispatch
    previous_req = await get_latest_audit_hash(session, "emergency_requests", body.request_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="emergency_requests",
        resource_id=body.request_id,
        actor_id=actor_uuid,
        actor_role=actor_role,
        previous_hash=previous_req,
    )

    previous_amb = await get_latest_audit_hash(session, "ambulances", body.ambulance_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="ambulances",
        resource_id=body.ambulance_id,
        actor_id=actor_uuid,
        actor_role=actor_role,
        previous_hash=previous_amb,
    )

    # Insert audit for dispatch itself
    await log_audit_event(
        session,
        action="INSERT",
        resource_type="dispatches",
        resource_id=dispatch.id,
        actor_id=actor_uuid,
        actor_role=actor_role,
    )

    # WebSocket broadcast: notify dispatchers and ambulance tracking
    try:
        await manager.broadcast_to_topic(
            "requests",
            {
                "type": "request_assigned",
                "request_id": str(body.request_id),
                "ambulance_id": str(body.ambulance_id),
                "ambulance_call_sign": ambulance.call_sign,
                "status": "assigned",
                "timestamp": datetime.now(UTC).isoformat(),
            },
        )
        await manager.broadcast_to_topic(
            "ambulances",
            {
                "type": "ambulance_status_changed",
                "ambulance_id": str(body.ambulance_id),
                "call_sign": ambulance.call_sign,
                "status": "assigned",
                "timestamp": datetime.now(UTC).isoformat(),
            },
        )
    except Exception:
        logger.warning("WebSocket broadcast failed for dispatch assignment", exc_info=True)

    return _to_response(dispatch, request, ambulance)


@router.get(
    "/dispatch/requests",
    response_model=list[DispatchResponse],
    tags=["dispatch"],
)
async def list_active_dispatches(
    session: AsyncSession = Depends(get_db),
    status: DispatchStatus | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[DispatchResponse]:
    """List active dispatches with optional status filter."""
    stmt = select(Dispatch).where(Dispatch.cancelled_at.is_(None))
    if status is not None:
        stmt = stmt.where(Dispatch.status == status)
    stmt = stmt.order_by(Dispatch.assigned_at.desc()).limit(limit).offset(offset)
    result = await session.execute(stmt)
    dispatches = list(result.scalars().all())

    responses = []
    for d in dispatches:
        try:
            req = await _get_request(session, d.request_id)
            amb = await _get_ambulance(session, d.ambulance_id)
            responses.append(_to_response(d, req, amb))
        except NotFoundError:
            continue
    return responses


@router.get(
    "/dispatch/requests/{request_id}",
    response_model=DispatchResponse,
    responses={404: {"model": DispatchResponse}},
    tags=["dispatch"],
)
async def get_dispatch_for_request(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
) -> DispatchResponse:
    """Get the dispatch record for a specific emergency request."""
    dispatch = await _get_dispatch(session, request_id)
    request = await _get_request(session, request_id)
    ambulance = await _get_ambulance(session, dispatch.ambulance_id)
    return _to_response(dispatch, request, ambulance)


@router.get(
    "/dispatch/ambulances/available",
    response_model=list[AvailableAmbulanceView],
    tags=["dispatch"],
)
async def list_available_ambulances(
    session: AsyncSession = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[AvailableAmbulanceView]:
    """List available ambulances suitable for assignment.

    Returns call_sign, vehicle_id, id, location, capabilities, and
    distance (synthetic) for dispatcher assignment UI.
    """
    stmt = (
        select(Ambulance)
        .where(
            Ambulance.is_active.is_(True),
            Ambulance.status == AmbulanceStatus.AVAILABLE,
        )
        .order_by(Ambulance.call_sign)
        .limit(limit)
    )
    result = await session.execute(stmt)
    ambulances = list(result.scalars().all())

    return [_build_available_ambulance_view(a) for a in ambulances]


def _build_available_ambulance_view(
    ambulance: Ambulance,
) -> AvailableAmbulanceView:
    """Map an active available ambulance to the dispatcher list view."""
    location_lng, location_lat = _location_coords(ambulance.location)
    return AvailableAmbulanceView(
        id=str(ambulance.id),
        call_sign=ambulance.call_sign,
        vehicle_id=ambulance.vehicle_id,
        plate=ambulance.plate,
        base_station=ambulance.base_station,
        capabilities=ambulance.capabilities,
        max_crew=ambulance.max_crew,
        location_lng=location_lng,
        location_lat=location_lat,
        gps_device_id=ambulance.gps_device_id,
    )


# ---------------------------------------------------------------------------
# Internals
# ---------------------------------------------------------------------------


async def _get_request(session: AsyncSession, request_id: UUID) -> EmergencyRequest:
    result = await session.execute(
        select(EmergencyRequest).where(
            EmergencyRequest.id == request_id,
            EmergencyRequest.deleted_at.is_(None),
        )
    )
    request = result.scalar_one_or_none()
    if request is None:
        raise NotFoundError(detail=f"Request {request_id} not found")
    return request


async def _get_ambulance(session: AsyncSession, ambulance_id: UUID) -> Ambulance:
    result = await session.execute(
        select(Ambulance).where(
            Ambulance.id == ambulance_id,
            Ambulance.is_active.is_(True),
        )
    )
    ambulance = result.scalar_one_or_none()
    if ambulance is None:
        raise NotFoundError(detail=f"Ambulance {ambulance_id} not found")
    return ambulance


async def _get_dispatch(session: AsyncSession, request_id: UUID) -> Dispatch:
    result = await session.execute(select(Dispatch).where(Dispatch.request_id == request_id))
    dispatch = result.scalar_one_or_none()
    if dispatch is None:
        raise NotFoundError(detail=f"No dispatch for request {request_id}")
    return dispatch
