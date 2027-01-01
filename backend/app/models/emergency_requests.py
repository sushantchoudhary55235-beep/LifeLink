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
    # Guest ownership is stored in caller_info JSONB so this model stays
    # compatible with databases that have not applied migration 011.
    # Migration 011 will later add dedicated columns; until then we keep the
    # guest-session architecture working through the JSON payload.
    @property
    def requester_is_guest(self) -> bool:
        info = self.caller_info or {}
        return bool(info.get("requester_is_guest", False))

    @requester_is_guest.setter
    def requester_is_guest(self, value: bool) -> None:
        info = dict(self.caller_info or {})
        info["requester_is_guest"] = bool(value)
        self.caller_info = info

    @property
    def guest_session_id(self) -> uuid.UUID | None:
        info = self.caller_info or {}
        value = info.get("guest_session_id")
        if value is None:
            return None
        try:
            return uuid.UUID(str(value))
        except (TypeError, ValueError):
            return None

    @guest_session_id.setter
    def guest_session_id(self, value: uuid.UUID | str | None) -> None:
        info = dict(self.caller_info or {})
        info["guest_session_id"] = str(value) if value is not None else None
        self.caller_info = info
    priority: Mapped[RequestPriority] = mapped_column(
        Enum(
            RequestPriority,
            values_callable=lambda x: [e.value for e in x],
            name="request_priority",
            create_type=False,
        ),
        nullable=False,
    )
    status: Mapped[RequestStatus] = mapped_column(
        Enum(
            RequestStatus,
            values_callable=lambda x: [e.value for e in x],
            name="request_status",
            create_type=False,
        ),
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
        Enum(
            CancellationReason,
            values_callable=lambda x: [e.value for e in x],
            name="cancellation_reason",
            create_type=False,
        ),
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
    # guest_session relationship is unavailable until migration 011 adds the
    # guest_session_id column; guest ownership is tracked via caller_info.
    cancelled_by_user = relationship("User", foreign_keys=[cancelled_by])

    __table_args__ = (
        Index("ix_emergency_requests_status_priority", "status", "priority"),
        CheckConstraint(
            "triage_score IS NULL OR (triage_score >= 0 AND triage_score <= 100)",
            name="ck_emergency_requests_triage_score",
        ),
    )
