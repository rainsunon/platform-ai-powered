"""Application configuration via pydantic-settings."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "agentic-rag-banking"
    environment: str = "dev"
    log_level: str = "INFO"

    database_url: str = "postgresql+asyncpg://ragbank:ragbank@localhost:5432/ragbank"

    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536
    chat_model: str = "gpt-4o-mini"
    chat_model_small: str = "gpt-4o-mini"
    llm_timeout_s: int = 30

    top_k: int = 8
    max_rewrites: int = 2

    pii_mode: str = "mask"  # mask | reject
    injection_threshold: float = 0.7
    uncited_ratio_limit: float = 0.3
    token_vault_ttl_s: int = 900

    jwt_audience: str = "agentic-rag-banking"
    jwt_jwks_url: str | None = None

    otel_endpoint: str | None = None
    allowed_ingest_types: str = "application/pdf,text/html,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
    max_ingest_mb: int = 25


@lru_cache
def get_settings() -> Settings:
    return Settings()
