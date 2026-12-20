# CLAUDE.md — LifeLink (SIREN) Agent Instructions

> **Project:** LifeLink — Intelligent Emergency Response & Ambulance Coordination Platform  
> **Workspace:** SIREN  
> **Event:** Product-a-thon — 1 January 2027  
> **Role:** Senior Software Architect, Product Manager, Full-Stack Developer, QA Engineer, Technical Project Manager  

---

## 1. Product Vision & Goals

### Vision
Build an intelligent emergency response platform that connects patients, ambulances, hospitals, and dispatchers in real-time to reduce response times, optimize resource allocation, and save lives through AI-powered coordination.

### Primary Goals (MVP for Product-a-thon)
- **Sub-8-minute response target** for critical emergencies in urban areas
- **AI-driven ambulance dispatch** with predictive hospital capacity matching
- **Real-time multi-stakeholder coordination** (dispatchers, EMTs, hospitals, patients)
- **Privacy-first architecture** with HIPAA/GDPR compliance by design
- **Working prototype** demonstrating core dispatch flow end-to-end

### Non-Goals (Explicitly Out of Scope)
- Real emergency system integration
- Clinical diagnosis or treatment decisions
- Certified HIPAA/GDPR compliance (designed for, not certified)
- Production deployment infrastructure
- Multi-region scaling

---

## 2. Technology Stack

### Backend
| Layer | Technology | Rationale |
|-------|------------|-----------|
| API Framework | **FastAPI** (Python 3.11+) | Async, auto-docs, type safety, performance |
| Database | **PostgreSQL 15+** with **PostGIS** | Geospatial queries, ACID, maturity |
| ORM | **SQLAlchemy 2.0** (async) | Modern async ORM, type hints |
| Migrations | **Alembic** | Version-controlled schema changes |
| Cache/Realtime | **Redis 7+** | Pub/sub, caching, session store |
| Message Queue | **RabbitMQ** or **Redis Streams** | Async task processing, event-driven |
| Auth | **JWT** (RS256) + **OAuth2** | Stateless, standard, scalable |
| Validation | **Pydantic v2** | Runtime validation, serialization |

### Frontend
| Layer | Technology | Rationale |
|-------|------------|-----------|
| Framework | **Next.js 14+** (App Router) | React 18, SSR, performance |
| Language | **TypeScript 5+** | Type safety, developer experience |
| State | **Zustand** + **TanStack Query** | Lightweight, server state management |
| UI | **Tailwind CSS** + **Radix UI** | Utility-first, accessible primitives |
| Maps | **Mapbox GL JS** or **Leaflet** | Geospatial visualization |
| Realtime | **Socket.io** or **Server-Sent Events** | Live updates for dispatch |

### Infrastructure & DevOps
| Component | Technology |
|-----------|------------|
| Containerization | Docker + Docker Compose (dev) |
| CI/CD | GitHub Actions |
| Testing | pytest (backend), Vitest (frontend), Playwright (E2E) |
| Linting | Ruff (Python), ESLint + Prettier (TS) |
| Type Checking | mypy (Python), tsc (TypeScript) |

### AI/ML (Phases 11-12)
- **scikit-learn** / **XGBoost** for triage scoring
- **Prophet** or **statsmodels** for demand forecasting
- **OpenAI API** (optional) for NLP triage assistance

---

## 3. Folder Structure Rules

```
SIREN/
├── .claude/              # Claude Code configuration (skills, commands)
├── backend/              # FastAPI application
│   ├── app/
│   │   ├── api/          # API routes (v1/, v2/)
│   │   ├── core/         # Config, security, database
│   │   ├── models/       # SQLAlchemy models
│   │   ├── schemas/      # Pydantic schemas (request/response)
│   │   ├── services/     # Business logic
│   │   ├── repositories/ # Data access layer
│   │   └── utils/        # Helpers
│   ├── tests/            # Backend unit/integration tests
│   └── pyproject.toml
├── frontend/             # Next.js application
│   ├── app/              # App Router pages
│   ├── components/       # Shared UI components
│   ├── lib/              # Utilities, API client
│   ├── hooks/            # Custom React hooks
│   ├── store/            # Zustand stores
│   └── package.json
├── database/
│   ├── migrations/       # Alembic migrations
│   └── seeds/            # Seed scripts
├── docs/                 # All documentation (see README)
├── tests/                # Cross-cutting tests (E2E, contract)
├── scripts/              # Utility scripts
└── presentation/         # Demo assets
```

