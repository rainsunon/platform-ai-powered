"""Every model call sees a minimized copy, including tool-grounded followups."""
import json
from unittest.mock import AsyncMock, MagicMock

from agent_framework import ChatContext, Content, Message
from app.guardrails.model_input import ModelInputPrivacyMiddleware


async def test_tool_results_redacted_without_corrupting_capabilities_or_source() -> None:
    token = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJleGFtcGxlIn0.signature"
    tool = Content.from_function_result("call-1", result={
        "email": "person@example.com", "phone": "555-123-4567",
        "description": "Call person@example.com, card 4111111111111111",
        "previewToken": token, "accountNumber": "100001", "status": "IN_REVIEW",
    })
    original = Message(role="tool", contents=[tool])
    context = ChatContext(client=MagicMock(), messages=[original], options={})
    await ModelInputPrivacyMiddleware().process(context, AsyncMock())
    result = json.loads(context.messages[0].contents[0].result)
    assert result["email"] == "[REDACTED_PERSONAL_DATA]"
    assert result["phone"] == "[REDACTED_PERSONAL_DATA]"
    assert "person@example.com" not in result["description"]
    assert "4111111111111111" not in result["description"]
    assert result["previewToken"] == token
    assert result["accountNumber"] == "100001"
    assert result["status"] == "IN_REVIEW"
    assert json.loads(original.contents[0].result)["email"] == "person@example.com"


async def test_replayed_messages_and_system_text_are_minimized() -> None:
    messages = [Message(role=role, contents=[Content.from_text("person@example.com card 4111111111111111")]) for role in ("user", "assistant", "system")]
    context = ChatContext(client=MagicMock(), messages=messages, options={})
    await ModelInputPrivacyMiddleware().process(context, AsyncMock())
    for message in context.messages:
        assert "person@example.com" not in message.text
        assert "4111111111111111" not in message.text
    assert all("person@example.com" in message.text for message in messages)
