"""Validated, credential-free per-agent gateway policy."""

from decimal import Decimal
from pathlib import Path
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
import yaml

AgentName = Literal[
    "triage_agent", "AccountAgent", "TransactionHistoryAgent", "ServiceAgent"
]


class ModelPricing(BaseModel):
    """Owner-configured USD rates; no external price lookup or guessed defaults."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    version: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    input_usd_per_million: Decimal = Field(ge=0, le=1000000, decimal_places=6)
    output_usd_per_million: Decimal = Field(ge=0, le=1000000, decimal_places=6)
    cached_input_usd_per_million: Decimal | None = Field(
        default=None, ge=0, le=1000000, decimal_places=6
    )
    cache_write_usd_per_million: Decimal | None = Field(
        default=None, ge=0, le=1000000, decimal_places=6
    )


class AgentPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    pricing: ModelPricing | None = None
    provider: Literal["foundry", "openai", "self-hosted"] | None = None
    model: str | None = Field(default=None, min_length=1)
    max_tokens_per_request: int = Field(default=8000, ge=1, le=128000, strict=True)
    max_input_bytes: int = Field(default=256000, ge=1, le=4000000, strict=True)
    monthly_budget: Decimal | None = Field(
        default=None, ge=0, le=1000000000000, decimal_places=6
    )
    reservation_usd: Decimal | None = Field(
        default=None, gt=0, le=1000000000000, decimal_places=6
    )

    @model_validator(mode="after")
    def validate_allowance(self) -> Self:
        if (self.monthly_budget is None) != (self.reservation_usd is None):
            raise ValueError(
                "monthly_budget and reservation_usd must be configured together"
            )
        return self


class GatewayPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    version: Literal[2] = 2
    agents: dict[AgentName, AgentPolicy] = Field(default_factory=dict)

    def for_agent(self, agent: AgentName) -> AgentPolicy:
        return self.agents.get(agent, AgentPolicy())


class _UniqueKeyLoader(yaml.SafeLoader):
    """Reject duplicate policies rather than silently overriding a limit."""


def _unique_mapping(loader: _UniqueKeyLoader, node: yaml.MappingNode) -> dict:
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node)
        if key in result:
            raise ValueError("Duplicate gateway policy key")
        result[key] = loader.construct_object(value_node)
    return result


_UniqueKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _unique_mapping
)


def load_policy(path: str | None) -> GatewayPolicy:
    """No custom path means validated built-in limits; invalid custom files fail closed."""
    if path is None:
        return GatewayPolicy()
    try:
        with Path(path).open("rb") as source:
            content = source.read(65537)
        if len(content) > 65536:
            raise ValueError("Gateway policy exceeds 64 KiB")
        return GatewayPolicy.model_validate(yaml.load(content, Loader=_UniqueKeyLoader))
    except (OSError, ValueError, TypeError, yaml.YAMLError):
        raise ValueError("GATEWAY_POLICY_INVALID") from None
