"""Driver workflow API.

Drivers (EMT role) retrieve their assigned emergencies, accept assignments,
and update journey statuses. The backend controls the simulated GPS.

Uses the existing request lifecycle enums. No parallel status system.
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

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import NotFoundError
from app.core.security import verify_token
from app.models import Ambulance, CrewMember, Dispatch, EmergencyRequest, User
from app.models.crew import AmbulanceCrewAssignment
from app.models.enums import AmbulanceStatus, DispatchStatus, RequestStatus, UserRole
from app.schemas.dispatch import DispatchResponse
from app.services.gps_simulator import gps_simulator

logger = logging.getLogger(__name__)

router = APIRouter()
bearer = HTTPBearer(auto_error=False)


async def _authenticated_driver(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> tuple[UUID, str]:
    """Require an authenticated EMT, DISPATCHER, or ADMIN for driver actions."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Driver actions require authentication",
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
    if role not in ("EMT", "ADMIN", "DISPATCHER"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only EMTs, dispatchers, and admins can perform driver actions",
        )
    return (UUID(user_id), role)


async def _get_driver_ambulance_id(
    session: AsyncSession,
    actor_id: UUID,
    role: str,
) -> UUID | None:
    """Resolve the authenticated driver's assigned ambulance from existing models.

    Chain: User -> CrewMember -> AmbulanceCrewAssignment -> ambulance_id.
    ADMIN and DISPATCHER roles may access any ambulance (returns None meaning
    no filter). EMT users must have a crew assignment; otherwise None.
    """
    if role in ("ADMIN", "DISPATCHER"):
        return None

    # Find the crew member for this user
    stmt = select(CrewMember).where(CrewMember.user_id == actor_id)
    result = await session.execute(stmt)
    crew_member = result.scalar_one_or_none()
    if crew_member is None:
        return None

    # Find active ambulance crew assignment
    stmt = select(AmbulanceCrewAssignment).where(
        AmbulanceCrewAssignment.crew_member_id == crew_member.id,
        AmbulanceCrewAssignment.is_active.is_(True),
    )
    result = await session.execute(stmt)
    assignment = result.scalar_one_or_none()
    if assignment is None:
        return None

    return assignment.ambulance_id


async def _verify_driver_owns_ambulance(
    session: AsyncSession,
    actor_id: UUID,
    role: str,
    ambulance_id: UUID,
) -> None:
    """Raise 403 if the driver does not own the given ambulance."""
    if role in ("ADMIN", "DISPATCHER"):
        return

    driver_amb_id = await _get_driver_ambulance_id(session, actor_id, role)
    if driver_amb_id is None or driver_amb_id != ambulance_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this ambulance",
        )


async def _verify_driver_owns_request(
    session: AsyncSession,
    actor_id: UUID,
    role: str,
    request_id: UUID,
) -> Dispatch:
    """Verify the driver owns the dispatch for the given request.

    Returns the Dispatch if owned; raises 403/404 otherwise.
    """
    stmt = select(Dispatch).where(Dispatch.request_id == request_id)
    result = await session.execute(stmt)
    dispatch = result.scalar_one_or_none()
    if dispatch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No dispatch for request {request_id}",
        )

    await _verify_driver_owns_ambulance(session, actor_id, role, dispatch.ambulance_id)
    return dispatch


def _location_coords(location: dict[str, object] | None) -> tuple[float | None, float | None]:
    if location is None:
        return (None, None)
    coords = location.get("coordinates")
    if coords is None or not isinstance(coords, list) or len(coords) < 2:
        return (None, None)
    try:
        return (float(coords[0]), float(coords[1]))
    except (TypeError, ValueError):
        return (None, None)


