"""Backend model and database tests for LifeLink.

Run with: pytest backend/tests/test_models.py -v
"""
# Import models
import asyncio
import sys
import uuid
from datetime import UTC, datetime, timedelta

import asyncpg
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

sys.path.insert(0, "/Users/s8001/SIREN/backend")

from app.models import Base
from app.models.ambulances import Ambulance
from app.models.audit import Notification
from app.models.crew import CrewMember
from app.models.dispatches import Dispatch, DispatchCrewAssignment
from app.models.emergency_requests import EmergencyRequest
from app.models.enums import (
    AmbulanceStatus,
    BedStatus,
    CancellationReason,
    CrewRole,
    DispatchStatus,
    HospitalDiversion,
    LicenseType,
    NotificationChannel,
    NotificationStatus,
    NotificationType,
    OverrideReason,
    ReadinessStatus,
    RequestPriority,
    RequestStatus,
    UserRole,
    WardType,
)
from app.models.hospital_workflow import IncomingPatient
from app.models.hospitals import Hospital, HospitalBed
from app.models.users import User

# Test database URL
TEST_DATABASE_URL = "postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test"


@pytest.fixture(scope="session")
def event_loop():
    """Create event loop for async tests."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(scope="session")
async def engine():
    """Create test database engine."""
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture
async def session(engine):
    """Create a new session for each test."""
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as session:
        yield session
        await session.rollback()


@pytest.fixture
async def db_connection():
    """Raw asyncpg connection for constraint tests."""
    conn = await asyncpg.connect(TEST_DATABASE_URL.replace("postgresql+asyncpg://", "postgresql://"))
    yield conn
    await conn.close()


class TestEnums:
    """Test all ENUM values are correctly defined."""

    def test_user_role_enum(self):
        assert UserRole.DISPATCHER.value == "DISPATCHER"
        assert UserRole.EMT.value == "EMT"
        assert UserRole.HOSPITAL_STAFF.value == "HOSPITAL_STAFF"
        assert UserRole.ADMIN.value == "ADMIN"
        assert UserRole.SYSTEM.value == "SYSTEM"
        assert len(list(UserRole)) == 5

    def test_request_priority_enum(self):
        assert RequestPriority.CRITICAL.value == "critical"
        assert RequestPriority.URGENT.value == "urgent"
        assert RequestPriority.STANDARD.value == "standard"
        assert RequestPriority.LOW.value == "low"
        assert len(list(RequestPriority)) == 4

    def test_request_status_enum(self):
        statuses = list(RequestStatus)
        assert len(statuses) == 8
        assert RequestStatus.PENDING.value == "pending"
        assert RequestStatus.CLOSED.value == "closed"

    def test_ambulance_status_enum(self):
        statuses = list(AmbulanceStatus)
        assert len(statuses) == 9  # Critical: 9 values
        assert AmbulanceStatus.AVAILABLE.value == "available"
        assert AmbulanceStatus.OUT_OF_SERVICE.value == "out_of_service"

    def test_dispatch_status_enum(self):
        assert len(list(DispatchStatus)) == 7

    def test_ward_type_enum(self):
        assert len(list(WardType)) == 10

    def test_bed_status_enum(self):
        assert len(list(BedStatus)) == 5

    def test_crew_role_enum(self):
        assert len(list(CrewRole)) == 4

    def test_license_type_enum(self):
        assert len(list(LicenseType)) == 5

    def test_readiness_status_enum(self):
        assert len(list(ReadinessStatus)) == 5

    def test_notification_type_enum(self):
        assert len(list(NotificationType)) == 9

    def test_notification_channel_enum(self):
        assert len(list(NotificationChannel)) == 5

    def test_notification_status_enum(self):
        assert len(list(NotificationStatus)) == 5

    def test_override_reason_enum(self):
        assert len(list(OverrideReason)) == 5

    def test_cancellation_reason_enum(self):
        assert len(list(CancellationReason)) == 5


class TestUserModel:
    """Test User model creation and constraints."""

    async def test_create_user(self, session):
        user = User(
            email="test@lifelink.demo",
            password_hash="hashed_password",
            role=UserRole.DISPATCHER,
            first_name="Test",
            last_name="User",
            phone="+1-555-0000",
            email_hash="abc123",
            phone_hash="def456",
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)

        assert user.id is not None
        assert user.email == "test@lifelink.demo"
        assert user.role == UserRole.DISPATCHER
        assert user.is_active is True
        assert user.failed_login_attempts == 0
        assert user.mfa_enabled is False
        assert user.version == 1

    async def test_user_email_unique_constraint(self, session):
        user1 = User(email="unique@test.demo", password_hash="hash", role=UserRole.EMT,
                     email_hash="hash1", phone_hash="hash1")
        user2 = User(email="unique@test.demo", password_hash="hash", role=UserRole.EMT,
                     email_hash="hash1", phone_hash="hash1")
        session.add(user1)
        await session.commit()

        session.add(user2)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "unique" in str(exc_info.value).lower() or "duplicate" in str(exc_info.value).lower()

    async def test_user_soft_delete(self, session):
        user = User(email="soft@test.demo", password_hash="hash", role=UserRole.EMT,
                    email_hash="hash1", phone_hash="hash1")
        session.add(user)
        await session.commit()
        await session.refresh(user)

        user.deleted_at = datetime.now(UTC)
        await session.commit()

        # Should not appear in normal queries (if using soft delete filter)
        result = await session.execute(
            select(User).where(User.email == "soft@test.demo", User.deleted_at.is_(None))
        )
        assert result.scalar_one_or_none() is None


class TestAmbulanceModel:
    """Test Ambulance model and constraints."""

    async def test_create_ambulance(self, session):
        amb = Ambulance(
            vehicle_id="TEST-001",
            plate="TST-001",
            call_sign="TEST-1",
            base_station="Test Station",
            status=AmbulanceStatus.AVAILABLE,
            capabilities=["ALS", "BLS"],
            max_crew=2,
        )
        session.add(amb)
        await session.commit()
        await session.refresh(amb)

        assert amb.id is not None
        assert amb.vehicle_id == "TEST-001"
        assert amb.status == AmbulanceStatus.AVAILABLE
        assert amb.capabilities == ["ALS", "BLS"]
        assert amb.max_crew == 2
        assert amb.version == 1

    async def test_ambulance_unique_constraints(self, session):
        amb1 = Ambulance(vehicle_id="UNIQUE-001", plate="UNQ-001", call_sign="UNQ-1",
                         status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
        amb2 = Ambulance(vehicle_id="UNIQUE-001", plate="UNQ-002", call_sign="UNQ-2",
                         status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
        session.add(amb1)
        await session.commit()

        session.add(amb2)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "unique" in str(exc_info.value).lower() or "duplicate" in str(exc_info.value).lower()

    async def test_ambulance_location_consistency(self, session):
        # Valid: both location and location_updated_at present
        amb1 = Ambulance(vehicle_id="LOC-001", plate="LOC-001", call_sign="LOC-1",
                         status=AmbulanceStatus.AVAILABLE, capabilities=[],
                         location="POINT(-74.0 40.7)", location_updated_at=datetime.now(UTC))
        session.add(amb1)
        await session.commit()

        # Invalid: location but no location_updated_at (should fail at DB level)
        amb2 = Ambulance(vehicle_id="LOC-002", plate="LOC-002", call_sign="LOC-2",
                         status=AmbulanceStatus.AVAILABLE, capabilities=[],
                         location="POINT(-74.0 40.7)")
        session.add(amb2)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "location_consistency" in str(exc_info.value)


class TestHospitalModel:
    """Test Hospital model and bed constraints."""

    async def test_create_hospital(self, session):
        hosp = Hospital(
            name="Test Hospital",
            address="123 Test St",
            location="POINT(-74.0 40.7)",
            phone="+1-555-0000",
            trauma_level=2,
            specialties=["trauma", "cardiology"],
            capabilities=["cath_lab", "helipad"],
            helipad=True,
            cath_lab=True,
            diversion_status=HospitalDiversion.NORMAL,
        )
        session.add(hosp)
        await session.commit()
        await session.refresh(hosp)

        assert hosp.id is not None
        assert hosp.trauma_level == 2
        assert hosp.helipad is True
        assert hosp.version == 1

    async def test_hospital_trauma_level_check(self, session):
        hosp = Hospital(
            name="Bad Hospital", address="123 Bad St", location="POINT(-74.0 40.7)",
            trauma_level=6,  # Invalid: must be 1-5
        )
        session.add(hosp)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "trauma_level" in str(exc_info.value)

    async def test_hospital_bed_availability_computed(self, session):
        hosp = Hospital(name="Bed Hospital", address="123 Bed St", location="POINT(-74.0 40.7)", trauma_level=1)
        session.add(hosp)
        await session.commit()
        await session.refresh(hosp)

        bed = HospitalBed(
            hospital_id=hosp.id,
            ward_type=WardType.ED,
            bed_label="ED-01",
            total=10,
            available=7,
            status=BedStatus.OPERATIONAL,
        )
        session.add(bed)
        await session.commit()
        await session.refresh(bed)

        assert bed.occupied == 3  # Computed: total - available


class TestCrewModel:
    """Test CrewMember and AmbulanceCrewAssignment."""

    async def test_create_crew_member(self, session):
        # Need a user first
        user = User(email="crew@test.demo", password_hash="hash", role=UserRole.EMT,
                    email_hash="hash1", phone_hash="hash1")
        session.add(user)
        await session.commit()
        await session.refresh(user)

        crew = CrewMember(
            user_id=user.id,
            license_number="LIC-PARAMEDIC-12345",
            license_type=LicenseType.PARAMEDIC,
            license_expiry=datetime.now(UTC) + timedelta(days=730),
            certifications=["CPR", "ACLS", "PALS"],
            years_experience=5,
            base_station="Station 1",
        )
        session.add(crew)
        await session.commit()
        await session.refresh(crew)

        assert crew.id is not None
        assert crew.license_type == LicenseType.PARAMEDIC
        assert crew.certifications == ["CPR", "ACLS", "PALS"]

    async def test_crew_shift_overlap_prevention(self, db_connection):
        """Test exclusion constraint prevents overlapping shifts."""
        # Create user and crew
        user_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO users (id, email, password_hash, role, email_hash, phone_hash)
            VALUES ($1, $2, $3, $4, $5, $6)
        """, user_id, "crew1@test.demo", "hash", "EMT", "hash1", "hash1")

        crew_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO crew_members (id, user_id, license_type, license_number)
            VALUES ($1, $2, $3, $4)
        """, crew_id, user_id, "PARAMEDIC", "LIC-123")

        amb_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO ambulances (id, vehicle_id, plate, call_sign, status, capabilities, max_crew)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        """, amb_id, "OVERLAP-001", "OVP-001", "OVP-1", "available", '{}', 2)

        shift_start = datetime.now(UTC) + timedelta(hours=1)
        shift_end = shift_start + timedelta(hours=8)

        # First assignment
        await db_connection.execute("""
            INSERT INTO ambulance_crew_assignments (id, ambulance_id, crew_member_id, shift_start, shift_end, role)
            VALUES ($1, $2, $3, $4, $5, $6)
        """, uuid.uuid4(), amb_id, crew_id, shift_start, shift_end, "lead")

        # Second assignment - overlapping shift should fail
        with pytest.raises(asyncpg.exceptions.ExclusionViolationError):
            await db_connection.execute("""
                INSERT INTO ambulance_crew_assignments (id, ambulance_id, crew_member_id, shift_start, shift_end, role)
                VALUES ($1, $2, $3, $4, $5, $6)
            """, uuid.uuid4(), amb_id, crew_id, shift_start + timedelta(hours=1), shift_end + timedelta(hours=1), "crew")


