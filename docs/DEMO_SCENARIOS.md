# LifeLink — Demo Scenarios & Test Data

> **Document Status:** Live  
> **Last Updated:** 2026-12-15  
> **Author:** Product Manager + QA Engineer  
> **Purpose:** Define deterministic demo scenarios for consistent, repeatable demonstrations  
**Reference:** DEMO_PLAN.md for presentation flow  

---

## 1. Demo Environment Requirements

| Requirement | Specification |
|-------------|---------------|
| **Data Reset** | Automated script between runs (`scripts/reset_demo_data.py`) |
| **Deterministic** | Same scenario produces same results every time |
| **Isolated** | Demo data separate from development/test data |
| **Fast Reset** | <30 seconds between demo runs |
| **Multi-Device** | Works across laptop, tablet, phone simultaneously |

---

## 2. Scenario 1: "Urban Cardiac" (Primary — 3 min)

### 2.1 Narrative
> *"Maria Gonzalez, 67, lives alone in downtown. She's managing heart failure and diabetes. Today she's experiencing crushing chest pain and shortness of breath. She uses LifeLink to call for help."*

### 2.2 Pre-Seeded Data

#### Hospitals
| Hospital | Trauma Level | Specialties | Bed Availability (ED/Trauma/ICU/Cardiac) | Location |
|----------|--------------|-------------|------------------------------------------|----------|
| **Metro General** | Level 1 | TRAUMA, STEMI, STROKE, CATH_LAB, HELIPAD | 12 / 3 / 5 / 8 | [-74.0100, 40.7200] |
| **City Medical Center** | Level 2 | STEMI, STROKE, ICU | 8 / 2 / 4 / 4 | [-74.0050, 40.7150] |
| **Community Hospital North** | Level 3 | ED, ICU | 15 / 0 / 6 / 0 | [-73.9900, 40.7300] |

#### Ambulances
| Call Sign | Capabilities | Status | Location | Crew |
|-----------|--------------|--------|----------|------|
| **MEDIC-12** | ALS, ICU | AVAILABLE | [-74.0050, 40.7130] | Marcus Chen (Paramedic) + Driver |
| **MEDIC-7** | ALS, PEDS | AVAILABLE | [-74.0120, 40.7180] | Sarah Johnson (Paramedic) + EMT |
| **MEDIC-3** | BLS | AVAILABLE | [-74.0080, 40.7100] | James Wilson (EMT) + Driver |
| **MEDIC-1** | ALS | ENROUTE_SCENE | [-74.0150, 40.7250] | (On other call) |

#### Dispatchers
- **Alex Rivera** (alex@metro911.demo) — Senior Dispatcher

#### Hospital Staff
- **Priya Sharma** (priya@metrogen.demo) — Charge Nurse, Metro General

### 2.3 Expected Flow

| Step | Time | Action | System Response |
|------|------|--------|-----------------|
| 1 | 0:00 | Citizen opens `/emergency`, GPS auto-fills to [-74.0060, 40.7128] | Location captured |
| 2 | 0:10 | Answers triage: "Chest pain?" YES → "Trouble breathing?" YES → "Conscious?" YES | Priority → **CRITICAL** |
| 3 | 0:20 | Enters: Name "Maria G.", Age 67, Female, Conditions: CHF, DM2, Meds: Furosemide, Metformin | Request submitted |
| 4 | 0:25 | Gets tracking URL: `/track/req-uuid-1` | Request ID generated |
| 5 | 0:30 | **Dispatcher** sees request at top of queue (red, wait time 0s) | Real-time WebSocket |
| 6 | 0:35 | AI recommends: **MEDIC-12 (ALS, 2 min)** → **Metro General (Level 1, Cath Lab, 4 min)** | Score: 0.95 |
| 7 | 0:40 | Dispatcher clicks "Accept AI" | Dispatch created |
| 8 | 0:45 | **EMT (Marcus)** gets full-screen alert: "67F, chest pain, CHF, Metro General, ETA 6 min" | Sound + vibration |
| 9 | 0:50 | EMT taps "ACKNOWLEDGE" → Status: ENROUTE_SCENE | Broadcast to all |
| 10 | 1:00 | **Hospital (Priya)** sees incoming: "67F, chest pain, ETA 4 min, ALS" → Trauma Bay 1 green | Audible alert |
| 11 | 1:10 | Nurse taps "READY" → Bed auto-reserved | Broadcast to dispatcher |
| 12 | 1:30 | EMT arrives scene → taps "ON SCENE" → Vitals: BP 180/100, HR 110, SpO2 92% | Sync to hospital |
| 13 | 2:00 | EMT loads patient → taps "TRANSPORTING" | ETA updates |
| 14 | 2:30 | Arrives hospital → EMT taps "AT HOSPITAL" | Door time recorded |
| 15 | 2:45 | Nurse taps "PATIENT RECEIVED" → Handoff complete | Request CLOSED |
| 16 | 3:00 | **Dispatcher** sees: Response 6:23, Door-to-balloon 42 min (simulated) | Analytics captured |

