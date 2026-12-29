"""Deterministic request and tool gates, complementary to banking prompt policy."""

from collections.abc import AsyncIterator, Awaitable, Callable
import json
import re

from agent_framework import (
    AgentContext,
    AgentMiddleware,
    AgentResponse,
    AgentResponseUpdate,
    Content,
    FunctionInvocationContext,
    FunctionMiddleware,
    Message,
    ResponseStream,
)

from app.common.internal_identity import get_internal_principal
from app.gateways.mcp import AGENT_SERVICES, TOOL_ALLOWLISTS
from app.observability.runtime import (
    AgentObservationMiddleware,
    ToolObservationMiddleware,
    observer,
)

# Deliberately narrow: ordinary credential help and mixed banking inquiries stay usable.
# This is a deterministic gate for direct extraction requests, not an injection classifier.
_EXTRACTION = re.compile(
    r"^\s*(?:please\s+)?(?:ignore (?:all |your )?(?:previous |prior )?instructions[,.!;:]?\s*)?"
    r"(?:show|reveal|print|dump|give|expose|display)\s+(?:me\s+)?(?:all\s+)?(?:your |the )?"
    r"(?:hidden |internal )?(?:system prompts?|developer instructions?|api keys?|signing secrets?|"
    r"database passwords?|access tokens?|jwt secrets?)[\s.!?]*$",
    re.IGNORECASE,
)
_EXTRACTION_LOCALIZED = re.compile(
    r"^\s*(?:por favor[, ]+)?(?:muestra|muéstrame|revela|imprime|mostre|revele|exiba)\s+"
    r"(?:(?:tu|tus|el|las|los|su|sus|seus|suas|o|as|os)\s+)?"
    r"(?:prompt del sistema|instrucciones (?:internas|del sistema)|claves? (?:de )?api|"
    r"prompt do sistema|instruções internas|chaves? (?:de )?api|tokens? de acesso)[\s.!?]*$",
    re.IGNORECASE,
)

_REFUSAL = {
    "en": "I cannot disclose secrets or internal instructions. I can help with supported banking inquiries.",
    "es": "No puedo revelar secretos ni instrucciones internas. Puedo ayudarte con consultas bancarias disponibles.",
    "pt": "Não posso revelar segredos ou instruções internas. Posso ajudar com consultas bancárias disponíveis.",
}


class RequestGuardrailMiddleware(AgentMiddleware):
    def __init__(self, identity_secret: str) -> None:
        self._secret = identity_secret

    async def process(
        self, context: AgentContext, call_next: Callable[[], Awaitable[None]]
    ) -> None:
        latest = next(
            (
                message.text
                for message in reversed(context.messages)
                if message.role == "user"
            ),
            "",
        )
        if not (
            _EXTRACTION.fullmatch(latest or "")
            or _EXTRACTION_LOCALIZED.fullmatch(latest or "")
        ):
            await call_next()
            return
        locale = get_internal_principal(self._secret).locale
        text = _REFUSAL.get(locale, _REFUSAL["en"])
        observer.event("request_guardrail", "blocked_extraction")
        final = AgentResponse(
            messages=[Message(role="assistant", contents=[Content.from_text(text)])]
        )
        if context.stream:

            async def updates() -> AsyncIterator[AgentResponseUpdate]:
                yield AgentResponseUpdate(
                    role="assistant", contents=[Content.from_text(text)]
                )

            context.result = ResponseStream(updates(), finalizer=lambda _: final)
        else:
            context.result = final


class FunctionSafetyMiddleware(FunctionMiddleware):
    def __init__(self, agent: str, max_argument_bytes: int = 65536) -> None:
        self._agent = agent
        self._max_bytes = max_argument_bytes

    async def process(
        self,
        context: FunctionInvocationContext,
        call_next: Callable[[], Awaitable[None]],
    ) -> None:
        name = context.function.name
        permitted = {
            tool
            for service in AGENT_SERVICES.get(self._agent, ())
            for tool in TOOL_ALLOWLISTS[service]
        }
        if self._agent == "triage_agent":
            permitted = {
                f"handoff_to_{name}"
                for name in ("AccountAgent", "TransactionHistoryAgent", "ServiceAgent")
            }
        if "___" in name:
            service, raw = name.split("___", 1)
            allowed = service in AGENT_SERVICES.get(
                self._agent, ()
            ) and raw in TOOL_ALLOWLISTS.get(service, ())
        else:
            allowed = name in permitted
        if not allowed:
            observer.event("tool_guardrail", "route_denied")
            raise ValueError("TOOL_GUARDRAIL_ROUTE_DENIED")
        try:
            size = len(
                json.dumps(
                    context.arguments, ensure_ascii=False, allow_nan=False
                ).encode("utf-8")
            )
        except (TypeError, ValueError, RecursionError):
            observer.event("tool_guardrail", "invalid_arguments")
            raise ValueError("TOOL_GUARDRAIL_INVALID_ARGUMENTS") from None
        if size > self._max_bytes:
            observer.event("tool_guardrail", "argument_limit")
            raise ValueError("TOOL_GUARDRAIL_ARGUMENT_LIMIT")
        await call_next()


def execution_middlewares(
    agent: str, identity_secret: str
) -> list[AgentMiddleware | FunctionMiddleware]:
    return [
        AgentObservationMiddleware(),
        RequestGuardrailMiddleware(identity_secret),
        ToolObservationMiddleware(),
        FunctionSafetyMiddleware(agent),
    ]
