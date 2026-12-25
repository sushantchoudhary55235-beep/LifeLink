"""Dispatches endpoint module (no-op wrapper for unified registry).

Kept for router-registry consistency; the real dispatcher assignments live
under the /dispatch prefix in app.api.v1.dispatch.
"""

from __future__ import annotations

from fastapi import APIRouter

router = APIRouter()


@router.get("/dispatches", tags=["dispatches"])
async def dispatches_list() -> dict[str, str]:
    """Placeholder for dispatch list route (dispatchers are under /dispatch)."""
    return {"status": "ok", "note": "Dispatches are accessed via /dispatch prefix"}
