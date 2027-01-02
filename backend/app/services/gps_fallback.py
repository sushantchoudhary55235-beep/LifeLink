from datetime import datetime, timezone
from typing import Literal

from app.core.config import settings

GpsSource = Literal["real", "simulated"]

# Buildathon shortcut: in-memory cache (DB migration ki zaroorat nahi)
_LIVE_GPS_CACHE: dict[str, dict[str, object]] = {}
_REAL_GPS_MAX_AGE_SECONDS = 20


def record_gps_update(
    ambulance_id: str,
    lat: float,
    lng: float,
    source: GpsSource = "simulated",
    heading: float = 0.0,
    speed: float = 0.0,
) -> None:
    now = datetime.now(timezone.utc)
    entry = _LIVE_GPS_CACHE.setdefault(ambulance_id, {})

    if source == "real":
        entry["real_lat"] = lat
        entry["real_lng"] = lng
        entry["real_heading"] = heading
        entry["real_speed"] = speed
        entry["last_real_gps_at"] = now
    else:
        entry["sim_lat"] = lat
        entry["sim_lng"] = lng
        entry["sim_heading"] = heading
        entry["sim_speed"] = speed


def resolve_tracking_payload(
    ambulance_id: str,
    fallback_lat: float,
    fallback_lng: float,
) -> dict[str, object]:
    now = datetime.now(timezone.utc)
    entry = _LIVE_GPS_CACHE.get(ambulance_id, {})

    last_real = entry.get("last_real_gps_at")
    is_fresh_real = (
        bool(getattr(settings, "REAL_GPS_ENABLED", True))
        and isinstance(last_real, datetime)
        and (now - last_real).total_seconds() <= _REAL_GPS_MAX_AGE_SECONDS
        and entry.get("real_lat") is not None
        and entry.get("real_lng") is not None
    )

    if is_fresh_real:
        return {
            "lat": entry["real_lat"],
            "lng": entry["real_lng"],
            "heading": entry.get("real_heading", 0.0),
            "speed": entry.get("real_speed", 0.0),
            "gps_mode": "real",
        }

    return {
        "lat": entry.get("sim_lat", fallback_lat),
        "lng": entry.get("sim_lng", fallback_lng),
        "heading": entry.get("sim_heading", 0.0),
        "speed": entry.get("sim_speed", 0.0),
        "gps_mode": "simulated",
    }