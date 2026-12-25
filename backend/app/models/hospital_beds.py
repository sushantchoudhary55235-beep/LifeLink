"""Hospital bed models matching migration 003_hospitals_beds."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import ENUM, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import BedStatus, WardType


class HospitalBed(BaseModel):
    """Hospital bed inventory matching migration 003_hospitals_beds."""

    __tablename__ = "hospital_beds"

    hospital_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="CASCADE"),
        nullable=False,
    )
    ward_type: Mapped[WardType] = mapped_column(
        ENUM(
            "ED",
            "TRAUMA",
            "ICU",
            "CCU",
            "PICU",
            "NICU",
            "MED_SURG",
            "PSYCH",
            "BURN",
            "STEP_DOWN",
            name="ward_type",
            create_type=False,
        ),
        nullable=False,
    )
    bed_label: Mapped[str] = mapped_column(String(20), nullable=False)
    total: Mapped[int] = mapped_column(
        default=1,
        nullable=False,
    )
    available: Mapped[int] = mapped_column(
        default=1,
        nullable=False,
    )
    # occupied is a computed column in the DB; not mapped here
    status: Mapped[BedStatus] = mapped_column(
        ENUM(
            "operational",
            "maintenance",
            "isolated",
            "staffed",
            "unstaffed",
            name="bed_status",
            create_type=False,
        ),
        default=BedStatus.OPERATIONAL,
        nullable=False,
    )
    last_updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.now,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=datetime.now,
        nullable=False,
    )
    version: Mapped[int] = mapped_column(
        default=1,
        nullable=False,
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
        Index(
            "ux_hospital_beds_hospital_ward_label",
            "hospital_id",
            "ward_type",
            "bed_label",
            unique=True,
        ),
        Index(
            "idx_hospital_beds_hospital_ward",
            "hospital_id",
            "ward_type",
        ),
    )

    def __repr__(self) -> str:
        return (
            f"<HospitalBed(id={self.id}, hospital_id={self.hospital_id}, "
            f"ward={self.ward_type}, label={self.bed_label}, "
            f"total={self.total}, available={self.available})>"
        )
