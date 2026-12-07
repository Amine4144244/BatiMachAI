from datetime import datetime, timezone

import pytest
from sqlalchemy import select

from app.core.security import create_access_token
from app.models.catalogue import Category, Product, Supplier, SupplierDeliveryZone, VerificationStatus
from app.models.identity import MediaFile, User


BOUNDS = {"west": -10, "south": 30, "east": -5, "north": 36}


def headers(db, email="buyer@batimatch.ma"):
    user = db.scalar(select(User).where(User.email == email))
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}


def supplier(db, name="Map supplier", **changes):
    result = Supplier(name=name, slug=name.lower().replace(" ", "-"), city="Casablanca", region="Casablanca-Settat", supplier_type="grossiste", latitude=33.5, longitude=-7.5, location_label="Dépôt", location_precision="exact", location_consent_at=datetime.now(timezone.utc), location_review_status="approved", verification_status=VerificationStatus.VERIFIED)
    for key, value in changes.items():
        setattr(result, key, value)
    db.add(result)
    db.flush()
    return result


def test_map_requires_buyer_and_bounds(client, db_session):
    assert client.get("/api/suppliers/map", params=BOUNDS).status_code == 401
    for email in ("contact@atlas-materiaux.ma", "admin@batimatch.ma"):
        assert client.get("/api/suppliers/map", params=BOUNDS, headers=headers(db_session, email)).status_code == 403
    buyer = headers(db_session)
    assert client.get("/api/suppliers/map", headers=buyer).status_code == 422
    for changes in ({"west": -181}, {"east": "nan"}, {"north": "inf"}, {"south": 36}, {"west": -5}, {"limit": 201}, {"limit": 0}, {"south": 40}):
        assert client.get("/api/suppliers/map", params={**BOUNDS, **changes}, headers=buyer).status_code == 422
    response = client.get("/api/suppliers/map", params=BOUNDS, headers=buyer)
    assert response.status_code == 200
    assert response.json()["items"] == []
    assert response.json()["clusters"] == []
    assert response.json()["total"] == 0
    assert response.headers["cache-control"] == "private, no-store"


def test_map_exposes_only_public_building_cover(client, db_session):
    visible = supplier(db_session, "Cover supplier")
    public_image = MediaFile(purpose="supplier_building_cover", is_public=True,
                             original_filename="cover.jpg", storage_key="public/supplier_building_cover/cover.jpg",
                             mime_type="image/jpeg", size_bytes=100, url="https://example.test/cover.jpg")
    db_session.add(public_image)
    db_session.flush()
    visible.building_image_file_id = public_image.id
    db_session.flush()
    result = client.get("/api/suppliers/map", params=BOUNDS, headers=headers(db_session)).json()
    assert result["items"][0]["building_image_url"] == public_image.url


@pytest.mark.parametrize("changes", [
    {"is_active": False}, {"verification_status": VerificationStatus.PENDING},
    {"verification_status": VerificationStatus.REJECTED}, {"location_review_status": "pending"},
    {"location_review_status": "rejected"}, {"location_withdrawn_at": datetime.now(timezone.utc)},
    {"latitude": None, "longitude": None, "location_consent_at": None, "location_precision": None, "location_label": None, "location_review_status": "withdrawn"},
    {"latitude": 45}, {"longitude": 20},
])
def test_map_excludes_ineligible_locations(client, db_session, changes):
    visible = supplier(db_session, "Visible")
    supplier(db_session, "Hidden", **changes)
    result = client.get("/api/suppliers/map", params=BOUNDS, headers=headers(db_session)).json()
    assert result["total"] == 1
    assert [item["id"] for item in result["items"]] == [str(visible.id)]


def test_map_filters_projection_and_withdrawal(client, db_session):
    owner = db_session.scalar(select(Supplier).where(Supplier.slug == "atlas-materiaux-casablanca"))
    owner.latitude, owner.longitude = 33.5, -7.5
    owner.location_label, owner.location_precision = "Dépôt", "approximate"
    owner.location_consent_at, owner.location_review_status = datetime.now(timezone.utc), "approved"
    category = db_session.scalar(select(Category).where(Category.slug == "ciment-beton"))
    db_session.add_all([
        Product(supplier_id=owner.id, category_id=category.id, name="Unique map cement", slug="unique-map-cement", unit="sac"),
        SupplierDeliveryZone(supplier_id=owner.id, city="MapDelivery", region="Rabat", delivery_available=True),
    ])
    supplier(db_session, "Other", supplier_type="fabricant", city="Fès", latitude=BOUNDS["north"], longitude=BOUNDS["east"])
    db_session.flush()
    buyer = headers(db_session)
    for filters in ({"q": "Unique map cement"}, {"city": "MapDelivery"}, {"category": "ciment-beton", "city": "Casablanca"}, {"supplier_type": owner.supplier_type, "region": owner.region}):
        result = client.get("/api/suppliers/map", params={**BOUNDS, **filters}, headers=buyer).json()
        assert [item["id"] for item in result["items"]] == [str(owner.id)]
    point = result["items"][0]
    assert point["model_url"] is None
    assert point["is_verified"] is True
    assert point["location_precision"] == "approximate"
    assert point["slug"] == owner.slug
    assert category.name_fr in point["categories"]
    assert not ({"documents", "email", "phone", "location_consent_at", "verification_notes"} & point.keys())
    assert client.get("/api/suppliers/map", params={**BOUNDS, "category": "not-a-category"}, headers=buyer).json()["total"] == 0
    assert client.delete("/api/supplier/location", headers=headers(db_session, "contact@atlas-materiaux.ma")).status_code == 200
    remaining = client.get("/api/suppliers/map", params=BOUNDS, headers=buyer).json()
    assert str(owner.id) not in [item["id"] for item in remaining["items"]]


def test_dense_map_aggregates_without_truncation(client, db_session):
    for index in range(205):
        supplier(db_session, f"Dense {index:03}", latitude=30 + (index % 6), longitude=-10 + (index % 6))
    db_session.flush()
    buyer = headers(db_session)
    result = client.get("/api/suppliers/map", params={**BOUNDS, "limit": 7}, headers=buyer).json()
    assert result["mode"] == "clusters" and result["items"] == []
    assert 0 < len(result["clusters"]) <= 7
    assert sum(cluster["count"] for cluster in result["clusters"]) == result["total"] == 205
    for cluster in result["clusters"]:
        assert BOUNDS["south"] <= cluster["latitude"] <= BOUNDS["north"]
        assert BOUNDS["west"] <= cluster["longitude"] <= BOUNDS["east"]
    # A smaller viewport reveals the actual suppliers rather than requiring an offset.
    result = client.get("/api/suppliers/map", params={"west": -10, "south": 30, "east": -9.5, "north": 30.5}, headers=buyer).json()
    assert result["mode"] == "points" and 0 < len(result["items"]) <= 100


def test_map_antimeridian_and_cluster_centroids(client, db_session):
    supplier(db_session, "East", longitude=179)
    supplier(db_session, "West", longitude=-179)
    supplier(db_session, "Outside", longitude=0)
    bounds = {"west": 170, "south": 30, "east": -170, "north": 36}
    buyer = headers(db_session)
    result = client.get("/api/suppliers/map", params=bounds, headers=buyer).json()
    assert {item["name"] for item in result["items"]} == {"East", "West"}
    cluster = client.get("/api/suppliers/map", params={**bounds, "limit": 1}, headers=buyer).json()
    assert cluster["total"] == 2
    assert cluster["clusters"][0]["count"] == 2
    assert abs(cluster["clusters"][0]["longitude"]) == 180
