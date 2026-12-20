# LifeLink — System Architecture Proposal

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Author:** Senior Software Architect  
> **Reviewers:** Engineering, Product, Security  
> **Approval:** Required before Phase 2 implementation  

---

## 1. Architectural Principles

| Principle | Application |
|-----------|-------------|
| **Domain-Driven Design** | Bounded contexts: Dispatch, Fleet, Hospital, Patient, Analytics |
| **Clean Architecture** | Dependencies inward: Domain → Application → Infrastructure |
| **Event-Driven** | Core flows via domain events (RequestCreated, AmbulanceDispatched, etc.) |
| **CQRS Light** | Separate read models for dashboards/analytics |
| **Idempotency** | All mutating endpoints via `Idempotency-Key` header |
| **Observability First** | Structured logging, metrics, tracing from Day 1 |
| **Security by Design** | Validation at boundary, RBAC everywhere, audit by default |
| **Simulation by Default** | All external systems mocked; real integrations behind adapters |

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
├─────────────────┬─────────────────┬─────────────────┬───────────────────────┤
│  Citizen Web    │  Dispatcher     │  EMT Mobile     │  Hospital Web         │
│  (Next.js)      │  Dashboard      │  (PWA)          │  (Next.js)            │
└────────┬────────┴────────┬────────┴────────┬────────┴───────────┬────────────┘
         │                 │                 │                    │
         ▼                 ▼                 ▼                    ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           API GATEWAY / LOAD BALANCER                        │
│                         (nginx / Cloudflare / ALB)                          │
└────────────────────────────────────┬────────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          APPLICATION LAYER (FastAPI)                         │
├──────────────────┬──────────────────┬──────────────────┬────────────────────┤
│  Auth Service    │  Dispatch Svc    │  Fleet Service   │  Hospital Service  │
│  (JWT, RBAC)     │  (Engine, Queue) │  (Tracking,      │  (Beds, Alerts,   │
│                  │                  │   Status, Crew)  │   Handoff)         │
├──────────────────┼──────────────────┼──────────────────┼────────────────────┤
│  Patient Service │  Notification    │  Analytics Svc   │  AI/ML Service     │
│  (Requests,      │  Hub             │  (Metrics,       │  (Triage,        │
│   Tracking)      │  (WS, SMS,       │   Reports,       │   Dispatch,       │
│                  │   Push, Email)   │   Forecasting)   │   Forecasting)    │
└──────────────────┴──────────────────┴──────────────────┴────────────────────┘
                                     │
                    ┌────────────────┼────────────────┐
                    ▼                ▼                ▼
