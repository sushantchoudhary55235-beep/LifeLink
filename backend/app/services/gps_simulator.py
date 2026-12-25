"""GPS position simulator for the ambulance fleet.

Generates realistic position updates for ambulances by applying small random
walk steps to the last known position. Designed to feed the WebSocket
broadcast layer so the dispatcher map shows live movement.

In production this would be replaced by real GPS device feeds; for the demo
it runs as a background task that updates positions every few seconds.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import random
from datetime import UTC, datetime
from math import cos, sin
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db_context
from app.models import Ambulance
from app.models.enums import AmbulanceStatus
from app.services.audit_service import log_audit_event
from app.services.request_service import _build_point

logger = logging.getLogger(__name__)

# How far (in degrees) an ambulance can drift per tick at the equator.
_MAX_STEP_DEG = 0.002  # ~220 m at the equator


def _random_step() -> tuple[float, float]:
    """Return a small random (dlng, dlat) step."""
    angle = random.uniform(0, 2 * 3.1415926535)
    step = random.uniform(0, _MAX_STEP_DEG)
    dlng = step * cos(angle)
    dlat = step * sin(angle)
    return round(dlng, 6), round(dlat, 6)


async def run_gps_simulator_tick(
    session: AsyncSession,
    *,
    moved_ambulances: set[UUID] | None = None,
) -> list[dict[str, object]]:
    """Advance one GPS tick for all ambulances that are moving.

    Returns a list of broadcast payloads for ambulances whose position
    changed (or whose status changed).
    """
    if moved_ambulances is None:
        moved_ambulances = set()

    stmt = select(Ambulance).where(
        Ambulance.is_active.is_(True),
        Ambulance.status.in_(
            [
                AmbulanceStatus.ASSIGNED,
                AmbulanceStatus.ENROUTE_SCENE,
                AmbulanceStatus.ON_SCENE,
                AmbulanceStatus.TRANSPORTING,
                AmbulanceStatus.RETURNING,
            ]
        ),
    )
    result = await session.execute(stmt)
    ambulances = list(result.scalars().all())

    payloads: list[dict[str, Any]] = []
    for ambulance in ambulances:
        if ambulance.location is None:
            continue

        dlng, dlat = _random_step()

        # Extract coordinates from dict (GeoJSON Point format)
        coords = ambulance.location.get("coordinates")
        if coords is None or not isinstance(coords, list) or len(coords) < 2:  # noqa: PLR2004
            logger.warning("Ambulance %s has invalid location format", ambulance.id)
            continue
        new_lng = round(float(coords[0]) + dlng, 6)
        new_lat = round(float(coords[1]) + dlat, 6)

        ambulance.location = _build_point(new_lng, new_lat)
        ambulance.location_updated_at = datetime.now(UTC)
        await session.flush()

        payload: dict[str, Any] = {
            "type": "ambulance_position",
            "data": {
                "id": str(ambulance.id),
                "vehicle_id": ambulance.vehicle_id,
                "call_sign": ambulance.call_sign,
                "status": ambulance.status.value,
                "location_lng": new_lng,
                "location_lat": new_lat,
                "location_updated_at": ambulance.location_updated_at.isoformat(),
            },
        }
        payloads.append(payload)
        moved_ambulances.add(ambulance.id)

    # Audit trail only for ambulances whose position moved
    for amb_id in moved_ambulances:
        await log_audit_event(
            session,
            action="UPDATE",
            resource_type="ambulances",
            resource_id=amb_id,
            payload={"location": {"updated": True}},
        )

    return payloads


class GpsSimulator:
    """Background GPS simulator that periodically moves ambulances.

    Usage::

        sim = GpsSimulator(interval=5.0)
        await sim.start()  # runs until cancelled
        await sim.stop()
    """

    def __init__(self, interval: float = 5.0) -> None:
        self._interval = interval
        self._task: asyncio.Task[None] | None = None
        self._running = False

    async def start(self) -> None:
        """Start the background tick loop."""
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        """Stop the background tick loop."""
        self._running = False
        if self._task is not None:
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
            self._task = None

    async def _loop(self) -> None:
        """Main loop: acquire a session, tick, sleep, repeat."""
        while self._running:
            try:
                async with get_db_context() as session:
                    await run_gps_simulator_tick(session)
            except Exception:
                logger.exception("GPS simulator tick failed")
            await asyncio.sleep(self._interval)
