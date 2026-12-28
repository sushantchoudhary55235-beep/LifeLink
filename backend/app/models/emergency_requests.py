"""Emergency request models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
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
    priority: Mapped[RequestPriority] = mapped_column(
        Enum(RequestPriority, values_callable=lambda x: [e.value for e in x]),
        nullable=False,
    )
    status: Mapped[RequestStatus] = mapped_column(
        Enum(RequestStatus, values_callable=lambda x: [e.value for e in x]),
        default=RequestStatus.PENDING,
        server_default=text("'pending'"),
        nullable=False,
    )
    location: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
    )
    address_text: Mapped[str | None] = mapped_column(String(500), nullable=True)
    patient_info: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        default=dict,
        nullable=False,
        comment="PII fields encrypted at application layer",
    )
    triage_score: Mapped[float | None] = mapped_column(
        nullable=True,
        comment="AI triage score 0-100",
    )
    triage_factors: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    caller_info: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB,
        nullable=True,
        comment="Caller details (name, phone) - PII encrypted at application layer",
    )
    cancellation_reason: Mapped[CancellationReason | None] = mapped_column(
        Enum(CancellationReason, values_callable=lambda x: [e.value for e in x]),
        nullable=True,
    )
    cancellation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    last_status_change_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    idempotency_key: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        unique=True,
        nullable=True,
        comment="Idempotency key for safe retries",
    )

    # Relationships
    dispatch = relationship("Dispatch", back_populates="request", uselist=False, lazy="selectin")
    requester = relationship("User", foreign_keys=[requester_id])
    cancelled_by_user = relationship("User", foreign_keys=[cancelled_by])

    __table_args__ = (
        Index("ix_emergency_requests_status_priority", "status", "priority"),
        CheckConstraint(
            "triage_score IS NULL OR (triage_score >= 0 AND triage_score <= 100)",
            name="ck_emergency_requests_triage_score",
        ),
    )