┌──────────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐
│  PostgreSQL      │ │  Redis       │ │  RabbitMQ    │ │  Object Storage  │
│  (Primary DB,    │ │  (Cache,     │ │  (Event Bus, │ │  (S3/MinIO -     │
│   PostGIS)       │ │   Sessions,  │ │   Tasks)     │ │   Exports,       │
│                  │ │   Pub/Sub)   │ │              │ │   Assets)        │
└──────────────────┘ └──────────────┘ └──────────────┘ └──────────────────┘
```

---

## 3. Bounded Contexts

### 3.1 Dispatch Context (Core)
**Responsibility:** Emergency request lifecycle, dispatch decisions, queue management  
**Entities:** `EmergencyRequest`, `Dispatch`, `DispatchRecommendation`  
**Events Published:** `RequestCreated`, `RequestAssigned`, `RequestStatusChanged`, `DispatchCompleted`  
**Events Consumed:** `AmbulanceStatusChanged`, `HospitalDiverted`, `HospitalBedUpdated`

### 3.2 Fleet Context
**Responsibility:** Ambulance registry, location tracking, crew management, status  
**Entities:** `Ambulance`, `CrewMember`, `AmbulanceLocation`, `Shift`  
**Events Published:** `AmbulanceLocationUpdated`, `AmbulanceStatusChanged`, `CrewAssigned`  
**Events Consumed:** `RequestAssigned`, `DispatchCompleted`

### 3.3 Hospital Context
**Responsibility:** Hospital registry, bed capacity, pre-arrival alerts, handoff  
**Entities:** `Hospital`, `HospitalBed`, `IncomingPatient`, `Handoff`  
**Events Published:** `HospitalBedUpdated`, `HospitalReadinessChanged`, `HandoffCompleted`  
**Events Consumed:** `RequestAssigned`, `RequestStatusChanged`

### 3.4 Patient Context
**Responsibility:** Citizen request intake, tracking view, feedback  
**Entities:** `EmergencyRequest` (read model), `PatientFeedback`  
**Events Published:** `RequestSubmitted`  
**Events Consumed:** `RequestStatusChanged`, `AmbulanceLocationUpdated`

### 3.5 Analytics Context
**Responsibility:** Metrics, reporting, forecasting, model training  
**Entities:** `MetricSnapshot`, `Forecast`, `ModelVersion`  
**Events Consumed:** All domain events (via event store)

---

## 4. Data Architecture

### 4.1 Primary Database: PostgreSQL + PostGIS
```
┌─────────────────────────────────────────────────────────────────┐
│                      POSTGRESQL CLUSTER                          │
├─────────────────────────────────────────────────────────────────┤
│  Schemas:                                                        │
│  ├── public          → Core tables (users, requests, etc.)      │
│  ├── dispatch        → Dispatch context tables                  │
│  ├── fleet           → Fleet context tables                     │
│  ├── hospital        → Hospital context tables                  │
│  ├── analytics       → Analytics context tables                 │
│  └── audit           → Immutable audit logs                     │
├─────────────────────────────────────────────────────────────────┤
│  Extensions:                                                     │
│  ├── postgis         → Geospatial (locations, routing)          │
│  ├── pgcrypto        → Encryption functions                     │
│  ├── uuid-ossp       → UUID generation                          │
│  └── pg_stat_statements → Query performance monitoring          │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Redis Data Structures
| Database | Purpose | TTL | Key Pattern |
|----------|---------|-----|-------------|
| 0 | Sessions, rate limiting | 15m/7d | `session:{token}`, `ratelimit:{ip}:{endpoint}` |
| 1 | Caching (hospitals, config) | 5m-1h | `cache:hospitals`, `cache:config:{key}` |
| 2 | Pub/Sub (WebSocket channels) | — | `channel:requests`, `channel:ambulances` |
| 3 | Celery broker (tasks) | — | `celery:*` |
| 4 | WebSocket connection mapping | — | `ws:conn:{user_id}` |

### 4.3 RabbitMQ Exchanges/Queues
| Exchange | Type | Queues | Consumers |
|----------|------|--------|-----------|
| `domain.events` | Topic | `dispatch.events`, `fleet.events`, `hospital.events`, `analytics.events` | Each service |
| `notifications` | Direct | `sms.queue`, `push.queue`, `email.queue` | Notification workers |
| `tasks` | Direct | `high.priority`, `low.priority` | Celery workers |

---

## 5. API Design

### 5.1 REST Conventions
| Aspect | Standard |
|--------|----------|
| Base Path | `/api/v1/` |
| Versioning | URL path (`/api/v1/`, `/api/v2/`) |
| Resources | Plural kebab-case (`/emergency-requests`, `/ambulances`) |
| IDs | UUID (v4) in path |
| Filtering | Query params (`?status=pending&priority=critical`) |
| Pagination | `page`, `page_size` (max 100) |
| Sorting | `sort=-created_at,priority` |
| Errors | RFC 7807 Problem Details |
| Idempotency | `Idempotency-Key` header on POST/PATCH/DELETE |

### 5.2 WebSocket Protocol
```
Connection: wss://api.lifelink.example.com/ws?token={JWT}

Channels (subscribe via message):
  { "action": "subscribe", "channel": "requests" }
  { "action": "subscribe", "channel": "ambulances" }
  { "action": "subscribe", "channel": "hospitals" }
  { "action": "subscribe", "channel": "notifications" }

Messages (server → client):
  { "channel": "requests", "event": "created", "data": {...} }
  { "channel": "ambulances", "event": "location_updated", "data": {...} }
  { "channel": "notifications", "event": "new", "data": {...} }
```

### 5.3 Key Endpoints Summary

