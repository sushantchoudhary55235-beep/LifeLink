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
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import DuplicateRequestError, InvalidRequestError, InvalidStateTransitionError, NotFoundError
from app.core.security import TokenPayload, verify_token
from app.models import EmergencyRequest
from app.models.enums import RequestPriority, RequestStatus
from app.schemas.emergency_request import (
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
    transition_request,
    update_request,
)

logger = logging.getLogger(__name__)

router = APIRouter()

# Bearer is optional on public endpoints but required for mutations that
# record an actor. We allow unauthenticated reads (citizen requests are
# anonymous by default) and authenticated writes when a token is present.
bearer = HTTPBearer(auto_error=False)


async def _optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    session: AsyncSession = Depends(get_db),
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


def _location_coords(geography: Any) -> tuple[float, float]:
    """Extract lng, lat from a GeoAlchemy Geography column.

    Tries shapely first; falls back to parsing the WKT text.
    """
    try:
        from geoalchemy2.shape import to_shape
        geom = to_shape(geography)
        return (geom.x, geom.y)
    except Exception:
        pass

    # Fallback: parse POINT(lng lat) from the EWKT text.
    text = getattr(geography, "text", "")
    import re
    m = re.search(r"POINT\(([-\d.]+)\s([-\d.]+)\)", text or "")
    if m:
        return (float(m.group(1)), float(m.group(2)))
    raise ValueError(f"Cannot parse geography coordinates: {text!r}")


def _to_response(request: EmergencyRequest) -> RequestResponse:
    """Map an EmergencyRequest model to the public response schema."""
    # Geography columns expose a ``desc`` property; convert via shapely
    # when available. For the demo we serialize the WKT coordinates.
    location_lng, location_lat = _location_coords(request.location)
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
        is_dead_unresponsive=request.is_dead_unresponsive,
        triage_score=request.triage_score,
        triage_factors=request.triage_factors,
        requester_id=request.requester_id,
        created_by=request.created_by,
        created_at=request.created_at,
        updated_at=request.updated_at,
        cancelled_at=request.cancelled_at,
        cancelled_by=request.cancelled_by,
        cancellation_reason=request.cancellation_reason,
        cancellation_note=request.cancellation_note,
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
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
    idempotency_key: UUID | None = Header(default=None, description="Client-generated key for safe retry"),
) -> RequestResponse:
    """Submit a new emergency request from a citizen or authenticated user.

    Returns the created request. Duplicate submissions with the same
    ``idempotency_key`` (from body or ``Idempotency-Key`` header) receive
    HTTP 409 with the existing request body.
    """
    actor_id, actor_role = actor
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
            requester_id=body.requester_id,
            idempotency_key=effective_key,
            actor_id=actor_id,
        )
    except DuplicateRequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=exc.detail,
        ) from exc

    logger.info(
        "Emergency request created via API: id=%s priority=%s",
        request.id,
        request.priority,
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

    return _to_response(request)


@router.get(
    "/emergency-requests",
    response_model=list[RequestResponse],
    tags=["emergency-requests"],
)
async def list_emergency_requests(
    session: AsyncSession = Depends(get_db),
    status: RequestStatus | None = Query(default=None),
    priority: RequestPriority | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[RequestResponse]:
    """List active emergency requests with optional status/priority filters."""
    requests = await list_requests(
        session,
        status=status,
        priority=priority,
        limit=limit,
        offset=offset,
    )
    return [_to_response(r) for r in requests]


@router.get(
    "/emergency-requests/{request_id}",
    response_model=RequestResponse,
    responses={404: {"model": RequestResponse}},
    tags=["emergency-requests"],
)
async def get_emergency_request(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
) -> RequestResponse:
    """Return a single emergency request by ID."""
    request = await get_request(session, request_id)
    return _to_response(request)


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
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> RequestResponse:
    """Update mutable fields on an existing emergency request.

    Status transitions are validated against the request lifecycle state
    machine. Unknown or illegal transitions return HTTP 422.
    """
    actor_id, _actor_role = actor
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
    previous = await get_latest_audit_hash(session, "emergency_requests", request_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="emergency_requests",
        resource_id=request_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )

    return _to_response(request)


@router.delete(
    "/emergency-requests/{request_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: {"model": RequestResponse}},
    tags=["emergency-requests"],
)
async def cancel_emergency_request(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
    actor: tuple[UUID | None, str | None] = Depends(_optional_user),
) -> None:
    """Cancel an active emergency request.

    Only non-terminal requests can be cancelled. The caller must be
    authenticated (a valid Bearer token is required).
    """
    actor_id, _actor_role = actor
    if actor_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Cancellation requires authentication",
        )

    try:
        request = await get_request(session, request_id)
    except NotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=exc.detail,
        ) from exc

    if not can_cancel(request.status):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Cannot cancel a request already in {request.status} status",
        )

    request.status = RequestStatus.CANCELLED
    request.cancelled_at = datetime.now(UTC)
    request.cancelled_by = actor_id
    await session.commit()

    # Audit trail entry with hash-chain linking
    previous = await get_latest_audit_hash(session, "emergency_requests", request_id)
    await log_audit_event(
        session,
        action="DELETE",
        resource_type="emergency_requests",
        resource_id=request_id,
        actor_id=actor_id,
        actor_role=actor_role,
        previous_hash=previous,
    )
