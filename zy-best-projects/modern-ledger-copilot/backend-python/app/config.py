"""Application configuration via pydantic-settings (env prefix optional)."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    # Application
    app_name: str = "modern-ledger-copilot-api"
    app_version: str = "1.0.0"

    # Database
    db_host: str = "localhost"
    db_port: int = 5432
    db_name: str = "modern_ledger"
    db_user: str = "postgres"
    db_password: str = "postgres"

    # Security
    jwt_secret: str = (
        "9a8f3b2c1e4d5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b"
    )
    access_token_expire_ms: int = 86_400_000      # 24 hours
    refresh_token_expire_ms: int = 604_800_000    # 7 days

    # Copilot
    reconciliation_threshold: float = 0.95

    # CORS
    cors_origins: str = "http://localhost:3000,http://localhost:5173"

    @property
    def database_url(self) -> str:
        return (
            f"postgresql+asyncpg://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}"
        )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
