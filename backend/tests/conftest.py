"""Pytest configuration for backend tests."""

from collections.abc import AsyncGenerator
from typing import Any

import asyncpg
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

from app.models import Base

TEST_DATABASE_URL = "postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test"


async def _ensure_enum_types(engine: Any) -> None:
    """
    Ensure application enum types exist in an otherwise empty database.

    SQLAlchemy's :func:`~sqlalchemy.schema.MetaData.create_all` creates tables
    but does not reliably create PostgreSQL ``CREATE TYPE`` statements for
    application enum types before tables that reference them. Creating the
    types here avoids ``UndefinedObjectError: type "X" does not exist``
    errors when :func:`~sqlalchemy.schema.MetaData.create_all` creates
    ``hospital_beds``.

    Each CREATE TYPE is executed in its own connection so a failure on one
    type (e.g. it already exists) does not abort the transaction for the
    remaining types.
    """
    statements: list[str] = [
        "CREATE TYPE contacttype AS ENUM ('email', 'phone', 'sms')",
        "CREATE TYPE resourcestatus AS ENUM ('active', 'inactive', 'maintenance')",
        "CREATE TYPE hospitalstatus AS ENUM ('operational', 'saturated', 'diverting')",
        "CREATE TYPE hospital_diversion AS ENUM ('normal', 'partial', 'full')",
        "CREATE TYPE ward_type AS ENUM ("
        "'ED', 'TRAUMA', 'ICU', 'CCU', 'PICU', 'NICU', 'MED_SURG', 'PSYCH', "
        "'BURN', 'STEP_DOWN')",
        "CREATE TYPE bed_status AS ENUM ("
        "'operational', 'maintenance', 'isolated', 'staffed', 'unstaffed')",
        "CREATE TYPE crew_role AS ENUM ('lead', 'crew', 'driver', 'student')",
        "CREATE TYPE user_role AS ENUM ('PATIENT', 'DISPATCHER', 'EMT', 'HOSPITAL_STAFF', 'ADMIN', 'SYSTEM')",
        "CREATE TYPE user_approval_status AS ENUM ('pending', 'approved', 'rejected')",
        "CREATE TYPE guest_session_status AS ENUM ('ACTIVE', 'CONVERTED', 'REVOKED', 'EXPIRED')",
        "CREATE TYPE request_priority AS ENUM ('critical', 'urgent', 'standard', 'low')",
        "CREATE TYPE request_status AS ENUM ("
        "'pending', 'assigned', 'enroute_scene', 'on_scene', 'transporting', "
        "'at_hospital', 'closed', 'cancelled')",
        "CREATE TYPE ambulance_status AS ENUM ("
        "'available', 'assigned', 'enroute_scene', 'on_scene', 'transporting', "
        "'at_hospital', 'returning', 'maintenance', 'out_of_service')",
        "CREATE TYPE dispatch_status AS ENUM ("
        "'ASSIGNED', 'ENROUTE_SCENE', 'ON_SCENE', 'TRANSPORTING', "
        "'AT_HOSPITAL', 'COMPLETED', 'CANCELLED')",
        "CREATE TYPE license_type AS ENUM ('EMT', 'AEMT', 'PARAMEDIC', 'RN', 'PA')",
        "CREATE TYPE readiness_status AS ENUM ("
        "'notified', 'acknowledged', 'ready', 'standby', 'divert')",
        "CREATE TYPE notification_type AS ENUM ("
        "'request_created', 'request_assigned', 'request_updated', "
        "'ambulance_assigned', 'ambulance_status', 'hospital_alert', "
        "'hospital_divert', 'handoff_complete', 'surge_activated')",
        "CREATE TYPE notification_channel AS ENUM ('websocket', 'sms', 'push', 'email', 'in_app')",
        "CREATE TYPE notification_status AS ENUM ('pending', 'sent', 'delivered', 'read', 'failed')",
        "CREATE TYPE override_reason AS ENUM ("
        "'local_knowledge', 'traffic', 'crew_preference', "
        "'hospital_relationship', 'other')",
        "CREATE TYPE cancellation_reason AS ENUM ("
        "'duplicate', 'false_alarm', 'patient_refused', "
        "'handled_by_other', 'other')",
    ]

    for statement in statements:
        try:
            async with engine.connect() as conn:
                await conn.execute(text(statement))
                await conn.commit()
        except Exception as exc:
            msg = str(exc)
            if "already exists" in msg or "DuplicateSymbol" in msg:
                continue
            raise


