"""Pydantic schemas for dispatch assignment endpoints."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import (
    AmbulanceStatus,
    DispatchStatus,
    OverrideReason,
    RequestPriority,
    RequestStatus,
)


class DispatchCreate(BaseModel):
    """Incoming body for assigning an ambulance to a request."""

    request_id: UUID = Field(
        ...,
        description="Emergency request to assign",
        examples=["00000000-0000-0000-0000-000000000001"],
    )
    ambulance_id: UUID = Field(
        ...,
        description="Available ambulance to assign",
        examples=["00000000-0000-0000-0000-000000000002"],
    )
    hospital_id: UUID | None = Field(
        default=None,
        description="Target hospital (if known)",
    )
    override_reason: OverrideReason | None = Field(
        default=None,
        description="Reason for overriding AI recommendation",
    )
    override_notes: str | None = Field(
        default=None,
        max_length=1000,
        description="Dispatcher notes on the override",
    )


class DispatchResponse(BaseModel):
    """Public representation of a dispatch assignment."""

    id: UUID
    request_id: UUID
    ambulance_id: UUID
    hospital_id: UUID | None
    status: DispatchStatus
    request_status: RequestStatus
    ambulance_status: AmbulanceStatus
    priority: RequestPriority
    address_text: str | None
    chief_complaint: str | None
    is_dead_unresponsive: bool
    request_location_lng: float | None
    request_location_lat: float | None
    ambulance_call_sign: str
    ambulance_vehicle_id: str
    ambulance_location_lng: float | None
    ambulance_location_lat: float | None
    assigned_at: datetime


class AvailableAmbulanceView(BaseModel):
    """Read-only view returned by the dispatcher assignment list."""

    id: str
    call_sign: str
    vehicle_id: str
    plate: str
    base_station: str | None
    capabilities: list[str] | None
    max_crew: int | None
    location_lng: float | None
    location_lat: float | None
    gps_device_id: str | None


class AmbulanceRecommendation(BaseModel):
    """A single ranked ambulance recommendation from the Smart Response Engine."""

    ambulance_id: str
    call_sign: str
    eligible: bool
    distance_km: float | None
    eta_min: float | None
    suitability: dict[str, bool | None]
    explanation: str


class RecommendationResponse(BaseModel):
    """Smart Response Engine output for a given emergency request."""

    request_id: UUID
    request_location_lng: float | None
    request_location_lat: float | None
    candidates: list[AmbulanceRecommendation]
    recommended_ambulance_id: str | None
    no_availability: bool
    message: str
