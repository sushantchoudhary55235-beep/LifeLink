"""WebSocket endpoint for real-time event streaming.

Clients subscribe to a topic (``ambulances`` or ``requests``) and receive
JSON messages broadcast by the backend. The connection manager lives in
``app.services.websocket_manager``.
"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import verify_token
from app.services.websocket_manager import WebSocketManager

logger = logging.getLogger(__name__)

router = APIRouter()

bearer = HTTPBearer(auto_error=False)

# Module-level manager (singleton for the process)
manager = WebSocketManager()


async def _authenticate(
    websocket: WebSocket,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> str | None:
    """Optional token verification for WebSocket connections.

    Returns the user role when a valid token is supplied, otherwise None.
    """
    if credentials is None:
        return None
    payload = verify_token(credentials.credentials)
    if payload is None:
        return None
    return payload.get("role", "")


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> None:
    """WebSocket endpoint: subscribe to ``ambulances`` or ``requests`` topics.

    Query parameter ``?topic=ambulances`` selects the channel. Both topics
    are available; ``ambulances`` carries live position + status updates.
    """
    # Authenticate (optional)
    role = await _authenticate(websocket, credentials)

    # Determine topic from query param
    topic = websocket.query_params.get("topic", "requests")
    if topic not in ("ambulances", "requests"):
        topic = "requests"

    await manager.connect(websocket, topic)
    logger.info("WebSocket connected: topic=%s role=%s remote=%s", topic, role, websocket.client)

    try:
        # Keep the connection open; client messages are ignored for now.
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected: topic=%s remote=%s", topic, websocket.client)
    finally:
        await manager.disconnect(websocket, topic)


@router.get("/ws/status")
async def ws_status() -> dict:
    """Return the current number of connected WebSocket clients per topic."""
    return {
        "topics": {
            topic: len(conns)
            for topic, conns in manager._connections.items()
        },
        "total": sum(len(conns) for conns in manager._connections.values()),
    }
