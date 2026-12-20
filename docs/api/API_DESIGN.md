# LifeLink — API Design Plan

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Author:** Senior Software Architect  
> **Reviewers:** Backend Engineering, Frontend Engineering, QA  
> **Approval:** Required before Phase 4 implementation  

---

## 1. API Overview

| Aspect | Specification |
|--------|---------------|
| **Base URL** | `https://api.lifelink.example.com/api/v1/` (prod) / `http://localhost:8000/api/v1/` (dev) |
| **Protocol** | HTTPS (TLS 1.3) |
| **Format** | JSON (request/response) |
| **Authentication** | JWT Bearer (RS256) + HttpOnly cookies |
| **Versioning** | URL path (`/api/v1/`, `/api/v2/`) |
| **Rate Limiting** | Token bucket per role/IP |
| **Idempotency** | `Idempotency-Key` header on mutating endpoints |
| **Pagination** | Cursor-based (preferred) + offset fallback |
| **Errors** | RFC 7807 Problem Details |

---

## 2. Common Headers

### 2.1 Request Headers
| Header | Required | Description |
|--------|----------|-------------|
| `Authorization` | Yes* | `Bearer <access_token>` |
| `Idempotency-Key` | On mutations | UUID v4, client-generated |
| `X-Request-ID` | Optional | Client trace ID (UUID) |
| `Accept` | Yes | `application/json` |
| `Content-Type` | On body | `application/json` |

*Not required for public endpoints (`POST /emergency-requests`, `GET /tracking/{id}`)

### 2.2 Response Headers
| Header | Description |
|--------|-------------|
| `X-Request-ID` | Echoed from request or generated |
| `X-RateLimit-Limit` | Max requests in window |
| `X-RateLimit-Remaining` | Remaining in window |
| `X-RateLimit-Reset` | Unix timestamp of reset |
| `ETag` | On GET responses (resource version) |

---

## 3. Error Format (RFC 7807)

```json
{
  "type": "https://api.lifelink.example.com/errors/validation-error",
  "title": "Validation Failed",
  "status": 422,
  "detail": "One or more fields failed validation",
  "instance": "/api/v1/emergency-requests",
  "errors": [
    {
      "field": "patient_info.age",
      "code": "greater_than",
      "message": "Age must be greater than 0"
    }
  ]
}
```

### 3.1 Standard Error Types
| Type URI | HTTP Status | Use Case |
|----------|-------------|----------|
| `/errors/unauthorized` | 401 | Missing/invalid token |
| `/errors/forbidden` | 403 | Insufficient permissions |
| `/errors/not-found` | 404 | Resource doesn't exist |
| `/errors/validation-error` | 422 | Request body invalid |
| `/errors/conflict` | 409 | Idempotency key reused, state conflict |
| `/errors/rate-limited` | 429 | Rate limit exceeded |
| `/errors/internal` | 500 | Unexpected server error |
| `/errors/unavailable` | 503 | Service temporarily down |

---

## 4. Pagination

### 4.1 Cursor Pagination (Preferred)
```http
GET /api/v1/emergency-requests?status=pending&cursor=eyJpZCI6IjEyMyJ9&limit=20
```

**Response:**
```json
{
  "data": [...],
  "pagination": {
    "next_cursor": "eyJpZCI6IjQ1NiJ9",
    "has_more": true,
    "limit": 20
  }
}
```

### 4.2 Offset Pagination (Fallback)
```http
GET /api/v1/emergency-requests?page=2&page_size=20
```

**Response:**
```json
{
  "data": [...],
  "pagination": {
    "page": 2,
    "page_size": 20,
    "total": 150,
    "total_pages": 8
  }
}
```

---

## 5. Filtering & Sorting

### 5.1 Filter Syntax
```
?field=value                    # Exact match
?field__in=val1,val2,val3      # IN clause
?field__gte=10                 # Greater than or equal
?field__lte=100                # Less than or equal
?field__contains=text          # ILIKE %text%
?field__is_null=true           # NULL check
```

### 5.2 Sort Syntax
```
?sort=-created_at,priority     # Desc created_at, asc priority
?sort=distance                 # Custom computed field
```

---

## 6. Endpoint Specifications

### 6.1 Authentication (`/auth`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | Public | Register new user (admin only in prod) |
| POST | `/auth/login` | Public | Login → returns access + refresh tokens |
| POST | `/auth/refresh` | Refresh | Exchange refresh token for new access token |
| POST | `/auth/logout` | Access | Revoke refresh token |
| GET | `/auth/me` | Access | Current user profile |

