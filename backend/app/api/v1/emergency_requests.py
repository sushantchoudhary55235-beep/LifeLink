"""Emergency request API endpoints.

Provides the full CRUD surface for citizen emergency requests plus the
status-transition endpoint used by the dispatch flow. All mutating endpoints
validate the request lifecycle state machine and log to the audit trail.

Audit logging on mutations is wired in here; the audit service writes to the
immutable audit_logs table (hash-chain integrity verified by DB triggers).
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from fastapi import status as http_status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import (
    DuplicateRequestError,
    InvalidStateTransitionError,
    NotFoundError,
)
from app.core.security import verify_token
from app.dependencies import get_current_user
from app.models import Ambulance, Dispatch, EmergencyRequest, Hospital, User
from app.models.enums import RequestPriority, RequestStatus, UserRole
from app.schemas.emergency_request import (
    RequestAmbulanceInfo,
    RequestCreate,
    RequestResponse,
    RequestUpdate,
)
from app.services.audit_service import get_latest_audit_hash, log_audit_event
from app.services.request_service import (
    can_cancel,
    create_request,
    get_request,
    list_requests,
    update_request,
)

logger = logging.getLogger(__name__)

router = APIRouter()

bearer = HTTPBearer(auto_error=False)

_COORD_MIN = 2


async def _optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> tuple[UUID | None, str | None]:
    """Resolve an optional authenticated actor from the Bearer token.

    Returns (user_id, role) when a valid token is supplied, otherwise (None, None).
    """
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
    location: dict[str, object] | None,
) -> tuple[float | None, float | None]:
    """Extract lng, lat from a location dict or None.

    Location is stored as GeoJSON-style dict:
    {"type": "Point", "coordinates": [lng, lat]}

    Defensive: non-dict or malformed locations return (None, None) instead of
    raising, so leftover/malformed rows cannot crash list endpoints.
    """
    if not isinstance(location, dict):
        return (None, None)
    coords = location.get("coordinates")
    if coords is None or not isinstance(coords, list) or len(coords) < 2:  # noqa: PLR2004, TRY003
        return (None, None)
    try:
        lng = float(coords[0])
        lat = float(coords[1])
    except (TypeError, ValueError):
        return (None, None)
    return (lng, lat)


def _to_response(
    request: EmergencyRequest,
    dispatch: Dispatch | None = None,
    ambulance: Ambulance | None = None,
    hospital: Hospital | None = None,
) -> RequestResponse:
    """Map an EmergencyRequest model to the public response schema."""
    location_lng, location_lat = _location_coords(request.location)

    # Resolve dispatch from relationship if not provided
    if dispatch is None:
        dispatch = getattr(request, "dispatch", None)

    amb_info: RequestAmbulanceInfo | None = None
    amb_obj: Ambulance | None = ambulance
    if amb_obj is None and dispatch is not None:
        amb_obj = getattr(dispatch, "ambulance", None)
    if amb_obj is not None:
        amb_lng, amb_lat = _location_coords(amb_obj.location)
        amb_info = RequestAmbulanceInfo(
            id=amb_obj.id,
            call_sign=amb_obj.call_sign,
            location_lat=amb_lat,
            location_lng=amb_lng,
            status=str(amb_obj.status) if amb_obj.status else None,
            eta_min=None,
        )

    hosp_name: str | None = None
    hosp_obj: Hospital | None = hospital
    if hosp_obj is None and dispatch is not None:
        hosp_obj = getattr(dispatch, "hospital", None)
    if hosp_obj is not None:
        hosp_name = hosp_obj.name

    return RequestResponse(
        id=request.id,
        priority=request.priority,
        status=request.status,
        location_lng=location_lng,
        location_lat=location_lat,
        address_text=request.address_text,
        patient_age=request.patient_info.get("age"),
        patient_sex=request.patient_info.get("sex"),
        chief_complaint=request.patient_info.get("chief_complaint"),
        symptoms=request.patient_info.get("symptoms"),
        is_dead_unresponsive=request.patient_info.get("is_dead_unresponsive", False),
        triage_score=request.triage_score,
        triage_factors=request.triage_factors,
        requester_id=request.requester_id,
        created_at=request.created_at,
        updated_at=request.updated_at,
        cancelled_at=request.cancelled_at,
        cancelled_by=request.cancelled_by,
        cancellation_reason=request.cancellation_reason,
        cancellation_note=request.cancellation_note,
        ambulance_id=dispatch.ambulance_id if dispatch else None,
        ambulance_call_sign=amb_info.call_sign if amb_info else None,
        hospital_id=dispatch.hospital_id if dispatch else None,
        hospital_name=hosp_name,
        ambulance=amb_info,
    )


# ---------------------------------------------------------------------------
# Public endpoints
# ---------------------------------------------------------------------------


@router.post(
    "/emergency-requests",
    response_model=RequestResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        409: {"model": RequestResponse},
    },
    tags=["emergency-requests"],
)
async def create_emergency_request(
    body: RequestCreate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    idempotency_key: UUID | None = Header(
        default=None, description="Client-generated key for safe retry"
    ),
) -> RequestResponse:
    """Submit a new emergency request from an authenticated patient.

    Returns the created request. Duplicate submissions with the same
    ``idempotency_key`` (from body or ``Idempotency-Key`` header) receive
    HTTP 409 with the existing request body.
    """
    actor_id = current_user.id
    actor_role = current_user.role.value
    if body.requester_id is not None and body.requester_id != actor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot create a request on behalf of another user",
        )
    # Header takes precedence over body field
    effective_key = idempotency_key or body.idempotency_key
    try:
        request = await create_request(
            session,
            priority=body.priority,
            location_lng=body.location_lng,
            location_lat=body.location_lat,
            address_text=body.address_text,
            patient_age=body.patient_age,
            patient_sex=body.patient_sex,
            chief_complaint=body.chief_complaint,
            symptoms=body.symptoms,
            is_dead_unresponsive=body.is_dead_unresponsive,
            requester_id=actor_id,
            idempotency_key=effective_key,
            actor_id=actor_id,
        )
    except DuplicateRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=exc.detail,
        ) from exc

    logger.info(
        "Emergency request created via API: id=%s priority=%s submitted_lng=%.6f submitted_lat=%.6f persisted=%s",
        request.id,
        request.priority,
        body.location_lng,
        body.location_lat,
        request.location,
    )

    # Audit trail entry (no previous hash for a newly created resource)
    await log_audit_event(
        session,
        action="INSERT",
        resource_type="emergency_requests",
        resource_id=request.id,
        actor_id=actor_id,
        actor_role=actor_role,
    )

    # Auto-assign nearest hospital + ambulance and start GPS simulation
    try:
        from app.services.auto_assign_service import auto_assign_request
        from app.api.v1.websocket import manager as ws_manager

        result = await auto_assign_request(
            request.id,
            emergency_type=body.emergency_type,
            ws_manager=ws_manager,
        )
        logger.info("Auto-assignment result for %s: %s", request.id, result)
        if isinstance(result, dict) and result.get("error"):
            logger.error("Auto-assignment returned error for %s: %s", request.id, result["error"])
        # Refresh the request object so the response reflects the new status
        await session.refresh(request)

        # Load dispatch + ambulance + hospital for response enrichment
        dispatch = None
        ambulance = None
        hospital_obj = None
        if request.status == RequestStatus.ASSIGNED:
            try:
                ds_stmt = select(Dispatch).where(Dispatch.request_id == request.id)
                ds_res = await session.execute(ds_stmt)
                dispatch = ds_res.scalar_one_or_none()
                if dispatch:
                    ambulance = await session.get(Ambulance, dispatch.ambulance_id)
                    if dispatch.hospital_id:
                        hospital_obj = await session.get(Hospital, dispatch.hospital_id)
            except Exception:
                pass

    except Exception as exc:
        logger.exception("Auto-assignment failed for request %s", request.id)

    # Load dispatch + ambulance + hospital (fallback if not set above)
    if dispatch is None:
        try:
            ds_stmt = select(Dispatch).where(Dispatch.request_id == request.id)
            ds_res = await session.execute(ds_stmt)
            dispatch = ds_res.scalar_one_or_none()
            if dispatch:
                ambulance = await session.get(Ambulance, dispatch.ambulance_id)
                if dispatch.hospital_id:
                    hospital_obj = await session.get(Hospital, dispatch.hospital_id)
        except Exception:
            pass

    return _to_response(request, dispatch=dispatch, ambulance=ambulance, hospital=hospital_obj)


@router.get(
    "/emergency-requests",
    response_model=list[RequestResponse],
    tags=["emergency-requests"],
)
async def list_emergency_requests(  # noqa: PLR0913, PLR0917
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    status: RequestStatus | None = Query(default=None),
    priority: RequestPriority | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[RequestResponse]:
    """List active emergency requests with optional status/priority filters.

    Patients only see their own requests. Dispatchers and authorized admins
    see the full request queue. Other roles are not allowed to view the
    dispatcher-wide queue.
    """
    if current_user.role == UserRole.PATIENT:
        requester_filter = current_user.id
    elif current_user.role in (UserRole.DISPATCHER, UserRole.ADMIN):
        requester_filter = None
    else:
        raise HTTPException(
            status_code=http_status.HTTP_403_FORBIDDEN,
            detail="This role cannot access the request queue",
        )
    requests = await list_requests(
        session,
        status=status,
        priority=priority,
        limit=limit,
        offset=offset,
        requester_id=requester_filter,
    )
    out: list[RequestResponse] = []
    for r in requests:
        dispatch = None
        ambulance = None
        hospital_obj = None
        try:
            ds_stmt = select(Dispatch).where(Dispatch.request_id == r.id)
            ds_res = await session.execute(ds_stmt)
            dispatch = ds_res.scalar_one_or_none()
            if dispatch:
                ambulance = await session.get(Ambulance, dispatch.ambulance_id)
                if dispatch.hospital_id:
                    hospital_obj = await session.get(Hospital, dispatch.hospital_id)
        except Exception:
            pass
        out.append(_to_response(r, dispatch=dispatch, ambulance=ambulance, hospital=hospital_obj))
    return out


@router.get(
    "/emergency-requests/{request_id}",
    response_model=RequestResponse,
    responses={404: {"model": RequestResponse}},
    tags=["emergency-requests"],
)
async def get_emergency_request(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RequestResponse:
    """Return a single emergency request by ID."""
    request = await get_request(session, request_id)
    if (
        current_user.role == UserRole.PATIENT
        and request.requester_id is not None
        and request.requester_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot access another patient's request",
        )
    dispatch = None
    ambulance = None
    hospital_obj = None
    try:
        ds_stmt = select(Dispatch).where(Dispatch.request_id == request.id)
        ds_res = await session.execute(ds_stmt)
        dispatch = ds_res.scalar_one_or_none()
        if dispatch:
            ambulance = await session.get(Ambulance, dispatch.ambulance_id)
            if dispatch.hospital_id:
                hospital_obj = await session.get(Hospital, dispatch.hospital_id)
    except Exception:
        pass
    return _to_response(request, dispatch=dispatch, ambulance=ambulance, hospital=hospital_obj)


@router.patch(
    "/emergency-requests/{request_id}",
    response_model=RequestResponse,
    responses={
        404: {"model": RequestResponse},
        422: {"model": RequestResponse},
    },
    tags=["emergency-requests"],
)
async def update_emergency_request(
    request_id: UUID,
    body: RequestUpdate,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> RequestResponse:
    """Update mutable fields on an existing emergency request.

    Status transitions are validated against the request lifecycle state
    machine. Unknown or illegal transitions return HTTP 422.
    """
    actor_id = current_user.id
    _actor_role = current_user.role.value
    existing = await get_request(session, request_id)
    if (
        current_user.role == UserRole.PATIENT
        and existing.requester_id is not None
        and existing.requester_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot modify another patient's request",
        )
    try:
        request = await update_request(
            session,
            request_id,
            priority=body.priority,
            status=body.status,
            address_text=body.address_text,
            chief_complaint=body.chief_complaint,
            symptoms=body.symptoms,
            triage_score=body.triage_score,
            cancellation_reason=body.cancellation_reason,
            cancellation_note=body.cancellation_note,
            actor_id=actor_id,
        )
    except InvalidStateTransitionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.detail,
        ) from exc
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    # Audit trail entry with hash-chain linking
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="emergency_requests",
        resource_id=request_id,
        actor_id=actor_id,
        actor_role=_actor_role,
        previous_hash=await get_latest_audit_hash(session, "emergency_requests", request_id),
    )

    dispatch = None
    ambulance = None
    hospital_obj = None
    try:
        ds_stmt = select(Dispatch).where(Dispatch.request_id == request.id)
        ds_res = await session.execute(ds_stmt)
        dispatch = ds_res.scalar_one_or_none()
        if dispatch:
            ambulance = await session.get(Ambulance, dispatch.ambulance_id)
            if dispatch.hospital_id:
                hospital_obj = await session.get(Hospital, dispatch.hospital_id)
    except Exception:
        pass
    return _to_response(request, dispatch=dispatch, ambulance=ambulance, hospital=hospital_obj)


@router.delete(
    "/emergency-requests/{request_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: {"model": RequestResponse}},
    tags=["emergency-requests"],
)
async def cancel_emergency_request(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    """Cancel an active emergency request.

    Only non-terminal requests can be cancelled. The caller must be
    authenticated (a valid Bearer token is required).
    """
    actor_id = current_user.id
    _actor_role = current_user.role.value

    try:
        request = await get_request(session, request_id)
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    if (
        current_user.role == UserRole.PATIENT
        and request.requester_id is not None
        and request.requester_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot cancel another patient's request",
        )

    if not can_cancel(request.status):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Cannot cancel a request already in {request.status} status",
        )

    # Reuse existing flow below by skipping duplicate checks
    request.status = RequestStatus.CANCELLED
    request.cancelled_at = datetime.now(UTC)
    request.cancelled_by = actor_id
    await session.commit()

    await log_audit_event(
        session,
        action="DELETE",
        resource_type="emergency_requests",
        resource_id=request_id,
        actor_id=actor_id,
        actor_role=_actor_role,
        previous_hash=await get_latest_audit_hash(session, "emergency_requests", request_id),
    )
