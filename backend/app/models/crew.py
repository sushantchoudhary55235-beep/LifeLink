"""Crew member and shift assignment models."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import ARRAY, TEXT, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import CrewRole, LicenseType


class CrewMember(BaseModel):
    """EMT/Paramedic roster with qualifications."""

    __tablename__ = "crew_members"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    license_number: Mapped[str | None] = mapped_column(
        String(50),
        unique=True,
        nullable=True,
        comment="Encrypted at application layer",
    )
    license_type: Mapped[LicenseType | None] = mapped_column(nullable=True)
    license_expiry: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    certifications: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        nullable=False,
    )
    years_experience: Mapped[int] = mapped_column(default=0, nullable=False)
    base_station: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Relationships
    user: Mapped[User] = relationship(
        "User",
        back_populates="crew_member",
        foreign_keys=[user_id],
    )
    shift_assignments: Mapped[list[AmbulanceCrewAssignment]] = relationship(
        "AmbulanceCrewAssignment",
        back_populates="crew_member",
        foreign_keys="AmbulanceCrewAssignment.crew_member_id",
    )
    dispatch_assignments: Mapped[list[DispatchCrewAssignment]] = relationship(
        "DispatchCrewAssignment",
        back_populates="crew_member",
        foreign_keys="DispatchCrewAssignment.crew_member_id",
    )

    __table_args__ = (
        Index("idx_crew_members_base_station", "base_station"),
        Index("idx_crew_members_license_type", "license_type"),
    )

    def __repr__(self) -> str:
        return (
            f"<CrewMember(id={self.id}, user_id={self.user_id}, "
            f"license_type={self.license_type})>"
        )


class AmbulanceCrewAssignment(BaseModel):
    """Shift assignments linking crew members to ambulances."""

    __tablename__ = "ambulance_crew_assignments"

    ambulance_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("ambulances.id", ondelete="CASCADE"),
        nullable=False,
    )
    crew_member_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("crew_members.id", ondelete="CASCADE"),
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
    role: Mapped[CrewRole] = mapped_column(
        default=CrewRole.CREW,
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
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
    ambulance: Mapped[Ambulance] = relationship(
        "Ambulance",
        back_populates="crew_assignments",
        foreign_keys=[ambulance_id],
    )
    crew_member: Mapped[CrewMember] = relationship(
        "CrewMember",
        back_populates="shift_assignments",
        foreign_keys=[crew_member_id],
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

    def __repr__(self) -> str:
        return (
            f"<AmbulanceCrewAssignment(ambulance_id={self.ambulance_id}, "
            f"crew_member_id={self.crew_member_id}, shift={self.shift_start}-{self.shift_end})>"
        )
