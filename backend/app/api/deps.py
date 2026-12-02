import uuid
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.identity import User, UserRole

GUEST_COOKIE_NAME = "bm_guest_session"
REFRESH_COOKIE_NAME = "bm_refresh_token"

_bearer_scheme = HTTPBearer(auto_error=False)


def get_guest_session_id(request: Request) -> str | None:
    """Read anonymous guest session identifier from header or HTTP-only cookie."""
    header_val = request.headers.get("X-Guest-Session")
    if header_val and header_val.strip():
        return header_val.strip()
    cookie_val = request.cookies.get(GUEST_COOKIE_NAME)
    if cookie_val and cookie_val.strip():
        return cookie_val.strip()
    return None


def _resolve_user_from_credentials(
    credentials: HTTPAuthorizationCredentials | None,
    db: Session,
) -> User | None:
    if not credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, ValueError):
        return None

    user = db.scalar(select(User).where(User.id == user_id))
    if not user or not user.is_active:
        return None
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    return _resolve_user_from_credentials(credentials, db)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    user = _resolve_user_from_credentials(credentials, db)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentification requise ou session expirée.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: UserRole) -> Callable[[User], User]:
    def dependency(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vous n'avez pas les permissions requises pour cette action.",
            )
        return user

    return dependency


require_buyer = require_roles(UserRole.BUYER, UserRole.ADMIN)
require_supplier = require_roles(UserRole.SUPPLIER, UserRole.ADMIN)
require_admin = require_roles(UserRole.ADMIN)


def require_verified_email(user: User = Depends(get_current_user)) -> User:
    if not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Veuillez vérifier votre adresse e-mail pour effectuer cette action.",
        )
    return user


def require_verified_supplier(user: User = Depends(require_supplier)) -> User:
    return require_verified_email(user)