@router.get("/driver/assignments", tags=["driver"])
async def get_driver_assignments(
    session: AsyncSession = Depends(get_db),
    _actor: tuple[UUID, str] = Depends(_authenticated_driver),
) -> list[dict]:
    """Return active dispatches assigned to the driver's ambulance.

    The driver (EMT) sees only their assigned emergencies.
    """
    actor_id, role = _actor

    # Resolve the driver's assigned ambulance
    driver_amb_id = await _get_driver_ambulance_id(session, actor_id, role)

    # Build query: only active dispatches for this ambulance
    stmt = select(Dispatch).where(
        Dispatch.cancelled_at.is_(None),
        Dispatch.status.in_([
            DispatchStatus.ASSIGNED, DispatchStatus.ENROUTE_SCENE,
            DispatchStatus.ON_SCENE, DispatchStatus.TRANSPORTING,
            DispatchStatus.AT_HOSPITAL,
        ]),
    )
    if driver_amb_id is not None:
        stmt = stmt.where(Dispatch.ambulance_id == driver_amb_id)

    result = await session.execute(stmt)
    dispatches = list(result.scalars().all())

    assignments = []
    for d in dispatches:
        try:
            req = await _get_request(session, d.request_id)
            amb = await _get_ambulance(session, d.ambulance_id)
            req_lng, req_lat = _location_coords(req.location)
            amb_lng, amb_lat = _location_coords(amb.location)
            assignments.append({
                "dispatch_id": str(d.id),
                "request_id": str(d.request_id),
                "ambulance_id": str(d.ambulance_id),
                "ambulance_call_sign": amb.call_sign,
                "status": d.status.value if hasattr(d.status, "value") else str(d.status),
                "request_status": req.status.value if hasattr(req.status, "value") else str(req.status),
                "priority": req.priority.value if hasattr(req.priority, "value") else str(req.priority),
                "address_text": req.address_text,
                "chief_complaint": req.patient_info.get("chief_complaint") if req.patient_info else None,
                "request_location_lng": req_lng,
                "request_location_lat": req_lat,
                "ambulance_location_lng": amb_lng,
                "ambulance_location_lat": amb_lat,
                "ambulance_location_updated_at": amb.location_updated_at.isoformat() if amb.location_updated_at else None,
                "assigned_at": d.assigned_at.isoformat() if d.assigned_at else None,
                "simulated": True,
            })
        except NotFoundError:
            continue

    return assignments


@router.post("/driver/assignments/{request_id}/accept", tags=["driver"])
async def accept_assignment(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
    _actor: tuple[UUID, str] = Depends(_authenticated_driver),
) -> dict:
    """Accept an assignment. Starts simulated GPS movement."""
    actor_id, role = _actor

    try:
        request = await _get_request_for_update(session, request_id)
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    # Find the dispatch for this request
    dispatch_stmt = select(Dispatch).where(Dispatch.request_id == request_id)
    result = await session.execute(dispatch_stmt)
    dispatch = result.scalar_one_or_none()
    if dispatch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No dispatch for request {request_id}",
        )

    # Ownership check
    await _verify_driver_owns_ambulance(session, actor_id, role, dispatch.ambulance_id)

    ambulance = await _get_ambulance_for_update(session, dispatch.ambulance_id)
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ambulance {dispatch.ambulance_id} not found",
        )

    # Validate current state
    if request.status != RequestStatus.ASSIGNED:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Request is in {request.status} status, cannot accept. Expected ASSIGNED.",
        )

    # Transition states
    now = datetime.now(UTC)
    request.status = RequestStatus.ENROUTE_SCENE
    request.accepted_at = now
    request.last_status_change_at = now
    ambulance.status = AmbulanceStatus.ENROUTE_SCENE
    dispatch.status = DispatchStatus.ENROUTE_SCENE
    dispatch.enroute_scene_at = now

    await session.commit()

    # Start GPS simulation only in demo mode. When real GPS is enabled, the
    # driver device publishes coordinates instead.
    from app.api.v1.websocket import manager as ws_manager
    started = False
    if not getattr(settings, "REAL_GPS_ENABLED", False):
        started = await gps_simulator.start_simulation(
            ambulance_id=ambulance.id,
            request_id=request_id,
            ws_manager=ws_manager,
        )

    logger.info(
        "Assignment accepted: request=%s ambulance=%s simulation_started=%s",
        request_id,
        ambulance.id,
        started,
    )

    return {
        "request_id": str(request_id),
        "ambulance_id": str(ambulance.id),
        "status": "accepted",
        "simulation_started": started,
        "message": "Assignment accepted, simulated GPS started" if started else "Assignment accepted, simulation already running",
    }


