"""Hospital and bed capacity models."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TEXT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import HospitalDiversion


class Hospital(BaseModel):
    """Hospital facilities."""

    __tablename__ = "hospitals"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    region: Mapped[str | None] = mapped_column(String(100), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    state: Mapped[str | None] = mapped_column(String(50), nullable=True)
    capabilities: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        server_default="{}",
        nullable=False,
    )
    services: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        server_default="{}",
        nullable=False,
    )
    contact_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    contact_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    emergency_contact_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    address_line1: Mapped[str | None] = mapped_column(String(200), nullable=True)
    address_line2: Mapped[str | None] = mapped_column(String(200), nullable=True)
    address_city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    address_state: Mapped[str | None] = mapped_column(String(50), nullable=True)
    address_zip: Mapped[str | None] = mapped_column(String(20), nullable=True)
    bed_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    ed_beds: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    icu_beds: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    occupied_beds: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    recorded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    capacity_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )  # noqa: PLR0913

    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # Location stored as JSON: {"type": "Point", "coordinates": [lon, lat]}
    # This replaces Geography type for compatibility without PostGIS extension
    location: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
    )
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    fax: Mapped[str | None] = mapped_column(String(20), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    trauma_level: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        comment="1=highest, 5=lowest",
    )

    __table_args__ = (
        Index("ix_hospitals_trauma_level", "trauma_level"),
        CheckConstraint(
            "trauma_level >= 1 AND trauma_level <= 5",
            name="ck_hospitals_trauma_level",
        ),
    )
    bed_groups: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        default=list,
        server_default="[]",
        nullable=False,
        comment="Array of {ward, type, total_beds, available_beds}",
    )
    specialties: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        server_default="{}",
        nullable=False,
        comment="Medical specialties offered",
    )
    helipad: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
        comment="On-site helipad for air ambulance",
    )
    cath_lab: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
        comment="On-site cardiac catheterization lab",
    )
    diversion_status: Mapped[HospitalDiversion] = mapped_column(
        Enum(
            HospitalDiversion,
            values_callable=lambda x: [e.value for e in x],
            name="hospital_diversion",
            create_type=False,
        ),
        default=HospitalDiversion.NORMAL,
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    version: Mapped[int] = mapped_column(default=1, nullable=False)

    # Relationships
    dispatches = relationship("Dispatch", back_populates="hospital", lazy="selectin")
    beds = relationship("HospitalBed", back_populates="hospital", lazy="selectin")

    __table_args__ = (
        Index("ix_hospitals_trauma_level", "trauma_level"),
        CheckConstraint(
            "trauma_level >= 1 AND trauma_level <= 5",
            name="ck_hospitals_trauma_level",
        ),
    )
