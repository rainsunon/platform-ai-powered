import httpx
from openai import AsyncOpenAI
from app.adapters.self_hosted_chat import WorkflowOpenAIChatClient


async def test_self_hosted_calls_chat_completions_without_responses_or_retries():
    import json

    captured = []

    def handler(request):
        captured.append(request)
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-synthetic",
                "object": "chat.completion",
                "created": 1,
                "model": "local-model",
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": "Safe reply"},
                        "finish_reason": "stop",
                    }
                ],
            },
        )

    client = WorkflowOpenAIChatClient(
        model="local-model", base_url="http://localhost:11434/v1", api_key="synthetic"
    )
    client.client = AsyncOpenAI(
        base_url="http://localhost:11434/v1",
        api_key="synthetic",
        max_retries=0,
        http_client=httpx.AsyncClient(transport=httpx.MockTransport(handler)),
    )
    response = await client.get_response("Hello")
    assert response.text == "Safe reply"
    assert len(captured) == 1 and captured[0].url.path == "/v1/chat/completions"
    assert json.loads(captured[0].content)["model"] == "local-model"
    await client.client.close()