| Domain | Endpoints |
|--------|-----------|
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` |
| **Emergency Requests** | `POST /emergency-requests`, `GET /emergency-requests`, `GET /emergency-requests/{id}`, `PATCH /emergency-requests/{id}`, `POST /emergency-requests/{id}/cancel` |
| **Dispatch** | `GET /dispatch/recommend/{request_id}`, `POST /dispatch/assign`, `POST /dispatch/override` |
| **Ambulances** | `GET /ambulances`, `POST /ambulances`, `GET /ambulances/{id}`, `PATCH /ambulances/{id}`, `PATCH /ambulances/{id}/status`, `PATCH /ambulances/{id}/crew` |
| **Hospitals** | `GET /hospitals`, `POST /hospitals`, `GET /hospitals/{id}`, `GET /hospitals/{id}/beds`, `PATCH /hospitals/{id}/beds`, `POST /hospitals/{id}/readiness` |
| **Tracking** | `GET /tracking/{request_id}` (public) |
| **Analytics** | `GET /analytics/metrics`, `GET /analytics/forecast`, `GET /analytics/reports` |
| **AI** | `POST /ai/triage`, `GET /ai/dispatch-score/{request_id}` |
| **Notifications** | `GET /notifications`, `PATCH /notifications/preferences` |

---

## 6. Event Schema (Domain Events)

```json
{
  "event_id": "uuid",
  "event_type": "RequestCreated",
  "timestamp": "2026-12-15T10:30:00Z",
  "source_service": "dispatch",
  "version": 1,
  "payload": {
    "request_id": "uuid",
    "priority": "critical",
    "location": {"lat": 40.7128, "lng": -74.0060},
    "patient": {"age": 67, "chief_complaint": "chest pain"}
  },
  "correlation_id": "uuid",
  "causation_id": "uuid"
}
```

**Core Event Types:**
| Event | Context | Payload Keys |
|-------|---------|--------------|
| `RequestCreated` | Dispatch | request_id, priority, location, patient |
| `RequestAssigned` | Dispatch | request_id, ambulance_id, hospital_id, dispatcher_id |
| `RequestStatusChanged` | Dispatch | request_id, old_status, new_status, actor_id |
| `AmbulanceLocationUpdated` | Fleet | ambulance_id, location, timestamp |
| `AmbulanceStatusChanged` | Fleet | ambulance_id, old_status, new_status |
| `HospitalBedUpdated` | Hospital | hospital_id, ward_type, available, total |
| `HospitalReadinessChanged` | Hospital | hospital_id, request_id, readiness, reason |
| `HandoffCompleted` | Hospital | request_id, hospital_id, door_time, handoff_time |

---

## 7. Security Architecture

### 7.1 Authentication Flow
```
1. User → POST /auth/login (email, password)
2. Server → Verify bcrypt, generate JWT pair (RS256)
3. Server → Set HttpOnly Secure cookies: access (15m), refresh (7d)
4. Client → Include access token in Authorization header
5. Server → Validate JWT (signature, expiry, issuer, audience)
6. Server → Extract claims → RBAC check per endpoint
```

### 7.2 Authorization Matrix

| Endpoint Pattern | DISPATCHER | EMT | HOSPITAL_STAFF | ADMIN | PUBLIC |
|------------------|------------|-----|----------------|-------|--------|
| `POST /emergency-requests` | ✅ | ❌ | ❌ | ✅ | ✅ |
| `GET /emergency-requests` | ✅ | ✅ (assigned) | ✅ (incoming) | ✅ | ❌ |
| `POST /dispatch/assign` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `PATCH /ambulances/{id}/status` | ✅ | ✅ (own) | ❌ | ✅ | ❌ |
| `GET /hospitals/{id}/beds` | ✅ | ❌ | ✅ (own) | ✅ | ❌ |
| `PATCH /hospitals/{id}/beds` | ❌ | ❌ | ✅ (own) | ✅ | ❌ |
| `GET /tracking/{id}` | ✅ | ✅ | ✅ | ✅ | ✅ |

### 7.3 Data Protection
| Layer | Mechanism |
|-------|-----------|
| **Transport** | TLS 1.3 (enforced via HSTS) |
| **Storage** | AES-256 (PostgreSQL `pgcrypto`, Redis `redis-cell`) |
| **Fields** | Column-level encryption for PII (patient name, phone, medical) |
| **Keys** | HashiCorp Vault (prod) / `.env` keys (dev) |
| **Logs** | PII hashed (SHA-256 + salt) before logging |

---

## 8. Deployment Architecture (Dev / Demo)

### 8.1 Docker Compose (Development)
```yaml
services:
  postgres:
    image: postgis/postgis:15-3.4
    environment: POSTGRES_DB=lifelink, POSTGRES_USER=lifelink
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
    command: redis-server --databases 16

  rabbitmq:
    image: rabbitmq:3.12-management
    ports: ["5672:5672", "15672:15672"]

  backend:
    build: ./backend
    ports: ["8000:8000"]
    depends_on: [postgres, redis, rabbitmq]
    env_file: .env

  frontend:
    build: ./frontend
    ports: ["3000:3000"]
    depends_on: [backend]
    env_file: .env

  # Optional: OSRM for routing
  osrm:
    image: osrm/osrm-backend
    ports: ["5000:5000"]
    volumes: [./data/osrm:/data]
