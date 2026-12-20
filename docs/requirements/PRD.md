# LifeLink — Product Requirements Document (PRD)

> **Document Status:** Draft v0.1  
> **Version:** 0.1.0  
> **Last Updated:** 2026-12-15  
> **Owner:** Product Manager  
> **Reviewers:** Architecture, Engineering, QA  
> **Approval:** Required before Phase 2 implementation  

---

## 1. Document Control

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 0.1.0 | 2026-12-15 | Primary Agent | Initial draft from vision |

---

## 2. Product Overview

### 2.1 Product Name
**LifeLink** — Intelligent Emergency Response & Ambulance Coordination Platform

### 2.2 Product Description
A real-time coordination platform that connects emergency requestors, dispatchers, ambulance crews, and hospitals through AI-powered dispatch optimization, predictive hospital matching, and live multi-stakeholder visibility.

### 2.3 Target Release
**Product-a-thon Demo:** 1 January 2027  
**MVP Scope:** Simulated end-to-end dispatch flow (request → dispatch → transport → handoff)

### 2.4 Assumptions
- All external systems mocked (GPS, hospital beds, routing, notifications)
- Single region, single language (English)
- Simulated data only — no real PII/PHI
- Web-based (responsive) — no native apps in MVP
- Manual dispatcher override always available

---

## 3. Functional Requirements

### 3.1 Epic: Emergency Request Management

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-ER-01 | Citizen submits emergency request via web form | P0 | Form validates: location (map pick or GPS), priority (triage questions), patient basics, contact info |
| FR-ER-02 | Dispatcher views incoming requests in real-time queue | P0 | Queue updates <500ms via WebSocket; shows priority, location, wait time |
| FR-ER-03 | Dispatcher can manually assign ambulance | P0 | Click request → select available ambulance → confirm; overrides AI |
| FR-ER-04 | AI recommends optimal ambulance + hospital | P0 | Recommendation shows: ambulance ID, ETA, hospital, reasoning; <2s compute |
| FR-ER-05 | Request lifecycle tracking (pending → assigned → enroute → on-scene → transporting → arrived → closed) | P0 | Status transitions logged with timestamps; visible to all stakeholders |
| FR-ER-06 | Request cancellation with reason | P1 | Cancel button on dispatcher view; reason required; audit logged |
| FR-ER-07 | Duplicate request detection (same location, similar time) | P1 | Flag potential duplicates; dispatcher merges or dismisses |

### 3.2 Epic: Ambulance Fleet Management

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-AM-01 | Register ambulance with capabilities (BLS, ALS, ICU, neonatal, bariatric) | P0 | CRUD API; capabilities as tags; vehicle ID, plate, base station |
| FR-AM-02 | Real-time ambulance location tracking (simulated GPS) | P0 | WebSocket updates every 5s; map markers with status colors |
| FR-AM-03 | Ambulance status management (available, assigned, enroute, on-scene, transporting, at-hospital, returning, maintenance) | P0 | Status transitions via dispatcher or EMT; automatic on events |
| FR-AM-04 | Crew assignment and shift management | P1 | Assign EMTs to ambulance; shift start/end; crew qualifications |
| FR-AM-05 | Ambulance availability heatmap | P1 | Map overlay showing coverage gaps; time-slider for historical |

### 3.3 Epic: Hospital Integration & Bed Tracking

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-HP-01 | Hospital profile with capabilities (trauma level, specialties, helipad, cath lab) | P0 | CRUD API; capacity by ward type (ED, ICU, trauma, pediatrics, cardiac) |
| FR-HP-02 | Real-time bed availability by ward type | P0 | Dashboard shows available/total; auto-decrement on dispatch; manual override |
| FR-HP-03 | Hospital receives pre-arrival notification with patient summary | P0 | Triggered on dispatch; shows ETA, acuity, special needs; audible alert |
| FR-HP-04 | Hospital confirms readiness / requests diversion | P1 | Buttons: "Ready", "Divert", "Standby"; updates dispatcher view |
| FR-HP-05 | Handoff completion with timestamps | P1 | "Patient Received" button; logs door-to-door time; updates request status |

