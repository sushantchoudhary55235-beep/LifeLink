"""Centralized backend simulated GPS service.

The backend is the single source of truth for ambulance location. This
module owns the simulation loop, prevents duplicate tasks per ambulance,
and broadcasts location updates via the WebSocket manager.

Movement is linear interpolation between the ambulance's current
coordinates and the pickup coordinates. No random jumps, no external
routing APIs.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_factory
from app.models import Ambulance, EmergencyRequest
from app.models.enums import AmbulanceStatus, RequestStatus

logger = logging.getLogger(__name__)

# Configurable simulation parameters
SIMULATED_SPEED_KMH = 60.0
UPDATE_INTERVAL_SECONDS = 2.0
MAX_SIMULATION_DURATION_SECONDS = 300.0  # 5 minutes max


class GpsSimulator:
    """Manages per-ambulance simulation tasks."""

    def __init__(self) -> None:
        self._tasks: dict[UUID, asyncio.Task[None]] = {}
        self._lock = asyncio.Lock()

    async def start_simulation(
        self,
        ambulance_id: UUID,
        request_id: UUID,
        ws_manager: Any = None,
    ) -> bool:
        """Start a simulation for the given ambulance/request pair.

        Returns True if started, False if already running or invalid.
        """
        async with self._lock:
            if ambulance_id in self._tasks:
                task = self._tasks[ambulance_id]
                if not task.done():
                    logger.warning("Simulation already running for ambulance %s", ambulance_id)
                    return False
                # Clean up completed task
                del self._tasks[ambulance_id]

        # Validate state in DB
        async with async_session_factory() as session:
            ambulance = await session.get(Ambulance, ambulance_id)
            request = await session.get(EmergencyRequest, request_id)
            if ambulance is None or request is None:
                logger.error("Ambulance or request not found for simulation")
                return False
            if ambulance.status not in (AmbulanceStatus.ASSIGNED, AmbulanceStatus.ENROUTE_SCENE):
                logger.warning("Ambulance %s not in valid status for simulation: %s", ambulance_id, ambulance.status)
                return False
            if request.status not in (RequestStatus.ASSIGNED, RequestStatus.ENROUTE_SCENE):
                logger.warning("Request %s not in valid status for simulation: %s", request_id, request.status)
                return False

            # Extract coordinates
            amb_coords = _extract_coords(ambulance.location)
            req_coords = _extract_coords(request.location)
            if amb_coords is None or req_coords is None:
                logger.error("Missing coordinates for simulation: amb=%s req=%s", amb_coords, req_coords)
                return False

        # Start the simulation task
        task = asyncio.create_task(
            self._run_simulation(ambulance_id, request_id, amb_coords, req_coords, ws_manager)
        )
        async with self._lock:
            self._tasks[ambulance_id] = task
        return True

    async def stop_simulation(self, ambulance_id: UUID) -> None:
        """Stop a running simulation."""
        async with self._lock:
            task = self._tasks.pop(ambulance_id, None)
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
            logger.info("Stopped simulation for ambulance %s", ambulance_id)

    def is_running(self, ambulance_id: UUID) -> bool:
        task = self._tasks.get(ambulance_id)
        return task is not None and not task.done()

    async def _run_simulation(
        self,
        ambulance_id: UUID,
        request_id: UUID,
        start_coords: tuple[float, float],
        target_coords: tuple[float, float],
        ws_manager: Any,
    ) -> None:
        """Run the simulation loop until arrival or cancellation."""
        try:
            start_lng, start_lat = start_coords
            target_lng, target_lat = target_coords
            total_distance = _haversine(start_lng, start_lat, target_lng, target_lat)
            if total_distance <= 0:
                logger.info("Ambulance already at target, skipping simulation")
                return

            speed_ms = SIMULATED_SPEED_KMH * 1000 / 3600  # m/s
            step_distance_per_update = speed_ms * UPDATE_INTERVAL_SECONDS
            progress = 0.0
            elapsed = 0.0

            while progress < 1.0 and elapsed < MAX_SIMULATION_DURATION_SECONDS:
                await asyncio.sleep(UPDATE_INTERVAL_SECONDS)
                elapsed += UPDATE_INTERVAL_SECONDS

                progress = min(1.0, progress + step_distance_per_update / (total_distance * 1000))
                current_lng = start_lng + (target_lng - start_lng) * progress
                current_lat = start_lat + (target_lat - start_lat) * progress
                remaining_km = total_distance * (1.0 - progress)
                eta_min = (remaining_km / SIMULATED_SPEED_KMH) * 60 if progress < 1.0 else 0.0

                # Persist location
                async with async_session_factory() as session:
                    ambulance = await session.get(Ambulance, ambulance_id)
                    if ambulance is None:
                        logger.warning("Ambulance %s disappeared, stopping simulation", ambulance_id)
                        break
                    # Check if request is still valid (not cancelled/closed)
                    request = await session.get(EmergencyRequest, request_id)
                    if request is None or request.status in (RequestStatus.CANCELLED, RequestStatus.CLOSED):
                        logger.info("Request %s no longer valid, stopping simulation", request_id)
                        break
                    ambulance.location = {"type": "Point", "coordinates": [current_lng, current_lat]}
                    ambulance.location_updated_at = datetime.now(UTC)
                    await session.commit()

                # Broadcast location update
                if ws_manager is not None:
                    try:
                        await ws_manager.broadcast_to_topic(
                            "ambulances",
                            {
                                "type": "location_update",
                                "ambulance_id": str(ambulance_id),
                                "request_id": str(request_id),
                                "location_lng": current_lng,
                                "location_lat": current_lat,
                                "timestamp": datetime.now(UTC).isoformat(),
                                "journey_status": "enroute_pickup",
                                "remaining_distance_km": round(remaining_km, 2),
                                "eta_min": round(eta_min, 1),
                                "simulated": True,
                            },
                        )
                    except Exception:
                        logger.warning("WebSocket broadcast failed during simulation", exc_info=True)

                if progress >= 1.0:
                    break

            # Arrival: update request status (only if still en route)
            async with async_session_factory() as session:
                request = await session.get(EmergencyRequest, request_id)
                if request is not None and request.status in (RequestStatus.ASSIGNED, RequestStatus.ENROUTE_SCENE):
                    request.status = RequestStatus.ON_SCENE
                    request.last_status_change_at = datetime.now(UTC)
                    await session.commit()
                ambulance = await session.get(Ambulance, ambulance_id)
                if ambulance is not None and ambulance.status in (AmbulanceStatus.ASSIGNED, AmbulanceStatus.ENROUTE_SCENE):
                    ambulance.status = AmbulanceStatus.ON_SCENE
                    await session.commit()

            logger.info("Simulation completed for ambulance %s (request %s)", ambulance_id, request_id)

        except asyncio.CancelledError:
            logger.info("Simulation cancelled for ambulance %s", ambulance_id)
            raise
        except Exception:
            logger.exception("Simulation error for ambulance %s", ambulance_id)
        finally:
            async with self._lock:
                self._tasks.pop(ambulance_id, None)


# Singleton instance
gps_simulator = GpsSimulator()


def _extract_coords(location: dict[str, Any] | None) -> tuple[float, float] | None:
    if not isinstance(location, dict):
        return None
    coords = location.get("coordinates")
    if not isinstance(coords, (list, tuple)) or len(coords) < 2:
        return None
    try:
        return (float(coords[0]), float(coords[1]))
    except (TypeError, ValueError):
        return None


def _haversine(lng1: float, lat1: float, lng2: float, lat2: float) -> float:
    import math
    R = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c
