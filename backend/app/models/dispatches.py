"""Dispatch and crew assignment models."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Index, Text, func
from sqlalchemy import Enum as SAEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import CancellationReason, CrewRole, DispatchStatus, OverrideReason


class Dispatch(BaseModel):
    """Dispatch records - source of truth for assignments."""

    __tablename__ = "dispatches"

    request_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("emergency_requests.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    ambulance_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("ambulances.id", ondelete="RESTRICT"),
        nullable=False,
    )
    hospital_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[DispatchStatus] = mapped_column(
        Enum(
            DispatchStatus,
            values_callable=lambda x: [e.value for e in x],
            name="dispatch_status",
            create_type=False,
        ),
        default=DispatchStatus.ASSIGNED,
        nullable=False,
    )
    override_reason: Mapped[OverrideReason | None] = mapped_column(
        Enum(
            OverrideReason,
            values_callable=lambda x: [e.value for e in x],
            name="override_reason",
            create_type=False,
        ),
        nullable=True,
    )
    override_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    enroute_scene_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    on_scene_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    departed_scene_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    arrived_hospital_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    cancelled_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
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

    # Relationships
    dispatcher_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    request: Mapped[EmergencyRequest] = relationship(
        "EmergencyRequest",
        back_populates="dispatch",
        foreign_keys=[request_id],
    )
    ambulance: Mapped[Ambulance] = relationship(
        "Ambulance",
        back_populates="dispatches",
        foreign_keys=[ambulance_id],
    )
    hospital: Mapped[Hospital | None] = relationship(
        "Hospital",
        back_populates="dispatches",
        foreign_keys=[hospital_id],
    )
    cancelled_by_user: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[cancelled_by],
    )
    dispatcher: Mapped[User | None] = relationship(
        "User",
        back_populates="dispatched_requests",
        foreign_keys=[dispatcher_id],
    )

    __table_args__ = (
        # Status-timestamp consistency check constraint
        CheckConstraint(
            """
            (status = 'ASSIGNED' AND enroute_scene_at IS NULL AND on_scene_at IS NULL
             AND departed_scene_at IS NULL AND arrived_hospital_at IS NULL
             AND completed_at IS NULL) OR
            (status = 'ENROUTE_SCENE' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NULL AND departed_scene_at IS NULL
             AND arrived_hospital_at IS NULL             AND completed_at IS NULL) OR
            (status = 'ON_SCENE' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NULL
             AND arrived_hospital_at IS NULL             AND completed_at IS NULL) OR
            (status = 'TRANSPORTING' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NOT NULL
             AND arrived_hospital_at IS NULL             AND completed_at IS NULL) OR
            (status = 'AT_HOSPITAL' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NOT NULL
             AND arrived_hospital_at IS NOT NULL             AND completed_at IS NULL) OR
            (status = 'COMPLETED' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NOT NULL
             AND arrived_hospital_at IS NOT NULL             AND completed_at IS NOT NULL) OR
            (status = 'CANCELLED' AND cancelled_at IS NOT NULL)
            """,
            name="ck_dispatches_status_timestamps",
        ),
        Index("idx_dispatches_ambulance_status", "ambulance_id", "status"),
        Index("idx_dispatches_hospital_status", "hospital_id", "status"),
        Index("idx_dispatches_assigned_at", "assigned_at"),
    )

    def __repr__(self) -> str:
        return (
            f"<Dispatch(id={self.id}, request_id={self.request_id}, "
            f"ambulance_id={self.ambulance_id}, status={self.status})>"
        )


class DispatchCrewAssignment(BaseModel):
    """Crew history per dispatch - links crew members to dispatches."""

    __tablename__ = "dispatch_crew_assignments"

    dispatch_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("dispatches.id", ondelete="CASCADE"),
        nullable=False,
    )
    crew_member_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("crew_members.id", ondelete="RESTRICT"),
        nullable=False,
    )
    role: Mapped[CrewRole] = mapped_column(
        SAEnum(
            CrewRole,
            values_callable=lambda x: [e.value for e in x],
            name="crew_role",
            create_type=False,
        ),
        default=CrewRole.CREW,
        nullable=False,
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    unassigned_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    unassigned_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Relationships - Dispatch.crew_assignments must be added to Dispatch model
    dispatch: Mapped[Dispatch] = relationship(
        "Dispatch",
        foreign_keys=[dispatch_id],
    )
    crew_member: Mapped[CrewMember] = relationship(
        "CrewMember",
        foreign_keys=[crew_member_id],
    )
    unassigned_by_user: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[unassigned_by],
    )

    __table_args__ = (
        # Prevent duplicate active assignment per dispatch+crew
        Index(
            "ux_dispatch_crew_assignments_active",
            "dispatch_id",
            "crew_member_id",
            unique=True,
            postgresql_where=unassigned_at.is_(None),
        ),
        Index("idx_dispatch_crew_assignments_dispatch", "dispatch_id", "assigned_at"),
    )

    @property
    def is_active(self) -> bool:
        return self.unassigned_at is None

    def __repr__(self) -> str:
        return (
            f"<DispatchCrewAssignment(dispatch_id={self.dispatch_id}, "
            f"crew_member_id={self.crew_member_id}, role={self.role}, active={self.is_active})>"
        )