### 3.4 Epic: Dispatch Engine (Core Intelligence)

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-DE-01 | Multi-factor dispatch scoring algorithm | P0 | Factors: distance, traffic, ambulance capability match, hospital capacity match, crew fatigue, historical outcome |
| FR-DE-02 | Real-time re-optimization on changes | P1 | If ambulance status changes, hospital diverts, new higher-priority request → re-score affected |
| FR-DE-03 | Dispatcher override with reason capture | P0 | "Override AI" button requires reason; logs for learning |
| FR-DE-04 | Mass casualty / surge mode | P2 | Toggle activates: relaxed matching, auto-assign nearest, broadcast alerts |

### 3.5 Epic: Real-Time Communication & Notifications

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-NT-01 | WebSocket server for live updates | P0 | Channels: requests, ambulances, hospitals, notifications; auth per role |
| FR-NT-02 | In-app notifications (toast, sound, badge) | P0 | Priority-based: critical (sound+persistent), high (toast), info (badge) |
| FR-NT-03 | SMS notifications (mocked via Twilio) | P1 | Patient: request confirmed, ambulance enroute, arrival; EMT: assignment, updates |
| FR-NT-04 | Push notifications (mocked via Firebase) | P1 | Mobile web PWA; background notifications for EMTs |
| FR-NT-05 | Event audit log (immutable) | P0 | Every action logged: who, what, when, context; exportable |

### 3.6 Epic: Dispatcher Command Center

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-DC-01 | Unified dashboard: request queue, ambulance map, hospital status, alerts | P0 | Single page, responsive, keyboard navigable |
| FR-DC-02 | Map with layers: requests, ambulances, hospitals, traffic (mocked), coverage | P0 | Mapbox/Leaflet; click for details; filter by status |
| FR-DC-03 | Keyboard shortcuts for common actions | P1 | `N` new request, `A` assign, `H` hospital, `Esc` cancel |
| FR-DC-04 | Multi-monitor layout support | P2 | Detachable panels; save/restore layout |

### 3.7 Epic: EMT Mobile Interface

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-EM-01 | Assigned request view with navigation | P0 | Turn-by-turn (mocked), patient info, hospital destination |
| FR-EM-02 | Status progression buttons (Enroute → On Scene → Transporting → At Hospital) | P0 | Large touch targets; confirmation modals; timestamps auto-logged |
| FR-EM-03 | Patient vitals/notes entry (simple) | P1 | Text fields + quick-select vitals; syncs to hospital |
| FR-EM-04 | Offline-capable (service worker) | P2 | Queue status changes locally; sync on reconnect |

### 3.8 Epic: Patient/Citizen Experience

| ID | Requirement | Priority | Acceptance Criteria |
|----|-------------|----------|---------------------|
| FR-PC-01 | Simple request form (progressive disclosure) | P0 | Step 1: Location + Priority; Step 2: Patient info; Step 3: Confirm |
| FR-PC-02 | Live tracking view (ambulance ETA, status) | P0 | Map with ambulance position; countdown timer; status text |
| FR-PC-03 | Post-incident feedback | P2 | Optional survey after closure |

---

## 4. Non-Functional Requirements

### 4.1 Performance

