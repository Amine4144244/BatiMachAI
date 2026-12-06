from io import BytesIO

import pytest
from PIL import Image
from sqlalchemy import select

from app.core.security import create_access_token
from app.models.catalogue import SupplierBuildingPhoto, SupplierMember
from app.models.identity import MediaFile, User

PATH = "/api/supplier/building-photos"
VIEWS = ["front", "left", "right", "rear", "angle_left", "angle_right"]


def headers(db, email="contact@atlas-materiaux.ma"):
    user = db.scalar(select(User).where(User.email == email))
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}


def photo(index=0, exif=False):
    image = Image.new("RGB", (80, 48), (index * 30, 50, 100))
    output = BytesIO()
    metadata = Image.Exif()
    if exif:
        metadata[274] = 6
        metadata[315] = "secret-author-and-GPS-note"
        metadata[34853] = {1: "N", 2: (33, 35, 0), 3: "W", 4: (7, 37, 0)}
    image.save(output, format="JPEG", exif=metadata)
    return output.getvalue()


def upload(client, auth, view="front", content=None, filename="building.jpg", mime="image/jpeg"):
    return client.put(f"{PATH}/{view}", headers=auth, files={"file": (filename, photo() if content is None else content, mime)})


def test_collection_progress_duplicates_consent_and_cleanup(client, db_session, tmp_path):
    owner = headers(db_session)
    initial = client.get(PATH, headers=owner)
    assert initial.json() == {"photos": [], "consent_at": None, "ready_for_generation": False}
    assert initial.headers["cache-control"] == "private, no-store"
    assert client.put(f"{PATH}/consent", headers=owner, json={"consent": True}).status_code == 400
    for index, view in enumerate(VIEWS):
        result = upload(client, owner, view, photo(index))
        assert result.status_code == 200
        assert len(result.json()["photos"]) == index + 1
        assert result.json()["ready_for_generation"] is False
    assert [p["position"] for p in result.json()["photos"]] == list(range(6))
    assert upload(client, owner, "seventh", photo(6)).status_code == 422
    assert upload(client, owner, "right", photo(0)).status_code == 409
    assert upload(client, owner).status_code == 200  # Same view/content is idempotent.
    assert client.put(f"{PATH}/consent", headers=owner, json={"consent": 1}).status_code == 422
    confirmed = client.put(f"{PATH}/consent", headers=owner, json={"consent": True}).json()
    assert confirmed["ready_for_generation"] and confirmed["consent_at"]
    old_id = confirmed["photos"][0]["media_file_id"]
    old_media = db_session.get(MediaFile, old_id)
    old_key = old_media.storage_key
    replaced = upload(client, owner, "front", photo(7)).json()
    assert len(replaced["photos"]) == 6 and replaced["consent_at"] is None
    assert not (tmp_path / old_key).exists()
    assert db_session.scalar(select(MediaFile.id).where(MediaFile.id == old_media.id)) is None
    assert client.get(f"/api/files/{old_id}", headers=owner).status_code == 404
    assert client.delete(f"{PATH}/rear", headers=owner).json()["ready_for_generation"] is False
    assert client.put(f"{PATH}/consent", headers=owner, json={"consent": True}).json()["ready_for_generation"] is True
    withdrawn = client.delete(PATH, headers=owner)
    assert withdrawn.json() == {"photos": [], "consent_at": None, "ready_for_generation": False}
    assert db_session.scalars(select(SupplierBuildingPhoto)).all() == []
    assert db_session.scalars(select(MediaFile).where(MediaFile.purpose == "supplier_building_photo")).all() == []
    assert not list(tmp_path.rglob("*.jpg"))
    assert client.delete(PATH, headers=owner).status_code == 200


