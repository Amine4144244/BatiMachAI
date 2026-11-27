from sqlalchemy import select

from app.models.catalogue import Supplier
from app.models.operations import AuditLog, Notification

PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"


def _login(client, email: str, password: str = "BatiMatch2026!") -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_admin_rbac_and_supplier_verification_workflow(client, db_session):
    buyer_token = _login(client, "buyer@batimatch.ma")
    admin_token = _login(client, "admin@batimatch.ma")

    # Non-admin blocked -> 403
    assert (
        client.get(
            "/api/admin/overview",
            headers={"Authorization": f"Bearer {buyer_token}"},
        ).status_code
        == 403
    )

    # Register a new supplier via public application
    app_res = client.post(
        "/api/public/supplier-applications",
        json={
            "full_name": "Hassan Tazi",
            "email": "hassan@tazibtp.ma",
            "password": "StrongPassword123!",
            "phone": "+212 661 99 88 77",
            "company_name": "Tazi Matériaux Fès",
            "supplier_type": "grossiste",
            "city": "Fès",
            "region": "Fès-Meknès",
        },
    )
    assert app_res.status_code == 201
    sup_id = app_res.json()["supplier_id"]
    sup_token = app_res.json()["access_token"]

    # Supplier uploads verification PDF -> transitions pending -> under_review
    up = client.post(
        "/api/files/upload",
        data={"purpose": "supplier_doc"},
        files={"file": ("rc_tazi.pdf", PDF_BYTES, "application/pdf")},
        headers={"Authorization": f"Bearer {sup_token}"},
    )
    assert up.status_code == 201
    attach = client.post(
        "/api/supplier/documents",
        json={"media_file_id": up.json()["id"], "doc_type": "rc"},
        headers={"Authorization": f"Bearer {sup_token}"},
    )
    assert attach.status_code == 201

    # Admin sees supplier + document in verification queue & can download doc
    queue = client.get(
        "/api/admin/verification-queue",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert queue.status_code == 200
    target = next((s for s in queue.json() if s["supplier_id"] == sup_id), None)
    assert target is not None
    assert target["verification_status"] == "under_review"
    assert len(target["documents"]) == 1

    doc_dl = client.get(
        target["documents"][0]["download_url"],
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert doc_dl.status_code == 200
    assert doc_dl.content == PDF_BYTES

    # Admin approves supplier -> verified in DB, notification + audit log created
    verify_res = client.post(
        f"/api/admin/suppliers/{sup_id}/verify",
        json={"action": "approve", "note": "RC conforme"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["verification_status"] == "verified"

    sup = db_session.scalar(select(Supplier).where(Supplier.id == sup_id))
    assert sup.verification_status.value == "verified"

    logs = db_session.scalars(
        select(AuditLog).where(
            AuditLog.action == "supplier.verification_updated",
            AuditLog.entity_id == sup_id,
        )
    ).all()
    assert len(logs) == 1

    notifs = db_session.scalars(
        select(Notification).where(Notification.kind == "supplier_verification")
    ).all()
    assert len(notifs) >= 1


def test_admin_moderation_and_self_deactivation_guard(client):
    admin_token = _login(client, "admin@batimatch.ma")
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {admin_token}"}).json()

    # Admin cannot deactivate own account
    self_deact = client.patch(
        f"/api/admin/users/{me['id']}",
        json={"is_active": False},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert self_deact.status_code == 400

    # Admin can toggle product active status and read audit logs
    prods = client.get(
        "/api/admin/products",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert prods.status_code == 200
    first_prod = prods.json()[0]

    tog = client.patch(
        f"/api/admin/products/{first_prod['id']}",
        json={"is_active": False},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert tog.status_code == 200
    assert tog.json()["is_active"] is False

    logs = client.get(
        "/api/admin/audit-logs",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert logs.status_code == 200
    assert any(l["action"] == "product.active_toggled" for l in logs.json())
