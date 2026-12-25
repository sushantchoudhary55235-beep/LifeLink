"""Tests for the emergency request service and state machine."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import DuplicateRequestError, InvalidStateTransitionError, NotFoundError
from app.models.emergency_requests import RequestStatus
from app.models.enums import CancellationReason, RequestPriority
from app.services.request_service import (
    allowed_transitions,
    can_cancel,
    create_request,
    get_request,
    is_terminal,
    list_requests,
)
from app.services.request_service import transition_request as _transition_request
from app.services.request_service import update_request as _update_request

# Fixtures supplied by conftest.py at session/function scope:
#   - engine: sqlalchemy.ext.asyncio.AsyncEngine (session)
#   - session: sqlalchemy.ext.asyncio.AsyncSession (function)
#   - db_connection: asyncpg.Connection (function)


class TestStateMachine:
    """Tests for the emergency request state machine."""

    @pytest.mark.asyncio
    async def test_allowed_transitions_are_correct(self) -> None:
        """Every status should have a set of allowed next statuses."""
        assert allowed_transitions(RequestStatus.PENDING) == [
            RequestStatus.ASSIGNED,
            RequestStatus.CANCELLED,
        ]
        assert allowed_transitions(RequestStatus.ASSIGNED) == [
            RequestStatus.ENROUTE_SCENE,
            RequestStatus.CANCELLED,
        ]
        assert allowed_transitions(RequestStatus.ENROUTE_SCENE) == [
            RequestStatus.ON_SCENE,
            RequestStatus.CANCELLED,
        ]
        assert allowed_transitions(RequestStatus.ON_SCENE) == [
            RequestStatus.TRANSPORTING,
            RequestStatus.CANCELLED,
        ]
        assert allowed_transitions(RequestStatus.TRANSPORTING) == [
            RequestStatus.AT_HOSPITAL,
            RequestStatus.CANCELLED,
        ]
        assert allowed_transitions(RequestStatus.AT_HOSPITAL) == [
            RequestStatus.CLOSED,
            RequestStatus.CANCELLED,
        ]
        assert allowed_transitions(RequestStatus.CLOSED) == []
        assert allowed_transitions(RequestStatus.CANCELLED) == []

    @pytest.mark.asyncio
    async def test_can_cancel_is_false_for_terminal_statuses(self) -> None:
        for status in (RequestStatus.CLOSED, RequestStatus.CANCELLED):
            assert can_cancel(status) is False

    @pytest.mark.asyncio
    async def test_can_cancel_is_true_for_active_status_at_hospital(self) -> None:
        assert can_cancel(RequestStatus.AT_HOSPITAL) is True

    @pytest.mark.asyncio
    async def test_is_terminal_is_true_for_closed_and_cancelled(self) -> None:
        assert is_terminal(RequestStatus.CLOSED) is True
        assert is_terminal(RequestStatus.CANCELLED) is True

    @pytest.mark.asyncio
    async def test_is_terminal_is_false_for_active_statuses(self) -> None:
        active_statuses = (
            RequestStatus.PENDING,
            RequestStatus.ASSIGNED,
            RequestStatus.ENROUTE_SCENE,
            RequestStatus.ON_SCENE,
            RequestStatus.TRANSPORTING,
            RequestStatus.AT_HOSPITAL,
        )
        for status in active_statuses:
            assert is_terminal(status) is False

    @pytest.mark.asyncio
    async def test_can_cancel_is_true_for_active_statuses(self) -> None:
        active_statuses = (
            RequestStatus.PENDING,
            RequestStatus.ASSIGNED,
            RequestStatus.ENROUTE_SCENE,
            RequestStatus.ON_SCENE,
            RequestStatus.TRANSPORTING,
            RequestStatus.AT_HOSPITAL,
        )
        for status in active_statuses:
            assert can_cancel(status) is True


class TestRequestService:
    """Tests for request service CRUD and idempotency."""

    @pytest.mark.asyncio
    async def test_create_request_persists_all_fields(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="123 Main St, New York, NY",
            chief_complaint="Chest pain",
            triage_score=9.0,
        )
        saved = await get_request(session, request.id)
        assert saved is not None
        assert saved.priority == RequestPriority.URGENT
        assert saved.location == {"type": "Point", "coordinates": [-73.9857, 40.7484]}
        assert saved.address_text == "123 Main St, New York, NY"
        assert saved.patient_info["chief_complaint"] == "Chest pain"
        assert saved.triage_score == 9.0

    @pytest.mark.asyncio
    async def test_create_request_sets_location_from_coords(self, session: AsyncSession) -> None:
        expected_location = {"type": "Point", "coordinates": [-73.9857, 40.7484]}
        request = await create_request(
            session,
            priority=RequestPriority.STANDARD,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Test address",
            triage_score=5.0,
        )
        saved = await get_request(session, request.id)
        assert saved is not None
        assert saved.location == expected_location

    @pytest.mark.asyncio
    async def test_create_request_with_idempotency_key(self, session: AsyncSession) -> None:
        key = uuid.uuid4().hex
        await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Idempotent address",
            chief_complaint="Dizziness",
            triage_score=7.5,
            idempotency_key=uuid.UUID(key),
        )
        # Second call with same idempotency key raises DuplicateRequestError
        with pytest.raises(DuplicateRequestError):
            await create_request(
                session,
                priority=RequestPriority.LOW,
                location_lng=-73.9857,
                location_lat=40.7484,
                address_text="Different address",
                chief_complaint="Headache",
                triage_score=2.0,
                idempotency_key=uuid.UUID(key),
            )

    @pytest.mark.asyncio
    async def test_get_request_returns_active_request(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Active request address",
            triage_score=8.0,
        )
        saved = await get_request(session, request.id)
        assert saved is not None

    @pytest.mark.asyncio
    async def test_get_request_raises_not_found_for_missing_id(self, session: AsyncSession) -> None:
        missing_id = uuid.uuid4()
        with pytest.raises(NotFoundError):
            await get_request(session, missing_id)

    @pytest.mark.asyncio
    async def test_list_requests_returns_only_active(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.CRITICAL,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Active",
            triage_score=10.0,
        )
        requests = await list_requests(session)
        ids = [r.id for r in requests]
        assert request.id in ids

    @pytest.mark.asyncio
    async def test_list_requests_can_filter_by_status(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Pending request",
            triage_score=6.0,
        )
        pending = await list_requests(session, status=RequestStatus.PENDING)
        ids = [r.id for r in pending]
        assert request.id in ids


class TestRequestTransitions:
    """Tests for the request state machine integration in the request service."""

    @pytest.mark.asyncio
    async def test_transition_pending_to_assigned(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Transition test",
            triage_score=8.0,
            status=RequestStatus.PENDING,
        )
        updated = await _transition_request(session, request.id, RequestStatus.ASSIGNED)
        assert updated.status == RequestStatus.ASSIGNED

    @pytest.mark.asyncio
    async def test_transition_assigned_to_enroute_scene(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Transition test",
            triage_score=8.0,
            status=RequestStatus.ASSIGNED,
        )
        updated = await _transition_request(session, request.id, RequestStatus.ENROUTE_SCENE)
        assert updated.status == RequestStatus.ENROUTE_SCENE

    @pytest.mark.asyncio
    async def test_illegal_transition_raises(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Transition test",
            triage_score=8.0,
            status=RequestStatus.PENDING,
        )
        with pytest.raises(InvalidStateTransitionError):
            await _transition_request(session, request.id, RequestStatus.CLOSED)

    @pytest.mark.asyncio
    async def test_cancel_clears_terminal_state(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Cancel test",
            triage_score=8.0,
        )
        updated = await _update_request(
            session,
            request.id,
            cancellation_reason=CancellationReason.PATIENT_REFUSED,
        )
        assert updated.status == RequestStatus.CANCELLED

    @pytest.mark.asyncio
    async def test_cannot_cancel_already_closed_request(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.URGENT,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Closed test",
            triage_score=8.0,
            status=RequestStatus.AT_HOSPITAL,
        )
        # Close the request first so cancellation is no longer allowed
        await _transition_request(session, request.id, RequestStatus.CLOSED)
        with pytest.raises(InvalidStateTransitionError):
            await _update_request(
                session,
                request.id,
                cancellation_reason=CancellationReason.PATIENT_REFUSED,
            )

    @pytest.mark.asyncio
    async def test_full_lifecycle_flow(self, session: AsyncSession) -> None:
        request = await create_request(
            session,
            priority=RequestPriority.CRITICAL,
            location_lng=-73.9857,
            location_lat=40.7484,
            address_text="Full lifecycle test",
            chief_complaint="Cardiac arrest",
            triage_score=10.0,
        )
        req = await _transition_request(session, request.id, RequestStatus.ASSIGNED)
        assert req.status == RequestStatus.ASSIGNED
        req = await _transition_request(session, request.id, RequestStatus.ENROUTE_SCENE)
        assert req.status == RequestStatus.ENROUTE_SCENE
        req = await _transition_request(session, request.id, RequestStatus.ON_SCENE)
        assert req.status == RequestStatus.ON_SCENE
        req = await _transition_request(session, request.id, RequestStatus.TRANSPORTING)
        assert req.status == RequestStatus.TRANSPORTING
        req = await _transition_request(session, request.id, RequestStatus.AT_HOSPITAL)
        assert req.status == RequestStatus.AT_HOSPITAL
        req = await _transition_request(session, request.id, RequestStatus.CLOSED)
        assert req.status == RequestStatus.CLOSED