@router.post("/driver/assignments/{request_id}/status", tags=["driver"])
async def update_journey_status(
    request_id: UUID,
    body: dict,
    session: AsyncSession = Depends(get_db),
    _actor: tuple[UUID, str] = Depends(_authenticated_driver),
) -> dict:
    """Update journey status (arrived_pickup, patient_onboard, enroute_hospital, arrived_hospital)."""
    actor_id, role = _actor

    new_status_str = body.get("status")
    if not new_status_str:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Missing 'status' field in body",
        )

    try:
        new_status = RequestStatus(new_status_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid status: {new_status_str}",
        )

    try:
        request = await _get_request_for_update(session, request_id)
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    dispatch_stmt = select(Dispatch).where(Dispatch.request_id == request_id)
    result = await session.execute(dispatch_stmt)
    dispatch = result.scalar_one_or_none()
    if dispatch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No dispatch for request {request_id}",
        )

    # Ownership check
    await _verify_driver_owns_ambulance(session, actor_id, role, dispatch.ambulance_id)

    ambulance = await _get_ambulance_for_update(session, dispatch.ambulance_id)

    # Validate transition
    valid_transitions = {
        RequestStatus.ENROUTE_SCENE: [RequestStatus.ON_SCENE],
        RequestStatus.ON_SCENE: [RequestStatus.TRANSPORTING],
        RequestStatus.TRANSPORTING: [RequestStatus.AT_HOSPITAL],
    }
    allowed = valid_transitions.get(request.status, [])
    if new_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid transition from {request.status} to {new_status}. Allowed: {[s.value for s in allowed]}",
        )

    # Update states
    now = datetime.now(UTC)
    request.status = new_status
    request.last_status_change_at = now
    dispatch.status = DispatchStatus(new_status.value.upper())

    # Set corresponding timestamp based on status
    if new_status == RequestStatus.ON_SCENE:
        dispatch.on_scene_at = now
    elif new_status == RequestStatus.TRANSPORTING:
        dispatch.departed_scene_at = now
    elif new_status == RequestStatus.AT_HOSPITAL:
        dispatch.arrived_hospital_at = now

    # Update ambulance status
    amb_status_map = {
        RequestStatus.ON_SCENE: AmbulanceStatus.ON_SCENE,
        RequestStatus.TRANSPORTING: AmbulanceStatus.TRANSPORTING,
        RequestStatus.AT_HOSPITAL: AmbulanceStatus.AT_HOSPITAL,
    }
    if new_status in amb_status_map:
        ambulance.status = amb_status_map[new_status]

    await session.commit()

    # Broadcast hospital status update if hospital is assigned
    if dispatch.hospital_id is not None:
        try:
            from app.api.v1.websocket import manager as ws_manager
            if new_status == RequestStatus.TRANSPORTING:
                await ws_manager.broadcast_to_topic(
                    "requests",
                    {
                        "type": "hospital_alert",
                        "hospital_id": str(dispatch.hospital_id),
                        "dispatch_id": str(dispatch.id),
                        "request_id": str(request_id),
                        "ambulance_id": str(dispatch.ambulance_id),
                        "status": "transporting",
                        "timestamp": now.isoformat(),
                        "simulated": True,
                    },
                )
            elif new_status == RequestStatus.AT_HOSPITAL:
                await ws_manager.broadcast_to_topic(
                    "requests",
                    {
                        "type": "hospital_arrival",
                        "hospital_id": str(dispatch.hospital_id),
                        "dispatch_id": str(dispatch.id),
                        "request_id": str(request_id),
                        "ambulance_id": str(dispatch.ambulance_id),
                        "status": "at_hospital",
                        "timestamp": now.isoformat(),
                        "simulated": True,
                    },
                )
        except Exception:
            logger.warning("WebSocket broadcast failed for hospital status update", exc_info=True)

    # Stop simulation when arriving at pickup
    if new_status == RequestStatus.ON_SCENE:
        await gps_simulator.stop_simulation(ambulance.id)
        logger.info("GPS simulation stopped (arrived at pickup) for ambulance %s", ambulance.id)

    logger.info(
        "Journey status updated: request=%s %s -> %s",
        request_id,
        request.status,
        new_status,
    )

    return {
        "request_id": str(request_id),
        "status": new_status.value,
        "message": f"Status updated to {new_status.value}",
    }


