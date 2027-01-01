"""Guest session model for unauthenticated emergency booking."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import DateTime, Enum, Index, String, Text, text
from sqlalchemy.dialects.postgresql import INET, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import BaseModel
from app.models.enums import GuestSessionStatus


def _default_expiry() -> datetime:
    return datetime.now(timezone.utc) + timedelta(hours=24)


class GuestSession(BaseModel):
    """A guest session used for emergency booking without OTP verification."""

    __tablename__ = "guest_sessions"

    full_name: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    mobile_number: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
    )
    status: Mapped[GuestSessionStatus] = mapped_column(
        Enum(
            GuestSessionStatus,
            values_callable=lambda x: [e.value for e in x],
            name="guest_session_status",
            create_type=False,
        ),
        default=GuestSessionStatus.ACTIVE,
        server_default=text("'ACTIVE'"),
        nullable=False,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_default_expiry,
    )
    revoked_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    converted_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True,
    )
    converted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    refresh_jti: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )
    ip_address: Mapped[str | None] = mapped_column(
        INET,
        nullable=True,
    )
    user_agent: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )


    __table_args__ = (
        Index("ix_guest_sessions_status_expires_at", "status", "expires_at"),
        Index("ix_guest_sessions_mobile_number", "mobile_number"),
    )


Index(
    "ux_guest_sessions_one_active_per_mobile",
    GuestSession.mobile_number,
    unique=True,
    postgresql_where=text("status = 'ACTIVE' AND deleted_at IS NULL"),
)
