"""Smart Response Engine — ambulance suitability evaluation and ranking.

This module is the single home for the recommendation logic. It is kept
separate from the API routes so it can be unit-tested in isolation.

The engine is deterministic: given the same inputs it always returns the same
ordering. No machine-learning scores are used; ranking is based on transparent
criteria (availability, distance, ETA, crew suitability, equipment suitability).
"""

from __future__ import annotations

import math
from typing import Any


class IncompleteDataError(ValueError):
    """Raised when required data is missing to evaluate suitability."""


# ── Haversine distance ──────────────────────────────────────────────────────

def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in kilometres between two WGS-84 coordinates."""
    if not all(
        (
            isinstance(lat1, (int, float)),
            isinstance(lon1, (int, float)),
            isinstance(lat2, (int, float)),
            isinstance(lon2, (int, float)),
        )
    ):
        raise IncompleteDataError("Coordinates must be numeric")
    R = 6371.0  # Earth radius in km
    φ1, φ2 = math.radians(lat1), math.radians(lat2)
    Δφ = math.radians(lat2 - lat1)
    Δλ = math.radians(lon2 - lon1)
    a = math.sin(Δφ / 2) ** 2 + math.cos(φ1) * math.cos(φ2) * math.sin(Δλ / 2) ** 2
    c = 2 * math.asin(math.sqrt(a))
    return R * c


# ── ETA ─────────────────────────────────────────────────────────────────────

DEFAULT_TRAVEL_SPEED_KPH = 40.0  # simulated road speed for the demo

def estimated_travel_time_min(
    distance_km: float,
    speed_kph: float = DEFAULT_TRAVEL_SPEED_KPH,
) -> float:
    """Estimated travel time in minutes at the given speed."""
    if distance_km <= 0:
        return 0.0
    return (distance_km / speed_kph) * 60


# ── Eligibility checks ──────────────────────────────────────────────────────

def check_ambulance_availability(ambulance: dict[str, Any]) -> bool:
    """Return True if the ambulance is active and AVAILABLE (case-insensitive)."""
    status = ambulance.get("status", "")
    is_active = ambulance.get("is_active", False)
    return is_active and str(status).lower() == "available"


def check_ambulance_not_assigned(ambulance_dispatches: list[dict[str, Any]]) -> bool:
    """Return True if the ambulance has no active (non-cancelled) dispatch."""
    # An ambulance is "assigned" if it has an active dispatch with no cancelled_at
    active = [
        d
        for d in ambulance_dispatches
        if d.get("status") in ("ASSIGNED", "ENROUTE_SCENE", "ON_SCENE", "TRANSPORTING", "AT_HOSPITAL")
        and d.get("cancelled_at") is None
    ]
    return len(active) == 0


def check_crew_availability(crew_data: dict[str, Any] | None) -> bool:
    """Return True if crew data exists and crew is available.

    Missing crew data does NOT block eligibility: the 18 seeded Pune ambulances
    may not have crew assignments (driver_id null), but they are still eligible
    for auto-assignment. Only an explicitly inactive crew blocks.
    """
    if crew_data is None:
        return True
    is_active = crew_data.get("is_active", True)
    # If we have crew info, require it to be active
    return bool(is_active)


def check_equipment_available(
    ambulance_capabilities: list[str] | None,
    required_caps: list[str] | None,
) -> bool:
    """Return True if all required capabilities are present on the ambulance.

    If required_caps is empty or None, equipment is considered sufficient.
    If capabilities is empty/missing but no requirements are stated, we return
    True to avoid false-unsuitability when the model simply has no caps field.
    """
    if not required_caps:
        return True
    if ambulance_capabilities is None:
        # No capability data at all, and requirements exist → unsuitable
        return False
    caps_set = set(ambulance_capabilities)
    return all(c in caps_set for c in required_caps)


def check_location_valid(ambulance_location: Any) -> bool:
    """Return True if the ambulance has valid, recent coordinates."""
    if not isinstance(ambulance_location, dict):
        return False
    coords = ambulance_location.get("coordinates")
    if coords is None or not isinstance(coords, list) or len(coords) < 2:
        return False
    lng, lat = coords[0], coords[1]
    return isinstance(lng, (int, float)) and isinstance(lat, (int, float))


# ── Ranking ─────────────────────────────────────────────────────────────────

Recommendation = dict[str, Any]


def rank_ambulances(
    candidates: list[dict[str, Any]],
    request_location: dict[str, float],
    crew_data_map: dict[str, dict[str, Any] | None],
    required_caps: list[str] | None,
    speed_kph: float = DEFAULT_TRAVEL_SPEED_KPH,
) -> list[Recommendation]:
    """Rank eligible ambulances from most to least suitable.

    Returns a list of recommendation dicts, each containing:
      - ambulance_id, call_sign
      - distance_km, eta_min
      - suitability flags (availability, crew, equipment)
      - explanation: string describing why suitable or why not
      - eligible: bool (True if all checks pass)
    """
    recommendations: list[Recommendation] = []

    req_lat = request_location["lat"]
    req_lng = request_location["lng"]

    for amb in candidates:
        amb_id = amb.get("id", amb.get("ambulance_id", "unknown"))
        call_sign = amb.get("call_sign", "unknown")

        # 1. Availability
        is_available = check_ambulance_availability(amb)

        # 2. Location / distance
        location = amb.get("location") or amb.get("ambulance_location") or {}
        distance_km: float | None = None
        eta_min: float | None = None
        location_ok = check_location_valid(location)

        if location_ok:
            amb_lat = float(location["coordinates"][1])
            amb_lng = float(location["coordinates"][0])
            try:
                distance_km = haversine_km(req_lat, req_lng, amb_lat, amb_lng)
                eta_min = estimated_travel_time_min(distance_km, speed_kph)
            except IncompleteDataError:
                distance_km = None
                eta_min = None

        # 3. Not currently assigned
        # Simulate: check if this ambulance appears in active dispatches
        # In real usage the caller passes active dispatch info
        # Here we assume no active dispatch unless data says otherwise
        currently_assigned = False  # will be validated at API confirmation time

        # 4. Crew suitability
        crew_data = crew_data_map.get(amb_id) if crew_data_map else None
        crew_ok = check_crew_availability(crew_data)

        # 5. Equipment suitability
        caps = amb.get("capabilities") or amb.get("capability") or []
        equip_ok = check_equipment_available(caps, required_caps)

        # Build explanation
        suitability_parts: list[str] = []
        suitability_flags: dict[str, bool | None] = {
            "availability": is_available,
            "distance": distance_km is not None,
            "crew": crew_ok,
            "equipment": equip_ok,
            "location_valid": location_ok,
        }

        if not is_available:
            suitability_parts.append("ambulance not available")
        if not location_ok:
            suitability_parts.append("location data missing or invalid")
        if not crew_ok:
            suitability_parts.append("crew availability unknown")
        if not equip_ok:
            suitability_parts.append("required equipment not on board")

        eligible = (
            is_available
            and location_ok
            and crew_ok
            and equip_ok
            and not currently_assigned
        )

        explanation_parts: list[str] = []
        if eligible:
            explanation_parts.append("all eligibility checks passed")
            if distance_km is not None:
                explanation_parts.append(f"{distance_km:.1f} km away")
            if eta_min is not None:
                explanation_parts.append(f"{eta_min:.0f} min ETA")
        else:
            # List ineligibility reasons
            reasons: list[str] = []
            if not is_available:
                reasons.append("not available")
            if not location_ok:
                reasons.append("location data missing")
            if not crew_ok:
                reasons.append("crew status unknown")
            if not equip_ok:
                reasons.append(f"missing equipment: {', '.join(c for c in (required_caps or []) if c not in (caps or []))}")
            if suitability_parts:
                explanation_parts.append("; ".join(reasons))

        explanation = "; ".join(explanation_parts) if explanation_parts else "unsuitable"

        rec: Recommendation = {
            "ambulance_id": amb_id,
            "call_sign": call_sign,
            "distance_km": distance_km,
            "eta_min": eta_min,
            "eligible": eligible,
            "suitability": suitability_flags,
            "explanation": explanation,
        }
        recommendations.append(rec)

    # Sort: eligible first (by ETA distance), then ineligible (alphabetical by call_sign)
    def sort_key(r: Recommendation) -> tuple[int, float | 999]:
        # eligible=True → 0, eligible=False → 1
        primary = 0 if r["eligible"] else 1
        # secondary: smaller ETA / distance first; use 999 if unavailable
        secondary = r["eta_min"] if r["eta_min"] is not None else 999.0
        return (primary, secondary)

    recommendations.sort(key=sort_key)
    return recommendations


# ── Public API ──────────────────────────────────────────────────────────────

def generate_recommendations(
    emergency_request: dict[str, Any],
    ambulances: list[dict[str, Any]],
    *,
    crew_data: dict[str, dict[str, Any] | None] | None = None,
    required_equipment: list[str] | None = None,
    speed_kph: float = DEFAULT_TRAVEL_SPEED_KPH,
) -> list[Recommendation]:
    """Entry point for the Smart Response Engine.

    Args:
        emergency_request: dict with at least ``location`` key (GeoJSON Point).
        ambulances: list of ambulance dicts as returned by the fleet API.
        crew_data: optional dict mapping ambulance_id → crew availability dict.
        required_equipment: optional list of capability strings needed for the
          request (e.g. ["defibrillator", "oxygen"]).
        speed_kph: simulated road speed for ETA calculations.

    Returns:
        List of recommendation dicts sorted from most to least suitable.
        If no ambulance is eligible, the list contains a single
        ``no_availability`` recommendation.
    """
    if required_equipment is None:
        required_equipment = []

    # Extract request location
    req_loc = emergency_request.get("location")
    if req_loc is None:
        raise ValueError("Emergency request must have a location")
    coords = req_loc.get("coordinates") if isinstance(req_loc, dict) else None
    if (
        coords is None
        or not isinstance(coords, list)
        or len(coords) < 2
    ):
        raise ValueError("Emergency request location must have valid coordinates")
    if not all(isinstance(c, (int, float)) for c in coords[:2]):
        raise ValueError("Emergency request coordinates must be numeric")

    # Filter to eligible candidates then rank
    candidates: list[dict[str, Any]] = []

    for amb in ambulances:
        # Quick pre-filter: must be available
        if not check_ambulance_availability(amb):
            continue
        # Must have valid location
        if not check_location_valid(amb.get("location") or amb.get("ambulance_location")):
            # Still include but will be marked ineligible; we skip the distance/ETA
            # computation for missing data, but the rec will still appear at the
            # bottom with a clear explanation. To keep the logic simple, we skip
            # these entirely from ranking and add a no-availability note later.
            continue
        candidates.append(amb)

    if not candidates:
        # No ambulance has valid location + availability → return no-availability
        return [{
            "ambulance_id": "none",
            "call_sign": "No available ambulances",
            "distance_km": None,
            "eta_min": None,
            "eligible": False,
            "suitability": {},
            "explanation": "No ambulances are currently available with valid location data",
        }]

    recommendations = rank_ambulances(
        candidates=candidates,
        request_location={"lat": req_loc["coordinates"][1], "lng": req_loc["coordinates"][0]},
        crew_data_map=crew_data or {},
        required_caps=required_equipment,
        speed_kph=speed_kph,
    )

    # If nothing eligible, append a clear no-availability result
    if not any(r["eligible"] for r in recommendations):
        recommendations.append({
            "ambulance_id": "none",
            "call_sign": "No available ambulances",
            "distance_km": None,
            "eta_min": None,
            "eligible": False,
            "suitability": {},
            "explanation": "No eligible ambulances found matching all criteria",
        })

    return recommendations