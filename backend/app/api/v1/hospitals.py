"""Hospital endpoints (placeholder)."""

from fastapi import APIRouter

router = APIRouter()


@router.get("/hospitals")
async def list_hospitals():
    """List hospitals - to be implemented."""
    return {"detail": "Not implemented"}
