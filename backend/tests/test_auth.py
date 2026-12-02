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


def test_email_verification_otp_flow_and_gating(client, db_session):
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import select
    from app.models.identity import EmailVerificationToken
    from app.services.email import EmailService, get_email_service

    sent: list[dict] = []

    class _FakeEmailService(EmailService):
        def send_verification_otp(self, *, to_email: str, full_name: str, code: str, expires_minutes: int) -> None:
            sent.append(
                {
                    "to_email": to_email,
                    "full_name": full_name,
                    "code": code,
                    "expires_minutes": expires_minutes,
                }
            )

    app.dependency_overrides[get_email_service] = lambda: _FakeEmailService()
    try:
        email = f"otp_{uuid.uuid4().hex[:8]}@example.ma"
        reg = client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "StrongPassword123!",
                "full_name": "Khadija Amrani",
            },
        )
        assert reg.status_code == 201
        body = reg.json()
        assert body["user"]["email_verified"] is False
        token = body["access_token"]
        user_id = uuid.UUID(body["user"]["id"])
        assert len(sent) == 1
        first_code = sent[0]["code"]
        assert len(first_code) == 6 and first_code.isdigit()

        # Allowed to log in and read /me and /api/buyer/rfqs while unverified
        login_res = client.post(
            "/api/auth/login",
            json={"email": email, "password": "StrongPassword123!"},
        )
        assert login_res.status_code == 200
        assert login_res.json()["user"]["email_verified"] is False

        # Gated AI chat endpoints return 403 until verified
        pub_conv_blocked = client.post(
            "/api/public/conversations",
            json={"initial_message": "500 sacs de ciment"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert pub_conv_blocked.status_code == 403

        conv_blocked = client.post(
            "/api/conversations",
            json={},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert conv_blocked.status_code == 403

        existing_conv = Conversation(user_id=user_id, title="Test gate")
        db_session.add(existing_conv)
        db_session.flush()

        chat_blocked = client.post(
            f"/api/conversations/{existing_conv.id}/messages",
            json={"content": "500 sacs de ciment"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert chat_blocked.status_code == 403

        # Wrong OTP increments attempts; after 5 failures token is locked
        wrong_code = "000000" if first_code != "000000" else "999999"
        for _ in range(5):
            bad = client.post(
                "/api/auth/verify-email",
                json={"code": wrong_code},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert bad.status_code == 400

        # Next attempt even with original code fails (invalidated)
        locked = client.post(
            "/api/auth/verify-email",
            json={"code": first_code},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert locked.status_code == 400

        # Cooldown blocks immediate resend -> 429
        cooldown_res = client.post(
            "/api/auth/resend-verification",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert cooldown_res.status_code == 429

        # Backdate token created_at past 30s cooldown and resend
        latest_tok = db_session.scalar(
            select(EmailVerificationToken)
            .where(EmailVerificationToken.user_id == user_id)
            .order_by(EmailVerificationToken.created_at.desc())
        )
        assert latest_tok is not None
        latest_tok.created_at = datetime.now(timezone.utc) - timedelta(seconds=35)
        db_session.flush()

        resend_res = client.post(
            "/api/auth/resend-verification",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resend_res.status_code == 200
        assert resend_res.json()["already_verified"] is False
        assert len(sent) == 2
        second_code = sent[1]["code"]

        # Verify with new code -> 200 and user.email_verified == True
        verified = client.post(
            "/api/auth/verify-email",
            json={"code": second_code},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert verified.status_code == 200
        assert verified.json()["email_verified"] is True

        # Resend when already verified -> already_verified=True without sending email
        resend_after = client.post(
            "/api/auth/resend-verification",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resend_after.status_code == 200
        assert resend_after.json()["already_verified"] is True
        assert len(sent) == 2
    finally:
        app.dependency_overrides.pop(get_email_service, None)


def test_supplier_application_otp_and_quotation_gate(client):
    from app.services.email import EmailService, get_email_service

    sent_codes: list[str] = []

    class _FakeEmailService(EmailService):
        def send_verification_otp(self, *, to_email: str, full_name: str, code: str, expires_minutes: int) -> None:
            sent_codes.append(code)

    app.dependency_overrides[get_email_service] = lambda: _FakeEmailService()
    try:
        email = f"sup_otp_{uuid.uuid4().hex[:8]}@fournisseur.ma"
        res = client.post(
            "/api/public/supplier-applications",
            json={
                "full_name": "Rachid Bennani",
                "email": email,
                "password": "StrongPassword123!",
                "phone": "+212 661 11 22 33",
                "company_name": f"Bennani Matériaux {uuid.uuid4().hex[:4]}",
                "supplier_type": "grossiste",
                "city": "Casablanca",
                "region": "Casablanca-Settat",
            },
        )
        assert res.status_code == 201
        sup_token = res.json()["access_token"]
        assert len(sent_codes) == 1

        # Unverified supplier cannot decline or submit quotations -> 403
        blocked_quote = client.post(
            f"/api/supplier/requests/{uuid.uuid4()}/quotation",
            json={
                "delivery_fee": 0,
                "tax_rate": 20,
                "items": [
                    {
                        "description": "Ciment",
                        "quantity": 10,
                        "unit": "sac",
                        "unit_price": 70,
                    }
                ],
            },
            headers={"Authorization": f"Bearer {sup_token}"},
        )
        assert blocked_quote.status_code == 403

        blocked_decline = client.post(
            f"/api/supplier/requests/{uuid.uuid4()}/decline",
            headers={"Authorization": f"Bearer {sup_token}"},
        )
        assert blocked_decline.status_code == 403

        # Verify OTP -> supplier email verified; gate passes (403 now means invitation not addressed, not unverified)
        verify = client.post(
            "/api/auth/verify-email",
            json={"code": sent_codes[0]},
            headers={"Authorization": f"Bearer {sup_token}"},
        )
        assert verify.status_code == 200
        assert verify.json()["email_verified"] is True

        after_verify = client.post(
            f"/api/supplier/requests/{uuid.uuid4()}/decline",
            headers={"Authorization": f"Bearer {sup_token}"},
        )
        assert after_verify.status_code == 403
        assert "non adressée" in after_verify.json()["detail"] or "Accès refusé" in after_verify.json()["detail"]
    finally:
        app.dependency_overrides.pop(get_email_service, None)


def test_resend_email_service_sends_http_request(monkeypatch):
    import pytest
    from app.services.email import ResendEmailService

    captured: list[dict] = []

    class _FakeResp:
        def __init__(self, status_code: int, text: str = "ok"):
            self.status_code = status_code
            self.text = text

    class _FakeHttpxClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url: str, *, headers: dict, json: dict):
            captured.append({"url": url, "headers": headers, "json": json})
            return _FakeResp(200, '{"id":"email_123"}')

    monkeypatch.setattr("app.services.email.httpx.Client", _FakeHttpxClient)
    svc = ResendEmailService(api_key="re_test_key", from_email="BatiMatch <no-reply@batimatch.ma>")
    svc.send_verification_otp(
        to_email="buyer@example.ma",
        full_name="Youssef <Admin>",
        code="123456",
        expires_minutes=15,
    )
    assert len(captured) == 1
    assert captured[0]["url"] == "https://api.resend.com/emails"
    assert captured[0]["headers"]["Authorization"] == "Bearer re_test_key"
    assert captured[0]["json"]["to"] == ["buyer@example.ma"]
    assert "123456" in captured[0]["json"]["subject"]
    assert "&lt;Admin&gt;" in captured[0]["json"]["html"]

    class _FailHttpxClient(_FakeHttpxClient):
        def post(self, url: str, *, headers: dict, json: dict):
            return _FakeResp(422, "Invalid domain")

    monkeypatch.setattr("app.services.email.httpx.Client", _FailHttpxClient)
    with pytest.raises(RuntimeError):
        svc.send_verification_otp(
            to_email="buyer@example.ma",
            full_name="Youssef",
            code="123456",
            expires_minutes=15,
        )


def test_smtp_email_service_sends_message(monkeypatch):
    import smtplib
    import pytest
    from app.services.email import SmtpEmailService

    events: list[tuple] = []

    class _FakeSMTP:
        def __init__(self, host: str, port: int, timeout: int = 15):
            events.append(("init", host, port))

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            events.append(("ehlo",))

        def starttls(self):
            events.append(("starttls",))

        def login(self, user: str, pwd: str):
            events.append(("login", user, pwd))

        def send_message(self, msg):
            events.append(("send", msg["From"], msg["To"], msg["Subject"]))

    monkeypatch.setattr("app.services.email.smtplib.SMTP", _FakeSMTP)
    svc = SmtpEmailService(
        host="smtp.gmail.com",
        port=587,
        username="app@gmail.com",
        password="app-password",
        from_email="BatiMatch AI <app@gmail.com>",
        use_tls=True,
    )
    svc.send_verification_otp(
        to_email="buyer@example.ma",
        full_name="Youssef",
        code="654321",
        expires_minutes=15,
    )
    assert ("init", "smtp.gmail.com", 587) in events
    assert ("starttls",) in events
    assert ("login", "app@gmail.com", "app-password") in events
    send_ev = [e for e in events if e[0] == "send"][0]
    assert send_ev[1] == "BatiMatch AI <app@gmail.com>"
    assert send_ev[2] == "buyer@example.ma"
    assert "654321" in send_ev[3]

    class _FailSMTP(_FakeSMTP):
        def send_message(self, msg):
            raise smtplib.SMTPAuthenticationError(535, b"Bad credentials")

    monkeypatch.setattr("app.services.email.smtplib.SMTP", _FailSMTP)
    with pytest.raises(RuntimeError):
        svc.send_verification_otp(
            to_email="buyer@example.ma",
            full_name="Youssef",
            code="654321",
            expires_minutes=15,
        )
