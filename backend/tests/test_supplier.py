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


def test_supplier_logo_and_product_image_uploads(client):
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    atlas_token = _login(client, "contact@atlas-materiaux.ma")
    maghreb_token = _login(client, "ventes@maghreb-acier.ma")
    atlas_headers = {"Authorization": f"Bearer {atlas_token}"}

    # Upload supplier logo
    logo_up = client.post(
        "/api/files/upload",
        data={"purpose": "supplier_logo"},
        files={"file": ("atlas_logo.png", png_bytes, "image/png")},
        headers=atlas_headers,
    )
    assert logo_up.status_code == 201
    logo_data = logo_up.json()
    cover_up = client.post(
        "/api/files/upload", data={"purpose": "supplier_building_cover"},
        files={"file": ("building.png", png_bytes, "image/png")}, headers=atlas_headers,
    )
    assert cover_up.status_code == 201
    cover_data = cover_up.json()

    # Fetch current profile and attach logo
    profile_res = client.get("/api/supplier/profile", headers=atlas_headers)
    assert profile_res.status_code == 200
    profile = profile_res.json()

    update_res = client.put(
        "/api/supplier/profile",
        headers=atlas_headers,
        json={
            "name": profile["name"],
            "description": profile["description"],
            "supplier_type": profile["supplier_type"],
            "city": profile["city"],
            "region": profile["region"],
            "address": profile["address"],
            "phone": profile["phone"],
            "email": profile["email"],
            "website": profile["website"],
            "payment_terms": profile["payment_terms"],
            "business_hours": profile["business_hours"],
            "logo_file_id": logo_data["id"],
            "building_image_file_id": cover_data["id"],
            "delivery_zones": profile["delivery_zones"],
        },
    )
    assert update_res.status_code == 200
    assert update_res.json()["logo_file_id"] == logo_data["id"]
    assert update_res.json()["logo_url"] == logo_data["url"]
    assert update_res.json()["building_image_url"] == cover_data["url"]

    # Public supplier detail exposes logo_url
    public_sup = client.get(f"/api/public/suppliers/{profile['slug']}")
    assert public_sup.status_code == 200
    assert public_sup.json()["logo_url"] == logo_data["url"]
    assert public_sup.json()["building_image_url"] == cover_data["url"]

    # Upload product image & create product with image_file_id
    prod_img_up = client.post(
        "/api/files/upload",
        data={"purpose": "product_image"},
        files={"file": ("ciment_photo.png", png_bytes, "image/png")},
        headers=atlas_headers,
    )
    assert prod_img_up.status_code == 201
    prod_img = prod_img_up.json()

    # Wrong purpose rejected when creating product
    wrong_purpose = client.post(
        "/api/supplier/products",
        headers=atlas_headers,
        json={
            "category_slug": "ciment-beton",
            "name": "Ciment Test Wrong Image",
            "unit": "sac 50 kg",
            "min_order_qty": 10,
            "price_confirmed": False,
            "availability_status": "in_stock",
            "image_file_id": logo_data["id"],
        },
    )
    assert wrong_purpose.status_code == 400

    # Cross-tenant image rejected
    cross_tenant = client.post(
        "/api/supplier/products",
        headers={"Authorization": f"Bearer {maghreb_token}"},
        json={
            "category_slug": "acier-ferraillage",
            "name": "Acier Vol Image",
            "unit": "tonne",
            "min_order_qty": 1,
            "price_confirmed": False,
            "availability_status": "in_stock",
            "image_file_id": prod_img["id"],
        },
    )
    assert cross_tenant.status_code == 400

    # Valid product creation with image_file_id
    created = client.post(
        "/api/supplier/products",
        headers=atlas_headers,
        json={
            "category_slug": "ciment-beton",
            "name": "PhotoUniqueTest Material",
            "unit": "sac 50 kg",
            "min_order_qty": 10,
            "price_confirmed": True,
            "unit_price": 80,
            "availability_status": "in_stock",
            "image_file_id": prod_img["id"],
        },
    )
    assert created.status_code == 201
    assert created.json()["image_file_id"] == prod_img["id"]
    assert created.json()["image_url"] == prod_img["url"]

    # Public materials endpoint exposes image_url
    mats = client.get("/api/public/materials?q=PhotoUniqueTest")
    assert mats.status_code == 200
    assert mats.json()["items"][0]["image_url"] == prod_img["url"]

    # Supplier assistant includes image_url for matched products
    ask = client.post(
        f"/api/public/suppliers/{profile['slug']}/ask",
        json={"question": "Avez-vous PhotoUniqueTest ?"},
    )
    assert ask.status_code == 200
    assert ask.json()["matched_products"][0]["image_url"] == prod_img["url"]

    # Wrong purpose rejected when attaching verification document
    wrong_doc = client.post(
        "/api/supplier/documents",
        headers=atlas_headers,
        json={"media_file_id": logo_data["id"], "doc_type": "rc"},
    )
    assert wrong_doc.status_code == 400

    # Deleting product cleans up its orphaned product_image file
    prod_id = created.json()["id"]
    del_prod = client.delete(f"/api/supplier/products/{prod_id}", headers=atlas_headers)
    assert del_prod.status_code == 204
    assert client.get(f"/api/files/{prod_img['id']}").status_code == 404

    # Clearing logo cleans up orphaned supplier_logo file
    clear_logo = client.put(
        "/api/supplier/profile",
        headers=atlas_headers,
        json={
            "name": profile["name"],
            "description": profile["description"],
            "supplier_type": profile["supplier_type"],
            "city": profile["city"],
            "region": profile["region"],
            "address": profile["address"],
            "phone": profile["phone"],
            "email": profile["email"],
            "website": profile["website"],
            "payment_terms": profile["payment_terms"],
            "business_hours": profile["business_hours"],
            "logo_file_id": None,
            "delivery_zones": profile["delivery_zones"],
        },
    )
    assert clear_logo.status_code == 200
    assert clear_logo.json()["logo_url"] is None
    assert client.get(f"/api/files/{logo_data['id']}").status_code == 404
