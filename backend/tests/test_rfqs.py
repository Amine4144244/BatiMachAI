import uuid
from decimal import Decimal
from sqlalchemy import select

from app.models.catalogue import Supplier
from app.models.operations import Notification
from app.models.procurement import Quotation, QuotationItem, QuotationStatus


def _login(client, email: str, password: str = "BatiMatch2026!") -> tuple[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    body = res.json()
    return body["access_token"], body["user"]["id"]


def test_rfq_requires_auth_then_guest_claims_and_submits(client, db_session):
    suppliers = db_session.scalars(select(Supplier).where(Supplier.is_active.is_(True)).limit(2)).all()
    assert len(suppliers) == 2

    payload = {
        "title": "Ciment et fer pour villa Casablanca",
        "delivery_city": "Casablanca",
        "delivery_required": True,
        "items": [
            {
                "product_name": "Ciment CPJ 45",
                "category_slug": "ciment-beton",
                "quantity": 500,
                "unit": "sac 50 kg",
            }
        ],
        "supplier_ids": [str(s.id) for s in suppliers],
    }

    # Unauthenticated guest cannot submit RFQ -> 401
    unauth = client.post("/api/rfqs", json=payload)
    assert unauth.status_code == 401

    # Register buyer, create conversation, verify email, and submit RFQ
    email = f"chantier_{uuid.uuid4().hex[:8]}@example.ma"
    sent_codes: list[str] = []

    from app.main import app
    from app.services.email import EmailService, get_email_service

    class _CaptureEmail(EmailService):
        def send_verification_otp(self, *, to_email: str, full_name: str, code: str, expires_minutes: int) -> None:
            sent_codes.append(code)

    prev_override = app.dependency_overrides.get(get_email_service)
    app.dependency_overrides[get_email_service] = lambda: _CaptureEmail()
    try:
        reg = client.post(
            "/api/auth/register",
            json={"email": email, "password": "StrongPassword123!", "full_name": "Mehdi Chraibi"},
        )
        assert reg.status_code == 201
        buyer_token = reg.json()["access_token"]
        assert len(sent_codes) == 1

        # Unverified buyer cannot start AI conversation or submit RFQ -> 403
        blocked_conv = client.post(
            "/api/conversations",
            json={"initial_message": "500 sacs CPJ 45 à Casablanca"},
            headers={"Authorization": f"Bearer {buyer_token}"},
        )
        assert blocked_conv.status_code == 403

        blocked = client.post(
            "/api/rfqs",
            json=payload,
            headers={"Authorization": f"Bearer {buyer_token}"},
        )
        assert blocked.status_code == 403

        # Verify 6-digit OTP
        verify_res = client.post(
            "/api/auth/verify-email",
            json={"code": sent_codes[0]},
            headers={"Authorization": f"Bearer {buyer_token}"},
        )
        assert verify_res.status_code == 200
        assert verify_res.json()["email_verified"] is True

        conv_res = client.post(
            "/api/conversations",
            json={"initial_message": "500 sacs CPJ 45 à Casablanca"},
            headers={"Authorization": f"Bearer {buyer_token}"},
        )
        assert conv_res.status_code == 201
        payload["conversation_id"] = conv_res.json()["id"]
    finally:
        if prev_override is not None:
            app.dependency_overrides[get_email_service] = prev_override
        else:
            app.dependency_overrides.pop(get_email_service, None)

    created = client.post(
        "/api/rfqs",
        json=payload,
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert created.status_code == 201
    body = created.json()
    assert body["reference"].startswith("RFQ-")
    assert body["status"] == "sent"
    assert len(body["invitations"]) == 2

    # List buyer RFQs
    listed = client.get(
        "/api/buyer/rfqs",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert listed.status_code == 200
    assert any(r["id"] == body["id"] for r in listed.json())

    # Different buyer gets 403 on detail
    other_token, _ = _login(client, "buyer@batimatch.ma")
    forbidden = client.get(
        f"/api/buyer/rfqs/{body['id']}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert forbidden.status_code == 403


def test_buyer_quotation_comparison_and_acceptance_workflow(client, db_session):
    buyer_token, _ = _login(client, "buyer@batimatch.ma")
    atlas = db_session.scalar(select(Supplier).where(Supplier.slug == "atlas-materiaux-casablanca"))
    maghreb = db_session.scalar(select(Supplier).where(Supplier.slug == "maghreb-acier-fer"))
    assert atlas and maghreb

    created = client.post(
        "/api/rfqs",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "title": "Fourniture gros œuvre Rabat",
            "delivery_city": "Rabat",
            "delivery_required": True,
            "items": [
                {"product_name": "Fer à béton HA Ø12", "quantity": 2, "unit": "tonne"}
            ],
            "supplier_ids": [str(atlas.id), str(maghreb.id)],
        },
    )
    assert created.status_code == 201
    rfq_id = created.json()["id"]
    rfq_item_id = created.json()["items"][0]["id"]

    # Seed two submitted quotations directly in DB
    q1 = Quotation(
        rfq_id=uuid.UUID(rfq_id),
        supplier_id=atlas.id,
        reference=f"DEV-{uuid.uuid4().hex[:6].upper()}",
        subtotal_ht=Decimal("18000.00"),
        delivery_fee=Decimal("400.00"),
        tax_rate=Decimal("20.00"),
        tax_amount=Decimal("3680.00"),
        total_ttc=Decimal("22080.00"),
        delivery_lead_days=2,
        status=QuotationStatus.SUBMITTED,
    )
    q2 = Quotation(
        rfq_id=uuid.UUID(rfq_id),
        supplier_id=maghreb.id,
        reference=f"DEV-{uuid.uuid4().hex[:6].upper()}",
        subtotal_ht=Decimal("18700.00"),
        delivery_fee=Decimal("0.00"),
        tax_rate=Decimal("20.00"),
        tax_amount=Decimal("3740.00"),
        total_ttc=Decimal("22440.00"),
        delivery_lead_days=1,
        status=QuotationStatus.SUBMITTED,
    )
    db_session.add_all([q1, q2])
    db_session.flush()
    db_session.add_all(
        [
            QuotationItem(
                quotation_id=q1.id,
                rfq_item_id=uuid.UUID(rfq_item_id),
                description="Fer HA Ø12",
                quantity=Decimal("2"),
                unit="tonne",
                unit_price=Decimal("9000.00"),
                line_total=Decimal("18000.00"),
            ),
            QuotationItem(
                quotation_id=q2.id,
                rfq_item_id=uuid.UUID(rfq_item_id),
                description="Fer HA Ø12 NM",
                quantity=Decimal("2"),
                unit="tonne",
                unit_price=Decimal("9350.00"),
                line_total=Decimal("18700.00"),
            ),
        ]
    )
    db_session.flush()

    detail = client.get(
        f"/api/buyer/rfqs/{rfq_id}",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert detail.status_code == 200
    assert len(detail.json()["quotations"]) == 2
    assert Decimal(detail.json()["quotations"][0]["total_ttc"]) == Decimal("22080.00")

    # Accept q1 -> q2 auto-declined, rfq.status == accepted
    acc = client.post(
        f"/api/buyer/quotations/{q1.id}/accept",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert acc.status_code == 200
    acc_body = acc.json()
    assert acc_body["status"] == "accepted"
    statuses = {q["id"]: q["status"] for q in acc_body["quotations"]}
    assert statuses[str(q1.id)] == "accepted"
    assert statuses[str(q2.id)] == "declined"

    # Re-accepting q2 returns 409
    re_acc = client.post(
        f"/api/buyer/quotations/{q2.id}/accept",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert re_acc.status_code == 409

    # Notifications created for supplier members
    notifs = db_session.scalars(
        select(Notification).where(Notification.kind == "quotation_accepted")
    ).all()
    assert len(notifs) >= 1