def test_photo_private_access_metadata_and_generic_route_guards(client, db_session, tmp_path):
    owner = headers(db_session)
    uploaded = upload(client, owner, content=photo(exif=True), filename="private-address.jpg")
    assert uploaded.status_code == 200
    record = uploaded.json()["photos"][0]
    url = record["download_url"]
    media = db_session.get(MediaFile, record["media_file_id"])
    assert media.is_public is False and media.storage_key.startswith("private/supplier_building_photo/")
    assert "private-address" not in media.original_filename
    assert client.get(url).status_code == 401
    for email in ("buyer@batimatch.ma", "ventes@maghreb-acier.ma"):
        assert client.get(url, headers=headers(db_session, email)).status_code == 403
    assert client.get(url, headers=headers(db_session, "admin@batimatch.ma")).status_code == 200
    downloaded = client.get(url, headers=owner)
    assert downloaded.headers["cache-control"] == "private, no-store"
    with Image.open(BytesIO(downloaded.content)) as decoded:
        assert decoded.size == (48, 80)  # Orientation baked into the pixels.
        assert not decoded.getexif()
        assert "xmp" not in decoded.info
    assert b"secret-author" not in downloaded.content
    assert client.delete(url, headers=owner).status_code == 409
    assert client.post("/api/files/upload", headers=owner, data={"purpose": "supplier_building_photo"}, files={"file": ("a.jpg", photo(), "image/jpeg")}).status_code == 400
    # Former owner cannot read the file merely because they originally uploaded it.
    user = db_session.scalar(select(User).where(User.email == "contact@atlas-materiaux.ma"))
    member = db_session.scalar(select(SupplierMember).where(SupplierMember.user_id == user.id))
    member.member_role = "staff"
    db_session.flush()
    assert client.get(url, headers=owner).status_code == 403
    assert client.get(PATH, headers=owner).status_code == 403


@pytest.mark.parametrize("content,filename,mime,status", [
    (b"%PDF-1.4 fake", "photo.pdf", "application/pdf", 400),
    (b"\xff\xd8\xffbroken", "photo.jpg", "image/jpeg", 400),
    (b"", "photo.jpg", "image/jpeg", 400),
    (b"x" * (1024 * 1024 + 1), "photo.jpg", "image/jpeg", 413),
    (photo(), "photo.png", "image/png", 400),
    (photo(), "photo.jpg", "image/png", 400),
])
def test_invalid_upload_leaves_no_media(client, db_session, tmp_path, content, filename, mime, status):
    result = upload(client, headers(db_session), content=content, filename=filename, mime=mime)
    assert result.status_code == status
    assert not list(tmp_path.rglob("*.jpg"))
    assert not db_session.scalars(select(SupplierBuildingPhoto)).all()


def test_collection_roles_and_isolation(client, db_session):
    assert client.get(PATH).status_code == 401
    for email in ("buyer@batimatch.ma", "admin@batimatch.ma"):
        auth = headers(db_session, email)
        assert client.get(PATH, headers=auth).status_code == 403
        assert upload(client, auth).status_code == 403
    owner, other = headers(db_session), headers(db_session, "ventes@maghreb-acier.ma")
    upload(client, owner)
    assert client.get(PATH, headers=other).json()["photos"] == []
    assert client.delete(PATH, headers=other).status_code == 200
    assert len(client.get(PATH, headers=owner).json()["photos"]) == 1


def test_database_failure_removes_new_file(client, db_session, tmp_path, monkeypatch):
    def fail():
        raise RuntimeError("Simulated database failure")
    monkeypatch.setattr(db_session, "commit", fail)
    with pytest.raises(RuntimeError, match="Simulated database failure"):
        upload(client, headers(db_session))
    assert not list(tmp_path.rglob("*.jpg"))


@pytest.mark.parametrize("format,mime,extension", [("PNG", "image/png", "png"), ("WEBP", "image/webp", "webp")])
def test_supported_photo_formats_are_normalized(client, db_session, format, mime, extension):
    image = Image.new("RGB", (80, 48), "orange")
    source = BytesIO()
    image.save(source, format=format)
    result = upload(client, headers(db_session), content=source.getvalue(), filename=f"photo.{extension}", mime=mime)
    assert result.status_code == 200
    media = db_session.get(MediaFile, result.json()["photos"][0]["media_file_id"])
    assert media.mime_type == "image/jpeg" and media.original_filename.endswith(".jpg")


def test_animated_and_large_pixel_photos_rejected(client, db_session):
    import struct
    import zlib
    owner = headers(db_session)
    source = BytesIO()
    image = Image.new("RGB", (32, 32), "red")
    image.save(source, format="PNG", save_all=True, append_images=[Image.new("RGB", (32, 32), "blue")], duration=100)
    assert upload(client, owner, content=source.getvalue(), filename="animated.png", mime="image/png").status_code == 400
    source = BytesIO()
    image.save(source, format="PNG")
    data = bytearray(source.getvalue())
    data[16:24] = struct.pack(">II", 5000, 5000)
    data[29:33] = struct.pack(">I", zlib.crc32(data[12:29]))
    assert upload(client, owner, content=bytes(data), filename="large.png", mime="image/png").status_code == 400
