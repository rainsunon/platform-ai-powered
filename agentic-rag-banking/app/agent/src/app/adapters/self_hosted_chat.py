"""Self-hosted OpenAI Chat Completions adapter, with bounded timeouts and no retries.

Uses the SDK's native completion client; Responses continuation events are not part
of this transport. Authentication and privacy middleware are shared with Foundry.
"""

from agent_framework_openai import OpenAIChatCompletionClient
from openai import AsyncOpenAI


class WorkflowOpenAIChatClient(OpenAIChatCompletionClient):
    """OpenAI-compatible client matching ``WorkflowFoundryChatClient`` behavior."""

    def __init__(
        self, *, model: str, base_url: str, api_key: str, timeout: float = 30
    ) -> None:
        super().__init__(
            model=model,
            async_client=AsyncOpenAI(
                base_url=base_url,
                api_key=api_key,
                timeout=timeout,
                max_retries=0,
            ),
        )
