from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Application settings loaded from the project root .env file."""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://batimatch:batimatch@localhost:5432/batimatch"
    jwt_secret: str = "dev-only-jwt-secret-change-before-production"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 14

    upload_dir: str = "./uploads"
    max_upload_mb: int = 10
    frontend_url: str = "http://localhost:5173"
    rate_limit_enabled: bool = True

    llm_base_url: str = "https://integrate.api.nvidia.com/v1"
    llm_api_key: str = ""
    llm_model: str = "mistralai/mistral-large-4-1t-a52b"

    @property
    def resolved_upload_dir(self) -> Path:
        path = Path(self.upload_dir)
        if not path.is_absolute():
            path = (ROOT_DIR / path).resolve()
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
