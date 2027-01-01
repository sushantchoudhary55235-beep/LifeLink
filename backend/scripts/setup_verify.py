import asyncio, json, os, uuid
from datetime import UTC, datetime, timedelta

os.chdir("C:/Users/s8001/SIREN/backend")
from dotenv import load_dotenv
load_dotenv()

from app.core.config import settings
from app.core.security import hash_password
from app.models import User, Ambulance, Hospital, CrewMember, AmbulanceCrewAssignment
from app.models.enums import UserRole, AmbulanceStatus, CrewRole, HospitalDiversion
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker

engine = create_async_engine(settings.DATABASE_URL)
Session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def main():
    async with Session() as session:
        # Hospital
        hospital = Hospital(
            name="Verify Hospital",
            location={"type": "Point", "coordinates": [-73.98, 40.75]},
            trauma_level=1,
            diversion_status=HospitalDiversion.NORMAL,
            ed_beds=10,
            icu_beds=5,
            occupied_beds=0,
            bed_count=15,
        )
        session.add(hospital)
        await session.flush()

        # Ambulance
        ambulance = Ambulance(
            vehicle_id="VERIFY-AMB-1",
            plate="VRF-001",
            call_sign="VERIFY-AMB",
            status=AmbulanceStatus.AVAILABLE,
            capabilities=["O2", "Defib"],
            max_crew=2,
            is_active=True,
            location={"type": "Point", "coordinates": [-73.98, 40.75]},
            location_updated_at=datetime.now(UTC),
        )
        session.add(ambulance)
        await session.flush()

        # Dispatcher
        dispatcher = User(
            email="verify_dispatcher@example.com",
            password_hash=hash_password("Password123!"),
            role=UserRole.DISPATCHER,
            first_name="Verify",
            last_name="Dispatcher",
            is_active=True,
        )
        session.add(dispatcher)
        await session.flush()

        # Driver (EMT)
        driver = User(
            email="verify_driver@example.com",
            password_hash=hash_password("Password123!"),
            role=UserRole.EMT,
            first_name="Verify",
            last_name="Driver",
            is_active=True,
        )
        session.add(driver)
        await session.flush()

        # Hospital staff
        hosp_staff = User(
            email="verify_hospital@example.com",
            password_hash=hash_password("Password123!"),
            role=UserRole.HOSPITAL_STAFF,
            first_name="Verify",
            last_name="Hospital",
            is_active=True,
            hospital_id=hospital.id,
        )
        session.add(hosp_staff)
        await session.flush()

        # Patient (for creating request)
        patient = User(
            email="verify_patient@example.com",
            password_hash=hash_password("Password123!"),
            role=UserRole.PATIENT,
            first_name="Verify",
            last_name="Patient",
            is_active=True,
        )
        session.add(patient)
        await session.flush()

        # Crew member for driver
        crew = CrewMember(
            first_name="Verify",
            last_name="Driver",
            role=CrewRole.DRIVER,
            is_active=True,
            user_id=driver.id,
        )
        session.add(crew)
        await session.flush()

        # Crew assignment
        assignment = AmbulanceCrewAssignment(
            ambulance_id=ambulance.id,
            crew_member_id=crew.id,
            role=CrewRole.DRIVER,
            shift_start=datetime.now(UTC) - timedelta(hours=1),
            shift_end=datetime.now(UTC) + timedelta(hours=8),
            is_active=True,
        )
        session.add(assignment)
        await session.commit()

        data = {
            "hospital_id": str(hospital.id),
            "ambulance_id": str(ambulance.id),
            "dispatcher_email": dispatcher.email,
            "driver_email": driver.email,
            "hospital_email": hosp_staff.email,
            "patient_email": patient.email,
        }
        with open("verify_ids.json", "w") as f:
            json.dump(data, f, indent=2)
        print(json.dumps(data, indent=2))

asyncio.run(main())
