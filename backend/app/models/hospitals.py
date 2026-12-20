"""Hospital and bed capacity models."""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import ARRAY, TEXT, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import BedStatus, HospitalDiversion, WardType


class Hospital(BaseModel):
    """Hospital facilities."""

    __tablename__ = "hospitals"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    address: Mapped[str | None] = mapped_column(String(500), nullable=True)
    location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326),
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
    specialties: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        nullable=False,
    )
    capabilities: Mapped[list[str]] = mapped_column(
        ARRAY(TEXT),
        default=list,
        nullable=False,
    )
    helipad: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    cath_lab: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ecmo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    fhir_endpoint: Mapped[str | None] = mapped_column(String(500), nullable=True)
    hl7_host: Mapped[str | None] = mapped_column(String(255), nullable=True)
    hl7_port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    diversion_status: Mapped[HospitalDiversion] = mapped_column(
        default=HospitalDiversion.NORMAL,
        nullable=False,
    )
    diversion_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    diversion_updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Relationships
    created_by_user: Mapped[User | None] = relationship(
        "User",
        back_populates="created_hospitals",
        foreign_keys="Hospital.created_by",
    )
    users: Mapped[list[User]] = relationship(
        "User",
        back_populates="hospital",
        foreign_keys="User.hospital_id",
    )
    beds: Mapped[list[HospitalBed]] = relationship(
        "HospitalBed",
        back_populates="hospital",
        foreign_keys="HospitalBed.hospital_id",
        cascade="all, delete-orphan",
    )
    dispatches: Mapped[list[Dispatch]] = relationship(
        "Dispatch",
        back_populates="hospital",
        foreign_keys="Dispatch.hospital_id",
    )
    incoming_patients: Mapped[list[IncomingPatient]] = relationship(
        "IncomingPatient",
        back_populates="hospital",
        foreign_keys="IncomingPatient.hospital_id",
    )
    handovers: Mapped[list[Handover]] = relationship(
        "Handover",
        back_populates="hospital",
        foreign_keys="Handover.hospital_id",
    )

    __table_args__ = (
        CheckConstraint(
            "trauma_level BETWEEN 1 AND 5",
            name="ck_hospitals_trauma_level",
        ),
        Index(
            "idx_hospitals_location",
            "location",
            postgresql_using="gist",
        ),
        Index("idx_hospitals_trauma_level", "trauma_level"),
        Index("idx_hospitals_is_active", "is_active"),
        Index(
            "idx_hospitals_specialties",
            "specialties",
            postgresql_using="gin",
        ),
        Index(
            "idx_hospitals_capabilities",
            "capabilities",
            postgresql_using="gin",
        ),
    )

    def __repr__(self) -> str:
        return f"<Hospital(id={self.id}, name={self.name}, trauma_level={self.trauma_level})>"


# Define partial unique index after class is created
Index(
    "ux_hospitals_name_location",
    Hospital.name,
    Hospital.location,
    unique=True,
    postgresql_where=Hospital.deleted_at.is_(None),
)


class HospitalBed(BaseModel):
    """Granular bed tracking by ward type."""

    __tablename__ = "hospital_beds"

    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="CASCADE"),
        nullable=False,
    )
    ward_type: Mapped[WardType] = mapped_column(nullable=False)
    bed_label: Mapped[str] = mapped_column(String(20), nullable=False)
    total: Mapped[int] = mapped_column(
        Integer,
        default=1,
        nullable=False,
    )
    available: Mapped[int] = mapped_column(
        Integer,
        default=1,
        nullable=False,
    )
    status: Mapped[BedStatus] = mapped_column(
        default=BedStatus.OPERATIONAL,
        nullable=False,
    )
    last_updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Relationships
    hospital: Mapped[Hospital] = relationship(
        "Hospital",
        back_populates="beds",
        foreign_keys=[hospital_id],
    )
    last_updated_by_user: Mapped[User | None] = relationship(
        "User",
        foreign_keys=[last_updated_by],
    )

    __table_args__ = (
        CheckConstraint(
            "total > 0",
            name="ck_hospital_beds_total_positive",
        ),
        CheckConstraint(
            "available >= 0 AND available <= total",
            name="ck_hospital_beds_available_range",
        ),
        Index(
            "ux_hospital_beds_hospital_ward_label",
            "hospital_id",
            "ward_type",
            "bed_label",
            unique=True,
        ),
        Index("idx_hospital_beds_hospital_ward", "hospital_id", "ward_type"),
    )

    def __repr__(self) -> str:
        return (
            f"<HospitalBed(id={self.id}, hospital_id={self.hospital_id}, "
            f"ward={self.ward_type}, available={self.available}/{self.total})>"
        )
