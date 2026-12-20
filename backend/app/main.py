"""LifeLink FastAPI application entry point."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import close_db, init_db

from app.api.v1 import health
from app.api.v1 import auth
from app.api.v1 import users
from app.api.v1 import ambulances
from app.api.v1 import hospitals
from app.api.v1 import emergency_requests
from app.api.v1 import dispatches
from app.api.v1 import websocket


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan hook."""
    await init_db()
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

app.include_router(health.router, tags=["health"])
app.include_router(auth.router, prefix="/api/v1", tags=["auth"])
app.include_router(users.router, prefix="/api/v1", tags=["users"])
app.include_router(ambulances.router, prefix="/api/v1", tags=["ambulances"])
app.include_router(hospitals.router, prefix="/api/v1", tags=["hospitals"])
app.include_router(emergency_requests.router, prefix="/api/v1", tags=["emergency-requests"])
app.include_router(dispatches.router, prefix="/api/v1", tags=["dispatches"])
app.include_router(websocket.router, tags=["websocket"])


@app.get("/health", tags=["health"])
async def root_health():
    """Simple health check at root."""
    return {"status": "ok", "service": settings.APP_NAME}