#### `POST /auth/login`
**Request:**
```json
{
  "email": "dispatcher@metro911.gov",
  "password": "secure_password",
  "remember_me": false
}
```

**Response (200):**
```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIs...",
  "refresh_token": "eyJhbGciOiJSUzI1NiIs...",
  "token_type": "bearer",
  "expires_in": 900,
  "user": {
    "id": "uuid",
    "email": "dispatcher@metro911.gov",
    "role": "DISPATCHER",
    "first_name": "Alex",
    "last_name": "Rivera",
    "hospital_id": null
  }
}
```

---

### 6.2 Emergency Requests (`/emergency-requests`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| POST | `/emergency-requests` | Public | — | Submit emergency request |
| GET | `/emergency-requests` | Access | DISPATCHER, ADMIN | List requests (paginated, filtered) |
| GET | `/emergency-requests/{id}` | Access | DISPATCHER, EMT(assigned), HOSPITAL(incoming), ADMIN | Get request details |
| PATCH | `/emergency-requests/{id}` | Access | DISPATCHER, ADMIN | Update request (status, notes) |
| POST | `/emergency-requests/{id}/cancel` | Access | DISPATCHER, ADMIN | Cancel request |

#### `POST /emergency-requests` (Public)
**Request:**
```json
{
  "location": { "lat": 40.7128, "lng": -74.0060 },
  "address_text": "123 Main St, New York, NY",
  "patient_info": {
    "name": "Maria Gonzalez",
    "age": 67,
    "gender": "female",
    "chief_complaint": "chest pain, shortness of breath",
    "conditions": ["CHF", "Type 2 Diabetes"],
    "medications": ["Furosemide", "Metformin", "Lisinopril"],
    "allergies": ["Penicillin"],
    "caller_name": "Maria Gonzalez",
    "caller_phone": "+15551234567",
    "caller_relationship": "self"
  }
}
```

**Response (201):**
```json
{
  "id": "uuid",
  "priority": "critical",
  "status": "pending",
  "location": { "type": "Point", "coordinates": [-74.0060, 40.7128] },
  "address_text": "123 Main St, New York, NY",
  "patient_info": { ... },
  "triage_score": 0.94,
  "created_at": "2026-12-15T10:30:00Z",
  "tracking_url": "https://lifelink.example.com/track/uuid"
}
```

#### `GET /emergency-requests` (Dispatcher)
**Query Params:**
- `status` — `pending,assigned,enroute_scene,on_scene,transporting,at_hospital,closed,cancelled`
- `priority` — `critical,urgent,standard,low`
- `assigned_ambulance_id` — UUID
- `assigned_hospital_id` — UUID
- `date_from`, `date_to` — ISO8601
- `sort` — `-priority,created_at` (default)

**Response (200):**
```json
{
  "data": [
    {
      "id": "uuid",
      "priority": "critical",
      "status": "pending",
      "location": { "type": "Point", "coordinates": [-74.0060, 40.7128] },
      "address_text": "123 Main St",
      "patient_info": { "age": 67, "chief_complaint": "chest pain" },
      "wait_time_seconds": 45,
      "created_at": "2026-12-15T10:30:00Z"
    }
  ],
  "pagination": { ... }
}
```

---

### 6.3 Dispatch (`/dispatch`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/dispatch/recommend/{request_id}` | Access | DISPATCHER, ADMIN | Get AI dispatch recommendation |
| POST | `/dispatch/assign` | Access | DISPATCHER, ADMIN | Assign ambulance to request |
| POST | `/dispatch/override` | Access | DISPATCHER, ADMIN | Override AI recommendation |

#### `GET /dispatch/recommend/{request_id}`
**Response (200):**
```json
{
  "request_id": "uuid",
  "recommendation": {
    "ambulance_id": "uuid",
    "ambulance_call_sign": "MEDIC-12",
    "ambulance_location": { "type": "Point", "coordinates": [-74.0050, 40.7130] },
    "eta_to_scene_seconds": 180,
    "hospital_id": "uuid",
    "hospital_name": "Metro General - Level 1 Trauma",
    "hospital_location": { "type": "Point", "coordinates": [-74.0100, 40.7200] },
    "eta_to_hospital_seconds": 420,
    "total_eta_seconds": 600,
    "score": 0.95,
    "factors": {
      "distance": 0.28,
      "capability_match": 0.25,
      "hospital_capacity": 0.20,
      "traffic": 0.10,
      "crew_fatigue": 0.10,
      "historical_outcome": 0.07
    },
    "reasoning": [
      "ALS ambulance matched to cardiac complaint",
      "Level 1 trauma center with cath lab available",
      "3 minutes closer than next best option"
    ],
    "alternatives": [
      { "ambulance_id": "uuid", "score": 0.87, "eta_delta_seconds": 120 }
    ]
  },
  "computed_at": "2026-12-15T10:30:05Z"
}
```

