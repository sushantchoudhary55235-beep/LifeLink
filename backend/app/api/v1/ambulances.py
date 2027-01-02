"""Ambulance fleet management endpoints.

Provides CRUD for ambulances plus status-transition validation and
crew assignment. All mutating endpoints are gated behind dispatcher or
admin roles and record audit trail entries.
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

from app.core.database import get_db
from app.core.security import verify_token
from app.models import Ambulance
from app.models.enums import AmbulanceStatus
from app.schemas.ambulance import (
    AmbulanceCreate,
    AmbulanceResponse,
    AmbulanceUpdate,
)
from app.services.audit_service import get_latest_audit_hash, log_audit_event
from app.services.request_service import _build_point
from app.services.gps_fallback import record_gps_update, resolve_tracking_payload

logger = logging.getLogger(__name__)

router = APIRouter()

bearer = HTTPBearer(auto_error=False)

_COORD_MIN = 2


async def _optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> tuple[UUID | None, str | None]:
    """Resolve an optional authenticated actor from the Bearer token."""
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


def _location_coords(
    geography: dict[str, object] | None,
) -> tuple[float | None, float | None]:
    """Extract lng, lat from a location dict or None."""
    if not isinstance(geography, dict):
        return (None, None)
    coords = geography.get("coordinates")
    if coords is None or not isinstance(coords, list) or len(coords) < 2:  # noqa: PLR2004, TRY003
        raise ValueError("Invalid location: missing coordinates")  # noqa: TRY003
    lng = float(coords[0])
    lat = float(coords[1])
    return (lng, lat)


def _to_response(ambulance: Ambulance) -> AmbulanceResponse:
    """Map an Ambulance model to the public response schema."""
    location_lng, location_lat = _location_coords(ambulance.location)
    resolved = resolve_tracking_payload(
        ambulance_id=str(ambulance.id),
        fallback_lat=location_lat if location_lat is not None else 0.0,
        fallback_lng=location_lng if location_lng is not None else 0.0,
    )
    location_lat = float(resolved["lat"])
    location_lng = float(resolved["lng"])
    return AmbulanceResponse(
        id=ambulance.id,
        vehicle_id=ambulance.vehicle_id,
        plate=ambulance.plate,
        call_sign=ambulance.call_sign,
        base_station=ambulance.base_station,
        status=ambulance.status,
        location_lng=location_lng,
        location_lat=location_lat,
        location_updated_at=ambulance.location_updated_at,
        capabilities=ambulance.capabilities,
        gps_device_id=ambulance.gps_device_id,
        max_crew=ambulance.max_crew,
        last_maintenance_at=ambulance.last_maintenance_at,
        next_maintenance_at=ambulance.next_maintenance_at,
        is_active=ambulance.is_active,
        notes=ambulance.notes,
        created_by=ambulance.created_by,
        created_at=ambulance.created_at,
        updated_at=ambulance.updated_at,
    )


# ---------------------------------------------------------------------------
# Ambulance CRUD
# ---------------------------------------------------------------------------


@router.post(
    "/ambulances",
    response_model=AmbulanceResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["ambulances"],
)
async def create_ambulance(
    body: AmbulanceCreate,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> AmbulanceResponse:
    """Register a new ambulance in the fleet (admin/dispatcher only)."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Ambulance registration requires authentication",
        )
    if actor_role not in ("DISPATCHER", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only dispatchers and admins can register ambulances",
        )

    ambulance = Ambulance(
        vehicle_id=body.vehicle_id,
        plate=body.plate,
        call_sign=body.call_sign,
        base_station=body.base_station,
        status=AmbulanceStatus.AVAILABLE,
        capabilities=body.capabilities or [],
        max_crew=body.max_crew,
        gps_device_id=body.gps_device_id,
        notes=body.notes,
        created_by=actor_id,
    )
    session.add(ambulance)
    await session.commit()
    await session.refresh(ambulance)

    logger.info(
        "Ambulance created: id=%s call_sign=%s",
        ambulance.id,
        ambulance.call_sign,
    )

    await log_audit_event(
        session,
        action="INSERT",
        resource_type="ambulances",
        resource_id=ambulance.id,
        actor_id=actor_id,
        actor_role=actor_role,
    )

    return _to_response(ambulance)


