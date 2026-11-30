import uuid
from fastapi import Depends

from app.api.deps import require_admin, require_supplier
from app.main import app
from app.models.chat import Conversation
from app.models.identity import User


def test_register_login_me_refresh_and_logout(client):
    email = f"acheteur_{uuid.uuid4().hex[:8]}@example.ma"

    # Register
    reg = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": "Nadia Benali",
            "city": "Rabat",
        },
    )
    assert reg.status_code == 201
    reg_body = reg.json()
    assert reg_body["user"]["email"] == email
    assert reg_body["user"]["role"] == "buyer"
    access_token = reg_body["access_token"]
    refresh_token = reg_body["refresh_token"]

    # Duplicate register -> 409
    dup = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": "Nadia Benali",
        },
    )
    assert dup.status_code == 409

    # /me requires valid token
    assert client.get("/api/auth/me").status_code == 401
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert me.status_code == 200
    assert me.json()["email"] == email

    # Wrong password -> 401
    bad_login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    # Refresh rotates token and revokes previous token
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert refreshed.status_code == 200
    new_refresh = refreshed.json()["refresh_token"]
    assert new_refresh != refresh_token

    reused = client.post("/api/auth/refresh", json={"refresh_token": refresh_token})
    assert reused.status_code == 401

    # Logout revokes the new refresh token
    out = client.post("/api/auth/logout", json={"refresh_token": new_refresh})
    assert out.status_code == 204
    after_logout = client.post("/api/auth/refresh", json={"refresh_token": new_refresh})
    assert after_logout.status_code == 401


def test_seeded_supplier_login_and_role_guards(client):
    @app.get("/api/test-only/admin-check")
    def _admin_check(user: User = Depends(require_admin)):
        return {"ok": True, "id": str(user.id)}

    @app.get("/api/test-only/supplier-check")
    def _supplier_check(user: User = Depends(require_supplier)):
        return {"ok": True, "id": str(user.id)}

    try:
        supplier_login = client.post(
            "/api/auth/login",
            json={"email": "contact@atlas-materiaux.ma", "password": "BatiMatch2026!"},
        )
        assert supplier_login.status_code == 200
        sup_token = supplier_login.json()["access_token"]

        assert (
            client.get(
                "/api/test-only/supplier-check",
                headers={"Authorization": f"Bearer {sup_token}"},
            ).status_code
            == 200
        )
        assert (
            client.get(
                "/api/test-only/admin-check",
                headers={"Authorization": f"Bearer {sup_token}"},
            ).status_code
            == 403
        )
    finally:
        app.router.routes = [
            r for r in app.router.routes if getattr(r, "path", "") not in {
                "/api/test-only/admin-check",
                "/api/test-only/supplier-check",
            }
        ]


def test_guest_conversations_claimed_on_login(client, db_session):
    guest_res = client.post("/api/auth/guest")
    assert guest_res.status_code == 200
    guest_id = guest_res.json()["guest_session_id"]

    conv = Conversation(
        guest_session_id=guest_id,
        title="500 sacs de ciment à Casablanca",
        context_jsonb={"city": "Casablanca"},
    )
    db_session.add(conv)
    db_session.flush()

    login = client.post(
        "/api/auth/login",
        json={"email": "buyer@batimatch.ma", "password": "BatiMatch2026!"},
        headers={"X-Guest-Session": guest_id},
    )
    assert login.status_code == 200
    body = login.json()
    assert body["claimed_conversations"] == 1

    db_session.refresh(conv)
    assert str(conv.user_id) == body["user"]["id"]
    assert conv.guest_session_id is None


def test_neon_google_auth_exchange_guards_and_passwordless_user(client, monkeypatch, db_session):
    from sqlalchemy import select
    from app.core.config import Settings

    monkeypatch.setattr(
        "app.api.auth.get_settings",
        lambda: Settings(_env_file=None, neon_auth_url="https://neon-auth.example.com/neondb/auth"),
    )

    claims_by_token = {
        "unverified-tok": {
            "sub": "sub-unverified",
            "email": "unverified@example.ma",
            "email_verified": False,
        },
        "new-google-tok": {
            "sub": f"sub-{uuid.uuid4().hex}",
            "email": f"google_{uuid.uuid4().hex[:8]}@example.ma",
            "emailVerified": True,
            "name": "Salma BTP",
        },
        "admin-tok": {
            "sub": "sub-admin-attempt",
            "email": "admin@batimatch.ma",
            "email_verified": True,
            "name": "Admin",
        },
        "buyer-link-tok": {
            "sub": f"sub-buyer-{uuid.uuid4().hex}",
            "email": "buyer@batimatch.ma",
            "email_verified": True,
            "name": "Buyer",
        },
        "buyer-conflict-tok": {
            "sub": f"sub-other-{uuid.uuid4().hex}",
            "email": "buyer@batimatch.ma",
            "email_verified": True,
            "name": "Attacker",
        },
    }
    monkeypatch.setattr("app.api.auth.verify_neon_auth_token", lambda tok: claims_by_token[tok])

    # Unverified Google email rejected
    assert client.post("/api/auth/neon", json={"token": "unverified-tok"}).status_code == 403

    # New verified Google user -> passwordless buyer account
    created = client.post("/api/auth/neon", json={"token": "new-google-tok"})
    assert created.status_code == 200
    body = created.json()
    assert body["user"]["role"] == "buyer"
    assert body["user"]["email_verified"] is True

    created_user = db_session.scalar(select(User).where(User.email == body["user"]["email"]))
    assert created_user is not None
    assert created_user.password_hash is None
    assert created_user.auth_provider == "neon_google"

    # Passwordless account cannot log in with password
    assert (
        client.post(
            "/api/auth/login",
            json={"email": body["user"]["email"], "password": "anything"},
        ).status_code
        == 401
    )

    # Admin accounts cannot sign in via external Google OAuth
    assert client.post("/api/auth/neon", json={"token": "admin-tok"}).status_code == 403

    # Existing buyer links once and rejects conflicting external subject
    assert client.post("/api/auth/neon", json={"token": "buyer-link-tok"}).status_code == 200
    assert client.post("/api/auth/neon", json={"token": "buyer-conflict-tok"}).status_code == 409