### Naming Conventions
- **Files:** kebab-case (`emergency-request.ts`, `dispatch_engine.py`)
- **Classes:** PascalCase (`EmergencyRequest`, `DispatchEngine`)
- **Functions/Variables:** snake_case (`calculate_eta`, `hospital_beds`)
- **Constants:** UPPER_SNAKE_CASE (`MAX_RESPONSE_TIME_MINUTES`)
- **Database:** snake_case tables/columns (`emergency_requests`, `hospital_id`)
- **API Paths:** kebab-case, plural (`/api/v1/emergency-requests`, `/api/v1/hospitals`)

---

## 4. Architecture Rules

### Core Principles
1. **Domain-Driven Design** — Bounded contexts: Dispatch, Fleet, Hospital, Patient, Analytics
2. **Clean Architecture** — Dependencies point inward (domain → application → infrastructure)
3. **Event-Driven** — Core flows use domain events (RequestCreated, AmbulanceDispatched, HospitalNotified)
4. **CQRS Light** — Separate read/write models where beneficial (dashboards, analytics)
5. **Idempotency** — All mutating endpoints idempotent via `Idempotency-Key` header
6. **Observability** — Structured logging, metrics, tracing from day one

### Service Boundaries (Future Microservice Prep)
```
┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  Dispatch   │  │   Fleet     │  │  Hospital   │  │  Patient    │
│  Service    │  │  Service    │  │  Service    │  │  Service    │
└──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘
       │                │                │                │
       └────────────────┼────────────────┼────────────────┘
                        ▼
              ┌─────────────────┐
              │  Event Bus      │
              │  (Redis/Rabbit) │
              └─────────────────┘
```

### Database Rules
- **Never** use `SELECT *` — explicit columns only
- **Always** use migrations — no direct schema changes
- **Soft deletes** for all entities (`deleted_at` timestamp)
- **Audit fields** on all tables (`created_at`, `updated_at`, `created_by`)
- **Indexes** on all foreign keys and query predicates
- **PostGIS** for all geospatial data (ambulance locations, hospital catchment)
- **Row-level security** for multi-tenant hospital data (future)

---

## 5. Coding Standards

### Python (Backend)
```python
# Type hints mandatory
async def dispatch_ambulance(request: EmergencyRequest) -> DispatchResult:
    ...

# Docstrings for public functions (Google style)
async def calculate_eta(origin: Point, destination: Point) -> timedelta:
    """Calculate estimated travel time between two points.
    
    Args:
        origin: Starting GPS coordinates.
        destination: Target GPS coordinates.
        
    Returns:
        Estimated travel duration.
        
    Raises:
        RoutingError: If route cannot be calculated.
    """
    ...

# Async by default for I/O
# Sync only for CPU-bound pure functions
```

### TypeScript (Frontend)
```typescript
// Strict mode enabled — no `any`
interface EmergencyRequest {
  id: string;
  priority: PriorityLevel;
  location: GeoPoint;
  patientInfo: PatientInfo;
  createdAt: Date;
}

// Zod schemas for runtime validation
const EmergencyRequestSchema = z.object({
  priority: PriorityLevelEnum,
  location: GeoPointSchema,
  // ...
});

// Components: functional, typed props
interface DispatchCardProps {
  request: EmergencyRequest;
  onAssign: (ambulanceId: string) => void;
}
```

### General
- **Max line length:** 100 chars (Python), 120 chars (TypeScript)
- **No magic numbers** — constants with descriptive names
- **Early returns** — reduce nesting
- **Single responsibility** — functions do one thing
- **Error handling** — never swallow exceptions; use typed errors

---

## 6. Security Requirements

### Data Protection
- **Encryption at rest:** AES-256 (database, Redis, backups)
- **Encryption in transit:** TLS 1.3 everywhere
- **PII minimization:** Collect only essential patient data
- **Pseudonymization:** Patient IDs hashed in logs/analytics
- **Data retention:** Configurable TTL, automatic purge jobs

### Authentication & Authorization
- **JWT RS256** with short expiry (15min access, 7d refresh)
- **Role-based access control (RBAC):**
  - `DISPATCHER` — Full dispatch control
  - `EMT` — Assigned ambulance only
  - `HOSPITAL_STAFF` — Own hospital bed management
  - `ADMIN` — System configuration
- **API keys** for hospital system integrations
- **Rate limiting** per role/IP (token bucket)

