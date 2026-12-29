import json
import httpx
import pytest
from banking_service.bank_gateway import BankGateway, BankUncertain, BankRejected


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(200, json={"status": "completed", "reference": "BANK-123"}),
        httpx.Response(202, json={"status": "accepted", "reference": "BANK-456"}),
        httpx.Response(200, json={"ok": True}),
        httpx.Response(500, text="private-bank-error"),
        httpx.Response(307, headers={"location": "https://foreign.example.test"}),
        httpx.Response(403),
        httpx.Response(409),
    ],
)
async def test_adapter_is_exact_no_retry_and_requires_receipt(
    monkeypatch, isolated_settings, response
):
    captured = []

    def handler(request):
        captured.append(request)
        return response

    real = httpx.AsyncClient
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(handler), **kw),
    )
    gateway = BankGateway()
    args = ("change_address", "customer-1", {"city": "Toronto"}, "action-id")
    if response.status_code == 403:
        with pytest.raises(BankRejected):
            await gateway.execute(*args)
    elif response.status_code in {200, 202} and response.json().get("reference"):
        result = await gateway.execute(*args)
        assert result["status"] == response.json()["status"]
    else:
        with pytest.raises(BankUncertain):
            await gateway.execute(*args)
    assert len(captured) == 1
    req = captured[0]
    assert req.url.path == "/v1/banking/actions"
    assert req.headers["idempotency-key"] == "action-id"
    assert json.loads(req.content) == {
        "operation": "change_address",
        "customer_id": "customer-1",
        "parameters": {"city": "Toronto"},
    }


async def test_foreign_account_denied_before_dispatch(monkeypatch, isolated_settings):
    import banking_service.bank_gateway as module

    class Session:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

    monkeypatch.setattr(module, "create_session", Session)

    def deny(*args):
        raise PermissionError("ACCESS_DENIED")

    monkeypatch.setattr(module, "get_owned_product", deny)
    with pytest.raises(PermissionError):
        await BankGateway().execute(
            "request_statement",
            "customer-1",
            {"product_number": "foreign"},
            "action-id",
        )