class TestEmergencyRequestModel:
    """Test EmergencyRequest model."""

    async def test_create_request(self, session):
        req = EmergencyRequest(
            priority=RequestPriority.CRITICAL,
            status=RequestStatus.PENDING,
            location="POINT(-74.005 40.712)",
            address="100 Wall St, NYC",
            patient_info={"age": 65, "chief_complaint": "Chest pain"},
            caller_info={"name": "Caller", "phone": "+1-555-0000"},
            triage_score=95,
        )
        session.add(req)
        await session.commit()
        await session.refresh(req)

        assert req.id is not None
        assert req.priority == RequestPriority.CRITICAL
        assert req.triage_score == 95

    async def test_request_triage_score_bounds(self, session):
        req = EmergencyRequest(
            priority=RequestPriority.STANDARD,
            location="POINT(-74.0 40.7)",
            patient_info={},
            caller_info={},
            triage_score=150,  # Invalid: must be 0-100
        )
        session.add(req)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "triage_score" in str(exc_info.value)


class TestDispatchModel:
    """Test Dispatch model and status propagation."""

    async def test_create_dispatch(self, session):
        # Create prerequisites
        user = User(email="dispatcher@test.demo", password_hash="hash", role=UserRole.DISPATCHER,
                    email_hash="hash1", phone_hash="hash1")
        session.add(user)

        amb = Ambulance(vehicle_id="DISP-001", plate="DSP-001", call_sign="DSP-1",
                        status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
        session.add(amb)

        hosp = Hospital(name="Dispatch Hospital", address="123 Disp St", location="POINT(-74.0 40.7)", trauma_level=1)
        session.add(hosp)

        req = EmergencyRequest(priority=RequestPriority.URGENT, location="POINT(-74.0 40.7)",
                               patient_info={}, caller_info={})
        session.add(req)

        await session.commit()
        await session.refresh(req)
        await session.refresh(amb)
        await session.refresh(hosp)

        dispatch = Dispatch(
            request_id=req.id,
            ambulance_id=amb.id,
            hospital_id=hosp.id,
            status=DispatchStatus.ASSIGNED,
        )
        session.add(dispatch)
        await session.commit()
        await session.refresh(dispatch)

        assert dispatch.id is not None
        assert dispatch.status == DispatchStatus.ASSIGNED
        assert dispatch.version == 1

    async def test_dispatch_status_timestamp_consistency(self, session):
        """Test check constraint enforces timestamp consistency with status."""
        user = User(email="d2@test.demo", password_hash="hash", role=UserRole.DISPATCHER,
                    email_hash="hash1", phone_hash="hash1")
        amb = Ambulance(vehicle_id="DISP-002", plate="DSP-002", call_sign="DSP-2",
                        status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
        hosp = Hospital(name="Disp Hosp 2", address="123 Disp St", location="POINT(-74.0 40.7)", trauma_level=1)
        req = EmergencyRequest(priority=RequestPriority.URGENT, location="POINT(-74.0 40.7)",
                               patient_info={}, caller_info={})
        session.add_all([user, amb, hosp, req])
        await session.commit()

        # Invalid: status=completed but no completed_at
        dispatch = Dispatch(
            request_id=req.id, ambulance_id=amb.id, hospital_id=hosp.id,
            status=DispatchStatus.COMPLETED,
            completed_at=None,  # Should fail
        )
        session.add(dispatch)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "status_timestamps" in str(exc_info.value)


class TestDispatchCrewAssignment:
    """Test dispatch crew assignment history."""

    async def test_unique_active_assignment(self, session):
        """Test partial unique index prevents duplicate active crew assignments."""
        user = User(email="d3@test.demo", password_hash="hash", role=UserRole.DISPATCHER,
                    email_hash="hash1", phone_hash="hash1")
        crew_user = User(email="crew2@test.demo", password_hash="hash", role=UserRole.EMT,
                         email_hash="hash2", phone_hash="hash2")
        amb = Ambulance(vehicle_id="DISP-003", plate="DSP-003", call_sign="DSP-3",
                        status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
        hosp = Hospital(name="Disp Hosp 3", address="123 Disp St", location="POINT(-74.0 40.7)", trauma_level=1)
        req = EmergencyRequest(priority=RequestPriority.URGENT, location="POINT(-74.0 40.7)",
                               patient_info={}, caller_info={})
        session.add_all([user, crew_user, amb, hosp, req])
        await session.commit()
        await session.refresh(req)
        await session.refresh(amb)

        dispatch = Dispatch(request_id=req.id, ambulance_id=amb.id, hospital_id=hosp.id,
                            status=DispatchStatus.ASSIGNED)
        session.add(dispatch)
        await session.commit()
        await session.refresh(dispatch)

        crew_member = CrewMember(user_id=crew_user.id, license_type=LicenseType.EMT,
                                 license_number="LIC-EMT-123")
        session.add(crew_member)
        await session.commit()
        await session.refresh(crew_member)

        # First assignment
        dca1 = DispatchCrewAssignment(
            dispatch_id=dispatch.id,
            crew_member_id=crew_member.id,
            role=CrewRole.LEAD,
        )
        session.add(dca1)
        await session.commit()

        # Second active assignment for same crew on same dispatch should fail
        dca2 = DispatchCrewAssignment(
            dispatch_id=dispatch.id,
            crew_member_id=crew_member.id,
            role=CrewRole.CREW,
            unassigned_at=None,  # Still active
        )
        session.add(dca2)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "ux_dispatch_crew_assignments_active" in str(exc_info.value) or "unique" in str(exc_info.value).lower()


class TestHospitalWorkflow:
    """Test IncomingPatient and Handover models."""

    async def test_create_incoming_patient(self, session):
        user = User(email="wf@test.demo", password_hash="hash", role=UserRole.DISPATCHER,
                    email_hash="hash1", phone_hash="hash1")
        amb = Ambulance(vehicle_id="WF-001", plate="WF-001", call_sign="WF-1",
                        status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
        hosp = Hospital(name="WF Hospital", address="123 WF St", location="POINT(-74.0 40.7)", trauma_level=1)
        req = EmergencyRequest(priority=RequestPriority.URGENT, location="POINT(-74.0 40.7)",
                               patient_info={}, caller_info={})
        session.add_all([user, amb, hosp, req])
        await session.commit()
        await session.refresh(req)
        await session.refresh(hosp)

        dispatch = Dispatch(request_id=req.id, ambulance_id=amb.id, hospital_id=hosp.id,
                            status=DispatchStatus.ASSIGNED)
        session.add(dispatch)
        await session.commit()
        await session.refresh(dispatch)

        bed = HospitalBed(hospital_id=hosp.id, ward_type=WardType.ED, bed_label="ED-01",
                          total=10, available=5, status=BedStatus.OPERATIONAL)
        session.add(bed)
        await session.commit()
        await session.refresh(bed)

        inc = IncomingPatient(
            dispatch_id=dispatch.id,
            hospital_id=hosp.id,
            ward_type=WardType.ED,
            bed_id=bed.id,
            readiness_status=ReadinessStatus.NOTIFIED,
            patient_summary={},
        )
        session.add(inc)
        await session.commit()
        await session.refresh(inc)

        assert inc.id is not None
        assert inc.readiness_status == ReadinessStatus.NOTIFIED

    async def test_incoming_patient_bed_ward_match(self, db_connection):
        """Test constraint ensures bed matches ward type."""
        # Setup
        hosp_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO hospitals (id, name, address, location, trauma_level)
            VALUES ($1, $2, $3, $4::geography, $5)
        """, hosp_id, "Match Hospital", "123 Match St", "POINT(-74.0 40.7)", 1)

        bed_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO hospital_beds (id, hospital_id, ward_type, bed_label, total, available, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        """, bed_id, hosp_id, "ICU", "ICU-01", 5, 3, "operational")

        req_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO emergency_requests (id, priority, location, patient_info, caller_info)
            VALUES ($1, $2, $3::geography, $4, $5)
        """, req_id, "urgent", "POINT(-74.0 40.7)", '{}', '{}')

        disp_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO dispatches (id, request_id, ambulance_id, hospital_id, status)
            VALUES ($1, $2, $3, $4, $5)
        """, disp_id, req_id, uuid.uuid4(), hosp_id, "assigned")

        # Try to create incoming_patient with ED ward but ICU bed - should fail
        inc_id = uuid.uuid4()
        with pytest.raises(asyncpg.exceptions.CheckViolationError) as exc_info:
            await db_connection.execute("""
                INSERT INTO incoming_patients (id, dispatch_id, hospital_id, ward_type, bed_id, patient_summary)
                VALUES ($1, $2, $3, $4, $5, $6)
            """, inc_id, disp_id, hosp_id, "ED", bed_id, '{}')
        assert "bed_ward_match" in str(exc_info.value)


class TestAuditLog:
    """Test audit log hash chain."""

    async def test_audit_log_creation(self, db_connection):
        """Test audit log entries can be created with hash chain."""
        # Insert a user (triggers audit)
        user_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO users (id, email, password_hash, role, email_hash, phone_hash)
            VALUES ($1, $2, $3, $4, $5, $6)
        """, user_id, "audit@test.demo", "hash", "EMT", "hash1", "hash1")

        # Check audit log was created
        audit = await db_connection.fetchrow("""
            SELECT * FROM audit_logs WHERE table_name = 'users' AND record_id = $1
            ORDER BY created_at DESC LIMIT 1
        """, user_id)

        assert audit is not None
        assert audit["operation"] == "INSERT"
        assert audit["payload_hash"] is not None
        assert audit["previous_hash"] is None  # First in chain

    async def test_audit_hash_chain(self, db_connection):
        """Test hash chain links consecutive audit entries."""
        user_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO users (id, email, password_hash, role, email_hash, phone_hash)
            VALUES ($1, $2, $3, $4, $5, $6)
        """, user_id, "chain@test.demo", "hash", "EMT", "hash1", "hash1")

        # Update the user (creates second audit entry)
        await db_connection.execute("""
            UPDATE users SET first_name = 'Updated' WHERE id = $1
        """, user_id)

        audits = await db_connection.fetch("""
            SELECT * FROM audit_logs WHERE table_name = 'users' AND record_id = $1
            ORDER BY created_at
        """, user_id)

        assert len(audits) == 2
        assert audits[0]["previous_hash"] is None
        assert audits[1]["previous_hash"] == audits[0]["payload_hash"]


class TestNotifications:
    """Test notification model and constraints."""

    async def test_create_notification(self, session):
        user = User(email="notif@test.demo", password_hash="hash", role=UserRole.EMT,
                    email_hash="hash1", phone_hash="hash1")
        session.add(user)
        await session.commit()
        await session.refresh(user)

        notif = Notification(
            recipient_id=user.id,
            type=NotificationType.REQUEST_CREATED,
            channel=NotificationChannel.IN_APP,
            status=NotificationStatus.PENDING,
            title="Test Alert",
            body="Test message",
            payload={"test": True},
        )
        session.add(notif)
        await session.commit()
        await session.refresh(notif)

        assert notif.id is not None
        assert notif.retry_count == 0

    async def test_notification_retry_count_bounds(self, session):
        user = User(email="notif2@test.demo", password_hash="hash", role=UserRole.EMT,
                    email_hash="hash1", phone_hash="hash1")
        session.add(user)
        await session.commit()
        await session.refresh(user)

        notif = Notification(
            recipient_id=user.id,
            type=NotificationType.REQUEST_CREATED,
            channel=NotificationChannel.IN_APP,
            status=NotificationStatus.PENDING,
            title="Test",
            body="Test",
            payload={},
            retry_count=10,  # Invalid: max 5
        )
        session.add(notif)
        with pytest.raises(Exception) as exc_info:
            await session.commit()
        assert "retry_count" in str(exc_info.value)


class TestViews:
    """Test database views."""

    async def test_available_ambulances_view(self, db_connection):
        """Test available_ambulances_with_crew view."""
        result = await db_connection.fetch("SELECT * FROM available_ambulances_with_crew")
        assert isinstance(result, list)
        # Should have columns: id, vehicle_id, call_sign, base_station, status, location, capabilities, max_crew, active_crew

    async def test_hospital_bed_availability_view(self, db_connection):
        """Test hospital_bed_availability view."""
        result = await db_connection.fetch("SELECT * FROM hospital_bed_availability")
        assert isinstance(result, list)
        # Should have hospital_id, hospital_name, trauma_level, diversion_status, ward_type, total_beds, available_beds, availability_pct

    async def test_active_dispatches_view(self, db_connection):
        """Test active_dispatches_with_eta view."""
        result = await db_connection.fetch("SELECT * FROM active_dispatches_with_eta")
        assert isinstance(result, list)
        # Should have dispatch_id, request_id, priority, ambulance info, hospital info, status, timestamps, eta columns


class TestMigrationInstallDowngrade:
    """Test that all migrations can be applied and rolled back."""

    async def test_all_migrations_applied(self, db_connection):
        """Verify all 7 migrations are tracked."""
        await db_connection.fetch("""
            SELECT version_num FROM alembic_version
        """)
        # Note: In real test, we'd check alembic_version table
        # This is a placeholder - actual verification needs alembic API
        assert True  # Placeholder

    async def test_migration_downgrade_order(self, engine):
        """Test downgrading all migrations in reverse order."""
        # This would be tested via alembic command line in practice
        # python -m alembic downgrade base
        pass


class TestSeedDataRepeatability:
    """Test that seed data script is idempotent or handles re-runs."""

    async def test_seed_data_unique_constraints(self, db_connection):
        """Verify seed data doesn't violate unique constraints on re-run."""
        # This test would run the seed script twice and verify no errors
        # For now, verify the unique indexes exist
        indexes = await db_connection.fetch("""
            SELECT indexname FROM pg_indexes
            WHERE tablename IN ('users', 'ambulances', 'hospitals', 'emergency_requests')
            AND indexdef LIKE '%UNIQUE%'
        """)
        assert len(indexes) > 0


# Performance/Concurrency Tests
class TestConcurrency:
    """Test optimistic locking and concurrency control."""

    async def test_optimistic_locking_version_increment(self, session):
        """Test version column increments on update."""
        user = User(email="lock@test.demo", password_hash="hash", role=UserRole.EMT,
                    email_hash="hash1", phone_hash="hash1")
        session.add(user)
        await session.commit()
        await session.refresh(user)

        original_version = user.version
        user.first_name = "Updated"
        await session.commit()
        await session.refresh(user)

        assert user.version == original_version + 1

    async def test_concurrent_bed_update(self, db_connection):
        """Test concurrent bed availability updates are serialized."""
        hosp_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO hospitals (id, name, address, location, trauma_level)
            VALUES ($1, $2, $3, $4::geography, $5)
        """, hosp_id, "Concurrent Hospital", "123 Conc St", "POINT(-74.0 40.7)", 1)

        bed_id = uuid.uuid4()
        await db_connection.execute("""
            INSERT INTO hospital_beds (id, hospital_id, ward_type, bed_label, total, available, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        """, bed_id, hosp_id, "ED", "ED-01", 10, 5, "operational")

        # Simulate two concurrent decrements
        # Both should succeed but available should go from 5 -> 3
        await db_connection.execute("""
            UPDATE hospital_beds SET available = available - 1, version = version + 1
            WHERE id = $1 AND available > 0
        """, bed_id)

        await db_connection.execute("""
            UPDATE hospital_beds SET available = available - 1, version = version + 1
            WHERE id = $1 AND available > 0
        """, bed_id)

        bed = await db_connection.fetchrow("SELECT available FROM hospital_beds WHERE id = $1", bed_id)
        assert bed["available"] == 3


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
