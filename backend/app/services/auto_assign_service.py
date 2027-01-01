"""Auto-assignment service for emergency requests.

When a patient submits an emergency request, this service:
1. Selects the nearest non-diverted hospital matching the required facility (with available beds).
2. Selects the nearest available ambulance (preferring fresh live-GPS drivers, with OSRM ETA refinement).
3. Creates a dispatch record linking them.
4. Starts GPS simulation along the OSRM route (ambulance -> pickup -> hospital).
"""
from __future__ import annotations

import logging
import math
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_factory
from app.models import Ambulance, Dispatch, EmergencyRequest, Hospital
from app.models.enums import AmbulanceStatus, DispatchStatus, HospitalDiversion, RequestStatus
from app.services.gps_simulator import gps_simulator
from app.services.routing_service import fetch_route_points, route_distance_km

logger = logging.getLogger(__name__)

FACILITY_MAP: dict[str, str] = {
    "cardiac": "cardiac_icu",
    "heart": "cardiac_icu",
    "trauma": "trauma_center",
    "accident": "trauma_center",
    "pediatric": "pediatric",
    "child": "pediatric",
    "neuro": "neurology",
    "stroke": "neurology",
    "general": "general_emergency",
}

PUNE_LAT_MIN = 18.3
PUNE_LAT_MAX = 18.7
PUNE_LNG_MIN = 73.7
PUNE_LNG_MAX = 74.0

SIMULATED_SPEED_KMH = 60.0
LIVE_GPS_MAX_AGE_SECONDS = 60
OSRM_TOP_N = 5


def _valid_pune_coord(lat: float, lng: float) -> bool:
    """Reject null/swapped/out-of-bounds coords for Pune."""
    try:
        lat = float(lat)
        lng = float(lng)
    except (TypeError, ValueError):
        return False
    if math.isnan(lat) or math.isnan(lng) or lat == 0.0 or lng == 0.0:
        return False
    if (PUNE_LNG_MIN <= lat <= PUNE_LNG_MAX) and (PUNE_LAT_MIN <= lng <= PUNE_LAT_MAX):
        return False
    return (PUNE_LAT_MIN <= lat <= PUNE_LAT_MAX) and (PUNE_LNG_MIN <= lng <= PUNE_LNG_MAX)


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
    if not _valid_pune_coord(lat, lng):
        return None
    return (lng, lat)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius_km = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return radius_km * 2 * math.asin(math.sqrt(min(1.0, a)))


def _facility_for_type(emergency_type: str | None) -> str:
    if not emergency_type:
        return "general_emergency"
    return FACILITY_MAP.get(emergency_type.strip().lower(), "general_emergency")


async def _available_beds(hospital: Hospital) -> int:
    """Count available beds from bed_groups (or bed_count - occupied_beds fallback)."""
    total_avail = 0
    if hospital.bed_groups:
        for g in hospital.bed_groups:
            if isinstance(g, dict):
                total_avail += max(0, int(g.get("available_beds", 0) or 0))
    if total_avail == 0:
        fallback = (hospital.bed_count or 0) - (hospital.occupied_beds or 0)
        if fallback > 0:
            total_avail = fallback
    return total_avail


def _is_diverted(hospital: Hospital) -> bool:
    diversion = getattr(hospital, "diversion_status", None)
    if diversion is None:
        return False
    value = diversion.value if hasattr(diversion, "value") else str(diversion)
    return value.lower() in {HospitalDiversion.DIVERTED.value.lower(), "full", "closed"}


async def _find_nearest_hospital(
    session: AsyncSession,
    req_lng: float,
    req_lat: float,
    facility: str,
) -> Hospital | None:
    """Find nearest non-diverted hospital matching facility with available beds."""
    stmt = select(Hospital)
    if hasattr(Hospital, "deleted_at"):
        stmt = stmt.where(Hospital.deleted_at.is_(None))
    hospitals = list((await session.execute(stmt)).scalars().all())

    is_general_injury = facility in {"accident", "injury", "accident_or_injury", "general", "general_emergency"}
    candidates: list[tuple[Hospital, float]] = []

    for h in hospitals:
        if _is_diverted(h):
            continue
        avail = await _available_beds(h)
        if avail <= 0:
            continue
        caps = h.capabilities or []
        if not is_general_injury and facility not in caps:
            continue
        coords = _extract_coords(h.location)
        if coords is None:
            continue
        dist = _haversine_km(req_lat, req_lng, coords[1], coords[0])
        tie_break = -0.3 if ("trauma_center" in caps or "general_emergency" in caps) else 0.0
        candidates.append((h, dist + tie_break))

    if not candidates and not is_general_injury:
        for h in hospitals:
            if _is_diverted(h):
                continue
            avail = await _available_beds(h)
            caps = h.capabilities or []
            if "general_emergency" not in caps or avail <= 0:
                continue
            coords = _extract_coords(h.location)
            if coords is None:
                continue
            dist = _haversine_km(req_lat, req_lng, coords[1], coords[0])
            candidates.append((h, dist))

    if not candidates:
        return None
    candidates.sort(key=lambda x: x[1])
    return candidates[0][0]


def _is_fresh_gps(ambulance: Ambulance, now: datetime) -> bool:
    updated_at = getattr(ambulance, "location_updated_at", None)
    if updated_at is None:
        return False
    if updated_at.tzinfo is None:
        updated_at = updated_at.replace(tzinfo=UTC)
    return (now - updated_at) <= timedelta(seconds=LIVE_GPS_MAX_AGE_SECONDS)


