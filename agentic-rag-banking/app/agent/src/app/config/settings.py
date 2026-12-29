from typing import Literal

from pydantic import AliasChoices, Field, field_validator
from urllib.parse import urlsplit
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded by Pydantic Settings.

    Sources are listed from highest to lowest priority:
    1. Explicit constructor arguments.
    2. Environment variables.
    3. Configured dotenv files; later files override earlier ones.
    4. Configured secrets-directory files.
    5. Class defaults.

    AGENT_RUNTIME selects local or Foundry execution.
    Dotenv loading follows model_config.env_file.
    """

    # app-level
    APP_NAME: str = "Home Banking Multi-Agent Assistant"
    AGENT_RUNTIME: Literal["local", "foundry"] = Field(default="foundry")

    #Logging and monitoring
    APPLICATIONINSIGHTS_CONNECTION_STRING: str | None = Field(default=None)
    ENABLE_OTEL : bool = Field(default=True)


    # Foundry hosted agent configuration
    FOUNDRY_PROJECT_ENDPOINT: str | None = Field(default=None)
    MODEL_DEPLOYMENT_NAME: str | None = Field(default=None)
    TRIAGE_MODEL_DEPLOYMENT_NAME: str | None = Field(default=None)
    ACCOUNT_MODEL_DEPLOYMENT_NAME: str | None = Field(default=None)
    TRANSACTION_MODEL_DEPLOYMENT_NAME: str | None = Field(default=None)
    SERVICE_MODEL_DEPLOYMENT_NAME: str | None = Field(default=None)
    INTERNAL_IDENTITY_SECRET: str | None = Field(default=None, min_length=32)

    # LLM routing: "foundry" (third-party Foundry endpoint) or "self-hosted"
    # (OpenAI-compatible endpoint inside the bank's perimeter).
    LLM_PROVIDER: Literal["foundry", "self-hosted", "openai"] = Field(default="foundry")
    SELF_HOSTED_LLM_BASE_URL: str | None = Field(default=None, validation_alias=AliasChoices("SELF_HOSTED_LLM_BASE_URL", "SELF_HOSTED_BASE_URL"))
    SELF_HOSTED_LLM_API_KEY: str | None = Field(default=None, repr=False, validation_alias=AliasChoices("SELF_HOSTED_LLM_API_KEY", "SELF_HOSTED_API_KEY"))

    # Compatibility with the supplied new-architecture template. Copy selected
    # keys to the Agent environment; no implicit root dotenv is loaded.
    CHAT_PROVIDER: Literal["third_party", "self_hosted"] | None = None
    CHAT_SMALL_PROVIDER: Literal["third_party", "self_hosted"] | None = None
    CHAT_MODEL: str | None = None
    CHAT_MODEL_SMALL: str | None = None
    SELF_HOSTED_CHAT_MODEL: str | None = None
    THIRD_PARTY_BASE_URL: str | None = None
    OPENAI_API_KEY: str | None = Field(default=None, repr=False)
    LLM_TIMEOUT_S: float = Field(default=30, gt=0, le=300)
    AGENT_MAX_ITERATIONS: int = Field(default=6, ge=1, le=50)
    # Only masking is supported; configuration cannot disable privacy filtering.
    PII_MODE: Literal["mask"] = "mask"

    @field_validator("SELF_HOSTED_LLM_BASE_URL", "THIRD_PARTY_BASE_URL")
    @classmethod
    def validate_model_endpoint(cls, value: str | None) -> str | None:
        if not value:
            return None
        parsed = urlsplit(value)
        if (parsed.scheme not in {"https", "http"} or not parsed.hostname
            or parsed.username or parsed.password or parsed.query or parsed.fragment
            or (parsed.scheme == "http" and parsed.hostname not in {"localhost", "127.0.0.1", "::1"})):
            raise ValueError("Model endpoint requires HTTPS or loopback HTTP without embedded credentials")
        return value

    # Architecture v2: optional credential-free policy and persistent allowance ledger.
    GATEWAY_POLICY_PATH: str | None = Field(default=None, min_length=1)
    GATEWAY_BUDGET_DB_PATH: str | None = Field(default=None, min_length=1)

    # Session memory stays inside the existing owner-partitioned native checkpoints.
    AGENT_MEMORY_ENABLED: bool = True
    AGENT_MEMORY_MAX_ENTRIES: int = Field(default=8, ge=1, le=32)
    AGENT_MEMORY_MAX_CHARS: int = Field(default=4096, ge=256, le=16384)
    AGENT_MEMORY_TTL_SECONDS: int = Field(default=3600, ge=60, le=86400)
    AI_COST_DB_PATH: str | None = Field(default=None, min_length=1)

    #MCP servers
    ACCOUNT_MCP_URL: str | None= Field(validation_alias=AliasChoices("ACCOUNT_MCP_URL", "ACCOUNTS_MCP_URL"), default=None,description="MCP server URL (required)", min_length=1)
    TRANSACTION_MCP_URL: str | None= Field(validation_alias=AliasChoices("TRANSACTION_MCP_URL", "TRANSACTIONS_MCP_URL"), default=None,description="MCP server URL (required)", min_length=1)
    # Optional in local runtime: when unset, ServiceAgent runs without the
    # service tool and explains unavailability from its instructions.
    SERVICE_MCP_URL: str | None= Field(default=None,description="Service MCP server URL (optional)", min_length=1)
    # Opt-in hosted Service Toolbox; default false keeps existing hosted CD unchanged.
    FOUNDRY_SERVICE_TOOLBOX: bool = Field(default=False)

    # Support for User Assigned Managed Identity: empty means system-managed
    AZURE_CLIENT_ID: str | None = Field(default=None)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()