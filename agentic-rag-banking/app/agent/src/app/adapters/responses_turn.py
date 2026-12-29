"""Map one Responses request to a native workflow turn.

User-authored text is redacted by the PII guardrail before it enters the
workflow, so raw PII never becomes model-visible context, a workflow
checkpoint or persisted conversation evidence. Reply items that resume a
pending approval (tool outputs and approval responses) are structured data and
pass through unredacted.
"""

from copy import copy

from agent_framework import Message
from agent_framework.foundry import ResponsesRequest, WorkflowTurn

from app.guardrails.pii import redact_user_text

_REPLY_ITEM_TYPES = frozenset({"mcp_approval_response", "function_call_output"})


def _redacted_input(messages: list[Message]) -> list[Message]:
    redacted: list[Message] = []
    for message in messages:
        contents = []
        changed = False
        for content in message.contents:
            if content.type == "text" and content.text:
                text = redact_user_text(content.text)
                if text != content.text:
                    changed = True
                    redacted_content = copy(content)
                    redacted_content.text = text
                    content = redacted_content
            contents.append(content)
        if changed:
            redacted_message = copy(message)
            redacted_message.contents = contents
            redacted.append(redacted_message)
        else:
            redacted.append(message)
    return redacted


def parse_input(request: ResponsesRequest) -> WorkflowTurn:
    """Resume a pending approval from replies, otherwise start a redacted turn."""
    items = request.get_input_items()
    if items and all(item.get("type") in _REPLY_ITEM_TYPES for item in items):
        return WorkflowTurn(responses=request.get_workflow_responses())
    return WorkflowTurn(input=_redacted_input(request.get_input_messages()))
