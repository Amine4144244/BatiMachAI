import asyncio
import io
from decimal import Decimal
from fastapi import HTTPException, UploadFile
import pytest

from app.agent.orchestrator import clean_agent_text
from app.agent.tools import prepare_rfq_draft_tool, search_suppliers_tool
from app.api.files import _read_bounded_upload
from app.api.supplier import calculate_quotation_totals
from app.core.rate_limit import SlidingWindowRateLimiter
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
