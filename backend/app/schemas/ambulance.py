"""Pydantic schemas for ambulance fleet endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import AmbulanceStatus


class AmbulanceCreate(BaseModel):
    """Incoming body for creating an ambulance."""

    vehicle_id: Annotated[
        str,
        Field(..., min_length=1, max_length=50, description="Fleet vehicle identifier"),
    ]
    plate: Annotated[
        str,
        Field(..., min_length=1, max_length=20, description="License plate"),
    ]
    call_sign: Annotated[
        str,
        Field(..., min_length=1, max_length=20, description="Radio call sign"),
    ]
    base_station: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    capabilities: Annotated[
        list[str] | None,
        Field(default=None, max_length=50),
    ] = None
    max_crew: Annotated[
        int,
        Field(default=2, ge=1, le=10),
    ] = 2
    gps_device_id: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    notes: Annotated[
        str | None,
        Field(default=None, max_length=2000),
    ] = None


class AmbulanceUpdate(BaseModel):
    """Updatable fields on an existing ambulance."""

    vehicle_id: Annotated[
        str | None,
        Field(default=None, min_length=1, max_length=50),
    ] = None
    plate: Annotated[
        str | None,
        Field(default=None, min_length=1, max_length=20),
    ] = None
    call_sign: Annotated[
        str | None,
        Field(default=None, min_length=1, max_length=20),
    ] = None
    base_station: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    status: AmbulanceStatus | None = None
    location_lng: Annotated[
        float | None,
        Field(default=None, ge=-180, le=180),
    ] = None
    location_lat: Annotated[
        float | None,
        Field(default=None, ge=-90, le=90),
    ] = None
    capabilities: Annotated[
        list[str] | None,
        Field(default=None, max_length=50),
    ] = None
    max_crew: Annotated[
        int | None,
        Field(default=None, ge=1, le=10),
    ] = None
    gps_device_id: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    is_active: Annotated[
        bool | None,
        Field(default=None),
    ] = None
    notes: Annotated[
        str | None,
        Field(default=None, max_length=2000),
    ] = None
    last_maintenance_at: datetime | None = None
    next_maintenance_at: datetime | None = None


class AmbulanceResponse(BaseModel):
    """Public representation of an ambulance."""

    id: UUID
    vehicle_id: str
    plate: str
    call_sign: str
    base_station: str | None
    status: AmbulanceStatus
    location_lng: float | None
    location_lat: float | None
    location_updated_at: datetime | None
    capabilities: list[str]
    gps_device_id: str | None
    max_crew: int
    last_maintenance_at: datetime | None
    next_maintenance_at: datetime | None
    is_active: bool
    notes: str | None
    created_by: UUID | None
    created_at: datetime
    updated_at: datetime | None