#### `POST /dispatch/assign`
**Request:**
```json
{
  "request_id": "uuid",
  "ambulance_id": "uuid",
  "hospital_id": "uuid",
  "override_reason": null,  // Required if overriding AI
  "override_note": "Closer to scene per local knowledge"
}
```

**Response (201):**
```json
{
  "dispatch_id": "uuid",
  "request_id": "uuid",
  "ambulance_id": "uuid",
  "hospital_id": "uuid",
  "status": "assigned",
  "assigned_at": "2026-12-15T10:30:10Z",
  "ai_recommendation": { ... }  // Snapshot
}
```

---

### 6.4 Ambulances (`/ambulances`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/ambulances` | Access | DISPATCHER, ADMIN | List all ambulances |
| POST | `/ambulances` | Access | ADMIN | Create ambulance |
| GET | `/ambulances/{id}` | Access | DISPATCHER, EMT(own), ADMIN | Get ambulance details |
| PATCH | `/ambulances/{id}` | Access | ADMIN | Update ambulance |
| PATCH | `/ambulances/{id}/status` | Access | DISPATCHER, EMT(own), ADMIN | Update status |
| PATCH | `/ambulances/{id}/crew` | Access | DISPATCHER, ADMIN | Assign crew |

#### `PATCH /ambulances/{id}/status`
**Request:**
```json
{
  "status": "enroute_scene",
  "location": { "lat": 40.7125, "lng": -74.0055 }
}
```

---

### 6.5 Hospitals (`/hospitals`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/hospitals` | Access | DISPATCHER, HOSPITAL_STAFF, ADMIN | List hospitals |
| POST | `/hospitals` | Access | ADMIN | Create hospital |
| GET | `/hospitals/{id}` | Access | DISPATCHER, HOSPITAL_STAFF(own), ADMIN | Get hospital details |
| GET | `/hospitals/{id}/beds` | Access | DISPATCHER, HOSPITAL_STAFF(own), ADMIN | Get bed availability |
| PATCH | `/hospitals/{id}/beds` | Access | HOSPITAL_STAFF(own), ADMIN | Update bed counts |
| POST | `/hospitals/{id}/readiness` | Access | HOSPITAL_STAFF(own), ADMIN | Signal readiness |

#### `GET /hospitals/{id}/beds`
**Response (200):**
```json
{
  "hospital_id": "uuid",
  "hospital_name": "Metro General",
  "wards": [
    { "ward_type": "ED", "total": 40, "available": 12, "utilization": 0.70 },
    { "ward_type": "TRAUMA", "total": 8, "available": 3, "utilization": 0.625 },
    { "ward_type": "ICU", "total": 20, "available": 5, "utilization": 0.75 },
    { "ward_type": "CARDIAC", "total": 12, "available": 8, "utilization": 0.33 }
  ],
  "updated_at": "2026-12-15T10:25:00Z"
}
```

#### `POST /hospitals/{id}/readiness`
**Request:**
```json
{
  "request_id": "uuid",
  "readiness_status": "ready",
  "reason": "Trauma bay 1 prepared, team briefed"
}
```

---

