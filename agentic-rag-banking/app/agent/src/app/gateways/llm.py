"""Model routing and per-inference admission for every workflow participant."""

from collections.abc import Awaitable, Callable
import json
from typing import Any

from agent_framework import BaseChatClient, ChatContext, ChatMiddleware

from app.config.settings import Settings
from app.gateways.budget import BudgetLedger
from app.gateways.policy import AgentName, AgentPolicy, GatewayPolicy
from app.observability.costs import CostLedger
from app.observability.model import ModelObservationMiddleware
from app.observability.runtime import observer

Route = tuple[str, str]


class LLMAdmissionMiddleware(ChatMiddleware):
    """Runs for every inference, including tool-result followups and resumed turns."""

    def __init__(
        self,
        agent: AgentName,
        policy: AgentPolicy,
        ledger: BudgetLedger | None,
        *,
        observation: ModelObservationMiddleware | None = None,
    ) -> None:
        self._agent = agent
        self._policy = policy
        self._ledger = ledger
        self._observation = observation or ModelObservationMiddleware(
            agent, pricing=policy.pricing
        )

    async def process(
        self, context: ChatContext, call_next: Callable[[], Awaitable[None]]
    ) -> None:
        options = dict(context.options or {})
        requested = options.get("max_tokens")
        options["max_tokens"] = (
            min(requested, self._policy.max_tokens_per_request)
            if type(requested) is int and requested > 0
            else self._policy.max_tokens_per_request
        )
        # Bound model-bound content and function schemas. Do not persist or log them.
        payload = {
            "messages": [message.to_dict() for message in context.messages],
            "instructions": options.get("instructions"),
            "tools": [
                tool.to_json_schema_spec()
                if hasattr(tool, "to_json_schema_spec")
                else tool
                for tool in options.get("tools") or []
            ],
        }
        try:
            size = len(
                json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
            )
        except (TypeError, ValueError):
            raise ValueError("LLM_GATEWAY_UNSUPPORTED_INPUT") from None
        observer.input_size.record(size, {"banking.agent": self._agent})
        if size > self._policy.max_input_bytes:
            observer.event("model_admission", "input_limit")
            raise ValueError("LLM_GATEWAY_INPUT_LIMIT")
        context.options = options
        if self._policy.monthly_budget is not None:
            if self._ledger is None or self._policy.reservation_usd is None:
                raise RuntimeError("LLM_GATEWAY_BUDGET_UNAVAILABLE")
            # Keep the allocation on cancellation/error: dispatch may already have cost money.
            try:
                await self._ledger.reserve(
                    self._agent,
                    self._policy.monthly_budget,
                    self._policy.reservation_usd,
                )
            except (ValueError, RuntimeError):
                observer.event("model_admission", "allowance_denied")
                raise
        await self._observation.process(context, call_next)


class LLMGateway:
    """Host-scoped configuration, request-scoped SDK clients and durable allowances."""

    def __init__(
        self,
        settings: Settings,
        policy: GatewayPolicy,
        *,
        foundry_factory: Callable[..., BaseChatClient],
        openai_factory: Callable[..., BaseChatClient],
    ) -> None:
        self.settings = settings
        self.policy = policy
        self._foundry_factory = foundry_factory
        self._openai_factory = openai_factory
        self._routes: dict[str, Route] = {}
        self._cost_ledger = (
            CostLedger(settings.AI_COST_DB_PATH) if settings.AI_COST_DB_PATH else None
        )
        self._ledger = None
        if any(item.monthly_budget is not None for item in policy.agents.values()):
            if not settings.GATEWAY_BUDGET_DB_PATH:
                raise ValueError(
                    "GATEWAY_BUDGET_DB_PATH is required when monthly budgets are enabled"
                )
            self._ledger = BudgetLedger(settings.GATEWAY_BUDGET_DB_PATH)

    def route_for(
        self,
        agent: AgentName,
        deployment: str | None,
        name: str,
        *,
        small: bool = False,
    ) -> Route:
        configured = (
            self.settings.CHAT_SMALL_PROVIDER if small else self.settings.CHAT_PROVIDER
        )
        configured = configured or self.settings.CHAT_PROVIDER
        policy = self.policy.for_agent(agent)
        provider = policy.provider or {
            "third_party": "openai",
            "self_hosted": "self-hosted",
        }.get(configured, self.settings.LLM_PROVIDER)
        fallback = self.settings.MODEL_DEPLOYMENT_NAME
        if provider == "self-hosted":
            fallback = (
                self.settings.SELF_HOSTED_CHAT_MODEL
                or (
                    self.settings.CHAT_MODEL_SMALL
                    if small
                    else self.settings.CHAT_MODEL
                )
                or fallback
            )
        elif provider == "openai":
            fallback = (
                (self.settings.CHAT_MODEL_SMALL if small else self.settings.CHAT_MODEL)
                or self.settings.CHAT_MODEL
                or fallback
            )
        model = policy.model or deployment or fallback
        if not model or not model.strip():
            raise RuntimeError(
                f"{name} or MODEL_DEPLOYMENT_NAME must be configured for the Responses host"
            )
        self._routes[agent] = (provider, model)
        return provider, model

    def client_for(
        self, route: Route, project_endpoint: str, credential: Any
    ) -> BaseChatClient:
        provider, model = route
        if provider == "foundry":
            client = self._foundry_factory(
                project_endpoint=project_endpoint, model=model, credential=credential
            )
        else:
            if provider == "self-hosted":
                base_url = self.settings.SELF_HOSTED_LLM_BASE_URL
                api_key = self.settings.SELF_HOSTED_LLM_API_KEY or "self-hosted"
                if not base_url:
                    raise RuntimeError(
                        "SELF_HOSTED_LLM_BASE_URL must be configured for the Responses host"
                    )
            else:
                base_url = (
                    self.settings.THIRD_PARTY_BASE_URL or "https://api.openai.com/v1"
                )
                api_key = self.settings.OPENAI_API_KEY
                if not api_key:
                    raise RuntimeError(
                        "OPENAI_API_KEY must be configured for the Responses host"
                    )
            client = self._openai_factory(
                model=model,
                base_url=base_url,
                api_key=api_key,
                timeout=self.settings.LLM_TIMEOUT_S,
            )
        client.function_invocation_configuration["max_iterations"] = (
            self.settings.AGENT_MAX_ITERATIONS
        )
        return client

    def middleware_for(self, agent: AgentName) -> LLMAdmissionMiddleware:
        policy = self.policy.for_agent(agent)
        provider, model = self._routes.get(agent, ("unknown", "unknown"))
        return LLMAdmissionMiddleware(
            agent,
            policy,
            self._ledger,
            observation=ModelObservationMiddleware(
                agent,
                provider=provider,
                model=model,
                pricing=policy.pricing,
                ledger=self._cost_ledger,
            ),
        )
