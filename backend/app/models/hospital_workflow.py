"""Hospital workflow models: incoming patients and handovers."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import ReadinessStatus, WardType


class IncomingPatient(BaseModel):
    """Hospital pre-arrival tracking."""

    __tablename__ = "incoming_patients"

    dispatch_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("dispatches.id", ondelete="CASCADE"),
        nullable=False,
    )
    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="CASCADE"),
        nullable=False,
    )
    eta: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    patient_summary: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        comment="PII encrypted at application layer",
    )
    ward_type: Mapped[WardType] = mapped_column(
        Enum(
            WardType,
            values_callable=lambda x: [e.value for e in x],
            name="ward_type",
            create_type=False,
        ),
        nullable=False,
    )
    bed_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospital_beds.id", ondelete="SET NULL"),
        nullable=True,
    )
    readiness_status: Mapped[ReadinessStatus] = mapped_column(
        Enum(
            ReadinessStatus,
            values_callable=lambda x: [e.value for e in x],
            name="readiness_status",
            create_type=False,
        ),
        default=ReadinessStatus.NOTIFIED,
        server_default=text("'notified'"),
        nullable=False,
    )
    readiness_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    acknowledged_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    acknowledged_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    ready_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    divert_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    dispatch: Mapped[Dispatch] = relationship(
        "Dispatch",
        foreign_keys=[dispatch_id],
    )
    hospital: Mapped[Hospital] = relationship(
        "Hospital",
        foreign_keys=[hospital_id],
    )
    acknowledged_by_user: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[acknowledged_by],
    )

    __table_args__ = (
        Index(
            "ux_incoming_patients_dispatch",
            "dispatch_id",
            unique=True,
        ),
        Index("idx_incoming_patients_hospital_status", "hospital_id", "readiness_status"),
        Index("idx_incoming_patients_eta", "eta"),
    )

    def __repr__(self) -> str:
        return (
            f"<IncomingPatient(id={self.id}, dispatch_id={self.dispatch_id}, "
            f"readiness={self.readiness_status})>"
        )


class Handover(BaseModel):
    """Patient handoff records between EMT and hospital staff."""

    __tablename__ = "handovers"

    dispatch_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("dispatches.id", ondelete="CASCADE"),
        nullable=False,
    )
    emt_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    nurse_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    door_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    handoff_time: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    patient_condition: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB,
        nullable=True,
        comment="PII encrypted at application layer",
    )
    receiving_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    emt_signature_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="SHA-256 of signature",
    )
    nurse_signature_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="SHA-256 of signature",
    )

    # Relationships
    dispatch: Mapped[Dispatch] = relationship(
        "Dispatch",
        foreign_keys=[dispatch_id],
    )
    emt: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[emt_id],
    )
    nurse: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[nurse_id],
    )

    __table_args__ = (
        Index(
            "ux_handovers_dispatch",
            "dispatch_id",
            unique=True,
        ),
    )

    def __repr__(self) -> str:
        return (
            f"<Handover(id={self.id}, dispatch_id={self.dispatch_id}, door_time={self.door_time})>"
        )
