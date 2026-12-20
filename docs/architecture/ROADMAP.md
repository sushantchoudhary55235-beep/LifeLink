# LifeLink — 18-Phase Development Roadmap

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Target:** Product-a-thon Demo — 1 January 2027  
> **Total Duration:** ~14 weeks (Phases 1-17) + Handoff (Phase 18)  
> **Methodology:** Time-boxed phases, gate reviews, demo-driven  

---

## 1. Roadmap Overview

```
WEEK 1-2   ████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 1: Setup & Documentation
WEEK 2-3   ░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 2: Domain Models & Database
WEEK 3-4   ░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 3: Auth & Authorization
WEEK 4-5   ░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 4: Emergency Request API
WEEK 5-6   ░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 5: Ambulance Fleet Management
WEEK 6-7   ░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 6: Hospital Integration
WEEK 7-8   ░░░░░░░░░░░░████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 7: Dispatch Engine (CORE)
WEEK 8-9   ░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 8: EMT Mobile Interface
WEEK 9-10  ░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░░░  Phase 9: Dispatcher Dashboard
WEEK 10-11 ░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░░░  Phase 10: Patient/Citizen App
WEEK 11-12 ░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░░░  Phase 11: AI Triage & Priority
WEEK 12-13 ░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░░░  Phase 12: Predictive Analytics
WEEK 13-14 ░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░░░  Phase 13: Notifications Hub
WEEK 14    ░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░░  Phase 14: Reporting & Analytics
WEEK 14-15 ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░░  Phase 15: Security Hardening
WEEK 15    ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░░░░░  Phase 16: Performance Optimization
WEEK 15-16 ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████████░░░░░░░░  Phase 17: Demo Polish & Prep
WEEK 16+   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░████████░░░░░░░░░░  Phase 18: Launch & Handoff
```

---

## 2. Phase Details

### Phase 1: Project Setup & Documentation 🟢 **COMPLETED**
**Duration:** Week 1-2 | **Status:** ✅ Done  
**Goal:** Establish workspace, documentation, git, agent rules

| Task | Status | Deliverable |
|------|--------|-------------|
| Create SIREN folder structure | ✅ | Directory tree |
| Write README.md | ✅ | Product vision + structure |
| Write CLAUDE.md | ✅ | Agent instructions |
| Write AGENTS.md | ✅ | Multi-agent coordination |
| Write .gitignore | ✅ | Python/Node/Env/IDE ignores |
| Write .env.example | ✅ | Configuration template |
| Initialize Git repo | ✅ | Local repository |
| Create core documentation templates | ✅ | VISION, PRD, PERSONAS, USER_STORIES, ROADMAP |

**Gate:** User approval to proceed to Phase 2

---

### Phase 2: Core Domain Models & Database Schema
**Duration:** Week 2-3 | **Status:** ⬜ NOT STARTED  
**Goal:** SQLAlchemy models, Alembic migrations, seed data

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Design ER diagram | US-ER-05, US-AM-01, US-HP-01 | M | PRD, VISION |
| Create SQLAlchemy models (User, EmergencyRequest, Ambulance, Hospital, Dispatch, HospitalBed, AuditLog) | — | L | ER diagram |
| Generate initial Alembic migration | — | M | Models |
| Create seed scripts (demo hospitals, ambulances, users) | — | S | Migration |
| Write model unit tests | — | M | Models |
| Document schema in `docs/database/SCHEMA.md` | — | S | Models |

**Deliverables:**
- `backend/app/models/` — all domain models
- `database/migrations/versions/001_initial_schema.py`
- `database/seeds/demo_data.py`
- `docs/database/SCHEMA.md` — ER diagram + table docs

**Gate:** Migration runs clean, seeds load, tests pass

---

### Phase 3: Authentication & Authorization
**Duration:** Week 3-4 | **Status:** ⬜ NOT STARTED  
**Goal:** JWT RS256 auth, RBAC middleware, protected routes

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| JWT key generation + config | — | S | .env.example |
| User model + password hashing (bcrypt) | — | M | Phase 2 |
| Auth endpoints: register, login, refresh, logout | — | M | User model |
| RBAC middleware (DISPATCHER, EMT, HOSPITAL_STAFF, ADMIN) | — | M | User model |
| Protected route dependencies | — | S | RBAC |
| Frontend: login page, token storage, protected routes | — | M | Backend auth |
| Frontend: role-based navigation | — | S | Backend auth |

