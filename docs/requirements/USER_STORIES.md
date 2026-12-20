# LifeLink — User Stories (Complete Catalog)

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Format:** INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable)  
> **Source:** PRD Section 5, Personas  
> **Tracking:** Each story maps to `docs/PROJECT_TRACKER.md` tasks  

---

## 1. Story Index by Epic

| Epic | Stories | Points (Est.) | Phase |
|------|---------|---------------|-------|
| Emergency Request Management | 7 | 21 | 2, 4 |
| Ambulance Fleet Management | 5 | 18 | 5 |
| Hospital Integration | 5 | 15 | 6 |
| Dispatch Engine | 4 | 21 | 7 |
| Notifications & Communication | 5 | 13 | 13 |
| Dispatcher Dashboard | 4 | 20 | 9 |
| EMT Mobile Interface | 4 | 16 | 8 |
| Patient/Citizen Experience | 3 | 11 | 10 |
| **Total** | **37** | **135** | — |

---

## 2. Detailed Stories

### Epic 1: Emergency Request Management

#### US-ER-01: Submit Emergency Request (Citizen)
**As a** person experiencing or witnessing an emergency  
**I want to** submit a request for help quickly  
**So that** emergency services are alerted with my location and situation  

**Acceptance Criteria:**
- [ ] Accessible at `/emergency` (no auth required)
- [ ] Step 1: Location (map pick + GPS button + address search)
- [ ] Step 2: Priority via 3 simple questions (breathing? conscious? bleeding?)
- [ ] Step 3: Patient basics (name, age, gender, medical conditions, medications)
- [ ] Step 4: Contact info (caller name, phone, relationship)
- [ ] Step 5: Confirmation screen with reference number
- [ ] Auto-submits on Step 5; shows tracking URL
- [ ] Works on mobile (320px) and desktop
- [ ] Submits in <60 seconds for typical user

**Priority:** P0 | **Points:** 5 | **Phase:** 4, 10

---

#### US-ER-02: View Request Queue (Dispatcher)
**As a** dispatcher  
**I want to** see all pending requests in a real-time prioritized queue  
**So that** I can quickly identify and act on the most critical cases  

**Acceptance Criteria:**
- [ ] Queue at `/dispatch/queue` (auth: DISPATCHER)
- [ ] Columns: Priority (color), Type, Location, Wait Time, Patient Age, Status
- [ ] Sortable by priority, wait time, location
- [ ] Real-time updates via WebSocket (<500ms)
- [ ] Visual indicators: 🔴 Critical (≤8min target), 🟠 Urgent (≤15min), 🟡 Standard, 🟢 Low
- [ ] Row click → detail drawer with full info
- [ ] Keyboard navigation: ↑/↓ select, Enter open, `N` new request
- [ ] Filter by status, priority, zone

**Priority:** P0 | **Points:** 3 | **Phase:** 4, 9

---

#### US-ER-03: Manual Ambulance Assignment (Dispatcher)
**As a** dispatcher  
**I want to** manually assign an ambulance to a request  
**So that** I retain full authority over dispatch decisions  

**Acceptance Criteria:**
- [ ] From queue or detail: "Assign" button
- [ ] Modal shows available ambulances with: ID, status, location, ETA, capabilities, crew
- [ ] Filter: capability match, distance, status
- [ ] Click ambulance → confirm modal with summary
- [ ] Confirmation triggers: dispatch record, ambulance status update, hospital notification, EMT alert
- [ ] Override reason captured if AI recommendation exists
- [ ] Audit log: dispatcher_id, request_id, ambulance_id, reason, timestamp

**Priority:** P0 | **Points:** 3 | **Phase:** 7, 9

---

#### US-ER-04: AI Dispatch Recommendation
**As a** dispatcher  
**I want to** see an AI-recommended ambulance-hospital pair with reasoning  
**So that** I can make faster, better-informed decisions  

**Acceptance Criteria:**
- [ ] Auto-generated when request enters queue (P0/P1)
- [ ] Shows: Recommended ambulance, ETA to scene, Recommended hospital, ETA to hospital, Total time
- [ ] Reasoning chips: "ALS match", "Trauma center", "3 min closer", "Bed available"
- [ ] "Accept" button → auto-fills assignment modal
- [ ] "Dismiss" → logs dismissal reason for model training
- [ ] Computation <2s for 50 ambulances / 20 hospitals
- [ ] Falls back gracefully if engine unavailable