@router.get(
    "/ambulances",
    response_model=list[AmbulanceResponse],
    tags=["ambulances"],
)
async def list_ambulances(
    session: AsyncSession = Depends(get_db),
    status: AmbulanceStatus | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[AmbulanceResponse]:
    """List active ambulances with optional status filter."""
    stmt = select(Ambulance).where(Ambulance.is_active.is_(True))
    if status is not None:
        stmt = stmt.where(Ambulance.status == status)
    stmt = stmt.order_by(Ambulance.call_sign).limit(limit).offset(offset)
    result = await session.execute(stmt)
    ambulances = list(result.scalars().all())
    return [_to_response(a) for a in ambulances]


@router.get(
    "/ambulances/{ambulance_id}",
    response_model=AmbulanceResponse,
    responses={404: {"model": AmbulanceResponse}},
    tags=["ambulances"],
)
async def get_ambulance(
    ambulance_id: UUID,
    session: AsyncSession = Depends(get_db),
) -> AmbulanceResponse:
    """Return a single ambulance by ID."""
    result = await session.execute(
        select(Ambulance).where(Ambulance.id == ambulance_id, Ambulance.is_active.is_(True))
    )
    ambulance = result.scalar_one_or_none()
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ambulance {ambulance_id} not found",
        )
    return _to_response(ambulance)


