from __future__ import annotations

"""ENUM definitions for LifeLink database models.

These correspond to the 16 PostgreSQL ENUM types defined in the database schema.
"""
import enum


class GuestSessionStatus(enum.StrEnum):
    """Guest session lifecycle states."""

    ACTIVE = "ACTIVE"
    CONVERTED = "CONVERTED"
    REVOKED = "REVOKED"
    EXPIRED = "EXPIRED"


class UserRole(enum.StrEnum):
    """User roles for RBAC."""

    PATIENT = "PATIENT"
    DISPATCHER = "DISPATCHER"
    EMT = "EMT"
    HOSPITAL_STAFF = "HOSPITAL_STAFF"
    ADMIN = "ADMIN"
    SYSTEM = "SYSTEM"


class RequestPriority(enum.StrEnum):
    """Emergency request priority levels."""

    CRITICAL = "critical"
    URGENT = "urgent"
    STANDARD = "standard"
    LOW = "low"


class RequestStatus(enum.StrEnum):
    """Emergency request lifecycle statuses."""

    PENDING = "pending"
    ASSIGNED = "assigned"
    ENROUTE_SCENE = "enroute_scene"
    ON_SCENE = "on_scene"
    TRANSPORTING = "transporting"
    AT_HOSPITAL = "at_hospital"
    CLOSED = "closed"
    CANCELLED = "cancelled"


class AmbulanceStatus(enum.StrEnum):
    """Ambulance fleet statuses."""

    AVAILABLE = "available"
    ASSIGNED = "assigned"
    ENROUTE_SCENE = "enroute_scene"
    ON_SCENE = "on_scene"
    TRANSPORTING = "transporting"
    AT_HOSPITAL = "at_hospital"
    RETURNING = "returning"
    MAINTENANCE = "maintenance"
    OUT_OF_SERVICE = "out_of_service"


class DispatchStatus(enum.StrEnum):
    """Dispatch lifecycle statuses."""

    ASSIGNED = "ASSIGNED"
    ENROUTE_SCENE = "ENROUTE_SCENE"
    ON_SCENE = "ON_SCENE"
    TRANSPORTING = "TRANSPORTING"
    AT_HOSPITAL = "AT_HOSPITAL"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class HospitalDiversion(enum.StrEnum):
    """Hospital diversion statuses."""

    NORMAL = "normal"
    PARTIAL = "partial"
    FULL = "full"


class WardType(enum.StrEnum):
    """Hospital ward types for bed tracking."""

    ED = "ED"
    TRAUMA = "TRAUMA"
    ICU = "ICU"
    CCU = "CCU"
    PICU = "PICU"
    NICU = "NICU"
    MED_SURG = "MED_SURG"
    PSYCH = "PSYCH"
    BURN = "BURN"
    STEP_DOWN = "STEP_DOWN"


class BedStatus(enum.StrEnum):
    """Individual bed operational statuses."""

    OPERATIONAL = "operational"
    MAINTENANCE = "maintenance"
    ISOLATED = "isolated"
    STAFFED = "staffed"
    UNSTAFFED = "unstaffed"


class CrewRole(enum.StrEnum):
    """Crew member roles on an ambulance."""

    LEAD = "lead"
    CREW = "crew"
    DRIVER = "driver"
    STUDENT = "student"


class LicenseType(enum.StrEnum):
    """Medical license/certification types."""

    EMT = "EMT"
    AEMT = "AEMT"
    PARAMEDIC = "PARAMEDIC"
    RN = "RN"
    PA = "PA"


class ReadinessStatus(enum.StrEnum):
    """Hospital readiness statuses for incoming patients."""

    NOTIFIED = "notified"
    ACKNOWLEDGED = "acknowledged"
    READY = "ready"
    STANDBY = "standby"
    DIVERT = "divert"


class NotificationType(enum.StrEnum):
    """Notification event types."""

    REQUEST_CREATED = "request_created"
    REQUEST_ASSIGNED = "request_assigned"
    REQUEST_UPDATED = "request_updated"
    AMBULANCE_ASSIGNED = "ambulance_assigned"
    AMBULANCE_STATUS = "ambulance_status"
    HOSPITAL_ALERT = "hospital_alert"
    HOSPITAL_DIVERT = "hospital_divert"
    HANDOFF_COMPLETE = "handoff_complete"
    SURGE_ACTIVATED = "surge_activated"


class NotificationChannel(enum.StrEnum):
    """Notification delivery channels."""

    WEBSOCKET = "websocket"
    SMS = "sms"
    PUSH = "push"
    EMAIL = "email"
    IN_APP = "in_app"


class NotificationStatus(enum.StrEnum):
    """Notification delivery statuses."""

    PENDING = "pending"
    SENT = "sent"
    DELIVERED = "delivered"
    READ = "read"
    FAILED = "failed"


class OverrideReason(enum.StrEnum):
    """Reasons for dispatcher overriding AI recommendation."""

    LOCAL_KNOWLEDGE = "local_knowledge"
    TRAFFIC = "traffic"
    CREW_PREFERENCE = "crew_preference"
    HOSPITAL_RELATIONSHIP = "hospital_relationship"
    OTHER = "other"


class CancellationReason(enum.StrEnum):
    """Reasons for cancelling an emergency request."""

    DUPLICATE = "duplicate"
    FALSE_ALARM = "false_alarm"
    PATIENT_REFUSED = "patient_refused"
    HANDLED_BY_OTHER = "handled_by_other"
    OTHER = "other"


class ReleaseReason(enum.StrEnum):
    """Reasons for releasing crew from a dispatch."""

    REASSIGNED = "reassigned"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class ApprovalStatus(enum.StrEnum):
    """User account approval statuses."""
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class AuditOperation(enum.StrEnum):
    """Audit log operation types."""
    INSERT = "INSERT"
    UPDATE = "UPDATE"
    DELETE = "DELETE"
