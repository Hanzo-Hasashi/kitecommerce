from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_SECRET = "dev-only-secret-change-me-dev-only-secret-change-me"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"  # development | test | production
    database_url: str = "postgresql+psycopg://kite:kite@localhost:5432/kitecommerce"
    jwt_secret: str = _DEV_SECRET
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    cors_origins: list[str] = ["http://localhost:3000"]
    default_currency: str = "ZMW"

    # Offer freshness windows (configurable, per brief section 9)
    offer_recent_days: int = 3
    offer_due_days: int = 7

    frontend_url: str = "http://localhost:3000"
    google_client_id: str | None = None
    media_dir: str = "./media"
    media_url_prefix: str = "/media"
    max_upload_bytes: int = 5 * 1024 * 1024
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str = "KiteCommerce <no-reply@kitecommerce.example>"
    support_email: str = "support@kitecommerce.example"

    login_max_attempts: int = 8
    login_window_seconds: int = 300

    @model_validator(mode="after")
    def _guard_production(self) -> "Settings":
        if self.environment == "production" and (
            self.jwt_secret == _DEV_SECRET or len(self.jwt_secret) < 32
        ):
            raise ValueError("JWT_SECRET must be set to a strong value in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