### 6.6 Tracking (`/tracking`) — Public

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/tracking/{request_id}` | Public | Live tracking data for citizen |

**Response (200):**
```json
{
  "request_id": "uuid",
  "status": "enroute_scene",
  "status_display": "Ambulance en route to scene",
  "ambulance": {
    "call_sign": "MEDIC-12",
    "location": { "type": "Point", "coordinates": [-74.0055, 40.7125] },
    "eta_to_scene_seconds": 90
  },
  "hospital": {
    "name": "Metro General",
    "eta_from_scene_seconds": 420
  },
  "timeline": [
    { "status": "pending", "timestamp": "2026-12-15T10:30:00Z" },
    { "status": "assigned", "timestamp": "2026-12-15T10:30:10Z" },
    { "status": "enroute_scene", "timestamp": "2026-12-15T10:30:15Z" }
  ]
}
```

---

### 6.7 Analytics (`/analytics`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| GET | `/analytics/metrics` | Access | ADMIN, DISPATCHER | Operational metrics |
| GET | `/analytics/forecast` | Access | ADMIN | Demand forecast |
| GET | `/analytics/reports` | Access | ADMIN | Generated reports |

---

### 6.8 AI/ML (`/ai`)

| Method | Path | Auth | Role | Description |
|--------|------|------|------|-------------|
| POST | `/ai/triage` | Access | SYSTEM, DISPATCHER | Triage priority from symptoms |
| GET | `/ai/dispatch-score/{request_id}` | Access | DISPATCHER, ADMIN | Detailed dispatch scoring |

---

### 6.9 Notifications (`/notifications`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/notifications` | Access | User's notifications (paginated) |
| PATCH | `/notifications/preferences` | Access | Update notification preferences |
| POST | `/notifications/{id}/read` | Access | Mark as read |

---

## 7. WebSocket API

### 7.1 Connection
```
wss://api.lifelink.example.com/ws?token=<access_token>
```

### 7.2 Messages

**Client → Server:**
```json
{ "action": "subscribe", "channel": "requests" }
{ "action": "subscribe", "channel": "ambulances" }
{ "action": "subscribe", "channel": "hospitals" }
{ "action": "subscribe", "channel": "notifications" }
{ "action": "unsubscribe", "channel": "requests" }
{ "action": "ping" }
```

**Server → Client:**
```json
{ "channel": "requests", "event": "created", "data": { ... }, "timestamp": "2026-12-15T10:30:00Z" }
{ "channel": "ambulances", "event": "location_updated", "data": { "id": "uuid", "location": {...} }, "timestamp": "..." }
{ "channel": "hospitals", "event": "bed_updated", "data": { "hospital_id": "uuid", "ward": "ED", "available": 10 }, "timestamp": "..." }
{ "channel": "notifications", "event": "new", "data": { "id": "uuid", "type": "request_assigned", "title": "New Assignment" }, "timestamp": "..." }
{ "type": "pong" }
```

### 7.3 Channel Authorization
| Channel | Allowed Roles |
|---------|---------------|
| `requests` | DISPATCHER, ADMIN |
| `ambulances` | DISPATCHER, EMT(own), ADMIN |
| `hospitals` | DISPATCHER, HOSPITAL_STAFF(own), ADMIN |
| `notifications` | All authenticated |

---

## 8. Idempotency

### 8.1 Usage
- Required on: `POST`, `PATCH`, `DELETE` (except idempotent by nature)
- Header: `Idempotency-Key: <uuid-v4>`
- Server stores: key → response (24h TTL)
- Duplicate key → returns original response (200/201)

### 8.2 Example
```bash
curl -X POST /api/v1/dispatch/assign \
  -H "Idempotency-Key: 550e8400-e29b-41d4-a716-446655440000" \
  -d '{"request_id": "...", "ambulance_id": "..."}'
```

---

## 9. Rate Limiting

| Tier | Limit | Window | Scope |
|------|-------|--------|-------|
| Anonymous | 10 | minute | IP |
| Authenticated | 100 | minute | User |
| Dispatcher | 200 | minute | User |
| Admin | 500 | minute | User |
| WebSocket | 50 | connection | User |

**Exceeded Response (429):**
```json
{
  "type": "https://api.lifelink.example.com/errors/rate-limited",
  "title": "Rate Limit Exceeded",
  "status": 429,
  "detail": "Too many requests. Limit: 100/minute",
  "retry_after": 45
}
```

---

## 10. OpenAPI / Documentation

- **Auto-generated** from FastAPI at `/docs` (Swagger UI) and `/redoc` (ReDoc)
- **Schema:** `openapi.json` at `/openapi.json`
- **Authentication:** Bearer token in Swagger UI "Authorize" button
- **Examples:** All endpoints include request/response examples

---

## 11. Versioning Strategy

| Version | Status | Deprecation |
|---------|--------|-------------|
| `v1` | Current (development) | — |
| `v2` | Future | 12 months notice |

**Breaking Changes Require:**
- New version path (`/api/v2/`)
- Migration guide in docs
- 90-day overlap support

---

*This API design drives Phase 4+ implementation. Update with each endpoint addition.*