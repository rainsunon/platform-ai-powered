"""PII input redaction contracts for the Responses entry point."""

from collections.abc import AsyncIterator
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from agent_framework import (
    Agent, ChatResponse, ChatResponseUpdate, Content, Message, ResponseStream, Workflow,
)
from agent_framework.foundry import FoundryChatClient, ResponsesRequest, ResponsesWorkflowHostServer
from agent_framework.orchestrations import HandoffBuilder
from starlette.testclient import TestClient

from app.adapters.checkpointed_handoff import CheckpointedHandoffBuilder
from app.adapters.no_history_provider import NoHistoryProvider
from app.adapters.responses_turn import parse_input
from app.agents.azure_chat.hosted_workflow import _has_completed_agent_response


def _request(items: list[dict[str, Any]], messages: list[Message]) -> MagicMock:
    request = MagicMock(spec=ResponsesRequest)
    request.get_input_items.return_value = items
    request.get_input_messages.return_value = messages
    return request


def test_user_text_is_redacted_before_the_workflow_runs() -> None:
    request = _request(
        [], [Message(role="user", contents=[Content(type="text", text=(
            "My card 4111111111111111 and email jane@bank.com were charged"
        ))])],
    )

    turn = parse_input(request)

    text = "".join(
        content.text for message in turn.input for content in message.contents
    )
    assert "4111111111111111" not in text
    assert "jane@bank.com" not in text
    assert "**** **** **** 1111" in text
    assert "[REDACTED_EMAIL]" in text


def test_redaction_preserves_business_identifiers() -> None:
    original = (
        "No reconozco el cargo de $120.00 en Mercado Azul de la cuenta 100001; "
        "quiero reportarlo."
    )
    request = _request(
        [], [Message(role="user", contents=[Content(type="text", text=original)])],
    )

    turn = parse_input(request)

    text = "".join(
        content.text for message in turn.input for content in message.contents
    )
    assert text == original


def test_reply_items_resume_pending_approval_unredacted() -> None:
    request = _request(
        [{"type": "mcp_approval_response", "id": "reply-1"}], [],
    )
    request.get_workflow_responses.return_value = {"reply-1": MagicMock(name="reply")}

    turn = parse_input(request)

    assert turn.responses == request.get_workflow_responses.return_value


def test_original_message_objects_are_not_mutated() -> None:
    text = "card 4111111111111111"
    message = Message(role="user", contents=[Content(type="text", text=text)])

    turn = parse_input(_request([], [message]))

    assert message.contents[0].text == text
    redacted = turn.input[0].contents[0].text
    assert redacted == "card **** **** **** 1111"


def test_native_host_redacts_user_text_before_the_model_sees_it() -> None:
    """The redaction layer sits between the API boundary and the coordinator."""
    seen_texts: list[str] = []

    def model_response(_client: Any, *args: Any, **kwargs: Any) -> ResponseStream:
        texts = [message.text for message in kwargs["messages"]]
        seen_texts.extend(texts)

        async def updates() -> AsyncIterator[ChatResponseUpdate]:
            yield ChatResponseUpdate(
                role="assistant",
                contents=[Content.from_text("Your card ending 1111 is confirmed.")],
            )

        return ResponseStream(updates(), finalizer=ChatResponse.from_updates)

    def create_workflow(_request: ResponsesRequest) -> Workflow:
        client = FoundryChatClient(
            project_endpoint="https://example.services.ai.azure.com/api/projects/test",
            model="test-model", credential=MagicMock(),
        )
        triage = Agent(
            client=client, name="triage_agent", instructions="Route requests",
            context_providers=[NoHistoryProvider()],
            require_per_service_call_history_persistence=True,
        )
        return CheckpointedHandoffBuilder(
            participants=[triage],
            termination_condition=_has_completed_agent_response,
        ).with_start_agent(triage).build()

    server = ResponsesWorkflowHostServer(workflow=create_workflow, parse_input=parse_input)

    with patch.object(FoundryChatClient, "_inner_get_response", model_response), TestClient(server) as http:
        reply = http.post("/responses", json={
            "model": "test-model",
            "input": "Check card 4111111111111111, email jane@bank.com, phone +1 555 123 4567",
            "store": True, "agent_session_id": "local-session",
        })
        assert reply.status_code == 200, reply.text

    assert any("4111111111111111" not in text for text in seen_texts)
    joined = " ".join(seen_texts)
    assert "4111111111111111" not in joined
    assert "jane@bank.com" not in joined
    assert "+1 555 123 4567" not in joined
    assert "**** **** **** 1111" in joined
    assert "[REDACTED_EMAIL]" in joined
    assert "[REDACTED_PHONE]" in joined
