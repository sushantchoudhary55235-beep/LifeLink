"""Guest emergency request endpoints.

Guest ownership is derived exclusively from the validated guest JWT. Request
bodies cannot establish or override session ownership.
"""

from __future__ import annotations

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.emergency_requests import _to_response
from app.core.database import get_db
from app.core.errors import DuplicateRequestError
from app.dependencies import get_current_guest_session
from app.models import GuestSession
from app.schemas.emergency_request import RequestCreate, RequestResponse
from app.services.audit_service import log_audit_event
from app.services.request_service import create_request, get_request

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post(
    "/guest/requests",
    response_model=RequestResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["guest-requests"],
)
async def create_guest_request(
    body: RequestCreate,
    session: AsyncSession = Depends(get_db),
    guest_session: GuestSession = Depends(get_current_guest_session),
    idempotency_key: UUID | None = Header(default=None),
) -> RequestResponse:
    """Create an emergency request owned by the authenticated guest session."""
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
            requester_id=None,
            guest_session_id=guest_session.id,
            requester_is_guest=True,
            idempotency_key=effective_key,
            actor_id=None,
        )
    except Exception as exc:
        if isinstance(exc, DuplicateRequestError):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=exc.detail) from exc
        raise

    await log_audit_event(
        session,
        action="INSERT",
        resource_type="emergency_requests",
        resource_id=request.id,
        actor_id=None,
        actor_role="GUEST",
    )
    return _to_response(request)


@router.get(
    "/guest/requests/{request_id}",
    response_model=RequestResponse,
    tags=["guest-requests"],
)
async def get_guest_request(
    request_id: UUID,
    session: AsyncSession = Depends(get_db),
    guest_session: GuestSession = Depends(get_current_guest_session),
) -> RequestResponse:
    """Return a request owned by the authenticated guest session."""
    request = await get_request(session, request_id)
    if request.guest_session_id != guest_session.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot access another guest's request",
        )
    return _to_response(request)
