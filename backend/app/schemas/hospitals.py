"""Pydantic schemas for hospital endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import HospitalDiversion


class HospitalCreate(BaseModel):
    """Incoming body for creating a hospital."""

    name: Annotated[
        str,
        Field(..., min_length=1, max_length=200, description="Hospital name"),
    ]
    location: Annotated[
        dict[str, Any],
        Field(
            ...,
            description=(
                "GeoJSON point: {'type': 'Point', 'coordinates': [lng, lat]}; "
                "required by the hospitals.location column"
            ),
        ),
    ]
    trauma_level: Annotated[
        int,
        Field(..., ge=1, le=5, description="Trauma level: 1=highest, 5=lowest"),
    ]
    region: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    city: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    state: Annotated[
        str | None,
        Field(default=None, max_length=50),
    ] = None
    capabilities: Annotated[
        list[str] | None,
        Field(default=None, max_length=50),
    ] = None
    services: Annotated[
        list[str] | None,
        Field(default=None, max_length=50),
    ] = None
    contact_phone: Annotated[
        str | None,
        Field(default=None, max_length=20),
    ] = None
    contact_email: Annotated[
        str | None,
        Field(default=None, max_length=255),
    ] = None
    emergency_contact_name: Annotated[
        str | None,
        Field(default=None, max_length=200),
    ] = None
    emergency_contact_phone: Annotated[
        str | None,
        Field(default=None, max_length=20),
    ] = None
    address_line1: Annotated[
        str | None,
        Field(default=None, max_length=200),
    ] = None
    address_line2: Annotated[
        str | None,
        Field(default=None, max_length=200),
    ] = None
    address_city: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    address_state: Annotated[
        str | None,
        Field(default=None, max_length=50),
    ] = None
    address_zip: Annotated[
        str | None,
        Field(default=None, max_length=20),
    ] = None
    bed_count: Annotated[
        int,
        Field(default=0, ge=0, description="Total bed count"),
    ] = 0
    ed_beds: Annotated[
        int,
        Field(default=0, ge=0, description="Emergency department beds"),
    ] = 0
    icu_beds: Annotated[
        int,
        Field(default=0, ge=0, description="ICU beds"),
    ] = 0
    occupied_beds: Annotated[
        int,
        Field(default=0, ge=0, description="Occupied beds"),
    ] = 0
    recorded_at: Annotated[
        datetime | None,
        Field(default=None, description="When the record was recorded"),
    ] = None
    capacity_updated_at: Annotated[
        datetime | None,
        Field(default=None, description="When bed capacity was last updated"),
    ] = None
    diversion_status: HospitalDiversion = Field(
        default=HospitalDiversion.NORMAL,
        description="Current diversion status",
    )


class HospitalUpdate(BaseModel):
    """Updatable fields on an existing hospital."""

    name: Annotated[
        str | None,
        Field(default=None, min_length=1, max_length=200),
    ] = None
    region: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    city: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    state: Annotated[
        str | None,
        Field(default=None, max_length=50),
    ] = None
    capabilities: Annotated[
        list[str] | None,
        Field(default=None, max_length=50),
    ] = None
    services: Annotated[
        list[str] | None,
        Field(default=None, max_length=50),
    ] = None
    contact_phone: Annotated[
        str | None,
        Field(default=None, max_length=20),
    ] = None
    contact_email: Annotated[
        str | None,
        Field(default=None, max_length=255),
    ] = None
    emergency_contact_name: Annotated[
        str | None,
        Field(default=None, max_length=200),
    ] = None
    emergency_contact_phone: Annotated[
        str | None,
        Field(default=None, max_length=20),
    ] = None
    address_line1: Annotated[
        str | None,
        Field(default=None, max_length=200),
    ] = None
    address_line2: Annotated[
        str | None,
        Field(default=None, max_length=200),
    ] = None
    address_city: Annotated[
        str | None,
        Field(default=None, max_length=100),
    ] = None
    address_state: Annotated[
        str | None,
        Field(default=None, max_length=50),
    ] = None
    address_zip: Annotated[
        str | None,
        Field(default=None, max_length=20),
    ] = None
    bed_count: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    ed_beds: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    icu_beds: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    occupied_beds: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    diversion_status: HospitalDiversion | None = None


class HospitalResponse(BaseModel):
    """Public representation of a hospital."""

    id: UUID
    name: str
    region: str | None
    city: str | None
    state: str | None
    capabilities: list[str]
    services: list[str]
    contact_phone: str | None
    contact_email: str | None
    emergency_contact_name: str | None
    emergency_contact_phone: str | None
    address_line1: str | None
    address_line2: str | None
    address_city: str | None
    address_state: str | None
    address_zip: str | None
    bed_count: int
    ed_beds: int
    icu_beds: int
    occupied_beds: int
    recorded_at: datetime | None
    created_by: UUID | None
    created_at: datetime
    updated_at: datetime | None
    capacity_updated_at: datetime | None
    diversion_status: HospitalDiversion


class HospitalCapacityUpdate(BaseModel):
    """Increments bed counts for a hospital."""

    ed_beds: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    icu_beds: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    occupied_beds: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
    bed_count: Annotated[
        int | None,
        Field(default=None, ge=0),
    ] = None
