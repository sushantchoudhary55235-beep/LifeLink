"""Ambulance and fleet models."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, Enum, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TEXT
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
        Enum(
            AmbulanceStatus,
            values_callable=lambda x: [e.value for e in x],
            name="ambulance_status",
            create_type=False,
        ),
        default=AmbulanceStatus.AVAILABLE,
        nullable=False,
    )
    location: Mapped[dict[str, Any] | None] = mapped_column(
        JSONB,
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
    max_crew: Mapped[int] = mapped_column(
        default=2,
        nullable=False,
    )
    last_maintenance_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    next_maintenance_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    is_active: Mapped[bool] = mapped_column(
        default=True,
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    version: Mapped[int] = mapped_column(default=1, nullable=False)

    # Relationships
    dispatches = relationship("Dispatch", back_populates="ambulance", lazy="selectin")
    crew_assignments = relationship("AmbulanceCrewAssignment", back_populates="ambulance")

    __table_args__ = (
        CheckConstraint(
            "location IS NULL OR location_updated_at IS NOT NULL",
            name="ck_ambulances_location_consistency",
        ),
    )
