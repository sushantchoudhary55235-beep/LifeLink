"""LifeLink FastAPI application entry point."""

import asyncio
import logging

# asyncpg on Windows requires the Selector event loop; set it once at startup,
# before any database import (the engine is created at import time).
if asyncio.get_event_loop_policy().__class__.__name__.startswith("WindowsProactor"):
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import (
    admin,
    ambulances,
    auth,
    dispatch,
    guest_requests,
    dispatches,
    driver,
    emergency_requests,
    health,
    hospitals,
    users,
    websocket,
)
from app.core.config import settings
from app.core.database import close_db

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Application lifespan hook."""
    # NOTE: Schema via Alembic only. Remove init_db() from production lifespan.
    yield
    await close_db()


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if settings.DEBUG else settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Allow private-network (localhost) requests from the frontend dev server.
# Browsers enforce Private Network Access (PNA) and may block localhost
# requests unless the server explicitly allows them.
@app.middleware("http")
async def allow_private_network(request, call_next):
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network") == "true":
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

app.include_router(health.router, tags=["health"])
app.include_router(auth.router, prefix="/api/v1", tags=["auth"])
app.include_router(guest_requests.router, prefix="/api/v1", tags=["guest-requests"])
app.include_router(users.router, prefix="/api/v1", tags=["users"])
app.include_router(admin.router, prefix="/api/v1", tags=["admin"])
app.include_router(ambulances.router, prefix="/api/v1", tags=["ambulances"])
app.include_router(hospitals.router, prefix="/api/v1", tags=["hospitals"])
app.include_router(emergency_requests.router, prefix="/api/v1", tags=["emergency-requests"])
app.include_router(dispatches.router, prefix="/api/v1", tags=["dispatches"])
app.include_router(dispatch.router, prefix="/api/v1", tags=["dispatch"])
app.include_router(driver.router, prefix="/api/v1", tags=["driver"])
app.include_router(websocket.router, tags=["websocket"])


@app.get("/health", tags=["health"])
async def root_health() -> dict[str, str]:
    """Simple health check at root."""
    return {"status": "ok", "service": settings.APP_NAME}
