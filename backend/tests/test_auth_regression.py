"""Regression tests for patient registration and login authentication."""

from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import get_db
from app.main import app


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


@pytest.mark.asyncio
async def test_patient_registration_success(client: AsyncClient):
    email = f"reg-{uuid.uuid4()}@example.com"
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "Bearer"
    assert data["expires_in"] > 0


@pytest.mark.asyncio
async def test_duplicate_email_registration_returns_409(client: AsyncClient):
    email = f"dup-{uuid.uuid4()}@example.com"
    first = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert first.status_code == 200, first.text

    second = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert second.status_code == 409, second.text


@pytest.mark.asyncio
async def test_login_success(client: AsyncClient):
    email = f"login-{uuid.uuid4()}@example.com"
    registered = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert registered.status_code == 200, registered.text

    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123!"},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_invalid_credentials_returns_401(client: AsyncClient):
    email = f"invalid-{uuid.uuid4()}@example.com"
    registered = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "Password123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert registered.status_code == 200, registered.text

    wrong_password = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "WrongPassword123!"},
    )
    assert wrong_password.status_code == 401, wrong_password.text

    unknown_email = await client.post(
        "/api/v1/auth/login",
        json={"email": f"missing-{uuid.uuid4()}@example.com", "password": "Password123!"},
    )
    assert unknown_email.status_code == 401, unknown_email.text
