# LifeLink — Implementation Plan

> **Document Status:** Live  
> **Last Updated:** 2026-12-15  
> **Author:** Technical Project Manager  
> **Purpose:** Detailed implementation approach for each phase, updated as phases begin  
> **Reference:** PROJECT_TRACKER.md for status, ROADMAP.md for timeline  

---

## 1. Implementation Principles

| Principle | Application |
|-----------|-------------|
| **Vertical Slices** | Deliver working features end-to-end (API + UI + tests) |
| **Test-First** | Write failing test → implement → refactor |
| **Documentation as Code** | Update docs in same PR as implementation |
| **Small Commits** | One logical change per commit; conventional messages |
| **Code Review** | Self-review minimum; lint + typecheck + tests pass before merge |
| **Feature Flags** | New features behind flags; enable per environment |

---

## 2. Phase 2: Core Domain Models & Database Schema

### 2.1 Approach
- **Model-First:** Define SQLAlchemy models → generate migration → create seeds
- **Test-Driven:** Model tests before migration
- **PostGIS Integration:** Geometry columns from start

### 2.2 File Structure
```
backend/app/models/
├── __init__.py              # Exports all models
├── base.py                  # Base class with id, timestamps, soft delete
├── user.py                  # User, CrewMember
├── emergency_request.py     # EmergencyRequest
├── ambulance.py             # Ambulance, AmbulanceCrewAssignment
├── hospital.py              # Hospital, HospitalBed
├── dispatch.py              # Dispatch, IncomingPatient, Handoff
├── audit.py                 # AuditLog (partitioned)
└── notification.py          # Notification
```

### 2.3 Implementation Steps
1. **Create base model** with `id`, `created_at`, `updated_at`, `deleted_at`, `created_by`
2. **Define each model** per ENTITY_PLAN.md with:
   - Columns with proper types (UUID, Geography, JSONB, Arrays)
   - Constraints (CHECK, UNIQUE, FOREIGN KEY)
   - Relationships (back_populates)
   - Indexes (GIST for geography, composite for queries)
3. **Generate migration:** `alembic revision --autogenerate -m "create core tables"`
4. **Review migration** — verify no `op.drop_column`, correct types
5. **Create seed script** with deterministic demo data
6. **Write unit tests** for:
   - Model instantiation
   - Relationship navigation
   - Constraint validation
   - Soft delete behavior
7. **Run migration + seeds** in test DB
8. **Document** in `docs/database/SCHEMA.md`

### 2.4 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| PostGIS not available in CI | Use `postgis/postgis` Docker image |
| Migration fails on existing DB | Test on clean DB first; use `--sql` to inspect |
| JSONB schema drift | Pydantic models mirror JSONB structure |

---

## 3. Phase 3: Authentication & Authorization

### 3.1 Approach
- **JWT RS256** with short-lived access + refresh tokens
- **RBAC** via FastAPI dependencies
- **HttpOnly cookies** for web; Bearer for API

### 3.2 File Structure
```
backend/app/core/
├── security.py              # JWT, password, RBAC, dependencies
├── config.py                # Settings from .env
└── database.py              # Async engine, session

backend/app/api/v1/
├── auth.py                  # /register, /login, /refresh, /logout, /me
└── deps.py                  # Common dependencies (get_current_user, require_role)

backend/app/schemas/
├── auth.py                  # Token, LoginRequest, RegisterRequest
└── user.py                  # UserResponse, UserUpdate
```

### 3.3 Implementation Steps
1. **Generate RSA keys** (dev: `openssl genrsa -out private.pem 2048`)
2. **Implement JWT functions:** `create_access_token`, `create_refresh_token`, `decode_token`
3. **Add password hashing** using `passlib[bcrypt]`
4. **Create auth endpoints** with Pydantic validation
5. **Build RBAC dependencies:**
   - `get_current_user` — validates access token
   - `require_role(*roles)` — checks user.role in allowed
   - `require_permission(perm)` — future ABAC
6. **Protect all existing endpoints** with appropriate dependencies
6. **Frontend:** Login page, token storage (memory + cookie), auth context, protected routes
7. **Tests:** Token creation, validation, expiry, refresh, RBAC matrix

### 3.4 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Token refresh race conditions | Use refresh token rotation + reuse detection |
| Key rotation complexity | Automate with script; store old keys for verification window |
| CSRF on cookie auth | SameSite=Strict; CSRF token for mutating endpoints |

---

