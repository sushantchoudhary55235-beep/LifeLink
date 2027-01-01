"""Audit logging service for LifeLink.

Writes immutable audit trail entries to the audit_logs table with
hash-chain integrity. Used by mutating endpoints across the platform.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit import AuditLog
from app.models.enums import AuditOperation, UserRole


def _hash_payload(payload: dict[str, object] | None) -> str:
    """SHA-256 hash of a redacted payload for audit integrity.

    Serializes the payload to canonical JSON (sorted keys) and hashes it.
    None payloads produce a deterministic empty hash.
    """
    if payload is None:
        raw = b"null"
    else:
        raw = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


async def log_audit_event(  # noqa: PLR0913
    session: AsyncSession,
    *,
    action: str,
    resource_type: str,
    resource_id: UUID,
    actor_id: UUID | None = None,
    actor_role: str | None = None,
    payload: dict[str, Any] | None = None,
    previous_hash: str | None = None,
    correlation_id: UUID | None = None,
    causation_id: UUID | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AuditLog:  # noqa: PLR0913
    """Persist an immutable audit trail entry.

    The entry is hash-chained: *previous_hash* should be the payload_hash
    of the prior entry for the same resource, or None for the first entry.
    For request lifecycle events the previous hash is fetched from the
    latest audit_logs row for the same resource.
    """
    op = AuditOperation(action.upper())
    p_hash = _hash_payload(payload)

    resolved_role = None
    if actor_role:
        try:
            resolved_role = UserRole(actor_role)
        except ValueError:
            resolved_role = None
    entry = AuditLog(
        event_id=UUID(int=0),  # set below
        timestamp=datetime.now(UTC),
        actor_id=actor_id,
        actor_role=resolved_role,
        action=op.value,
        resource_type=resource_type,
        resource_id=resource_id,
        payload_hash=p_hash,
        payload=payload,
        previous_hash=previous_hash,
        correlation_id=correlation_id,
        causation_id=causation_id,
        ip_address=ip_address,
        user_agent=user_agent,
    )

    # Ensure a deterministic event_id placeholder; real event_id set by
    # the DB default (uuid.uuid4) at insert time.
    session.add(entry)
    await session.flush()
    await session.refresh(entry)
    return entry


async def get_latest_audit_hash(
    session: AsyncSession,
    resource_type: str,
    resource_id: UUID,
) -> str | None:
    """Return the payload_hash of the most recent audit_log for a resource.

    Used to build the hash chain for the next audit entry on the same
    resource.
    """
    stmt = (
        select(AuditLog.payload_hash)
        .where(
            AuditLog.resource_type == resource_type,
            AuditLog.resource_id == resource_id,
        )
        .order_by(AuditLog.id.desc())
        .limit(1)
    )
    result = await session.execute(stmt)
    row = result.scalar_one_or_none()
    return row
