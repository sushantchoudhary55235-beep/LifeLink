"""Ambulance and fleet models."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, TEXT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import AmbulanceStatus


class Ambulance(BaseModel):
    """Ambulance fleet vehicles."""

    __tablename__ = "ambulances"

    vehicle_id: Mapped[str] = mapped_column(
        String(50),
        unique=True,
        nullable=False,
    )
    plate: Mapped[str] = mapped_column(
        String(20),
        unique=True,
        nullable=False,
    )
    call_sign: Mapped[str] = mapped_column(
        String(20),
        unique=True,
        nullable=False,
    )
    base_station: Mapped[str | None] = mapped_column(String(100), nullable=True)
    status: Mapped[AmbulanceStatus] = mapped_column(
        default=AmbulanceStatus.AVAILABLE,
        nullable=False,
    )
    location: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="POINT", srid=4326),
        nullable=True,
    )
    location_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    capabilities: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        nullable=False,
    )
    gps_device_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    max_crew: Mapped[int] = mapped_column(default=2, nullable=False)
    last_maintenance_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    next_maintenance_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relationships
    created_by_user: Mapped[User | None] = relationship(
        "User",
        back_populates="created_ambulances",
        foreign_keys="Ambulance.created_by",
    )
    dispatches: Mapped[list[Dispatch]] = relationship(
        "Dispatch",
        back_populates="ambulance",
        foreign_keys="Dispatch.ambulance_id",
    )
    crew_assignments: Mapped[list[AmbulanceCrewAssignment]] = relationship(
        "AmbulanceCrewAssignment",
        back_populates="ambulance",
        foreign_keys="AmbulanceCrewAssignment.ambulance_id",
    )
    incoming_patients: Mapped[list[IncomingPatient]] = relationship(
        "IncomingPatient",
        back_populates="ambulance",
        foreign_keys="IncomingPatient.ambulance_id",
    )
    handovers: Mapped[list[Handover]] = relationship(
        "Handover",
        back_populates="ambulance",
        foreign_keys="Handover.ambulance_id",
    )

    __table_args__ = (
        CheckConstraint(
            "(location IS NULL AND location_updated_at IS NULL) OR (location IS NOT NULL)",
            name="ck_ambulances_location_consistency",
        ),
        Index("idx_ambulances_status", "status"),
        Index(
            "idx_ambulances_location",
            "location",
            postgresql_using="gist",
        ),
        Index("idx_ambulances_base_station", "base_station"),
        Index(
            "idx_ambulances_capabilities",
            "capabilities",
            postgresql_using="gin",
        ),
    )

    def __repr__(self) -> str:
        return f"<Ambulance(id={self.id}, call_sign={self.call_sign}, status={self.status})>"
