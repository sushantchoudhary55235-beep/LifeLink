#!/usr/bin/env python
"""Seed real Pune hospitals and simulated ambulances (no demo emergency requests)."""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timezone

import asyncpg
import json

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

DB_HOST = os.getenv("DB_HOST", "db.dsxxwfnqohevmdelpwdq.supabase.co")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "Sushant@27DEC")
DB_NAME = os.getenv("DB_NAME", "postgres")


async def seed():
    conn = await asyncpg.connect(host=DB_HOST, port=DB_PORT, user=DB_USER, password=DB_PASSWORD, database=DB_NAME)
    try:
        now = datetime.now(timezone.utc)

        # ── Pune Hospitals ──────────────────────────────────────────────────
        hospitals = [
            {
                "name": "Sahyadri Super Speciality Hospital, Deccan",
                "address": "Karanjkar Hospital, Deccan Gymkhana, Pune",
                "location": "POINT(73.8456 18.5133)",
                "phone": "+91-20-6721-0000",
                "trauma_level": 1,
                "capabilities": ["cardiac_icu", "trauma_center", "neurology", "general_emergency", "cath_lab", "helipad"],
                "services": ["cardiology", "neurology", "trauma", "emergency"],
                "bed_count": 200,
                "ed_beds": 20,
                "icu_beds": 30,
                "occupied_beds": 80,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 20, "available_beds": 12},
                    {"ward": "ICU", "type": "cardiac_icu", "total_beds": 15, "available_beds": 8},
                    {"ward": "ICU", "type": "neurology", "total_beds": 10, "available_beds": 5},
                    {"ward": "TRAUMA", "type": "trauma_center", "total_beds": 8, "available_beds": 4},
                ],
            },
            {
                "name": "Ruby Hall Clinic, Wanowrie",
                "address": "40, Sassoon Road, Pune",
                "location": "POINT(73.8808 18.5089)",
                "phone": "+91-20-6645-5100",
                "trauma_level": 1,
                "capabilities": ["cardiac_icu", "trauma_center", "pediatric", "neurology", "general_emergency"],
                "services": ["cardiology", "neurology", "pediatrics", "trauma", "emergency"],
                "bed_count": 750,
                "ed_beds": 30,
                "icu_beds": 50,
                "occupied_beds": 500,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 30, "available_beds": 18},
                    {"ward": "ICU", "type": "cardiac_icu", "total_beds": 20, "available_beds": 10},
                    {"ward": "ICU", "type": "pediatric", "total_beds": 15, "available_beds": 8},
                    {"ward": "TRAUMA", "type": "trauma_center", "total_beds": 12, "available_beds": 6},
                ],
            },
            {
                "name": "Jehangir Hospital, Sassoon Road",
                "address": "32, Sassoon Road, Pune",
                "location": "POINT(73.8784 18.5146)",
                "phone": "+91-20-6681-9999",
                "trauma_level": 2,
                "capabilities": ["cardiac_icu", "pediatric", "neurology", "general_emergency"],
                "services": ["cardiology", "pediatrics", "neurology", "emergency"],
                "bed_count": 350,
                "ed_beds": 18,
                "icu_beds": 25,
                "occupied_beds": 200,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 18, "available_beds": 10},
                    {"ward": "ICU", "type": "cardiac_icu", "total_beds": 12, "available_beds": 6},
                    {"ward": "ICU", "type": "pediatric", "total_beds": 8, "available_beds": 4},
                ],
            },
            {
                "name": "KEM Hospital, Rasta Peth",
                "address": "489, Rasta Peth, Pune",
                "location": "POINT(73.8697 18.5236)",
                "phone": "+91-20-2605-5200",
                "trauma_level": 2,
                "capabilities": ["trauma_center", "pediatric", "general_emergency"],
                "services": ["trauma", "pediatrics", "emergency"],
                "bed_count": 550,
                "ed_beds": 25,
                "icu_beds": 20,
                "occupied_beds": 400,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 25, "available_beds": 14},
                    {"ward": "TRAUMA", "type": "trauma_center", "total_beds": 10, "available_beds": 5},
                    {"ward": "ICU", "type": "pediatric", "total_beds": 10, "available_beds": 4},
                ],
            },
            {
                "name": "Aditya Birla Memorial Hospital, Chinchwad",
                "address": "Aditya Birla Hospital Marg, Thergaon, Pune",
                "location": "POINT(73.7747 18.6270)",
                "phone": "+91-20-3071-7500",
                "trauma_level": 2,
                "capabilities": ["cardiac_icu", "neurology", "general_emergency"],
                "services": ["cardiology", "neurology", "emergency"],
                "bed_count": 500,
                "ed_beds": 22,
                "icu_beds": 35,
                "occupied_beds": 320,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 22, "available_beds": 13},
                    {"ward": "ICU", "type": "cardiac_icu", "total_beds": 15, "available_beds": 7},
                    {"ward": "ICU", "type": "neurology", "total_beds": 10, "available_beds": 5},
                ],
            },
            {
                "name": "Deenanath Mangeshkar Hospital, Erandwane",
                "address": "Erandwane, Pune",
                "location": "POINT(73.8315 18.5036)",
                "phone": "+91-20-4015-1000",
                "trauma_level": 1,
                "capabilities": ["cardiac_icu", "trauma_center", "neurology", "general_emergency", "cath_lab"],
                "services": ["cardiology", "neurology", "trauma", "emergency"],
                "bed_count": 800,
                "ed_beds": 35,
                "icu_beds": 60,
                "occupied_beds": 550,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 35, "available_beds": 20},
                    {"ward": "ICU", "type": "cardiac_icu", "total_beds": 25, "available_beds": 12},
                    {"ward": "ICU", "type": "neurology", "total_beds": 15, "available_beds": 8},
                    {"ward": "TRAUMA", "type": "trauma_center", "total_beds": 12, "available_beds": 6},
                ],
            },
            {
                "name": "Sancheti Hospital, Shivajinagar",
                "address": "11/12 Thube Park, Shivajinagar, Pune",
                "location": "POINT(73.8458 18.5308)",
                "phone": "+91-20-2553-4500",
                "trauma_level": 2,
                "capabilities": ["trauma_center", "pediatric", "general_emergency"],
                "services": ["orthopedics", "trauma", "pediatrics", "emergency"],
                "bed_count": 200,
                "ed_beds": 15,
                "icu_beds": 12,
                "occupied_beds": 120,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 15, "available_beds": 9},
                    {"ward": "TRAUMA", "type": "trauma_center", "total_beds": 8, "available_beds": 4},
                    {"ward": "ICU", "type": "pediatric", "total_beds": 6, "available_beds": 3},
                ],
            },
            {
                "name": "Inlaks & Budhrani Hospital, Koregaon Park",
                "address": "7-9, Koregaon Park, Pune",
                "location": "POINT(73.8958 18.5362)",
                "phone": "+91-20-6609-3000",
                "trauma_level": 3,
                "capabilities": ["general_emergency", "pediatric"],
                "services": ["general", "pediatrics", "emergency"],
                "bed_count": 300,
                "ed_beds": 12,
                "icu_beds": 15,
                "occupied_beds": 180,
                "bed_groups": [
                    {"ward": "ED", "type": "general_emergency", "total_beds": 12, "available_beds": 7},
                    {"ward": "ICU", "type": "pediatric", "total_beds": 8, "available_beds": 4},
                ],
            },
        ]

        for h in hospitals:
            hospital_id = uuid.uuid4()
            await conn.execute(
                """INSERT INTO hospitals (id, name, address, location, phone, trauma_level,
                   capabilities, services, bed_count, ed_beds, icu_beds, occupied_beds,
                   bed_groups, diversion_status, created_at, created_by)
                   VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, 'normal', $14, NULL)""",
                hospital_id,
                h["name"],
                h["address"],
                h["location"].replace("POINT(", '{"type":"Point","coordinates":[').replace(" ", ",").replace(")", "]}"),
                h["phone"],
                h["trauma_level"],
                h["capabilities"],
                h["services"],
                h["bed_count"],
                h["ed_beds"],
                h["icu_beds"],
                h["occupied_beds"],
                json.dumps(h["bed_groups"]),
                now,
            )
            print(f"  Hospital: {h['name']}")

        print(f"Created {len(hospitals)} Pune hospitals")

        # ── Pune Ambulances ─────────────────────────────────────────────────
        ambulances = [
            {"vehicle_id": "PUN-AMB-001", "plate": "MH-12-AB-0001", "call_sign": "PUNE-MEDIC-1", "base_station": "Shivajinagar", "location": "POINT(73.8458 18.5308)", "capabilities": ["ALS", "BLS", "monitor", "defibrillator"]},
            {"vehicle_id": "PUN-AMB-002", "plate": "MH-12-AB-0002", "call_sign": "PUNE-MEDIC-2", "base_station": "Shivajinagar", "location": "POINT(73.8400 18.5250)", "capabilities": ["ALS", "BLS", "monitor"]},
            {"vehicle_id": "PUN-AMB-003", "plate": "MH-12-AB-0003", "call_sign": "PUNE-MEDIC-3", "base_station": "Deccan", "location": "POINT(73.8456 18.5133)", "capabilities": ["ALS", "BLS", "monitor", "ventilator"]},
            {"vehicle_id": "PUN-AMB-004", "plate": "MH-12-AB-0004", "call_sign": "PUNE-MEDIC-4", "base_station": "Deccan", "location": "POINT(73.8380 18.5100)", "capabilities": ["BLS", "stretcher", "o2"]},
            {"vehicle_id": "PUN-AMB-005", "plate": "MH-12-AB-0005", "call_sign": "PUNE-MEDIC-5", "base_station": "Baner", "location": "POINT(73.7898 18.5590)", "capabilities": ["ALS", "BLS", "monitor", "defibrillator"]},
            {"vehicle_id": "PUN-AMB-006", "plate": "MH-12-AB-0006", "call_sign": "PUNE-MEDIC-6", "base_station": "Baner", "location": "POINT(73.7950 18.5620)", "capabilities": ["BLS", "stretcher"]},
            {"vehicle_id": "PUN-AMB-007", "plate": "MH-12-AB-0007", "call_sign": "PUNE-MEDIC-7", "base_station": "Koregaon Park", "location": "POINT(73.8958 18.5362)", "capabilities": ["ALS", "BLS", "monitor", "ventilator", "iv_pump"]},
            {"vehicle_id": "PUN-AMB-008", "plate": "MH-12-AB-0008", "call_sign": "PUNE-MEDIC-8", "base_station": "Koregaon Park", "location": "POINT(73.8900 18.5320)", "capabilities": ["BLS", "stretcher", "o2"]},
            {"vehicle_id": "PUN-AMB-009", "plate": "MH-12-AB-0009", "call_sign": "PUNE-MEDIC-9", "base_station": "Hadapsar", "location": "POINT(73.9450 18.5089)", "capabilities": ["ALS", "BLS", "monitor", "defibrillator"]},
            {"vehicle_id": "PUN-AMB-010", "plate": "MH-12-AB-0010", "call_sign": "PUNE-MEDIC-10", "base_station": "Hadapsar", "location": "POINT(73.9400 18.5050)", "capabilities": ["BLS", "stretcher"]},
            {"vehicle_id": "PUN-AMB-011", "plate": "MH-12-AB-0011", "call_sign": "PUNE-MEDIC-11", "base_station": "Kothrud", "location": "POINT(73.8077 18.5074)", "capabilities": ["ALS", "BLS", "monitor", "ventilator"]},
            {"vehicle_id": "PUN-AMB-012", "plate": "MH-12-AB-0012", "call_sign": "PUNE-MEDIC-12", "base_station": "Kothrud", "location": "POINT(73.8120 18.5040)", "capabilities": ["BLS", "stretcher", "o2"]},
            {"vehicle_id": "PUN-AMB-013", "plate": "MH-12-AB-0013", "call_sign": "PUNE-MEDIC-13", "base_station": "Viman Nagar", "location": "POINT(73.9143 18.5679)", "capabilities": ["ALS", "BLS", "monitor", "defibrillator"]},
            {"vehicle_id": "PUN-AMB-014", "plate": "MH-12-AB-0014", "call_sign": "PUNE-MEDIC-14", "base_station": "Viman Nagar", "location": "POINT(73.9180 18.5640)", "capabilities": ["BLS", "stretcher"]},
            {"vehicle_id": "PUN-AMB-015", "plate": "MH-12-AB-0015", "call_sign": "PUNE-MEDIC-15", "base_station": "Wanowrie", "location": "POINT(73.8808 18.5089)", "capabilities": ["ALS", "BLS", "monitor", "ventilator", "iv_pump"]},
            {"vehicle_id": "PUN-AMB-016", "plate": "MH-12-AB-0016", "call_sign": "PUNE-MEDIC-16", "base_station": "Erandwane", "location": "POINT(73.8315 18.5036)", "capabilities": ["ALS", "BLS", "monitor", "defibrillator"]},
            {"vehicle_id": "PUN-AMB-017", "plate": "MH-12-AB-0017", "call_sign": "PUNE-MEDIC-17", "base_station": "Ghorpadi", "location": "POINT(73.8890 18.5070)", "capabilities": ["BLS", "stretcher", "o2"]},
            {"vehicle_id": "PUN-AMB-018", "plate": "MH-12-AB-0018", "call_sign": "PUNE-MEDIC-18", "base_station": "Swargate", "location": "POINT(73.8626 18.5018)", "capabilities": ["ALS", "BLS", "monitor", "ventilator"]},
        ]

        for a in ambulances:
            amb_id = uuid.uuid4()
            lng, lat = a["location"].replace("POINT(", "").replace(")", "").split()
            location_json = f'{{"type":"Point","coordinates":[{lng},{lat}]}}'
            await conn.execute(
                """INSERT INTO ambulances (id, vehicle_id, plate, call_sign, base_station, status,
                   location, location_updated_at, capabilities, gps_device_id, max_crew,
                   is_active, created_at, created_by)
                   VALUES ($1, $2, $3, $4, $5, 'available', $6::jsonb, $7, $8, $9, 2, true, $10, NULL)""",
                amb_id,
                a["vehicle_id"],
                a["plate"],
                a["call_sign"],
                a["base_station"],
                location_json,
                now,
                a["capabilities"],
                a["vehicle_id"].replace("PUN-AMB-", "GPS-"),
                now,
            )
            print(f"  Ambulance: {a['call_sign']} @ {a['base_station']}")

        print(f"Created {len(ambulances)} Pune ambulances")

    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(seed())