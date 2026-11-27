import uuid
from decimal import Decimal
from sqlalchemy import select

from app.models.catalogue import Supplier


def _login(client, email: str, password: str = "BatiMatch2026!") -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_supplier_role_and_tenant_isolation(client, db_session):
    buyer_token = _login(client, "buyer@batimatch.ma")
    atlas_token = _login(client, "contact@atlas-materiaux.ma")
    maghreb_token = _login(client, "ventes@maghreb-acier.ma")

    # Buyer cannot access /api/supplier/overview -> 403
    assert (
        client.get(
            "/api/supplier/overview",
            headers={"Authorization": f"Bearer {buyer_token}"},
        ).status_code
        == 403
    )

    # Atlas creates a product
    created_prod = client.post(
        "/api/supplier/products",
        headers={"Authorization": f"Bearer {atlas_token}"},
        json={
            "category_slug": "ciment-beton",
            "name": "Mortier colle spécial BatiTest",
            "unit": "sac 25 kg",
            "min_order_qty": 20,
            "price_confirmed": True,
            "unit_price": 55.5,
            "availability_status": "in_stock",
            "specifications": {"classe": "C2"},
        },
    )
    assert created_prod.status_code == 201
    prod_id = created_prod.json()["id"]

    # Maghreb Acier cannot modify or delete Atlas's product -> 404
    assert (
        client.delete(
            f"/api/supplier/products/{prod_id}",
            headers={"Authorization": f"Bearer {maghreb_token}"},
        ).status_code
        == 404
    )

    # Buyer sends RFQ ONLY to Atlas
    atlas = db_session.scalar(select(Supplier).where(Supplier.slug == "atlas-materiaux-casablanca"))
    rfq = client.post(
        "/api/rfqs",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "title": "Test isolation fournisseur",
            "delivery_city": "Casablanca",
            "items": [{"product_name": "Ciment CPJ 45", "quantity": 100, "unit": "sac 50 kg"}],
            "supplier_ids": [str(atlas.id)],
        },
    )
    assert rfq.status_code == 201
    rfq_id = rfq.json()["id"]
    rfq_item_id = rfq.json()["items"][0]["id"]

    # Maghreb Acier was NOT invited -> 403
    assert (
        client.get(
            f"/api/supplier/requests/{rfq_id}",
            headers={"Authorization": f"Bearer {maghreb_token}"},
        ).status_code
        == 403
    )

    # Atlas views RFQ (transitions pending -> viewed) & submits deterministic quotation
    detail = client.get(
        f"/api/supplier/requests/{rfq_id}",
        headers={"Authorization": f"Bearer {atlas_token}"},
    )
    assert detail.status_code == 200
    assert detail.json()["invitation_status"] == "viewed"

    quote = client.post(
        f"/api/supplier/requests/{rfq_id}/quotation",
        headers={"Authorization": f"Bearer {atlas_token}"},
        json={
            "items": [
                {
                    "rfq_item_id": rfq_item_id,
                    "description": "Ciment CPJ 45",
                    "quantity": 100,
                    "unit": "sac 50 kg",
                    "unit_price": 77.5,
                }
            ],
            "delivery_fee": 350,
            "tax_rate": 20,
            "delivery_lead_days": 1,
        },
    )
    assert quote.status_code == 201
    q_body = quote.json()
    # Deterministic math: 100*77.5=7750; +350=8100; TVA 20%=1620; TTC=9720.00
    assert Decimal(str(q_body["subtotal_ht"])) == Decimal("7750.00")
    assert Decimal(str(q_body["tax_amount"])) == Decimal("1620.00")
    assert Decimal(str(q_body["total_ttc"])) == Decimal("9720.00")

    # Duplicate quotation rejected -> 409
    dup_quote = client.post(
        f"/api/supplier/requests/{rfq_id}/quotation",
        headers={"Authorization": f"Bearer {atlas_token}"},
        json={
            "items": [
                {
                    "rfq_item_id": rfq_item_id,
                    "description": "Ciment CPJ 45",
                    "quantity": 100,
                    "unit": "sac 50 kg",
                    "unit_price": 77.5,
                }
            ]
        },
    )
    assert dup_quote.status_code == 409

    # Buyer sees quotation and accepts it -> supplier analytics reflect acceptance
    acc = client.post(
        f"/api/buyer/quotations/{q_body['id']}/accept",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert acc.status_code == 200

    analytics = client.get(
        "/api/supplier/analytics",
        headers={"Authorization": f"Bearer {atlas_token}"},
    )
    assert analytics.status_code == 200
    assert analytics.json()["accepted_quotations"] >= 1
    assert Decimal(str(analytics.json()["accepted_volume_mad"])) >= Decimal("9720.00")
