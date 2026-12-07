import asyncio
import io
from decimal import Decimal
from fastapi import HTTPException, UploadFile
import pytest

from app.agent.orchestrator import clean_agent_text
from app.agent.tools import prepare_rfq_draft_tool, search_suppliers_tool
from app.api.files import _read_bounded_upload
from app.api.supplier import calculate_quotation_totals
from app.core.config import DEV_JWT_DEFAULT, Settings
from app.core.database import build_engine_kwargs
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import verify_neon_auth_token, verify_password
from app.schemas.supplier import QuotationLineInput, SubmitQuotationRequest
from app.services.storage import LocalDiskStorage


def test_deterministic_quotation_math_rounding():
    payload = SubmitQuotationRequest(
        items=[
            QuotationLineInput(
                description="Ciment CPJ 45",
                quantity=Decimal("12.345"),
                unit="tonne",
                unit_price=Decimal("78.55"),
            ),
            QuotationLineInput(
                description="Transport palette",
                quantity=Decimal("3"),
                unit="palette",
                unit_price=Decimal("150.333"),
            ),
        ],
        delivery_fee=Decimal("245.50"),
        tax_rate=Decimal("20.00"),
    )
    subtotal_ht, tax_amount, total_ttc, line_totals = calculate_quotation_totals(payload)
    # 12.345 * 78.55 = 969.69975 -> 969.70; 3 * 150.333 = 450.999 -> 451.00
    assert line_totals == [Decimal("969.70"), Decimal("451.00")]
    assert subtotal_ht == Decimal("1420.70")
    # taxable = 1420.70 + 245.50 = 1666.20; 20% = 333.24; TTC = 1999.44
    assert tax_amount == Decimal("333.24")
    assert total_ttc == Decimal("1999.44")


def test_storage_blocks_path_traversal(tmp_path):
    storage = LocalDiskStorage(base_dir=tmp_path, max_bytes=1024)
    with pytest.raises(HTTPException) as exc:
        storage.resolve_path("../../etc/passwd")
    assert exc.value.status_code == 400


def test_rate_limiter_enforces_429_and_security_headers(client):
    limiter = SlidingWindowRateLimiter()
    limiter.check("login:1.2.3.4", max_requests=2, window_seconds=60)
    limiter.check("login:1.2.3.4", max_requests=2, window_seconds=60)
    with pytest.raises(HTTPException) as exc:
        limiter.check("login:1.2.3.4", max_requests=2, window_seconds=60)
    assert exc.value.status_code == 429

    res = client.get("/api/public/categories")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"


def test_agent_never_fabricates_unconfirmed_prices_or_empty_rfq_suppliers(db_session):
    res, _ = search_suppliers_tool(
        db_session,
        {"query": "Béton B25", "city": "Marrakech"},
    )
    assert res["count"] >= 1
    for sup in res["suppliers"]:
        for prod in sup["matching_products"]:
            if not prod["price_confirmed"]:
                assert prod["unit_price"] is None

    draft_res, _ = prepare_rfq_draft_tool(
        db_session,
        {"city": "Casablanca", "materials": [{"name": "Ciment", "quantity": 100, "unit": "sac"}]},
        {"supplier_ids": []},
    )
    assert draft_res["ready"] is False


def test_clean_agent_text_removes_markdown_dashes_slashes_and_emojis():
    raw = "## Résumé 🏗️\n- **Atlas Matériaux** : CPJ 45 / Casablanca ✅\n* Livraison disponible."
    cleaned = clean_agent_text(raw)
    assert "**" not in cleaned
    assert "##" not in cleaned
    assert "✅" not in cleaned
    assert "🏗️" not in cleaned
    assert " / " not in cleaned
    assert not cleaned.startswith("-")


def test_bounded_upload_rejects_oversize_early():
    async def _run():
        upload = UploadFile(filename="big.bin", file=io.BytesIO(b"A" * 128))
        with pytest.raises(HTTPException) as exc:
            await _read_bounded_upload(upload, max_bytes=64)
        assert exc.value.status_code == 413

        ok_upload = UploadFile(filename="ok.bin", file=io.BytesIO(b"A" * 64))
        assert len(await _read_bounded_upload(ok_upload, max_bytes=64)) == 64

    asyncio.run(_run())


def test_neon_engine_kwargs_and_production_settings_validation():
    from sqlalchemy.pool import NullPool

    pooled = build_engine_kwargs(
        "postgresql+psycopg://user:pass@ep-cool-123-pooler.eu-central-1.aws.neon.tech/db?sslmode=require"
    )
    assert pooled["connect_args"]["prepare_threshold"] is None
    assert pooled["connect_args"]["connect_timeout"] == 10
    assert pooled["poolclass"] is NullPool
    assert "pool_size" not in pooled

    direct = build_engine_kwargs(
        "postgresql+psycopg://user:pass@ep-cool-123.eu-central-1.aws.neon.tech/db?sslmode=require"
    )
    assert "prepare_threshold" not in direct["connect_args"]
    assert direct["pool_size"] == 5
    assert direct["pool_recycle"] == 300

    with pytest.raises(ValueError):
        Settings(
            _env_file=None,
            environment="production",
            jwt_secret=DEV_JWT_DEFAULT,
            cookie_secure=True,
            frontend_url="https://batimatch.ma",
        )

    valid_prod = Settings(
        _env_file=None,
        environment="production",
        jwt_secret="x" * 40,
        cookie_secure=True,
        frontend_url="https://batimatch.ma",
        storage_backend="r2",
        r2_endpoint_url="https://acct.r2.cloudflarestorage.com",
        r2_access_key_id="key",
        r2_secret_access_key="secret",
        r2_public_bucket="batimatch-public",
        r2_private_bucket="batimatch-private",
        r2_public_base_url="https://media.batimatch.ma",
    )
    assert valid_prod.environment == "production"


def test_verify_password_rejects_none_and_neon_jwt_eddsa_verification(monkeypatch):
    from datetime import datetime, timedelta, timezone
    from types import SimpleNamespace
    import jwt
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    assert verify_password("any-password", None) is False

    private_key = Ed25519PrivateKey.generate()
    public_key = private_key.public_key()
    neon_url = "https://ep-test.neonauth.us-east-1.aws.neon.tech/neondb/auth"

    class _FakeJWKS:
        def get_signing_key_from_jwt(self, _token: str):
            return SimpleNamespace(key=public_key)

    monkeypatch.setattr("app.core.security.get_settings", lambda: Settings(_env_file=None, neon_auth_url=neon_url))
    monkeypatch.setattr("app.core.security._get_neon_jwks_client", lambda _url: _FakeJWKS())

    now = datetime.now(timezone.utc)
    good_token = jwt.encode(
        {
            "sub": "neon-user-123",
            "email": "google@example.ma",
            "email_verified": True,
            "name": "Sara",
            "iss": neon_url,
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        private_key,
        algorithm="EdDSA",
    )
    claims = verify_neon_auth_token(good_token)
    assert claims["sub"] == "neon-user-123"
    assert claims["email"] == "google@example.ma"

    bad_iss_token = jwt.encode(
        {
            "sub": "neon-user-123",
            "email": "google@example.ma",
            "iss": "https://evil.example.com/auth",
            "exp": now + timedelta(minutes=5),
        },
        private_key,
        algorithm="EdDSA",
    )
    with pytest.raises(jwt.InvalidIssuerError):
        verify_neon_auth_token(bad_iss_token)
