import uuid

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


def _login(client, email: str, password: str = "BatiMatch2026!") -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_public_image_upload_and_delete(client):
    # Unauthenticated upload rejected
    unauth = client.post(
        "/api/files/upload",
        data={"purpose": "product_image"},
        files={"file": ("ciment.png", PNG_BYTES, "image/png")},
    )
    assert unauth.status_code == 401

    sup_token = _login(client, "contact@atlas-materiaux.ma")
    up = client.post(
        "/api/files/upload",
        data={"purpose": "product_image"},
        files={"file": ("ciment.png", PNG_BYTES, "image/png")},
        headers={"Authorization": f"Bearer {sup_token}"},
    )
    assert up.status_code == 201
    body = up.json()
    assert body["is_public"] is True
    assert body["url"].startswith("/uploads/public/product_image/")

    # Public file accessible via download endpoint too
    dl = client.get(f"/api/files/{body['id']}")
    assert dl.status_code == 200
    assert dl.content == PNG_BYTES

    # Different non-admin user cannot delete
    buyer_token = _login(client, "buyer@batimatch.ma")
    forbidden_del = client.delete(
        f"/api/files/{body['id']}",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert forbidden_del.status_code == 403

    # Uploader can delete
    ok_del = client.delete(
        f"/api/files/{body['id']}",
        headers={"Authorization": f"Bearer {sup_token}"},
    )
    assert ok_del.status_code == 204
    assert client.get(f"/api/files/{body['id']}").status_code == 404


def test_private_supplier_doc_permissions(client):
    sup_token = _login(client, "contact@atlas-materiaux.ma")
    buyer_token = _login(client, "buyer@batimatch.ma")
    admin_token = _login(client, "admin@batimatch.ma")

    up = client.post(
        "/api/files/upload",
        data={"purpose": "supplier_doc"},
        files={"file": ("rc_atlas.pdf", PDF_BYTES, "application/pdf")},
        headers={"Authorization": f"Bearer {sup_token}"},
    )
    assert up.status_code == 201
    file_id = up.json()["id"]
    assert up.json()["is_public"] is False
    assert up.json()["url"] == f"/api/files/{file_id}"

    # Unauthenticated -> 401; unrelated buyer -> 403; uploader & admin -> 200
    assert client.get(f"/api/files/{file_id}").status_code == 401
    assert (
        client.get(
            f"/api/files/{file_id}",
            headers={"Authorization": f"Bearer {buyer_token}"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/files/{file_id}",
            headers={"Authorization": f"Bearer {sup_token}"},
        ).status_code
        == 200
    )
    assert (
        client.get(
            f"/api/files/{file_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
        ).status_code
        == 200
    )


def test_upload_validation_rejects_bad_magic_bytes_purpose_and_oversize(client):
    token = _login(client, "buyer@batimatch.ma")
    headers = {"Authorization": f"Bearer {token}"}

    # Spoofed extension (executable header renamed .jpg)
    fake_jpg = client.post(
        "/api/files/upload",
        data={"purpose": "product_image"},
        files={"file": ("malware.jpg", b"MZ\x90\x00not-a-jpeg", "image/jpeg")},
        headers=headers,
    )
    assert fake_jpg.status_code == 400

    # PDF rejected for public image purpose
    pdf_as_product = client.post(
        "/api/files/upload",
        data={"purpose": "product_image"},
        files={"file": ("doc.pdf", PDF_BYTES, "application/pdf")},
        headers=headers,
    )
    assert pdf_as_product.status_code == 400

    # Empty file rejected
    empty_file = client.post(
        "/api/files/upload",
        data={"purpose": "rfq_attachment"},
        files={"file": ("empty.pdf", b"", "application/pdf")},
        headers=headers,
    )
    assert empty_file.status_code == 400

    # Oversized file (>1 MB in test fixture) -> 413
    too_big = client.post(
        "/api/files/upload",
        data={"purpose": "rfq_attachment"},
        files={"file": (f"big_{uuid.uuid4().hex}.pdf", b"%PDF-1.4\n" + b"A" * (1024 * 1024 + 10), "application/pdf")},
        headers=headers,
    )
    assert too_big.status_code == 413
