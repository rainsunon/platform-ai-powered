from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.runtime.models import Models


def gateway():
    client, cache = AsyncMock(), AsyncMock()
    cache.exact.return_value = None
    cache.similar.return_value = None
    client.embeddings.create.return_value = SimpleNamespace(data=[SimpleNamespace(embedding=[1.0, 0.0])])
    client.chat.completions.create.return_value = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(model_dump=lambda **kw: {"role": "assistant", "content": "Reply"}))],
        usage=SimpleNamespace(prompt_tokens=10, completion_tokens=2),
    )
    settings = SimpleNamespace(reasoning_model="gpt-4o", small_model="gpt-4o-mini", embedding_model="text-embedding-3-small")
    return Models(client, settings, cache), client, cache


@pytest.mark.asyncio
async def test_cost_routing_and_embedding_dimensions():
    models, client, cache = gateway()
    await models.complete([{"role": "user", "content": "Draft"}], small=True, cache_scope="owner")
    assert client.chat.completions.create.await_args.kwargs["model"] == "gpt-4o-mini"
    assert client.chat.completions.create.await_args.kwargs["store"] is False
    assert client.embeddings.create.await_args.kwargs == {"model": "text-embedding-3-small", "input": "Draft", "dimensions": 1536}
    await models.complete([{"role": "user", "content": "Balance"}], tools=[{"type": "function"}])
    assert client.chat.completions.create.await_args.kwargs["model"] == "gpt-4o"
    assert client.embeddings.create.await_count == 1
    assert cache.put.await_count == 1


@pytest.mark.asyncio
async def test_exact_cache_hit_avoids_both_embedding_and_model_calls():
    models, client, cache = gateway()
    cache.exact.return_value = {"role": "assistant", "content": "Cached reply"}
    result = await models.complete([{"role": "user", "content": "Draft"}], small=True, cache_scope="owner")
    assert result["content"] == "Cached reply"
    client.embeddings.create.assert_not_awaited()
    client.chat.completions.create.assert_not_awaited()


@pytest.mark.asyncio
async def test_provider_exception_does_not_escape_with_private_details():
    models, client, _ = gateway()
    client.chat.completions.create.side_effect = ValueError("private-provider-detail")
    with pytest.raises(RuntimeError, match="MODEL_UNAVAILABLE") as error:
        await models.complete([{"role": "user", "content": "Draft"}])
    assert "private-provider-detail" not in str(error.value)
