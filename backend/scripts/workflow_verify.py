"""Run one complete synthetic emergency workflow through HTTP API and check DB."""
import asyncio, json, os, sys
from datetime import UTC, datetime

import httpx

BASE = "http://localhost:8000"
IDS = json.load(open("verify_ids.json", encoding="utf-8"))


def show(label, resp):
    body = None
    try:
        body = resp.json()
    except Exception:
        body = resp.text[:300]
    print(f"[{label}] {resp.status_code} {json.dumps(body)[:500] if not isinstance(body, str) else body}")
    return body


async def main():
    async with httpx.AsyncClient(base_url=BASE, timeout=30) as c:
        # 1. Register + login patient (new user for this test)
        email = f"workflow_patient_{datetime.now(UTC).strftime('%H%M%S')}@example.com"
        r = await c.post("/api/v1/auth/register", json={
            "email": email, "password": "Password123!", "first_name": "Flow", "last_name": "Patient"
        })
        reg = show("register", r)
        assert r.status_code in (200, 201), r.text
        patient_token = reg["access_token"]

        r = await c.post("/api/v1/auth/login", json={"email": email, "password": "Password123!"})
        login = show("login", r)
        assert r.status_code == 200
        patient_token = login["access_token"]
        patient_headers = {"Authorization": f"Bearer {patient_token}"}

        # Dispatcher login
        r = await c.post("/api/v1/auth/login", json={"email": IDS["dispatcher_email"], "password": "Password123!"})
        dlogin = show("dispatcher login", r)
        assert r.status_code == 200
        disp_headers = {"Authorization": f"Bearer {dlogin['access_token']}"}

        # Driver login
        r = await c.post("/api/v1/auth/login", json={"email": IDS["driver_email"], "password": "Password123!"})
        drlogin = show("driver login", r)
        assert r.status_code == 200
        driver_headers = {"Authorization": f"Bearer {drlogin['access_token']}"}

        # Hospital login
        r = await c.post("/api/v1/auth/login", json={"email": IDS["hospital_email"], "password": "Password123!"})
        hlogin = show("hospital login", r)
        assert r.status_code == 200
        hosp_headers = {"Authorization": f"Bearer {hlogin['access_token']}"}

        # 2. Patient creates emergency request
        r = await c.post("/api/v1/emergency-requests", headers=patient_headers, json={
            "priority": "urgent",
            "location_lng": -73.9857,
            "location_lat": 40.7484,
            "address_text": "Workflow Test Address",
            "chief_complaint": "Chest pain",
        })
        req = show("create request", r)
        assert r.status_code == 201, r.text
        req_id = req["id"]

        # 3. Dispatcher queue
        r = await c.get("/api/v1/emergency-requests", headers=disp_headers)
        queue = show("dispatcher queue", r)
        assert r.status_code == 200
        assert any(x["id"] == req_id for x in queue)

        # 4. Recommendations
        r = await c.get(f"/api/v1/dispatch/requests/{req_id}/recommendations", headers=disp_headers)
        recs = show("recommendations", r)
        assert r.status_code == 200

        # 5. Assign ambulance
        r = await c.post("/api/v1/dispatch/assign", headers=disp_headers, json={
            "request_id": req_id,
            "ambulance_id": IDS["ambulance_id"],
            "hospital_id": IDS["hospital_id"],
        })
        assign = show("assign", r)
        assert r.status_code == 201, r.text
        dispatch_id = assign["id"]

        # 6. Driver assignments + accept
        r = await c.get("/api/v1/driver/assignments", headers=driver_headers)
        assignments = show("driver assignments", r)
        assert r.status_code == 200
        assert any(a["request_id"] == req_id for a in assignments)

        r = await c.post(f"/api/v1/driver/assignments/{req_id}/accept", headers=driver_headers)
        accept = show("driver accept", r)
        assert r.status_code == 200, r.text

        # 7. Status transitions
        for status in ["on_scene", "transporting", "at_hospital"]:
            r = await c.post(f"/api/v1/driver/assignments/{req_id}/status",
                             headers=driver_headers, json={"status": status})
            show(f"driver status -> {status}", r)
            assert r.status_code == 200, r.text

        # 8. GPS location persistence - check ambulance record
        await asyncio.sleep(2)
        r = await c.get(f"/api/v1/ambulances/{IDS['ambulance_id']}")
        amb = show("ambulance location", r)

        # 9. Hospital incoming
        r = await c.post(f"/api/v1/hospitals/{IDS['hospital_id']}/incoming/{dispatch_id}/acknowledge",
                         headers=hosp_headers)
        ack = show("hospital acknowledge", r)
        assert r.status_code == 200, r.text

        r = await c.post(f"/api/v1/hospitals/{IDS['hospital_id']}/incoming/{dispatch_id}/readiness",
                         headers=hosp_headers, json={"status": "ready"})
        ready = show("hospital ready", r)
        assert r.status_code == 200, r.text

        r = await c.get(f"/api/v1/hospitals/{IDS['hospital_id']}/incoming", headers=hosp_headers)
        incoming = show("hospital incoming list", r)
        assert r.status_code == 200

        # 10. Handover
        r = await c.post(f"/api/v1/hospitals/{IDS['hospital_id']}/handover/{dispatch_id}/complete",
                         headers=hosp_headers, json={"notes": "Workflow handover"})
        handover = show("handover complete", r)
        assert r.status_code == 200, r.text

        # Verify request closed
        r = await c.get(f"/api/v1/emergency-requests/{req_id}", headers=disp_headers)
        final_req = show("final request", r)
        assert final_req["status"] == "closed"

        print("\nWORKFLOW RESULT: req_id=%s dispatch_id=%s final_status=%s" % (req_id, dispatch_id, final_req["status"]))
        with open("verify_workflow_result.json", "w") as f:
            json.dump({"request_id": req_id, "dispatch_id": dispatch_id,
                       "patient_email": email, "final_status": final_req["status"]}, f, indent=2)


if __name__ == "__main__":
    asyncio.run(main())
