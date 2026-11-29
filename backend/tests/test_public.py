import uuid


def test_public_categories_and_meta(client):
    cats = client.get("/api/public/categories")
    assert cats.status_code == 200
    items = cats.json()
    assert len(items) == 8
    assert items[0]["slug"] == "ciment-beton"
    assert items[0]["product_count"] >= 1

    meta = client.get("/api/public/meta")
    assert meta.status_code == 200
    assert "Casablanca" in meta.json()["cities"]


def test_public_suppliers_filtering_and_profile(client):
    all_sup = client.get("/api/public/suppliers")
    assert all_sup.status_code == 200
    assert all_sup.json()["total"] == 10

    verified = client.get("/api/public/suppliers", params={"verified_only": True, "city": "Casablanca"})
    assert verified.status_code == 200
    v_items = verified.json()["items"]
    assert len(v_items) >= 2
    assert all(s["is_verified"] for s in v_items)

    detail = client.get("/api/public/suppliers/atlas-materiaux-casablanca")
    assert detail.status_code == 200
    body = detail.json()
    assert body["name"] == "Atlas Matériaux Casablanca"
    assert len(body["delivery_zones"]) >= 1
    assert len(body["products"]) >= 1

    ask = client.post(
        "/api/public/suppliers/atlas-materiaux-casablanca/ask",
        json={"question": "Est-ce que ce fournisseur propose du ciment CPJ 45 ?"},
    )
    assert ask.status_code == 200
    assert "CPJ 45" in ask.json()["answer"]
    assert ask.json()["grounded_only"] is True


def test_public_materials_filtering_and_unconfirmed_price(client):
    mats = client.get("/api/public/materials", params={"category": "fer-a-beton"})
    assert mats.status_code == 200
    items = mats.json()["items"]
    assert len(items) >= 3
    # Ensure unconfirmed prices never leak a numeric value
    unconfirmed = [m for m in items if not m["price_confirmed"]]
    assert len(unconfirmed) >= 1
    assert all(m["unit_price"] is None for m in unconfirmed)


def test_start_public_conversation_and_supplier_application(client):
    # Unauthenticated user cannot start AI conversation -> 401
    unauth = client.post(
        "/api/public/conversations",
        json={"initial_message": "Je cherche 500 sacs de ciment CPJ 45 à Rabat."},
    )
    assert unauth.status_code == 401

    login = client.post(
        "/api/auth/login",
        json={"email": "buyer@batimatch.ma", "password": "BatiMatch2026!"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]

    conv = client.post(
        "/api/public/conversations",
        json={"initial_message": "Je cherche 500 sacs de ciment CPJ 45 à Rabat."},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert conv.status_code == 201
    conv_id = conv.json()["conversation_id"]

    preview = client.get(
        f"/api/public/conversations/{conv_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert preview.status_code == 200
    assert len(preview.json()["messages"]) == 1

    invalid_preview = client.get(
        "/api/public/conversations/not-a-uuid",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert invalid_preview.status_code == 422

    email = f"nouveau_{uuid.uuid4().hex[:8]}@fournisseur.ma"
    app_res = client.post(
        "/api/public/supplier-applications",
        json={
            "full_name": "Omar Rachidi",
            "email": email,
            "password": "StrongPassword123!",
            "phone": "+212 661 22 33 44",
            "company_name": "Rachidi BTP Tanger",
            "supplier_type": "grossiste",
            "city": "Tanger",
            "region": "Tanger-Tétouan-Al Hoceïma",
            "delivery_cities": ["Tanger", "Tétouan"],
        },
    )
    assert app_res.status_code == 201
    assert app_res.json()["verification_status"] == "pending"
    assert app_res.json()["access_token"]
