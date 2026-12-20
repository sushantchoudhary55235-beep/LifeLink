"""Health check endpoints."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health_check():
    """Return service health status."""
    return {"status": "ok"}


@router.get("/health/live")
async def liveness():
    """Liveness probe."""
    return {"status": "alive"}


@router.get("/health/ready")
async def readiness():
    """Readiness probe."""
    return {"status": "ready"}
