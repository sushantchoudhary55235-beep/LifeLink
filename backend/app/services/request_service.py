"""Emergency request lifecycle service and state machine.

Defines the allowed transitions, transition guards, and the service layer
used by the emergency request API endpoints.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import DuplicateRequestError, InvalidStateTransitionError, NotFoundError
from app.models import EmergencyRequest
from app.models.enums import CancellationReason, RequestPriority, RequestStatus
from app.services.audit_service import get_latest_audit_hash, log_audit_event

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# State machine
# ---------------------------------------------------------------------------


def allowed_transitions(status: RequestStatus) -> list[RequestStatus]:
    """Return every status this request can move to from *status*."""
    return _TRANSITIONS.get(status, [])


def can_cancel(status: RequestStatus) -> bool:
    """Any non-terminal request can be cancelled by an authorized actor."""
    return status not in _TERMINAL_STATUSES


def is_terminal(status: RequestStatus) -> bool:
    return status in _TERMINAL_STATUSES


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------


async def create_request(  # noqa: PLR0913
    session: AsyncSession,
    priority: RequestPriority,
    location_lng: float,
    location_lat: float,
    *,
    address_text: str | None = None,
    patient_age: int | None = None,
    patient_sex: str | None = None,
    chief_complaint: str | None = None,
    symptoms: list[str] | None = None,
    is_dead_unresponsive: bool = False,
    requester_id: UUID | None = None,
    guest_session_id: UUID | None = None,
    requester_is_guest: bool = False,
    idempotency_key: UUID | None = None,
    actor_id: UUID | None = None,
    triage_score: float | None = None,
    status: RequestStatus | None = None,
) -> EmergencyRequest:  # noqa: PLR0913
    """Persist a new emergency request and return it.

    Raises:
        DuplicateRequestError: when *idempotency_key* was already used.
    """
    if idempotency_key is not None:
        existing = await session.execute(
            select(EmergencyRequest).where(
                EmergencyRequest.idempotency_key == idempotency_key,
                EmergencyRequest.deleted_at.is_(None),
            )
        )
        existing_request = existing.scalar_one_or_none()
        if existing_request is not None:
            raise DuplicateRequestError(
                detail=f"A request with idempotency key {idempotency_key} already exists",
                existing_id=existing_request.id,
            )

    request = EmergencyRequest(
        priority=priority,
        status=status or RequestStatus.PENDING,
        location=_build_point(location_lng, location_lat),
        address_text=address_text,
        patient_info={
            "age": patient_age,
            "sex": patient_sex,
            "chief_complaint": chief_complaint,
            "symptoms": symptoms,
            "is_dead_unresponsive": is_dead_unresponsive,
        },
        requester_id=requester_id,
        guest_session_id=guest_session_id,
        requester_is_guest=requester_is_guest,
        triage_score=triage_score,
        idempotency_key=idempotency_key,
        cancelled_by=None,
        cancelled_at=None,
        cancellation_reason=None,
        cancellation_note=None,
    )
    session.add(request)
    await session.commit()
    await session.refresh(request)
    logger.info(
        "Request created: id=%s priority=%s lat=%.5f lng=%.5f",
        request.id,
        request.priority,
        location_lat,
        location_lng,
    )

    # Audit trail entry (no previous hash for a newly created resource)
    await log_audit_event(
        session,
        action="INSERT",
        resource_type="emergency_requests",
        resource_id=request.id,
        actor_id=actor_id,
    )

    return request


async def update_request(  # noqa: PLR0913
    session: AsyncSession,
    request_id: UUID,
    *,
    priority: RequestPriority | None = None,
    status: RequestStatus | None = None,
    address_text: str | None = None,
    chief_complaint: str | None = None,
    symptoms: list[str] | None = None,
    triage_score: float | None = None,
    cancellation_reason: CancellationReason | None = None,
    cancellation_note: str | None = None,
    actor_id: UUID | None = None,
) -> EmergencyRequest:  # noqa: PLR0913
    """Apply the allowed updates on an existing request.

    Status transitions go through the state machine via :func:`transition_request`.
    """
    request = await _get_request(session, request_id)

    if status is not None:
        await transition_request(session, request_id, status, actor_id=actor_id)

    if priority is not None and priority != request.priority:
        request.priority = priority

    if address_text is not None:
        request.address_text = address_text

    if chief_complaint is not None:
        request.patient_info["chief_complaint"] = chief_complaint

    if symptoms is not None:
        request.patient_info["symptoms"] = symptoms

    if triage_score is not None:
        request.triage_score = triage_score
        request.triage_factors = request.triage_factors or {}

    if cancellation_reason is not None:
        if not can_cancel(request.status):
            raise InvalidStateTransitionError(
                detail=f"Cannot cancel a request already in {request.status} status"
            )
        request.status = RequestStatus.CANCELLED
        request.cancelled_at = datetime.now(UTC)
        request.cancelled_by = actor_id
        request.cancellation_reason = cancellation_reason
        request.cancellation_note = cancellation_note

    await session.commit()
    await session.refresh(request)

    # Audit trail entry with hash-chain linking
    previous = await get_latest_audit_hash(session, "emergency_requests", request_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="emergency_requests",
        resource_id=request_id,
        actor_id=actor_id,
        previous_hash=previous,
    )

    return request


async def transition_request(
    session: AsyncSession,
    request_id: UUID,
    next_status: RequestStatus,
    *,
    actor_id: UUID | None = None,
) -> EmergencyRequest:
    """Move a request to *next_status* if the transition is allowed."""
    request = await _get_request(session, request_id)

    allowed = allowed_transitions(request.status)
    if next_status not in allowed:
        raise InvalidStateTransitionError(
            detail=f"Cannot transition from {request.status} to {next_status}",
        )

    request.status = next_status
    await session.commit()
    await session.refresh(request)

    # Audit trail entry with hash-chain linking
    previous = await get_latest_audit_hash(session, "emergency_requests", request_id)
    await log_audit_event(
        session,
        action="UPDATE",
        resource_type="emergency_requests",
        resource_id=request_id,
        actor_id=actor_id,
        previous_hash=previous,
    )

    return request


async def list_requests(  # noqa: PLR0913
    session: AsyncSession,
    *,
    status: RequestStatus | None = None,
    priority: RequestPriority | None = None,
    limit: int = 50,
    offset: int = 0,
    requester_id: UUID | None = None,
) -> list[EmergencyRequest]:
    """Return active (non-deleted) requests, optionally filtered."""
    stmt = select(EmergencyRequest).where(EmergencyRequest.deleted_at.is_(None))
    if requester_id is not None:
        stmt = stmt.where(EmergencyRequest.requester_id == requester_id)
    if status is not None:
        stmt = stmt.where(EmergencyRequest.status == status)
    if priority is not None:
        stmt = stmt.where(EmergencyRequest.priority == priority)
    stmt = (
        stmt.order_by(
            EmergencyRequest.created_at.desc(),
        )
        .limit(limit)
        .offset(offset)
    )
    result = await session.execute(stmt)
    return list(result.scalars().all())


async def get_request(session: AsyncSession, request_id: UUID) -> EmergencyRequest:
    """Return a single active request or raise NotFoundError."""
    return await _get_request(session, request_id)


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


def _build_point(lng: float, lat: float) -> dict[str, Any]:
    """Build a GeoJSON Point from WGS84 coordinates.

    Returns a dict in GeoJSON format: {"type": "Point", "coordinates": [lon, lat]}
    """
    return {
        "type": "Point",
        "coordinates": [lng, lat],
    }


# State machine definition (immutable, module-level).
_TERMINAL_STATUSES = frozenset(
    {
        RequestStatus.CLOSED,
        RequestStatus.CANCELLED,
    }
)

_TRANSITIONS: dict[RequestStatus, list[RequestStatus]] = {
    RequestStatus.PENDING: [
        RequestStatus.ASSIGNED,
        RequestStatus.CANCELLED,
    ],
    RequestStatus.ASSIGNED: [
        RequestStatus.ENROUTE_SCENE,
        RequestStatus.CANCELLED,
    ],
    RequestStatus.ENROUTE_SCENE: [
        RequestStatus.ON_SCENE,
        RequestStatus.CANCELLED,
    ],
    RequestStatus.ON_SCENE: [
        RequestStatus.TRANSPORTING,
        RequestStatus.CANCELLED,
    ],
    RequestStatus.TRANSPORTING: [
        RequestStatus.AT_HOSPITAL,
        RequestStatus.CANCELLED,
    ],
    RequestStatus.AT_HOSPITAL: [
        RequestStatus.CLOSED,
        RequestStatus.CANCELLED,
    ],
    RequestStatus.CLOSED: [],
    RequestStatus.CANCELLED: [],
}
