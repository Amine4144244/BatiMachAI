import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response, status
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
    hash_password,
    hash_token,
    verify_neon_auth_token,
    verify_password,
)
from app.models.chat import Conversation
from app.models.identity import User, UserRole, UserSession
from app.schemas.auth import (
    AuthResponse,
    GuestSessionResponse,
    LoginRequest,
    NeonAuthExchangeRequest,
    RefreshRequest,
    RegisterRequest,
    UserResponse,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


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
    db: Session = Depends(get_db),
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


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)