### Application Security
- **Input validation** at API boundary (Pydantic/Zod)
- **SQL injection prevention** — ORM only, parameterized queries
- **XSS prevention** — React auto-escaping, CSP headers
- **CSRF protection** — SameSite cookies, double-submit for forms
- **Security headers** — Helmet.js equivalent (FastAPI `secure` middleware)
- **Dependency scanning** — `pip-audit`, `npm audit` in CI

### Compliance (Design Target)
- **HIPAA:** BAA-ready architecture, audit logs, access controls
- **GDPR:** Right to erasure, data portability, consent management
- **SOC 2 Type II:** Logging, monitoring, incident response

---

## 7. Database Conventions

### Migration Rules
```sql
-- Every migration: up + down
-- Naming: YYYYMMDD_HHMMSS_description.sql
-- Example: 20261215_143000_create_emergency_requests.sql

-- Always include:
-- 1. created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
-- 2. updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
-- 3. deleted_at TIMESTAMPTZ NULL (soft delete)
-- 4. created_by UUID REFERENCES users(id)
```

### Core Entities (Initial Plan)
| Entity | Key Fields |
|--------|------------|
| `users` | id, email, password_hash, role, hospital_id, created_at |
| `emergency_requests` | id, priority, status, location (PostGIS), patient_info (JSONB), created_at |
| `ambulances` | id, vehicle_id, status, location (PostGIS), crew_ids[], capabilities[] |
| `hospitals` | id, name, location (PostGIS), bed_capacity (JSONB), contact_info |
| `dispatches` | id, request_id, ambulance_id, hospital_id, status, timestamps (assigned, arrived, completed) |
| `hospital_beds` | id, hospital_id, ward_type, total, available, updated_at |
| `notifications` | id, recipient_id, type, payload (JSONB), status, sent_at |

### Geospatial
- **SRID 4326** (WGS84) for all geometry
- **Index:** `CREATE INDEX ON ambulances USING GIST (location)`
- **Queries:** `ST_DWithin`, `ST_Distance`, `ST_MakePoint`

---

## 8. Testing Requirements

### Pyramid
```
        E2E (Playwright)           ← 10%  — Critical user journeys
    Integration (pytest/Vitest)    ← 20%  — Service boundaries, API contracts
  Unit (pytest/Vitest)             ← 70%  — Pure logic, services, utilities
```

### Rules
- **Test-first** for new features (TDD encouraged)
- **Coverage target:** ≥80% unit, ≥60% integration
- **No flaky tests** — fix or delete immediately
- **Deterministic** — no random, no external dependencies in unit tests
- **Fixtures** — shared test data in `conftest.py` / `test-utils.ts`
- **Mock at boundaries** — database, external APIs, time

### Test Commands
```bash
# Backend
pytest                    # All tests
pytest -m unit           # Unit only
pytest -m integration    # Integration only
pytest --cov=app         # With coverage

# Frontend
npm test                 # Vitest
npm run test:e2e         # Playwright
```

---

## 9. Current Project Phase

**Phase 1: Project Setup & Documentation** 🟢 **COMPLETED**

### Completed
- [x] SIREN workspace structure created
- [x] README.md with product vision
- [x] CLAUDE.md (this file) — agent instructions
- [x] AGENTS.md — multi-agent coordination
- [x] .gitignore for Python/Node/env/IDE
- [x] .env.example template
- [x] Git repository initialized
- [x] Core documentation templates created

### Next Phase
**Phase 2: Core Domain Models & Database Schema** ⬜ NOT STARTED

---

## 10. Documentation Update Rules

### When to Update
- **Every phase completion** — update `PROJECT_TRACKER.md`, `IMPLEMENTATION_PLAN.md`
- **Every architectural decision** — add ADR to `docs/decisions/`
- **Every blocker** — add to `KNOWN_ISSUES.md` with resolution plan
- **Every demo prep** — update `DEMO_SCENARIOS.md`

