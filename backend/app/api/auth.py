import logging
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Request, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import (
    GUEST_COOKIE_NAME,
    REFRESH_COOKIE_NAME,
    get_current_user,
    get_guest_session_id,
)
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.core.security import (
    create_access_token,
    generate_guest_session_id,
    generate_refresh_token,
    generate_verification_otp,
    hash_password,
    hash_token,
    hash_verification_otp,
    verify_neon_auth_token,
    verify_password,
    verify_verification_otp,
)
from app.models.chat import Conversation
from app.models.identity import EmailVerificationToken, User, UserRole, UserSession
from app.schemas.auth import (
    AuthResponse,
    GuestSessionResponse,
    LoginRequest,
    NeonAuthExchangeRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationResponse,
    UserResponse,
    VerifyEmailOtpRequest,
)
from app.services.email import EmailService, get_email_service
from app.jobs import enqueue_verification_email

router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger("batimatch.auth")


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=settings.refresh_token_expire_days * 24 * 60 * 60,
        path="/api/auth",
    )


def _delete_auth_cookie(response: Response, key: str, path: str) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=key,
        path=path,
        secure=settings.cookie_secure,
        samesite="lax",
    )


def _issue_session_tokens(
    db: Session,
    user: User,
    request: Request,
    response: Response,
) -> tuple[str, str]:
    settings = get_settings()
    raw_refresh = generate_refresh_token()
    session = UserSession(
        user_id=user.id,
        refresh_token_hash=hash_token(raw_refresh),
        user_agent=request.headers.get("user-agent"),
        ip_address=request.client.host if request.client else None,
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(session)
    access_token = create_access_token(user.id, user.role.value)
    _set_refresh_cookie(response, raw_refresh)
    return access_token, raw_refresh


def claim_guest_conversations(
    db: Session,
    guest_session_id: str | None,
    user_id: uuid.UUID,
) -> int:
    """Attach unowned guest conversations to the newly authenticated user."""
    if not guest_session_id:
        return 0
    result = db.execute(
        update(Conversation)
        .where(
            Conversation.guest_session_id == guest_session_id,
            Conversation.user_id.is_(None),
        )
        .values(user_id=user_id, guest_session_id=None)
    )
    return int(result.rowcount or 0)


def _dispatch_otp_safe(email_service: EmailService, **send_kwargs) -> None:
    try:
        email_service.send_verification_otp(**send_kwargs)
    except Exception:
        logger.exception("Background verification OTP send failed for %s", send_kwargs.get("to_email"))


def issue_email_verification_otp(
    db: Session,
    user: User,
    email_service: EmailService,
    background_tasks: BackgroundTasks | None = None,
) -> None:
    """Invalidate prior unused OTPs, store a fresh 6-digit code hash, and dispatch email."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    db.execute(
        update(EmailVerificationToken)
        .where(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    code = generate_verification_otp()
    db.add(
        EmailVerificationToken(
            user_id=user.id,
            code_hash=hash_verification_otp(user.id, code),
            expires_at=now + timedelta(minutes=settings.email_verification_expire_minutes),
        )
    )
    send_kwargs = {
        "to_email": user.email,
        "full_name": user.full_name,
        "code": code,
        "expires_minutes": settings.email_verification_expire_minutes,
    }
    # Send via RQ background job when Redis is configured; fall back to the
    # previous synchronous / BackgroundTasks behavior otherwise.
    try:
        enqueue_verification_email(**send_kwargs)
    except (RuntimeError, ImportError):
        if background_tasks is not None:
            background_tasks.add_task(_dispatch_otp_safe, email_service, **send_kwargs)
        else:
            email_service.send_verification_otp(**send_kwargs)


@router.post("/guest", response_model=GuestSessionResponse)
def ensure_guest_session(request: Request, response: Response):
    settings = get_settings()
    guest_id = get_guest_session_id(request) or generate_guest_session_id()
    response.set_cookie(
        key=GUEST_COOKIE_NAME,
        value=guest_id,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        max_age=30 * 24 * 60 * 60,
        path="/",
    )
    return GuestSessionResponse(guest_session_id=guest_id)


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_rate_limit("auth_register", max_requests=15, window_seconds=60))],
)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    email_service: EmailService = Depends(get_email_service),
):
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un compte existe déjà avec cette adresse e-mail.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip() if payload.phone else None,
        city=payload.city.strip() if payload.city else None,
        role=UserRole.BUYER,
    )
    db.add(user)
    db.flush()

    guest_id = get_guest_session_id(request)
    claimed = claim_guest_conversations(db, guest_id, user.id)
    access_token, raw_refresh = _issue_session_tokens(db, user, request, response)
    issue_email_verification_otp(db, user, email_service, background_tasks)
    db.commit()
    db.refresh(user)

    if guest_id:
        _delete_auth_cookie(response, GUEST_COOKIE_NAME, "/")

    return AuthResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        claimed_conversations=claimed,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/login",
    response_model=AuthResponse,
    dependencies=[Depends(enforce_rate_limit("auth_login", max_requests=20, window_seconds=60))],
)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Identifiants invalides.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ce compte est désactivé.",
        )

    guest_id = get_guest_session_id(request)
    claimed = claim_guest_conversations(db, guest_id, user.id)
    access_token, raw_refresh = _issue_session_tokens(db, user, request, response)
    db.commit()
    db.refresh(user)

    if guest_id:
        _delete_auth_cookie(response, GUEST_COOKIE_NAME, "/")

    return AuthResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        claimed_conversations=claimed,
        user=UserResponse.model_validate(user),
    )


@router.post("/refresh", response_model=AuthResponse)
def refresh_tokens(
    request: Request,
    response: Response,
    payload: RefreshRequest | None = Body(default=None),
    db: Session = Depends(get_db),
):
    raw_token = (
        payload.refresh_token if payload and payload.refresh_token else None
    ) or request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Jeton de rafraîchissement manquant.",
        )

    now = datetime.now(timezone.utc)
    token_hash = hash_token(raw_token)
    session = db.scalar(select(UserSession).where(UserSession.refresh_token_hash == token_hash))
    if not session or session.revoked_at is not None or session.expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expirée ou révoquée.",
        )

    user = db.scalar(select(User).where(User.id == session.user_id))
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Utilisateur introuvable ou inactif.",
        )

    session.revoked_at = now
    access_token, new_refresh = _issue_session_tokens(db, user, request, response)
    db.commit()

    return AuthResponse(
        access_token=access_token,
        refresh_token=new_refresh,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    payload: RefreshRequest | None = Body(default=None),
    db: Session = Depends(get_db),
):
    raw_token = (
        payload.refresh_token if payload and payload.refresh_token else None
    ) or request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_token:
        token_hash = hash_token(raw_token)
        session = db.scalar(select(UserSession).where(UserSession.refresh_token_hash == token_hash))
        if session and session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
            db.commit()
    _delete_auth_cookie(response, REFRESH_COOKIE_NAME, "/api/auth")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/neon",
    response_model=AuthResponse,
    dependencies=[Depends(enforce_rate_limit("auth_oauth", max_requests=20, window_seconds=60))],
)
def exchange_neon_auth(
    payload: NeonAuthExchangeRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Exchange a verified Neon Auth (Better Auth) JWT for a BatiMatch session."""
    if not get_settings().neon_auth_url.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentification Google (Neon Auth) non configurée.",
        )

    try:
        claims = verify_neon_auth_token(payload.token)
    except (jwt.PyJWTError, ValueError) as exc:
        logger.warning(
            "Neon Auth JWT verification failed (%s: %s, segments=%d)",
            type(exc).__name__,
            exc,
            len(payload.token.split(".")),
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Jeton Neon Auth invalide ou expiré.",
        ) from exc

    is_email_verified = (
        claims.get("emailVerified") is True or claims.get("email_verified") is True
    )
    if not is_email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Votre adresse e-mail Google doit être vérifiée.",
        )
    if claims.get("banned") is True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ce compte est suspendu.",
        )

    neon_sub = str(claims["sub"]).strip()
    normalized_email = str(claims["email"]).strip().lower()
    display_name = str(claims.get("name") or normalized_email.split("@")[0]).strip()[:150] or "Utilisateur"

    user = db.scalar(select(User).where(User.external_auth_id == neon_sub))
    if not user:
        user = db.scalar(select(User).where(User.email == normalized_email))
        if user:
            if user.external_auth_id and user.external_auth_id != neon_sub:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Ce compte est déjà lié à un autre identifiant externe.",
                )
            if user.role != UserRole.ADMIN:
                user.external_auth_id = neon_sub
                user.email_verified = True
        else:
            user = User(
                email=normalized_email,
                password_hash=None,
                auth_provider="neon_google",
                external_auth_id=neon_sub,
                full_name=display_name,
                role=UserRole.BUYER,
                email_verified=True,
            )
            db.add(user)
            db.flush()

    if user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Les comptes administrateurs doivent se connecter par mot de passe.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ce compte est désactivé.",
        )

    guest_id = get_guest_session_id(request)
    claimed = claim_guest_conversations(db, guest_id, user.id)
    access_token, raw_refresh = _issue_session_tokens(db, user, request, response)
    db.commit()
    db.refresh(user)

    if guest_id:
        _delete_auth_cookie(response, GUEST_COOKIE_NAME, "/")

    return AuthResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        claimed_conversations=claimed,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/verify-email",
    response_model=UserResponse,
    dependencies=[Depends(enforce_rate_limit("auth_verify_email", max_requests=10, window_seconds=60))],
)
def verify_email_otp(
    payload: VerifyEmailOtpRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify the current user's email address using a single-use 6-digit OTP."""
    if current_user.email_verified:
        return UserResponse.model_validate(current_user)

    settings = get_settings()
    now = datetime.now(timezone.utc)
    token = db.scalar(
        select(EmailVerificationToken)
        .where(
            EmailVerificationToken.user_id == current_user.id,
            EmailVerificationToken.used_at.is_(None),
        )
        .order_by(EmailVerificationToken.created_at.desc())
    )
    if not token or token.expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Code expiré ou introuvable. Demandez un nouveau code.",
        )

    if token.attempts >= settings.email_verification_max_attempts:
        token.used_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Trop de tentatives invalides. Demandez un nouveau code.",
        )

    if not verify_verification_otp(current_user.id, payload.code, token.code_hash):
        token.attempts += 1
        if token.attempts >= settings.email_verification_max_attempts:
            token.used_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Code de vérification invalide.",
        )

    token.used_at = now
    current_user.email_verified = True
    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post(
    "/resend-verification",
    response_model=ResendVerificationResponse,
    dependencies=[Depends(enforce_rate_limit("auth_resend_verification", max_requests=5, window_seconds=60))],
)
def resend_verification_otp(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    email_service: EmailService = Depends(get_email_service),
):
    """Issue and send a fresh 6-digit verification OTP with a 30-second cooldown."""
    if current_user.email_verified:
        return ResendVerificationResponse(
            detail="Votre adresse e-mail est déjà vérifiée.",
            already_verified=True,
        )

    now = datetime.now(timezone.utc)
    latest = db.scalar(
        select(EmailVerificationToken)
        .where(EmailVerificationToken.user_id == current_user.id)
        .order_by(EmailVerificationToken.created_at.desc())
    )
    if latest and (now - latest.created_at).total_seconds() < 30:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Veuillez patienter 30 secondes avant de demander un nouveau code.",
        )

    try:
        issue_email_verification_otp(db, current_user, email_service)
    except Exception as exc:
        db.rollback()
        logger.exception("Manual verification OTP resend failed for %s", current_user.email)
        detail = (
            str(exc)
            if get_settings().environment == "development"
            else "Impossible d'envoyer l'e-mail de vérification pour le moment."
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=detail,
        ) from exc

    db.commit()
    return ResendVerificationResponse(
        detail="Un nouveau code de vérification à 6 chiffres a été envoyé.",
        already_verified=False,
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)
