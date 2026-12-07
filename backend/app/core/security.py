import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from urllib.parse import urlparse

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import get_settings

_password_hasher = PasswordHasher()
_JWT_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _password_hasher.hash(password)


def verify_password(plain_password: str, stored_hash: str | None) -> bool:
    """Verify a password against Argon2id or legacy PBKDF2-SHA256 hashes."""
    if not stored_hash:
        return False
    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 4:
            return False
        _, iterations_str, salt, expected_hex = parts
        try:
            iterations = int(iterations_str)
        except ValueError:
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256",
            plain_password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        )
        return hmac.compare_digest(dk.hex(), expected_hex)

    try:
        return _password_hasher.verify(stored_hash, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(user_id: uuid.UUID, role: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=_JWT_ALGORITHM)


def decode_access_token(token: str) -> dict:
    settings = get_settings()
    payload = jwt.decode(token, settings.jwt_secret, algorithms=[_JWT_ALGORITHM])
    if payload.get("type") != "access" or not payload.get("sub"):
        raise jwt.InvalidTokenError("Invalid access token payload")
    return payload


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_guest_session_id() -> str:
    return f"guest_{secrets.token_urlsafe(24)}"


def generate_verification_otp() -> str:
    """Generate a cryptographically random 6-digit numeric verification code."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_verification_otp(user_id: uuid.UUID, code: str) -> str:
    """Compute a keyed HMAC-SHA256 digest of a 6-digit OTP bound to user_id."""
    secret = get_settings().jwt_secret.encode("utf-8")
    msg = f"{user_id}:{code.strip()}".encode("utf-8")
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()


def verify_verification_otp(user_id: uuid.UUID, code: str, expected_hash: str) -> bool:
    return hmac.compare_digest(hash_verification_otp(user_id, code), expected_hash)


@lru_cache(maxsize=4)
def _get_neon_jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(
        jwks_url,
        cache_keys=True,
        lifespan=3600,
        headers={"User-Agent": "BatiMatch-API/1.0"},
    )


def verify_neon_auth_token(token: str) -> dict:
    """Validate a Neon Auth (Better Auth) JWT against its public JWKS endpoint."""
    settings = get_settings()
    base_url = settings.neon_auth_url.strip().rstrip("/")
    if not base_url:
        raise ValueError("NEON_AUTH_URL is not configured.")

    jwks_url = f"{base_url}/.well-known/jwks.json"
    client = _get_neon_jwks_client(jwks_url)
    signing_key = client.get_signing_key_from_jwt(token)
    payload = jwt.decode(
        token,
        signing_key.key,
        algorithms=["EdDSA", "RS256", "ES256"],
        leeway=30,
        options={"verify_aud": False},
    )

    iss = payload.get("iss")
    if isinstance(iss, str) and iss.startswith("http"):
        if urlparse(iss).netloc != urlparse(base_url).netloc:
            raise jwt.InvalidIssuerError("Neon Auth JWT issuer host mismatch")

    if not payload.get("sub") or not payload.get("email"):
        raise jwt.InvalidTokenError("Neon Auth JWT missing required claims")
    return payload