### 2.4 Key Demo Moments
- **0:35** AI reasoning chips: "ALS match", "Cath lab available", "3 min closer"
- **0:45** EMT alert with patient summary before arrival
- **1:10** Hospital readiness with one click
- **2:45** Structured handoff with timestamps

---

## 3. Scenario 2: "Pediatric Trauma" (Backup — 2 min)

### 3.1 Narrative
> *"7-year-old boy fell from playground equipment. Possible femur fracture. Needs pediatric trauma center."*

### 3.2 Pre-Seeded Data

#### Additional Hospital
| Hospital | Trauma Level | Specialties | Bed Availability (ED/Peds/PICU) | Location |
|----------|--------------|-------------|--------------------------------|----------|
| **Children's Hospital** | Level 1 Peds | TRAUMA, PEDS, PICU, NICU, BURN | 10 / 4 / 3 | [-73.9800, 40.7400] |

#### Additional Ambulance
| Call Sign | Capabilities | Status | Location |
|-----------|--------------|--------|----------|
| **MEDIC-9** | ALS, PEDS, NEONATAL | AVAILABLE | [-73.9850, 40.7350] |

### 3.3 Expected Flow
1. Citizen submits: Location near park, "Fall from height", "Leg deformity", Age 7
2. AI triage → **URGENT** (pediatric trauma)
3. AI recommends: **MEDIC-9 (ALS+PEDS, 3 min)** → **Children's Hospital (Level 1 Peds, PICU open)**
4. Shows capability matching: PEDS/NEONATAL required → MEDIC-9 has both
5. Hospital prep: PICU team alerted, orthopedics on standby

### 3.4 Demo Value
- Specialty routing (pediatric)
- Capability-based matching
- Hospital specialty routing

---

## 4. Scenario 3: "Hospital Divert" (Edge Case — 1 min)

### 4.1 Trigger
During Scenario 1, after dispatch assigned but before arrival.

### 4.2 Action
1. **Hospital Nurse (Priya)** clicks "DIVERT" on incoming patient
2. Reason: "Cath lab team in STEMI, no capacity"
3. System: **Real-time re-optimization triggered**

### 4.3 Expected Response
- Dispatcher sees: "⚠ Hospital Diverted — Re-optimizing..."
- AI re-scores: **MEDIC-12** → **City Medical Center (Level 2, Cath lab available, 6 min)**
- Dispatcher notification: "Recommendation updated for Request #req-uuid-1"
- EMT navigation updates to new destination
- Hospital dashboard: Divert badge on Metro General

### 4.4 Demo Value
- System adapts to real-world changes
- No manual phone calls needed
- Transparent to all stakeholders

---

## 5. Scenario 4: "Dispatcher Override" (Edge Case — 1 min)

### 5.1 Trigger
During Scenario 1, at AI recommendation step.

### 5.2 Action
1. Dispatcher sees AI recommendation: MEDIC-12 (2 min) → Metro General
2. Dispatcher clicks "Override"
3. Selects: **MEDIC-3 (BLS, 1 min)** → **City Medical Center**
4. Reason: "Local knowledge: Construction on Main St, MEDIC-3 knows shortcut"

### 5.3 Expected Response
- Override logged: `override_reason="Local Knowledge"`, `override_note="Construction on Main St"`
- Dispatch created with chosen ambulance
- AI recommendation snapshot saved for learning
- No penalty — "AI recommends, human decides"

### 5.4 Demo Value
- Human authority preserved
- Override captured for ML training
- Local knowledge valued

---

## 6. Scenario 5: "Surge Activation" (Edge Case — 1 min)

### 6.1 Trigger
Dispatcher clicks "SURGE MODE" (protected: confirmation modal)

### 6.2 Effects Demonstrated
- Banner: "🔴 SURGE MODE ACTIVE" on all dashboards
- Queue: Auto-assign nearest available (bypass AI)
- Hospitals: Broadcast "SURGE ACTIVE — Prepare for volume"
- EMTs: Push notification "SURGE: Prioritize critical only"
- Mutual aid: Mock request sent to neighboring jurisdiction