**Deliverables:**
- `backend/app/core/security.py` — JWT, password, RBAC
- `backend/app/api/v1/auth.py` — auth endpoints
- `frontend/app/(auth)/login/page.tsx`
- `frontend/lib/auth.ts` — token management

**Gate:** Login works, tokens refresh, RBAC enforced on API

---

### Phase 4: Emergency Request API
**Duration:** Week 4-5 | **Status:** ⬜ NOT STARTED  
**Goal:** Full CRUD + real-time queue for emergency requests

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Pydantic schemas (RequestCreate, RequestUpdate, RequestResponse, RequestStatus) | US-ER-01, US-ER-05 | M | Phase 2 |
| API endpoints: POST, GET, PATCH, DELETE /emergency-requests | US-ER-01, US-ER-06 | L | Schemas, Auth |
| Request lifecycle state machine | US-ER-05 | M | Models |
| WebSocket server + connection manager | US-NT-01 | L | Redis |
| Real-time queue subscription (dispatcher) | US-ER-02, US-NT-01 | M | WebSocket |
| Duplicate detection logic | US-ER-07 | S | API |
| Audit logging on all mutations | US-NT-05 | M | Phase 3 |
| Integration tests (full flow) | — | L | All above |
| Frontend: citizen request form (/emergency) | US-PC-01 | L | API |
| Frontend: dispatcher queue view (/dispatch/queue) | US-ER-02 | L | API, WebSocket |

**Deliverables:**
- `backend/app/api/v1/emergency_requests.py`
- `backend/app/schemas/emergency_request.py`
- `backend/app/services/websocket_manager.py`
- `frontend/app/emergency/page.tsx`
- `frontend/app/dispatch/queue/page.tsx`

**Gate:** Citizen submits → appears in dispatcher queue in real-time

---

### Phase 5: Ambulance Fleet Management
**Duration:** Week 5-6 | **Status:** ⬜ NOT STARTED  
**Goal:** Fleet registry, live tracking, status management

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Ambulance CRUD API (admin) | US-AM-01 | M | Phase 2 |
| Simulated GPS generator (background task) | US-AM-02 | M | Models |
| WebSocket: ambulance position broadcasts | US-AM-02, US-NT-01 | M | Phase 4 |
| Status transition API + validation | US-AM-03 | M | Models |
| Crew assignment API | US-AM-04 | S | Phase 2, 3 |
| Map layer: ambulance markers with status | US-AM-02, US-DC-02 | M | Frontend map |
| Coverage heatmap (historical) | US-AM-05 | M | Phase 5 data |

**Deliverables:**
- `backend/app/api/v1/ambulances.py`
- `backend/app/services/gps_simulator.py`
- `frontend/components/map/AmbulanceLayer.tsx`

**Gate:** Ambulances move on map, status transitions work, dispatcher sees live positions

---

### Phase 6: Hospital Integration & Bed Tracking
**Duration:** Week 6-7 | **Status:** ⬜ NOT STARTED  
**Goal:** Hospital registry, bed availability, pre-arrival notifications

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Hospital CRUD API (admin) | US-HP-01 | M | Phase 2 |
| Bed availability API (ward-level) | US-HP-02 | M | Models |
| Bed update UI (charge nurse) | US-HP-02 | M | API |
| Pre-arrival notification trigger | US-HP-03 | M | Dispatch engine |
| Hospital dashboard: incoming list | US-HP-03, US-HP-04 | L | WebSocket |
| Readiness signaling (Ready/Standby/Divert) | US-HP-04 | M | API, WebSocket |
| Handoff completion API | US-HP-05 | S | Dispatch engine |
| Mock FHIR/HL7 adapter (for demo) | — | M | — |

**Deliverables:**
- `backend/app/api/v1/hospitals.py`
- `backend/app/api/v1/hospital_beds.py`
- `backend/app/services/notification_service.py`
- `frontend/app/hospital/{id}/page.tsx`

**Gate:** Dispatch → hospital notified → bed updates → readiness signal works

---

### Phase 7: Real-Time Dispatch Engine (CORE)
**Duration:** Week 7-8 | **Status:** ⬜ NOT STARTED  
**Goal:** AI dispatch scoring, assignment flow, re-optimization

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Dispatch service: scoring algorithm | US-DE-01 | XL | Phase 4, 5, 6 |
| Factors: distance, capability, capacity, traffic, fatigue | US-DE-01 | L | Data models |
| Recommendation API: GET /dispatch/recommend/{request_id} | US-ER-04 | M | Scoring |
| Assignment flow: POST /dispatch/assign | US-ER-03, US-ER-04 | L | Recommendation |
| Override capture + logging | US-DE-03 | M | Assignment |
| Re-optimization triggers + debounce | US-DE-02 | M | WebSocket, events |
| Surge mode toggle + effects | US-DE-04 | M | All above |
| Integration tests (scoring scenarios) | — | L | Scoring |

