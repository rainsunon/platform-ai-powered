"""Configuration for the replacement runtime; no provider calls occur at import."""

from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class RuntimeSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: SecretStr
    redis_url: SecretStr = SecretStr("redis://127.0.0.1:6379/0")
    openai_api_key: SecretStr
    internal_identity_secret: SecretStr = Field(min_length=32)
    auth_users_endpoint: str = "https://localhost:8091"
    auth_internal_secret: SecretStr
    account_mcp_url: str = "http://127.0.0.1:8070/mcp/sse"
    transaction_mcp_url: str = "http://127.0.0.1:8071/mcp/sse"
    service_mcp_url: str = "http://127.0.0.1:8072/mcp/sse"
    reasoning_model: Literal["gpt-4o"] = "gpt-4o"
    small_model: Literal["gpt-4o-mini"] = "gpt-4o-mini"
    embedding_model: Literal["text-embedding-3-small"] = "text-embedding-3-small"
    max_iterations: int = Field(default=8, ge=1, le=20)
    cache_ttl_seconds: int = Field(default=900, ge=30, le=86400)
    cache_similarity: float = Field(default=0.98, ge=0.9, le=1)
    outreach_encryption_key: SecretStr | None = None
    sendgrid_api_key: SecretStr | None = None
    sendgrid_from_email: str | None = None
    meta_access_token: SecretStr | None = None
    meta_phone_number_id: str | None = None
    meta_graph_version: str = "v25.0"
    sentry_dsn: str | None = None
    langfuse_public_key: str | None = None
    langfuse_secret_key: SecretStr | None = None
    langfuse_base_url: str = "https://cloud.langfuse.com"

    @field_validator("outreach_encryption_key", "sendgrid_api_key", "sendgrid_from_email", "meta_access_token", "meta_phone_number_id", "sentry_dsn", "langfuse_public_key", "langfuse_secret_key", mode="before")
    @classmethod
    def empty_optional(cls, value):
        return None if value == "" else value

    @field_validator("auth_users_endpoint", "account_mcp_url", "transaction_mcp_url", "service_mcp_url", "langfuse_base_url")
    @classmethod
    def trusted_url(cls, value: str) -> str:
        url = urlsplit(value)
        if (not url.hostname or url.username or url.password or url.query or url.fragment
            or (url.scheme != "https" and not (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1", "::1"}))):
            raise ValueError("Endpoint requires HTTPS or loopback HTTP")
        return value.rstrip("/")
