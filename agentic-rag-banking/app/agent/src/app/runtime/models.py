"""Cost routing and content-free LLM observations."""

from contextlib import nullcontext
from typing import Any

from openai import AsyncOpenAI

from app.runtime.cache import SemanticCache, digest
from app.runtime.settings import RuntimeSettings


class Models:
    def __init__(self, client: AsyncOpenAI, settings: RuntimeSettings, cache: SemanticCache | None, langfuse: Any = None) -> None:
        self.client, self.settings, self.cache, self.langfuse = client, settings, cache, langfuse

    async def embed(self, text: str) -> list[float]:
        try:
            result = await self.client.embeddings.create(model=self.settings.embedding_model, input=text, dimensions=1536)
        except Exception:
            raise RuntimeError("EMBEDDING_UNAVAILABLE") from None
        return result.data[0].embedding

    async def complete(self, messages: list[dict], *, small: bool = False, tools: list[dict] | None = None, cache_scope: str | None = None, json_mode: bool = False) -> dict:
        model = self.settings.small_model if small else self.settings.reasoning_model
        parameters: dict = {"model": model, "messages": messages, "temperature": 0, "max_tokens": 1600, "store": False}
        if tools:
            parameters["tools"] = tools
            parameters["parallel_tool_calls"] = False
        if json_mode:
            parameters["response_format"] = {"type": "json_object"}
        # Mutable financial facts and tool execution are never served from the cache.
        scope = f"{cache_scope}:{digest([model, messages[:-1], json_mode])}"
        key = digest(parameters)
        vector = None
        if cache_scope and not tools and self.cache is not None:
            cached = await self.cache.exact(scope, key)
            if cached is not None:
                return cached
            vector = await self.embed(str(messages[-1].get("content", "")))
            cached = await self.cache.similar(scope, vector)
            if cached is not None:
                return cached
        observation = self.langfuse.start_as_current_observation(
            as_type="generation", name="banking-model", model=model,
            version=digest(messages[0] if messages else {}),
        ) if self.langfuse else nullcontext()
        failure = None
        with observation as span:
            try:
                result = await self.client.chat.completions.create(**parameters)
                raw = result.choices[0].message.model_dump(exclude_none=True)
                message = {key: value for key, value in raw.items() if key in {"role", "content", "tool_calls", "refusal"}}
                if span and result.usage:
                    span.update(usage_details={"input": result.usage.prompt_tokens, "output": result.usage.completion_tokens})
            except Exception as error:
                # Do not let an observation context serialize a raw provider exception.
                failure = error
                if span:
                    span.update(level="ERROR", status_message="MODEL_UNAVAILABLE")
        if failure is not None:
            raise RuntimeError("MODEL_UNAVAILABLE") from None
        if cache_scope and not tools and self.cache is not None and vector is not None and not message.get("tool_calls"):
            await self.cache.put(scope, key, vector, message)
        return message
