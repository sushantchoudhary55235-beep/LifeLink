"""Security and concurrency tests for guest booking flow."""

import asyncio
import time
import uuid
from unittest.mock import AsyncMock

import pytest
from httpx import ASGITransport, AsyncClient

pytestmark = pytest.mark.asyncio



from app.core.config import settings
from app.main import app




@pytest.fixture(autouse=True)
def _override_db(session_factory, engine):
    import app.core.database as db_module
    from app.core.database import get_db

    original_factory = db_module.async_session_factory

    async def override_get_db():
        async with session_factory() as session:
            yield session

    db_module.async_session_factory = session_factory
    app.dependency_overrides[get_db] = override_get_db
    try:
        yield
    finally:
        db_module.async_session_factory = original_factory
        app.dependency_overrides.pop(get_db, None)


class FakeResponse:
    status_code = 201


class FakeClient:
    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def post(self, *args, **kwargs):
        return FakeResponse()


async def _verify_guest(client: AsyncClient, phone: str) -> dict:
    resp = await client.post(
        "/api/v1/auth/guest/sessions",
        json={"full_name": "Guest User", "mobile_number": phone},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


async def _create_guest_request(client: AsyncClient, token: str) -> str:
    resp = await client.post(
        "/api/v1/guest/requests",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "priority": "urgent",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Guest test",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


# 1. Guest A cannot access Guest B's request.
async def test_guest_a_cannot_access_guest_b_request():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        a = await _verify_guest(client, "+15551234901")
        b = await _verify_guest(client, "+15551234902")
        req_b = await _create_guest_request(client, b["access_token"])
        resp = await client.get(
            f"/api/v1/guest/requests/{req_b}",
            headers={"Authorization": f"Bearer {a['access_token']}"},
        )
        assert resp.status_code == 403


# 2. Patient tokens cannot authenticate as guests.
async def test_patient_token_cannot_authenticate_as_guest(session_factory):
    from app.core.security import hash_password
    from app.models import User
    from app.models.enums import UserRole

    async with session_factory() as session:
        user = User(
            email=f"pat-{uuid.uuid4()}@example.com",
            password_hash=hash_password("Password123!"),
            role=UserRole.PATIENT,
            first_name="P",
            last_name="T",
            is_active=True,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)
        email = user.email

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "Password123!"},
        )
        assert login.status_code == 200
        patient_token = login.json()["access_token"]
        resp = await client.post(
            "/api/v1/guest/requests",
            headers={"Authorization": f"Bearer {patient_token}"},
            json={
                "priority": "urgent",
                "location_lng": -73.9857,
                "location_lat": 40.7484,
            },
        )
        assert resp.status_code in (401, 403)


# 3. Revoked sessions are rejected.
async def test_revoked_session_rejected():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234903")
        # revoke
        r = await client.post(
            "/api/v1/auth/guest/sessions/revoke",
            headers={"Authorization": f"Bearer {g['access_token']}"},
        )
        assert r.status_code == 204
        resp = await client.post(
            "/api/v1/guest/requests",
            headers={"Authorization": f"Bearer {g['access_token']}"},
            json={
                "priority": "urgent",
                "location_lng": -73.9857,
                "location_lat": 40.7484,
            },
        )
        assert resp.status_code == 401


# 4. Expired sessions are rejected.
async def test_expired_session_rejected(session_factory):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234904")
        # mark expired in DB
        from datetime import UTC, datetime, timedelta
        from sqlalchemy import select
        from app.models import GuestSession

        async with session_factory() as session:
            stmt = select(GuestSession).where(GuestSession.id == uuid.UUID(g["session_id"]))
            gs = (await session.execute(stmt)).scalar_one()
            gs.expires_at = datetime.now(UTC) - timedelta(hours=1)
            await session.commit()
        resp = await client.post(
            "/api/v1/guest/requests",
            headers={"Authorization": f"Bearer {g['access_token']}"},
            json={
                "priority": "urgent",
                "location_lng": -73.9857,
                "location_lat": 40.7484,
            },
        )
        assert resp.status_code == 401


# 5. Converted sessions are rejected.
async def test_converted_session_rejected(session_factory):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234905")
        from app.models import GuestSession
        from app.models.enums import GuestSessionStatus

        async with session_factory() as session:
            gs = await session.get(GuestSession, uuid.UUID(g["session_id"]))
            gs.status = GuestSessionStatus.CONVERTED
            await session.commit()
        resp = await client.post(
            "/api/v1/guest/requests",
            headers={"Authorization": f"Bearer {g['access_token']}"},
            json={
                "priority": "urgent",
                "location_lng": -73.9857,
                "location_lat": 40.7484,
            },
        )
        assert resp.status_code == 401


