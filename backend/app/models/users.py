"""User and service account models."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import ApprovalStatus, UserRole


class User(BaseModel):
    """System users (dispatchers, EMTs, hospital staff, admins)."""

    __tablename__ = "users"

    email: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="Encrypted at application layer; blind index for search",
    )
    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    role: Mapped[UserRole] = mapped_column(
        Enum(
            UserRole,
            values_callable=lambda x: [e.value for e in x],
            name="user_role",
            create_type=False,
        ),
        default=UserRole.EMT,
        nullable=False,
    )
    hospital_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="SET NULL"),
        nullable=True,
    )
    first_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    last_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    phone: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
        comment="Encrypted at application layer",
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False,
    )
    approval_status: Mapped[ApprovalStatus | None] = mapped_column(
        Enum(
            ApprovalStatus,
            values_callable=lambda x: [e.value for e in x],
            name="user_approval_status",
            create_type=False,
        ),
        nullable=True,
        default=ApprovalStatus.APPROVED,
    )
    last_login_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    failed_login_attempts: Mapped[int] = mapped_column(
        default=0,
        server_default=text("0"),
        nullable=False,
    )
    locked_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    mfa_enabled: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False,
    )
    mfa_secret: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
        comment="Encrypted at application layer",
    )
    email_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="HMAC-SHA256 for blind index lookup",
    )
    phone_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="HMAC-SHA256 for blind index lookup",
    )

    # Relationships
    hospital: Mapped[Hospital | None] = relationship(
        "Hospital",
        foreign_keys=[hospital_id],
    )
    crew_member: Mapped[CrewMember | None] = relationship(
        "CrewMember",
        back_populates="user",
        uselist=False,
        foreign_keys="CrewMember.user_id",
    )
    emergency_requests: Mapped[list[EmergencyRequest]] = relationship(
        "EmergencyRequest",
        back_populates="requester",
        foreign_keys="EmergencyRequest.requester_id",
    )
    dispatched_requests: Mapped[list[Dispatch]] = relationship(
        "Dispatch",
        back_populates="dispatcher",
        foreign_keys="Dispatch.dispatcher_id",
    )
    cancelled_requests: Mapped[list[EmergencyRequest]] = relationship(
        "EmergencyRequest",
        back_populates="cancelled_by_user",
        foreign_keys="EmergencyRequest.cancelled_by",
    )
    # created_hospitals and created_ambulances relationships removed
    # Will be added when models are updated
    # created_users relationship removed - requires User.created_by column
    # Will be added when model is updated
    # created_by_user relationship removed - requires User.created_by column
    # Will be added when model is updated
    # All relationships with IncomingPatient/Handover removed for now
    handovers_as_nurse: Mapped[list[Handover]] = relationship(
        "Handover",
        back_populates="nurse",
        foreign_keys="Handover.nurse_id",
    )
    audit_logs: Mapped[list[AuditLog]] = relationship(
        "AuditLog",
        back_populates="actor",
        foreign_keys="AuditLog.actor_id",
    )
    notifications: Mapped[list[Notification]] = relationship(
        "Notification",
        back_populates="recipient",
        foreign_keys="Notification.recipient_id",
    )
    # service_accounts_created relationship removed

    __table_args__ = (
        Index("idx_users_hospital_id", "hospital_id"),
        Index("idx_users_role", "role"),
    )

    def __repr__(self) -> str:
        return f"<User(id={self.id}, email={self.email}, role={self.role})>"


# Define partial unique index after class is created
Index(
    "ux_users_email_active",
    User.email_hash,
    unique=True,
    postgresql_where=User.deleted_at.is_(None),
)


class ServiceAccount(BaseModel):
    """Service accounts for SYSTEM/API integrations."""

    __tablename__ = "service_accounts"

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    api_key_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        comment="bcrypt hash of API key",
    )
    scopes: Mapped[list[str]] = mapped_column(
        JSONB,
        default=list,
        nullable=False,
        comment="List of permission scopes: hospital:read, hospital:beds:write, etc.",
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    last_used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    __table_args__ = (Index("idx_service_accounts_active", "is_active"),)

    def __repr__(self) -> str:
        return f"<ServiceAccount(id={self.id}, name={self.name})>"
