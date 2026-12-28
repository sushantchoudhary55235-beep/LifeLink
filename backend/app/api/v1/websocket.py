"""WebSocket endpoint for real-time event streaming.

Clients subscribe to a topic (``ambulances`` or ``requests``) and receive
JSON messages broadcast by the backend. The connection manager lives in
``app.services.websocket_manager``.

Authentication is required. Tokens may be provided via the ``token`` query
parameter (browser-compatible) or the ``Authorization`` header.
"""

from __future__ import annotations

import logging
from typing import Annotated
from urllib.parse import unquote

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import verify_token
from app.models import Ambulance, CrewMember, Dispatch, EmergencyRequest, User
from app.models.crew import AmbulanceCrewAssignment
from app.models.enums import UserRole
from app.services.websocket_manager import WebSocketManager

logger = logging.getLogger(__name__)

router = APIRouter()

bearer = HTTPBearer(auto_error=False)

# Module-level manager (singleton for the process)
manager = WebSocketManager()


async def _authenticate_ws(
    websocket: WebSocket,
    session: AsyncSession,
) -> dict | None:
    """Authenticate a WebSocket connection.

    Returns a metadata dict with user_id, role, and permitted resources,
    or None if authentication fails.
    """
    # Try query parameter first (browser-compatible)
    token = websocket.query_params.get("token")
    # Fall back to Authorization header
    if not token:
        auth_header = websocket.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]

    if not token:
        logger.warning("WebSocket connection rejected: missing token")
        return None

    payload = verify_token(unquote(token) if token else "")
    if payload is None:
        logger.warning("WebSocket connection rejected: invalid or expired token")
        return None

    user_id_str = payload.get("sub", "")
    role_str = payload.get("role", "")
    if not user_id_str:
        logger.warning("WebSocket connection rejected: missing sub claim")
        return None

    # Verify user exists and is active
    try:
        from uuid import UUID as _UUID
        user_uuid = _UUID(user_id_str)
    except ValueError:
        logger.warning("WebSocket connection rejected: invalid user ID")
        return None

    result = await session.execute(
        select(User).where(User.id == user_uuid, User.deleted_at.is_(None))
    )
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        logger.warning("WebSocket connection rejected: user not found or inactive")
        return None

    metadata: dict = {
        "user_id": user_id_str,
        "role": role_str,
        "permitted_ambulance_ids": set(),
        "permitted_request_ids": set(),
        "permitted_hospital_ids": set(),
    }

    # Determine permitted resources based on role
    if role_str in ("DISPATCHER", "ADMIN"):
        # Dispatchers and admins can see all fleet updates
        metadata["permitted_ambulance_ids"] = None  # None = all
        metadata["permitted_request_ids"] = None  # None = all
    elif role_str == "EMT":
        # Driver can only see their assigned ambulance
        stmt = select(CrewMember).where(CrewMember.user_id == user_uuid)
        result = await session.execute(stmt)
        crew_member = result.scalar_one_or_none()
        if crew_member is not None:
            stmt = select(AmbulanceCrewAssignment).where(
                AmbulanceCrewAssignment.crew_member_id == crew_member.id,
                AmbulanceCrewAssignment.is_active.is_(True),
            )
            result = await session.execute(stmt)
            assignment = result.scalar_one_or_none()
            if assignment is not None:
                metadata["permitted_ambulance_ids"] = {str(assignment.ambulance_id)}
        # Also find requests assigned to this ambulance
        if metadata["permitted_ambulance_ids"]:
            amb_ids = metadata["permitted_ambulance_ids"]
            stmt = select(Dispatch).where(
                Dispatch.ambulance_id.in_([__import__("uuid").UUID(aid) for aid in amb_ids]),
                Dispatch.cancelled_at.is_(None),
            )
            result = await session.execute(stmt)
            dispatches = list(result.scalars().all())
            metadata["permitted_request_ids"] = {str(d.request_id) for d in dispatches}
    elif role_str == "PATIENT":
        # Patient can only see their own emergency requests
        stmt = select(EmergencyRequest).where(
            EmergencyRequest.requester_id == user_uuid,
            EmergencyRequest.deleted_at.is_(None),
        )
        result = await session.execute(stmt)
        requests = list(result.scalars().all())
        metadata["permitted_request_ids"] = {str(r.id) for r in requests}
        # Find ambulances assigned to those requests
        if metadata["permitted_request_ids"]:
            req_ids = metadata["permitted_request_ids"]
            stmt = select(Dispatch).where(
                Dispatch.request_id.in_([__import__("uuid").UUID(rid) for rid in req_ids]),
                Dispatch.cancelled_at.is_(None),
            )
            result = await session.execute(stmt)
            dispatches = list(result.scalars().all())
            metadata["permitted_ambulance_ids"] = {str(d.ambulance_id) for d in dispatches}
    elif role_str == "HOSPITAL_STAFF":
        # Hospital staff can only see their own hospital's information
        # Resolve hospital_id from user
        if user.hospital_id is None:
            logger.warning("WebSocket connection rejected: hospital staff has no hospital assignment")
            return None
        metadata["permitted_hospital_ids"] = {str(user.hospital_id)}
        # Find dispatches routed to this hospital
        stmt = select(Dispatch).where(
            Dispatch.hospital_id == user.hospital_id,
            Dispatch.cancelled_at.is_(None),
        )
        result = await session.execute(stmt)
        dispatches = list(result.scalars().all())
        metadata["permitted_ambulance_ids"] = {str(d.ambulance_id) for d in dispatches}
        metadata["permitted_request_ids"] = {str(d.request_id) for d in dispatches}
    else:
        # Other roles (SYSTEM) - no access
        logger.warning("WebSocket connection rejected: role %s not authorized for location updates", role_str)
        return None

    return metadata


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
) -> None:
    """WebSocket endpoint: subscribe to ``ambulances`` or ``requests`` topics.

    Query parameter ``?topic=ambulances`` selects the channel.
    Authentication is required via ``?token=...`` query param or Authorization header.
    """
    topic = websocket.query_params.get("topic", "requests")
    if topic not in ("ambulances", "requests"):
        topic = "requests"

    # Authenticate before accepting connection
    async with _get_db_session() as session:
        metadata = await _authenticate_ws(websocket, session)

    if metadata is None:
        await websocket.close(code=4001, reason="Unauthorized")
        return

    await manager.connect(websocket, topic, metadata)
    logger.info(
        "WebSocket connected: topic=%s role=%s user=%s",
        topic,
        metadata.get("role"),
        metadata.get("user_id"),
    )

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected: topic=%s remote=%s", topic, websocket.client)
    finally:
        await manager.disconnect(websocket, topic)


@router.get("/ws/status")
async def ws_status() -> dict[str, object]:
    """Return the current number of connected WebSocket clients per topic."""
    return {
        "topics": {topic: len(conns) for topic, conns in manager._connections.items()},
        "total": sum(len(conns) for conns in manager._connections.values()),
    }


def _get_db_session():
    """Context manager for database session."""
    from contextlib import asynccontextmanager
    from app.core.database import async_session_factory

    @asynccontextmanager
    async def _session():
        async with async_session_factory() as session:
            try:
                yield session
            finally:
                await session.close()

    return _session()