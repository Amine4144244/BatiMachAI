import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from app.models.catalogue import Supplier
from app.models.identity import User, UserRole
from app.core.security import hash_password


def login(client, email):
    response = client.post("/api/auth/login", json={"email": email, "password": "BatiMatch2026!"})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def payload(**changes):
    return {"latitude": 33.59, "longitude": -7.62, "location_precision": "exact", "location_label": " Dépôt principal ", "consent": True, **changes}


def test_location_lifecycle_and_public_privacy(client, db_session):
    owner = login(client, "contact@atlas-materiaux.ma")
    other = login(client, "ventes@maghreb-acier.ma")
    assert client.get("/api/supplier/location", headers=owner).json()["location_review_status"] == "unsubmitted"
    saved = client.put("/api/supplier/location", headers=owner, json=payload())
    assert saved.status_code == 200
    assert saved.json()["location_label"] == "Dépôt principal"
    assert saved.json()["location_consent_at"]
    assert saved.json()["location_review_status"] == "pending"
    assert client.get("/api/supplier/location", headers=other).json()["latitude"] is None
    supplier = db_session.scalar(select(Supplier).where(Supplier.slug == "atlas-materiaux-casablanca"))
    supplier.location_review_status = "approved"
    db_session.commit()
    revised = client.put("/api/supplier/location", headers=owner, json=payload(latitude=34, location_precision="approximate"))
    assert revised.json()["location_review_status"] == "pending"
    assert revised.json()["location_precision"] == "approximate"
    public = client.get(f"/api/public/suppliers/{supplier.slug}").json()
    assert "latitude" not in public and "location_consent_at" not in public
    withdrawn = client.delete("/api/supplier/location", headers=owner)
    assert withdrawn.status_code == 200
    result = withdrawn.json()
    assert result["location_review_status"] == "withdrawn"
    assert result["location_withdrawn_at"]
    for field in ("latitude", "longitude", "location_precision", "location_label", "location_consent_at"):
        assert result[field] is None
    assert client.get("/api/supplier/location", headers=owner).json() == result
    assert client.delete("/api/supplier/location", headers=owner).status_code == 200


@pytest.mark.parametrize("changes", [
    {"latitude": 91}, {"longitude": -181}, {"latitude": "NaN"},
    {"longitude": "Infinity"}, {"consent": False}, {"consent": None},
    {"location_precision": "city"}, {"location_label": "   "},
    {"supplier_id": "another-supplier"}, {"location_review_status": "approved"},
    {"consent": 1}, {"latitude": True},
])
def test_location_rejects_invalid_submission(client, changes):
    owner = login(client, "contact@atlas-materiaux.ma")
    assert client.put("/api/supplier/location", headers=owner, json=payload(**changes)).status_code == 422
    assert client.get("/api/supplier/location", headers=owner).json()["location_consent_at"] is None


def test_location_requires_consent_and_supplier_role(client, db_session):
    owner = login(client, "contact@atlas-materiaux.ma")
    request = payload()
    request.pop("consent")
    assert client.put("/api/supplier/location", headers=owner, json=request).status_code == 422
    buyer = login(client, "buyer@batimatch.ma")
    admin = login(client, "admin@batimatch.ma")
    for headers in (buyer, admin):
        assert client.get("/api/supplier/location", headers=headers).status_code == 403
        assert client.put("/api/supplier/location", headers=headers, json=payload()).status_code == 403
        assert client.delete("/api/supplier/location", headers=headers).status_code == 403
    client.cookies.clear()
    assert client.get("/api/supplier/location").status_code == 401
    orphan = User(email="unassigned@example.com", password_hash=hash_password("BatiMatch2026!"), full_name="Unassigned supplier", role=UserRole.SUPPLIER)
    db_session.add(orphan)
    db_session.commit()
    assert client.put("/api/supplier/location", headers=login(client, orphan.email), json=payload()).status_code == 403


def test_admin_reviews_location_separately_from_company(client, db_session):
    owner = login(client, "contact@atlas-materiaux.ma")
    admin = login(client, "admin@batimatch.ma")
    supplier = db_session.scalar(select(Supplier).where(Supplier.slug == "atlas-materiaux-casablanca"))
    assert client.put("/api/supplier/location", headers=owner, json=payload()).json()["location_review_status"] == "pending"
    queue = client.get("/api/admin/supplier-locations", headers=admin)
    assert queue.status_code == 200
    row = next(item for item in queue.json() if item["supplier_id"] == str(supplier.id))
    assert row["latitude"] == 33.59 and row["precision"] == "exact"
    assert client.post(f"/api/admin/suppliers/{supplier.id}/location-review", headers=admin,
                       json={"action": "reject"}).status_code == 422
    rejected = client.post(f"/api/admin/suppliers/{supplier.id}/location-review", headers=admin,
                           json={"action": "reject", "note": "Pin non conforme"})
    assert rejected.status_code == 200
    assert supplier.verification_status.value == "verified"
    assert client.get("/api/admin/supplier-locations", headers=admin).json() == []
    assert client.post(f"/api/admin/suppliers/{supplier.id}/location-review", headers=admin,
                       json={"action": "approve"}).status_code == 409
    buyer = login(client, "buyer@batimatch.ma")
    forbidden = client.get("/api/admin/supplier-locations", headers=buyer)
    assert forbidden.status_code == 403


@pytest.mark.parametrize("changes", [
    {"latitude": 91}, {"longitude": float("nan")},
    {"latitude": 33.5, "longitude": None},
    {"location_review_status": "approved"},
])
def test_location_database_constraints(db_session, changes):
    supplier = db_session.scalar(select(Supplier).where(Supplier.slug == "atlas-materiaux-casablanca"))
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            for field, value in changes.items():
                setattr(supplier, field, value)
            db_session.flush()
