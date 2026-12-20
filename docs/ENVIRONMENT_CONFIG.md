# LifeLink Environment Configuration

> **Version:** 1.0  
> **Last Updated:** 2026-12-16  
> **File:** `.env` (copy from `.env.example`)  

---

## 1. Quick Start

```bash
# Copy example
cp .env.example .env

# Edit with your values
# Required: DATABASE_URL, JWT_PRIVATE_KEY, JWT_PUBLIC_KEY
```

---

## 2. Complete Environment Variables Reference

### 2.1 Database
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | ✅ | `postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink` | Async SQLAlchemy connection string |
| `DATABASE_POOL_SIZE` | | `10` | Connection pool size |
| `DATABASE_MAX_OVERFLOW` | | `20` | Max overflow connections |
| `DATABASE_POOL_TIMEOUT` | | `30` | Pool timeout (seconds) |
| `DATABASE_ECHO` | | `false` | Log SQL queries (dev only) |

**Format:** `postgresql+asyncpg://user:pass@host:port/dbname`

### 2.2 Redis
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `REDIS_URL` | | `redis://localhost:6379/0` | Redis connection string |
| `REDIS_SESSION_DB` | | `0` | Session storage DB |
| `REDIS_CACHE_DB` | | `1` | Cache DB |
| `REDIS_PUBSUB_DB` | | `2` | Pub/Sub DB |
| `REDIS_CELERY_DB` | | `3` | Celery broker DB |
| `REDIS_TEST_DB` | | `10` | Test DB |
| `REDIS_MAX_CONNECTIONS` | | `50` | Max connections |
| `REDIS_SOCKET_TIMEOUT` | | `5` | Socket timeout (seconds) |

### 2.3 RabbitMQ
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `RABBITMQ_URL` | | `amqp://lifelink:lifelink@localhost:5672/` | RabbitMQ connection |
| `RABBITMQ_EXCHANGE_EVENTS` | | `domain.events` | Domain events exchange |
| `RABBITMQ_EXCHANGE_NOTIFICATIONS` | | `notifications` | Notifications exchange |
| `RABBITMQ_EXCHANGE_TASKS` | | `tasks` | Task queue exchange |

### 2.4 Authentication (JWT RS256)
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `JWT_PRIVATE_KEY` | ✅ | — | RS256 private key (PEM format, base64 or file path) |
| `JWT_PUBLIC_KEY` | ✅ | — | RS256 public key (PEM format, base64 or file path) |
| `JWT_ALGORITHM` | | `RS256` | Signing algorithm |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | | `15` | Access token TTL |
| `JWT_REFRESH_TOKEN_EXPIRE_DAYS` | | `7` | Refresh token TTL |
| `JWT_ISSUER` | | `lifelink` | Token issuer claim |
| `JWT_AUDIENCE` | | `lifelink-api` | Token audience claim |

**Generate Keys:**
```bash
# Private key
openssl genrsa -out private.pem 2048

# Public key
openssl rsa -in private.pem -pubout -out public.pem

# For .env (base64 encoded, single line)
base64 -w 0 private.pem > jwt_private_key.b64
base64 -w 0 public.pem > jwt_public_key.b64
```

### 2.5 Security
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SECRET_KEY` | ✅ | — | Application secret (32+ chars) |
| `BCRYPT_ROUNDS` | | `12` | Password hashing rounds |
| `MFA_ISSUER` | | `LifeLink` | TOTP issuer name |
| `RATE_LIMIT_REQUESTS` | | `100` | Requests per window |
| `RATE_LIMIT_WINDOW_SECONDS` | | `60` | Rate limit window |
| `CORS_ORIGINS` | | `http://localhost:3000` | Allowed origins (comma-separated) |
| `TRUSTED_PROXY_COUNT` | | `1` | Number of trusted proxies |