**Deliverables:**
- `backend/app/services/dispatch_engine.py`
- `backend/app/api/v1/dispatch.py`
- `backend/app/services/reoptimization.py`

**Gate:** Request → AI recommends → Dispatcher accepts/overrides → Ambulance assigned → Hospital notified

---

### Phase 8: Driver/EMT Mobile Interface
**Duration:** Week 8-9 | **Status:** ⬜ NOT STARTED  
**Goal:** EMT assignment alert, navigation, status progression, offline support

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| EMT login + role verification | — | S | Phase 3 |
| Assignment alert modal (full-screen, sound) | US-EM-01 | M | WebSocket |
| Navigation view (mocked OSRM) | US-EM-02 | L | Map, GPS sim |
| Status progression buttons (large, touch) | US-EM-02 | M | Status API |
| Vitals/notes entry | US-EM-03 | M | Forms |
| Service worker + IndexedDB (offline) | US-EM-04 | L | PWA setup |
| Background sync on reconnect | US-EM-04 | M | Service worker |
| Push notification setup (mocked Firebase) | US-NT-04 | M | VAPID keys |

**Deliverables:**
- `frontend/app/emt/page.tsx`
- `frontend/components/emt/AssignmentAlert.tsx`
- `frontend/components/emt/NavigationView.tsx`
- `frontend/components/emt/StatusBar.tsx`
- `frontend/public/sw.js` (service worker)

**Gate:** EMT receives assignment → navigates → updates status → works offline

---

### Phase 9: Dispatcher Dashboard
**Duration:** Week 9-10 | **Status:** ⬜ NOT STARTED  
**Goal:** Unified command center with map, queue, hospitals, shortcuts

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Dashboard layout (queue | map | hospitals) | US-DC-01 | L | Phase 4, 5, 6 |
| Interactive map with layers | US-DC-02 | XL | Phase 5, 6 |
| Keyboard shortcuts system | US-DC-03 | M | Dashboard |
| Hospital panel with bed status | US-DC-01, US-HP-04 | M | Phase 6 |
| Alert panel (surge, diverts, system) | US-DC-01 | M | WebSocket |
| Multi-monitor pop-out (stretch) | US-DC-04 | L | Dashboard |
| Dark mode + high contrast | NFR-USE-01 | S | Theme system |

**Deliverables:**
- `frontend/app/dispatch/page.tsx`
- `frontend/components/dispatch/DashboardLayout.tsx`
- `frontend/components/dispatch/MapView.tsx`
- `frontend/components/dispatch/KeyboardShortcuts.tsx`

**Gate:** Dispatcher manages full incident from single dashboard

---

### Phase 10: Patient/Citizen App
**Duration:** Week 10-11 | **Status:** ⬜ NOT STARTED  
**Goal:** Public request form, live tracking, SMS updates

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Citizen request form (/emergency) - enhance | US-PC-01 | M | Phase 4 |
| Priority triage questions (3-step) | US-PC-01 | M | Form |
| Tracking page (/track/{id}) | US-PC-02 | M | WebSocket |
| Live map + ETA countdown | US-PC-02 | M | Map, GPS sim |
| SMS notification templates (mocked) | US-NT-03 | S | Twilio mock |
| Share tracking link + SMS | US-PC-02 | S | Tracking page |
| Accessibility audit (WCAG AA) | NFR-USE-01 | M | All pages |

**Deliverables:**
- `frontend/app/emergency/page.tsx` (enhanced)
- `frontend/app/track/[id]/page.tsx`
- `frontend/lib/sms.ts` (mocked)

**Gate:** Citizen submits → tracks live → receives SMS updates

---

### Phase 11: AI Triage & Priority Scoring
**Duration:** Week 11-12 | **Status:** ⬜ NOT STARTED  
**Goal:** ML-based priority from citizen inputs, dispatch scoring v2

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Triage question → priority model (XGBoost) | US-ER-01 (enhanced) | L | Training data |
| Model training pipeline (simulated data) | — | L | — |
| Inference API: POST /ai/triage | — | M | Model |
| Integration: citizen form → auto-priority | US-PC-01 | M | Inference API |
| Dispatch scoring v2: ML-enhanced | US-DE-01 (v2) | L | Phase 7 |
| Model evaluation + A/B framework | — | M | Training |
| Explainability: SHAP values for recommendations | — | M | Model |

