"""Dispatch endpoints (placeholder)."""

from fastapi import APIRouter

router = APIRouter()


@router.post("/dispatches")
async def create_dispatch():
    """Create dispatch - to be implemented."""
    return {"detail": "Not implemented"}
