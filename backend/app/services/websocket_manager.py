"""WebSocket connection manager for real-time event broadcasting.

Provides topic-based subscription so clients can listen on channels like
``ambulances`` and ``requests``. Broadcasts are fire-and-forget; clients
that are disconnected are removed on the next write attempt.

Usage::

    manager = WebSocketManager()
    # in a FastAPI WebSocket endpoint:
    await manager.connect(websocket, topic)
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
    """Manage WebSocket connections grouped by topic."""

    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, topic: str) -> None:
        """Accept the connection and register it under *topic*."""
        await websocket.accept()
        async with self._lock:
            self._connections.setdefault(topic, set()).add(websocket)
        logger.info("WebSocket connected: topic=%s remote=%s", topic, websocket.client)

    async def disconnect(self, websocket: WebSocket, topic: str) -> None:
        """Remove *websocket* from *topic* and close it."""
        async with self._lock:
            conns = self._connections.get(topic)
            if conns is not None:
                conns.discard(websocket)
                if not conns:
                    del self._connections[topic]
        logger.info("WebSocket disconnected: topic=%s remote=%s", topic, websocket.client)
        with contextlib.suppress(Exception):
            await websocket.close()  # noqa: S113

    async def broadcast_to_topic(self, topic: str, message: Any) -> int:
        """Send *message* (JSON-serialisable) to every subscriber of *topic*.

        Returns the number of connections the message was sent to. Dead
        connections are removed silently.
        """
        async with self._lock:
            conns = list(self._connections.get(topic, ()))

        if not conns:
            return 0

        sent = 0
        for ws in conns:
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
            try:
                await ws.send_json(message)
                sent += 1
            except Exception:
                await self._drop(ws, _topic)
        return sent

    async def _drop(self, ws: WebSocket, topic: str) -> None:
        """Remove a dead connection from its topic."""
        async with self._lock:
            conns = self._connections.get(topic)
            if conns is not None:
                conns.discard(ws)
                if not conns:
                    del self._connections[topic]
        logger.debug("Dropped dead WebSocket: topic=%s remote=%s", topic, ws.client)
