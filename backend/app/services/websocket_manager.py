"""WebSocket connection manager for real-time event broadcasting.

Provides topic-based subscription so clients can listen on channels like
``ambulances`` and ``requests``. Broadcasts are fire-and-forget; clients
that are disconnected are removed on the next write attempt.

Connection-level metadata (user_id, role, permitted_ambulance_ids,
permitted_request_ids) is stored and used to filter broadcast messages so
that each client only receives updates for resources it is authorized to see.

Usage::

    manager = WebSocketManager()
    # in a FastAPI WebSocket endpoint:
    await manager.connect(websocket, topic, metadata={"role": "EMT", ...})
    await manager.disconnect(websocket, topic)
    await manager.broadcast_to_topic(topic, payload_dict)
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class WebSocketManager:
    """Manage WebSocket connections grouped by topic with per-connection filtering."""

    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}
        self._metadata: dict[WebSocket, dict[str, Any]] = {}
        self._lock = asyncio.Lock()

    async def connect(
        self, websocket: WebSocket, topic: str, metadata: dict[str, Any] | None = None
    ) -> None:
        """Accept the connection and register it under *topic* with optional metadata."""
        await websocket.accept()
        async with self._lock:
            self._connections.setdefault(topic, set()).add(websocket)
            if metadata:
                self._metadata[websocket] = metadata
        logger.info("WebSocket connected: topic=%s remote=%s", topic, websocket.client)

    async def disconnect(self, websocket: WebSocket, topic: str) -> None:
        """Remove *websocket* from *topic* and close it."""
        async with self._lock:
            conns = self._connections.get(topic)
            if conns is not None:
                conns.discard(websocket)
                if not conns:
                    del self._connections[topic]
            self._metadata.pop(websocket, None)
        logger.info("WebSocket disconnected: topic=%s remote=%s", topic, websocket.client)
        with contextlib.suppress(Exception):
            await websocket.close()  # noqa: S113

    def _is_authorized(self, ws: WebSocket, message: Any) -> bool:
        """Check if a connection is authorized to receive a message."""
        meta = self._metadata.get(ws)
        if meta is None:
            # No metadata (unauthenticated legacy) - allow all (shouldn't happen)
            return True

        permitted_amb = meta.get("permitted_ambulance_ids")
        permitted_req = meta.get("permitted_request_ids")
        permitted_hosp = meta.get("permitted_hospital_ids")

        # Dispatchers/admins: permitted lists are None meaning "all"
        if permitted_amb is None and permitted_req is None and permitted_hosp is None:
            return True

        # Check message content for resource identifiers
        msg = message if isinstance(message, dict) else {}
        amb_id = msg.get("ambulance_id")
        req_id = msg.get("request_id")
        hosp_id = msg.get("hospital_id")

        # If message has hospital_id, check against permitted hospitals
        if hosp_id is not None:
            if permitted_hosp is None:
                return True
            if permitted_hosp and hosp_id in permitted_hosp:
                return True
            if permitted_hosp:
                return False

        # If message has ambulance_id, check against permitted ambulances
        if amb_id is not None:
            if permitted_amb is None:
                return True
            if permitted_amb and amb_id in permitted_amb:
                return True
            # If no permitted ambulances, deny
            if not permitted_amb:
                return False
            return False

        # If message has request_id, check against permitted requests
        if req_id is not None:
            if permitted_req is None:
                return True
            if permitted_req and req_id in permitted_req:
                return True
            if not permitted_req:
                return False
            return False

        # No resource identifier in message - allow (e.g., status broadcasts)
        return True

    async def broadcast_to_topic(self, topic: str, message: Any) -> int:
        """Send *message* (JSON-serialisable) to authorized subscribers of *topic*.

        Returns the number of connections the message was sent to. Dead
        connections are removed silently. Unauthorized connections are skipped.
        """
        async with self._lock:
            conns = list(self._connections.get(topic, ()))

        if not conns:
            return 0

        sent = 0
        for ws in conns:
            if not self._is_authorized(ws, message):
                continue
            try:
                await ws.send_json(message)
                sent += 1
            except Exception:
                await self._drop(ws, topic)
        return sent

    async def broadcast(self, message: Any) -> int:
        """Send *message* to every connected client across all topics."""
        async with self._lock:
            all_conns: list[tuple[str, WebSocket]] = [
                (t, ws) for t, conns in self._connections.items() for ws in conns
            ]

        if not all_conns:
            return 0

        sent = 0
        for _topic, ws in all_conns:
            if not self._is_authorized(ws, message):
                continue
            try:
                await ws.send_json(message)
                sent += 1
            except Exception:
                await self._drop(ws, _topic)
        return sent

    async def update_permitted_resources(
        self,
        user_id: str,
        ambulance_ids: set[str] | None = None,
        request_ids: set[str] | None = None,
        hospital_ids: set[str] | None = None,
    ) -> None:
        """Update permitted resources for all connections belonging to a user.

        This fixes the M4 limitation where a patient's permitted ambulance set
        was frozen at connection time and did not include newly assigned ambulances.
        """
        async with self._lock:
            for ws, meta in self._metadata.items():
                if meta.get("user_id") != user_id:
                    continue
                if ambulance_ids is not None:
                    current = meta.get("permitted_ambulance_ids")
                    if current is None:
                        continue  # admin/dispatcher already sees all
                    meta["permitted_ambulance_ids"] = current | ambulance_ids
                if request_ids is not None:
                    current = meta.get("permitted_request_ids")
                    if current is None:
                        continue
                    meta["permitted_request_ids"] = current | request_ids
                if hospital_ids is not None:
                    current = meta.get("permitted_hospital_ids")
                    if current is None:
                        continue
                    meta["permitted_hospital_ids"] = current | hospital_ids

    async def _drop(self, ws: WebSocket, topic: str) -> None:
        """Remove a dead connection from its topic."""
        async with self._lock:
            conns = self._connections.get(topic)
            if conns is not None:
                conns.discard(ws)
                if not conns:
                    del self._connections[topic]
            self._metadata.pop(ws, None)
        logger.debug("Dropped dead WebSocket: topic=%s remote=%s", topic, ws.client)