**Deliverables:**
- `backend/app/ml/triage_model.py`
- `backend/app/ml/dispatch_scorer.py`
- `backend/app/api/v1/ai.py`
- `models/triage_v1.pkl`

**Gate:** Citizen form auto-sets priority; dispatch recommendations improve

---

### Phase 12: Predictive Analytics & Demand Forecasting
**Duration:** Week 12-13 | **Status:** ⬜ NOT STARTED  
**Goal:** Demand forecasting, resource positioning recommendations

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Time-series model (Prophet) for request volume | — | L | Historical data |
| Forecast API: GET /analytics/forecast | — | M | Model |
| Heatmap: predicted demand by zone/hour | — | M | Forecast |
| Resource positioning recommendations | — | L | Forecast + fleet |
| Analytics dashboard (admin/planner) | — | L | APIs |

**Deliverables:**
- `backend/app/ml/demand_forecaster.py`
- `backend/app/api/v1/analytics.py`
- `frontend/app/analytics/page.tsx`

**Gate:** Forecast accuracy >70% on simulated data; positioning recommendations logical

---

### Phase 13: Notifications & Communication Hub
**Duration:** Week 13-14 | **Status:** ⬜ NOT STARTED  
**Goal:** Multi-channel notifications, templates, delivery tracking

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| In-app notification center (bell icon) | US-NT-02 | M | WebSocket |
| Toast system (critical/high/info) | US-NT-02 | M | Frontend |
| Sound notifications (Web Audio) | US-NT-02 | S | Assets |
| SMS templates + mocked delivery | US-NT-03 | M | Twilio mock |
| Push notification templates + mocked | US-NT-04 | M | Firebase mock |
| Notification preferences (per user) | — | M | User model |
| Delivery status tracking | — | S | Logs |

**Deliverables:**
- `frontend/components/notifications/NotificationCenter.tsx`
- `frontend/components/notifications/ToastSystem.tsx`
- `backend/app/services/notification_dispatcher.py`

**Gate:** All notification channels work; preferences respected

---

### Phase 14: Reporting & Analytics
**Duration:** Week 14 | **Status:** ⬜ NOT STARTED  
**Goal:** Operational metrics, quality reports, export

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Metrics pipeline (response times, dispatch accuracy, etc.) | — | L | Audit logs |
| Report builder API | — | M | Metrics |
| Scheduled reports (daily/weekly) | — | M | Celery/Redis |
| Export: CSV, PDF (mocked) | — | M | Reports |
| Dashboard: KPIs, trends, heatmaps | — | L | Frontend charts |
| Patient feedback collection | US-PC-03 | S | Phase 10 |

**Deliverables:**
- `backend/app/services/metrics.py`
- `backend/app/api/v1/reports.py`
- `frontend/app/reports/page.tsx`

**Gate:** Key metrics calculated correctly; reports generate

---

### Phase 15: Security Hardening & Compliance
**Duration:** Week 14-15 | **Status:** ⬜ NOT STARTED  
**Goal:** Penetration testing, audit verification, encryption validation

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Dependency audit (pip-audit, npm audit) | NFR-SEC-08 | S | All deps |
| SAST scan (bandit, eslint-security) | NFR-SEC-08 | S | Code |
| Penetration test (OWASP Top 10) | NFR-SEC-01..07 | L | Running app |
| Encryption verification (at rest, in transit) | NFR-SEC-03, 04 | M | Config |
| RBAC stress test (privilege escalation) | NFR-SEC-02 | M | Auth |
| Rate limiting verification | NFR-SEC-07 | S | Middleware |
| Audit log completeness check | NFR-SEC-06, US-NT-05 | M | Phase 4+ |
| Compliance docs: HIPAA/GDPR checklists | NFR-PRI-01..05 | L | All |

**Deliverables:**
- `docs/reports/security_audit.md`
- `docs/compliance/HIPAA_CHECKLIST.md`
- `docs/compliance/GDPR_CHECKLIST.md`

**Gate:** Zero critical/high vulnerabilities; compliance checklists ≥90%

---

