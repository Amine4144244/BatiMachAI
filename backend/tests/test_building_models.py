from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
import struct
import uuid

import pytest

from PIL import Image
from sqlalchemy import select

from app.core.security import create_access_token
from app.models.catalogue import Supplier, SupplierBuildingModel, SupplierMember, VerificationStatus
from app.models.identity import User
from app.services.building_model_jobs import process_one
from app.services.building_model_generator import build_glb
from app.services.storage import LocalDiskStorage, validate_model_glb

PHOTOS = "/api/supplier/building-photos"
MODELS = "/api/supplier/building-models"
VIEWS = ("front", "left", "right", "rear", "angle_left")


def test_procedural_variants_are_bounded_glbs():
    basic = {"width_m": 18, "depth_m": 24, "height_m": 6.5, "accent": "orange"}
    storefront = build_glb({**basic, "front_style": "storefront"})
    warehouse = build_glb({**basic, "front_style": "warehouse"})
    showroom = build_glb({**basic, "front_style": "warehouse_showroom",
                          "sign_text": "Metro Builders & Construction Supply"})
    assert len({storefront, warehouse, showroom}) == 3
    validate_model_glb(storefront)
    validate_model_glb(warehouse)
    validate_model_glb(showroom)
    json_size = struct.unpack_from("<I", showroom, 12)[0]
    document = json.loads(showroom[20:20 + json_size])
    nodes = {node["name"]: node for node in document["nodes"]}
    assert {"front_metal_cladding", "sign_panel", "glass_showroom", "entrance_canopy", "right_rear_loading_shutter"} <= set(nodes)
    assert nodes["left_gable_roof_plane"]["rotation"][2] > 0
    assert nodes["right_gable_roof_plane"]["rotation"][2] < 0
    assert "triangular_gable_ends" in nodes
    assert "sloped_metal_roof" not in nodes
    assert "sign_text" in nodes and document["images"][0]["mimeType"] == "image/png"
    assert "front_fascia" not in nodes
    with pytest.raises(ValueError):
        validate_model_glb(storefront[:-1])
    with pytest.raises(ValueError):
        build_glb({**basic, "front_style": "unknown"})


def auth(db, email):
    user = db.scalar(select(User).where(User.email == email))
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}


def photo(index):
    out = BytesIO()
    Image.new("RGB", (96, 64), (index * 31, 60, 100)).save(out, format="JPEG")
    return out.getvalue()


def ready(client, db):
    owner = auth(db, "contact@atlas-materiaux.ma")
    for index, view in enumerate(VIEWS):
        response = client.put(f"{PHOTOS}/{view}", headers=owner,
                              files={"file": (f"{view}.jpg", photo(index), "image/jpeg")})
        assert response.status_code == 200
    assert client.put(f"{PHOTOS}/consent", headers=owner, json={"consent": True}).status_code == 200
    return owner