## 4. Phase 4: Emergency Request API

### 4.1 Approach
- **Full CRUD** with state machine for lifecycle
- **WebSocket** for real-time queue updates
- **Public endpoint** for citizen submission (no auth)

### 4.2 File Structure
```
backend/app/schemas/
├── emergency_request.py     # RequestCreate, RequestUpdate, RequestResponse, RequestStatusEnum

backend/app/api/v1/
├── emergency_requests.py    # All endpoints

backend/app/services/
├── emergency_request_service.py  # Business logic
├── websocket_manager.py     # Connection manager, channels
└── dispatch_service.py      # Duplicate detection, queue logic

backend/app/api/v1/ws.py     # WebSocket endpoint
```

### 4.3 Implementation Steps
1. **Define Pydantic schemas** with validation (location as GeoPoint, patient_info as structured JSONB)
2. **Implement service layer** for CRUD + state transitions
3. **Build API endpoints** with:
   - `POST /emergency-requests` (public, rate limited)
   - `GET /emergency-requests` (dispatcher, paginated, filtered)
   - `GET /emergency-requests/{id}` (role-based visibility)
   - `PATCH /emergency-requests/{id}` (dispatcher, status updates)
   - `POST /emergency-requests/{id}/cancel` (dispatcher)
4. **WebSocket server:**
   - Connection manager with channel subscriptions
   - JWT auth on connect
   - Role-based channel authorization
   - Broadcast on request create/update
5. **Duplicate detection** service (geospatial + temporal)
6. **Audit logging** on all mutations
7. **Frontend:**
   - Citizen form: 3-step progressive (location → patient → confirm)
   - Dispatcher queue: real-time table with priority sorting
8. **Tests:** Full flow from citizen submit → dispatcher sees → status updates

### 4.4 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| WebSocket scaling | Single server for demo; Redis pub/sub for multi-instance |
| Race conditions on status | Optimistic locking with `updated_at` check |
| Public endpoint abuse | Rate limit + CAPTCHA (future); honeypot field |

---

## 5. Phase 5: Ambulance Fleet Management

### 5.1 Approach
- **Admin CRUD** for fleet registry
- **Simulated GPS** via background task
- **Real-time WebSocket** broadcasts

### 5.2 Implementation Steps
1. **Ambulance CRUD API** (admin only)
2. **GPS Simulator:**
   - Background task (Celery beat / asyncio)
   - Moves ambulances along routes (mocked)
   - Updates `location` + `location_updated_at`
   - Broadcasts via WebSocket `ambulances` channel
3. **Status Transition API:**
   - Validates state machine (available → assigned → enroute → on_scene → transporting → at_hospital → returning → available)
   - Triggers WebSocket broadcast
4. **Crew Assignment API** (dispatcher/admin)
5. **Frontend Map Layer:**
   - Ambulance markers with status colors
   - Click for details + assign action
   - Trail of last positions

### 5.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| GPS simulation unrealistic | Pre-defined routes per ambulance; configurable speed |
| WebSocket message storm | Throttle broadcasts to 5s interval; batch updates |

---

## 6. Phase 6: Hospital Integration & Bed Tracking

### 6.1 Approach
- **Hospital CRUD** (admin)
- **Bed API** with ward-level granularity
- **Pre-arrival notifications** triggered by dispatch
- **Readiness signaling** (Ready/Standby/Divert)

### 6.2 Implementation Steps
1. **Hospital CRUD API** with capabilities, bed capacity
2. **Bed Availability API:**
   - GET `/hospitals/{id}/beds` — ward breakdown
   - PATCH `/hospitals/{id}/beds` — quick +/- buttons
   - Auto-decrement on dispatch (configurable)
3. **Pre-arrival Notification Service:**
   - Triggered on dispatch confirm
   - Creates `IncomingPatient` record
   - Broadcasts to hospital `hospitals` channel
   - Audible alert in UI
4. **Hospital Dashboard:**
   - Incoming list sorted by ETA
   - Readiness buttons per patient
   - Bed management panel
5. **Handoff API:**
   - POST `/handovers` — records door_time, handoff_time
   - Updates request status → closed
6. **Mock FHIR Adapter** (for demo credibility)

### 6.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Bed count drift | Optimistic locking; audit trail on every change |
| Notification missed | Persistent `IncomingPatient` + retry logic |

---

## 7. Phase 7: Real-Time Dispatch Engine (CORE)

