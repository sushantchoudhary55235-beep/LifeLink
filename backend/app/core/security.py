"""Password hashing and JWT utilities for LifeLink authentication.

Uses passlib/bcrypt for password hashing and python-jose for RS256 JWTs.
The RSA key pair is generated at startup when neither key is configured.
"""

from __future__ import annotations

import logging
import uuid as _uuid
from datetime import UTC, datetime, timedelta
from typing import TypedDict, cast

from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import (
    Encoding,
    NoEncryption,
    PrivateFormat,
    PublicFormat,
)
from jose import JWTError, jwt  # type: ignore[import-untyped]
from passlib.context import CryptContext

from app.core.config import settings

logger = logging.getLogger(__name__)

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated=["auto"],
    bcrypt__rounds=settings.BCRYPT_ROUNDS,
)


class TokenPayload(TypedDict):
    sub: str
    role: str
    exp: int
    iat: int
    jti: str

class GuestTokenPayload(TypedDict):
    sub: str  # guest_session_id
    iat: int
    exp: int
    jti: str


def _ensure_key_pair() -> None:
    """Generate an RSA key pair if neither private nor public key is configured.

    This only runs in development / when no keys are supplied via settings.
    In production, both keys should be provided through environment variables.
    """
    if settings.JWT_PRIVATE_KEY and settings.JWT_PUBLIC_KEY:
        return

    private_key = rsa.generate_private_key(65537, 2048)
    public_key = private_key.public_key()

    settings.JWT_PRIVATE_KEY = private_key.private_bytes(
        Encoding.PEM, PrivateFormat.PKCS8, NoEncryption()
    ).decode()
    settings.JWT_PUBLIC_KEY = public_key.public_bytes(
        Encoding.PEM, PublicFormat.SubjectPublicKeyInfo
    ).decode()

    logger.warning(
        "Generated ephemeral RSA key pair for RS256 signing. "
        "Set JWT_PRIVATE_KEY and JWT_PUBLIC_KEY for production use."
    )


def create_access_token(
    subject: str,
    role: str,
    expires_delta: timedelta | None = None,
) -> str:
    """Create an RS256 JWT access token for the given user identifier and role."""
    _ensure_key_pair()

    now = datetime.now(UTC)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))

    payload: TokenPayload = {
        "sub": subject,
        "role": role,
        "exp": int(expire.timestamp()),
        "iat": int(now.timestamp()),
        "jti": str(_uuid.uuid4()),
    }
    _token: str = jwt.encode(payload, settings.JWT_PRIVATE_KEY, algorithm=settings.JWT_ALGORITHM)
    return _token


def create_refresh_token(subject: str) -> str:
    """Create an RS256 JWT refresh token scoped to the user identifier only."""
    _ensure_key_pair()

    now = datetime.now(UTC)
    expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)

    payload: TokenPayload = {
        "sub": subject,
        "role": "refresh",
        "exp": int(expire.timestamp()),
        "iat": int(now.timestamp()),
        "jti": str(_uuid.uuid4()),
    }
    _token: str = jwt.encode(payload, settings.JWT_PRIVATE_KEY, algorithm=settings.JWT_ALGORITHM)
    return _token


def create_guest_access_token(
    session_id: str,
    expires_delta: timedelta | None = None,
) -> str:
    """Create an RS256 guest access token bound to a guest session."""
    _ensure_key_pair()
    now = datetime.now(UTC)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    payload: dict[str, object] = {
        "sub": session_id,
        "role": "GUEST",
        "exp": int(expire.timestamp()),
        "iat": int(now.timestamp()),
        "jti": str(_uuid.uuid4()),
    }
    return str(jwt.encode(payload, settings.JWT_PRIVATE_KEY, algorithm=settings.JWT_ALGORITHM))


def create_guest_refresh_token(
    session_id: str,
    expires_delta: timedelta | None = None,
) -> str:
    """Create an RS256 guest refresh token bound to a guest session."""
    _ensure_key_pair()
    now = datetime.now(UTC)
    expire = now + (expires_delta or timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS))
    payload: dict[str, object] = {
        "sub": session_id,
        "role": "guest_refresh",
        "exp": int(expire.timestamp()),
        "iat": int(now.timestamp()),
        "jti": str(_uuid.uuid4()),
    }
    return str(jwt.encode(payload, settings.JWT_PRIVATE_KEY, algorithm=settings.JWT_ALGORITHM))


def verify_guest_token(token: str) -> GuestTokenPayload | None:
    """Verify a guest access token and return its typed payload."""
    _ensure_key_pair()
    try:
        decoded = jwt.decode(
            token,
            settings.JWT_PUBLIC_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except JWTError:
        return None
    if decoded.get("role") != "GUEST":
        return None
    sub = decoded.get("sub")
    if not isinstance(sub, str) or not sub:
        return None
    return GuestTokenPayload(
        sub=sub,
        iat=int(decoded.get("iat", 0) or 0),
        exp=int(decoded.get("exp", 0) or 0),
        jti=str(decoded.get("jti", "") or ""),
    )


def verify_guest_refresh_token(token: str) -> TokenPayload | None:
    """Verify a guest refresh token and return its typed payload."""
    payload = verify_token(token, expected_role="guest_refresh")
    return payload


def verify_token(token: str, expected_role: str | None = None) -> TokenPayload | None:
    """Verify an RS256 JWT and optionally assert its role claim.

    Returns the decoded payload or None when the token is invalid or expired.
    """
    _ensure_key_pair()
    try:
        _decoded = jwt.decode(
            token,
            settings.JWT_PUBLIC_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except JWTError:
        return None

    payload = _decoded
    if not isinstance(payload.get("sub"), str) or not payload.get("sub"):
        return None

    if expected_role is not None and payload.get("role") != expected_role:
        return None

    if not isinstance(payload, dict):
        return None

    typed_payload: TokenPayload | None = None
    typed_payload = TokenPayload(
        sub=cast(str, payload.get("sub", "")),
        role=cast(str, payload.get("role", "")),
        exp=int(cast(int, payload.get("exp", 0)) or 0),
        iat=int(cast(int, payload.get("iat", 0)) or 0),
        jti=cast(str, payload.get("jti", "") or ""),
    )
    return typed_payload


def hash_password(password: str) -> str:
    """Hash a password using bcrypt via passlib."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain password against a bcrypt hash."""
    return pwd_context.verify(plain_password, hashed_password)
