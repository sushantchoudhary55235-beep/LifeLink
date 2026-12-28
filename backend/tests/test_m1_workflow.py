"""HTTP-level tests for the M1 patient booking + dispatcher queue workflow."""

from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import User
from app.models.enums import UserRole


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


async def _register(client: AsyncClient, email: str, role_hint: str = "PATIENT") -> str:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "first_name": "Test",
            "last_name": "User",
            "role": role_hint,
        },
    )
    assert resp.status_code in (200, 201), resp.text
    return resp.json()["access_token"]


async def _login(client: AsyncClient, email: str) -> str:
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123!"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


async def _create_dispatcher(session_factory, email: str) -> str:
    async with session_factory() as session:
        user = User(
            email=email,
            password_hash=hash_password("Password123!"),
            role=UserRole.DISPATCHER,
            first_name="Dispatch",
            last_name="User",
            is_active=True,
        )
        session.add(user)
        await session.commit()
    return email


async def _create_user_with_role(session_factory, email: str, role: UserRole) -> str:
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


@pytest.mark.asyncio
async def test_patient_login_and_booking(client: AsyncClient):
    email = f"patient-{uuid.uuid4()}@example.com"
    token = await _register(client, email)

    # Login works
    login_token = await _login(client, email)
    assert login_token

    # Create request
    resp = await client.post(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "priority": "urgent",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "123 Main St",
            "chief_complaint": "Chest pain",
        },
    )
    assert resp.status_code == 201, resp.text
    created = resp.json()
    assert created["status"] == "pending"
    assert created["address_text"] == "123 Main St"
    assert created["requester_id"] is not None

    # Patient retrieves own request
    get_resp = await client.get(
        f"/api/v1/emergency-requests/{created['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == created["id"]

    # Patient list contains the request
    list_resp = await client.get(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert list_resp.status_code == 200
    ids = [r["id"] for r in list_resp.json()]
    assert created["id"] in ids


@pytest.mark.asyncio
async def test_patient_cannot_access_other_patient_request(client: AsyncClient):
    token_a = await _register(client, f"a-{uuid.uuid4()}@example.com")
    token_b = await _register(client, f"b-{uuid.uuid4()}@example.com")

    resp = await client.post(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "priority": "urgent",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "A's address",
        },
    )
    assert resp.status_code == 201
    req_id = resp.json()["id"]

    # Patient B cannot get A's request
    get_resp = await client.get(
        f"/api/v1/emergency-requests/{req_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert get_resp.status_code == 403

    # Patient B cannot modify A's request
    patch_resp = await client.patch(
        f"/api/v1/emergency-requests/{req_id}",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"address_text": "Hijacked"},
    )
    assert patch_resp.status_code == 403

    # Patient B cannot cancel A's request
    del_resp = await client.delete(
        f"/api/v1/emergency-requests/{req_id}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert del_resp.status_code == 403

    # Patient B's list does not contain A's request
    list_resp = await client.get(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert list_resp.status_code == 200
    ids = [r["id"] for r in list_resp.json()]
    assert req_id not in ids


@pytest.mark.asyncio
async def test_unauthenticated_access_rejected(client: AsyncClient):
    resp = await client.post(
        "/api/v1/emergency-requests",
        json={
            "priority": "urgent",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Anon",
        },
    )
    assert resp.status_code == 401

    resp = await client.get("/api/v1/emergency-requests")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_register_cannot_escalate_role(client: AsyncClient):
    email = f"escalate-{uuid.uuid4()}@example.com"
    token = await _register(client, email, role_hint="ADMIN")
    me = await client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert me.status_code == 200
    assert me.json()["role"] == "PATIENT"


@pytest.mark.asyncio
async def test_dispatcher_sees_all_requests(client: AsyncClient, session_factory):
    token_patient = await _register(client, f"p-{uuid.uuid4()}@example.com")
    resp = await client.post(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_patient}"},
        json={
            "priority": "critical",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Dispatcher visible",
        },
    )
    assert resp.status_code == 201
    req_id = resp.json()["id"]

    dispatcher_email = await _create_dispatcher(session_factory, f"d-{uuid.uuid4()}@example.com")
    dispatcher_token = await _login(client, dispatcher_email)

    list_resp = await client.get(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {dispatcher_token}"},
    )
    assert list_resp.status_code == 200
    ids = [r["id"] for r in list_resp.json()]
    assert req_id in ids

    get_resp = await client.get(
        f"/api/v1/emergency-requests/{req_id}",
        headers={"Authorization": f"Bearer {dispatcher_token}"},
    )
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == req_id


@pytest.mark.asyncio
async def test_patient_list_only_returns_own_requests(
    client: AsyncClient,
):
    """A PATIENT must not see another patient's request in the queue."""
    token_a = await _register(client, f"own-a-{uuid.uuid4()}@example.com")
    token_b = await _register(client, f"own-b-{uuid.uuid4()}@example.com")

    resp = await client.post(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "priority": "urgent",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Patient A only",
        },
    )
    assert resp.status_code == 201
    req_a = resp.json()["id"]

    resp_b = await client.post(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_b}"},
        json={
            "priority": "standard",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Patient B only",
        },
    )
    assert resp_b.status_code == 201
    req_b = resp_b.json()["id"]

    list_a = await client.get(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert list_a.status_code == 200
    ids_a = [r["id"] for r in list_a.json()]
    assert req_a in ids_a
    assert req_b not in ids_a

    list_b = await client.get(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert list_b.status_code == 200
    ids_b = [r["id"] for r in list_b.json()]
    assert req_b in ids_b
    assert req_a not in ids_b


@pytest.mark.asyncio
async def test_non_dispatcher_roles_cannot_access_queue(
    client: AsyncClient, session_factory
):
    """EMT and HOSPITAL_STAFF must not access the dispatcher-wide queue."""
    for role in (UserRole.EMT, UserRole.HOSPITAL_STAFF):
        email = await _create_user_with_role(
            session_factory, f"{role.value.lower()}-{uuid.uuid4()}@example.com", role
        )
        token = await _login(client, email)
        resp = await client.get(
            "/api/v1/emergency-requests",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 403, f"{role} should not list all requests"


@pytest.mark.asyncio
async def test_admin_can_access_full_queue(client: AsyncClient, session_factory):
    token_patient = await _register(client, f"admin-q-{uuid.uuid4()}@example.com")
    resp = await client.post(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {token_patient}"},
        json={
            "priority": "critical",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Admin visible",
        },
    )
    assert resp.status_code == 201
    req_id = resp.json()["id"]

    admin_email = await _create_user_with_role(
        session_factory, f"admin-{uuid.uuid4()}@example.com", UserRole.ADMIN
    )
    admin_token = await _login(client, admin_email)

    list_resp = await client.get(
        "/api/v1/emergency-requests",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert list_resp.status_code == 200
    ids = [r["id"] for r in list_resp.json()]
    assert req_id in ids


@pytest.mark.asyncio
async def test_dispatch_endpoints_require_dispatcher_or_admin(
    client: AsyncClient, session_factory
):
    """Dispatcher endpoints must reject unauthenticated and PATIENT callers."""
    patient_token = await _register(client, f"dispatch-p-{uuid.uuid4()}@example.com")

    endpoints = [
        "/api/v1/dispatch/requests",
        "/api/v1/dispatch/ambulances/available",
    ]
    for path in endpoints:
        unauth = await client.get(path)
        assert unauth.status_code == 401, path

        patient_resp = await client.get(
            path, headers={"Authorization": f"Bearer {patient_token}"}
        )
        assert patient_resp.status_code == 403, path

    dispatcher_email = await _create_dispatcher(
        session_factory, f"dispatch-d-{uuid.uuid4()}@example.com"
    )
    dispatcher_token = await _login(client, dispatcher_email)
    for path in endpoints:
        ok = await client.get(
            path, headers={"Authorization": f"Bearer {dispatcher_token}"}
        )
        assert ok.status_code == 200, path

    admin_email = await _create_user_with_role(
        session_factory, f"dispatch-a-{uuid.uuid4()}@example.com", UserRole.ADMIN
    )
    admin_token = await _login(client, admin_email)
    for path in endpoints:
        ok = await client.get(path, headers={"Authorization": f"Bearer {admin_token}"})
        assert ok.status_code == 200, path
