"""Domain-specific exceptions for authentication and authorization."""

from __future__ import annotations

from typing import Any


class AuthError(Exception):
    """Base class for authentication/authorization errors.

    Subclasses control the HTTP status and the public detail message returned
    to clients. Internal context stays out of API responses.
    """

    status_code: int = 401
    detail: str = "Authentication failed"

    def __init__(self, detail: str | None = None, **context: Any) -> None:
        self.detail = detail or self.detail
        self.context = context

    def __str__(self) -> str:
        return self.detail


class InvalidCredentialsError(AuthError):
    status_code = 401
    detail = "Invalid email or password"


class AccountLockedError(AuthError):
    status_code = 403
    detail = "Account is temporarily locked. Try again later."


class AccountInactiveError(AuthError):
    status_code = 403
    detail = "This account is not active."


class NotFoundError(AuthError):
    status_code = 404
    detail = "Resource not found"


class DuplicateResourceError(AuthError):
    status_code = 409
    detail = "A resource with these details already exists"


class InsufficientRoleError(AuthError):
    status_code = 403
    detail = "Insufficient permissions for this resource"


class InvalidStateTransitionError(AuthError):
    """Raised when a request is moved to an illegal lifecycle status."""

    status_code = 422
    detail = "Invalid status transition for this request"


class DuplicateRequestError(AuthError):
    """Raised when an idempotency key or duplicate submission is detected."""

    status_code = 409
    detail = "A request with this idempotency key already exists"


class InvalidRequestError(AuthError):
    """Raised for malformed or unsupported request payloads."""

    status_code = 400
    detail = "Invalid request payload"
