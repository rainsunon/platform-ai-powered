"""API smoke tests with a stubbed graph (no LLM/DB required)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app


def test_health():
    app = create_app()
    client = TestClient(app)
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_query_schema_validation():
    app = create_app()
    client = TestClient(app)
    response = client.post("/api/v1/query", json={"question": "ab"})
    assert response.status_code == 422


def test_feedback():
    app = create_app()
    client = TestClient(app)
    response = client.post(
        "/api/v1/feedback", json={"trace_id": "t-1", "rating": "up"}
    )
    assert response.status_code == 200
    assert response.json()["status"] == "recorded"