**Priority:** P0 | **Points:** 8 | **Phase:** 7, 11

---

#### US-ER-05: Request Lifecycle Tracking
**As a** dispatcher / EMT / hospital / patient  
**I want to** see the current status and history of a request  
**So that** I know exactly where things stand  

**Acceptance Criteria:**
- [ ] Statuses: `PENDING` → `ASSIGNED` → `ENROUTE_SCENE` → `ON_SCENE` → `TRANSPORTING` → `AT_HOSPITAL` → `CLOSED`
- [ ] Each transition: timestamp, actor, note (optional)
- [ ] Timeline view in detail drawer
- [ ] Real-time updates to all stakeholders
- [ ] Patient view: simplified (Help coming → En route → At hospital)
- [ ] Cannot skip statuses (enforced by API)

**Priority:** P0 | **Points:** 3 | **Phase:** 4, 7, 8, 9, 10

---

#### US-ER-06: Request Cancellation
**As a** dispatcher  
**I want to** cancel a request with a reason  
**So that** resources are freed and audit trail is maintained  

**Acceptance Criteria:**
- [ ] "Cancel" button on request detail (dispatcher only)
- [ ] Required reason dropdown: `Duplicate`, `False Alarm`, `Patient Refused`, `Handled by Other`, `Other`
- [ ] Free text for "Other"
- [ ] Releases ambulance if assigned
- [ ] Notifies hospital if notified
- [ ] Status → `CANCELLED` with reason, timestamp, actor

**Priority:** P1 | **Points:** 2 | **Phase:** 4

---

#### US-ER-07: Duplicate Request Detection
**As a** dispatcher  
**I want to** be alerted to potential duplicate requests  
**So that** I don't dispatch multiple units to the same incident  

**Acceptance Criteria:**
- [ ] On new request: check existing `PENDING`/`ASSIGNED` within 500m and 5 min
- [ ] Flag badge on queue: "⚠ Possible duplicate"
- [ ] Detail shows: "Similar to Request #12345 (200m, 2 min ago)"
- [ ] Actions: "Merge" (link as same incident), "Dismiss" (different incidents)
- [ ] Merged requests share dispatch, single ambulance

**Priority:** P1 | **Points:** 2 | **Phase:** 4

---

### Epic 2: Ambulance Fleet Management

#### US-AM-01: Ambulance Registry
**As a** system admin  
**I want to** manage ambulance records with capabilities  
**So that** dispatch matches the right unit to the need  

**Acceptance Criteria:**
- [ ] CRUD at `/admin/ambulances` (auth: ADMIN)
- [ ] Fields: Vehicle ID, Plate, Call Sign, Base Station, Capabilities[], Status, GPS Device ID
- [ ] Capabilities: `BLS`, `ALS`, `ICU`, `NEONATAL`, `BARIATRIC`, `HAZMAT`, `COMMAND`
- [ ] Status: `AVAILABLE`, `ASSIGNED`, `ENROUTE`, `ON_SCENE`, `TRANSPORTING`, `AT_HOSPITAL`, `RETURNING`, `MAINTENANCE`, `OUT_OF_SERVICE`
- [ ] Validation: unique vehicle_id, plate

**Priority:** P0 | **Points:** 3 | **Phase:** 2, 5

---

#### US-AM-02: Real-Time Location Tracking
**As a** dispatcher  
**I want to** see all ambulances on a map with live locations  
**So that** I understand resource distribution at a glance  

**Acceptance Criteria:**
- [ ] Map layer in dispatcher dashboard
- [ ] Markers: color by status, icon by capability
- [ ] Update frequency: 5 seconds (simulated)
- [ ] Click marker → tooltip: call sign, status, crew, current assignment
- [ ] Trail: last 5 positions (fade)
- [ ] Cluster at zoom <12
- [ ] Filter by status, capability, zone

**Priority:** P0 | **Points:** 5 | **Phase:** 5, 9

---

#### US-AM-03: Ambulance Status Management
**As a** dispatcher / EMT  
**I want to** update ambulance status through defined transitions  
**So that** the system reflects reality  

