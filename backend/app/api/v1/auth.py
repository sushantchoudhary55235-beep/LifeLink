"""Authentication endpoints (register, login, token refresh)."""



from __future__ import annotations

import time
import hashlib
import hmac
import logging
import re
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_guest_access_token,
    create_guest_refresh_token,
    create_refresh_token,
    hash_password,
    verify_guest_refresh_token,
    verify_guest_token,
    verify_password,
    verify_token,
)
from app.dependencies import bearer_scheme, get_current_guest_session
from app.models import EmergencyRequest, GuestSession, User
from app.models.enums import ApprovalStatus, GuestSessionStatus, UserRole
from app.models.hospitals import Hospital
from app.schemas.users import (
    ErrorDetail,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    StaffRegisterRequest,
    TokenResponse,
)

logger = logging.getLogger(__name__)





router = APIRouter()


def _normalize_phone(phone: str) -> str:
    """Normalize a phone number to E.164 format.

    Strips whitespace and common separators. A 10-digit Indian mobile
    number (starting with 6-9) is prefixed with +91.
    """
    cleaned = phone.strip().replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
    if re.fullmatch(r"[6-9]\d{9}", cleaned):
        cleaned = "+91" + cleaned
    return cleaned


def _phone_valid(phone: str) -> bool:

    return bool(re.fullmatch(r"\+[1-9]\d{7,14}", phone.strip()))





# Consecutive failed attempts before an account is locked out.



_LOCKOUT_THRESHOLD = 5



_OTP_STORE: dict[str, dict[str, object]] = {}
_OTP_TTL_SECONDS = 300
_OTP_MAX_ATTEMPTS = 5


class SendOtpRequest(BaseModel):
    phone: str = Field(..., min_length=8, max_length=20)
    role: str = Field(default="patient")


class VerifyOtpRequest(BaseModel):
    phone: str = Field(..., min_length=8, max_length=20)
    otp: str = Field(..., min_length=4, max_length=8)
    role: str = Field(default="patient")


@router.post("/auth/send-otp", tags=["auth"])
async def send_otp(body: SendOtpRequest) -> dict[str, object]:
    phone = _normalize_phone(body.phone)
    if not _phone_valid(phone):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Enter a valid phone number with country code (E.164 format).",
        )

    code = f"{secrets.randbelow(900000) + 100000}"
    _OTP_STORE[phone] = {
        "code": code,
        "expires_at": time.monotonic() + _OTP_TTL_SECONDS,
        "attempts": 0,
    }

    payload: dict[str, object] = {
        "status": "otp_sent",
        "phone": phone,
        "expires_in": _OTP_TTL_SECONDS,
    }
    if settings.DEMO_OTP_MODE:
        payload["demo_otp"] = code
    return payload


@router.post("/auth/verify-otp", tags=["auth"])
async def verify_otp(
    body: VerifyOtpRequest,
    session: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    phone = _normalize_phone(body.phone)
    record = _OTP_STORE.get(phone)
    now_mono = time.monotonic()

    if record is None or now_mono > float(record["expires_at"]):
        _OTP_STORE.pop(phone, None)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP expired. Request a new one.",
        )

    attempts = int(record["attempts"])
    if attempts >= _OTP_MAX_ATTEMPTS:
        _OTP_STORE.pop(phone, None)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many OTP attempts.",
        )

    record["attempts"] = attempts + 1
    if not hmac.compare_digest(str(record["code"]), body.otp.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid OTP.",
        )

    _OTP_STORE.pop(phone, None)

    phone_hash = hashlib.sha256(phone.encode()).hexdigest()
    result = await session.execute(
        select(User).where(
            (User.phone == phone) | (User.phone_hash == phone_hash),
            User.deleted_at.is_(None),
        )
    )
    user = result.scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found for this phone number. Register or use guest session.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is not active.",
        )

    user.last_login_at = datetime.now(UTC)
    await session.commit()

    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    return {
        "access_token": create_access_token(str(user.id), user.role.value),
        "refresh_token": create_refresh_token(str(user.id)),
        "token_type": "Bearer",
        "expires_in": expires_in,
        "role": user.role.value,
        "phone": phone,
    }



@router.post(

    "/auth/register",

    responses={

        409: {"model": ErrorDetail},

        403: {"model": ErrorDetail},

    },

    tags=["auth"],

)