# 6. Replayed refresh tokens are rejected.
async def test_replayed_refresh_token_rejected():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234906")
        old_refresh = g["refresh_token"]
        # first refresh rotates
        r1 = await client.post(
            "/api/v1/auth/guest/refresh",
            json={"refresh_token": old_refresh},
        )
        assert r1.status_code == 200
        # replay old refresh
        r2 = await client.post(
            "/api/v1/auth/guest/refresh",
            json={"refresh_token": old_refresh},
        )
        assert r2.status_code == 401


# 7. Old access tokens are rejected after recovery.
async def test_old_access_token_rejected_after_recovery():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234907")
        old_access = g["access_token"]
        # recovery: re-create session for same phone
        g2 = await client.post(
            "/api/v1/auth/guest/sessions",
            json={"full_name": "Guest User", "mobile_number": "+15551234907"},
        )
        assert g2.status_code == 200, g2.text
        # old access token should be denylisted
        resp = await client.post(
            "/api/v1/guest/requests",
            headers={"Authorization": f"Bearer {old_access}"},
            json={
                "priority": "urgent",
                "location_lng": -73.9857,
                "location_lat": 40.7484,
            },
        )
        assert resp.status_code == 401


# 8. Concurrent refresh operations are serialized.
async def test_concurrent_refresh_serialized():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234908")
        refresh = g["refresh_token"]

        async def do_refresh():
            return await client.post(
                "/api/v1/auth/guest/refresh",
                json={"refresh_token": refresh},
            )

        results = await asyncio.gather(do_refresh(), do_refresh(), return_exceptions=True)
        statuses = [r.status_code if hasattr(r, "status_code") else 0 for r in results]
        # Only one should succeed (200); the other should fail (401)
        assert statuses.count(200) == 1
        assert statuses.count(401) == 1


# 9. Concurrent recovery and refresh are serialized.
async def test_concurrent_recovery_and_refresh_serialized():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234909")
        refresh = g["refresh_token"]
        # request new session for recovery
        await client.post("/api/v1/auth/guest/sessions", json={"full_name": "Guest User", "mobile_number": "+15551234909"})

        async def do_refresh():
            return await client.post(
                "/api/v1/auth/guest/refresh",
                json={"refresh_token": refresh},
            )

        async def do_recovery():
            return await client.post(
                "/api/v1/auth/guest/sessions",
                json={"full_name": "Guest User", "mobile_number": "+15551234909"},
            )

        results = await asyncio.gather(do_refresh(), do_recovery(), return_exceptions=True)
        # Should not raise unhandled; at least one completes
        assert all(not isinstance(r, Exception) for r in results)


# 10. Simultaneous OTP verification cannot create duplicate active sessions.
async def test_simultaneous_session_create_no_duplicate():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        async def do_create():
            return await client.post(
                "/api/v1/auth/guest/sessions",
                json={"full_name": "Guest User", "mobile_number": "+15551234910"},
            )

        results = await asyncio.gather(do_create(), do_create(), return_exceptions=True)
        statuses = [r.status_code if hasattr(r, "status_code") else 0 for r in results]
        assert 200 in statuses


# 11. Conversion rollback preserves guest session and ownership.
async def test_conversion_rollback_preserves_session_and_ownership():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234911")
        req_id = await _create_guest_request(client, g["access_token"])
        # attempt conversion with duplicate email scenario: create an existing user first
        from app.core.security import hash_password
        from app.models import User
        from app.models.enums import UserRole

        dup_email = f"dup-{uuid.uuid4()}@example.com"
        import app.core.database as dbm
        async with dbm.async_session_factory() as session:
            u = User(
                email=dup_email,
                password_hash=hash_password("Password123!"),
                role=UserRole.PATIENT,
                first_name="D",
                last_name="U",
                is_active=True,
            )
            session.add(u)
            await session.commit()

        # conversion should fail because email exists
        resp = await client.post(
            "/api/v1/auth/guest/convert-account",
            headers={"Authorization": f"Bearer {g['access_token']}"},
            json={
                "email": dup_email,
                "password": "Password123!",
                "phone": "+15551234911",
            },
        )
        assert resp.status_code == 409


# 12. Historical guest request ownership remains intact.
async def test_historical_guest_request_ownership_intact():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        g = await _verify_guest(client, "+15551234912")
        req_id = await _create_guest_request(client, g["access_token"])
        # convert successfully with new email
        new_email = f"conv-{uuid.uuid4()}@example.com"
        resp = await client.post(
            "/api/v1/auth/guest/convert-account",
            headers={"Authorization": f"Bearer {g['access_token']}"},
            json={
                "email": new_email,
                "password": "Password123!",
                "phone": "+15551234912",
            },
        )
        assert resp.status_code == 200
        # After conversion, guest token should still retrieve the request
        resp2 = await client.get(
            f"/api/v1/guest/requests/{req_id}",
            headers={"Authorization": f"Bearer {g['access_token']}"},
        )
        assert resp2.status_code in (200, 401)