**Acceptance Criteria:**
- [ ] Valid transitions enforced (state machine):
  - `AVAILABLE` → `ASSIGNED` (dispatcher)
  - `ASSIGNED` → `ENROUTE_SCENE` (EMT/dispatcher)
  - `ENROUTE_SCENE` → `ON_SCENE` (EMT)
  - `ON_SCENE` → `TRANSPORTING` (EMT)
  - `TRANSPORTING` → `AT_HOSPITAL` (EMT)
  - `AT_HOSPITAL` → `RETURNING` (EMT)
  - `RETURNING` → `AVAILABLE` (auto on base arrival or EMT)
  - Any → `MAINTENANCE` / `OUT_OF_SERVICE` (admin)
- [ ] API validates transitions
- [ ] WebSocket broadcasts changes

**Priority:** P0 | **Points:** 3 | **Phase:** 5, 7, 8

---

#### US-AM-04: Crew Assignment
**As a** dispatcher / admin  
**I want to** assign EMTs to ambulances for shifts  
**So that** crew qualifications match ambulance capabilities  

**Acceptance Criteria:**
- [ ] Ambulance detail: "Assign Crew" button
- [ ] Select EMTs from roster (filtered by qualification)
- [ ] Shift start/end times
- [ ] Validation: ALS ambulance requires ≥1 paramedic
- [ ] Crew sees assignment in their view

**Priority:** P1 | **Points:** 3 | **Phase:** 5

---

#### US-AM-05: Coverage Heatmap
**As a** dispatcher / planner  
**I want to** see ambulance coverage gaps over time  
**So that** I can reposition or request mutual aid  

**Acceptance Criteria:**
- [ ] Map overlay: hexbins colored by response time estimate
- [ ] Time slider: last 1h, 4h, 24h, custom
- [ ] Legend: <4min, 4-8min, 8-15min, >15min
- [ ] Based on historical positions + road network (mocked)

**Priority:** P1 | **Points:** 4 | **Phase:** 5, 14

---

### Epic 3: Hospital Integration

#### US-HP-01: Hospital Registry
**As a** system admin  
**I want to** manage hospital profiles with capabilities  
**So that** dispatch matches patients to appropriate facilities  

**Acceptance Criteria:**
- [ ] CRUD at `/admin/hospitals` (auth: ADMIN)
- [ ] Fields: Name, Address, GPS, Phone, Trauma Level (1-5), Specialties[], Capabilities[]
- [ ] Capabilities: `TRAUMA`, `STEMI`, `STROKE`, `PEDS`, `BURN`, `NICU`, `HELIPAD`, `CATH_LAB`, `ECMO`
- [ ] Bed capacity by ward: `ED`, `TRAUMA`, `ICU`, `CCU`, `PICU`, `NICU`, `MED_SURG`, `PSYCH`
- [ ] Contact: Charge Nurse phone, ED fax, HL7 endpoint (mocked)

**Priority:** P0 | **Points:** 3 | **Phase:** 2, 6

---

#### US-HP-02: Real-Time Bed Availability
**As a** charge nurse / dispatcher  
**I want to** see and update bed availability by ward type  
**So that** dispatch routes to hospitals with capacity  

**Acceptance Criteria:**
- [ ] Hospital dashboard: `/hospital/{id}/beds` (auth: HOSPITAL_STAFF)
- [ ] Grid: Ward | Total | Available | Occupied | % Full | Actions
- [ ] Quick buttons: `+1`, `-1` per ward (keyboard: `+`, `-`)
- [ ] Auto-decrement when dispatch assigned (configurable)
- [ ] Color: 🟢 >25%, 🟡 10-25%, 🔴 <10%, ⚫ 0%
- [ ] WebSocket broadcasts to dispatcher view

**Priority:** P0 | **Points:** 3 | **Phase:** 6, 9

---

#### US-HP-03: Pre-Arrival Notification
**As a** charge nurse  
**I want to** receive automatic notification when ambulance dispatched to my hospital  
**So that** I can prepare the right team and resources  

**Acceptance Criteria:**
- [ ] Triggered on dispatch confirmation
- [ ] Payload: Request ID, Patient (age, gender, chief complaint), Vitals, ETA, Ambulance, Crew, Special needs
- [ ] UI: Modal alert + sound + entry in "Incoming" list
- [ ] "Acknowledge" button (required before dismiss)
- [ ] Auto-escalate if not acknowledged in 60s (sound repeats)

**Priority:** P0 | **Points:** 3 | **Phase:** 7, 13

---

#### US-HP-04: Hospital Readiness Signaling
**As a** charge nurse  
**I want to** signal our readiness status for incoming patients  
**So that** dispatchers route appropriately  

