"""Second-layer PII guardrail for model-generated text.

The input side redacts PII before text enters the workflow
(``app.guardrails.pii.redact_user_text`` applied in ``responses_turn``); this
middleware is the output side. It masks recognized personal data and credential
material in assistant text so a guardrail-instruction violation by the model
never reaches the client, telemetry or persisted conversation evidence.

Only ``text`` contents are rewritten. Function calls, function results, consent
requests and structured data pass through untouched: internal tool payloads
(for example a verified ``lookup_product_number``) are authorized business
data, and masking them would break tool contracts.

Assistant text is held until the stream completes, checked as a whole, then
released. Tool and consent protocol events continue streaming. Holding complete
text avoids token-boundary leaks, including long credentials and partial hints.
An interrupted stream never flushes its unverified pending text.
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable, Sequence
from copy import copy

from agent_framework import (
    AgentContext, AgentMiddleware, AgentResponse, AgentResponseUpdate, Content,
    ResponseStream,
)

from app.guardrails.pii import mask_agent_text
from app.observability.runtime import observer


def _observed_mask(text: str) -> str:
    masked = mask_agent_text(text)
    if masked != text:
        observer.event("pii", "model_output_redacted")
    return masked

MAX_ASSISTANT_TEXT = 100_000


class _StreamingTextMasker:
    """Hold each message until its full text can be checked.

    Regex findings cannot safely be classified from arbitrary token prefixes.
    Never release raw prefixes; fail closed on an oversized message.
    """

    def __init__(self) -> None:
        self._pending = ""

    def feed(self, delta: str) -> str:
        if len(self._pending) + len(delta) > MAX_ASSISTANT_TEXT:
            raise ValueError("ASSISTANT_OUTPUT_LIMIT")
        self._pending += delta
        return ""

    def flush(self) -> str:
        pending = self._pending
        self._pending = ""
        return _observed_mask(pending)


def _mask_content(content: Content) -> Content:
    if content.type == "text" and content.text:
        masked = copy(content)
        masked.text = _observed_mask(content.text)
        return masked
    return content


def _mask_response(response: AgentResponse) -> AgentResponse:
    response = copy(response)
    response.messages = [copy(message) for message in response.messages]
    for message in response.messages:
        message.contents = [_mask_content(content) for content in message.contents]
    return response


class PIIOutputGuardrailMiddleware(AgentMiddleware):
    """Mask recognized personal data and credentials in assistant text."""

    async def process(
        self,
        context: AgentContext,
        call_next: Callable[[], Awaitable[None]],
    ) -> None:
        await call_next()
        result = context.result
        if isinstance(result, AgentResponse):
            context.result = _mask_response(result)
        elif isinstance(result, ResponseStream):
            context.result = _guard_stream(result)


def _guard_stream(stream: ResponseStream) -> ResponseStream:
    maskers: dict[str | None, _StreamingTextMasker] = {}
    last_roles: dict[str | None, str] = {}

    async def updates() -> AsyncIterator[AgentResponseUpdate]:
        async for update in stream:
            update = copy(update)
            update.contents = [copy(content) for content in update.contents]
            message_id = update.message_id
            last_roles[message_id] = update.role
            for content in update.contents:
                if content.type == "text" and content.text:
                    masker = maskers.setdefault(message_id, _StreamingTextMasker())
                    content.text = masker.feed(content.text)
            yield update
        # The source stream is exhausted: flush held-back text, masked.
        for message_id, masker in maskers.items():
            pending = masker.flush()
            if pending:
                yield AgentResponseUpdate(
                    role=last_roles.get(message_id) or "assistant",
                    contents=[Content(type="text", text=pending)],
                    message_id=message_id,
                )

    async def finalize(_buffered: Sequence[AgentResponseUpdate]) -> AgentResponse:
        return _mask_response(await stream.get_final_response())

    return ResponseStream(updates(), finalizer=finalize)
