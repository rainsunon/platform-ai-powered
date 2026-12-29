from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from banking_service.action_store import get_action_store
from banking_service.bank_gateway import BankUncertain, get_gateway


def intent(operation="change_address", key=None):
    return {
        "operation": operation,
        "parameters": {
            "street": "123 Private Street",
            "city": "Toronto",
            "postal_code": "M1M 1M1",
            "country": "CA",
        },
        "idempotency_key": str(key or uuid4()),
    }


def preview(client):
    result = client.post("/api/actions/preview", json=intent())
    assert result.status_code == 200, result.text
    assert "Private Street" not in result.text
    return result.json()["action_id"]


def test_preview_never_dispatches_and_approval_is_once(verified_client, monkeypatch):
    gateway = get_gateway()
    execute = AsyncMock(
        return_value={
            "status": "completed",
            "reference": "BANK-REFERENCE",
            "data_source": "BANK_ADAPTER",
        }
    )
    monkeypatch.setattr(gateway, "execute", execute)
    action_id = preview(verified_client)
    execute.assert_not_awaited()
    result = verified_client.post(
        f"/api/actions/{action_id}/decision", json={"approve": True}
    )
    assert result.json()["status"] == "COMPLETED"
    duplicate = verified_client.post(
        f"/api/actions/{action_id}/decision", json={"approve": True}
    )
    assert duplicate.json()["status"] == "COMPLETED"
    execute.assert_awaited_once()
    history = verified_client.get(f"/api/actions/{action_id}/events").json()
    assert [event["status"] for event in history] == [
        "AWAITING_CONSENT",
        "EXECUTING",
        "COMPLETED",
    ]
    assert "Private Street" not in str(get_action_store()._rows)


def test_decline_never_dispatches(verified_client, monkeypatch):
    execute = AsyncMock()
    monkeypatch.setattr(get_gateway(), "execute", execute)
    action_id = preview(verified_client)
    result = verified_client.post(
        f"/api/actions/{action_id}/decision", json={"approve": False}
    )
    assert result.json()["status"] == "DECLINED"
    verified_client.post(f"/api/actions/{action_id}/decision", json={"approve": True})
    execute.assert_not_awaited()


def test_timeout_is_uncertain_and_never_replayed(verified_client, monkeypatch):
    execute = AsyncMock(side_effect=BankUncertain("private-upstream-error"))
    monkeypatch.setattr(get_gateway(), "execute", execute)
    action_id = preview(verified_client)
    first = verified_client.post(
        f"/api/actions/{action_id}/decision", json={"approve": True}
    )
    assert first.json()["status"] == "UNCERTAIN"
    assert "private-upstream-error" not in first.text
    verified_client.post(f"/api/actions/{action_id}/decision", json={"approve": True})
    execute.assert_awaited_once()


def test_cross_user_actions_are_not_visible(verified_client, token_factory):
    action_id = preview(verified_client)
    foreign = {
        "Authorization": "Bearer " + token_factory(sub="user-2", customer_id="cust-002")
    }
    assert (
        verified_client.get(f"/api/actions/{action_id}", headers=foreign).status_code
        == 403
    )
    assert (
        verified_client.get(f"/api/actions/{uuid4()}", headers=foreign).status_code
        == 403
    )
    assert (
        verified_client.post(
            f"/api/actions/{action_id}/decision",
            headers=foreign,
            json={"approve": True},
        ).status_code
        == 403
    )


def test_preview_idempotency_binds_exact_payload(verified_client):
    request = intent()
    first = verified_client.post("/api/actions/preview", json=request)
    second = verified_client.post("/api/actions/preview", json=request)
    assert first.json()["action_id"] == second.json()["action_id"]
    request["parameters"]["city"] = "Another city"
    assert verified_client.post("/api/actions/preview", json=request).status_code == 409


def test_expired_consent_never_dispatches(verified_client, monkeypatch):
    action_id = preview(verified_client)
    get_action_store()._rows[action_id]["expires_at"] = datetime.now(UTC) - timedelta(
        seconds=1
    )
    execute = AsyncMock()
    monkeypatch.setattr(get_gateway(), "execute", execute)
    result = verified_client.post(
        f"/api/actions/{action_id}/decision", json={"approve": True}
    )
    assert result.json()["status"] == "EXPIRED"
    execute.assert_not_awaited()