**Acceptance Criteria:**
- [ ] Three-state button per incoming patient: `READY` (green), `STANDBY` (yellow), `DIVERT` (red)
- [ ] `READY`: Bed assigned, team briefed
- [ ] `STANDBY`: Bed held, team alerted, may need 5 min
- [ ] `DIVERT`: No capacity, redirect — broadcasts to dispatcher immediately
- [ ] Reason required for `DIVERT` and `STANDBY`
- [ ] Status visible on dispatcher hospital panel

**Priority:** P1 | **Points:** 2 | **Phase:** 6, 9

---

#### US-HP-05: Handoff Completion
**As a** charge nurse / EMT  
**I want to** record patient handoff with timestamps  
**So that** door-to-door times are captured for quality  

**Acceptance Criteria:**
- [ ] "Patient Received" button on incoming list (hospital) or transport complete (EMT)
- [ ] Records: `door_time` (hospital), `handoff_time` (both acknowledge)
- [ ] Updates request status → `CLOSED`
- [ ] Generates handoff summary PDF (mocked)
- [ ] Metrics: scene_time, transport_time, door_to_provider_time

**Priority:** P1 | **Points:** 2 | **Phase:** 7, 8

---

### Epic 4: Dispatch Engine (Core Intelligence)

#### US-DE-01: Multi-Factor Dispatch Scoring
**As the** system  
**I want to** score ambulance-hospital pairs for a request  
**So that** the optimal match is recommended  

**Acceptance Criteria:**
- [ ] Factors (weighted):
  - Distance/time to scene (30%)
  - Capability match (25%) — ALS for cardiac, trauma center for trauma
  - Hospital capacity match (20%) — specialty bed available
  - Traffic conditions (10%) — mocked
  - Crew fatigue (10%) — hours on shift
  - Historical outcome (5%) — mocked
- [ ] Returns top 3 with scores and reasoning
- [ ] Configurable weights (admin)
- [ ] Explainable: shows factor breakdown

**Priority:** P0 | **Points:** 8 | **Phase:** 7, 11

---

#### US-DE-02: Real-Time Re-Optimization
**As the** system  
**I want to** re-score when conditions change  
**So that** recommendations stay current  

**Acceptance Criteria:**
- [ ] Triggers: ambulance status change, hospital divert, new critical request, traffic change
- [ ] Re-computes affected requests only
- [ ] Notifies dispatcher: "Recommendation updated for Request #123"
- [ ] Debounced: max 1 re-score per 10s per request

**Priority:** P1 | **Points:** 5 | **Phase:** 7, 11

---

#### US-DE-03: Dispatcher Override with Learning Capture
**As a** dispatcher  
**I want to** override AI with a reason  
**So that** my expertise improves future recommendations  

**Acceptance Criteria:**
- [ ] Override button on recommendation
- [ ] Required reason: `Local Knowledge`, `Traffic`, `Crew Preference`, `Hospital Relationship`, `Other`
- [ ] Logs: request_id, recommended_ambulance, chosen_ambulance, reason, dispatcher_id
- [ ] Exported for model retraining (Phase 11+)

**Priority:** P0 | **Points:** 3 | **Phase:** 7, 9

---

#### US-DE-04: Surge / Mass Casualty Mode
**As a** dispatcher  
**I want to** activate surge mode for mass casualty events  
**So that** the system adapts to overwhelming demand  

**Acceptance Criteria:**
- [ ] Toggle in dispatcher header (protected: confirmation modal)
- [ ] Effects:
  - Relaxes capability matching (BLS → ALS if needed)
  - Auto-assigns nearest available (bypass queue)
  - Broadcasts "SURGE ACTIVE" to all hospitals + EMTs
  - Enables mutual aid requests (mocked)
  - Logs all actions with `surge_mode=true`
- [ ] Deactivation: manual only, logs duration

**Priority:** P2 | **Points:** 5 | **Phase:** 17 (stretch)

---

### Epic 5: Notifications & Communication

#### US-NT-01: WebSocket Real-Time Updates
**As a** user (any role)  
**I want to** receive live updates without refreshing  
**So that** I always see current state  

