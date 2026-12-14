from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]
DEV_JWT_DEFAULT = "dev-only-jwt-secret-change-before-production"


class Settings(BaseSettings):
    """Application settings loaded from the project root .env file."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "postgresql+psycopg://batimatch:batimatch@localhost:5432/batimatch"
    direct_database_url: str | None = None

    jwt_secret: str = DEV_JWT_DEFAULT
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 14
    cookie_secure: bool = False

    storage_backend: Literal["local", "r2"] = "local"
    upload_dir: str = "./uploads"
    max_upload_mb: int = 10
    r2_endpoint_url: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_public_bucket: str = ""
    r2_private_bucket: str = ""
    r2_public_base_url: str = ""

    frontend_url: str = "http://localhost:5173"
    rate_limit_enabled: bool = True
    redis_url: str = ""
    neon_auth_url: str = ""

    email_backend: Literal["console", "resend", "smtp"] = "console"
    resend_api_key: str = ""
    email_from: str = "BatiMatch AI <no-reply@batimatch.ma>"
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = True
    email_verification_expire_minutes: int = 15
    email_verification_max_attempts: int = 5

    llm_base_url: str = "https://integrate.api.nvidia.com/v1"
    llm_api_key: str = ""
    llm_model: str = "mistralai/mistral-large-4-1t-a52b"
    llm_fast_model: str = "nvidia/nemotron-3.5-bolt-e4b"
    embedding_model: str = "nvidia/nemotron-3.5-embed-1b"

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.environment != "production":
            return self
        if self.jwt_secret == DEV_JWT_DEFAULT or len(self.jwt_secret) < 32:
            raise ValueError("JWT_SECRET must be a random secret of at least 32 characters in production.")
        if not self.cookie_secure:
            raise ValueError("COOKIE_SECURE must be true in production.")
        if self.frontend_url.startswith("http://localhost"):
            raise ValueError("FRONTEND_URL must point to your production origin.")
        if self.storage_backend == "r2":
            required = (
                self.r2_endpoint_url,
                self.r2_access_key_id,
                self.r2_secret_access_key,
                self.r2_public_bucket,
                self.r2_private_bucket,
                self.r2_public_base_url,
            )
            if not all(v.strip() for v in required):
                raise ValueError("All R2_* variables are required when STORAGE_BACKEND=r2 in production.")
        if self.email_backend == "resend":
            if not self.resend_api_key.strip() or not self.email_from.strip():
                raise ValueError("RESEND_API_KEY and EMAIL_FROM are required when EMAIL_BACKEND=resend in production.")
        if self.email_backend == "smtp":
            if not self.smtp_host.strip() or not self.smtp_username.strip() or not self.smtp_password.strip():
                raise ValueError("SMTP_HOST, SMTP_USERNAME, and SMTP_PASSWORD are required when EMAIL_BACKEND=smtp in production.")
        return self

    @property
    def resolved_upload_dir(self) -> Path:
        path = Path(self.upload_dir)
        if not path.is_absolute():
            path = (ROOT_DIR / path).resolve()
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
