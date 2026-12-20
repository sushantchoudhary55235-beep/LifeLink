"""Integration tests for the emergency request API.

Verifies the full request lifecycle: creation, listing, retrieval,
status transitions via the state machine, cancellations, and duplicate
detection with idempotency keys.

These tests run against the configured database. Set TESTING=true and
TEST_DATABASE_URL to an isolated database to avoid side effects.
"""

from __future__ import annotations

import os
import pytest
from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.core.errors import InvalidStateTransitionError
from app.models.enums import RequestPriority, RequestStatus
from app.services.request_service import (
    can_cancel,
    create_request,
    get_request,
    list_requests,
    transition_request,
    update_request,
    allowed_transitions,
)

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture
def sample_coords():
    """A fixed coordinate pair inside the continental US."""
    return -73.9857, 40.7484  #Empire State Building area


@pytest.fixture
def sample_request_body(sample_coords):
    """A minimal valid request payload factory."""
    lng, lat = sample_coords
    return {
        "priority": RequestPriority.URGENT,
        "location_lng": lng,
        "location_lat": lat,
        "address_text": "123 Main St, New York, NY",
        "chief_complaint": "Chest pain",
        "is_dead_unresponsive": False,
    }


@pytest.fixture
async def request_in_db(session, sample_request_body):
    """Create a request in the database and return it.

    The caller is responsible for rolling back the transaction after the
    test; async_session is yielded from the conftest session fixture.
    """
    request = await create_request(
        async_session,
        **sample_request_body,
        actor_id=uuid4(),
    )
    await async_session.refresh(request)
    return request


# ---------------------------------------------------------------------------
# State machine tests
# ---------------------------------------------------------------------------


class TestStateMachine:
    """Pure state-machine behaviour, no database required."""

    def test_allowed_transitions_defined_for_every_status(self):
        for status in RequestStatus:
            transitions = allowed_transitions(status)
            assert isinstance(transitions, list)
            # No duplicate targets
            assert len(transitions) == len(set(transitions))

    def test_pending_can_move_to_assigned_or_cancelled(self):
        assert RequestStatus.ASSIGNED in allowed_transitions(RequestStatus.PENDING)
        assert RequestStatus.CANCELLED in allowed_transitions(RequestStatus.PENDING)
        assert RequestStatus.ON_SCENE not in allowed_transitions(RequestStatus.PENDING)

    def test_on_scene_can_only_move_to_transporting_or_cancelled(self):
        allowed = allowed_transitions(RequestStatus.ON_SCENE)
        assert RequestStatus.TRANSPORTING in allowed
        assert RequestStatus.CANCELLED in allowed
        assert RequestStatus.ASSIGNED not in allowed

    def test_terminal_statuses_have_no_outgoing_transitions(self):
        for status in (RequestStatus.CLOSED, RequestStatus.CANCELLED):
            assert allowed_transitions(status) == []

    def test_can_cancel_returns_false_for_terminal_statuses(self):
        assert can_cancel(RequestStatus.CLOSED) is False
        assert can_cancel(RequestStatus.CANCELLED) is False

    def test_can_cancel_returns_true_for_active_statuses(self):
        for status in (
            RequestStatus.PENDING,
            RequestStatus.ASSIGNED,
            RequestStatus.ENROUTE_SCENE,
            RequestStatus.ON_SCENE,
            RequestStatus.TRANSPORTING,
            RequestStatus.AT_HOSPITAL,
        ):
            assert can_cancel(status) is True


# ---------------------------------------------------------------------------
# Service layer tests (database)
# ---------------------------------------------------------------------------