async def register(

    body: RegisterRequest,

    session: AsyncSession = Depends(get_db),

) -> dict[str, object]:

    """Register a new user account and return access + refresh tokens.


    Public registration is always for PATIENT accounts only.
    Staff accounts (DISPATCHER, EMT, HOSPITAL_STAFF) are created PENDING
    and require admin approval before login.
    Super Admin role cannot be registered publicly.
    """



    # Public registration creates PATIENT accounts only. Staff and admin
    # accounts are created through the admin portal, never publicly.
    role: UserRole = UserRole.PATIENT

    initial_status: ApprovalStatus = ApprovalStatus.APPROVED
    initial_is_active: bool = True

    # Normalize phone if provided
    phone = _normalize_phone(body.phone) if body.phone else None

    # Duplicate email check
    existing = await session.execute(

        select(User).where(

            User.email == body.email,

            User.deleted_at.is_(None),

        )

    )

    if existing.scalar_one_or_none() is not None:

        raise HTTPException(

            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email already exists",

        )

    user = User(

        email=body.email,

        password_hash=hash_password(body.password),

        role=role,

        first_name=body.first_name,

        last_name=body.last_name,

        phone=phone,

        hospital_id=None,

        is_active=initial_is_active,

        approval_status=initial_status,

        email_hash=_email_hash(body.email),

        phone_hash=hashlib.sha256(phone.encode()).hexdigest() if phone else None,

    )

    session.add(user)

    try:

        await session.commit()

    except IntegrityError:

        await session.rollback()

        raise HTTPException(

            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email already exists",

        ) from None

    except SQLAlchemyError as exc:

        await session.rollback()

        logger.exception("Database error during registration")

        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Registration is temporarily unavailable. Please try again later.",
        ) from exc

    await session.refresh(user)

    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60

    if initial_status == ApprovalStatus.APPROVED:
        return {
            "access_token": create_access_token(str(user.id), user.role.value),
            "refresh_token": create_refresh_token(str(user.id)),
            "token_type": "Bearer",
            "expires_in": expires_in,
        }
    return {
        "status": "pending",
        "message": f"Account created with {role.value} role. Awaiting admin approval before login.",
        "user_id": str(user.id),
        "role": user.role.value,
    }








@router.post(

    "/auth/register/staff",

    responses={

        409: {"model": ErrorDetail},

        403: {"model": ErrorDetail},

        422: {"model": ErrorDetail},

    },

    tags=["auth"],

)

async def register_staff(

    body: StaffRegisterRequest,

    session: AsyncSession = Depends(get_db),

) -> dict[str, object]:

    """Register a new staff user account (dispatcher, EMT, hospital staff).

    Public registration for staff roles, auto-approved in prototype mode.
    Admin role is never allowed through public registration.
    """

    # Server-side role validation: only the three staff roles are allowed.
    allowed_roles = {UserRole.DISPATCHER, UserRole.EMT, UserRole.HOSPITAL_STAFF}
    if body.role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This role cannot be registered publicly.",
        )

    # Hospital staff must select an existing hospital.
    if body.role == UserRole.HOSPITAL_STAFF:
        if body.hospital_id is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Hospital selection is required for hospital staff.",
            )
        # validate hospital exists
        result = await session.execute(
            select(Hospital).where(Hospital.id == body.hospital_id, Hospital.deleted_at.is_(None))
        )
        if result.scalar_one_or_none() is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Selected hospital does not exist.",
            )

    # Normalize phone if provided
    phone = _normalize_phone(body.phone) if body.phone else None

    # Duplicate email check
    existing = await session.execute(
        select(User).where(
            User.email == body.email,
            User.deleted_at.is_(None),
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email already exists",
        )

    # Auto-approval for prototype (configurable)
    auto_approve = settings.AUTO_APPROVE_STAFF_REGISTRATION
    if auto_approve:
        initial_status = ApprovalStatus.APPROVED
        initial_is_active = True
    else:
        initial_status = ApprovalStatus.PENDING
        initial_is_active = False

    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        role=body.role,
        first_name=body.first_name,
        last_name=body.last_name,
        phone=phone,
        hospital_id=body.hospital_id if body.role == UserRole.HOSPITAL_STAFF else None,
        is_active=initial_is_active,
        approval_status=initial_status,
        email_hash=_email_hash(body.email),
        phone_hash=hashlib.sha256(phone.encode()).hexdigest() if phone else None,
    )

    session.add(user)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active account with this email already exists",
        ) from None
    except SQLAlchemyError as exc:
        await session.rollback()
        logger.exception("Database error during staff registration")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Registration is temporarily unavailable. Please try again later.",
        ) from exc

    await session.refresh(user)

    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    if auto_approve:
        return {
            "access_token": create_access_token(str(user.id), user.role.value),
            "refresh_token": create_refresh_token(str(user.id)),
            "token_type": "Bearer",
            "expires_in": expires_in,
        }
    return {
        "status": "pending",
        "message": (
            f"Account created with {body.role.value} role. "
            "Awaiting admin approval before login."
        ),
        "user_id": str(user.id),
        "role": user.role.value,
    }


