"""Centralized backend simulated GPS service.

The backend is the single source of truth for ambulance location. This
module owns the simulation loop, prevents duplicate tasks per ambulance,
and broadcasts location updates via the WebSocket manager.

Movement follows OSRM road routes in two legs:
- Leg 1: ambulance -> pickup
- Leg 2: pickup -> hospital (when hospital coords available)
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
from app.models import Ambulance, EmergencyRequest, Dispatch, Hospital
from app.models.enums import AmbulanceStatus, RequestStatus
from app.services.routing_service import fetch_route_points, interpolate_along_route, route_distance_km

logger = logging.getLogger(__name__)

# Configurable simulation parameters
SIMULATED_SPEED_KMH = 60.0
UPDATE_INTERVAL_SECONDS = 2.0
MAX_SIMULATION_DURATION_SECONDS = 300.0  # 5 minutes max


class GpsSimulator:
    """Manages per-ambulance simulation tasks."""

    def __init__(self) -> None:
        self._tasks: dict[UUID, asyncio.Task[None]] = {}  # keyed by ambulance_id
        self._lock = asyncio.Lock()
        self._request_tasks: dict[UUID, UUID] = {}  # request_id -> ambulance_id (for check)

    async def start_simulation(
        self,
        ambulance_id: UUID,
        request_id: UUID,
        ws_manager: Any = None,
    ) -> bool:
        """Start a simulation for the given ambulance/request pair.

        Returns True if started, False if already running or invalid.
        Simulation tasks are keyed by request_id to prevent a second request
        from overwriting an existing simulation on the same ambulance.
        """
        async with self._lock:
            if request_id in self._request_tasks:
                logger.warning("Simulation already running for request %s", request_id)
                return False
            if ambulance_id in self._tasks:
                task = self._tasks[ambulance_id]
                if not task.done():
                    logger.warning("Simulation already running for ambulance %s", ambulance_id)
                    return False
                del self._tasks[ambulance_id]
            self._request_tasks[request_id] = ambulance_id

        # --- DEBUG LOG: log request_id, submitted coords, persisted coords, ambulance coords, req_coords ---
        async with async_session_factory() as session:
            request = await session.get(EmergencyRequest, request_id)
            ambulance = await session.get(Ambulance, ambulance_id)
            if request is None or ambulance is None:
                logger.error("Request %s or ambulance %s not found for simulation", request_id, ambulance_id)
                async with self._lock:
                    self._request_tasks.pop(request_id, None)
                return False

            # Log submitted/selected/coords at entry
            submitted_lng, submitted_lat = _extract_coords(request.location) if request.location else (None, None)
            persisted_lng, persisted_lat = _extract_coords(request.location) if request.location else (None, None)
            amb_lng, amb_lat = _extract_coords(ambulance.location) if ambulance.location else (None, None)
            req_coords = _extract_coords(request.location)

            logger.info(
                "start_simulation entry: request_id=%s submitted_coords=(lng=%.6f, lat=%.6f) "
                "persisted_coords=(lng=%.6f, lat=%.6f) ambulance_coords=(lng=%.6f, lat=%.6f) req_coords=%s",
                request_id,
                submitted_lng, submitted_lat,
                persisted_lng, persisted_lat,
                amb_lng, amb_lat,
                req_coords,
            )

        # Validate state in DB
        async with async_session_factory() as session:
            ambulance = await session.get(Ambulance, ambulance_id)
            request = await session.get(EmergencyRequest, request_id)
            if ambulance is None or request is None:
                logger.error("Ambulance or request not found for simulation")
                async with self._lock:
                    self._request_tasks.pop(request_id, None)
                return False
            if ambulance.status not in (AmbulanceStatus.ASSIGNED, AmbulanceStatus.ENROUTE_SCENE):
                logger.warning("Ambulance %s not in valid status for simulation: %s", ambulance_id, ambulance.status)
                async with self._lock:
                    self._request_tasks.pop(request_id, None)
                return False
            if request.status not in (RequestStatus.ASSIGNED, RequestStatus.ENROUTE_SCENE):
                logger.warning("Request %s not in valid status for simulation: %s", request_id, request.status)
                async with self._lock:
                    self._request_tasks.pop(request_id, None)
                return False

            amb_coords = _extract_coords(ambulance.location)
            req_coords = _extract_coords(request.location)
            if amb_coords is None or req_coords is None:
                logger.error("Missing coordinates for simulation: amb=%s req=%s", amb_coords, req_coords)
                async with self._lock:
                    self._request_tasks.pop(request_id, None)
                return False

            amb_call_sign = ambulance.call_sign
            amb_vehicle_id = ambulance.vehicle_id

            # Resolve hospital name + coords from dispatch in the same session
            hospital_name: str | None = None
            hospital_coords: tuple[float, float] | None = None
            try:
                stmt = select(Dispatch).where(Dispatch.request_id == request_id)
                dispatch = (await session.execute(stmt)).scalar_one_or_none()
                if dispatch and dispatch.hospital_id:
                    hosp = await session.get(Hospital, dispatch.hospital_id)
                    if hosp:
                        hospital_name = hosp.name
                        hospital_coords = _extract_coords(hosp.location)
            except Exception:
                logger.exception("Failed to resolve hospital for dispatch")

        # Resolve a road route: ambulance -> pickup (Leg 1)
        route_amb_to_pickup = await fetch_route_points(amb_coords[0], amb_coords[1], req_coords[0], req_coords[1])

        # Second leg: pickup -> hospital (only if hospital coords exist)
        route_pickup_to_hospital: list[tuple[float, float]] = []
        if hospital_coords is not None:
            try:
                route_pickup_to_hospital = await fetch_route_points(
                    req_coords[0], req_coords[1],
                    hospital_coords[0], hospital_coords[1],
                )
            except Exception:
                logger.exception("Failed to fetch hospital route leg")

        # Start the simulation task
        task = asyncio.create_task(
            self._run_simulation(
                ambulance_id, request_id, amb_coords, req_coords,
                route_amb_to_pickup, route_pickup_to_hospital,
                ws_manager, amb_call_sign, hospital_name, amb_vehicle_id,
            )
        )
        async with self._lock:
            self._tasks[ambulance_id] = task
        return True

    async def stop_simulation(self, ambulance_id: UUID) -> None:
        """Stop a running simulation."""
        async with self._lock:
            task = self._tasks.pop(ambulance_id, None)
            for req_id, amb_id in list(self._request_tasks.items()):
                if amb_id == ambulance_id:
                    self._request_tasks.pop(req_id, None)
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
        pickup_coords: tuple[float, float],
        route_leg1: list[tuple[float, float]],
        route_leg2: list[tuple[float, float]],
        ws_manager: Any,
        call_sign: str | None = None,
        hospital_name: str | None = None,
        vehicle_id: str | None = None,
    ) -> None:
        """Run the simulation loop: leg 1 (ambulance -> pickup) then leg 2 (pickup -> hospital)."""
        try:
            start_lng, start_lat = start_coords
            pickup_lng, pickup_lat = pickup_coords
            if not route_leg1 or len(route_leg1) < 2:
                route_leg1 = [(start_lng, start_lat), (pickup_lng, pickup_lat)]

            total_distance_leg1 = route_distance_km(route_leg1)
            if total_distance_leg1 <= 0:
                logger.info("Ambulance already at pickup, skipping leg 1")
            else:
                speed_ms = SIMULATED_SPEED_KMH * 1000 / 3600
                step_distance_per_update = speed_ms * UPDATE_INTERVAL_SECONDS
                progress = 0.0
                elapsed = 0.0

                while progress < 1.0 and elapsed < MAX_SIMULATION_DURATION_SECONDS:
                    await asyncio.sleep(UPDATE_INTERVAL_SECONDS)
                    elapsed += UPDATE_INTERVAL_SECONDS

                    progress = min(1.0, progress + step_distance_per_update / max(total_distance_leg1 * 1000, 1))
                    current_lng, current_lat = interpolate_along_route(route_leg1, progress)
                    remaining_km = total_distance_leg1 * (1.0 - progress)
                    eta_min = (remaining_km / SIMULATED_SPEED_KMH) * 60 if progress < 1.0 else 0.0

                    # Remaining route coords (from current position to end of leg 1)
                    remaining_route = route_leg1[int(progress * (len(route_leg1) - 1)):] if progress < 1.0 else []
                    if not remaining_route or len(remaining_route) < 2:
                        remaining_route = [(current_lng, current_lat), (pickup_lng, pickup_lat)]

                    async with async_session_factory() as session:
                        ambulance = await session.get(Ambulance, ambulance_id)
                        if ambulance is None:
                            logger.warning("Ambulance %s disappeared, stopping simulation", ambulance_id)
                            break
                        request = await session.get(EmergencyRequest, request_id)
                        if request is None or request.status in (RequestStatus.CANCELLED, RequestStatus.CLOSED):
                            logger.info("Request %s no longer valid, stopping simulation", request_id)
                            break
                        ambulance.location = {"type": "Point", "coordinates": [current_lng, current_lat], "source": "simulated"}
                        ambulance.location_updated_at = datetime.now(UTC)
                        await session.commit()

                    if ws_manager is not None:
                        try:
                            await ws_manager.broadcast_to_topic(
                                "ambulances",
                                {
                                    "type": "location_update",
                                    "ambulance_id": str(ambulance_id),
                                    "request_id": str(request_id),
                                    "call_sign": call_sign,
                                    "driver_name": call_sign,
                                    "ambulance_number": vehicle_id or call_sign,
                                    "hospital_name": hospital_name,
                                    "location_lng": current_lng,
                                    "location_lat": current_lat,
                                    "timestamp": datetime.now(UTC).isoformat(),
                                    "journey_status": "enroute_pickup",
                                    "stage": "enroute_pickup",
                                    "remaining_distance_km": round(remaining_km, 2),
                                    "eta_min": round(eta_min, 1),
                                    "route_coords": [[p[0], p[1]] for p in remaining_route],
                                    "simulated": True,
                                    "pickup_lng": pickup_lng,
                                    "pickup_lat": pickup_lat,
                                },
                            )
                        except Exception:
                            logger.warning("WebSocket broadcast failed during simulation", exc_info=True)

                    if progress >= 1.0:
                        break

            # Arrived at pickup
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

            # Leg 2: pickup -> hospital (if hospital coords exist and leg 2 has points)
            if route_leg2 and len(route_leg2) >= 2:
                total_distance_leg2 = route_distance_km(route_leg2)
                if total_distance_leg2 > 0:
                    speed_ms = SIMULATED_SPEED_KMH * 1000 / 3600
                    step_distance_per_update = speed_ms * UPDATE_INTERVAL_SECONDS
                    progress = 0.0
                    elapsed = 0.0

                    while progress < 1.0 and elapsed < MAX_SIMULATION_DURATION_SECONDS:
                        await asyncio.sleep(UPDATE_INTERVAL_SECONDS)
                        elapsed += UPDATE_INTERVAL_SECONDS

                        progress = min(1.0, progress + step_distance_per_update / max(total_distance_leg2 * 1000, 1))
                        current_lng, current_lat = interpolate_along_route(route_leg2, progress)
                        remaining_km = total_distance_leg2 * (1.0 - progress)
                        eta_min = (remaining_km / SIMULATED_SPEED_KMH) * 60 if progress < 1.0 else 0.0

                        remaining_route = route_leg2[int(progress * (len(route_leg2) - 1)):] if progress < 1.0 else []
                        if not remaining_route or len(remaining_route) < 2:
                            remaining_route = [(current_lng, current_lat), (route_leg2[-1][0], route_leg2[-1][1])]

                        async with async_session_factory() as session:
                            ambulance = await session.get(Ambulance, ambulance_id)
                            if ambulance is None:
                                logger.warning("Ambulance %s disappeared, stopping simulation", ambulance_id)
                                break
                            request = await session.get(EmergencyRequest, request_id)
                            if request is None or request.status in (RequestStatus.CANCELLED, RequestStatus.CLOSED):
                                logger.info("Request %s no longer valid, stopping simulation", request_id)
                                break
                            ambulance.location = {"type": "Point", "coordinates": [current_lng, current_lat], "source": "simulated"}
                            ambulance.location_updated_at = datetime.now(UTC)
                            await session.commit()

                        if ws_manager is not None:
                            try:
                                await ws_manager.broadcast_to_topic(
                                    "ambulances",
                                    {
                                        "type": "location_update",
                                        "ambulance_id": str(ambulance_id),
                                        "request_id": str(request_id),
                                        "call_sign": call_sign,
                                        "driver_name": call_sign,
                                        "ambulance_number": vehicle_id or call_sign,
                                        "hospital_name": hospital_name,
                                        "location_lng": current_lng,
                                        "location_lat": current_lat,
                                        "timestamp": datetime.now(UTC).isoformat(),
                                        "journey_status": "enroute_hospital",
                                        "stage": "enroute_hospital",
                                        "remaining_distance_km": round(remaining_km, 2),
                                        "eta_min": round(eta_min, 1),
                                        "route_coords": [[p[0], p[1]] for p in remaining_route],
                                        "simulated": True,
                                        "pickup_lng": pickup_lng,
                                        "pickup_lat": pickup_lat,
                                    },
                                )
                            except Exception:
                                logger.warning("WebSocket broadcast failed during simulation", exc_info=True)

                        if progress >= 1.0:
                            break

                    # Arrived at hospital
                    async with async_session_factory() as session:
                        request = await session.get(EmergencyRequest, request_id)
                        if request is not None and request.status in (RequestStatus.ON_SCENE, RequestStatus.ENROUTE_SCENE):
                            request.status = RequestStatus.TRANSPORTING
                            request.last_status_change_at = datetime.now(UTC)
                            await session.commit()
                        ambulance = await session.get(Ambulance, ambulance_id)
                        if ambulance is not None and ambulance.status in (AmbulanceStatus.ON_SCENE, AmbulanceStatus.ENROUTE_SCENE):
                            ambulance.status = AmbulanceStatus.TRANSPORTING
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
                for req_id, amb_id in list(self._request_tasks.items()):
                    if amb_id == ambulance_id:
                        self._request_tasks.pop(req_id, None)


# Singleton instance
gps_simulator = GpsSimulator()


def _extract_coords(location: dict[str, Any] | None) -> tuple[float, float] | None:
    if not isinstance(location, dict):
        return None
    coords = location.get("coordinates")
    if not isinstance(coords, (list, tuple)) or len(coords) < 2:
        return None
    try:
        lng = float(coords[0])
        lat = float(coords[1])
    except (TypeError, ValueError):
        return None
    return (lng, lat)
