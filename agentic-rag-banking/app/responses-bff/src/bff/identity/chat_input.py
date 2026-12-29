"""Bound browser chat input and reject provider-policy overrides."""
import json
from typing import Any

from fastapi import HTTPException


def validate_chat_payload(payload: dict[str, Any]) -> None:
    def invalid() -> None:
        raise HTTPException(400, detail={"code": "INVALID_REQUEST"})

    if set(payload) - {"input", "stream", "conversation"}:
        invalid()
    if "stream" in payload and type(payload["stream"]) is not bool:
        invalid()
    source = payload.get("input")
    if isinstance(source, str):
        if not source.strip() or len(source) > 100_000:
            invalid()
        return
    if not isinstance(source, list) or not 1 <= len(source) <= 100:
        invalid()
    if len(json.dumps(source, ensure_ascii=False)) > 200_000:
        invalid()
    total = 0
    for item in source:
        if not isinstance(item, dict):
            invalid()
        if item.get("type") in {"mcp_approval_response", "function_call_output"}:
            # Existing host validates correlation to a pending workflow reply.
            continue
        if item.get("role") not in {"user", "assistant"} or set(item) - {"type", "role", "content"}:
            invalid()
        if item.get("type", "message") != "message":
            invalid()
        contents = item.get("content")
        if isinstance(contents, str):
            total += len(contents)
            continue
        if not isinstance(contents, list):
            invalid()
        for content in contents:
            if not isinstance(content, dict) or content.get("type") not in {"input_text", "output_text", "text"} or not isinstance(content.get("text"), str):
                invalid()
            total += len(content["text"])
    if total > 100_000:
        invalid()