### 2.6 Application
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `APP_ENV` | | `development` | `development`, `staging`, `production` |
| `APP_DEBUG` | | `true` | Debug mode |
| `APP_HOST` | | `0.0.0.0` | Bind host |
| `APP_PORT` | | `8000` | Bind port |
| `APP_WORKERS` | | `1` | Uvicorn workers (production) |
| `LOG_LEVEL` | | `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR` |
| `LOG_FORMAT` | | `json` | `json` or `text` |

### 2.7 External Services (Mocked by Default)
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OSRM_URL` | | `http://localhost:5000` | Routing engine |
| `MAPBOX_TOKEN` | | — | Mapbox access token |
| `TWILIO_ACCOUNT_SID` | | — | SMS provider |
| `TWILIO_AUTH_TOKEN` | | — | SMS provider |
| `TWILIO_FROM_NUMBER` | | — | SMS sender |
| `FIREBASE_PROJECT_ID` | | — | Push notifications |
| `FIREBASE_PRIVATE_KEY` | | — | Push notifications |
| `FIREBASE_CLIENT_EMAIL` | | — | Push notifications |
| `SENTRY_DSN` | | — | Error tracking |

### 2.8 Simulation & Demo
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `MOCK_GPS` | | `true` | Simulate GPS updates |
| `MOCK_HOSPITAL_BEDS` | | `true` | Mock bed availability |
| `MOCK_ROUTING` | | `true` | Mock OSRM responses |
| `MOCK_FHIR` | | `true` | Mock FHIR/HL7 |
| `MOCK_SMS` | | `true` | Mock Twilio |
| `MOCK_PUSH` | | `true` | Mock Firebase |
| `DEMO_MODE` | | `true` | Enable demo features |
| `SEED_DEMO_DATA` | | `false` | Auto-seed on startup |

### 2.9 Monitoring & Observability
| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OTEL_ENABLED` | | `false` | OpenTelemetry tracing |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | | `http://localhost:4317` | OTLP collector |
| `PROMETHEUS_PORT` | | `9090` | Metrics port |
| `HEALTH_CHECK_PORT` | | `8080` | Health check port |

---

## 3. Environment-Specific Configurations

### 3.1 Development (`.env.development`)
```bash
APP_ENV=development
APP_DEBUG=true
DATABASE_URL=postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink
LOG_LEVEL=DEBUG
MOCK_GPS=true
MOCK_HOSPITAL_BEDS=true
MOCK_ROUTING=true
MOCK_FHIR=true
MOCK_SMS=true
MOCK_PUSH=true
DEMO_MODE=true
SEED_DEMO_DATA=true
CORS_ORIGINS=http://localhost:3000,http://localhost:3001
```

### 3.2 Staging (`.env.staging`)
```bash
APP_ENV=staging
APP_DEBUG=false
DATABASE_URL=postgresql+asyncpg://lifelink:xxx@staging-db:5432/lifelink
LOG_LEVEL=INFO
MOCK_GPS=false
MOCK_HOSPITAL_BEDS=false
MOCK_ROUTING=false
MOCK_FHIR=false
MOCK_SMS=false
MOCK_PUSH=false
DEMO_MODE=false
SEED_DEMO_DATA=false
CORS_ORIGINS=https://staging.lifelink.demo
OTEL_ENABLED=true
```

### 3.3 Production (`.env.production`)
```bash
APP_ENV=production
APP_DEBUG=false
APP_WORKERS=4
DATABASE_URL=postgresql+asyncpg://lifelink:xxx@prod-db:5432/lifelink
LOG_LEVEL=WARNING
LOG_FORMAT=json
MOCK_GPS=false
MOCK_HOSPITAL_BEDS=false
MOCK_ROUTING=false
MOCK_FHIR=false
MOCK_SMS=false
MOCK_PUSH=false
DEMO_MODE=false
SEED_DEMO_DATA=false
CORS_ORIGINS=https://lifelink.demo
OTEL_ENABLED=true
SENTRY_DSN=https://xxx@sentry.io/xxx
```

---

## 4. Docker Compose Environment