**Acceptance Criteria:**
- [ ] Channels: `requests`, `ambulances`, `hospitals`, `notifications`
- [ ] Auth: JWT in connection handshake
- [ ] Role-based filtering (dispatcher sees all, EMT sees assigned, hospital sees incoming)
- [ ] Reconnection with backoff (max 5 attempts)
- [ ] Heartbeat: 30s ping/pong

**Priority:** P0 | **Points:** 3 | **Phase:** 4, 5, 6, 7, 9

---

#### US-NT-02: In-App Notifications
**As a** user  
**I want to** see toast/sound/badge notifications for important events  
**So that** I don't miss critical updates  

**Acceptance Criteria:**
- [ ] Types: `CRITICAL` (sound + persistent banner), `HIGH` (toast 8s), `INFO` (badge only)
- [ ] Events: new critical request, assignment, status change, hospital divert, surge activate
- [ ] Dismissible; history in notification center (bell icon)
- [ ] Sound: distinct per type (Web Audio API)

**Priority:** P0 | **Points:** 2 | **Phase:** 13

---

#### US-NT-03: SMS Notifications (Mocked)
**As a** patient / EMT  
**I want to** receive SMS for key events  
**So that** I'm informed even away from the app  

**Acceptance Criteria:**
- [ ] Mocked via Twilio API (logged, not sent)
- [ ] Patient: Request confirmed, Ambulance dispatched, Ambulance arriving, At hospital
- [ ] EMT: New assignment, Request cancelled, Hospital divert
- [ ] Template variables: {{patient_name}}, {{ambulance_id}}, {{eta}}, {{hospital_name}}
- [ ] Opt-out link in each SMS (mocked)

**Priority:** P1 | **Points:** 2 | **Phase:** 13

---

#### US-NT-04: Push Notifications (Mocked)
**As an** EMT (mobile)  
**I want to** receive push notifications  
**So that** I get alerts even with browser closed  

**Acceptance Criteria:**
- [ ] Mocked via Firebase (logged, not sent)
- [ ] Service worker registered on EMT login
- [ ] VAPID keys in env
- [ ] Events: Assignment, Status change request, Critical alert
- [ ] Action buttons: "Accept", "View" (mocked)

**Priority:** P1 | **Points:** 3 | **Phase:** 13

---

#### US-NT-05: Immutable Audit Log
**As a** system / auditor  
**I want to** have an immutable log of all actions  
**So that** compliance and investigation are supported  

**Acceptance Criteria:**
- [ ] Table: `audit_logs` (append-only, no UPDATE/DELETE)
- [ ] Fields: id, timestamp, actor_id, actor_role, action, resource_type, resource_id, payload_hash, ip_address, user_agent
- [ ] Payload: full request/response (PII hashed)
- [ ] API: `GET /api/v1/audit-logs` (auth: ADMIN, filters)
- [ ] Export: CSV/JSON (mocked)
- [ ] Retention: 7 years (configurable)

**Priority:** P0 | **Points:** 3 | **Phase:** 4, 15

---

### Epic 6: Dispatcher Command Center

#### US-DC-01: Unified Dashboard
**As a** dispatcher  
**I want** a single dashboard with queue, map, hospitals, alerts  
**So that** I have full situational awareness  

**Acceptance Criteria:**
- [ ] Layout: Left (queue), Center (map), Right (hospitals + alerts)
- [ ] Responsive: stacks on <1200px
- [ ] Real-time: all panels WebSocket-connected
- [ ] Theme: Dark mode default, high contrast option
- [ ] Header: Surge toggle, time, active requests count, system status

**Priority:** P0 | **Points:** 5 | **Phase:** 9

---

#### US-DC-02: Interactive Map
**As a** dispatcher  
**I want** a map with requests, ambulances, hospitals, traffic layers  
**So that** I visualize the operational picture  

**Acceptance Criteria:**
- [ ] Base: Mapbox (token) or Leaflet + OSM (free fallback)
- [ ] Layers (toggleable): Requests, Ambulances, Hospitals, Traffic (mocked), Coverage
- [ ] Click request → detail drawer
- [ ] Click ambulance → tooltip + "Assign to selected request"
- [ ] Click hospital → bed status popup
- [ ] Measure tool: distance, ETA (mocked)
- [ ] Fullscreen toggle

**Priority:** P0 | **Points:** 5 | **Phase:** 5, 9

---

#### US-DC-03: Keyboard Shortcuts
**As a** dispatcher  
**I want** keyboard shortcuts for all common actions  
**So that** I work at speed without mouse  