@router.post("/driver/assignments/{request_id}/decline", tags=["driver"])
async def decline_assignment(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
    _actor: tuple[UUID, str] = Depends(_authenticated_driver),
) -> dict:
    """Decline an assignment. Returns request to PENDING, ambulance to AVAILABLE."""
    actor_id, role = _actor

    try:
        request = await _get_request_for_update(session, request_id)
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    dispatch_stmt = select(Dispatch).where(Dispatch.request_id == request_id)
    result = await session.execute(dispatch_stmt)
    dispatch = result.scalar_one_or_none()
    if dispatch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No dispatch for request {request_id}",
        )

    # Ownership check
    await _verify_driver_owns_ambulance(session, actor_id, role, dispatch.ambulance_id)

    ambulance = await _get_ambulance_for_update(session, dispatch.ambulance_id)

    if request.status != RequestStatus.ASSIGNED:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Cannot decline in {request.status} status. Expected ASSIGNED.",
        )

    # Stop simulation if running
    await gps_simulator.stop_simulation(ambulance.id)

    # Reset states
    request.status = RequestStatus.PENDING
    request.last_status_change_at = datetime.now(UTC)
    ambulance.status = AmbulanceStatus.AVAILABLE
    dispatch.cancelled_at = datetime.now(UTC)
    dispatch.status = DispatchStatus.CANCELLED

    await session.commit()

    return {
        "request_id": str(request_id),
        "status": "declined",
        "message": "Assignment declined, request returned to pending",
    }


@router.get("/driver/location/{ambulance_id}", tags=["driver"])
async def get_ambulance_location(
    ambulance_id: UUID,
    session: AsyncSession = Depends(get_db),
    _actor: tuple[UUID, str] = Depends(_authenticated_driver),
) -> dict:
    """Polling fallback: get current ambulance location."""
    actor_id, role = _actor
    # Ownership check
    await _verify_driver_owns_ambulance(session, actor_id, role, ambulance_id)

    ambulance = await _get_ambulance(session, ambulance_id)
    lng, lat = _location_coords(ambulance.location)
    source = None
    if isinstance(ambulance.location, dict):
        source = ambulance.location.get("source")
    is_real = source == "real_gps"
    return {
        "ambulance_id": str(ambulance_id),
        "location_lng": lng,
        "location_lat": lat,
        "location_updated_at": ambulance.location_updated_at.isoformat() if ambulance.location_updated_at else None,
        "simulated": not is_real,
        "is_real_gps": is_real,
        "gps_source": source or "simulated",
        "is_simulating": gps_simulator.is_running(ambulance_id),
    }