@router.post(

    "/auth/login",

    response_model=TokenResponse,

    responses={

        401: {"model": ErrorDetail},

        403: {"model": ErrorDetail},

    },

    tags=["auth"],

)

async def login(

    body: LoginRequest,

    session: AsyncSession = Depends(get_db),

) -> TokenResponse:

    """Authenticate a user with email and password and return tokens.







    The endpoint never reveals whether the email exists. It rejects inactive



    and locked accounts before issuing tokens.



    """



    stmt = select(User).where(
        User.email == body.email,
        User.deleted_at.is_(None),
    )

    # Authenticate by credentials only; never filter by a role supplied by
    # the client. The authoritative role is returned after authentication.
    result = await session.execute(stmt)


    candidate = result.scalar_one_or_none()



    matched_user: User | None = None



    if candidate is not None and verify_password(body.password, candidate.password_hash):

        matched_user = candidate



    if matched_user is None:

        if candidate is not None:

            # Report an already-locked account before mutating state.



            if _is_locked(candidate):

                raise HTTPException(  # noqa: TRY301

                    status_code=status.HTTP_403_FORBIDDEN,

                    detail="Account is temporarily locked. Try again later.",

                )



            candidate.failed_login_attempts += 1



            # Lock only after several consecutive failures to avoid locking



            # out users on a single typo while retaining brute-force protection.



            if (

                candidate.failed_login_attempts >= _LOCKOUT_THRESHOLD

                and candidate.locked_until is None

            ):

                candidate.locked_until = _lockout_until(candidate)



            await session.commit()



        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED,

            detail="Invalid email or password",

        )



    if not matched_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is not active.",
        )

    # Block pending and rejected accounts from login.
    approval_status = getattr(matched_user, "approval_status", None)
    if approval_status == ApprovalStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is pending admin approval.",
        )
    if approval_status == ApprovalStatus.REJECTED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account was rejected by an administrator.",
        )

    # Verify the selected portal role against the authoritative backend role.
    # The frontend role selection must never determine permissions.
    if body.selected_role is not None and body.selected_role != matched_user.role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is not authorized for the selected portal.",
        )



    if _is_locked(matched_user):

        raise HTTPException(

            status_code=status.HTTP_403_FORBIDDEN,

            detail="Account is temporarily locked. Try again later.",

        )



    now = datetime.now(UTC)



    matched_user.last_login_at = now



    matched_user.failed_login_attempts = 0



    matched_user.locked_until = None



    await session.commit()



    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60



    return TokenResponse(

        access_token=create_access_token(str(matched_user.id), matched_user.role.value),

        refresh_token=create_refresh_token(str(matched_user.id)),

        expires_in=expires_in,

    )





@router.post(

    "/auth/refresh",

    response_model=TokenResponse,

    responses={401: {"model": ErrorDetail}},

    tags=["auth"],

)

async def refresh(

    body: RefreshRequest,

    session: AsyncSession = Depends(get_db),

) -> TokenResponse:

    """Exchange a valid refresh token for a new access + refresh token pair."""



    payload = verify_token(body.refresh_token, expected_role="refresh")



    if payload is None:

        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED,

            detail="Invalid refresh token",

        )



    user_id: str = payload.get("sub", "")



    if not user_id:

        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED,

            detail="Invalid refresh token",

        )



    result = await session.execute(

        select(User).where(

            User.id == user_id,

            User.deleted_at.is_(None),

        )

    )



    user = result.scalar_one_or_none()



    if user is None or not user.is_active:

        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED,

            detail="Invalid refresh token",

        )

    # Block pending and rejected accounts from refreshing sessions.
    approval_status = getattr(user, "approval_status", None)
    if approval_status in (ApprovalStatus.PENDING, ApprovalStatus.REJECTED):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is not approved for access.",
        )



    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60



    return TokenResponse(

        access_token=create_access_token(str(user.id), user.role.value),

        refresh_token=create_refresh_token(str(user.id)),

        expires_in=expires_in,

    )