### 7.1 Approach
- **Scoring Algorithm** as pure function (testable)
- **Recommendation API** consumes scorer
- **Assignment Flow** creates dispatch + updates all entities
- **Re-optimization** on relevant events

### 7.2 Scoring Algorithm Design
```python
# backend/app/services/dispatch_engine.py

class DispatchScorer:
    WEIGHTS = {
        "distance": 0.30,
        "capability_match": 0.25,
        "hospital_capacity": 0.20,
        "traffic": 0.10,
        "crew_fatigue": 0.10,
        "historical_outcome": 0.05
    }
    
    async def score_ambulances(self, request: EmergencyRequest, ambulances: list[Ambulance]) -> list[ScoredAmbulance]:
        # For each ambulance:
        # 1. Distance score (inverse of travel time)
        # 2. Capability match (request needs ALS → ambulance has ALS)
        # 3. Hospital capacity (specialty bed available)
        # 4. Traffic (mocked multiplier)
        # 5. Crew fatigue (hours on shift)
        # 6. Historical outcome (mocked)
        # Weighted sum → sorted descending
    
    async def get_recommendation(self, request: EmergencyRequest) -> DispatchRecommendation:
        # Score all available ambulances
        # For top 3, find best hospital match
        # Return recommendation with reasoning
```

### 7.3 Implementation Steps
1. **DispatchScorer class** with pure scoring functions (no DB)
2. **Recommendation API** — GET `/dispatch/recommend/{request_id}`
3. **Assignment Flow** — POST `/dispatch/assign`:
   - Creates `Dispatch` record
   - Updates `EmergencyRequest` (assigned_ambulance_id, assigned_hospital_id, status)
   - Updates `Ambulance` status → assigned
   - Creates `IncomingPatient` for hospital
   - Broadcasts WebSocket events
4. **Override Capture** — POST `/dispatch/override` with reason
5. **Re-optimization Service:**
   - Listens to: ambulance status, hospital divert, bed update, new critical request
   - Debounced (10s per request)
   - Re-scores affected requests
   - Notifies dispatcher of changes
6. **Surge Mode** (stretch): toggle → relaxed matching, auto-assign
7. **Tests:** Scoring scenarios, edge cases, override logging

### 7.4 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Algorithm tuning subjective | Configurable weights; A/B framework in Phase 11 |
| Re-optimization loops | Debounce + max 1 re-score per 10s per request |
| Performance at scale | Pure Python + async; cache hospital/ambulance snapshots |

---

## 8. Phase 8: Driver/EMT Mobile Interface

### 8.1 Approach
- **PWA** with service worker for offline
- **Large touch targets** for gloved hands
- **Full-screen alerts** for assignments

### 8.2 Implementation Steps
1. **EMT Login** — role-verified, redirects to dashboard
2. **Assignment Alert Modal:**
   - Full-screen, wakes screen (Wake Lock API)
   - Sound + vibration (if supported)
   - Patient summary + hospital destination
   - ACKNOWLEDGE button (large, green)
3. **Navigation View:**
   - Map with route (mocked OSRM)
   - ETA countdown
   - Traffic overlay (mocked)
4. **Status Bar:**
   - 4 large buttons: En Route → On Scene → Transporting → At Hospital
   - Haptic feedback
   - Confirmation on critical transitions
5. **Vitals Entry:**
   - Quick-select buttons per vital
   - Voice-to-text (Web Speech API)
   - Auto-sync to hospital
6. **Offline Support:**
   - Service worker caches shell + assigned request
   - IndexedDB queues status changes, vitals
   - Background sync on reconnect
7. **Push Notifications:** VAPID + Firebase mock

### 8.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Offline complexity | Start with online-only; add offline in Phase 17 |
| Touch targets too small | Minimum 48x48px; test with gloves |

---

## 9. Phase 9: Dispatcher Dashboard

### 9.1 Approach
- **Three-panel layout** (queue | map | hospitals)
- **Keyboard-first** navigation
- **Real-time** all panels

### 9.2 Implementation Steps
1. **Dashboard Layout** — CSS Grid, responsive (<1200px stacks)
2. **Queue Panel** — from Phase 4, enhanced with:
   - Priority colors, wait time
   - Row click → detail drawer
   - Keyboard shortcuts
3. **Map Panel** — from Phase 5, enhanced with:
   - Layer toggles (requests, ambulances, hospitals, traffic, coverage)
   - Click ambulance → assign to selected request
   - Measure tool
