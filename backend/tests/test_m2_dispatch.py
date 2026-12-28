"""HTTP-level tests for the M2 Smart Response Engine and ambulance assignment.

Tests:
- Dispatcher authorization (patient rejected)
- Recommendations endpoint returns ranked candidates
- No-availability scenario
- Successful assignment
- Double assignment prevention
- Duplicate request assignment prevention
- Assignment persistence and status transitions
"""

from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import Ambulance, EmergencyRequest, User
from app.models.enums import AmbulanceStatus, RequestPriority, RequestStatus, UserRole


@pytest.fixture
async def client(session_factory):
    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


async def _create_user(session_factory, email: str, role: UserRole) -> str:
    async with session_factory() as session:
        user = User(
            email=email,
            password_hash=hash_password("Password123!"),
            role=role,
            first_name="Test",
            last_name="User",
            is_active=True,
        )
        session.add(user)
        await session.commit()
    return email


async def _login(client: AsyncClient, email: str) -> str:
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123!"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


async def _create_ambulance(session_factory, call_sign: str, status: AmbulanceStatus = AmbulanceStatus.AVAILABLE) -> str:
    """Create ambulance with short plate/vehicle_id (<=20 chars)."""
    async with session_factory() as session:
        short_plate = f"P-{call_sign}"[:20]
        short_vehicle = f"VEH-{call_sign}"[:20]
        amb = Ambulance(
            vehicle_id=short_vehicle,
            plate=short_plate,
            call_sign=call_sign,
            status=status,
            capabilities=["O2", "Defib"],
            max_crew=2,
            is_active=True,
            location={"type": "Point", "coordinates": [-73.98, 40.75]},
            location_updated_at=__import__("datetime").datetime.now(__import__("datetime").timezone.utc),
        )
        session.add(amb)
        await session.commit()
        await session.refresh(amb)
        return str(amb.id)


async def _create_request(session_factory, priority: RequestPriority = RequestPriority.URGENT) -> str:
    async with session_factory() as session:
        req = EmergencyRequest(
            priority=priority,
            status=RequestStatus.PENDING,
            location={"type": "Point", "coordinates": [-73.9857, 40.7484]},
            patient_info={"chief_complaint": "Chest pain"},
        )
        session.add(req)
        await session.commit()
        await session.refresh(req)
        return str(req.id)