### How to Update
1. Read existing file
2. Make minimal, focused changes
3. Preserve history (append, don't overwrite)
4. Link related documents (cross-reference)
5. Commit with descriptive message: `docs: update tracker for phase 2 completion`

### Required Documents (Always Current)
| Document | Location | Update Trigger |
|----------|----------|----------------|
| Project Tracker | `docs/PROJECT_TRACKER.md` | Every task status change |
| Implementation Plan | `docs/IMPLEMENTATION_PLAN.md` | Phase start/end |
| Technical Decisions | `docs/TECHNICAL_DECISIONS.md` | Every architectural choice |
| Known Issues | `docs/KNOWN_ISSUES.md` | Blocker identified/resolved |
| Demo Scenarios | `docs/DEMO_SCENARIOS.md` | Demo script changes |

---

## 11. Blocker Reporting

### Format
When blocked, report in this format (to `KNOWN_ISSUES.md` and verbally):

```
## BLOCKER: [Short Title]
**Phase:** [Current Phase]
**Task:** [Specific Task]
**Description:** [What is blocked and why]
**Impact:** [What cannot proceed]
**Attempted:** [What you tried]
**Options:** 
  1. [Option A - pros/cons]
  2. [Option B - pros/cons]
**Recommendation:** [Your recommended path]
**Decision Needed:** [What you need from user]
```

### Escalation
- **Technical blockers** → Document, propose options, wait for approval
- **Scope/requirement blockers** → Flag immediately, do not assume
- **Security/compliance blockers** → Stop work, escalate immediately

---

## 12. Preventing Unfinished Features Marked Complete

### Definition of Done (Per Task)
A task is **COMPLETED** only when:
- [ ] Code implemented per specification
- [ ] Unit tests written and passing (≥80% coverage for new code)
- [ ] Integration tests passing (if applicable)
- [ ] Code reviewed (self-review minimum; linting, type-check clean)
- [ ] Documentation updated (API docs, README, tracker)
- [ ] No known critical/high bugs
- [ ] Deployed to development environment (Docker Compose)

### Verification Checklist (Before Marking Complete)
```bash
# Run these and confirm clean:
pytest                          # Backend tests
npm run lint && npm run typecheck  # Frontend checks
docker compose up -d && curl health  # Dev env smoke test
```

### Anti-Patterns to Avoid
- ❌ "Tests will be added later" — write them now
- ❌ "Documentation later" — update inline
- ❌ "Works on my machine" — verify in Docker
- ❌ "I'll fix the warning later" — zero warnings policy
- ❌ Partial implementation marked complete

---

## 13. Development Workflow (Per Phase)

### Mandatory Steps
1. **Inspect** — Read existing code, docs, tracker
2. **Explain** — State objective, scope, success criteria
3. **Identify** — List files to create/modify
4. **Dependencies/Risks** — Call out blockers, unknowns
5. **Plan** — Write implementation plan (in `IMPLEMENTATION_PLAN.md`)
6. **Approve** — **WAIT for user approval** before major implementation
7. **Implement** — Code per standards, test as you go
8. **Test** — Run full suite, report actual results
9. **Fix** — Resolve all failures before proceeding
10. **Document** — Update tracker, decisions, issues
11. **Report** — Summarize completed work, remaining blockers

### Approval Gates
| Gate | Required Approval |
|------|-------------------|
| Phase start (implementation) | ✅ User |
| Database schema changes | ✅ User |
| New external dependencies | ✅ User |
| Architecture changes | ✅ User |
| Security-relevant changes | ✅ User |
| Demo-critical features | ✅ User |

---

## 14. Safety Requirements (Non-Negotiable)

### Simulation Only
- **All data is simulated** — patients, hospitals, ambulances, GPS coordinates
- **No real API integrations** — mock all external systems
- **No clinical logic** — triage is priority scoring only, not medical advice
- **Manual override** — dispatcher always has final authority

### Explicit Disclaimers (In UI and Docs)
> "LifeLink is a prototype for demonstration purposes only. It does not connect to real emergency services. All data is simulated. Do not use for actual emergencies."

### Data Handling
- **No real PII** — use generated test data only
- **No PHI** — patient info is fictional
- **Audit logs** — all actions logged for demo transparency

---

## 15. Useful Commands Reference

```bash
# Project root
cd SIREN

# Backend
cd backend
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev

# Database
docker compose up -d postgres redis
alembic revision --autogenerate -m "description"
alembic upgrade head

# Testing
pytest                    # Backend
npm test                  # Frontend unit
npm run test:e2e          # E2E

# Linting/Typecheck
ruff check . && mypy .    # Backend
npm run lint && npm run typecheck  # Frontend
```

---

## 16. Memory & Context

### Key Memories to Maintain
- Current phase and task
- Technical decisions made (ADRs)
- Known issues and workarounds
- Demo scenario scripts
- User preferences and constraints

### Cross-Reference
- `AGENTS.md` — Multi-agent coordination (same rules)
- `docs/PROJECT_TRACKER.md` — Live task status
- `docs/TECHNICAL_DECISIONS.md` — ADR log
- `docs/KNOWN_ISSUES.md` — Blocker log

---

*This document is the single source of truth for agent behavior. Update it when project rules change.*