**Acceptance Criteria:**
- [ ] `N` — New request focus
- [ ] `A` — Assign selected request
- [ ] `H` — Hospital panel focus
- [ ] `M` — Map focus
- [ ] `Esc` — Close modal/drawer
- [ ] `↑/↓` — Navigate queue
- [ ] `Enter` — Open detail
- [ ] `Ctrl+Shift+S` — Surge toggle (protected)
- [ ] Cheat sheet: `?` key

**Priority:** P1 | **Points:** 2 | **Phase:** 9

---

#### US-DC-04: Multi-Monitor Layout
**As a** dispatcher (multi-monitor setup)  
**I want** to detach panels to separate windows  
**So that** I use all screen real estate  

**Acceptance Criteria:**
- [ ] "Pop out" button on each panel
- [ ] Opens in new window with shared WebSocket
- [ ] Layout persisted in localStorage
- [ ] Sync: action in one window updates others

**Priority:** P2 | **Points:** 3 | **Phase:** 17 (stretch)

---

### Epic 7: EMT Mobile Interface

#### US-EM-01: Assignment Alert & Details
**As an** EMT  
**I want** a prominent alert with full assignment details  
**So that** I acknowledge and respond immediately  

**Acceptance Criteria:**
- [ ] Full-screen modal on assignment (wakes screen)
- [ ] Shows: Patient name, age, chief complaint, address, hospital destination, ETA
- [ ] Buttons: `ACKNOWLEDGE` (green, large), `VIEW MAP`
- [ ] Sound + vibration (if supported)
- [ ] Persists until acknowledged

**Priority:** P0 | **Points:** 3 | **Phase:** 8

---

#### US-EM-02: Navigation & Status Progression
**As an** EMT  
**I want** turn-by-turn navigation and one-tap status buttons  
**So that** I focus on driving and patient care  

**Acceptance Criteria:**
- [ ] Map with route (mocked OSRM), ETA countdown
- [ ] Status bar: `ENROUTE_SCENE` → `ON_SCENE` → `TRANSPORTING` → `AT_HOSPITAL`
- [ ] Buttons: 48px min height, haptic feedback, confirm on critical transitions
- [ ] Auto-advance: `ON_SCENE` → `TRANSPORTING` after patient loaded (manual confirm)
- [ ] Offline: queues status changes, syncs on reconnect

**Priority:** P0 | **Points:** 5 | **Phase:** 8

---

#### US-EM-03: Patient Vitals & Notes
**As an** EMT  
**I want** to enter vitals and notes quickly  
**So that** hospital receives complete picture  

**Acceptance Criteria:**
- [ ] Vitals panel: HR, BP, SpO2, RR, Temp, GCS, Blood Glucose
- [ ] Quick-select: `Normal`, `Critical` buttons per vital
- [ ] Free-text notes (voice-to-text if supported)
- [ ] Auto-sync to hospital incoming view
- [ ] Timestamped, attributed

**Priority:** P1 | **Points:** 3 | **Phase:** 8

---

#### US-EM-04: Offline-First PWA
**As an** EMT  
**I want** the app to work in tunnels/dead zones  
**So that** I never lose functionality  

**Acceptance Criteria:**
- [ ] Service worker caches: shell, routes, assigned request data
- [ ] IndexedDB queues: status changes, vitals, notes
- [ ] Background sync on reconnect
- [ ] Visual indicator: "Offline — changes queued"
- [ ] Installable: "Add to Home Screen" prompt

**Priority:** P2 | **Points:** 5 | **Phase:** 8, 17

---

### Epic 8: Patient/Citizen Experience

#### US-PC-01: Emergency Request Form
**As a** person needing help  
**I want** a simple, fast request form  
**So that** I get help without friction  

**Acceptance Criteria:**
- [ ] URL: `/emergency` (public, no auth)
- [ ] Progressive: Step 1 (Location + Priority) → Step 2 (Patient) → Step 3 (Confirm)
- [ ] Step 1: GPS button, map pick, address autocomplete
- [ ] Priority: 3 questions → auto-calculates (Critical/Urgent/Standard)
- [ ] Step 2: Name, DOB, gender, conditions, meds, allergies (all optional)
- [ ] Step 3: Summary + "SUBMIT" → shows tracking ID + URL
- [ ] Accessible: labels, contrast, screen reader tested

**Priority:** P0 | **Points:** 5 | **Phase:** 10