4. **Hospital Panel** — from Phase 6:
   - Bed status per hospital
   - Readiness signals
   - Divert alerts (red banner)
5. **Alert Panel** — top bar:
   - Surge toggle
   - System status
   - Critical notifications
6. **Keyboard Shortcuts System:**
   - Global handler
   - Cheat sheet modal (`?`)
7. **Multi-monitor** (stretch): `window.open` with shared state

### 9.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Layout complexity | Mobile-first; test at 320px, 768px, 1440px, 2560px |
| WebSocket overload | Selective subscriptions; unsubscribe on unmount |

---

## 10. Phase 10: Patient/Citizen App

### 10.1 Approach
- **Public, no-auth** request form
- **Tracking page** with live updates
- **SMS integration** (mocked)

### 10.2 Implementation Steps
1. **Enhanced Request Form:**
   - Step 1: Location (GPS + map pick + address autocomplete)
   - Step 2: Priority via 3 questions (breathing? conscious? bleeding?)
   - Step 3: Patient details (progressive disclosure)
   - Step 4: Confirmation → tracking URL
2. **Tracking Page:**
   - Map with ambulance, scene, hospital
   - ETA countdown
   - Status text
   - Share button (copies link + SMS template)
3. **SMS Templates** (mocked Twilio):
   - Request confirmed
   - Ambulance dispatched
   - Ambulance arriving
   - At hospital
4. **Accessibility:** WCAG 2.1 AA audit

### 10.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Public form spam | Rate limit + honeypot + CAPTCHA (future) |
| Tracking without WebSocket | Polling fallback (10s interval) |

---

## 11. Phase 11: AI Triage & Priority Scoring

### 11.1 Approach
- **XGBoost model** trained on synthetic data
- **Inference API** for citizen form + dispatcher
- **Explainability** via SHAP

### 11.2 Implementation Steps
1. **Generate Training Data:**
   - Synthetic patients with symptoms → priority labels
   - Based on ESI (Emergency Severity Index) logic
2. **Train Model:**
   - Features: age, symptoms, vitals, comorbidities
   - Target: priority (critical/urgent/standard/low)
   - Evaluate: accuracy, F1 per class
3. **Model Serving:**
   - Save as pickle/ONNX
   - Load at startup
   - `/ai/triage` endpoint
4. **Integration:**
   - Citizen form → auto-suggests priority
   - Dispatcher sees triage score
5. **Dispatch Scoring v2:** ML features in scorer
6. **Explainability:** SHAP values for top factors

### 11.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Clinical accuracy claims | **Explicit disclaimer:** Not medical advice; priority scoring only |
| Model bias | Synthetic data balanced; evaluate per demographic |

---

## 12. Phase 12: Predictive Analytics & Demand Forecasting

### 12.1 Approach
- **Prophet** for time-series forecasting
- **Zone-level** predictions
- **Resource positioning** recommendations

### 12.2 Implementation Steps
1. **Historical Data Pipeline:** Aggregate requests by zone/hour
2. **Train Prophet Model:** Per zone, with holidays, weather (mocked)
3. **Forecast API:** GET `/analytics/forecast?zone=...&hours=24`
4. **Heatmap Visualization:** Predicted demand by zone/time
5. **Positioning Engine:** Recommend ambulance staging locations
6. **Analytics Dashboard:** Charts for admin/planner

### 12.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Limited historical data | Synthetic data with realistic patterns |
| Forecast accuracy low | Show confidence intervals; don't overclaim |

---

## 13. Phase 13: Notifications & Communication Hub

### 13.1 Approach
- **Multi-channel:** WebSocket, SMS, Push, Email, In-app
- **Template system** with variables
- **Delivery tracking** + preferences

### 13.2 Implementation Steps
1. **Notification Dispatcher Service:**
   - Routes by channel
   - Renders templates
   - Logs to `notifications` table
2. **In-App Notification Center:**
   - Bell icon with badge
   - List with read/unread
   - Actions (dismiss, view)
3. **Toast System:** Critical (persistent + sound), High (toast), Info (badge)
4. **SMS/Push/Email:** Mocked providers (log only)
5. **Preferences API:** Per user, per channel, per event type

### 13.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Notification fatigue | Smart batching; critical only for true emergencies |
| Channel failures | Retry with exponential backoff; dead letter queue |

---

## 14. Phase 14: Reporting & Analytics