@router.post("/driver/location", tags=["driver"])
async def publish_real_gps_location(
    body: dict,
    session: AsyncSession = Depends(get_db),
    _actor: tuple[UUID, str] = Depends(_authenticated_driver),
) -> dict:
    """Authenticated driver publishes real browser/device geolocation.

    Validates that the driver owns the ambulance and that coordinates are valid.
    Broadcasts the coordinates to all authorized WebSocket subscribers.
    """
    actor_id, role = _actor

    # Accept the request only if REAL_GPS_ENABLED is True in settings;
    # otherwise return 403 to keep demo mode unaffected.
    if not getattr(settings, "REAL_GPS_ENABLED", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Real GPS mode is not enabled. This endpoint is only active when REAL_GPS_ENABLED=true.",
        )

    lng: float | None = body.get("lng")
    lat: float | None = body.get("lat")
    client_ts = body.get("timestamp")

    # Validate optional client timestamp; server time is authoritative.
    if client_ts is not None:
        try:
            datetime.fromisoformat(str(client_ts).replace("Z", "+00:00"))
        except (ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid 'timestamp' value; expected ISO-8601",
            )

    if lng is None or lat is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing 'lng' and/or 'lat' in request body",
        )

    # Validate coordinate ranges
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid coordinates: latitude must be in [-90, 90] and longitude in [-180, 180]",
        )

    # Ownership check: driver must own the ambulance they are broadcasting for
    # We infer ambulance_id from the driver's crew assignment
    stmt = select(CrewMember).where(CrewMember.user_id == actor_id)
    result = await session.execute(stmt)
    crew_member = result.scalar_one_or_none()

    driver_amb_id = await _get_driver_ambulance_id(session, actor_id, role)
    if driver_amb_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Driver is not assigned to any ambulance",
        )

    ambulance = await _get_ambulance(session, driver_amb_id)

    # Verify the driver owns this ambulance
    if role in ("ADMIN", "DISPATCHER"):
        # Admin/dispatcher can broadcast for any ambulance they can manage
        pass
    else:
        # EMT driver must own it
        await _verify_driver_owns_ambulance(session, actor_id, role, driver_amb_id)

    # Prevent simulated GPS and real GPS from controlling the same ambulance at once.
    if gps_simulator.is_running(driver_amb_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Simulated GPS is active for this ambulance. Stop simulation before sending real GPS.",
        )

    # Persist the location
    now = datetime.now(UTC)
    ambulance.location = {"type": "Point", "coordinates": [lng, lat], "source": "real_gps"}
    ambulance.location_updated_at = now
    await session.commit()

    # Broadcast to authorized WebSocket subscribers
    try:
        from app.api.v1.websocket import manager as ws_manager
        await ws_manager.broadcast_to_topic(
            "ambulances",
            {
                "type": "location_update",
                "ambulance_id": str(driver_amb_id),
                "location_lng": lng,
                "location_lat": lat,
                "lng": lng,
                "lat": lat,
                "timestamp": now.isoformat(),
                "simulated": False,
                "is_real_gps": True,
                "gps_source": "real",
            },
        )
    except Exception as exc:
        logger.warning("Real GPS WebSocket broadcast failed: %s", exc)

    logger.info(
        "Driver %s published real GPS: ambulance=%s lng=%.6f lat=%.6f",
        actor_id,
        driver_amb_id,
        lng,
        lat,
    )

    return {
        "ambulance_id": str(driver_amb_id),
        "location_lng": lng,
        "location_lat": lat,
        "location_updated_at": now.isoformat(),
        "simulated": False,
        "is_real_gps": True,
        "message": "Real GPS location published" if getattr(settings, "REAL_GPS_ENABLED", False) else "Real GPS not enabled",
    }


# ---------------------------------------------------------------------------
# Internals
# ---------------------------------------------------------------------------

async def _get_request_for_update(session: AsyncSession, request_id: UUID) -> EmergencyRequest:
    result = await session.execute(
        select(EmergencyRequest).where(
            EmergencyRequest.id == request_id,
            EmergencyRequest.deleted_at.is_(None),
        ).with_for_update()
    )
    request = result.scalar_one_or_none()
    if request is None:
        raise NotFoundError(detail=f"Request {request_id} not found")
    return request


async def _get_ambulance_for_update(session: AsyncSession, ambulance_id: UUID) -> Ambulance:
    result = await session.execute(
        select(Ambulance).where(
            Ambulance.id == ambulance_id,
            Ambulance.is_active.is_(True),
        ).with_for_update()
    )
    ambulance = result.scalar_one_or_none()
    if ambulance is None:
        raise NotFoundError(detail=f"Ambulance {ambulance_id} not found")
    return ambulance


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