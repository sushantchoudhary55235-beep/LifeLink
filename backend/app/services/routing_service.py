"""Road routing helper for simulated GPS movement.

The helper tries a local/remote OSRM instance first and falls back to a
straight-line segment when routing is unavailable. This keeps demo mode
working without external credentials.
"""

from __future__ import annotations

import logging
from typing import Iterable

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_TIMEOUT_SECONDS = 2.0


async def fetch_route_points(
    start_lng: float,
    start_lat: float,
    end_lng: float,
    end_lat: float,
) -> list[tuple[float, float]]:
    """Return an ordered list of (lng, lat) points along a road route.

    Falls back to a two-point straight line when routing is unavailable.
    """
    # When MOCK_ROUTING is enabled, use a straight line without network calls.
    if getattr(settings, "MOCK_ROUTING", False):
        logger.info("MOCK_ROUTING enabled: using straight-line route")
        return [(start_lng, start_lat), (end_lng, end_lat)]

    base_url = getattr(settings, "OSRM_URL", "https://router.project-osrm.org")
    url = (
        f"{base_url.rstrip('/')}/route/v1/driving/"
        f"{start_lng},{start_lat};{end_lng},{end_lat}"
    )
    params = {"overview": "full", "geometries": "geojson"}

    try:
        async with httpx.AsyncClient(timeout=_TIMEOUT_SECONDS) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            data = response.json()
        coords = data["routes"][0]["geometry"]["coordinates"]
        points = [(float(c[0]), float(c[1])) for c in coords]
        if len(points) >= 2:
            return points
    except Exception as exc:  # pragma: no cover - network dependent
        logger.warning("OSRM routing unavailable, using straight-line fallback: %s", exc)

    return [(start_lng, start_lat), (end_lng, end_lat)]


def route_distance_km(points: Iterable[tuple[float, float]]) -> float:
    """Approximate route length in kilometres using haversine segments."""
    import math

    pts = list(points)
    total = 0.0
    for (lng1, lat1), (lng2, lat2) in zip(pts, pts[1:]):
        r = 6371.0
        phi1 = math.radians(lat1)
        phi2 = math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlmb = math.radians(lng2 - lng1)
        a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
        total += 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return total


def interpolate_along_route(
    points: list[tuple[float, float]], progress: float
) -> tuple[float, float]:
    """Return the (lng, lat) at a fractional distance (0..1) along the route."""
    if not points:
        return (0.0, 0.0)
    if progress <= 0:
        return points[0]
    if progress >= 1:
        return points[-1]

    import math

    seg_lengths: list[float] = []
    for (lng1, lat1), (lng2, lat2) in zip(points, points[1:]):
        r = 6371.0
        phi1 = math.radians(lat1)
        phi2 = math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlmb = math.radians(lng2 - lng1)
        a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
        seg_lengths.append(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)))

    total = sum(seg_lengths) or 1e-9
    target = total * progress
    acc = 0.0
    for i, seg in enumerate(seg_lengths):
        if acc + seg >= target:
            frac = (target - acc) / seg if seg > 0 else 0.0
            lng1, lat1 = points[i]
            lng2, lat2 = points[i + 1]
            return (lng1 + (lng2 - lng1) * frac, lat1 + (lat2 - lat1) * frac)
        acc += seg
    return points[-1]