| ID | Requirement | Target | Measurement |
|----|-------------|--------|-------------|
| NFR-PERF-01 | API response time (p95) | <200ms | /health, /api/v1/* |
| NFR-PERF-02 | WebSocket message latency | <100ms | Server → client |
| NFR-PERF-03 | Dispatch recommendation computation | <2s | 50 ambulances, 20 hospitals |
| NFR-PERF-04 | Dashboard initial load | <3s | LCP <2.5s, TTI <3.5s |
| NFR-PERF-05 | Concurrent WebSocket connections | 500+ | Dispatchers + EMTs + Hospitals |

### 4.2 Reliability

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-REL-01 | Uptime (demo period) | 99.9% |
| NFR-REL-02 | Graceful degradation | Read-only mode if dispatch engine down |
| NFR-REL-03 | Data persistence | Zero data loss on restart (PostgreSQL) |
| NFR-REL-04 | Recovery time | <30s (Docker Compose) |

### 4.3 Security

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-SEC-01 | Authentication | JWT RS256, 15min access, 7d refresh |
| NFR-SEC-02 | Authorization | RBAC enforced on every endpoint |
| NFR-SEC-03 | Encryption in transit | TLS 1.3 everywhere |
| NFR-SEC-04 | Encryption at rest | AES-256 (database, Redis) |
| NFR-SEC-05 | Input validation | Pydantic/Zod on all boundaries |
| NFR-SEC-06 | Audit logging | All mutating actions + auth events |
| NFR-SEC-07 | Rate limiting | Token bucket per role/IP |
| NFR-SEC-08 | Security headers | CSP, HSTS, X-Frame-Options, etc. |

### 4.4 Privacy & Compliance (Design Targets)

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-PRI-01 | Data minimization | Collect only essential fields |
| NFR-PRI-02 | Pseudonymization | Patient IDs hashed in logs/analytics |
| NFR-PRI-03 | Right to erasure | API + job to delete patient data |
| NFR-PRI-04 | Access logging | Who viewed what patient data when |
| NFR-PRI-05 | Retention policies | Configurable TTL per data type |

### 4.5 Usability

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-USE-01 | Accessibility | WCAG 2.1 AA |
| NFR-USE-02 | Mobile responsive | 320px - 1920px breakpoints |
| NFR-USE-03 | Keyboard navigation | All actions reachable |
| NFR-USE-04 | Color contrast | 4.5:1 minimum |
| NFR-USE-05 | Error messages | Actionable, non-technical |

### 4.6 Scalability (Future)

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-SCA-01 | Horizontal scaling | Stateless services, shared Redis/Postgres |
| NFR-SCA-02 | Multi-region ready | Configurable region affinity |
| NFR-SCA-03 | Event-driven | Kafka/RabbitMQ for async processing |

---

## 5. User Stories (INVEST Format)

### 5.1 Dispatcher Stories

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| US-DISP-01 | As a **dispatcher**, I want to **see all pending requests in a prioritized queue** so that **I can quickly identify the most critical cases** | Queue sorted by priority + wait time; color-coded; updates in real-time |
| US-DISP-02 | As a **dispatcher**, I want to **receive AI dispatch recommendations** so that **I can make faster, better-informed decisions** | Recommendation shows ambulance + hospital with reasoning; one-click accept |
| US-DISP-03 | As a **dispatcher**, I want to **override AI recommendations** so that **I retain full authority** | Override button requires reason; logs for review; no lock-in |
| US-DISP-04 | As a **dispatcher**, I want to **see real-time ambulance locations on a map** so that **I understand resource distribution** | Map with status-colored markers; click for details; auto-refresh |
| US-DISP-05 | As a **dispatcher**, I want to **monitor hospital capacity at a glance** so that **I avoid diverting to full EDs** | Hospital panel shows available beds by type; color alerts for critical |

### 5.2 EMT Stories

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| US-EMT-01 | As an **EMT**, I want to **receive assignment notifications immediately** so that **I can respond without delay** | Push + sound + vibration; shows request summary; one-tap accept |
| US-EMT-02 | As an **EMT**, I want **turn-by-turn navigation to scene and hospital** so that **I arrive via optimal route** | Mocked routing; shows ETA; updates on traffic changes |
| US-EMT-03 | As an **EMT**, I want to **update status with large buttons** so that **I can do it wearing gloves** | 48px+ touch targets; haptic feedback; confirmation for critical transitions |
| US-EMT-04 | As an **EMT**, I want to **view patient details and hospital prep status** so that **I know what to expect** | Read-only patient summary; hospital readiness indicator |

### 5.3 Hospital Stories

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| US-HOSP-01 | As a **charge nurse**, I want to **see incoming ambulances with ETA and patient acuity** so that **I can prepare the right resources** | Dashboard sorted by ETA; acuity badges; specialty alerts |
| US-HOSP-02 | As a **charge nurse**, I want to **update bed availability in real-time** so that **dispatchers see accurate capacity** | Quick-adjust buttons (+1/-1 per ward); keyboard shortcuts |
| US-HOSP-03 | As a **charge nurse**, I want to **signal divert/ready/standby** so that **dispatchers route appropriately** | Three-state button; broadcasts to dispatcher view; audible alert |

### 5.4 Patient/Citizen Stories

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| US-PAT-01 | As a **caller**, I want to **request help in under 60 seconds** so that **I get help fast** | 3-step form; GPS auto-fill; priority via simple questions |
| US-PAT-02 | As a **caller**, I want to **see ambulance ETA and status live** so that **I feel reassured** | Map with ambulance; countdown; status text ("En route — 3 min") |
| US-PAT-03 | As a **caller**, I want to **receive SMS updates** so that **I stay informed even if I close the browser** | Mocked SMS: confirmed, dispatched, arriving, at hospital |

---

## 6. MVP Feature Prioritization (MoSCoW)

### Must Have (Demo Blockers)
| Feature | Phase | Effort | Dependencies |
|---------|-------|--------|--------------|
| Emergency request CRUD API | 2, 4 | M | DB models, Auth |
| Dispatcher queue + real-time updates | 4, 7, 9 | L | WebSocket, API |
| Ambulance location tracking (simulated) | 5 | M | Fleet models, WebSocket |
| Hospital bed availability API | 6 | M | Hospital models |
| AI dispatch recommendation (v1) | 7 | L | All above |
| Dispatcher dashboard (map + queue) | 9 | L | All above |
| Basic auth (3 roles) | 3 | M | - |
| Audit logging | 4+ | S | - |

### Should Have (Demo Polish)
| Feature | Phase | Effort |
|---------|-------|--------|
| EMT mobile interface | 8 | M |
| Hospital receiving dashboard | 6, 9 | M |
| Patient tracking view | 10 | M |
| Notifications (toast, sound) | 13 | S |
| Map visualization | 5, 9 | M |
| Historical replay for demo | 17 | S |

### Could Have (Stretch)
| Feature | Phase | Effort |
|---------|-------|--------|
| Voice input for dispatchers | 17 | L |
| Keyboard shortcuts | 9 | S |
| Multi-language | 17 | M |
| Offline PWA for EMTs | 8 | L |
| Advanced analytics charts | 14 | M |

### Won't Have (This MVP)
- Real integrations (FHIR, HL7, CAD, telematics)
- Clinical decision support / diagnosis
- Multi-region, multi-language
- Native mobile apps
- Certification / compliance audit
- Advanced ML (outcome prediction, demand forecasting)

---

## 7. Acceptance Criteria Summary (Demo Definition of Done)

The MVP is **demo-ready** when:

1. **End-to-End Flow Works**
   - Citizen submits request → Dispatcher sees it → AI recommends → Dispatcher confirms → Ambulance assigned → Hospital notified → EMT updates status → Hospital receives → Request closed

2. **All Three Dashboards Functional**
   - Dispatcher: Queue, map, hospital status, dispatch controls
   - EMT: Assignment, navigation, status buttons, patient info
   - Hospital: Incoming list, bed management, readiness signals

3. **Real-Time Updates Verified**
   - WebSocket messages <500ms latency
   - No stale data on refresh
   - Reconnection works

4. **Quality Gates Pass**
   - `pytest` → 0 failures
   - `npm test` → 0 failures
   - `ruff check . && mypy .` → 0 errors
   - `npm run lint && npm run typecheck` → 0 errors

5. **Demo Script Rehearsed**
   - 3-minute flow runs smoothly
   - Backup recorded video exists
   - Edge cases handled (cancel, divert, override)

---

## 8. Out of Scope (Explicit)

- Production deployment infrastructure
- Real emergency system integrations
- Clinical/medical decision making
- HIPAA/GDPR certification (designed for, not certified)
- Multi-tenancy (single region demo)
- Advanced ML models (Phases 11-12)
- Native iOS/Android apps
- Voice/video communication
- Billing/insurance integration

---

## 9. Dependencies & Risks

| Dependency | Risk | Mitigation |
|------------|------|------------|
| Mapbox/Leaflet license | Cost/limits | Use Leaflet + OSM for demo (free) |
| WebSocket scaling | Complexity | Single server for demo; Redis pub/sub |
| Simulated data realism | Demo credibility | Curated scenarios, not random |
| Time boxing (Product-a-thon) | Scope creep | Strict MoSCoW, phase gates |

---

## 10. Approval

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Product Manager | | | |
| Technical Lead | | | |
| QA Lead | | | |

---

*This PRD is the contract for MVP scope. Changes require approval and tracker update.*