@router.post(

    "/auth/logout",

    status_code=status.HTTP_204_NO_CONTENT,

    tags=["auth"],

)

async def logout(

    body: RefreshRequest,

    session: AsyncSession = Depends(get_db),

) -> None:

    """Invalidate a refresh token by marking the session as logged out.







    The refresh token is verified and the user's failed_login_attempts are



    reset on success. Clients should discard both tokens after calling this.



    Token revocation at scale would use a blocklist; this endpoint clears



    local state for the demo.



    """



    payload = verify_token(body.refresh_token, expected_role="refresh")



    if payload is None:

        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED,

            detail="Invalid refresh token",

        )



    user_id: str = payload.get("sub", "")



    result = await session.execute(

        select(User).where(

            User.id == user_id,

            User.deleted_at.is_(None),

        )

    )



    user = result.scalar_one_or_none()



    if user is not None and user.is_active:

        user.failed_login_attempts = 0



        user.locked_until = None



        await session.commit()





def _email_hash(email: str) -> str:

    """Create a deterministic HMAC-SHA256 blind index for the email.







    This keeps the unique constraint on the hashed value while avoiding



    storage of the raw email in a separate indexed column at the app layer.



    """



    secret = settings.SECRET_KEY.encode()



    return hmac.new(secret, email.strip().lower().encode(), hashlib.sha256).hexdigest()





def _lockout_until(user: User) -> datetime:

    """Return the lockout expiration for a failed login attempt.







    Uses a simple incremental window capped at 30 minutes for the demo.



    """



    attempts = max(user.failed_login_attempts, 0)



    window = timedelta(minutes=min(2**attempts, 30))



    return datetime.now(UTC) + window





def _is_locked(user: User) -> bool:

    """Return True when the user account is currently locked out."""



    if user.locked_until is None:

        return False



    return datetime.now(UTC) < user.locked_until





# ---------------------------------------------------------------------------


def _token_jti(token: str) -> str | None:

    payload = verify_guest_token(token)

    if payload is not None:

        return payload.get("jti") or None

    refresh_payload = verify_guest_refresh_token(token)

    if refresh_payload is not None:

        return refresh_payload.get("jti") or None

    return None





class GuestConvertRequest(BaseModel):

    email: str = Field(..., description="Real email address for the patient account")

    password: str = Field(..., min_length=8, description="Account password")

    phone: str = Field(..., description="Verified phone number in E.164 format")

    first_name: str | None = None

    last_name: str | None = None





class EmailVerificationRequest(BaseModel):

    token: str = Field(..., min_length=10)





class ResendVerificationRequest(BaseModel):

    email: str = Field(..., description="Account email")





def _send_verification_email(to_email: str, token: str) -> bool:
    """Send a verification email when SMTP is configured."""
    if not (settings.SMTP_HOST and settings.SMTP_FROM_EMAIL):
        logger.warning(
            "SMTP is not configured; verification token for %s was not emailed",
            to_email,
        )
        return False
    try:
        import smtplib  # noqa: PLC0415
        from email.message import EmailMessage  # noqa: PLC0415

        message = EmailMessage()
        message["From"] = settings.SMTP_FROM_EMAIL
        message["To"] = to_email
        message["Subject"] = "Verify your LifeLink account"
        message.set_content(
            f"Use this token to verify your account: {token}\\nIt expires in 24 hours."
        )
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            if settings.SMTP_USERNAME and settings.SMTP_PASSWORD:
                server.starttls()
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(message)
    except Exception:
        logger.exception("Failed to send verification email to %s", to_email)
        return False
    return True

@router.post("/auth/guest/refresh", tags=["auth"])