async def _find_nearest_ambulance(
    session: AsyncSession,
    req_lng: float,
    req_lat: float,
) -> Ambulance | None:
    """Find nearest available ambulance, preferring fresh live-GPS drivers with consistent ETA sorting."""
    stmt = (
        select(Ambulance)
        .where(
            Ambulance.is_active.is_(True),
            Ambulance.status == AmbulanceStatus.AVAILABLE,
        )
        .with_for_update(skip_locked=True)
    )
    ambulances = list((await session.execute(stmt)).scalars().all())
    now = datetime.now(UTC)

    valid_candidates: list[tuple[Ambulance, float, float, float, bool]] = []
    for a in ambulances:
        if str(a.status or "").lower() != AmbulanceStatus.AVAILABLE.value:
            continue
        coords = _extract_coords(a.location)
        if coords is None:
            logger.warning("Skipping ambulance %s with invalid coords: %s", a.call_sign, a.location)
            continue
        amb_lng, amb_lat = coords
        hav_dist = _haversine_km(req_lat, req_lng, amb_lat, amb_lng)
        fresh = _is_fresh_gps(a, now)
        valid_candidates.append((a, hav_dist, amb_lng, amb_lat, fresh))

    if not valid_candidates:
        return None

    # Prefer live logged-in drivers with fresh GPS; fall back to all valid seeded units if none are fresh
    fresh_pool = [c for c in valid_candidates if c[4]]
    pool = fresh_pool if fresh_pool else valid_candidates

    pool.sort(key=lambda x: x[1])
    top_candidates = pool[: min(OSRM_TOP_N, len(pool))]

    # Normalize EVERY candidate to comparable (eta_min, hav_dist) so units never mix
    scored: list[tuple[Ambulance, float, float]] = []
    top_ids = {c[0].id for c in top_candidates}

    for ambulance, hav_dist, amb_lng, amb_lat, _ in top_candidates:
        eta_min = (hav_dist / SIMULATED_SPEED_KMH) * 60.0
        try:
            route = await fetch_route_points(amb_lng, amb_lat, req_lng, req_lat)
            if route and len(route) >= 2:
                route_dist = route_distance_km(route)
                if route_dist > 0:
                    eta_min = (route_dist / SIMULATED_SPEED_KMH) * 60.0
                logger.info(
                    "OSRM candidate %s (%s): hav=%.2fkm road=%.2fkm eta=%.1fmin",
                    ambulance.call_sign,
                    ambulance.base_station,
                    hav_dist,
                    route_dist,
                    eta_min,
                )
        except Exception:
            logger.debug("OSRM fallback to haversine for %s", ambulance.call_sign)
        scored.append((ambulance, eta_min, hav_dist))

    for ambulance, hav_dist, _, _, _ in pool:
        if ambulance.id in top_ids:
            continue
        eta_min = (hav_dist / SIMULATED_SPEED_KMH) * 60.0
        scored.append((ambulance, eta_min, hav_dist))

    scored.sort(key=lambda x: (x[1], x[2]))
    selected, selected_eta, selected_hav = scored[0]
    logger.info(
        "Selected ambulance %s (fresh=%s, hav=%.2fkm, eta=%.1fmin) for pickup (%.5f, %.5f)",
        selected.call_sign,
        bool(fresh_pool),
        selected_hav,
        selected_eta,
        req_lat,
        req_lng,
    )
    return selected


async def auto_assign_request(
    request_id: UUID,
    emergency_type: str | None = None,
    ws_manager: Any = None,
) -> dict[str, Any]:
    """Auto-assign hospital + ambulance for a request and start GPS simulation."""
    async with async_session_factory() as session:
        request = await session.get(EmergencyRequest, request_id)
        if request is None:
            return {"error": "request not found"}

        req_coords = _extract_coords(request.location)
        if req_coords is None:
            return {"error": "request has no location"}
        req_lng, req_lat = req_coords

        patient_info = request.patient_info or {}
        chief_complaint = patient_info.get("chief_complaint") if isinstance(patient_info, dict) else None
        facility = _facility_for_type(emergency_type or chief_complaint)

        hospital = await _find_nearest_hospital(session, req_lng, req_lat, facility)
        ambulance = await _find_nearest_ambulance(session, req_lng, req_lat)

        if ambulance is None:
            return {"error": "no available ambulance"}

        dispatch = Dispatch(
            request_id=request_id,
            ambulance_id=ambulance.id,
            hospital_id=hospital.id if hospital else None,
            status=DispatchStatus.ASSIGNED,
            assigned_at=datetime.now(UTC),
        )
        session.add(dispatch)

        request.status = RequestStatus.ASSIGNED
        ambulance.status = AmbulanceStatus.ASSIGNED

        await session.commit()
        await session.refresh(dispatch)

        logger.info(
            "Auto-assigned: request=%s hospital=%s ambulance=%s",
            request_id,
            hospital.id if hospital else None,
            ambulance.id,
        )

        try:
            await gps_simulator.start_simulation(ambulance.id, request_id, ws_manager)
        except Exception as exc:
            logger.exception("Failed to start GPS simulation: %s", exc)

        return {
            "request_id": str(request_id),
            "hospital_id": str(hospital.id) if hospital else None,
            "hospital_name": hospital.name if hospital else None,
            "ambulance_id": str(ambulance.id),
            "ambulance_call_sign": ambulance.call_sign,
            "facility": facility,
        }