### 14.1 Approach
- **Metrics pipeline** from audit logs
- **Report builder** with scheduling
- **Export** capabilities

### 14.2 Implementation Steps
1. **Metrics Service:** Aggregates from audit_logs + domain tables
2. **Key Metrics:** Response times, dispatch accuracy, hospital diversion rate, EMT utilization
3. **Report API:** CRUD for report definitions + executions
4. **Scheduled Reports:** Celery beat → generate → store → notify
5. **Export:** CSV/PDF (mocked)
6. **Dashboard:** Recharts for KPIs, trends, heatmaps
7. **Patient Feedback:** Collection + display

### 14.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Heavy queries on audit_logs | Materialized views; partition pruning |
| Report generation timeout | Async generation; status polling |

---

## 15. Phase 15: Security Hardening & Compliance

### 15.1 Approach
- **Automated scans** in CI
- **Manual penetration test**
- **Compliance documentation**

### 15.2 Implementation Steps
1. **CI Gates:** pip-audit, npm audit, bandit, eslint-security
2. **SAST:** Semgrep rules for Python/TypeScript
3. **Penetration Test:** OWASP ZAP authenticated scan
4. **Encryption Verification:** TLS config, DB encryption, field encryption
5. **RBAC Testing:** Automated matrix verification
6. **Rate Limit Testing:** Load test with burst
7. **Audit Log Completeness:** Verify all mutating actions logged
8. **Compliance Docs:** HIPAA/GDPR checklists in `docs/compliance/`

### 15.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| False positives | Triage in CI; suppress with justification |
| Compliance gaps | Document as known issues; plan for post-demo |

---

## 16. Phase 16: Performance Optimization

### 16.1 Approach
- **Database:** Query analysis, indexing, caching
- **Frontend:** Bundle analysis, code splitting, Core Web Vitals
- **Load Testing:** k6 scenarios

### 16.2 Implementation Steps
1. **DB Optimization:**
   - `pg_stat_statements` analysis
   - Missing indexes from query plans
   - Redis caching for hospitals, config, user sessions
2. **Frontend Optimization:**
   - `next build --profile` analysis
   - Dynamic imports for heavy components
   - Image optimization
   - Font optimization
3. **Load Testing:**
   - k6 scripts for dispatcher workflow
   - WebSocket connection test
   - Identify bottlenecks
4. **Benchmark Documentation:** `docs/reports/performance_benchmark.md`

### 16.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Premature optimization | Profile first; optimize measured bottlenecks |
| Cache invalidation | TTL-based; explicit invalidation on mutations |

---

## 17. Phase 17: Product-a-thon Polish & Demo Prep

### 17.1 Approach
- **Feature freeze** — only bug fixes + polish
- **Demo rehearsals** — timed, recorded
- **Edge case hardening**

### 17.2 Implementation Steps
1. **Demo Script:** Written, timed, reviewed
2. **Rehearsals:** 5+ full runs, 3:00 ± 15s
3. **Edge Cases:** Cancel, divert, surge, offline, reconnect
4. **Backup Video:** OBS recording, 4K, tested
5. **UI Polish:**
   - Loading skeletons
   - Empty states
   - Error boundaries
   - Animations (Framer Motion)
6. **Error Pages:** Friendly 404, 500, offline
7. **Presentation:** Slides + one-pager
8. **Final Regression:** Full test suite pass

### 17.3 Risks & Mitigations
| Risk | Mitigation |
|------|------------|
| Last-minute bugs | Feature freeze 48h before demo |
| Demo environment failure | Backup video + local Docker Compose tested |

---

## 18. Phase 18: Launch & Post-Event Handoff

### 18.1 Approach
- **Documentation package** for handoff
- **Retrospective** for learning
- **Clean archive**

### 18.2 Implementation Steps
1. **Documentation Package:** All docs + architecture + deployment guide
2. **Deployment Guide:** Docker Compose, env, seeding, troubleshooting
3. **ADR Finalization:** Complete `TECHNICAL_DECISIONS.md`
4. **Retrospective:** What worked, what didn't, what's next
5. **Code Cleanup:** Remove TODOs, debug code, unused files
6. **Git Tag:** `v0.1.0-demo` with release notes

---

## 19. Cross-Phase Technical Debt Tracker

| Item | Phase Introduced | Priority | Status | Resolution Plan |
|------|------------------|----------|--------|-----------------|
| - | - | - | - | - |

---

*This plan is updated at the start of each phase with implementation details.*