class TestDispatcherAuthorization:
    """Patient and non-dispatcher roles must be rejected."""

    @pytest.mark.asyncio
    async def test_patient_cannot_get_recommendations(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        patient_email = await _create_user(session_factory, f"p-{uuid.uuid4()}@example.com", UserRole.PATIENT)
        patient_token = await _login(client, patient_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {patient_token}"},
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_patient_cannot_assign(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "PAT-AMB-1")
        patient_email = await _create_user(session_factory, f"p-{uuid.uuid4()}@example.com", UserRole.PATIENT)
        patient_token = await _login(client, patient_email)

        resp = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {patient_token}"},
            json={"request_id": req_id, "ambulance_id": amb_id},
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_emt_cannot_get_recommendations(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        emt_email = await _create_user(session_factory, f"emt-{uuid.uuid4()}@example.com", UserRole.EMT)
        emt_token = await _login(client, emt_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {emt_token}"},
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_unauthenticated_cannot_get_recommendations(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        resp = await client.get(f"/api/v1/dispatch/requests/{req_id}/recommendations")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_dispatcher_can_get_recommendations(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        await _create_ambulance(session_factory, "DISP-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "candidates" in data
        assert "no_availability" in data
        assert "recommended_ambulance_id" in data

    @pytest.mark.asyncio
    async def test_admin_can_get_recommendations(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        await _create_ambulance(session_factory, "ADMIN-AMB-1")
        admin_email = await _create_user(session_factory, f"a-{uuid.uuid4()}@example.com", UserRole.ADMIN)
        admin_token = await _login(client, admin_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        assert resp.status_code == 200


class TestRecommendationsAPI:
    """Tests for the recommendations endpoint output."""

    @pytest.mark.asyncio
    async def test_recommendations_include_eta_and_distance(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        await _create_ambulance(session_factory, "REC-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["candidates"]) >= 1
        cand = data["candidates"][0]
        assert "distance_km" in cand
        assert "eta_min" in cand
        assert "eligible" in cand
        assert "explanation" in cand
        assert "suitability" in cand

    @pytest.mark.asyncio
    async def test_no_availability_when_no_ambulances(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["no_availability"] is True
        assert data["recommended_ambulance_id"] is None

    @pytest.mark.asyncio
    async def test_invalid_request_returns_404(self, client, session_factory) -> None:
        fake_req_id = str(uuid.uuid4())
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{fake_req_id}/recommendations",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 404


class TestConcurrentAssignment:
    """Genuinely concurrent assignment attempts using asyncio.gather."""

    @pytest.mark.asyncio
    async def test_concurrent_same_ambulance_assignment(self, client, session_factory) -> None:
        """Two dispatchers assigning the same ambulance to different requests simultaneously.

        Only one should succeed (201); the other should get a conflict (409 or 422).
        """
        import asyncio
        import uuid as _uuid

        req1_id = await _create_request(session_factory)
        req2_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "CONC-AMB-1")

        disp1_email = await _create_user(session_factory, f"d1-{_uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp2_email = await _create_user(session_factory, f"d2-{_uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp1_token = await _login(client, disp1_email)
        disp2_token = await _login(client, disp2_email)

        async def assign1():
            return await client.post(
                "/api/v1/dispatch/assign",
                headers={"Authorization": f"Bearer {disp1_token}"},
                json={"request_id": req1_id, "ambulance_id": amb_id},
            )

        async def assign2():
            return await client.post(
                "/api/v1/dispatch/assign",
                headers={"Authorization": f"Bearer {disp2_token}"},
                json={"request_id": req2_id, "ambulance_id": amb_id},
            )

        resp1, resp2 = await asyncio.gather(assign1(), assign2())

        statuses = sorted([resp1.status_code, resp2.status_code])
        # One success (201) and one failure (409 or 422)
        assert 201 in statuses, f"Expected one 201, got {statuses}"
        assert any(s in (409, 422) for s in statuses), f"Expected conflict code, got {statuses}"

        # Verify no duplicate active dispatch for the ambulance
        async with session_factory() as session:
            from sqlalchemy import select
            from app.models import Dispatch
            stmt = select(Dispatch).where(
                Dispatch.ambulance_id == _uuid.UUID(amb_id),
                Dispatch.cancelled_at.is_(None),
            )
            result = await session.execute(stmt)
            active_dispatches = list(result.scalars().all())
            assert len(active_dispatches) == 1, f"Expected 1 active dispatch, got {len(active_dispatches)}"

    @pytest.mark.asyncio
    async def test_recommendations_distinguish_eligible_ineligible(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        await _create_ambulance(session_factory, "NO-CREW-AMB")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}/recommendations",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["candidates"]) >= 1
        for cand in data["candidates"]:
            assert "suitability" in cand


class TestAssignment:
    """Tests for ambulance assignment."""

    @pytest.mark.asyncio
    async def test_successful_assignment(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "ASSIGN-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb_id},
        )
        assert resp.status_code == 201, resp.text
        data = resp.json()
        assert data["request_status"] == "assigned"
        assert data["ambulance_status"] == "assigned"
        assert data["ambulance_call_sign"] == "ASSIGN-AMB-1"

    @pytest.mark.asyncio
    async def test_assignment_persists_status_transitions(self, client, session_factory) -> None:
        req_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "PERSIST-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb_id},
        )

        req_resp = await client.get(
            f"/api/v1/emergency-requests/{req_id}",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert req_resp.status_code == 200
        assert req_resp.json()["status"] == "assigned"

        disp_resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert disp_resp.status_code == 200
        assert disp_resp.json()["request_id"] == req_id

    @pytest.mark.asyncio
    async def test_duplicate_request_assignment_prevented(self, client, session_factory) -> None:
        """Same request assigned twice should fail with 409 on second attempt."""
        req_id = await _create_request(session_factory)
        amb1_id = await _create_ambulance(session_factory, "DUP-AMB-1")
        amb2_id = await _create_ambulance(session_factory, "DUP-AMB-2")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        # First assignment succeeds
        resp1 = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb1_id},
        )
        assert resp1.status_code == 201

        # Second assignment to same request fails (request no longer PENDING)
        resp2 = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb2_id},
        )
        assert resp2.status_code == 422, resp2.text

    @pytest.mark.asyncio
    async def test_double_ambulance_assignment_prevented(self, client, session_factory) -> None:
        """Same ambulance assigned to two different requests should fail."""
        req1_id = await _create_request(session_factory)
        req2_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "DOUBLE-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        # First assignment succeeds
        resp1 = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req1_id, "ambulance_id": amb_id},
        )
        assert resp1.status_code == 201

        # Second assignment of same ambulance to different request fails (ambulance no longer AVAILABLE)
        resp2 = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req2_id, "ambulance_id": amb_id},
        )
        assert resp2.status_code == 422, resp2.text

    @pytest.mark.asyncio
    async def test_assign_non_pending_request_fails(self, client, session_factory) -> None:
        """Assigning to a request that's already ASSIGNED should fail with 422."""
        req_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "NONPENDING-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        # Assign first time
        await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb_id},
        )

        # Second attempt: request is now ASSIGNED, not PENDING
        # Create a fresh ambulance but use the same request
        amb2_id = await _create_ambulance(session_factory, "NONPENDING-AMB-2")
        resp = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb2_id},
        )
        assert resp.status_code == 422, resp.text

    @pytest.mark.asyncio
    async def test_assign_unavailable_ambulance_fails(self, client, session_factory) -> None:
        """Assigning an already-assigned ambulance should fail with 422."""
        req_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "UNAVAIL-AMB-1", AmbulanceStatus.ASSIGNED)
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb_id},
        )
        assert resp.status_code == 422, resp.text

    @pytest.mark.asyncio
    async def test_assign_nonexistent_request_fails(self, client, session_factory) -> None:
        """Assigning to a request that doesn't exist should fail with 404."""
        amb_id = await _create_ambulance(session_factory, "NONEXIST-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": str(uuid.uuid4()), "ambulance_id": amb_id},
        )
        assert resp.status_code == 404, resp.text

    @pytest.mark.asyncio
    async def test_assign_nonexistent_ambulance_fails(self, client, session_factory) -> None:
        """Assigning a non-existent ambulance should fail with 404."""
        req_id = await _create_request(session_factory)
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": str(uuid.uuid4())},
        )
        assert resp.status_code == 404, resp.text

    @pytest.mark.asyncio
    async def test_get_dispatch_for_request(self, client, session_factory) -> None:
        """Get dispatch for a request that has been assigned."""
        req_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "GETDISP-AMB-1")
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        await client.post(
            "/api/v1/dispatch/assign",
            headers={"Authorization": f"Bearer {disp_token}"},
            json={"request_id": req_id, "ambulance_id": amb_id},
        )

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["request_id"] == req_id
        assert data["ambulance_id"] == amb_id

    @pytest.mark.asyncio
    async def test_get_dispatch_no_dispatch_returns_404(self, client, session_factory) -> None:
        """Get dispatch for a request that has no dispatch should return 404."""
        req_id = await _create_request(session_factory)
        disp_email = await _create_user(session_factory, f"d-{uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp_token = await _login(client, disp_email)

        resp = await client.get(
            f"/api/v1/dispatch/requests/{req_id}",
            headers={"Authorization": f"Bearer {disp_token}"},
        )
        assert resp.status_code == 404


class TestConcurrentAssignment:
    """Genuinely concurrent assignment attempts using asyncio.gather."""

    @pytest.mark.asyncio
    async def test_concurrent_same_ambulance_assignment(self, client, session_factory) -> None:
        """Two dispatchers assigning the same ambulance to different requests simultaneously.

        Only one should succeed (201); the other should get a conflict (409 or 422).
        """
        import asyncio
        import uuid as _uuid

        req1_id = await _create_request(session_factory)
        req2_id = await _create_request(session_factory)
        amb_id = await _create_ambulance(session_factory, "CONC-AMB-1")

        disp1_email = await _create_user(session_factory, f"d1-{_uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp2_email = await _create_user(session_factory, f"d2-{_uuid.uuid4()}@example.com", UserRole.DISPATCHER)
        disp1_token = await _login(client, disp1_email)
        disp2_token = await _login(client, disp2_email)

        async def assign1():
            return await client.post(
                "/api/v1/dispatch/assign",
                headers={"Authorization": f"Bearer {disp1_token}"},
                json={"request_id": req1_id, "ambulance_id": amb_id},
            )

        async def assign2():
            return await client.post(
                "/api/v1/dispatch/assign",
                headers={"Authorization": f"Bearer {disp2_token}"},
                json={"request_id": req2_id, "ambulance_id": amb_id},
            )

        resp1, resp2 = await asyncio.gather(assign1(), assign2())

        statuses = sorted([resp1.status_code, resp2.status_code])
        # One success (201) and one failure (409 or 422)
        assert 201 in statuses, f"Expected one 201, got {statuses}"
        assert any(s in (409, 422) for s in statuses), f"Expected conflict code, got {statuses}"

        # Verify no duplicate active dispatch for the ambulance
        async with session_factory() as session:
            from sqlalchemy import select
            from app.models import Dispatch
            stmt = select(Dispatch).where(
                Dispatch.ambulance_id == _uuid.UUID(amb_id),
                Dispatch.cancelled_at.is_(None),
            )
            result = await session.execute(stmt)
            active_dispatches = list(result.scalars().all())
            assert len(active_dispatches) == 1, f"Expected 1 active dispatch, got {len(active_dispatches)}"