def test_generation_review_publication_and_withdrawal(client, db_session, tmp_path):
    owner = auth(db_session, "contact@atlas-materiaux.ma")
    admin = auth(db_session, "admin@batimatch.ma")
    buyer = auth(db_session, "buyer@batimatch.ma")
    assert client.post(MODELS, json={}).status_code == 401
    assert client.post(MODELS, headers=buyer, json={}).status_code == 403
    assert client.post(MODELS, headers=owner, json={}).status_code == 409
    owner = ready(client, db_session)
    requested = client.post(MODELS, headers=owner, json={"width_m": 20, "depth_m": 30, "height_m": 7, "accent": "blue", "front_bearing_deg": 90})
    assert requested.status_code == 202
    model_id = requested.json()["id"]
    model_uuid = uuid.UUID(model_id)
    public_path = f"/api/building-models/{model_id}/public"
    assert requested.json()["status"] == "queued" and requested.json()["public_url"] is None
    assert client.get(public_path).status_code == 404
    assert client.post(MODELS, headers=owner, json={"width_m": 20, "depth_m": 30, "height_m": 7, "accent": "blue", "front_bearing_deg": 90}).json()["id"] == model_id
    assert client.post(MODELS, headers=owner, json={"front_bearing_deg": 360}).status_code == 422
    assert client.get("/api/admin/building-models", headers=buyer).status_code == 403
    assert client.get(f"/api/building-models/{model_id}/preview", headers=buyer).status_code == 404

    storage = LocalDiskStorage(tmp_path, 1024 * 1024)
    assert process_one(db_session, storage) is True
    assert process_one(db_session, storage) is False
    model = db_session.get(SupplierBuildingModel, model_uuid)
    assert model.status == "needs_review" and model.attempts == 1 and model.private_key
    assert model.public_key is None
    private = client.get(f"/api/building-models/{model_id}/preview", headers=admin)
    assert private.status_code == 200 and private.headers["cache-control"] == "private, no-store"
    validate_model_glb(private.content)
    assert client.get(f"/api/building-models/{model_id}/preview", headers=buyer).status_code == 403
    assert len(client.get("/api/admin/building-models", headers=admin).json()[0]["photo_urls"]) == 5
    assert client.post(f"/api/admin/building-models/{model_id}/review", headers=buyer,
                       json={"action": "approve"}).status_code == 403

    supplier = db_session.scalar(select(Supplier).join(SupplierMember).join(User).where(User.email == "contact@atlas-materiaux.ma"))
    supplier.verification_status = VerificationStatus.VERIFIED
    supplier.is_active = True
    supplier.latitude, supplier.longitude = 33.59, -7.62
    supplier.location_precision, supplier.location_label = "approximate", "Essai"
    supplier.location_consent_at = datetime.now(timezone.utc)
    supplier.location_review_status = "approved"
    db_session.commit()
    map_path = "/api/suppliers/map?west=-8&south=33&east=-7&north=34"
    profile_path = f"/api/public/suppliers/{supplier.slug}"
    before = client.get(map_path, headers=buyer).json()
    assert next(p for p in before["items"] if p["id"] == str(supplier.id))["model_url"] is None
    assert client.get(profile_path).json()["building_map"] is None
    approved = client.post(f"/api/admin/building-models/{model_id}/review", headers=admin,
                           json={"action": "approve", "note": "Approximation validée"})
    assert approved.status_code == 200 and approved.json()["public_url"]
    assert db_session.get(SupplierBuildingModel, model_uuid).public_key.startswith("public/")
    after = client.get(map_path, headers=buyer).json()
    assert next(p for p in after["items"] if p["id"] == str(supplier.id))["model_url"] == public_path
    assert next(p for p in after["items"] if p["id"] == str(supplier.id))["model_bearing_deg"] == 90
    profile_map = client.get(profile_path).json()["building_map"]
    assert profile_map["model_url"] == public_path
    assert profile_map["latitude"] == supplier.latitude
    assert profile_map["model_bearing_deg"] == 90
    supplier.location_review_status = "pending"
    db_session.flush()
    assert client.get(profile_path).json()["building_map"] is None
    supplier.location_review_status = "approved"
    db_session.flush()
    public = client.get(public_path)
    assert public.status_code == 200 and public.headers["content-type"] == "model/gltf-binary"
    validate_model_glb(public.content)
    assert client.post(f"/api/admin/building-models/{model_id}/review", headers=admin,
                       json={"action": "approve"}).status_code == 409
    old_public_key = db_session.get(SupplierBuildingModel, model_uuid).public_key
    replacement_id = client.post(MODELS, headers=owner, json={"accent": "green"}).json()["id"]
    assert next(p for p in client.get(map_path, headers=buyer).json()["items"] if p["id"] == str(supplier.id))["model_url"] == public_path
    assert process_one(db_session, storage)
    assert client.post(f"/api/admin/building-models/{replacement_id}/review", headers=admin,
                       json={"action": "approve"}).status_code == 200
    assert db_session.get(SupplierBuildingModel, model_uuid).status == "superseded"
    assert client.get(profile_path).json()["building_map"]["model_url"] == f"/api/building-models/{replacement_id}/public"
    assert not (tmp_path / old_public_key).exists()
    assert client.get(public_path).status_code == 404
    public_key = db_session.get(SupplierBuildingModel, uuid.UUID(replacement_id)).public_key
    replaced = client.put(f"{PHOTOS}/front", headers=owner,
                          files={"file": ("front.jpg", photo(8), "image/jpeg")})
    assert replaced.status_code == 200
    assert db_session.get(SupplierBuildingModel, uuid.UUID(replacement_id)).status == "withdrawn"
    assert not (tmp_path / public_key).exists()
    assert next(p for p in client.get(map_path, headers=buyer).json()["items"] if p["id"] == str(supplier.id))["model_url"] is None
    assert client.get(profile_path).json()["building_map"] is None
    assert client.get(f"/api/building-models/{replacement_id}/public").status_code == 404


