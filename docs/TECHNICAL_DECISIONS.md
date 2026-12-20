# LifeLink — Technical Decision Log (ADRs)

> **Document Status:** Live  
> **Last Updated:** 2026-12-15  
> **Author:** Senior Software Architect  
> **Purpose:** Record architectural decisions with context, alternatives, and consequences  
> **Format:** Architectural Decision Records (ADRs) — one per decision  
> **Reference:** [ADR Template](https://adr.github.io/)  

---

## ADR Index

| ADR | Title | Status | Date | Author |
|-----|-------|--------|------|--------|
| ADR-001 | API Framework: FastAPI | ✅ Accepted | 2026-12-15 | Architect |
| ADR-002 | Database: PostgreSQL + PostGIS | ✅ Accepted | 2026-12-15 | Architect |
| ADR-003 | ORM: SQLAlchemy 2.0 Async | ✅ Accepted | 2026-12-15 | Architect |
| ADR-004 | Cache/Realtime: Redis 7 | ✅ Accepted | 2026-12-15 | Architect |
| ADR-005 | Message Queue: RabbitMQ | ✅ Accepted | 2026-12-15 | Architect |
| ADR-006 | Frontend Framework: Next.js 14 App Router | ✅ Accepted | 2026-12-15 | Architect |
| ADR-007 | State Management: Zustand + TanStack Query | ✅ Accepted | 2026-12-15 | Architect |
| ADR-008 | Maps: Mapbox (primary) / Leaflet (fallback) | ✅ Accepted | 2026-12-15 | Architect |
| ADR-009 | Routing: OSRM (self-hosted) | ✅ Accepted | 2026-12-15 | Architect |
| ADR-010 | Authentication: JWT RS256 + OAuth2 | ✅ Accepted | 2026-12-15 | Architect |
| ADR-011 | ML Framework: scikit-learn + XGBoost | ✅ Accepted | 2026-12-15 | Architect |
| ADR-012 | Containerization: Docker Compose (dev) | ✅ Accepted | 2026-12-15 | Architect |
| ADR-013 | Testing: pytest + Vitest + Playwright | ✅ Accepted | 2026-12-15 | Architect |
| ADR-014 | Simulation-First: All External Systems Mocked | ✅ Accepted | 2026-12-15 | Architect |
| ADR-015 | Event-Driven Architecture: Domain Events | ✅ Accepted | 2026-12-15 | Architect |
| ADR-016 | Soft Deletes + Audit Logs on All Entities | ✅ Accepted | 2026-12-15 | Architect |
| ADR-017 | Idempotency Keys on Mutating Endpoints | ✅ Accepted | 2026-12-15 | Architect |
| ADR-018 | Database: 16 ENUM Types for All Status/Category Fields | ✅ Accepted | 2026-12-16 | Architect |
| ADR-019 | Database: 7 Consolidated Alembic Migrations | ✅ Accepted | 2026-12-16 | Architect |
| ADR-020 | Database: Optimistic Locking on All Mutable Tables | ✅ Accepted | 2026-12-16 | Architect |
| ADR-021 | Database: Hash-Chain Audit Logs with pg_partman | ✅ Accepted | 2026-12-16 | Architect |
| ADR-022 | Database: Partial Unique Indexes for Soft Delete Safety | ✅ Accepted | 2026-12-16 | Architect |
| ADR-023 | Database: Exclusion Constraints for Crew Shift Overlaps | ✅ Accepted | 2026-12-16 | Architect |
| ADR-024 | Database: Dispatch as Single Source of Truth | ✅ Accepted | 2026-12-16 | Architect |
| ADR-025 | Database: Hospital Beds as Source of Truth (No Denormalization) | ✅ Accepted | 2026-12-16 | Architect |
| ADR-026 | Database: Dispatch Crew Assignment History Table | ✅ Accepted | 2026-12-16 | Architect |
| ADR-027 | Database: Computed Column for Bed Occupancy | ✅ Accepted | 2026-12-16 | Architect |

---

## ADR-001: API Framework — FastAPI

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need a modern, high-performance Python API framework for the backend. Requirements: async support, automatic OpenAPI docs, type safety, good ecosystem.

### Alternatives Considered
| Framework | Pros | Cons |
|-----------|------|------|
| **FastAPI** | Async native, Pydantic integration, auto-docs, fast, growing ecosystem | Newer (but stable) |
| **Django REST Framework** | Mature, batteries included, admin | Sync-first, heavier, less flexible |
| **Flask** | Simple, flexible | No async native, manual docs, less structure |
| **Starlette** | FastAPI's foundation | Too low-level; reinventing wheels |

### Decision
**Use FastAPI** for the backend API.

### Consequences
- **Positive:** High performance, excellent developer experience, automatic API documentation, strong typing with Pydantic v2, async throughout
- **Negative:** Smaller talent pool than Django/Flask (mitigated by excellent docs)
- **Risks:** Breaking changes in 0.x → 1.0 (now stable at 0.100+)

### Implementation Notes
- Use `fastapi[standard]` for all extras
- Dependency injection for DB, auth, services
- Pydantic v2 for all schemas
- OpenAPI at `/docs` and `/redoc`

---

## ADR-002: Database — PostgreSQL + PostGIS

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, DBA  

### Context
Need a robust relational database with geospatial capabilities for ambulance tracking, hospital locations, and routing.

### Alternatives Considered
| Database | Pros | Cons |
|----------|------|------|
| **PostgreSQL + PostGIS** | ACID, mature, powerful GIS, JSONB, partitioning, open source | Operational complexity |
| **MySQL + Spatial** | Simpler ops | Weaker GIS, no JSONB (until 8.0), less advanced |
| **MongoDB** | GeoJSON native, flexible schema | No ACID transactions (until recently), weaker relational |
| **TimescaleDB** | Time-series optimized | Overkill; PostGIS extension available on vanilla PG |

### Decision
**Use PostgreSQL 15+ with PostGIS 3.4+** as primary database.

### Consequences
- **Positive:** Industry standard for GIS, full SQL + NoSQL (JSONB), partitioning for audit logs, strong ecosystem
- **Negative:** Requires PostGIS extension; more complex than MySQL
- **Risks:** Version compatibility (PG 15 + PostGIS 3.4 tested)

### Implementation Notes
- SRID 4326 (WGS84) for all geometry
- GIST indexes on all geography columns
- Partitioned `audit_logs` by month
- `pgcrypto` for field-level encryption

---

## ADR-003: ORM — SQLAlchemy 2.0 Async

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need an ORM that works with async FastAPI, provides type safety, and supports PostgreSQL/PostGIS fully.

### Alternatives Considered
| ORM | Pros | Cons |
|-----|------|------|
| **SQLAlchemy 2.0** | Async native, mature, full PostGIS support, type hints, flexible | Learning curve for 2.0 patterns |
| **Tortoise ORM** | Django-like, async native | Less mature, weaker PostGIS support |
| **Prisma (Python)** | Type-safe, modern | Early stage, limited PostGIS |
| **Raw SQL / asyncpg** | Full control, fastest | Boilerplate, no migration management |

### Decision
**Use SQLAlchemy 2.0 (async)** with `sqlalchemy[asyncio]`.

### Consequences
- **Positive:** Best-in-class PostgreSQL support, async throughout, excellent type hints with Mapped[], Alembic integration
- **Negative:** 2.0 API differs from 1.4; team learning curve
- **Risks:** PostGIS dialect requires `geoalchemy2`

### Implementation Notes
- Use `AsyncSession` and `async_engine`
- Models use `Mapped[]` and `mapped_column()`
- `geoalchemy2` for Geography/Geometry types
- Alembic for migrations (async compatible)

---

## ADR-004: Cache/Realtime — Redis 7

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need caching, session storage, pub/sub for WebSocket, and Celery broker.

### Alternatives Considered
| Solution | Pros | Cons |
|----------|------|------|
| **Redis 7** | Pub/sub, streams, Lua scripting, clustering, mature | Single-threaded (but fast) |
| **Valkey** | Redis fork, open governance | Newer, less proven |
| **Memcached** | Simple, fast | No pub/sub, no persistence, no streams |
| **PostgreSQL LISTEN/NOTIFY** | No extra dependency | Limited scaling, no TTL, no clustering |

### Decision
**Use Redis 7** for cache, sessions, pub/sub, and Celery broker.

### Consequences
- **Positive:** Single tool for multiple needs, pub/sub for WebSocket channels, streams for event sourcing, Redis Cluster for scaling
- **Negative:** Additional infrastructure component
- **Risks:** Memory pressure; configure `maxmemory-policy allkeys-lru`

### Implementation Notes
- 16 databases: 0=sessions, 1=cache, 2=pubsub, 3=celery, 10=test
- TLS in production
- `redis-py` async client

---

## ADR-005: Message Queue — RabbitMQ

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need reliable message queue for async tasks (notifications, reports, GPS simulation) and event-driven communication.

### Alternatives Considered
| Queue | Pros | Cons |
|-------|------|------|
| **RabbitMQ** | Reliable, dead-letter, management UI, multiple protocols, mature | Erlang runtime, more complex than Redis |
| **Redis Streams** | Already have Redis, simpler | Less reliable, no dead-letter, no management UI |
| **Apache Kafka** | High throughput, replay, log retention | Overkill, operational complexity, JVM |
| **Celery + Redis** | Simple | Redis as broker less reliable |

### Decision
**Use RabbitMQ 3.12+** for task queue and domain events.

### Consequences
- **Positive:** Enterprise-grade reliability, dead-letter exchanges, message TTL, priority queues, excellent monitoring
- **Negative:** Additional service; Erlang runtime
- **Risks:** Network partition handling; configure quorum queues

### Implementation Notes
- Exchanges: `domain.events` (topic), `notifications` (direct), `tasks` (direct)
- Quorum queues for durability
- Dead-letter exchange for failed messages
- Management plugin for monitoring

---

## ADR-006: Frontend Framework — Next.js 14 App Router

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Frontend Lead  

### Context
Need a React framework with SSR, good performance, and modern patterns for the multi-dashboard application.

### Alternatives Considered
| Framework | Pros | Cons |
|-----------|------|------|
| **Next.js 14 App Router** | RSC, SSR, streaming, Turbopack, great DX | App Router learning curve |
| **Remix** | Web standards, nested routes | Smaller ecosystem |
| **Vite + React Router** | Simple, fast | No SSR, manual setup |
| **Astro** | Islands, fast | Less suited for dashboards |

### Decision
**Use Next.js 14 with App Router** (React 18, Server Components).

### Consequences
- **Positive:** Best-in-class React framework, RSC reduces bundle, streaming for dashboards, Turbopack fast dev, excellent TypeScript support
- **Negative:** App Router paradigm shift; caching complexity
- **Risks:** Hydration mismatches; use `use client` wisely

### Implementation Notes
- `(auth)` and `(dashboard)` route groups
- Server Components by default; `use client` for interactive
- TanStack Query for server state
- Tailwind CSS + Radix UI for components

---

## ADR-007: State Management — Zustand + TanStack Query

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Frontend Lead  

### Context
Need client state (UI, auth) and server state (API data) management.

### Alternatives Considered
| Solution | Pros | Cons |
|----------|------|------|
| **Zustand + TanStack Query** | Lightweight, unopinionated, great server state, no boilerplate | Two libraries |
| **Redux Toolkit** | Powerful, devtools, opinionated | Boilerplate, overkill for server state |
| **Jotai** | Atomic, React-native | Less familiar |
| **React Context + useReducer** | Built-in | Manual caching, no deduping |

### Decision
**Zustand for client state, TanStack Query for server state.**

### Consequences
- **Positive:** Minimal bundle, excellent separation of concerns, TanStack Query handles caching/deduping/invalidation automatically
- **Negative:** Two patterns to learn
- **Risks:** Over-fetching if queries not structured well

### Implementation Notes
- Zustand stores: `authStore`, `uiStore`, `mapStore`
- TanStack Query: `apiClient` with `queryClient` provider
- Invalidation on mutations via `queryClient.invalidateQueries()`

---

## ADR-008: Maps — Mapbox (Primary) / Leaflet (Fallback)

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Frontend Lead  

### Context
Need interactive maps for dispatcher dashboard, EMT navigation, citizen tracking.

### Alternatives Considered
| Map | Pros | Cons |
|-----|------|------|
| **Mapbox GL JS** | Beautiful, performant, 3D, great SDK | Cost at scale (free tier: 50k/month) |
| **Leaflet + OSM** | Free, open source, mature plugins | Less pretty, no 3D, older API |
| **Google Maps JS** | Best data, familiar | Expensive, restrictive TOS |
| **MapLibre** | Open source Mapbox fork | Less polished, fewer plugins |

### Decision
**Mapbox GL JS as primary; Leaflet + OpenStreetMap as free fallback.**

### Consequences
- **Positive:** Best UX for demo; free fallback for cost control
- **Negative:** Two map implementations; feature parity effort
- **Risks:** Mapbox token required; free tier limits

### Implementation Notes
- Abstract map interface: `MapProvider` with `MapboxProvider` / `LeafletProvider`
- Same marker/layer API for both
- Demo uses Mapbox; CI uses Leaflet

---

## ADR-009: Routing — OSRM (Self-Hosted)

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need turn-by-turn routing for ambulance navigation and ETA calculation.

### Alternatives Considered
| Routing | Pros | Cons |
|---------|------|------|
| **OSRM (self-hosted)** | Free, OpenStreetMap data, fast, configurable profiles | Self-hosted, data freshness |
| **Mapbox Directions** | Integrated, high quality | Cost, rate limits |
| **Google Directions** | Best data | Expensive |
| **Valhalla** | Advanced features, multi-modal | Heavier, complex setup |

### Decision
**Self-host OSRM (Open Source Routing Machine) with car/emergency profiles.**

### Consequences
- **Positive:** Free, unlimited, customizable for emergency vehicles, OpenStreetMap data
- **Negative:** Self-hosted infrastructure; data updates manual
- **Risks:** OSM data quality varies; emergency profile needs tuning

### Implementation Notes
- Docker: `osrm/osrm-backend` with local OSM extract
- Profiles: `car.lua` + `emergency.lua` (higher speeds, different penalties)
- API: `http://localhost:5000/route/v1/driving/{coordinates}`
- Mock in tests; real in demo

---

## ADR-010: Authentication — JWT RS256 + OAuth2

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Security Lead  

### Context
Need stateless, scalable authentication with role-based access control.

### Alternatives Considered
| Auth | Pros | Cons |
|------|------|------|
| **JWT RS256** | Stateless, standard, asymmetric keys, scalable | Token size, revocation complexity |
| **JWT HS256** | Simpler | Shared secret; compromise = all tokens |
| **Session/Cookie** | Simple revocation | Stateful, scaling complexity |
| **OAuth2/OIDC (Keycloak/Auth0)** | Enterprise features | Overkill for demo; external dependency |

### Decision
**JWT with RS256 (asymmetric) + OAuth2 password grant for login.**

### Consequences
- **Positive:** No shared secret, key rotation possible, standard, works with microservices
- **Negative:** Token revocation requires blocklist or short TTL; larger tokens
- **Risks:** Key management; use short access tokens (15min) + refresh tokens

### Implementation Notes
- Access token: 15 min, Refresh token: 7 days (30d with remember_me)
- RS256 keys: `openssl genrsa -out private.pem 2048`
- HttpOnly Secure cookies for refresh; memory for access (web)
- Claims: `sub`, `role`, `hospital_id`, `permissions[]`, `jti`

---

## ADR-011: ML Framework — scikit-learn + XGBoost

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, ML Engineer  

### Context
Need ML for triage priority scoring and dispatch optimization (Phases 11-12).

### Alternatives Considered
| Framework | Pros | Cons |
|-----------|------|------|
| **scikit-learn + XGBoost** | No GPU needed, fast inference, mature, explainable | Less deep learning capability |
| **PyTorch/TensorFlow** | Deep learning, GPU acceleration | Overkill, heavier, GPU needed for training |
| **LightGBM/CatBoost** | Fast, categorical support | Similar to XGBoost |
| **ONNX Runtime** | Cross-platform inference | Extra conversion step |

### Decision
**scikit-learn for preprocessing/pipelines + XGBoost for gradient boosting models.**

### Consequences
- **Positive:** Runs on CPU, fast inference (<10ms), SHAP explainability, model serialization with joblib
- **Negative:** No deep learning (not needed for tabular data)
- **Risks:** Model drift; retraining pipeline needed

### Implementation Notes
- Models saved as `.pkl` (joblib) or ONNX
- Inference API loads model at startup
- Training pipeline in `scripts/train_*.py`
- Versioned in `triage_models` table

---

## ADR-012: Containerization — Docker Compose (Development)

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, DevOps  

### Context
Need consistent development environment and demo deployment.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Docker Compose** | Simple, single file, all services, great for demo | Not production orchestration |
| **Kubernetes (kind/k3d)** | Production-like | Overkill for dev/demo |
| **Local processes** | Fastest iteration | Environment drift, no isolation |
| **Dev Containers (VS Code)** | Consistent IDE | Requires VS Code |

### Decision
**Docker Compose for development and demo deployment.**

### Consequences
- **Positive:** Single command startup (`docker compose up`), consistent across team, easy demo deployment
- **Negative:** Not production-grade orchestration
- **Risks:** Volume permissions on Windows; use named volumes

### Implementation Notes
- Services: postgres, redis, rabbitmq, backend, frontend, osrm (optional)
- `.env` for configuration
- `docker-compose.demo.yml` for demo with pre-seeded data
- Health checks on all services

---

## ADR-013: Testing — pytest + Vitest + Playwright

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, QA Lead  

### Context
Need comprehensive testing strategy across backend, frontend, and E2E.

### Alternatives Considered
| Layer | Choice | Alternatives |
|-------|--------|--------------|
| **Backend Unit/Integration** | pytest | unittest, nose2 |
| **Frontend Unit** | Vitest | Jest |
| **E2E** | Playwright | Cypress, Selenium |

### Decision
**pytest (backend), Vitest (frontend unit), Playwright (E2E).**

### Consequences
- **Positive:** Modern, fast, great TypeScript support, parallel execution, excellent debugging
- **Negative:** Three tools to configure
- **Risks:** Playwright browser installs in CI; use `@playwright/test` with `browsers: ['chromium']`

### Implementation Notes
- Backend: `pytest -m "unit or integration"` in CI
- Frontend: `vitest run` + `playwright test`
- Coverage targets: 80% unit, 60% integration
- Fixtures: Factory Boy (backend), MSW (frontend API mocking)

---

## ADR-014: Simulation-First — All External Systems Mocked

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Product Manager  

### Context
Product-a-thon prototype; no real integrations with 911, hospitals, telematics.

### Decision
**Mock ALL external systems:** GPS, hospital beds, routing, FHIR/HL7, SMS, push, weather, traffic.

### Consequences
- **Positive:** Full control for demo, no external dependencies, deterministic scenarios, safety
- **Negative:** Mock fidelity must be high for credible demo
- **Risks:** "Works in demo but not production" — document integration points clearly

### Implementation Notes
- Adapter pattern for each external system
- Mock implementations in `backend/app/adapters/`
- Configurable via `MOCK_*=true` env vars
- Demo seeds provide realistic simulated data

---

## ADR-015: Event-Driven Architecture — Domain Events

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need loose coupling between services (dispatch, fleet, hospital, notifications) and real-time updates.

### Decision
**Use domain events** published to RabbitMQ/Redis for all significant state changes.

### Consequences
- **Positive:** Decoupled services, audit trail, replayability, real-time WebSocket via Redis pub/sub
- **Negative:** Eventual consistency; complexity in ordering
- **Risks:** Event schema evolution; use versioned events

### Implementation Notes
- Event schema: `event_id`, `event_type`, `timestamp`, `source_service`, `payload`, `correlation_id`, `causation_id`
- Core events: `RequestCreated`, `RequestAssigned`, `AmbulanceStatusChanged`, `HospitalBedUpdated`, `HandoffCompleted`
- Consumers: Notification service, Analytics service, WebSocket broadcaster
- Outbox pattern for reliability (future)

---

## ADR-016: Soft Deletes + Audit Logs on All Entities

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Security Lead  

### Context
Need data retention, compliance, and ability to recover from accidental deletes.

### Decision
**All tables (except audit_logs) have `deleted_at` timestamp; all mutations logged to immutable `audit_logs`.**

### Consequences
- **Positive:** Compliance-ready, accidental delete recovery, full history
- **Negative:** Query complexity (always filter `deleted_at IS NULL`), storage growth
- **Risks:** Unique constraints need partial indexes; application must enforce soft delete

### Implementation Notes
- Base model mixin: `id`, `created_at`, `updated_at`, `deleted_at`, `created_by`
- Partial unique indexes: `WHERE deleted_at IS NULL`
- Audit log: append-only, partitioned by month, hash chain for integrity
- PII fields hashed in audit payload

---

## ADR-017: Idempotency Keys on Mutating Endpoints

**Status:** ✅ Accepted  
**Date:** 2026-12-15  
**Deciders:** Architect, Backend Lead  

### Context
Need safe retry behavior for network failures, especially on dispatch assignments.

### Decision
**Require `Idempotency-Key` header on all POST/PATCH/DELETE endpoints; store response for 24h.**

### Consequences
- **Positive:** Safe retries, duplicate prevention, exactly-once semantics
- **Negative:** Client must generate keys; storage overhead
- **Risks:** Key collision (use UUID v4); storage growth (TTL 24h)

### Implementation Notes
- Middleware extracts key, checks Redis, returns cached response if exists
- Key format: UUID v4
- Response includes `Idempotency-Replay: true` header on replay
- Not required on idempotent-by-nature endpoints (GET, PUT full replace)

---

## ADR-018: Database — 16 ENUM Types for All Status/Category Fields

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, DBA  

### Context
Need type-safe, constrained values for all status fields (request priority, ambulance status, dispatch status, hospital diversion, ward types, bed status, crew roles, license types, readiness, notification types/channels/statuses, override/cancellation reasons, audit operations).

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **PostgreSQL ENUM types** | Type-safe, self-documenting, constraint at DB level, fast | Schema changes require ALTER TYPE; migration complexity |
| **CHECK constraints with VARCHAR** | Flexible, easy to add values | No type safety, verbose constraints, slower |
| **Reference tables (FK)** | Fully normalized, easy to add | Join overhead, more tables, overkill for static lists |
| **Application-level only** | Simple migrations | No DB enforcement; data integrity risk |

### Decision
**Use PostgreSQL ENUM types for all 16 status/category domains.** Defined in migration `001_enums`.

### Consequences
- **Positive:** Strong typing at DB level, self-documenting schema, fast comparison, prevents invalid values
- **Negative:** Adding values requires `ALTER TYPE ... ADD VALUE` (cannot remove); must coordinate with code
- **Risks:** Migration ordering (ENUMs must exist before tables); use dedicated migration 001

### Implementation Notes
- All 16 ENUMs created in `001_enums` migration
- Python enums in `app/models/enums.py` mirror DB exactly
- `ambulance_status` has 9 values (most complex)
- `ward_type` has 10 values (ED, TRAUMA, ICU, CCU, PICU, NICU, MED_SURG, PSYCH, BURN, STEP_DOWN)

---

## ADR-019: Database — 7 Consolidated Alembic Migrations

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, DBA  

### Context
Original plan had 17 migrations (one per table). Need to balance atomicity with manageability.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **17 migrations (1 per table)** | Granular rollback, clear history | Too many files; dependency management complex |
| **1 massive migration** | Simple | Hard to review; all-or-nothing rollback |
| **7 consolidated migrations** | Logical grouping, manageable count, clear dependencies | Cross-table FKs need careful ordering |

### Decision
**7 consolidated migrations grouped by domain:**
1. `001_enums` — All ENUM types + extensions
2. `002_core_auth` — users, service_accounts
3. `003_hospitals_beds` — hospitals, hospital_beds
4. `004_ambulances_crew` — ambulances, crew_members, ambulance_crew_assignments
5. `005_requests_dispatches` — emergency_requests, dispatches, dispatch_crew_assignments
6. `006_hospital_workflow` — incoming_patients, handovers
7. `007_audit_notifications` — audit_logs, notifications, views, triggers

### Consequences
- **Positive:** Logical domain boundaries, manageable review, clear dependency graph, supports partial rollback
- **Negative:** Some migrations touch multiple tables; must maintain FK order within
- **Risks:** Cross-migration FKs (e.g., dispatches → ambulances) require correct down_revision ordering

### Implementation Notes
- Migration 004 depends on both 002 and 003 (multi-parent)
- Migration 005 depends on 004
- All migrations have full downgrade() for rollback testing
- Use `alembic revision --autogenerate` for future schema changes

---

## ADR-020: Database — Optimistic Locking on All Mutable Tables

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, Backend Lead  

### Context
Need concurrency control for high-contention resources (ambulance status, bed availability, dispatch updates) without pessimistic locking overhead.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Optimistic locking (version column)** | No locks, scales well, simple | Application must handle conflicts; retry logic needed |
| **Pessimistic locking (SELECT FOR UPDATE)** | Strong consistency | Contention, deadlock risk, reduces throughput |
| **Application-level only** | No schema change | Race conditions; no DB enforcement |
| **Row version (PostgreSQL xmin)** | Built-in | Not portable; tied to transaction IDs |

### Decision
**Add `version INTEGER NOT NULL DEFAULT 1` column to all mutable tables; increment on every UPDATE.**

### Consequences
- **Positive:** Zero lock overhead, scales horizontally, DB-enforced conflict detection, works with connection pooling
- **Negative:** Application must catch `StaleDataError` and retry; 409 Conflict responses needed
- **Risks:** Lost updates if not handled; all UPDATE statements must include `version = version + 1`

### Implementation Notes
- Base mixin `VersionMixin` adds column to all models
- SQLAlchemy `@version_id_col` with `version_id_generator=lambda v: v + 1`
- Trigger not needed; ORM handles increment
- API returns 409 with `Retry-After` on conflict

---

## ADR-021: Database — Hash-Chain Audit Logs with pg_partman

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, Security Lead  

### Context
Need immutable, tamper-evident audit trail for compliance (HIPAA/GDPR design targets) with efficient retention.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Hash-chain audit logs + partitioning** | Tamper-evident, efficient retention, queryable | Complex trigger, advisory lock overhead |
| **Append-only table (no chain)** | Simple | No integrity verification |
| **WAL/Logical replication** | No app changes | Not queryable; operational complexity |
| **External audit service** | Separation of concerns | Latency, additional infrastructure |

### Decision
**Partitioned `audit_logs` table with SHA256 hash chain (payload_hash + previous_hash) using `pg_partman` for monthly partitions.**

### Consequences
- **Positive:** Cryptographic integrity (any tampering breaks chain), efficient monthly partition drop for retention, queryable for investigations
- **Negative:** Trigger complexity, `pg_advisory_xact_lock` for concurrent chain updates, write overhead
- **Risks:** Hash chain verification must be automated; partition management via partman

### Implementation Notes
- Migration 007 creates `audit_logs` with `(id, created_at)` composite PK
- `partman.create_parent()` with 1-month intervals, 12 pre-created partitions
- Trigger `audit_trigger_fn()` on all tables uses `pg_advisory_xact_lock(hashtext(table||record))`
- PII fields hashed in payload; `correlation_id` for request tracing
- Verification query: `SELECT * FROM audit_logs WHERE previous_hash != LAG(payload_hash) OVER (PARTITION BY table_name, record_id ORDER BY created_at)`

---

## ADR-022: Database — Partial Unique Indexes for Soft Delete Safety

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, DBA  

### Context
Soft deletes (`deleted_at` timestamp) require unique constraints that only apply to active records.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Partial unique indexes** | DB-enforced, no app logic, efficient | PostgreSQL-specific; cannot reference in FK |
| **Application-level checks** | Portable | Race conditions; no DB guarantee |
| **Separate archive table** | Clean active table | Complex moves; FK breaks |
| **Unique constraint on (key, deleted_at)** | Standard SQL | `deleted_at` NULL ≠ NULL in unique check |

### Decision
**Use partial unique indexes: `CREATE UNIQUE INDEX ... WHERE deleted_at IS NULL` on all business keys.**

### Consequences
- **Positive:** DB-enforced uniqueness for active records only, allows reusing emails/vehicle_ids after delete, no app logic needed
- **Negative:** Cannot be referenced by foreign keys (PostgreSQL limitation); FKs must reference full table
- **Risks:** Application must filter `deleted_at IS NULL` in all queries

### Implementation Notes
- Applied to: `users.email_hash`, `ambulances.vehicle_id/plate/call_sign`, `hospitals.(name,location)`, `ambulance_crew_assignments.(ambulance_id,crew_member_id,shift_start)`, `dispatch_crew_assignments.(dispatch_id,crew_member_id)` (active only)
- Naming convention: `ux_{table}_{columns}_active`

---

## ADR-023: Database — Exclusion Constraints for Crew Shift Overlaps

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, DBA  

### Context
Crew members cannot have overlapping shifts on the same or different ambulances.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Exclusion constraint (btree_gist)** | DB-enforced, handles ranges, declarative | Requires `btree_gist` extension; GIST index overhead |
| **Application-level check** | Portable | Race conditions; complex to get right |
| **Trigger function** | Flexible | Row-level trigger overhead; harder to maintain |
| **Separate schedule table** | Normalized | Over-engineering |

### Decision
**Use PostgreSQL exclusion constraint with `btree_gist` on `ambulance_crew_assignments`:**
```sql
EXCLUDE USING GIST (
    crew_member_id WITH =,
    tstzrange(shift_start, shift_end) WITH &&
) WHERE (is_active = true)
```

### Consequences
- **Positive:** Declarative, handles all overlap cases (start/end inside, contains, equals), DB-enforced, no race conditions
- **Negative:** Requires `btree_gist` extension; GIST index larger than B-tree; partial index syntax
- **Risks:** Migration must create extension first; downgrade drops constraint before extension

### Implementation Notes
- Migration 001 creates `btree_gist` extension
- Migration 004 adds exclusion constraint on `ambulance_crew_assignments`
- Partial: only applies when `is_active = true` (cancelled shifts don't block)
- Tested with concurrent inserts in test suite

---

## ADR-024: Database — Dispatch as Single Source of Truth

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, Product Manager  

### Context
Need to link emergency_requests → ambulances → hospitals without duplication or inconsistency.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Dispatch table (1:1 with request)** | Single source, clear ownership, audit trail | Extra table |
| **Embed in emergency_requests** | Fewer joins | Request becomes mutable after creation; violates immutability |
| **Separate ambulance_request + hospital_request** | Normalized | Complex joins; no single status |
| **Event sourcing only** | Full history | Overkill; query complexity |

### Decision
**Create `dispatches` table as the single source of truth** with:
- `request_id` UNIQUE FK → emergency_requests (one dispatch per request)
- `ambulance_id` FK → ambulances
- `hospital_id` FK → hospitals (nullable initially)
- Full status lifecycle timestamps
- Trigger propagates status to `emergency_requests`

### Consequences
- **Positive:** Clear ownership, complete audit trail, dispatcher override capture, status propagation via trigger
- **Negative:** Extra join for request+dispatch; trigger coupling
- **Risks:** Circular dependency risk (request → dispatch → request); trigger must be careful

### Implementation Notes
- Migration 005 creates dispatches with comprehensive status timestamps
- Check constraint `ck_dispatches_status_timestamps` enforces temporal consistency
- Trigger `trg_dispatch_status_propagation` syncs `request.status = dispatch.status`
- Dispatcher override fields: `override_reason`, `override_notes`

---

## ADR-025: Database — Hospital Beds as Source of Truth (No Denormalization)

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, DBA  

### Context
Hospitals need real-time bed availability by ward. Original design denormalized counts on `hospitals` table.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Normalized hospital_beds (source of truth)** | Single source, granular, computed occupancy, triggers | Joins for aggregates |
| **Denormalized counts on hospitals** | Fast reads | Sync complexity, race conditions, stale data |
| **Materialized view** | Fast reads, consistent | Refresh lag; not real-time |
| **Redis cache + DB** | Fast | Cache invalidation complexity |

### Decision
**`hospital_beds` table is the sole source of truth.** `hospitals` table has NO bed counts. Availability computed via view `hospital_bed_availability`. Handover trigger decrements `available`.

### Consequences
- **Positive:** Zero sync bugs, computed `occupied = total - available` (STORED), trigger on handover auto-updates, view for dashboard aggregates
- **Negative:** Joins needed for hospital-level summaries; view query cost
- **Risks:** High contention on `hospital_beds.available`; optimistic locking + `WHERE available > 0` handles it

### Implementation Notes
- `occupied` is `GENERATED ALWAYS AS (total - available) STORED`
- Check constraints: `total > 0`, `available BETWEEN 0 AND total`
- Trigger `trg_handover_complete` atomically decrements bed on handover
- View `hospital_bed_availability` aggregates by hospital+ward

---

## ADR-026: Database — Dispatch Crew Assignment History Table

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, Product Manager  

### Context
Need historical record of which crew members were assigned to each dispatch (for liability, compliance, shift reporting).

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Separate history table (`dispatch_crew_assignments`)** | Full history, partial unique for active, audit trail | Extra table |
| **JSONB array on dispatches** | Simple | No FK enforcement, hard to query, no history |
| **Reuse ambulance_crew_assignments** | Less tables | Semantic mismatch; shift ≠ dispatch |
| **Audit log only** | Already exists | Not queryable for crew reports |

### Decision
**Create `dispatch_crew_assignments` table** with partial unique index on active assignments and trigger to auto-unassign on dispatch completion/cancellation.

### Consequences
- **Positive:** Complete crew history per dispatch, partial unique prevents duplicate active assignments, trigger auto-manages lifecycle, FK to crew_members for license verification
- **Negative:** Extra table; trigger coupling to dispatches
- **Risks:** Must handle crew reassignment mid-dispatch (update unassigned_at, insert new)

### Implementation Notes
- Migration 005 creates table with `assigned_at`, `unassigned_at`, `unassigned_by`
- Partial unique: `ux_dispatch_crew_assignments_active` WHERE `unassigned_at IS NULL`
- Trigger `trg_dispatch_crew_management` on dispatches UPDATE:
  - On `status = 'cancelled'` or `'completed'`: set `unassigned_at = NOW()` for all active
- Reassignment: UPDATE old row `unassigned_at`, INSERT new row

---

## ADR-027: Database — Computed Column for Bed Occupancy

**Status:** ✅ Accepted  
**Date:** 2026-12-16  
**Deciders:** Architect, DBA  

### Context
`hospital_beds` needs `occupied` count that always equals `total - available`.

### Alternatives Considered
| Approach | Pros | Cons |
|----------|------|------|
| **Generated column (STORED)** | Always consistent, queryable, indexed, no app logic | PostgreSQL 12+ only; storage overhead |
| **Application-managed** | Portable | Race conditions; bug surface |
| **Trigger-maintained column** | Pre-PG12 compatible | Trigger overhead; complexity |
| **View-only computation** | No storage | Not indexable; slower queries |

### Decision
**Use `GENERATED ALWAYS AS (total - available) STORED` for `occupied` column.**

### Consequences
- **Positive:** Mathematically guaranteed consistency, indexable, queryable, zero app logic, works with triggers
- **Negative:** Slight storage overhead (8 bytes/row); PostgreSQL 12+ required
- **Risks:** None significant; well-supported feature

### Implementation Notes
- Migration 003: `occupied INTEGER GENERATED ALWAYS AS (total - available) STORED`
- Can be indexed for "find fully occupied wards" queries
- Trigger on handover updates `available`; `occupied` auto-updates

---

## Pending Decisions (To Be Made)

| ADR | Topic | Target Phase | Context Needed |
|-----|-------|--------------|----------------|
| ADR-018 | Production Orchestration: K8s vs Cloud Run vs ECS | Post-demo | Scale requirements |
| ADR-019 | Multi-Region Strategy | Post-demo | Geographic scope |
| ADR-020 | Real Integrations: FHIR/HL7 Adapters | Phase 15+ | Partner requirements |
| ADR-021 | Native Mobile: React Native vs Flutter vs PWA | Phase 17+ | EMT feedback |
| ADR-022 | Advanced ML: Outcome Prediction | Phase 18+ | Data availability |

---

*Add new ADRs as decisions are made. Never delete — only supersede with new ADR.*