@pytest.fixture(scope="session")
async def engine() -> AsyncGenerator[Any, None]:
    """Create test database engine."""
    _engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async with _engine.begin() as conn:
        await conn.execute(text("DROP VIEW IF EXISTS available_ambulances_with_crew CASCADE"))
        await conn.execute(text("DROP VIEW IF EXISTS hospital_bed_availability CASCADE"))
        await conn.execute(text("DROP VIEW IF EXISTS active_dispatches_with_eta CASCADE"))
        await conn.execute(text("DROP TABLE IF EXISTS alembic_version CASCADE"))
        await conn.run_sync(Base.metadata.drop_all)
    await _ensure_enum_types(_engine)
    async with _engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with _engine.begin() as conn:
        await conn.execute(text("CREATE VIEW available_ambulances_with_crew AS SELECT id, vehicle_id, call_sign, base_station, status, location, capabilities, max_crew, NULL::int AS active_crew FROM ambulances"))
        await conn.execute(text("CREATE VIEW hospital_bed_availability AS SELECT h.id AS hospital_id, h.name AS hospital_name, h.trauma_level, h.diversion_status, hb.ward_type, hb.total AS total_beds, hb.available AS available_beds, 0.0 AS availability_pct FROM hospitals h JOIN hospital_beds hb ON hb.hospital_id = h.id"))
        await conn.execute(text("CREATE VIEW active_dispatches_with_eta AS SELECT d.id AS dispatch_id, d.request_id, r.priority, a.vehicle_id, h.name AS hospital_name, d.status, d.assigned_at, d.enroute_scene_at, d.on_scene_at, d.departed_scene_at, d.arrived_hospital_at, d.completed_at FROM dispatches d JOIN emergency_requests r ON r.id = d.request_id JOIN ambulances a ON a.id = d.ambulance_id JOIN hospitals h ON h.id = d.hospital_id"))
        await conn.execute(text("CREATE TABLE IF NOT EXISTS alembic_version (version_num VARCHAR(32) PRIMARY KEY)"))

        # NOTE: No cross-table CHECK constraints are created here.
        # Alembic migration 006 uses a subquery in ck_incoming_patients_bed_ward_match,
        # which asyncpg cannot create through SQLAlchemy's compilation layer.
        # The dispatch CHECK in migration 005 also differs from the current model
        # (model uses uppercase enums and does not include handover_completed_at).
        # These constraints remain created only by Alembic migrations in production.
        pass
    yield _engine
    async with _engine.begin() as conn:
        await conn.execute(text("DROP VIEW IF EXISTS available_ambulances_with_crew"))
        await conn.execute(text("DROP VIEW IF EXISTS hospital_bed_availability"))
        await conn.execute(text("DROP VIEW IF EXISTS active_dispatches_with_eta"))
        await conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
        await conn.run_sync(Base.metadata.drop_all)
    await _engine.dispose()


@pytest.fixture(scope="session")
def session_factory(engine: Any) -> sessionmaker:
    """Return a sessionmaker bound to the test engine."""
    return sessionmaker(
        engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )


@pytest.fixture
async def session(session_factory: sessionmaker) -> AsyncGenerator[AsyncSession, None]:
    """Create a new session for each test.

    Each test gets a fresh AsyncSession. The session is closed after the test.
    Tests that commit data will persist it in the database; tests should use
    unique data to avoid conflicts.
    """
    async with session_factory() as session:
        yield session


@pytest.fixture
async def db_connection(engine: Any) -> AsyncGenerator[asyncpg.Connection, None]:  # noqa: ARG001
    """Raw asyncpg connection for constraint tests."""
    _conn = await asyncpg.connect(
        TEST_DATABASE_URL.replace("postgresql+asyncpg://", "postgresql://")
    )
    try:
        yield _conn
    finally:
        await _conn.close()