```

### 8.2 Demo Deployment (Product-a-thon)
- Single VM / Cloud Run / Render / Railway
- Docker Compose with `docker compose -f docker-compose.demo.yml up`
- Pre-seeded database with demo scenario
- Ngrok / Cloudflare Tunnel for public access
- Backup recorded demo video

---

## 9. Observability

### 9.1 Logging
- **Format:** JSON (structured)
- **Fields:** timestamp, level, service, trace_id, span_id, user_id, action, duration_ms, error
- **Output:** stdout (Docker) → Loki / CloudWatch / file
- **Levels:** DEBUG (dev), INFO (prod), WARNING, ERROR, CRITICAL

### 9.2 Metrics (Prometheus)
| Metric | Type | Labels |
|--------|------|--------|
| `http_requests_total` | Counter | method, path, status |
| `http_request_duration_seconds` | Histogram | method, path |
| `ws_connections_active` | Gauge | channel |
| `dispatch_recommendation_duration_seconds` | Histogram | — |
| `ambulance_status_changes_total` | Counter | from_status, to_status |
| `hospital_bed_utilization` | Gauge | hospital_id, ward_type |

### 9.3 Tracing (OpenTelemetry)
- **Spans:** HTTP request, DB query, Redis op, external call, dispatch scoring
- **Context Propagation:** W3C TraceContext headers
- **Sampling:** 100% (dev), 10% (prod)
- **Export:** Jaeger (dev), Tempo/Zipkin (prod)

### 9.4 Alerting (Demo)
- Backend health: `/health` endpoint 5xx > 5% for 1m
- WebSocket connections: drop > 50% in 5m
- Dispatch latency: p95 > 5s
- Database: connections > 80% pool

---

## 10. Technology Decisions (ADR Summary)

| Decision | Choice | Rationale | ADR |
|----------|--------|-----------|-----|
| API Framework | FastAPI | Async, auto-docs, type safety, performance | ADR-001 |
| Database | PostgreSQL + PostGIS | Geospatial, ACID, maturity, JSONB | ADR-002 |
| ORM | SQLAlchemy 2.0 async | Modern, type hints, flexible | ADR-003 |
| Cache/Realtime | Redis 7 | Pub/sub, streams, clustering | ADR-004 |
| Message Queue | RabbitMQ | Reliable, dead-letter, management UI | ADR-005 |
| Frontend | Next.js 14 App Router | React 18, SSR, RSC, performance | ADR-006 |
| State Management | Zustand + TanStack Query | Lightweight, server-state optimized | ADR-007 |
| Maps | Mapbox (primary) / Leaflet (fallback) | Quality vs cost; OSM free tier | ADR-008 |
| Routing | OSRM (self-hosted) | Free, OpenStreetMap data | ADR-009 |
| Auth | JWT RS256 + OAuth2 | Stateless, standard, scalable | ADR-010 |
| ML | scikit-learn + XGBoost | No GPU needed, fast inference | ADR-011 |

---

## 11. Scalability Considerations (Future)

| Dimension | Current (Demo) | Target (Production) |
|-----------|----------------|---------------------|
| Concurrent Users | 50 | 10,000+ |
| Requests/day | 100 | 50,000+ |
| Ambulances Tracked | 50 | 5,000+ |
| Hospitals | 20 | 500+ |
| Regions | 1 | 50+ |
| API Latency (p95) | <200ms | <100ms |
| WebSocket Latency | <500ms | <100ms |

**Scaling Strategies:**
- **Horizontal:** Stateless services → Kubernetes HPA
- **Database:** Read replicas for analytics; partitioning by region
- **Cache:** Redis Cluster
- **Queue:** RabbitMQ quorum queues / Kafka
- **WebSocket:** Redis Pub/Sub + sticky sessions or connection migration

---

## 12. Disaster Recovery (Demo)

| Scenario | RTO | RPO | Strategy |
|----------|-----|-----|----------|
| Backend crash | <30s | 0 | Docker auto-restart, health checks |
| Database crash | <2min | <1min | PostgreSQL replication (future), pg_dump hourly |
| Redis crash | <30s | N/A (cache) | Rebuild from DB |
| Full VM loss | <10min | <1hr | Docker Compose + volume backup + seed scripts |

---

*This architecture is designed for the MVP demo. Production hardening in Phase 15+.*