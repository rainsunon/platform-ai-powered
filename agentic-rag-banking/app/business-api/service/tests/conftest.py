import json
from datetime import datetime, timedelta, timezone
import httpx2
import jwt
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock
from banking_shared import jwt_identity
from banking_service import action_store, action_config, bank_gateway


@pytest.fixture
def token_factory():
    def token(**overrides):
        claims = {
            "sub": "user-1",
            "customer_id": "customer-1",
            "identity_version": 1,
            "email": "synthetic@example.test",
            "locale": "en",
            "role": "customer",
            "iss": "home-banking-api",
            "aud": "home-banking-web",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        }
        claims.update(overrides)
        return jwt.encode(
            claims, "synthetic-identity-signing-secret-32-bytes", algorithm="HS256"
        )

    return token


@pytest.fixture
def isolated_settings(monkeypatch):
    settings = action_config.ActionSettings(
        bank_backend="http",
        bank_base_url="https://bank.example.test",
        bank_api_key="synthetic-server-token",
        action_encryption_key=Fernet.generate_key().decode(),
        action_fingerprint_key="synthetic-stable-fingerprint-secret-32-bytes",
    )
    monkeypatch.setattr(action_config, "get_settings", lambda: settings)
    monkeypatch.setattr(action_store, "get_settings", lambda: settings)
    from banking_service import actions

    monkeypatch.setattr(actions, "get_settings", lambda: settings)
    monkeypatch.setattr(bank_gateway, "get_settings", lambda: settings)
    return settings


@pytest.fixture
def verified_client(monkeypatch, token_factory, isolated_settings):
    monkeypatch.setenv("JWT_SECRET_KEY", "synthetic-identity-signing-secret-32-bytes")
    monkeypatch.setenv("AUTH_INTERNAL_SECRET", "synthetic-internal-secret")
    monkeypatch.setenv("JWT_ISSUER", "home-banking-api")
    monkeypatch.setenv("JWT_AUDIENCE", "home-banking-web")

    def introspect(request):
        token = json.loads(request.content)["token"]
        claims = jwt.decode(
            token,
            "synthetic-identity-signing-secret-32-bytes",
            algorithms=["HS256"],
            audience="home-banking-web",
        )
        return httpx2.Response(
            200,
            json={
                key: claims[key] for key in jwt_identity.REQUIRED_CLAIMS if key != "exp"
            },
        )

    monkeypatch.setattr(
        jwt_identity,
        "_auth_client",
        lambda: httpx2.AsyncClient(
            base_url="http://identity", transport=httpx2.MockTransport(introspect)
        ),
    )
    monkeypatch.setattr(action_store, "_store", action_store.ActionStore(memory=True))
    monkeypatch.setattr(bank_gateway.get_gateway(), "authorize", AsyncMock())
    monkeypatch.setattr(
        bank_gateway.get_gateway(),
        "execute",
        AsyncMock(
            return_value={
                "status": "completed",
                "reference": "BANK-123",
                "data_source": "BANK_ADAPTER",
            }
        ),
    )
    from banking_service.main import create_app

    with TestClient(create_app()) as client:
        client.headers["Authorization"] = "Bearer " + token_factory()
        yield client