### Phase 16: Performance Optimization
**Duration:** Week 15 | **Status:** ⬜ NOT STARTED  
**Goal:** Meet all NFR performance targets

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Database query optimization (EXPLAIN ANALYZE) | NFR-PERF-01 | M | Phase 2, 7 |
| Index tuning (pg_stat_statements) | NFR-PERF-01 | M | DB |
| Redis caching strategy (hospitals, config) | NFR-PERF-01 | M | Redis |
| Frontend bundle analysis + code splitting | NFR-PERF-04 | M | Next.js |
| Core Web Vitals optimization | NFR-PERF-04 | M | Frontend |
| WebSocket connection scaling test | NFR-PERF-05 | L | Load test |
| Load test (locust/k6) | NFR-PERF-01..05 | L | Running app |

**Deliverables:**
- `docs/reports/performance_benchmark.md`
- Optimized queries, indexes, cache config

**Gate:** All NFR-PERF targets met

---

### Phase 17: Product-a-thon Polish & Demo Prep
**Duration:** Week 15-16 | **Status:** ⬜ NOT STARTED  
**Goal:** Flawless demo, recorded backup, edge cases handled

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Demo script writing (3-min flow) | — | M | All features |
| Demo rehearsal (5+ runs) | — | L | Working app |
| Edge case handling: cancel, divert, surge, offline | — | M | All |
| Backup recorded demo (OBS) | — | M | Rehearsal |
| UI polish: animations, loading states, empty states | — | M | All UI |
| Error boundary + friendly error pages | — | S | Frontend |
| Presentation slides + video | — | L | Demo script |
| Final regression test suite | — | L | All tests |

**Deliverables:**
- `presentation/demo_script.md`
- `presentation/slides/`
- `presentation/recorded_demo.mp4`
- `presentation/demo_checklist.md`

**Gate:** Demo runs flawlessly 3x in a row; backup video ready

---

### Phase 18: Launch & Post-Event Handoff
**Duration:** Week 16+ | **Status:** ⬜ NOT STARTED  
**Goal:** Documentation package, deployment guide, retrospective

| Task | Stories | Effort | Dependencies |
|------|---------|--------|--------------|
| Final documentation package | — | L | All docs |
| Deployment guide (Docker Compose, env) | — | M | Infra |
| Architecture decision log finalization | — | M | TECHNICAL_DECISIONS |
| Retrospective meeting + notes | — | M | Team |
| Code cleanup + TODO removal | — | S | All code |
| Archive repo (tag v0.1.0-demo) | — | S | Git |

**Deliverables:**
- `DEPLOYMENT_GUIDE.md`
- `docs/reports/RETROSPECTIVE.md`
- Git tag: `v0.1.0-demo`

**Gate:** Handoff package complete; repo tagged

---

## 3. Milestone Gates

| Milestone | Target Week | Criteria |
|-----------|-------------|----------|
| **M1: Foundation Ready** | 3 | DB models, auth, basic API working |
| **M2: Core Flow Working** | 8 | Request → Dispatch → Hospital → EMT → Close |
| **M3: All Dashboards Live** | 10 | Dispatcher, EMT, Hospital, Citizen |
| **M4: Intelligence Active** | 12 | AI triage + dispatch scoring + forecasting |
| **M5: Production-Quality** | 15 | Security, performance, compliance |
| **M6: Demo Ready** | 16 | Flawless demo, backup recorded |
| **M7: Handoff Complete** | 17 | Docs packaged, repo tagged |

---

## 4. Resource Allocation (Solo Developer)

| Phase | Focus Area | Daily Time | Risk Buffer |
|-------|------------|------------|-------------|
| 1-3 | Backend foundation | 6h | 1 day |
| 4-7 | Core backend + real-time | 8h | 2 days |
| 8-10 | Frontend dashboards | 8h | 2 days |
| 11-12 | ML/Analytics | 6h | 3 days |
| 13-14 | Notifications + Reports | 6h | 1 day |
| 15-16 | Hardening + Optimization | 6h | 2 days |
| 17 | Demo prep | 8h | 2 days |
| 18 | Handoff | 4h | 1 day |

---

## 5. Risk Register

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| WebSocket complexity delays real-time | High | High | Start simple (polling fallback); Phase 4 |
| Dispatch algorithm tuning takes longer | Medium | High | Simpler v1 in Phase 7; enhance Phase 11 |
| Frontend dashboard scope creep | High | Medium | Strict MoSCoW; Phase 9 gate |
| ML model training data quality | Medium | Medium | Curated synthetic data; Phase 11 |
| Demo environment failure | Low | Critical | Backup recorded demo; Docker Compose |
| Scope creep from stakeholder requests | Medium | Medium | Phase gates require approval |

---

*This roadmap is the source of truth for phase planning. Update `docs/PROJECT_TRACKER.md` with actual progress.*