class TestRequestService:
    """Service-layer behaviour against a real database session."""

    @pytest.mark.asyncio
    async def test_create_request_persists_all_fields(self, session, sample_request_body):
        request = await create_request(
            async_session,
            **sample_request_body,
            actor_id=uuid4(),
        )
        await async_session.refresh(request)

        assert request.priority == sample_request_body["priority"]
        assert request.status == RequestStatus.PENDING
        assert request.address_text == sample_request_body["address_text"]
        assert request.patient_info["chief_complaint"] == sample_request_body["chief_complaint"]
        assert request.is_dead_unresponsive is False
        assert request.cancelled_at is None
        assert request.created_by is not None

    @pytest.mark.asyncio
    async def test_create_request_sets_location_from_coords(self, session, sample_request_body):
        request = await create_request(
            async_session,
            **sample_request_body,
            actor_id=uuid4(),
        )
        await async_session.refresh(request)

        # Parse the geography WKT to verify coordinates
        from geoalchemy2.shape import to_shape
        geom = to_shape(request.location)
        assert abs(geom.x - sample_request_body["location_lng"]) < 1e-9
        assert abs(geom.y - sample_request_body["location_lat"]) < 1e-9

    @pytest.mark.asyncio
    async def test_create_request_with_idempotency_key(self, session, sample_request_body):
        key = uuid4()
        first = await create_request(
            async_session,
            idempotency_key=key,
            actor_id=uuid4(),
            **sample_request_body,
        )

        with pytest.raises(Exception) as exc_info:
            await create_request(
                async_session,
                idempotency_key=key,
                actor_id=uuid4(),
                **sample_request_body,
            )

        # The duplicate detection raises DuplicateRequestError
        assert "already exists" in str(exc_info.value)

    @pytest.mark.asyncio
    async def test_get_request_returns_active_request(self, session, request_in_db):
        fetched = await get_request(async_session, request_in_db.id)
        assert fetched.id == request_in_db.id
        assert fetched.status == request_in_db.status

    @pytest.mark.asyncio
    async def test_get_request_raises_not_found_for_missing_id(self, session):
        missing_id = uuid4()
        with pytest.raises(Exception) as exc_info:
            await get_request(async_session, missing_id)
        assert "not found" in str(exc_info.value).lower()

    @pytest.mark.asyncio
    async def test_list_requests_returns_only_active(self, session, request_in_db):
        requests = await list_requests(async_session)
        assert len(requests) >= 1
        assert all(r.deleted_at is None for r in requests)

    @pytest.mark.asyncio
    async def test_list_requests_can_filter_by_status(self, session, request_in_db):
        # Pending list should include the created request
        pending = await list_requests(async_session, status=RequestStatus.PENDING)
        assert request_in_db.id in {r.id for r in pending}

        # Closed list should be empty for a freshly created request
        closed = await list_requests(async_session, status=RequestStatus.CLOSED)
        assert len(closed) == 0


class TestRequestTransitions:
    """Status-transition behaviour against a real request in the database."""

    @pytest.mark.asyncio
    async def test_transition_pending_to_assigned(self, session, request_in_db):
        updated = await transition_request(
            async_session,
            request_in_db.id,
            RequestStatus.ASSIGNED,
        )
        assert updated.status == RequestStatus.ASSIGNED

    @pytest.mark.asyncio
    async def test_transition_assigned_to_enroute_scene(self, session, request_in_db):
        await transition_request(async_session, request_in_db.id, RequestStatus.ASSIGNED)
        updated = await transition_request(
            async_session,
            request_in_db.id,
            RequestStatus.ENROUTE_SCENE,
        )
        assert updated.status == RequestStatus.ENROUTE_SCENE

    @pytest.mark.asyncio
    async def test_illegal_transition_raises(self, session, request_in_db):
        with pytest.raises(InvalidStateTransitionError):
            await transition_request(
                async_session,
                request_in_db.id,
                RequestStatus.ON_SCENE,  # cannot jump from pending
            )

    @pytest.mark.asyncio
    async def test_cancel_clears_terminal_state(self, session, request_in_db):
        updated = await update_request(
            async_session,
            request_in_db.id,
            cancellation_reason="false_alarm",
            cancellation_note="Caller resolved the issue themselves",
            actor_id=uuid4(),
        )
        assert updated.status == RequestStatus.CANCELLED
        assert updated.cancellation_reason.value == "false_alarm"
        assert updated.cancellation_note == "Caller resolved the issue themselves"

    @pytest.mark.asyncio
    async def test_cannot_cancel_already_closed_request(self, session, request_in_db):
        # Move to closed first
        await transition_request(async_session, request_in_db.id, RequestStatus.ASSIGNED)
        await transition_request(async_session, request_in_db.id, RequestStatus.ENROUTE_SCENE)
        await transition_request(async_session, request_in_db.id, RequestStatus.ON_SCENE)
        await transition_request(async_session, request_in_db.id, RequestStatus.TRANSPORTING)
        await transition_request(async_session, request_in_db.id, RequestStatus.AT_HOSPITAL)
        await transition_request(async_session, request_in_db.id, RequestStatus.CLOSED)

        with pytest.raises(InvalidStateTransitionError, match="Cannot cancel"):
            await update_request(
                async_session,
                request_in_db.id,
                cancellation_reason="false_alarm",
                actor_id=uuid4(),
            )

    @pytest.mark.asyncio
    async def test_full_lifecycle_flow(self, session, request_in_db):
        """Walk the request through every status and back to terminal."""
        path = [
            RequestStatus.ASSIGNED,
            RequestStatus.ENROUTE_SCENE,
            RequestStatus.ON_SCENE,
            RequestStatus.TRANSPORTING,
            RequestStatus.AT_HOSPITAL,
            RequestStatus.CLOSED,
        ]
        for next_status in path:
            request_in_db = await transition_request(
                async_session,
                request_in_db.id,
                next_status,
            )

        assert request_in_db.status == RequestStatus.CLOSED
        assert can_cancel(request_in_db.status) is False