### `docker-compose.yml` (Development)
```yaml
version: '3.8'

services:
  postgres:
    image: postgis/postgis:15-3.4
    environment:
      POSTGRES_DB: lifelink
      POSTGRES_USER: lifelink
      POSTGRES_PASSWORD: lifelink
    ports: ["5432:5432"]
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U lifelink -d lifelink"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  rabbitmq:
    image: rabbitmq:3.12-management-alpine
    environment:
      RABBITMQ_DEFAULT_USER: lifelink
      RABBITMQ_DEFAULT_PASS: lifelink
    ports: ["5672:5672", "15672:15672"]
    volumes:
      - rabbitmq_data:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "check_running"]
      interval: 10s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    environment:
      - DATABASE_URL=postgresql+asyncpg://lifelink:lifelink@postgres:5432/lifelink
      - REDIS_URL=redis://redis:6379/0
      - RABBITMQ_URL=amqp://lifelink:lifelink@rabbitmq:5672/
      - APP_ENV=development
    ports: ["8000:8000"]
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
      rabbitmq:
        condition: service_healthy
    volumes:
      - ./backend:/app
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

  frontend:
    build: ./frontend
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:8000
    ports: ["3000:3000"]
    depends_on:
      - backend
    volumes:
      - ./frontend:/app
      - /app/node_modules
      - /app/.next
    command: npm run dev

volumes:
  postgres_data:
  redis_data:
  rabbitmq_data:
```

### `docker-compose.demo.yml` (Demo Deployment)
```yaml
version: '3.8'

services:
  postgres:
    image: postgis/postgis:15-3.4
    environment:
      POSTGRES_DB: lifelink
      POSTGRES_USER: lifelink
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - demo_postgres_data:/var/lib/postgresql/data
    # Pre-seeded data volume
    # volumes:
    #   - ./database/seeds/demo_dump.sql:/docker-entrypoint-initdb.d/demo_dump.sql

  redis:
    image: redis:7-alpine
    volumes:
      - demo_redis_data:/data

  rabbitmq:
    image: rabbitmq:3.12-management-alpine
    environment:
      RABBITMQ_DEFAULT_USER: lifelink
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_PASSWORD}
    volumes:
      - demo_rabbitmq_data:/var/lib/rabbitmq

  backend:
    image: lifelink/backend:demo
    environment:
      - DATABASE_URL=postgresql+asyncpg://lifelink:${POSTGRES_PASSWORD}@postgres:5432/lifelink
      - REDIS_URL=redis://redis:6379/0
      - RABBITMQ_URL=amqp://lifelink:${RABBITMQ_PASSWORD}@rabbitmq:5672/
      - JWT_PRIVATE_KEY=${JWT_PRIVATE_KEY}
      - JWT_PUBLIC_KEY=${JWT_PUBLIC_KEY}
      - APP_ENV=production
      - DEMO_MODE=true
    ports: ["8000:8000"]
    depends_on:
      - postgres
      - redis
      - rabbitmq

  frontend:
    image: lifelink/frontend:demo
    environment:
      - NEXT_PUBLIC_API_URL=https://demo.lifelink.demo/api
    ports: ["3000:3000"]
    depends_on:
      - backend

volumes:
  demo_postgres_data:
  demo_redis_data:
  demo_rabbitmq_data:
```

---

## 5. Frontend Environment Variables

### `.env.local` (Next.js)
```bash
# Public (exposed to browser)
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
NEXT_PUBLIC_MAPBOX_TOKEN=pk.xxx
NEXT_PUBLIC_APP_NAME=LifeLink
NEXT_PUBLIC_DEMO_MODE=true

# Private (server-only)
NEXTAUTH_SECRET=xxx
NEXTAUTH_URL=http://localhost:3000
```

