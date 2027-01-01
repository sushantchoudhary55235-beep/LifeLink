"""Audit log and notification models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import INET, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base
from app.models.enums import NotificationChannel, NotificationStatus, NotificationType, UserRole


class AuditLog(Base):
    """Immutable audit trail - partitioned by month."""

    __tablename__ = "audit_logs"

    # Use BigInteger for global sequential ID (not per-partition)
    id: Mapped[int] = mapped_column(
        BigInteger,
        primary_key=True,
        autoincrement=True,
        comment="Global sequential ID for hash-chain ordering",
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        default=uuid.uuid4,
        nullable=False,
    )
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    actor_role: Mapped[UserRole | None] = mapped_column(
        Enum(
            UserRole,
            values_callable=lambda x: [e.value for e in x],
            name="user_role",
            create_type=False,
        ),
        nullable=True,
        comment="Captured at event time (denormalized)",
    )
    action: Mapped[str] = mapped_column(String(100), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(50), nullable=False)
    resource_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
    )
    payload_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        comment="SHA-256 of redacted payload",
    )
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    previous_hash: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        comment="Hash chain for integrity",
    )
    ip_address: Mapped[str | None] = mapped_column(INET, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    correlation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True,
    )
    causation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True,
    )

    # Relationships
    actor: Mapped[User | None] = relationship(
        "User",
        back_populates="audit_logs",
        foreign_keys=[actor_id],
    )

    __table_args__ = (
        # Partitioned by timestamp (range) - created in migration
        # Indexes
        Index("idx_audit_logs_timestamp", "timestamp"),
        Index("idx_audit_logs_actor", "actor_id"),
        Index("idx_audit_logs_resource", "resource_type", "resource_id"),
        Index("idx_audit_logs_correlation", "correlation_id"),
        Index("idx_audit_logs_causation", "causation_id"),
        # Immutability enforced via REVOKE in migration
    )

    def __repr__(self) -> str:
        return (
            f"<AuditLog(id={self.id}, action={self.action}, "
            f"resource={self.resource_type}:{self.resource_id})>"
        )


class Notification(Base):
    """Notification log with delivery tracking."""

    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        nullable=False,
    )
    recipient_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    type: Mapped[NotificationType] = mapped_column(
        Enum(
            NotificationType,
            values_callable=lambda x: [e.value for e in x],
            name="notification_type",
            create_type=False,
        ),
        nullable=False,
    )
    channel: Mapped[NotificationChannel] = mapped_column(
        Enum(
            NotificationChannel,
            values_callable=lambda x: [e.value for e in x],
            name="notification_channel",
            create_type=False,
        ),
        nullable=False,
    )
    priority: Mapped[str] = mapped_column(
        String(10),
        default="info",
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    status: Mapped[NotificationStatus] = mapped_column(
        Enum(
            NotificationStatus,
            values_callable=lambda x: [e.value for e in x],
            name="notification_status",
            create_type=False,
        ),
        default=NotificationStatus.PENDING,
        nullable=False,
    )
    sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    delivered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    read_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    retry_count: Mapped[int] = mapped_column(
        default=0,
        nullable=False,
        comment="Number of delivery retry attempts",
    )
    idempotency_key: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        unique=True,
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    version: Mapped[int] = mapped_column(default=1, nullable=False)

    # Relationships
    recipient: Mapped[User] = relationship(
        "User",
        back_populates="notifications",
        foreign_keys=[recipient_id],
    )

    __table_args__ = (
        Index("idx_notifications_recipient_status", "recipient_id", "status"),
        Index("idx_notifications_created_at", "created_at"),
        Index("idx_notifications_type_priority", "type", "priority"),
        CheckConstraint(
            "retry_count >= 0 AND retry_count <= 5",
            name="ck_notifications_retry_count",
        ),
    )

    def __repr__(self) -> str:
        return (
            f"<Notification(id={self.id}, recipient_id={self.recipient_id}, "
            f"type={self.type}, status={self.status})>"
        )