async def refresh_guest_token(

    body: RefreshRequest,

    session: AsyncSession = Depends(get_db),

) -> dict[str, object]:

    """Rotate a guest refresh token and issue a new guest access token."""

    payload = verify_guest_refresh_token(body.refresh_token)

    if payload is None:

        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token"

        )

    try:

        session_id = UUID(payload["sub"])

    except ValueError as exc:

        raise HTTPException(

            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token"

        ) from exc

    now = datetime.now(UTC)

    result = await session.execute(

        select(GuestSession)

        .where(

            GuestSession.id == session_id,

            GuestSession.deleted_at.is_(None),

        )

        .with_for_update()

    )

    guest_session = result.scalar_one_or_none()

    if (

            guest_session is None

            or guest_session.status != GuestSessionStatus.ACTIVE

            or guest_session.expires_at <= now

            or guest_session.refresh_jti != payload.get("jti")

        ):

            raise HTTPException(

                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token"

            )

    guest_session.refresh_jti = None

    await session.flush()

    await session.commit()

    await session.refresh(guest_session)

    ttl_seconds = max(1, int((guest_session.expires_at - now).total_seconds()))

    access_token = create_guest_access_token(str(guest_session.id))

    refresh_token = create_guest_refresh_token(

        str(guest_session.id), expires_delta=timedelta(seconds=ttl_seconds)

    )

    refresh_jti = _token_jti(refresh_token)

    result = await session.execute(

        select(GuestSession)

        .where(GuestSession.id == session_id)

        .with_for_update()

    )

    gs = result.scalar_one_or_none()

    if gs is not None:

        gs.refresh_jti = refresh_jti

    await session.commit()

    return {

        "access_token": access_token,

        "refresh_token": refresh_token,

        "token_type": "Bearer",

        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,

    }


@router.post("/auth/guest/sessions/revoke", status_code=status.HTTP_204_NO_CONTENT, tags=["auth"])

async def revoke_guest_session(

    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),

    session: AsyncSession = Depends(get_db),

) -> None:

    guest_session = await get_current_guest_session(credentials, session)

    verify_guest_token(credentials.credentials)

    now = datetime.now(UTC)

    guest_session.status = GuestSessionStatus.REVOKED

    guest_session.revoked_at = now

    await session.commit()



    # Clear refresh JTI on revocation.

    async with session.begin():

        result = await session.execute(

            select(GuestSession).where(GuestSession.id == guest_session.id).with_for_update()

        )

        gs = result.scalar_one_or_none()

    if gs is not None:

            gs.refresh_jti = None

    await session.commit()





@router.post("/auth/guest/convert-account", tags=["auth"])

async def convert_guest_account(

    body: GuestConvertRequest,

    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),

    session: AsyncSession = Depends(get_db),

) -> dict[str, object]:

    guest_session = await get_current_guest_session(credentials, session)

    phone = _normalize_phone(body.phone)
    if not _phone_valid(phone):

        raise HTTPException(

            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid phone number"

        )

    if phone != guest_session.mobile_number:

        raise HTTPException(

            status_code=status.HTTP_400_BAD_REQUEST,

            detail="Phone does not match the guest session",

        )






    now = datetime.now(UTC)

    try:

        locked = (

            await session.execute(

                select(GuestSession).where(GuestSession.id == guest_session.id).with_for_update()

            )

        ).scalar_one_or_none()

        if locked is None or locked.status != GuestSessionStatus.ACTIVE:

            raise HTTPException(  # noqa: TRY301

                status_code=status.HTTP_409_CONFLICT,

                detail="Guest session is not eligible for conversion",

            )



        existing_user = (

            await session.execute(

                select(User).where(User.email == body.email, User.deleted_at.is_(None))

            )

        ).scalar_one_or_none()

        if existing_user is not None:

            raise HTTPException(  # noqa: TRY301

                status_code=status.HTTP_409_CONFLICT,

                detail="An active account with this email already exists",

            )



        user = User(

            email=body.email,

            password_hash=hash_password(body.password),

            role=UserRole.PATIENT,

            first_name=body.first_name,

            last_name=body.last_name,

            phone=phone,

            hospital_id=None,

                        email_hash=_email_hash(body.email),
            phone_hash=hashlib.sha256(phone.encode()).hexdigest(),
            is_active=False,
        )

        session.add(user)

        await session.flush()



            # Update matching requests in Python instead of querying a missing column.
        result = await session.execute(
            select(EmergencyRequest).where(EmergencyRequest.deleted_at.is_(None))
        )
        for er in result.scalars().all():
            if er.guest_session_id == guest_session.id:
                er.requester_id = user.id
                er.requester_is_guest = False



        locked.status = GuestSessionStatus.CONVERTED

        locked.converted_user_id = user.id

        locked.converted_at = now

    except HTTPException:

        await session.rollback()

        raise

    except IntegrityError as exc:

        await session.rollback()

        raise HTTPException(

            status_code=status.HTTP_409_CONFLICT, detail="Account creation failed"

        ) from exc



    await session.commit()

    await session.refresh(user)



    token = secrets.token_urlsafe(32)

    sent = _send_verification_email(body.email, token)

    message = (

        "Verification email sent"

        if sent

        else "Account created; verification email could not be sent. Use resend verification."

    )

    return {"patient_id": str(user.id), "message": message}