### Next.js Config
```javascript
// next.config.js
module.exports = {
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
    NEXT_PUBLIC_MAPBOX_TOKEN: process.env.NEXT_PUBLIC_MAPBOX_TOKEN,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL}/:path*`,
      },
    ]
  },
}
```

---

## 6. Secrets Management

### Development
- Use `.env` file (gitignored)
- Generate JWT keys once: `openssl genrsa -out private.pem 2048`
- Store keys in `.env` as base64 or file paths

### Staging/Production
**Never commit secrets to git!** Use:
- **GitHub Actions Secrets** for CI/CD
- **AWS Secrets Manager** / **Azure Key Vault** / **HashiCorp Vault**
- **Docker Secrets** for swarm mode
- **Kubernetes Secrets** for K8s

### Example: GitHub Actions
```yaml
# .github/workflows/deploy.yml
env:
  DATABASE_URL: ${{ secrets.DATABASE_URL }}
  JWT_PRIVATE_KEY: ${{ secrets.JWT_PRIVATE_KEY }}
  JWT_PUBLIC_KEY: ${{ secrets.JWT_PUBLIC_KEY }}
  MAPBOX_TOKEN: ${{ secrets.MAPBOX_TOKEN }}
  TWILIO_AUTH_TOKEN: ${{ secrets.TWILIO_AUTH_TOKEN }}
```

---

## 7. Configuration Validation

### Startup Validation (Backend)
```python
# app/core/config.py
from pydantic_settings import BaseSettings
from pydantic import Field, validator

class Settings(BaseSettings):
    DATABASE_URL: str
    JWT_PRIVATE_KEY: str
    JWT_PUBLIC_KEY: str
    SECRET_KEY: str = Field(min_length=32)
    
    @validator('JWT_PRIVATE_KEY', 'JWT_PUBLIC_KEY')
    def validate_keys(cls, v):
        if not v.startswith('-----BEGIN'):
            # Assume base64 encoded
            import base64
            try:
                base64.b64decode(v)
            except Exception:
                raise ValueError('Keys must be PEM format or base64 encoded')
        return v

settings = Settings()
```

### Validation Script
```bash
# validate_env.sh
#!/bin/bash
set -e

required_vars=(
    "DATABASE_URL"
    "JWT_PRIVATE_KEY"
    "JWT_PUBLIC_KEY"
    "SECRET_KEY"
)

for var in "${required_vars[@]}"; do
    if [ -z "${!var}" ]; then
        echo "ERROR: $var is not set"
        exit 1
    fi
done

echo "✅ All required environment variables are set"
```

---

## 8. Quick Reference

| Task | Command |
|------|---------|
| Generate JWT keys | `openssl genrsa -out private.pem 2048 && openssl rsa -in private.pem -pubout -out public.pem` |
| Base64 encode keys | `base64 -w 0 private.pem` |
| Validate .env | `bash scripts/validate_env.sh` |
| Start dev stack | `docker compose up -d` |
| View logs | `docker compose logs -f backend` |
| Run migrations | `docker compose exec backend alembic upgrade head` |
| Seed demo data | `docker compose exec backend python -m database.seeds.demo_data` |
| Stop stack | `docker compose down` |
| Reset data | `docker compose down -v && docker compose up -d` |

---

## 9. Troubleshooting

| Issue | Solution |
|-------|----------|
| `JWT_PRIVATE_KEY` invalid | Ensure PEM format with `-----BEGIN PRIVATE KEY-----` header or valid base64 |
| Database connection refused | Check PostgreSQL running, port 5432, credentials in DATABASE_URL |
| Redis connection failed | Check Redis running on port 6379 |
| RabbitMQ connection failed | Check RabbitMQ on port 5672, management on 15672 |
| CORS errors | Verify `CORS_ORIGINS` includes frontend URL |
| Map not loading | Check `MAPBOX_TOKEN` and `NEXT_PUBLIC_MAPBOX_TOKEN` |
| SMS not sending | Verify `MOCK_SMS=false` and Twilio credentials |
| Push notifications failing | Verify `MOCK_PUSH=false` and Firebase config |