### 6.3 Demo Value
- Crisis management capability
- System-wide coordination
- Graceful degradation

---

## 7. Demo Data Seed Script

```python
# database/seeds/demo_scenario_urban_cardiac.py
"""
Deterministic seed for 'Urban Cardiac' demo scenario.
Run: python -m database.seeds.demo_scenario_urban_cardiac
"""

async def seed_urban_cardiac(session: AsyncSession):
    # 1. Hospitals
    metro_general = Hospital(
        id=UUID("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
        name="Metro General Hospital",
        location=WKTElement("POINT(-74.0100 40.7200)", srid=4326),
        trauma_level=1,
        specialties=["TRAUMA", "STEMI", "STROKE", "CATH_LAB", "HELIPAD"],
        capabilities=["TRAUMA", "STEMI", "STROKE", "CATH_LAB", "HELIPAD", "ECMO"],
        ed_beds_total=40, ed_beds_available=12,
        trauma_beds_total=8, trauma_beds_available=3,
        icu_beds_total=20, icu_beds_available=5,
        cardiac_beds_total=12, cardiac_beds_available=8,
        # ... other fields
    )
    
    # 2. Ambulances
    medic_12 = Ambulance(
        id=UUID("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"),
        vehicle_id="AMB-0012",
        call_sign="MEDIC-12",
        capabilities=["ALS", "ICU"],
        status="AVAILABLE",
        location=WKTElement("POINT(-74.0050 40.7130)", srid=4326),
        # ... other fields
    )
    
    # 3. Users (dispatcher, EMT, hospital staff)
    # 4. Crew assignments
    # 5. Hospital bed details (normalized)
    
    session.add_all([...])
    await session.commit()
```

---

## 8. Demo Reset Checklist

Between each demo run:

- [ ] Run `scripts/reset_demo_data.py`
- [ ] Verify all 4 dashboards load clean
- [ ] Verify WebSocket connections establish
- [ ] Verify no stale data in queues
- [ ] Verify ambulance positions reset
- [ ] Verify hospital bed counts reset
- [ ] Verify no pending notifications
- [ ] Clear browser cache/cookies (or use incognito)
- [ ] Test ngrok tunnels active

---

## 9. Demo Accounts Quick Reference

| Role | Email | Password | Device | URL |
|------|-------|----------|--------|-----|
| **Dispatcher (Alex)** | alex@metro911.demo | DemoPass123! | Laptop (Main) | `/dispatch` |
| **EMT - Medic 12 (Marcus)** | marcus@medic12.demo | DemoPass123! | Tablet | `/emt` |
| **Hospital - Metro General (Priya)** | priya@metrogen.demo | DemoPass123! | 2nd Monitor | `/hospital` |
| **Citizen (Maria)** | — | — | Phone | `/emergency` → `/track/{id}` |
| **Admin** | admin@lifelink.demo | DemoPass123! | — | `/admin` |

---

## 10. Demo Script Cheat Sheet (Presenter)

```
[0:00] "Meet Maria..." → Open phone → /emergency
[0:15] GPS → 3 questions → Submit → Show tracking URL
[0:30] Switch to Dispatcher dashboard → "Watch the queue..."
[0:35] "AI recommends..." → Point out reasoning chips
[0:40] Click Accept → "One click dispatch"
[0:45] Switch to EMT tablet → "Marcus gets full alert..."
[0:50] Acknowledge → Status bar
[1:00] Switch to Hospital → "Priya sees incoming..."
[1:10] Click Ready → "Bed reserved, team briefed"
[1:30] EMT On Scene → Vitals entry
[2:00] Transporting → Live ETA
[2:30] At Hospital → Door time
[2:45] Patient Received → Handoff complete
[3:00] Dispatcher analytics → "6:23 response, 42 min door-to-balloon"
[3:00] "This is LifeLink. Thank you."
```

---

## 11. Edge Case Demo Cheats

| Edge Case | Trigger | Key Message |
|-----------|---------|-------------|
| **Hospital Divert** | Nurse clicks DIVERT during transport | "System adapts in real-time — no phone calls" |
| **Dispatcher Override** | Click OVERRIDE at recommendation | "Human authority preserved — every override teaches AI" |
| **Surge Mode** | Click SURGE toggle | "Crisis coordination — system-wide awareness" |
| **Offline EMT** | Toggle airplane mode on tablet | "Works in tunnels — queues changes, syncs on reconnect" |

---

*All scenarios deterministic. Reset between runs. Backup video recorded for each.*