def test_reject_supersede_and_stale_queue(client, db_session, tmp_path):
    owner = ready(client, db_session)
    admin = auth(db_session, "admin@batimatch.ma")
    first = client.post(MODELS, headers=owner, json={}).json()["id"]
    second = client.post(MODELS, headers=owner, json={"accent": "red"}).json()["id"]
    assert first != second and db_session.get(SupplierBuildingModel, uuid.UUID(first)).status == "superseded"
    storage = LocalDiskStorage(tmp_path, 1024 * 1024)
    assert process_one(db_session, storage)
    assert db_session.get(SupplierBuildingModel, uuid.UUID(second)).status == "needs_review"
    assert client.post(f"/api/admin/building-models/{second}/review", headers=admin,
                       json={"action": "reject"}).status_code == 422
    rejected = client.post(f"/api/admin/building-models/{second}/review", headers=admin,
                           json={"action": "reject", "note": "Forme à corriger"})
    assert rejected.status_code == 200 and rejected.json()["status"] == "rejected"
    assert client.get(f"/api/building-models/{second}/preview", headers=owner).status_code == 404
    third = client.post(MODELS, headers=owner, json={}).json()["id"]
    assert client.delete(PHOTOS, headers=owner).status_code == 200
    assert db_session.get(SupplierBuildingModel, uuid.UUID(third)).status == "superseded"
    assert process_one(db_session, storage) is False


def test_expired_lease_can_be_reclaimed(client, db_session, tmp_path):
    owner = ready(client, db_session)
    model_id = client.post(MODELS, headers=owner, json={}).json()["id"]
    model = db_session.get(SupplierBuildingModel, uuid.UUID(model_id))
    model.status, model.attempts = "processing", 1
    model.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db_session.commit()
    assert process_one(db_session, LocalDiskStorage(tmp_path, 1024 * 1024))
    assert model.status == "needs_review" and model.attempts == 2


def test_worker_retries_after_backoff(client, db_session, tmp_path, monkeypatch):
    owner = ready(client, db_session)
    model_id = uuid.UUID(client.post(MODELS, headers=owner, json={}).json()["id"])
    storage = LocalDiskStorage(tmp_path, 1024 * 1024)
    with monkeypatch.context() as patch:
        def unavailable(_spec):
            raise OSError("temporary generator failure")
        patch.setattr("app.services.building_model_jobs.build_glb", unavailable)
        assert process_one(db_session, storage)
    model = db_session.get(SupplierBuildingModel, model_id)
    assert model.status == "queued" and model.attempts == 1 and model.error_code == "OSError"
    assert model.lease_expires_at > datetime.now(timezone.utc)
    assert process_one(db_session, storage) is False
    model.lease_expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db_session.commit()
    assert process_one(db_session, storage)
    assert model.status == "needs_review" and model.attempts == 2
