from fastapi.testclient import TestClient

from app.main import app


def test_health_ok(monkeypatch):
    monkeypatch.setattr("app.main.check_db_connection", lambda: (True, None))
    with TestClient(app) as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["service"] == "batimatch-api"


def test_health_degraded_when_db_down(monkeypatch):
    monkeypatch.setattr(
        "app.main.check_db_connection",
        lambda: (False, "connection refused"),
    )
    with TestClient(app) as client:
        response = client.get("/api/health")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"] == "disconnected"
    assert body["detail"] == "connection refused"