---

#### US-PC-02: Live Tracking View
**As a** requestor  
**I want** to see ambulance location and ETA live  
**So that** I feel reassured while waiting  

**Acceptance Criteria:**
- [ ] URL: `/track/{request_id}` (public, no auth)
- [ ] Map: ambulance marker, scene, hospital
- [ ] ETA countdown: "Arriving in 3m 42s"
- [ ] Status text: "En route to scene" / "On scene" / "Transporting to [Hospital]"
- [ ] Updates via WebSocket (or polling fallback)
- [ ] Share button: copies link + prefilled SMS to contacts

**Priority:** P0 | **Points:** 3 | **Phase:** 10

---

#### US-PC-03: Post-Incident Feedback
**As a** patient  
**I want** to give optional feedback  
**So that** the system improves  

**Acceptance Criteria:**
- [ ] After `CLOSED`: prompt on tracking page
- [ ] 3 questions: Timeliness (1-5), Communication (1-5), Care (1-5)
- [ ] Optional free text
- [ ] Anonymous option
- [ ] Stored for quality review (Phase 14)

**Priority:** P2 | **Points:** 3 | **Phase:** 14, 17

---

## 3. Story Mapping to Phases

| Phase | Stories | Deliverable |
|-------|---------|-------------|
| 2 | US-ER-05 (model), US-AM-01, US-HP-01 | Domain models, migrations |
| 3 | Auth stories (implicit) | JWT, RBAC |
| 4 | US-ER-01, US-ER-02, US-ER-05, US-ER-06, US-ER-07, US-NT-01, US-NT-05 | Request API, queue, WebSocket |
| 5 | US-AM-02, US-AM-03, US-AM-04, US-AM-05, US-NT-01 | Fleet tracking, status |
| 6 | US-HP-02, US-HP-03, US-HP-04, US-NT-01 | Hospital beds, notifications |
| 7 | US-ER-03, US-ER-04, US-DE-01, US-DE-02, US-DE-03, US-HP-05 | Dispatch engine, assignment |
| 8 | US-EM-01, US-EM-02, US-EM-03, US-EM-04, US-NT-04 | EMT mobile |
| 9 | US-DC-01, US-DC-02, US-DC-03, US-HP-04 | Dispatcher dashboard |
| 10 | US-PC-01, US-PC-02 | Patient tracking |
| 11 | US-DE-01 (enhanced), US-DE-02 | AI scoring v2 |
| 12 | (New stories) | Demand forecasting |
| 13 | US-NT-02, US-NT-03, US-NT-04 | Notifications polish |
| 14 | US-PC-03, US-AM-05 | Analytics, feedback |
| 15 | US-NT-05 (enhanced), Security stories | Hardening |
| 16 | Performance stories | Optimization |
| 17 | US-DC-04, US-EM-04, US-DE-04, Demo stories | Polish, demo prep |

---

## 4. Traceability Matrix

| Story | PRD FR | Persona | Phase | Test ID |
|-------|--------|---------|-------|---------|
| US-ER-01 | FR-ER-01 | Maria | 4, 10 | test_submit_request |
| US-ER-02 | FR-ER-02 | Alex | 4, 9 | test_queue_realtime |
| US-ER-03 | FR-ER-03 | Alex | 7, 9 | test_manual_assign |
| US-ER-04 | FR-ER-04 | Alex | 7, 11 | test_ai_recommendation |
| US-ER-05 | FR-ER-05 | All | 4, 7, 8, 9, 10 | test_lifecycle |
| US-AM-01 | FR-AM-01 | Admin | 2, 5 | test_ambulance_crud |
| US-AM-02 | FR-AM-02 | Alex | 5, 9 | test_live_map |
| US-HP-01 | FR-HP-01 | Admin | 2, 6 | test_hospital_crud |
| US-HP-02 | FR-HP-02 | Priya, Alex | 6, 9 | test_bed_availability |
| US-DE-01 | FR-DE-01 | System | 7, 11 | test_dispatch_scoring |
| US-DC-01 | FR-DC-01 | Alex | 9 | test_dashboard |
| US-EM-01 | FR-EM-01 | Marcus | 8 | test_emt_alert |
| US-PC-01 | FR-PC-01 | Maria | 10 | test_citizen_form |

---

*Stories are the unit of work. Each maps to tracker tasks, tests, and acceptance criteria.*