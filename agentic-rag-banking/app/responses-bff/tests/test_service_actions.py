from uuid import uuid4
import httpx
import pytest
from asgi_lifespan import LifespanManager
from bff.main import create_app
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "service_test_auth", Path(__file__).with_name("test_auth.py")
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
settings, profile, token = module.settings, module.profile, module.token


@pytest.mark.parametrize("role", ["customer", "operator", "admin"])
async def test_service_facade_current_identity_and_fixed_route(role):
    user = profile(role)
    requests = []
    checks = []

    def auth(req):
        checks.append(req)
        return httpx.Response(200, json=user)

    def service(req):
        requests.append(req)
        return httpx.Response(200, json=[])

    app = create_app(
        settings(),
        transport=httpx.MockTransport(service),
        auth_transport=httpx.MockTransport(auth),
    )
    async with (
        LifespanManager(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://bff"
        ) as client,
    ):
        result = await client.get(
            "/service-actions", headers={"Authorization": "Bearer " + token(user)}
        )
        assert result.status_code == (200 if role == "customer" else 403)
        assert result.headers["cache-control"] == "no-store"
        assert len(checks) == 1
        assert len(requests) == (1 if role == "customer" else 0)
        if requests:
            assert str(requests[0].url) == "http://127.0.0.1:8072/api/actions"
            assert requests[0].headers["authorization"] == "Bearer " + token(user)


async def test_service_facade_never_retries_mutation_or_exposes_upstream_error():
    user = profile()
    requests = []

    def service(req):
        requests.append(req)
        raise httpx.ReadTimeout("private-error")

    app = create_app(
        settings(),
        transport=httpx.MockTransport(service),
        auth_transport=httpx.MockTransport(lambda req: httpx.Response(200, json=user)),
    )
    async with (
        LifespanManager(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://bff"
        ) as client,
    ):
        result = await client.post(
            f"/service-actions/{uuid4()}/decision",
            json={"approve": True},
            headers={"Authorization": "Bearer " + token(user)},
        )
    assert result.status_code == 503 and len(requests) == 1
    assert "private-error" not in result.text


async def test_revocation_blocks_service_dispatch_on_every_call():
    user = profile()
    checks = []
    dispatches = []

    def auth(req):
        checks.append(req)
        return (
            httpx.Response(200, json=user) if len(checks) == 1 else httpx.Response(401)
        )

    def service(req):
        dispatches.append(req)
        return httpx.Response(200, json=[])

    app = create_app(
        settings(),
        transport=httpx.MockTransport(service),
        auth_transport=httpx.MockTransport(auth),
    )
    async with (
        LifespanManager(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://bff"
        ) as client,
    ):
        headers = {"Authorization": "Bearer " + token(user)}
        assert (
            await client.get("/service-actions", headers=headers)
        ).status_code == 200
        assert (
            await client.get("/service-actions", headers=headers)
        ).status_code == 401
    assert len(checks) == 2 and len(dispatches) == 1


def test_current_identity_partitions_history_and_platform_sessions():
    from bff.identity.models import AuthenticatedUser
    from bff.identity.internal_identity import (
        conversation_scope,
        create_platform_user_id,
    )
    from bff.identity.conversation import _response_token, _previous_response
    from fastapi import HTTPException

    user = AuthenticatedUser.model_validate(profile())
    revised = user.model_copy(update={"identity_version": 2})
    moved = user.model_copy(update={"customer_id": "other-customer"})
    for changed in (revised, moved):
        assert conversation_scope(user) != conversation_scope(changed)
        assert create_platform_user_id(
            user, "synthetic-secret"
        ) != create_platform_user_id(changed, "synthetic-secret")
        continuation = _response_token(
            "response-1", conversation_scope(user), settings()
        )
        with pytest.raises(HTTPException):
            _previous_response(continuation, conversation_scope(changed), settings())
