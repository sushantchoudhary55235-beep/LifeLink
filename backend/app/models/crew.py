"""Ambulance crew and shift assignment models."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import (
    ARRAY,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import CrewRole, LicenseType


class CrewMember(BaseModel):
    """Crew member model - EMTs, paramedics, drivers, etc."""

    __tablename__ = "crew_members"

    first_name: Mapped[str] = mapped_column(
        nullable=False,
        server_default=text("''"),
    )
    last_name: Mapped[str] = mapped_column(
        nullable=False,
        server_default=text("''"),
    )
    email: Mapped[str | None] = mapped_column(nullable=True)
    phone: Mapped[str | None] = mapped_column(nullable=True)
    role: Mapped[CrewRole] = mapped_column(
        Enum(
            CrewRole,
            values_callable=lambda x: [e.value for e in x],
            name="crew_role",
            create_type=False,
        ),
        nullable=False,
        server_default=text("'crew'"),
    )
    license_number: Mapped[str | None] = mapped_column(String(50), nullable=True)
    license_type: Mapped[LicenseType | None] = mapped_column(
        Enum(
            LicenseType,
            values_callable=lambda x: [e.value for e in x],
            name="license_type",
            create_type=False,
        ),
        nullable=True,
    )
    license_expiry: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    certifications: Mapped[list[str]] = mapped_column(
        ARRAY(String(50)),
        default=list,
        nullable=False,
    )
    years_experience: Mapped[int | None] = mapped_column(nullable=True)
    base_station: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    user: Mapped[User] = relationship(
        "User",
        back_populates="crew_member",
    )
    shift_assignments: Mapped[list[AmbulanceCrewAssignment]] = relationship(
        "AmbulanceCrewAssignment",
        back_populates="crew_member",
    )

    def __repr__(self) -> str:
        return (
            f"<CrewMember(id={self.id}, name={self.first_name} {self.last_name}, role={self.role})>"
        )


class AmbulanceCrewAssignment(BaseModel):
    """Ambulance crew shift assignments - tracks which crew members are on which ambulance."""

    __tablename__ = "ambulance_crew_assignments"

    ambulance_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("ambulances.id", ondelete="RESTRICT"),
        nullable=False,
    )
    crew_member_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("crew_members.id", ondelete="RESTRICT"),
        nullable=False,
    )
    role: Mapped[CrewRole] = mapped_column(
        Enum(
            CrewRole,
            values_callable=lambda x: [e.value for e in x],
            name="crew_role",
            create_type=False,
        ),
        nullable=False,
    )
    shift_start: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    shift_end: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False,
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

    # Relationships - note: Ambulance.crew_assignments must be defined in Ambulance model
    ambulance: Mapped[Ambulance] = relationship(
        "Ambulance",
        back_populates="crew_assignments",
        foreign_keys=[ambulance_id],
    )
    crew_member: Mapped[CrewMember] = relationship(
        "CrewMember",
        back_populates="shift_assignments",
    )

    cancelled_by_user: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[cancelled_by],
    )

    __table_args__ = (
        CheckConstraint(
            "shift_end > shift_start",
            name="ck_ambulance_crew_assignments_shift_order",
        ),
        # Unique constraint for natural key
        Index(
            "ux_ambulance_crew_assignments_natural_key",
            "ambulance_id",
            "crew_member_id",
            "shift_start",
            unique=True,
        ),
        # Exclusion constraint for no overlapping shifts (requires btree_gist extension)
        # This is created via raw SQL in migrations
        Index(
            "idx_ambulance_crew_shift",
            "ambulance_id",
            "shift_start",
            "shift_end",
        ),
    )

    @property
    def is_current(self) -> bool:
        """Check if this assignment is currently active."""
        now = datetime.now()
        return self.is_active and self.shift_start <= now and self.shift_end >= now

    def __repr__(self) -> str:
        return (
            f"<AmbulanceCrewAssignment(ambulance_id={self.ambulance_id}, "
            f"crew_member_id={self.crew_member_id}, role={self.role})>"
        )
