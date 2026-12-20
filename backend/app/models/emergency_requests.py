"""Emergency request models."""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import CancellationReason, RequestPriority, RequestStatus


class EmergencyRequest(BaseModel):
    """Citizen emergency requests."""

    __tablename__ = "emergency_requests"

    requester_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    priority: Mapped[RequestPriority] = mapped_column(nullable=False)
    status: Mapped[RequestStatus] = mapped_column(
        default=RequestStatus.PENDING,
        nullable=False,
    )
    location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326),
        nullable=False,
    )
    address_text: Mapped[str | None] = mapped_column(String(500), nullable=True)
    patient_info: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        default=dict,
        nullable=False,
        comment="PII fields encrypted at application layer",
    )
    triage_score: Mapped[float | None] = mapped_column(nullable=True)
    triage_factors: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    cancellation_reason: Mapped[CancellationReason | None] = mapped_column(nullable=True)
    cancellation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Relationships
    requester: Mapped[User | None] = relationship(
        "User",
        back_populates="emergency_requests",
        foreign_keys=[requester_id],
    )
    cancelled_by_user: Mapped[User | None] = relationship(
        "User",
        back_populates="cancelled_requests",
        foreign_keys=[cancelled_by],
    )
    created_by_user: Mapped[User | None] = relationship(
        "User",
        back_populates="created_requests",
        foreign_keys="EmergencyRequest.created_by",
    )
    dispatches: Mapped[list[Dispatch]] = relationship(
        "Dispatch",
        back_populates="request",
        foreign_keys="Dispatch.request_id",
    )
    incoming_patient: Mapped[IncomingPatient | None] = relationship(
        "IncomingPatient",
        back_populates="request",
        uselist=False,
        foreign_keys="IncomingPatient.request_id",
    )
    handover: Mapped[Handover | None] = relationship(
        "Handover",
        back_populates="request",
        uselist=False,
        foreign_keys="Handover.request_id",
    )

    __table_args__ = (
        CheckConstraint(
            "triage_score >= 0 AND triage_score <= 1",
            name="ck_emergency_requests_triage_score_range",
        ),
        Index(
            "idx_emergency_requests_status_priority_created",
            "status",
            "priority",
            "created_at",
        ),
        Index(
            "idx_emergency_requests_location",
            "location",
            postgresql_using="gist",
        ),
        Index("idx_emergency_requests_requester", "requester_id"),
        Index("idx_emergency_requests_created_at", "created_at"),
    )

    def __repr__(self) -> str:
        return f"<EmergencyRequest(id={self.id}, priority={self.priority}, status={self.status})>"
