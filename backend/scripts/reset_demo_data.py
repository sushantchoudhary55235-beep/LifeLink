#!/usr/bin/env python
"""Reset demo data: restore ambulances to seeded coordinates and status='available', clear test dispatches/requests."""
import asyncio
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

DB_HOST = os.getenv("DB_HOST", "db.dsxxwfnqohevmdelpwdq.supabase.co")
DB_PORT = int(os.getenv("DB_PORT", "5432"))
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD", "Sushant@27DEC")
DB_NAME = os.getenv("DB_NAME", "postgres")

# Seeded ambulance data (same as seed_pune_data.py)
SEEDED_AMBULANCES = [
    {"vehicle_id": "PUN-AMB-001", "call_sign": "PUNE-MEDIC-1", "base_station": "Shivajinagar", "location": "POINT(73.8458 18.5308)"},
    {"vehicle_id": "PUN-AMB-002", "call_sign": "PUNE-MEDIC-2", "base_station": "Shivajinagar", "location": "POINT(73.8400 18.5250)"},
    {"vehicle_id": "PUN-AMB-003", "call_sign": "PUNE-MEDIC-3", "base_station": "Deccan", "location": "POINT(73.8456 18.5133)"},
    {"vehicle_id": "PUN-AMB-004", "call_sign": "PUNE-MEDIC-4", "base_station": "Deccan", "location": "POINT(73.8380 18.5100)"},
    {"vehicle_id": "PUN-AMB-005", "call_sign": "PUNE-MEDIC-5", "base_station": "Baner", "location": "POINT(73.7898 18.5590)"},
    {"vehicle_id": "PUN-AMB-006", "call_sign": "PUNE-MEDIC-6", "base_station": "Baner", "location": "POINT(73.7950 18.5620)"},
    {"vehicle_id": "PUN-AMB-007", "call_sign": "PUNE-MEDIC-7", "base_station": "Koregaon Park", "location": "POINT(73.8958 18.5362)"},
    {"vehicle_id": "PUN-AMB-008", "call_sign": "PUNE-MEDIC-8", "base_station": "Koregaon Park", "location": "POINT(73.8900 18.5320)"},
    {"vehicle_id": "PUN-AMB-009", "call_sign": "PUNE-MEDIC-9", "base_station": "Hadapsar", "location": "POINT(73.9450 18.5089)"},
    {"vehicle_id": "PUN-AMB-010", "call_sign": "PUNE-MEDIC-10", "base_station": "Hadapsar", "location": "POINT(73.9400 18.5050)"},
    {"vehicle_id": "PUN-AMB-011", "call_sign": "PUNE-MEDIC-11", "base_station": "Kothrud", "location": "POINT(73.8077 18.5074)"},
    {"vehicle_id": "PUN-AMB-012", "call_sign": "PUNE-MEDIC-12", "base_station": "Kothrud", "location": "POINT(73.8120 18.5040)"},
    {"vehicle_id": "PUN-AMB-013", "call_sign": "PUNE-MEDIC-13", "base_station": "Viman Nagar", "location": "POINT(73.9143 18.5679)"},
    {"vehicle_id": "PUN-AMB-014", "call_sign": "PUNE-MEDIC-14", "base_station": "Viman Nagar", "location": "POINT(73.9180 18.5640)"},
    {"vehicle_id": "PUN-AMB-015", "call_sign": "PUNE-MEDIC-15", "base_station": "Wanowrie", "location": "POINT(73.8808 18.5089)"},
    {"vehicle_id": "PUN-AMB-016", "call_sign": "PUNE-MEDIC-16", "base_station": "Erandwane", "location": "POINT(73.8315 18.5036)"},
    {"vehicle_id": "PUN-AMB-017", "call_sign": "PUNE-MEDIC-17", "base_station": "Ghorpadi", "location": "POINT(73.8890 18.5070)"},
    {"vehicle_id": "PUN-AMB-018", "call_sign": "PUNE-MEDIC-18", "base_station": "Swargate", "location": "POINT(73.8626 18.5018)"},
]


async def reset():
    import asyncpg

    conn = await asyncpg.connect(host=DB_HOST, port=DB_PORT, user=DB_USER, password=DB_PASSWORD, database=DB_NAME)
    try:
        now = datetime.now(timezone.utc)

        # Reset all ambulances to seeded coordinates and status='available'
        for a in SEEDED_AMBULANCES:
            lng_str, lat_str = a["location"].replace("POINT(", "").replace(")", "").split()
            lng, lat = float(lng_str), float(lat_str)
            location_json = f'{{"type":"Point","coordinates":[{lng},{lat}]}}'
            await conn.execute(
                """UPDATE ambulances
                   SET vehicle_id = $1,
                       call_sign = $2,
                       base_station = $3,
                       status = 'available',
                       location = $4::jsonb,
                       location_updated_at = $5,
                       is_active = true
                 WHERE vehicle_id = $6""",
                a["vehicle_id"],
                a["call_sign"],
                a["base_station"],
                location_json,
                now,
                a["vehicle_id"],
            )
            print(f"Reset ambulance: {a['call_sign']} to {a['base_station']}")

        # Clear test dispatches (requests with status assigned/enroute that are demo data)
        await conn.execute(
            """DELETE FROM dispatches WHERE created_at < NOW() - INTERVAL '1 day'"""
        )
        print("Cleared old test dispatches")

        # Clear test dispatches
        await conn.execute("DELETE FROM dispatches")
        print("Cleared all dispatches")

        # Clear test emergency requests
        await conn.execute("DELETE FROM emergency_requests")
        print("Cleared all emergency requests")

        print("Demo data reset complete - all 18 Pune ambulances at seeded coords, status='available'")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(reset())