@pytest.mark.parametrize(
    "operation,parameters",
    [
        ("request_statement", {"product_number": "ACC-1001", "month": "2026-12"}),
        ("request_cheque_book", {"product_number": "ACC-1001", "quantity": 25}),
        ("update_kyc", {"verification_reference": "KYC-reference-123"}),
    ],
)
def test_every_diagram_operation_has_consented_bank_flow(
    verified_client, operation, parameters
):
    row = verified_client.post(
        "/api/actions/preview",
        json={
            "operation": operation,
            "parameters": parameters,
            "idempotency_key": str(uuid4()),
        },
    )
    assert row.status_code == 200, row.text
    result = verified_client.post(
        f"/api/actions/{row.json()['action_id']}/decision", json={"approve": True}
    )
    assert result.json()["status"] == "COMPLETED"
    assert result.json()["data_source"] == "BANK_ADAPTER"


def test_uncertain_intent_is_recovered_even_with_a_new_retry_key(
    verified_client, monkeypatch
):
    execute = AsyncMock(side_effect=BankUncertain("private-upstream-error"))
    monkeypatch.setattr(get_gateway(), "execute", execute)
    first = verified_client.post("/api/actions/preview", json=intent()).json()
    verified_client.post(
        f"/api/actions/{first['action_id']}/decision", json={"approve": True}
    )
    recovered = verified_client.post("/api/actions/preview", json=intent()).json()
    assert recovered["action_id"] == first["action_id"]
    assert recovered["status"] == "UNCERTAIN"
    verified_client.post(
        f"/api/actions/{recovered['action_id']}/decision", json={"approve": True}
    )
    execute.assert_awaited_once()


def test_recent_actions_are_owned_and_never_return_form_payloads(
    verified_client, token_factory
):
    action_id = preview(verified_client)
    owned = verified_client.get("/api/actions")
    assert owned.status_code == 200 and owned.json()[0]["action_id"] == action_id
    assert "Private Street" not in owned.text
    foreign = verified_client.get(
        "/api/actions",
        headers={
            "Authorization": "Bearer "
            + token_factory(sub="user-2", customer_id="cust-002")
        },
    )
    assert foreign.json() == []


def test_identity_revision_cannot_approve_old_preview(verified_client, token_factory):
    action_id = preview(verified_client)
    current = {"Authorization": "Bearer " + token_factory(identity_version=2)}
    assert (
        verified_client.post(
            f"/api/actions/{action_id}/decision",
            headers=current,
            json={"approve": True},
        ).status_code
        == 409
    )
    recovered = verified_client.post(
        "/api/actions/preview", headers=current, json=intent()
    ).json()
    assert recovered["action_id"] == action_id
    assert (
        verified_client.post(
            f"/api/actions/{action_id}/decision",
            headers=current,
            json={"approve": False},
        ).json()["status"]
        == "DECLINED"
    )


def test_validation_does_not_echo_private_payload(verified_client):
    request = intent()
    request["parameters"]["private_extra"] = "SECRET-PRIVATE-PAYLOAD"
    response = verified_client.post("/api/actions/preview", json=request)
    assert response.status_code == 422
    assert "SECRET-PRIVATE-PAYLOAD" not in response.text
    assert response.headers["cache-control"] == "no-store"


def test_missing_identity_cannot_access_any_action(verified_client):
    verified_client.headers.pop("Authorization")
    assert verified_client.get("/api/actions").status_code == 401


def test_boolean_approval_is_strict(verified_client):
    action_id = preview(verified_client)
    assert (
        verified_client.post(
            f"/api/actions/{action_id}/decision", json={"approve": "true"}
        ).status_code
        == 422
    )


def test_recent_access_discards_expired_private_previews(verified_client):
    action_id = preview(verified_client)
    row = get_action_store()._rows[action_id]
    row["expires_at"] = datetime.now(UTC) - timedelta(seconds=1)
    response = verified_client.get("/api/actions")
    assert response.json()[0]["status"] == "EXPIRED"
    assert row["encrypted_payload"] == ""
    assert (
        verified_client.post("/api/actions/preview", json=intent()).json()["action_id"]
        != action_id
    )
