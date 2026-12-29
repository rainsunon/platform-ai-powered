"""PII output guardrail middleware contracts."""

from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, MagicMock

import pytest
from agent_framework import (
    AgentContext, AgentResponse, AgentResponseUpdate, Content, Message, ResponseStream,
)

from app.guardrails.pii_output_middleware import (
    PIIOutputGuardrailMiddleware, _StreamingTextMasker,
)


def _context(stream: bool) -> AgentContext:
    return AgentContext(agent=MagicMock(), messages=[], stream=stream)


async def test_non_stream_response_text_is_masked() -> None:
    context = _context(stream=False)
    context.result = AgentResponse(messages=[Message(
        role="assistant",
        contents=[
            Content(type="text", text="Your card 4111111111111111 was charged USD 12.00."),
            Content.from_function_call("call-1", "getAccountDetails", arguments="{}"),
        ],
    )])

    await PIIOutputGuardrailMiddleware().process(context, AsyncMock())

    message = context.result.messages[0]
    assert message.contents[0].text == "Your card **** **** **** 1111 was charged USD 12.00."
    # Function-call contents pass through untouched.
    assert message.contents[1].name == "getAccountDetails"


async def test_stream_deltas_are_masked_and_pending_text_is_flushed() -> None:
    context = _context(stream=True)
    chunks = ["Your card ", "4111111111111111", " was charged"]
    final = AgentResponse(messages=[Message(
        role="assistant",
        contents=[Content(type="text", text="Your card 4111111111111111 was charged")],
    )])

    async def updates() -> AsyncIterator[AgentResponseUpdate]:
        for chunk in chunks:
            yield AgentResponseUpdate(
                role="assistant", contents=[Content(type="text", text=chunk)], message_id="m1",
            )

    context.result = ResponseStream(updates(), finalizer=lambda _: final)

    await PIIOutputGuardrailMiddleware().process(context, AsyncMock())

    emitted = [update async for update in context.result]
    text = "".join(
        content.text for update in emitted for content in update.contents
        if content.type == "text"
    )
    assert text == "Your card **** **** **** 1111 was charged"
    result = await context.result.get_final_response()
    assert result.text == "Your card **** **** **** 1111 was charged"


async def test_split_card_number_never_leaks_across_stream_deltas() -> None:
    context = _context(stream=True)
    # A PAN split across three deltas must be masked as a whole.
    chunks = ["prefix ", "411111", "111111", "1111 suffix"]
    final = AgentResponse(messages=[Message(
        role="assistant",
        contents=[Content(type="text", text="prefix 4111111111111111 suffix")],
    )])

    async def updates() -> AsyncIterator[AgentResponseUpdate]:
        for chunk in chunks:
            yield AgentResponseUpdate(
                role="assistant", contents=[Content(type="text", text=chunk)], message_id="m1",
            )

    context.result = ResponseStream(updates(), finalizer=lambda _: final)

    await PIIOutputGuardrailMiddleware().process(context, AsyncMock())

    emitted = [update async for update in context.result]
    text = "".join(
        content.text for update in emitted
        for content in update.contents if content.type == "text"
    )
    assert "411111" not in text.replace("****", "")
    assert text == "prefix **** **** **** 1111 suffix"


async def test_plain_prose_streams_without_masking() -> None:
    context = _context(stream=True)
    text = "Your balance is USD 120.00 on account 100001."
    final = AgentResponse(messages=[Message(
        role="assistant", contents=[Content(type="text", text=text)],
    )])

    async def updates() -> AsyncIterator[AgentResponseUpdate]:
        yield AgentResponseUpdate(
            role="assistant", contents=[Content(type="text", text=text)], message_id="m1",
        )

    context.result = ResponseStream(updates(), finalizer=lambda _: final)

    await PIIOutputGuardrailMiddleware().process(context, AsyncMock())

    updates = [update async for update in context.result]
    emitted = "".join(
        content.text for update in updates
        for content in update.contents if content.type == "text"
    )
    assert emitted == text


async def test_non_text_contents_pass_through_untouched() -> None:
    context = _context(stream=False)
    consent = Content.from_oauth_consent_request(
        "https://consent.example/authorize", additional_properties={"server_label": "account"},
    )
    context.result = AgentResponse(messages=[Message(
        role="assistant",
        contents=[
            Content(type="text", text="Number 4111111111111111"),
            Content.from_function_call(
                "call-1", "getCardTransactions",
                arguments='{"product_number":"4111111111111111"}',
            ),
            consent,
        ],
    )])

    await PIIOutputGuardrailMiddleware().process(context, AsyncMock())

    contents = context.result.messages[0].contents
    assert contents[0].text == "Number **** **** **** 1111"
    # Tool arguments keep the full internal lookup key; display masking is
    # enforced on text only.
    assert "4111111111111111" in str(contents[1].arguments)
    assert contents[2].type == "oauth_consent_request"


def test_streaming_masker_holds_complete_text_until_checked() -> None:
    masker = _StreamingTextMasker()
    assert masker.feed("My card is 411111") == ""
    assert masker.feed("1111111111") == ""
    assert masker.feed(" end") == ""
    assert masker.flush() == "My card is **** **** **** 1111 end"
    assert masker.flush() == ""


@pytest.mark.parametrize("sensitive", [
    "4111111111111111", "3782 822463 10005",
    "Bearer " + "a" * 200, "password=" + "a" * 200,
    "api_key=sk-proj-" + "a" * 200,
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJleGFtcGxlIn0." + "a" * 200,
])
def test_every_stream_split_masks_sensitive_values(sensitive: str) -> None:
    from app.guardrails.pii import mask_agent_text
    text = "prefix " + sensitive + " suffix"
    for split in range(len(text) + 1):
        masker = _StreamingTextMasker()
        assert masker.feed(text[:split]) == ""
        assert masker.feed(text[split:]) == ""
        assert masker.flush() == mask_agent_text(text)
    masker = _StreamingTextMasker()
    for char in text:
        assert masker.feed(char) == ""
    assert masker.flush() == mask_agent_text(text)
    assert sensitive not in mask_agent_text(text)


def test_oversized_output_fails_without_releasing_text() -> None:
    from app.guardrails.pii_output_middleware import MAX_ASSISTANT_TEXT
    masker = _StreamingTextMasker()
    assert masker.feed("x" * MAX_ASSISTANT_TEXT) == ""
    with pytest.raises(ValueError, match="ASSISTANT_OUTPUT_LIMIT"):
        masker.feed("x")
