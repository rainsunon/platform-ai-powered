"""Configuration for the Responses BFF."""

from __future__ import annotations

from typing import Literal

from pydantic import Field, field_validator
from urllib.parse import urlsplit
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-backed BFF settings."""

    service_api_endpoint: str = "http://127.0.0.1:8072"

    @field_validator("service_api_endpoint")
    @classmethod
    def trusted_service(cls, value: str) -> str:
        u = urlsplit(value)
        if (
            u.username
            or u.password
            or u.query
            or u.fragment
            or not u.hostname
            or not (
                u.scheme == "https"
                or (
                    u.scheme == "http"
                    and u.hostname in {"localhost", "127.0.0.1", "::1"}
                )
            )
        ):
            raise ValueError("Service API requires HTTPS or loopback")
        return value.rstrip("/")

    app_name: str = "Banking Assistant Responses BFF"
    profile: str = "prod"
    responses_upstream_mode: Literal["local", "foundry"] = "local"
    responses_agent_endpoint: str = "http://127.0.0.1:8088/responses"
    responses_token_scope: str = "https://ai.azure.com/.default"
    jwt_secret_key: str | None = Field(default=None, min_length=32)
    internal_identity_secret: str | None = Field(default=None, min_length=32)
    jwt_issuer: str = "home-banking-api"
    jwt_audience: str = "home-banking-web"
    auth_users_endpoint: str = "https://localhost:8091"
    auth_internal_secret: str | None = None
    azure_client_id: str | None = None
    applicationinsights_connection_string: str | None = None
    allowed_origins: list[str] = ["https://localhost:5170"]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )
