"""Pydantic schemas for emergency request endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.enums import AmbulanceStatus, CancellationReason, RequestPriority, RequestStatus


class RequestAmbulanceInfo(BaseModel):
    """Nested ambulance info returned with an emergency request."""

    id: UUID
    call_sign: str
    location_lat: float | None = None
    location_lng: float | None = None
    status: str | None = None
    eta_min: float | None = None


class RequestCreate(BaseModel):
    """Incoming body for creating an emergency request."""

    priority: RequestPriority = Field(
        ...,
        description="Initial priority assessed at intake",
        examples=["urgent"],
    )
    location_lng: Annotated[
        float,
        Field(..., ge=-180, le=180, description="Longitude (WGS84)"),
    ]
    location_lat: Annotated[
        float,
        Field(..., ge=-90, le=90, description="Latitude (WGS84)"),
    ]
    address_text: Annotated[
        str | None,
        Field(default=None, max_length=500, description="Human-readable address"),
    ] = None
    patient_age: Annotated[
        int | None,
        Field(default=None, ge=0, le=150, description="Patient age in years"),
    ] = None
    patient_sex: Annotated[
        str | None,
        Field(default=None, pattern="^(male|female|other|unknown)$"),
    ] = None
    chief_complaint: Annotated[
        str | None,
        Field(default=None, max_length=500, description="Short description of the emergency"),
    ] = None
    emergency_type: Annotated[
        str | None,
        Field(
            default=None,
            max_length=50,
            description="Emergency type for facility matching (e.g., cardiac, trauma, pediatric, neuro, general)",
        ),
    ] = None
    symptoms: Annotated[
        list[str] | None,
        Field(default=None, max_length=20, description="Key symptoms reported"),
    ] = None
    is_dead_unresponsive: Annotated[
        bool,
        Field(default=False, description="Patient unresponsive and not breathing"),
    ] = False
    requester_id: Annotated[
        UUID | None,
        Field(default=None, description="Authenticated requester (citizen account)"),
    ] = None
    idempotency_key: Annotated[
        UUID | None,
        Field(default=None, description="Client-generated key for safe retry"),
    ] = None


class RequestUpdate(BaseModel):
    """Updatable fields on an existing emergency request."""

    priority: RequestPriority | None = None
    status: RequestStatus | None = None
    address_text: Annotated[
        str | None,
        Field(default=None, max_length=500),
    ] = None
    chief_complaint: Annotated[
        str | None,
        Field(default=None, max_length=500),
    ] = None
    symptoms: Annotated[
        list[str] | None,
        Field(default=None, max_length=20),
    ] = None
    triage_score: Annotated[
        float | None,
        Field(default=None, ge=0, le=1, description="AI triage score (0-1)"),
    ] = None
    cancellation_reason: CancellationReason | None = None
    cancellation_note: Annotated[
        str | None,
        Field(default=None, max_length=1000),
    ] = None


class RequestResponse(BaseModel):
    """Public representation of an emergency request."""

    id: UUID
    priority: RequestPriority
    status: RequestStatus
    location_lng: float | None
    location_lat: float | None
    address_text: str | None
    patient_age: int | None
    patient_sex: str | None
    chief_complaint: str | None
    symptoms: list[str] | None
    is_dead_unresponsive: bool
    triage_score: float | None
    triage_factors: dict[str, object] | None
    requester_id: UUID | None
    created_at: datetime
    updated_at: datetime | None
    cancelled_at: datetime | None
    cancelled_by: UUID | None
    cancellation_reason: CancellationReason | None
    cancellation_note: str | None
    ambulance_id: UUID | None = None
    ambulance_call_sign: str | None = None
    hospital_id: UUID | None = None
    hospital_name: str | None = None
    ambulance: RequestAmbulanceInfo | None = None


class RequestStatusUpdate(BaseModel):
    """Body for status-only transitions (used by dispatch flow)."""

    status: RequestStatus = Field(
        ...,
        description="Next lifecycle status",
        examples=["assigned"],
    )
    notes: Annotated[
        str | None,
        Field(default=None, max_length=1000),
    ] = None


class DuplicateRequestError(BaseModel):
    """Returned when an idempotency key or duplicate submission is detected."""

    detail: str = "A request with this idempotency key already exists"
    existing_id: UUID