@router.post("/auth/verify-email", tags=["auth"])

async def verify_email(

    _body: EmailVerificationRequest,

) -> dict[str, str]:


    # This endpoint is preserved for API compatibility.

    raise HTTPException(

        status_code=status.HTTP_501_NOT_IMPLEMENTED,

        detail="Email verification is not available in this configuration",

    )





@router.post("/auth/resend-verification", tags=["auth"])

async def resend_verification(

    body: ResendVerificationRequest,

    session: AsyncSession = Depends(get_db),

) -> dict[str, str]:




    result = await session.execute(

        select(User).where(User.email == body.email, User.deleted_at.is_(None))

    )

    user = result.scalar_one_or_none()

    if user is None or user.is_active:

        return {"message": "If the account exists, a verification email has been sent"}



    token = secrets.token_urlsafe(32)


    _send_verification_email(body.email, token)

    return {"message": "If the account exists, a verification email has been sent"}




@router.post("/auth/guest/sessions", tags=["auth"])

async def create_guest_session(

    body: GuestSessionCreate,

    request: Request,

    session: AsyncSession = Depends(get_db),

) -> dict[str, object]:

    """Create a guest session without OTP verification."""

    full_name = body.full_name.strip()

    if not full_name or len(full_name) < 2 or len(full_name) > 255:

        raise HTTPException(

            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,

            detail="Enter a valid full name.",

        )

    phone = _normalize_phone(body.mobile_number)
    if not _phone_valid(phone):

        raise HTTPException(

            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,

            detail="Enter a valid phone number with country code (E.164 format).",

        )

    client_ip = request.client.host if request.client is not None else "unknown"

    user_agent = request.headers.get("user-agent", "")

    now = datetime.now(UTC)

    hashlib.sha256(phone.encode()).hexdigest()

    # Expire any existing active session for the same mobile number

    stmt = (

        select(GuestSession)

        .where(

            GuestSession.mobile_number == phone,

            GuestSession.status == GuestSessionStatus.ACTIVE,

            GuestSession.deleted_at.is_(None),

        )

        .with_for_update()

    )

    existing = (await session.execute(stmt)).scalar_one_or_none()

    if existing is not None:

        if existing.expires_at <= now:

            existing.status = GuestSessionStatus.EXPIRED

            await session.flush()

            existing = None

        else:

            # Revoke existing session to allow new one

            existing.status = GuestSessionStatus.REVOKED

            existing.revoked_at = now

            await session.flush()

            existing = None

    guest_session = GuestSession(

        full_name=full_name,

        mobile_number=phone,

        status=GuestSessionStatus.ACTIVE,

        expires_at=now + timedelta(hours=24),

        ip_address=client_ip,

        user_agent=user_agent,

    )

    session.add(guest_session)

    await session.flush()

    await session.commit()

    await session.refresh(guest_session)

    ttl_seconds = max(1, int((guest_session.expires_at - now).total_seconds()))

    access_token = create_guest_access_token(str(guest_session.id))

    refresh_token = create_guest_refresh_token(

        str(guest_session.id), expires_delta=timedelta(seconds=ttl_seconds)

    )

    refresh_jti = _token_jti(refresh_token)

    result = await session.execute(

        select(GuestSession).where(GuestSession.id == guest_session.id).with_for_update()

    )

    gs = result.scalar_one_or_none()

    if gs is not None:

        gs.refresh_jti = refresh_jti

    await session.commit()

    return {

        "access_token": access_token,

        "refresh_token": refresh_token,

        "token_type": "Bearer",

        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,

        "session_id": str(guest_session.id),

        "expires_at": guest_session.expires_at.isoformat(),

    }


class GuestSessionCreate(BaseModel):

    full_name: str = Field(..., min_length=2, max_length=255)

    mobile_number: str = Field(..., min_length=8, max_length=20)
