from __future__ import annotations

"""LifeLink database models package.

Exports all SQLAlchemy models for the emergency response platform.
"""
from app.models.ambulances import Ambulance
from app.models.audit import AuditLog, Notification
from app.models.base import Base, BaseModel
from app.models.crew import AmbulanceCrewAssignment, CrewMember
from app.models.dispatches import Dispatch, DispatchCrewAssignment
from app.models.emergency_requests import EmergencyRequest
from app.models.guest_sessions import GuestSession
from app.models.enums import (
    AmbulanceStatus,
    GuestSessionStatus,
    AuditOperation,
    BedStatus,
    CancellationReason,
    CrewRole,
    DispatchStatus,
    HospitalDiversion,
    LicenseType,
    NotificationChannel,
    NotificationStatus,
    NotificationType,
    OverrideReason,
    ReadinessStatus,
    RequestPriority,
    RequestStatus,
    UserRole,
    WardType,
)
from app.models.hospital_beds import HospitalBed
from app.models.hospital_workflow import Handover, IncomingPatient
from app.models.hospitals import Hospital
from app.models.users import ServiceAccount, User

__all__ = [
    # Base
    "Base",
    "BaseModel",
    # Enums
        "GuestSessionStatus",
    "UserRole",

    "RequestPriority",
    "RequestStatus",
    "AmbulanceStatus",
    "DispatchStatus",
    "HospitalDiversion",
    "WardType",
    "BedStatus",
    "CrewRole",
    "LicenseType",
    "ReadinessStatus",
    "NotificationType",
    "NotificationChannel",
    "NotificationStatus",
    "OverrideReason",
    "CancellationReason",
    "AuditOperation",
    # Models
    "User",
    "ServiceAccount",
    "EmergencyRequest",
    "GuestSession",
    "Ambulance",
    "Hospital",
    "HospitalBed",
    "Dispatch",
    "DispatchCrewAssignment",
    "CrewMember",
    "AmbulanceCrewAssignment",
    "IncomingPatient",
    "Handover",
    "AuditLog",
    "Notification",
]
