"""Fail-closed service adapter settings; no synthetic production fallback."""

from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class ActionSettings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")
    bank_backend: Literal["unconfigured", "http"] = "unconfigured"
    bank_base_url: str = ""
    bank_api_key: str = Field(default="", repr=False)
    bank_timeout_s: float = Field(default=15, ge=1, le=60)
    action_encryption_key: str = Field(default="", repr=False)
    action_fingerprint_key: str = Field(default="", repr=False)
    action_ttl_s: int = Field(default=600, ge=60, le=900)
    # Runtime is always durable; the memory implementation is test-only.
    environment: str = "production"
    action_store: Literal["database"] = "database"

    @field_validator("bank_base_url")
    @classmethod
    def trusted_url(cls, value: str) -> str:
        if not value:
            return value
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
            raise ValueError(
                "Bank adapter requires HTTPS or a loopback development endpoint"
            )
        return value.rstrip("/")


@lru_cache(maxsize=1)
def get_settings() -> ActionSettings:
    return ActionSettings()