@router.patch(
    "/ambulances/{ambulance_id}",
    response_model=AmbulanceResponse,
    responses={404: {"model": AmbulanceResponse}},
    tags=["ambulances"],
)
async def update_ambulance(  # noqa: PLR0912, PLR0915
    ambulance_id: UUID,
    body: AmbulanceUpdate,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> AmbulanceResponse:  # noqa: PLR0912, PLR0915
    """Update mutable fields on an existing ambulance."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Ambulance updates require authentication",
        )
    if actor_role not in ("DISPATCHER", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only dispatchers and admins can update ambulances",
        )

    result = await session.execute(
        select(Ambulance).where(Ambulance.id == ambulance_id, Ambulance.is_active.is_(True))
    )
    ambulance = result.scalar_one_or_none()
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ambulance {ambulance_id} not found",
        )

    if body.vehicle_id is not None:
        ambulance.vehicle_id = body.vehicle_id
    if body.plate is not None:
        ambulance.plate = body.plate
    if body.call_sign is not None:
        ambulance.call_sign = body.call_sign
    if body.base_station is not None:
        ambulance.base_station = body.base_station
    if body.capabilities is not None:
        ambulance.capabilities = body.capabilities
    if body.max_crew is not None:
        ambulance.max_crew = body.max_crew
    if body.gps_device_id is not None:
        ambulance.gps_device_id = body.gps_device_id
    if body.is_active is not None:
        ambulance.is_active = body.is_active
    if body.notes is not None:
        ambulance.notes = body.notes
    if body.last_maintenance_at is not None:
        ambulance.last_maintenance_at = body.last_maintenance_at
    if body.next_maintenance_at is not None:
        ambulance.next_maintenance_at = body.next_maintenance_at

    # Location update
    if body.location_lng is not None or body.location_lat is not None:
        if body.location_lng is not None:
            lng = body.location_lng
        else:
            current_lng, _ = _location_coords(ambulance.location)
            if current_lng is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Current ambulance location is missing longitude",
                )
            lng = current_lng
        if body.location_lat is not None:
            lat = body.location_lat
        else:
            _, current_lat = _location_coords(ambulance.location)
            if current_lat is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Current ambulance location is missing latitude",
                )
            lat = current_lat
        ambulance.location = _build_point(lng, lat)
        ambulance.location_updated_at = datetime.now(UTC)
        source = getattr(body, "source", "simulated") or "simulated"
        record_gps_update(
            ambulance_id=str(ambulance.id),
            lat=lat,
            lng=lng,
            source="real" if str(source).lower() == "real" else "simulated",
        )

    # Status transition
    if body.status is not None:
        if body.status not in AMBULANCE_TRANSITIONS.get(ambulance.status, []):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(f"Cannot transition ambulance from {ambulance.status} to {body.status}"),
            )
        ambulance.status = body.status

    await session.commit()
    await session.refresh(ambulance)

    logger.info("Ambulance updated: id=%s status=%s", ambulance.id, ambulance.status)

    previous = await get_latest_audit_hash(session, "ambulances", ambulance_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="ambulances",
        resource_id=ambulance_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )

    return _to_response(ambulance)


@router.delete(
    "/ambulances/{ambulance_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: {"model": AmbulanceResponse}},
    tags=["ambulances"],
)
async def deactivate_ambulance(
    ambulance_id: UUID,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> None:
    """Deactivate (soft-delete) an ambulance from the fleet."""
    actor_id, actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Deactivation requires authentication",
        )
    if actor_role not in ("DISPATCHER", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only dispatchers and admins can deactivate ambulances",
        )

    result = await session.execute(select(Ambulance).where(Ambulance.id == ambulance_id))
    ambulance = result.scalar_one_or_none()
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ambulance {ambulance_id} not found",
        )

    ambulance.is_active = False
    await session.commit()

    previous = await get_latest_audit_hash(session, "ambulances", ambulance_id)
    await log_audit_event(
        session,
        action="DELETE",
        resource_type="ambulances",
        resource_id=ambulance_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )


# ---------------------------------------------------------------------------
# Status transitions
# ---------------------------------------------------------------------------

AMBULANCE_TRANSITIONS: dict[AmbulanceStatus, list[AmbulanceStatus]] = {
    AmbulanceStatus.AVAILABLE: [
        AmbulanceStatus.ASSIGNED,
        AmbulanceStatus.MAINTENANCE,
        AmbulanceStatus.OUT_OF_SERVICE,
    ],
    AmbulanceStatus.ASSIGNED: [
        AmbulanceStatus.ENROUTE_SCENE,
        AmbulanceStatus.AVAILABLE,  # released without dispatch
    ],
    AmbulanceStatus.ENROUTE_SCENE: [
        AmbulanceStatus.ON_SCENE,
        AmbulanceStatus.AVAILABLE,  # abandoned enroute
    ],
    AmbulanceStatus.ON_SCENE: [
        AmbulanceStatus.TRANSPORTING,
        AmbulanceStatus.RETURNING,
        AmbulanceStatus.AVAILABLE,  # released on scene
    ],
    AmbulanceStatus.TRANSPORTING: [
        AmbulanceStatus.AT_HOSPITAL,
    ],
    AmbulanceStatus.AT_HOSPITAL: [
        AmbulanceStatus.RETURNING,
    ],
    AmbulanceStatus.RETURNING: [
        AmbulanceStatus.AVAILABLE,
        AmbulanceStatus.MAINTENANCE,
    ],
    AmbulanceStatus.MAINTENANCE: [
        AmbulanceStatus.AVAILABLE,
        AmbulanceStatus.OUT_OF_SERVICE,
    ],
    AmbulanceStatus.OUT_OF_SERVICE: [
        AmbulanceStatus.MAINTENANCE,
        AmbulanceStatus.AVAILABLE,
    ],
}


def allowed_ambulance_transitions(status: AmbulanceStatus) -> list[AmbulanceStatus]:
    """Return every status this ambulance can move to from *status*."""
    return AMBULANCE_TRANSITIONS.get(status, [])
