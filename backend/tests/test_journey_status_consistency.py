"""Focused regression tests for M8 journey status consistency.

Verifies that update_journey_status updates BOTH the emergency request status
and the ambulance status (persisted in the database) for each applicable
journey transition, and that invalid transitions are still rejected.

Transitions covered:
- ENROUTE_SCENE -> ON_SCENE
- ON_SCENE -> TRANSPORTING
- TRANSPORTING -> AT_HOSPITAL
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import Ambulance, CrewMember, Dispatch, EmergencyRequest, User
from app.models.crew import AmbulanceCrewAssignment
from app.models.enums import (
    AmbulanceStatus,
    CrewRole,
    DispatchStatus,
    RequestPriority,
    RequestStatus,
    UserRole,
)


pytestmark = pytest.mark.asyncio


@pytest.fixture
async def client(session_factory):
    import app.core.database as db_module
    import app.services.gps_simulator as gps_module

    original_factory = db_module.async_session_factory
    original_gps_factory = gps_module.async_session_factory
    db_module.async_session_factory = session_factory
    gps_module.async_session_factory = session_factory

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()
    db_module.async_session_factory = original_factory
    gps_module.async_session_factory = original_gps_factory


async def _create_user(session_factory, email, role):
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
        await session.refresh(user)
        return str(user.id)


async def _create_ambulance(session_factory, call_sign):
    async with session_factory() as session:
        amb = Ambulance(
            vehicle_id=f"VEH-{call_sign}"[:20],
            plate=f"P-{call_sign}"[:20],
            call_sign=call_sign,
            status=AmbulanceStatus.AVAILABLE,
            capabilities=["O2", "Defib"],
            max_crew=2,
            is_active=True,
            location={"type": "Point", "coordinates": [-73.98, 40.75]},
            location_updated_at=datetime.now(UTC),
        )
        session.add(amb)
        await session.commit()
        await session.refresh(amb)
        return str(amb.id)


async def _create_request(session_factory):
    async with session_factory() as session:
        req = EmergencyRequest(
            priority=RequestPriority.URGENT,
            status=RequestStatus.PENDING,
            location={"type": "Point", "coordinates": [-73.9857, 40.7484]},
            patient_info={"chief_complaint": "Chest pain"},
        )
        session.add(req)
        await session.commit()
        await session.refresh(req)
        return str(req.id)


async def _setup_driver(session_factory, user_id, ambulance_id):
    async with session_factory() as session:
        crew = CrewMember(
            user_id=__import__("uuid").UUID(user_id),
            first_name="Driver",
            last_name="Test",
            role=CrewRole.DRIVER,
            is_active=True,
        )
        session.add(crew)
        await session.commit()
        await session.refresh(crew)

        assignment = AmbulanceCrewAssignment(
            ambulance_id=__import__("uuid").UUID(ambulance_id),
            crew_member_id=crew.id,
            role=CrewRole.DRIVER,
            shift_start=datetime.now(UTC) - timedelta(hours=1),
            shift_end=datetime.now(UTC) + timedelta(hours=8),
            is_active=True,
        )
        session.add(assignment)
        await session.commit()


async def _assign(session_factory, req_id, amb_id):
    async with session_factory() as session:
        req = await session.get(EmergencyRequest, uuid.UUID(req_id))
        amb = await session.get(Ambulance, uuid.UUID(amb_id))
        req.status = RequestStatus.ASSIGNED
        amb.status = AmbulanceStatus.ASSIGNED

        now = datetime.now(UTC)
        dispatch = Dispatch(
            request_id=uuid.UUID(req_id),
            ambulance_id=uuid.UUID(amb_id),
            status=DispatchStatus.ASSIGNED,
            assigned_at=now,
        )
        session.add(dispatch)
        await session.commit()


async def _login(client, email):
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123!"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


class TestJourneyAmbulanceStatusConsistency:
    """Each journey transition updates both request and ambulance status in DB."""

    @pytest.mark.asyncio
    async def test_enroute_to_on_scene_updates_both(self, client, session_factory):
        from app.services.gps_simulator import gps_simulator

        amb_id = await _create_ambulance(session_factory, "AMB-J1")
        user_id = await _create_user(session_factory, f"emt-j1-{uuid.uuid4()}@example.com", UserRole.EMT)
        await _setup_driver(session_factory, user_id, amb_id)
        req_id = await _create_request(session_factory)
        await _assign(session_factory, req_id, amb_id)

        token = await _login(client, f"emt-j1-{uuid.uuid4()}@example.com") if False else None
        # Re-login with actual email
        email = None
        async with session_factory() as session:
            from sqlalchemy import select
            result = await session.execute(select(User).where(User.id == uuid.UUID(user_id)))
            user = result.scalar_one()
            email = user.email
        token = await _login(client, email)

        # Accept (-> ENROUTE_SCENE)
        resp = await client.post(
            f"/api/v1/driver/assignments/{req_id}/accept",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 200, resp.text

        # Transition ENROUTE_SCENE -> ON_SCENE
        resp = await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "on_scene"},
        )
        assert resp.status_code == 200, resp.text

        # Verify persisted DB state for request
        async with session_factory() as session:
            req = await session.get(EmergencyRequest, uuid.UUID(req_id))
            assert req.status == RequestStatus.ON_SCENE, f"request status={req.status}"

        # Verify persisted DB state for ambulance
        async with session_factory() as session:
            amb = await session.get(Ambulance, uuid.UUID(amb_id))
            assert amb.status == AmbulanceStatus.ON_SCENE, f"ambulance status={amb.status}"

        # Verify dispatch timestamp set
        async with session_factory() as session:
            from sqlalchemy import select
            stmt = select(Dispatch).where(Dispatch.request_id == uuid.UUID(req_id))
            result = await session.execute(stmt)
            dispatch = result.scalar_one()
            assert dispatch.on_scene_at is not None
            assert dispatch.status == DispatchStatus.ON_SCENE

        await gps_simulator.stop_simulation(uuid.UUID(amb_id))

    @pytest.mark.asyncio
    async def test_on_scene_to_transporting_updates_both(self, client, session_factory):
        from app.services.gps_simulator import gps_simulator

        amb_id = await _create_ambulance(session_factory, "AMB-J2")
        user_id = await _create_user(session_factory, f"emt-j2-{uuid.uuid4()}@example.com", UserRole.EMT)
        await _setup_driver(session_factory, user_id, amb_id)
        req_id = await _create_request(session_factory)
        await _assign(session_factory, req_id, amb_id)

        async with session_factory() as session:
            from sqlalchemy import select
            result = await session.execute(select(User).where(User.id == uuid.UUID(user_id)))
            email = result.scalar_one().email
        token = await _login(client, email)

        # Accept
        await client.post(
            f"/api/v1/driver/assignments/{req_id}/accept",
            headers={"Authorization": f"Bearer {token}"},
        )
        # ENROUTE -> ON_SCENE
        await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "on_scene"},
        )
        # ON_SCENE -> TRANSPORTING
        resp = await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "transporting"},
        )
        assert resp.status_code == 200, resp.text

        async with session_factory() as session:
            req = await session.get(EmergencyRequest, uuid.UUID(req_id))
            assert req.status == RequestStatus.TRANSPORTING, f"request status={req.status}"

        async with session_factory() as session:
            amb = await session.get(Ambulance, uuid.UUID(amb_id))
            assert amb.status == AmbulanceStatus.TRANSPORTING, f"ambulance status={amb.status}"

        async with session_factory() as session:
            from sqlalchemy import select
            stmt = select(Dispatch).where(Dispatch.request_id == uuid.UUID(req_id))
            result = await session.execute(stmt)
            dispatch = result.scalar_one()
            assert dispatch.departed_scene_at is not None
            assert dispatch.status == DispatchStatus.TRANSPORTING

        await gps_simulator.stop_simulation(uuid.UUID(amb_id))

    @pytest.mark.asyncio
    async def test_transporting_to_at_hospital_updates_both(self, client, session_factory):
        from app.services.gps_simulator import gps_simulator

        amb_id = await _create_ambulance(session_factory, "AMB-J3")
        user_id = await _create_user(session_factory, f"emt-j3-{uuid.uuid4()}@example.com", UserRole.EMT)
        await _setup_driver(session_factory, user_id, amb_id)
        req_id = await _create_request(session_factory)
        await _assign(session_factory, req_id, amb_id)

        async with session_factory() as session:
            from sqlalchemy import select
            result = await session.execute(select(User).where(User.id == uuid.UUID(user_id)))
            email = result.scalar_one().email
        token = await _login(client, email)

        # Accept
        await client.post(
            f"/api/v1/driver/assignments/{req_id}/accept",
            headers={"Authorization": f"Bearer {token}"},
        )
        # ENROUTE -> ON_SCENE
        await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "on_scene"},
        )
        # ON_SCENE -> TRANSPORTING
        await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "transporting"},
        )
        # TRANSPORTING -> AT_HOSPITAL
        resp = await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "at_hospital"},
        )
        assert resp.status_code == 200, resp.text

        async with session_factory() as session:
            req = await session.get(EmergencyRequest, uuid.UUID(req_id))
            assert req.status == RequestStatus.AT_HOSPITAL, f"request status={req.status}"

        async with session_factory() as session:
            amb = await session.get(Ambulance, uuid.UUID(amb_id))
            assert amb.status == AmbulanceStatus.AT_HOSPITAL, f"ambulance status={amb.status}"

        async with session_factory() as session:
            from sqlalchemy import select
            stmt = select(Dispatch).where(Dispatch.request_id == uuid.UUID(req_id))
            result = await session.execute(stmt)
            dispatch = result.scalar_one()
            assert dispatch.arrived_hospital_at is not None
            assert dispatch.status == DispatchStatus.AT_HOSPITAL

        await gps_simulator.stop_simulation(uuid.UUID(amb_id))

    @pytest.mark.asyncio
    async def test_invalid_transitions_still_rejected(self, client, session_factory):
        amb_id = await _create_ambulance(session_factory, "AMB-J4")
        user_id = await _create_user(session_factory, f"emt-j4-{uuid.uuid4()}@example.com", UserRole.EMT)
        await _setup_driver(session_factory, user_id, amb_id)
        req_id = await _create_request(session_factory)
        await _assign(session_factory, req_id, amb_id)

        async with session_factory() as session:
            from sqlalchemy import select
            result = await session.execute(select(User).where(User.id == uuid.UUID(user_id)))
            email = result.scalar_one().email
        token = await _login(client, email)

        await client.post(
            f"/api/v1/driver/assignments/{req_id}/accept",
            headers={"Authorization": f"Bearer {token}"},
        )

        # ENROUTE -> TRANSPORTING (skip ON_SCENE) should be 422
        resp = await client.post(
            f"/api/v1/driver/assignments/{req_id}/status",
            headers={"Authorization": f"Bearer {token}"},
            json={"status": "transporting"},
        )
        assert resp.status_code == 422

        # Verify state unchanged in DB
        async with session_factory() as session:
            req = await session.get(EmergencyRequest, uuid.UUID(req_id))
            assert req.status == RequestStatus.ENROUTE_SCENE

        async with session_factory() as session:
            amb = await session.get(Ambulance, uuid.UUID(amb_id))
            assert amb.status == AmbulanceStatus.ENROUTE_SCENE

        from app.services.gps_simulator import gps_simulator
        await gps_simulator.stop_simulation(uuid.UUID(amb_id))
