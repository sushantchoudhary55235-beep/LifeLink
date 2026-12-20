#!/usr/bin/env python
"""Demo seed data generator for LifeLink.

Generates realistic synthetic data for all tables.
Run with: python -m database.seeds.demo_data

Requires: DATABASE_URL environment variable or alembic.ini config.
"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import asyncpg
from passlib.context import CryptContext

# Add backend to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "backend"))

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

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def hash_field(value: str) -> str:
    """Simple hash for PII fields (demo only)."""
    import hashlib
    return hashlib.sha256(value.encode()).hexdigest()[:64]


async def create_users(conn: asyncpg.Connection) -> list[dict[str, Any]]:
    """Create demo users with various roles."""
    users = []
    base_time = datetime.now(timezone.utc)

    # Dispatchers
    for i in range(3):
        user_id = uuid.uuid4()
        await conn.execute("""
            INSERT INTO users (id, email, password_hash, role, first_name, last_name, phone,
                              is_active, email_hash, phone_hash, created_at, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        """, user_id,
            f"dispatcher{i+1}@lifelink.demo",
            hash_password("DemoPass123!"),
            UserRole.DISPATCHER.value,
            f"Dispatch",
            f"Operator{i+1}",
            f"+1-555-100-{i:04d}",
            True,
            hash_field(f"dispatcher{i+1}@lifelink.demo"),
            hash_field(f"+1-555-100-{i:04d}"),
            base_time - timedelta(days=30),
            None
        )
        users.append({"id": user_id, "role": UserRole.DISPATCHER})

    # EMTs
    for i in range(8):
        user_id = uuid.uuid4()
        await conn.execute("""
            INSERT INTO users (id, email, password_hash, role, first_name, last_name, phone,
                              is_active, email_hash, phone_hash, created_at, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        """, user_id,
            f"emt{i+1}@lifelink.demo",
            hash_password("DemoPass123!"),
            UserRole.EMT.value,
            f"EMT",
            f"Worker{i+1}",
            f"+1-555-200-{i:04d}",
            True,
            hash_field(f"emt{i+1}@lifelink.demo"),
            hash_field(f"+1-555-200-{i:04d}"),
            base_time - timedelta(days=30),
            None
        )
        users.append({"id": user_id, "role": UserRole.EMT})

    # Hospital staff
    for i in range(5):
        user_id = uuid.uuid4()
        await conn.execute("""
            INSERT INTO users (id, email, password_hash, role, first_name, last_name, phone,
                              is_active, email_hash, phone_hash, created_at, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        """, user_id,
            f"hospital{i+1}@lifelink.demo",
            hash_password("DemoPass123!"),
            UserRole.HOSPITAL_STAFF.value,
            f"Hospital",
            f"Staff{i+1}",
            f"+1-555-300-{i:04d}",
            True,
            hash_field(f"hospital{i+1}@lifelink.demo"),
            hash_field(f"+1-555-300-{i:04d}"),
            base_time - timedelta(days=30),
            None
        )
        users.append({"id": user_id, "role": UserRole.HOSPITAL_STAFF})

    # Admins
    for i in range(2):
        user_id = uuid.uuid4()
        await conn.execute("""
            INSERT INTO users (id, email, password_hash, role, first_name, last_name, phone,
                              is_active, email_hash, phone_hash, created_at, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        """, user_id,
            f"admin{i+1}@lifelink.demo",
            hash_password("AdminPass123!"),
            UserRole.ADMIN.value,
            f"Admin",
            f"User{i+1}",
            f"+1-555-400-{i:04d}",
            True,
            hash_field(f"admin{i+1}@lifelink.demo"),
            hash_field(f"+1-555-400-{i:04d}"),
            base_time - timedelta(days=30),
            None
        )
        users.append({"id": user_id, "role": UserRole.ADMIN})

    print(f"Created {len(users)} users")
    return users


async def create_service_accounts(conn: asyncpg.Connection, admin_user: dict) -> list[dict]:
    """Create demo service accounts."""
    accounts = []
    base_time = datetime.now(timezone.utc)

    for i in range(3):
        sa_id = uuid.uuid4()
        await conn.execute("""
            INSERT INTO service_accounts (id, name, description, api_key_hash, scopes, is_active, expires_at, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        """, sa_id,
            f"hospital-system-{i+1}",
            f"External hospital system integration #{i+1}",
            hash_field(f"api_key_{i+1}_demo"),
            ["read:beds", "write:beds", "read:patients"],
            True,
            base_time + timedelta(days=365),
            admin_user["id"]
        )
        accounts.append({"id": sa_id, "name": f"hospital-system-{i+1}"})

    print(f"Created {len(accounts)} service accounts")
    return accounts


async def create_hospitals(conn: asyncpg.Connection) -> list[dict[str, Any]]:
    """Create demo hospitals with realistic locations (NYC area)."""
    hospitals = []
    base_time = datetime.now(timezone.utc)

    hospital_data = [
        {
            "name": "Metropolitan General Hospital",
            "address": "125 Main Street, New York, NY 10001",
            "location": "POINT(-74.0060 40.7128)",
            "phone": "+1-212-555-0100",
            "email": "ed@metropolitangeneral.demo",
            "trauma_level": 1,
            "specialties": ["trauma", "cardiology", "neurology", "orthopedics", "burn"],
            "capabilities": ["cath_lab", "ecmo", "helipad", "mri", "ct"],
            "helipad": True,
            "cath_lab": True,
            "ecmo": True,
            "fhir_endpoint": "https://fhir.metropolitangeneral.demo/api",
            "diversion_status": HospitalDiversion.NORMAL.value,
        },
        {
            "name": "City Central Medical Center",
            "address": "500 Broadway, New York, NY 10012",
            "location": "POINT(-73.9965 40.7295)",
            "phone": "+1-212-555-0200",
            "email": "ed@citycentral.demo",
            "trauma_level": 2,
            "specialties": ["trauma", "cardiology", "stroke", "pediatrics"],
            "capabilities": ["cath_lab", "helipad", "mri", "ct"],
            "helipad": True,
            "cath_lab": True,
            "ecmo": False,
            "fhir_endpoint": "https://fhir.citycentral.demo/api",
            "diversion_status": HospitalDiversion.NORMAL.value,
        },
        {
            "name": "Brooklyn Community Hospital",
            "address": "200 Atlantic Ave, Brooklyn, NY 11201",
            "location": "POINT(-73.9903 40.6925)",
            "phone": "+1-718-555-0300",
            "email": "ed@brooklyncommunity.demo",
            "trauma_level": 3,
            "specialties": ["emergency", "med_surg", "psych", "nicu"],
            "capabilities": ["mri", "ct", "nicu"],
            "helipad": False,
            "cath_lab": False,
            "ecmo": False,
            "fhir_endpoint": "https://fhir.brooklyncommunity.demo/api",
            "diversion_status": HospitalDiversion.PARTIAL.value,
        },
        {
            "name": "Queens Regional Medical Center",
            "address": "8900 Van Wyck Expy, Jamaica, NY 11418",
            "location": "POINT(-73.8060 40.6995)",
            "phone": "+1-718-555-0400",
            "email": "ed@queensregional.demo",
            "trauma_level": 2,
            "specialties": ["trauma", "cardiology", "stroke", "burn", "pediatrics"],
            "capabilities": ["cath_lab", "helipad", "mri", "ct", "burn_unit"],
            "helipad": True,
            "cath_lab": True,
            "ecmo": True,
            "fhir_endpoint": "https://fhir.queensregional.demo/api",
            "diversion_status": HospitalDiversion.NORMAL.value,
        },
        {
            "name": "Staten Island University Hospital",
            "address": "475 Seaview Ave, Staten Island, NY 10305",
            "location": "POINT(-74.0955 40.5795)",
            "phone": "+1-718-555-0500",
            "email": "ed@siuniversity.demo",
            "trauma_level": 3,
            "specialties": ["emergency", "med_surg", "icu", "step_down"],
            "capabilities": ["mri", "ct", "icu"],
            "helipad": False,
            "cath_lab": False,
            "ecmo": False,
            "fhir_endpoint": "https://fhir.siuniversity.demo/api",
            "diversion_status": HospitalDiversion.NORMAL.value,
        },
    ]

    for i, h in enumerate(hospital_data):
        hospital_id = uuid.uuid4()
        await conn.execute("""
            INSERT INTO hospitals (id, name, address, location, phone, email, trauma_level,
                                   specialties, capabilities, helipad, cath_lab, ecmo,
                                   fhir_endpoint, diversion_status, created_at, created_by)
            VALUES ($1, $2, $3, $4::geography, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        """, hospital_id,
            h["name"],
            h["address"],
            h["location"],
            h["phone"],
            h["email"],
            h["trauma_level"],
            h["specialties"],
            h["capabilities"],
            h["helipad"],
            h["cath_lab"],
            h["ecmo"],
            h["fhir_endpoint"],
            h["diversion_status"],
            base_time - timedelta(days=10),
            None
        )
        hospitals.append({"id": hospital_id, **h})

    print(f"Created {len(hospitals)} hospitals")
    return hospitals


async def create_hospital_beds(conn: asyncpg.Connection, hospitals: list[dict]) -> list[dict]:
    """Create hospital bed inventory for each hospital."""
    beds = []
    base_time = datetime.now(timezone.utc)

    ward_configs = {
        WardType.ED: {"total": 30, "available_range": (15, 30)},
        WardType.TRAUMA: {"total": 8, "available_range": (4, 8)},
        WardType.ICU: {"total": 12, "available_range": (3, 10)},
        WardType.CCU: {"total": 6, "available_range": (2, 6)},
        WardType.PICU: {"total": 4, "available_range": (1, 4)},
        WardType.NICU: {"total": 8, "available_range": (2, 8)},
        WardType.MED_SURG: {"total": 40, "available_range": (10, 35)},
        WardType.PSYCH: {"total": 15, "available_range": (5, 15)},
        WardType.BURN: {"total": 4, "available_range": (1, 4)},
        WardType.STEP_DOWN: {"total": 10, "available_range": (3, 10)},
    }

    for hospital in hospitals:
        # Trauma Level 1 gets all wards, Level 2 gets most, Level 3 gets basic
        if hospital["trauma_level"] == 1:
            wards = list(WardType)
        elif hospital["trauma_level"] == 2:
            wards = [WardType.ED, WardType.TRAUMA, WardType.ICU, WardType.CCU,
                     WardType.MED_SURG, WardType.PICU, WardType.NICU, WardType.STEP_DOWN]
        else:
            wards = [WardType.ED, WardType.ICU, WardType.MED_SURG, WardType.PSYCH, WardType.STEP_DOWN]

        for ward in wards:
            config = ward_configs[ward]
            total = config["total"]
            import random
            available = random.randint(*config["available_range"])

            bed_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO hospital_beds (id, hospital_id, ward_type, bed_label, total, available, status, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            """, bed_id,
                hospital["id"],
                ward.value,
                f"{ward.value}-{total:02d}",
                total,
                available,
                BedStatus.OPERATIONAL.value,
                base_time
            )
            beds.append({"id": bed_id, "hospital_id": hospital["id"], "ward_type": ward.value, "total": total, "available": available})

    print(f"Created {len(beds)} hospital bed records")
    return beds


async def create_ambulances(conn: asyncpg.Connection) -> list[dict[str, Any]]:
    """Create demo ambulances distributed across NYC."""
    ambulances = []
    base_time = datetime.now(timezone.utc)

    ambulance_data = [
        {"vehicle_id": "AMB-001", "plate": "EMS-001", "call_sign": "MEDIC-1", "base_station": "Manhattan Station 1",
         "status": AmbulanceStatus.AVAILABLE, "location": "POINT(-74.0060 40.7128)", "capabilities": ["ALS", "BLS", "ventilator", "monitor"],
         "max_crew": 2, "gps_device_id": "GPS-001"},
        {"vehicle_id": "AMB-002", "plate": "EMS-002", "call_sign": "MEDIC-2", "base_station": "Manhattan Station 1",
         "status": AmbulanceStatus.AVAILABLE, "location": "POINT(-73.9965 40.7295)", "capabilities": ["ALS", "BLS", "monitor"],
         "max_crew": 2, "gps_device_id": "GPS-002"},
        {"vehicle_id": "AMB-003", "plate": "EMS-003", "call_sign": "MEDIC-3", "base_station": "Brooklyn Station 2",
         "status": AmbulanceStatus.AVAILABLE, "location": "POINT(-73.9903 40.6925)", "capabilities": ["BLS", "stretcher"],
         "max_crew": 2, "gps_device_id": "GPS-003"},
        {"vehicle_id": "AMB-004", "plate": "EMS-004", "call_sign": "MEDIC-4", "base_station": "Brooklyn Station 2",
         "status": AmbulanceStatus.ENROUTE_SCENE, "location": "POINT(-73.9850 40.6880)", "capabilities": ["ALS", "BLS", "ventilator", "monitor", "iv_pump"],
         "max_crew": 3, "gps_device_id": "GPS-004"},
        {"vehicle_id": "AMB-005", "plate": "EMS-005", "call_sign": "MEDIC-5", "base_station": "Queens Station 3",
         "status": AmbulanceStatus.AVAILABLE, "location": "POINT(-73.8060 40.6995)", "capabilities": ["ALS", "BLS", "monitor", "ecg"],
         "max_crew": 2, "gps_device_id": "GPS-005"},
        {"vehicle_id": "AMB-006", "plate": "EMS-006", "call_sign": "MEDIC-6", "base_station": "Queens Station 3",
         "status": AmbulanceStatus.ASSIGNED, "location": "POINT(-73.8200 40.7100)", "capabilities": ["BLS", "stretcher", "o2"],
         "max_crew": 2, "gps_device_id": "GPS-006"},
        {"vehicle_id": "AMB-007", "plate": "EMS-007", "call_sign": "MEDIC-7", "base_station": "Staten Island Station 4",
         "status": AmbulanceStatus.AVAILABLE, "location": "POINT(-74.0955 40.5795)", "capabilities": ["ALS", "BLS", "monitor"],
         "max_crew": 2, "gps_device_id": "GPS-007"},
        {"vehicle_id": "AMB-008", "plate": "EMS-008", "call_sign": "MEDIC-8", "base_station": "Manhattan Station 1",
         "status": AmbulanceStatus.MAINTENANCE, "location": None, "capabilities": ["ALS", "BLS", "ventilator"],
         "max_crew": 2, "gps_device_id": "GPS-008"},
        {"vehicle_id": "AMB-009", "plate": "EMS-009", "call_sign": "MEDIC-9", "base_station": "Bronx Station 5",
         "status": AmbulanceStatus.AVAILABLE, "location": "POINT(-73.8648 40.8448)", "capabilities": ["BLS", "stretcher"],
         "max_crew": 2, "gps_device_id": "GPS-009"},
        {"vehicle_id": "AMB-010", "plate": "EMS-010", "call_sign": "MEDIC-10", "base_station": "Bronx Station 5",
         "status": AmbulanceStatus.OUT_OF_SERVICE, "location": None, "capabilities": [],
         "max_crew": 2, "gps_device_id": "GPS-010"},
    ]

    for i, a in enumerate(ambulance_data):
        amb_id = uuid.uuid4()
        loc = a["location"]
        loc_updated = base_time - timedelta(minutes=5) if loc else None
        await conn.execute("""
            INSERT INTO ambulances (id, vehicle_id, plate, call_sign, base_station, status, location,
                                    location_updated_at, capabilities, gps_device_id, max_crew,
                                    last_maintenance_at, next_maintenance_at, is_active, created_at, created_by)
            VALUES ($1, $2, $3, $4, $5, $6, $7::geography, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        """, amb_id,
            a["vehicle_id"],
            a["plate"],
            a["call_sign"],
            a["base_station"],
            a["status"].value,
            loc,
            loc_updated,
            a["capabilities"],
            a["gps_device_id"],
            a["max_crew"],
            base_time - timedelta(days=30),
            base_time + timedelta(days=60),
            a["status"] not in [AmbulanceStatus.MAINTENANCE, AmbulanceStatus.OUT_OF_SERVICE],
            base_time - timedelta(days=10),
            None
        )
        ambulances.append({"id": amb_id, **a})

    print(f"Created {len(ambulances)} ambulances")
    return ambulances


async def create_crew_members(conn: asyncpg.Connection, users: list[dict]) -> list[dict]:
    """Create crew member profiles for EMT users."""
    crew = []
    base_time = datetime.now(timezone.utc)

    emt_users = [u for u in users if u["role"] == UserRole.EMT]
    license_types = list(LicenseType)

    for i, user in enumerate(emt_users):
        crew_id = uuid.uuid4()
        lic_type = license_types[i % len(license_types)]
        certs = {
            LicenseType.EMT: ["CPR", "BLS"],
            LicenseType.AEMT: ["CPR", "BLS", "IV Therapy", "Advanced Airway"],
            LicenseType.PARAMEDIC: ["CPR", "BLS", "ACLS", "PALS", "IV Therapy", "Advanced Airway", "Pharmacology"],
            LicenseType.RN: ["CPR", "BLS", "ACLS", "IV Therapy", "Critical Care"],
            LicenseType.PA: ["CPR", "BLS", "ACLS", "PALS", "Surgical Assisting"],
        }[lic_type]

        await conn.execute("""
            INSERT INTO crew_members (id, user_id, license_number, license_type, license_expiry,
                                       certifications, years_experience, base_station, is_active, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        """, crew_id,
            user["id"],
            f"LIC-{lic_type.value}-{10000 + i}",
            lic_type.value,
            base_time + timedelta(days=365 * 2),
            certs,
            2 + (i * 2),
            ["Manhattan Station 1", "Brooklyn Station 2", "Queens Station 3", "Staten Island Station 4", "Bronx Station 5"][i % 5],
            True,
            base_time - timedelta(days=10)
        )
        crew.append({"id": crew_id, "user_id": user["id"], "license_type": lic_type.value})

    print(f"Created {len(crew)} crew members")
    return crew


async def create_ambulance_crew_assignments(conn: asyncpg.Connection, ambulances: list[dict], crew: list[dict]) -> list[dict]:
    """Create active crew assignments for ambulances."""
    assignments = []
    base_time = datetime.now(timezone.utc)
    shift_start = base_time - timedelta(hours=2)
    shift_end = base_time + timedelta(hours=10)

    available_ambulances = [a for a in ambulances if a["status"] in [AmbulanceStatus.AVAILABLE, AmbulanceStatus.ASSIGNED, AmbulanceStatus.ENROUTE_SCENE]]
    active_crew = [c for c in crew][:len(available_ambulances) * 2]  # 2 crew per ambulance

    for i, amb in enumerate(available_ambulances):
        # Lead
        if i * 2 < len(active_crew):
            assign_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO ambulance_crew_assignments (id, ambulance_id, crew_member_id, shift_start, shift_end, role, is_active, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            """, assign_id, amb["id"], active_crew[i * 2]["id"], shift_start, shift_end, CrewRole.LEAD.value, True, base_time)
            assignments.append({"id": assign_id, "ambulance_id": amb["id"], "crew_member_id": active_crew[i * 2]["id"], "role": CrewRole.LEAD.value})

        # Crew
        if i * 2 + 1 < len(active_crew):
            assign_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO ambulance_crew_assignments (id, ambulance_id, crew_member_id, shift_start, shift_end, role, is_active, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            """, assign_id, amb["id"], active_crew[i * 2 + 1]["id"], shift_start, shift_end, CrewRole.CREW.value, True, base_time)
            assignments.append({"id": assign_id, "ambulance_id": amb["id"], "crew_member_id": active_crew[i * 2 + 1]["id"], "role": CrewRole.CREW.value})

    print(f"Created {len(assignments)} ambulance crew assignments")
    return assignments


async def create_emergency_requests(conn: asyncpg.Connection, dispatchers: list[dict]) -> list[dict]:
    """Create demo emergency requests with realistic locations."""
    requests = []
    base_time = datetime.now(timezone.utc)

    request_scenarios = [
        {
            "priority": RequestPriority.CRITICAL,
            "location": "POINT(-74.0050 40.7120)",
            "address": "100 Wall Street, New York, NY 10005",
            "patient_info": {"age": 67, "gender": "M", "chief_complaint": "Chest pain, diaphoresis, shortness of breath",
                             "medical_history": ["HTN", "DM2", "CAD"], "medications": ["Metoprolol", "Metformin", "Aspirin"],
                             "allergies": ["Penicillin"], "vitals": {"hr": 110, "bp": "90/60", "rr": 24, "spo2": 92, "temp": 37.0}},
            "caller_info": {"name": "Office Manager", "phone": "+1-212-555-1111", "relationship": "Co-worker"},
            "triage_score": 95,
            "notes": "Possible STEMI - requesting cath lab activation",
        },
        {
            "priority": RequestPriority.CRITICAL,
            "location": "POINT(-73.9890 40.6910)",
            "address": "150 Court Street, Brooklyn, NY 11201",
            "patient_info": {"age": 34, "gender": "F", "chief_complaint": "GSW to abdomen, unstable",
                             "medical_history": [], "medications": [], "allergies": [],
                             "vitals": {"hr": 130, "bp": "80/50", "rr": 28, "spo2": 88, "temp": 36.5}},
            "caller_info": {"name": "911 Caller", "phone": "+1-718-555-2222", "relationship": "Bystander"},
            "triage_score": 98,
            "notes": "Trauma activation - Level 1 center preferred",
        },
        {
            "priority": RequestPriority.URGENT,
            "location": "POINT(-73.9980 40.7300)",
            "address": "200 East 14th Street, New York, NY 10003",
            "patient_info": {"age": 55, "gender": "M", "chief_complaint": "Stroke symptoms - right sided weakness, aphasia",
                             "medical_history": ["HTN", "AFib"], "medications": ["Apixaban", "Lisinopril"], "allergies": [],
                             "vitals": {"hr": 78, "bp": "160/95", "rr": 16, "spo2": 97, "temp": 37.1}},
            "caller_info": {"name": "Spouse", "phone": "+1-212-555-3333", "relationship": "Spouse"},
            "triage_score": 85,
            "notes": "Last known well 45 min ago - stroke alert",
        },
        {
            "priority": RequestPriority.URGENT,
            "location": "POINT(-73.8100 40.7050)",
            "address": "90-01 Queens Blvd, Elmhurst, NY 11373",
            "patient_info": {"age": 72, "gender": "F", "chief_complaint": "Fall with hip deformity, severe pain",
                             "medical_history": ["Osteoporosis", "HTN"], "medications": ["Alendronate", "Amlodipine"], "allergies": ["Sulfa"],
                             "vitals": {"hr": 95, "bp": "140/85", "rr": 18, "spo2": 96, "temp": 37.0}},
            "caller_info": {"name": "Daughter", "phone": "+1-718-555-4444", "relationship": "Daughter"},
            "triage_score": 70,
            "notes": "Obvious femur fracture - needs ortho",
        },
        {
            "priority": RequestPriority.STANDARD,
            "location": "POINT(-74.1000 40.5850)",
            "address": "355 Bard Avenue, Staten Island, NY 10310",
            "patient_info": {"age": 28, "gender": "M", "chief_complaint": "Ankle injury, unable to bear weight",
                             "medical_history": [], "medications": [], "allergies": [],
                             "vitals": {"hr": 82, "bp": "120/75", "rr": 14, "spo2": 99, "temp": 36.8}},
            "caller_info": {"name": "Patient", "phone": "+1-718-555-5555", "relationship": "Self"},
            "triage_score": 35,
            "notes": "Possible fracture - non-urgent",
        },
        {
            "priority": RequestPriority.STANDARD,
            "location": "POINT(-73.8700 40.8500)",
            "address": "1250 Shakespeare Ave, Bronx, NY 10452",
            "patient_info": {"age": 42, "gender": "F", "chief_complaint": "Abdominal pain, nausea x 6 hours",
                             "medical_history": ["GERD"], "medications": ["Omeprazole"], "allergies": [],
                             "vitals": {"hr": 88, "bp": "125/80", "rr": 16, "spo2": 98, "temp": 37.5}},
            "caller_info": {"name": "Patient", "phone": "+1-718-555-6666", "relationship": "Self"},
            "triage_score": 45,
            "notes": "Rule out appendicitis",
        },
        {
            "priority": RequestPriority.LOW,
            "location": "POINT(-73.9800 40.6800)",
            "address": "500 4th Ave, Brooklyn, NY 11215",
            "patient_info": {"age": 19, "gender": "M", "chief_complaint": "Minor laceration to finger, controlled bleeding",
                             "medical_history": [], "medications": [], "allergies": [],
                             "vitals": {"hr": 72, "bp": "115/70", "rr": 12, "spo2": 99, "temp": 36.9}},
            "caller_info": {"name": "Roommate", "phone": "+1-718-555-7777", "relationship": "Roommate"},
            "triage_score": 15,
            "notes": "Likely needs sutures - non-emergent",
        },
    ]

    for i, req in enumerate(request_scenarios):
        req_id = uuid.uuid4()
        created_by = dispatchers[i % len(dispatchers)]["id"] if dispatchers else None
        created_at = base_time - timedelta(minutes=30 * (len(request_scenarios) - i))

        await conn.execute("""
            INSERT INTO emergency_requests (id, priority, status, location, address, patient_info,
                                             caller_info, triage_score, notes, created_at, created_by)
            VALUES ($1, $2, $3, $4::geography, $5, $6, $7, $8, $9, $10, $11)
        """, req_id,
            req["priority"].value,
            RequestStatus.PENDING.value,
            req["location"],
            req["address"],
            req["patient_info"],
            req["caller_info"],
            req["triage_score"],
            req["notes"],
            created_at,
            created_by
        )
        requests.append({"id": req_id, **req, "created_at": created_at})

    print(f"Created {len(requests)} emergency requests")
    return requests


async def create_dispatches(conn: asyncpg.Connection, requests: list[dict], ambulances: list[dict],
                            hospitals: list[dict], dispatchers: list[dict]) -> list[dict]:
    """Create dispatches for some requests."""
    dispatches = []
    base_time = datetime.now(timezone.utc)

    available_ambulances = [a for a in ambulances if a["status"] in [AmbulanceStatus.AVAILABLE, AmbulanceStatus.ASSIGNED]]
    available_hospitals = [h for h in hospitals if h["diversion_status"] != HospitalDiversion.FULL.value]

    # Dispatch first 5 requests
    for i, req in enumerate(requests[:5]):
        if i >= len(available_ambulances):
            break

        dispatch_id = uuid.uuid4()
        ambulance = available_ambulances[i]
        hospital = available_hospitals[i % len(available_hospitals)]

        assigned_at = req["created_at"] + timedelta(minutes=2)
        enroute_at = assigned_at + timedelta(minutes=1) if i < 3 else None
        on_scene_at = enroute_at + timedelta(minutes=8) if enroute_at else None
        departed_at = on_scene_at + timedelta(minutes=15) if on_scene_at else None
        arrived_at = departed_at + timedelta(minutes=12) if departed_at else None
        handover_at = arrived_at + timedelta(minutes=10) if arrived_at else None
        completed_at = handover_at + timedelta(minutes=5) if handover_at else None

        status = DispatchStatus.COMPLETED if i < 2 else (
            DispatchStatus.AT_HOSPITAL if i == 2 else DispatchStatus.TRANSPORTING if i == 3 else DispatchStatus.ENROUTE_SCENE
        )

        await conn.execute("""
            INSERT INTO dispatches (id, request_id, ambulance_id, hospital_id, status,
                                     assigned_at, enroute_scene_at, on_scene_at, departed_scene_at,
                                     arrived_hospital_at, handover_completed_at, completed_at, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        """, dispatch_id,
            req["id"],
            ambulance["id"],
            hospital["id"],
            status.value,
            assigned_at,
            enroute_at,
            on_scene_at,
            departed_at,
            arrived_at,
            handover_at,
            completed_at,
            assigned_at
        )

        # Also create dispatch_crew_assignments for the ambulance's crew
        crew_result = await conn.fetch("""
            SELECT crew_member_id, role FROM ambulance_crew_assignments
            WHERE ambulance_id = $1 AND is_active = true AND cancelled_at IS NULL
            AND shift_start <= $2 AND shift_end > $2
        """, ambulance["id"], base_time)

        for crew_row in crew_result:
            dca_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO dispatch_crew_assignments (id, dispatch_id, crew_member_id, role, assigned_at)
                VALUES ($1, $2, $3, $4, $5)
            """, dca_id, dispatch_id, crew_row["crew_member_id"], crew_row["role"], assigned_at)

        dispatches.append({
            "id": dispatch_id, "request_id": req["id"], "ambulance_id": ambulance["id"],
            "hospital_id": hospital["id"], "status": status.value
        })

    print(f"Created {len(dispatches)} dispatches")
    return dispatches


async def create_incoming_patients(conn: asyncpg.Connection, dispatches: list[dict], hospitals: list[dict],
                                    beds: list[dict]) -> list[dict]:
    """Create incoming patient records for active dispatches."""
    incoming = []
    base_time = datetime.now(timezone.utc)

    for disp in dispatches:
        if disp["status"] in [DispatchStatus.COMPLETED, DispatchStatus.CANCELLED]:
            continue

        hospital = next(h for h in hospitals if h["id"] == disp["hospital_id"])
        # Find available bed in appropriate ward
        ward = WardType.TRAUMA if "trauma" in hospital["specialties"] else WardType.ED
        hospital_beds = [b for b in beds if b["hospital_id"] == disp["hospital_id"] and b["ward_type"] == ward.value and b["available"] > 0]
        bed = hospital_beds[0] if hospital_beds else None

        inc_id = uuid.uuid4()
        eta = base_time + timedelta(minutes=15)

        status = ReadinessStatus.READY if disp["status"] == DispatchStatus.AT_HOSPITAL else (
            ReadinessStatus.ACKNOWLEDGED if disp["status"] in [DispatchStatus.TRANSPORTING, DispatchStatus.ON_SCENE] else ReadinessStatus.NOTIFIED
        )

        await conn.execute("""
            INSERT INTO incoming_patients (id, dispatch_id, hospital_id, ward_type, bed_id, eta,
                                            readiness_status, acknowledged_at, acknowledged_by,
                                            patient_summary, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        """, inc_id,
            disp["id"],
            disp["hospital_id"],
            ward.value,
            bed["id"] if bed else None,
            eta,
            status.value,
            base_time - timedelta(minutes=10) if status != ReadinessStatus.NOTIFIED else None,
            dispatches[0]["id"] if status != ReadinessStatus.NOTIFIED else None,  # placeholder
            {"request_id": str(disp["request_id"]), "priority": "critical", "chief_complaint": "Demo patient"},
            base_time - timedelta(minutes=20)
        )
        incoming.append({"id": inc_id, "dispatch_id": disp["id"], "status": status.value})

    print(f"Created {len(incoming)} incoming patient records")
    return incoming


async def create_handovers(conn: asyncpg.Connection, dispatches: list[dict], incoming_patients: list[dict],
                           crew: list[dict]) -> list[dict]:
    """Create handover records for completed/active dispatches at hospital."""
    handovers = []
    base_time = datetime.now(timezone.utc)

    for disp in dispatches:
        if disp["status"] not in [DispatchStatus.AT_HOSPITAL, DispatchStatus.COMPLETED]:
            continue

        inc = next((ip for ip in incoming_patients if ip["dispatch_id"] == disp["id"]), None)
        if not inc:
            continue

        # Find ambulance lead crew
        crew_result = await conn.fetch("""
            SELECT aca.crew_member_id FROM ambulance_crew_assignments aca
            JOIN dispatches d ON d.ambulance_id = aca.ambulance_id
            WHERE d.id = $1 AND aca.role = 'lead' AND aca.is_active = true
            AND aca.shift_start <= NOW() AND aca.shift_end > NOW()
        """, disp["id"])

        lead_crew = crew_result[0]["crew_member_id"] if crew_result else None

        handover_id = uuid.uuid4()
        started_at = base_time - timedelta(minutes=5)
        completed_at = base_time if disp["status"] == DispatchStatus.COMPLETED else None

        await conn.execute("""
            INSERT INTO handovers (id, dispatch_id, incoming_patient_id, ambulance_crew_lead,
                                    hospital_receiver, started_at, completed_at,
                                    patient_condition, vitals, interventions, medications_given, notes)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        """, handover_id,
            disp["id"],
            inc["id"],
            lead_crew,
            None,  # hospital_receiver
            started_at,
            completed_at,
            {"mental_status": "A&Ox3", "pain_score": 4, "neuro": "Intact"},
            {"hr": 88, "bp": "120/80", "rr": 16, "spo2": 97, "temp": 37.0},
            ["IV access established", "Cardiac monitoring", "O2 via nasal cannula"],
            ["Aspirin 325mg PO", "Nitroglycerin 0.4mg SL", "Morphine 2mg IV"],
            "Patient stable for transfer to cath lab"
        )
        handovers.append({"id": handover_id, "dispatch_id": disp["id"]})

    print(f"Created {len(handovers)} handover records")
    return handovers


async def create_notifications(conn: asyncpg.Connection, users: list[dict], requests: list[dict],
                               dispatches: list[dict], ambulances: list[dict], hospitals: list[dict]) -> list[dict]:
    """Create demo notifications."""
    notifications = []
    base_time = datetime.now(timezone.utc)

    dispatchers = [u for u in users if u["role"] == UserRole.DISPATCHER]
    emts = [u for u in users if u["role"] == UserRole.EMT]
    hospital_staff = [u for u in users if u["role"] == UserRole.HOSPITAL_STAFF]

    # Request created notifications to dispatchers
    for i, req in enumerate(requests):
        for disp in dispatchers:
            notif_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO notifications (id, recipient_id, type, channel, status, title, body,
                                            payload, related_request_id, sent_at, delivered_at, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            """, notif_id,
                disp["id"],
                NotificationType.REQUEST_CREATED.value,
                NotificationChannel.IN_APP.value,
                NotificationStatus.DELIVERED.value,
                f"New {req['priority'].value} emergency request",
                f"{req['patient_info']['chief_complaint']} at {req['address']}",
                {"priority": req["priority"].value, "location": req["address"]},
                req["id"],
                req["created_at"] + timedelta(seconds=5),
                req["created_at"] + timedelta(seconds=10),
                req["created_at"]
            )
            notifications.append({"id": notif_id})

    # Ambulance assigned notifications
    for i, disp in enumerate(dispatches):
        # Notify assigned ambulance crew
        crew_result = await conn.fetch("""
            SELECT u.id FROM users u
            JOIN crew_members cm ON cm.user_id = u.id
            JOIN ambulance_crew_assignments aca ON aca.crew_member_id = cm.id
            WHERE aca.ambulance_id = $1 AND aca.is_active = true
            AND aca.shift_start <= $2 AND aca.shift_end > $2
        """, disp["ambulance_id"], base_time)

        for crew_user in crew_result:
            notif_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO notifications (id, recipient_id, type, channel, status, title, body,
                                            payload, related_request_id, related_dispatch_id,
                                            related_ambulance_id, sent_at, delivered_at, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            """, notif_id,
                crew_user["id"],
                NotificationType.AMBULANCE_ASSIGNED.value,
                NotificationChannel.PUSH.value,
                NotificationStatus.SENT.value,
                "New dispatch assignment",
                f"Assigned to request #{i+1}",
                {"dispatch_id": str(disp["id"]), "request_id": str(disp["request_id"])},
                disp["request_id"],
                disp["id"],
                disp["ambulance_id"],
                base_time - timedelta(minutes=25),
                base_time - timedelta(minutes=24),
                base_time - timedelta(minutes=25)
            )
            notifications.append({"id": notif_id})

        # Notify hospital
        for staff in hospital_staff[:2]:
            notif_id = uuid.uuid4()
            await conn.execute("""
                INSERT INTO notifications (id, recipient_id, type, channel, status, title, body,
                                            payload, related_request_id, related_dispatch_id,
                                            related_hospital_id, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            """, notif_id,
                staff["id"],
                NotificationType.HOSPITAL_ALERT.value,
                NotificationChannel.IN_APP.value,
                NotificationStatus.PENDING.value,
                "Incoming patient alert",
                f"Patient enroute to {next(h['name'] for h in hospitals if h['id'] == disp['hospital_id'])}",
                {"dispatch_id": str(disp["id"]), "eta_minutes": 15},
                disp["request_id"],
                disp["id"],
                disp["hospital_id"],
                base_time - timedelta(minutes=20)
            )
            notifications.append({"id": notif_id})

    print(f"Created {len(notifications)} notifications")
    return notifications


async def seed_all():
    """Main seeding function."""
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        print("ERROR: DATABASE_URL environment variable not set")
        print("Example: export DATABASE_URL='postgresql://lifelink:lifelink@localhost:5432/lifelink'")
        sys.exit(1)

    # Convert asyncpg URL format
    if database_url.startswith("postgresql+asyncpg://"):
        database_url = database_url.replace("postgresql+asyncpg://", "postgresql://")

    print(f"Connecting to database...")
    conn = await asyncpg.connect(database_url)

    try:
        print("Starting demo data seeding...")

        # Create in dependency order
        users = await create_users(conn)
        admin_user = next(u for u in users if u["role"] == UserRole.ADMIN)
        await create_service_accounts(conn, admin_user)

        hospitals = await create_hospitals(conn)
        beds = await create_hospital_beds(conn, hospitals)

        ambulances = await create_ambulances(conn)
        crew = await create_crew_members(conn, users)
        await create_ambulance_crew_assignments(conn, ambulances, crew)

        dispatchers = [u for u in users if u["role"] == UserRole.DISPATCHER]
        requests = await create_emergency_requests(conn, dispatchers)
        dispatches = await create_dispatches(conn, requests, ambulances, hospitals, dispatchers)

        incoming = await create_incoming_patients(conn, dispatches, hospitals, beds)
        await create_handovers(conn, dispatches, incoming, crew)
        await create_notifications(conn, users, requests, dispatches, ambulances, hospitals)

        print("\n✅ Demo data seeding completed successfully!")
        print(f"Summary:")
        print(f"  Users: {len(users)}")
        print(f"  Hospitals: {len(hospitals)}")
        print(f"  Hospital Beds: {len(beds)}")
        print(f"  Ambulances: {len(ambulances)}")
        print(f"  Crew Members: {len(crew)}")
        print(f"  Emergency Requests: {len(requests)}")
        print(f"  Dispatches: {len(dispatches)}")
        print(f"  Incoming Patients: {len(incoming)}")
        print(f"  Notifications: {len(notifications)}")

    except Exception as e:
        print(f"\n❌ Error during seeding: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(seed_all())