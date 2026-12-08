import uuid
from pathlib import Path
from xml.etree import ElementTree

from app.models.catalogue import Category, Product
from app.models.identity import MediaFile
from app.services.category_images import ILLUSTRATED_CATEGORIES, category_image_url

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def login(client, email):
    response = client.post("/api/auth/login", json={"email": email, "password": "BatiMatch2026!"})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def upload(client, headers, purpose="category_image"):
    return client.post("/api/files/upload", headers=headers, data={"purpose": purpose},
                       files={"file": ("category.png", PNG_BYTES, "image/png")})


def test_starter_images_exist_and_unknown_categories_use_generic():
    root = Path(__file__).resolve().parents[2] / "frontend/public/images/products/categories"
    for slug in ILLUSTRATED_CATEGORIES | {"materiaux"}:
        svg = ElementTree.parse(root / f"{slug}.svg").getroot()
        assert svg.tag == "{http://www.w3.org/2000/svg}svg"
    category = Category(slug="../../unexpected", name_fr="Nouveau matériau")
    assert category_image_url(category) == "/images/products/categories/materiaux.svg"


def test_supplier_category_image_assignment_and_upload_guards(client):
    supplier = login(client, "contact@atlas-materiaux.ma")
    for purpose in ("product_image", "category_image"):
        assert upload(client, supplier, purpose).status_code == 403
    categories = client.get("/api/public/categories").json()
    first = next(c for c in categories if c["slug"] == "ciment-beton")
    second = next(c for c in categories if c["slug"] == "briques-blocs")
    payload = {"category_slug": first["slug"], "name": "Category Image Test", "unit": "sac"}
    made = client.post("/api/supplier/products", headers=supplier, json=payload)
    assert made.status_code == 201
    product = made.json()
    assert product["image_url"] == first["image_url"]
    assert product["image_file_id"] is None
    changed = client.put(f"/api/supplier/products/{product['id']}", headers=supplier,
                         json={**payload, "category_slug": second["slug"]})
    assert changed.status_code == 200
    assert changed.json()["image_url"] == second["image_url"]
    injected = client.put(f"/api/supplier/products/{product['id']}", headers=supplier,
                          json={**payload, "image_file_id": str(uuid.uuid4())})
    assert injected.status_code == 422
    assert client.put(f"/api/admin/categories/{first['id']}/image", headers=supplier,
                      json={"image_file_id": None}).status_code == 403


def test_admin_category_images_propagate_and_shared_media_is_retained(client, db_session):
    supplier = login(client, "contact@atlas-materiaux.ma")
    admin = login(client, "admin@batimatch.ma")
    categories = client.get("/api/admin/categories", headers=admin).json()
    cement = next(c for c in categories if c["slug"] == "ciment-beton")
    bricks = next(c for c in categories if c["slug"] == "briques-blocs")
    assert cement["image_url"].endswith("/ciment-beton.svg")

    wrong_purpose = upload(client, supplier, "supplier_logo").json()
    endpoint = f"/api/admin/categories/{cement['id']}/image"
    assert client.put(endpoint, headers=admin, json={"image_file_id": wrong_purpose["id"]}).status_code == 400
    assert client.put(endpoint, headers=admin, json={"image_file_id": str(uuid.uuid4())}).status_code == 400

    # A legacy per-product image must no longer override its category.
    made = client.post("/api/supplier/products", headers=supplier, json={
        "category_slug": "ciment-beton", "name": "SharedCategoryImageTest", "unit": "sac",
    }).json()
    product = db_session.get(Product, uuid.UUID(made["id"]))
    product.image_file_id = uuid.UUID(wrong_purpose["id"])
    db_session.flush()

    first_upload = upload(client, admin)
    assert first_upload.status_code == 201
    first = first_upload.json()
    result = client.put(endpoint, headers=admin, json={"image_file_id": first["id"]})
    assert result.status_code == 200
    assert result.json()["image_url"] == first["url"]
    assert client.delete(f"/api/files/{first['id']}", headers=admin).status_code == 409
    public_category = next(c for c in client.get("/api/public/categories").json() if c["id"] == cement["id"])
    assert public_category["image_url"] == first["url"]
    products = client.get("/api/supplier/products", headers=supplier).json()
    assert all(p["image_url"] == first["url"] for p in products if p["category_slug"] == "ciment-beton")
    public_products = client.get("/api/public/materials?category=ciment-beton").json()["items"]
    assert public_products
    assert all(p["image_url"] == first["url"] for p in public_products)
    profile = client.get("/api/supplier/profile", headers=supplier).json()
    detail = client.get(f"/api/public/suppliers/{profile['slug']}").json()
    assert all(p["image_url"] == first["url"] for p in detail["products"] if p["category_slug"] == "ciment-beton")
    asked = client.post(f"/api/public/suppliers/{profile['slug']}/ask",
                        json={"question": "Avez-vous SharedCategoryImageTest ?"}).json()
    assert asked["matched_products"][0]["image_url"] == first["url"]

    # Multiple category references protect an image during replacement.
    brick_endpoint = f"/api/admin/categories/{bricks['id']}/image"
    assert client.put(brick_endpoint, headers=admin, json={"image_file_id": first["id"]}).status_code == 200
    replacement = upload(client, admin).json()
    assert client.put(endpoint, headers=admin, json={"image_file_id": replacement["id"]}).status_code == 200
    assert db_session.get(MediaFile, uuid.UUID(first["id"])) is not None
    reset = client.put(brick_endpoint, headers=admin, json={"image_file_id": None})
    assert reset.status_code == 200
    assert reset.json()["image_url"].endswith("/briques-blocs.svg")
    assert client.get(f"/api/files/{first['id']}").status_code == 404
    # Removing a product never deletes the image owned by its category.
    assert client.delete(f"/api/supplier/products/{made['id']}", headers=supplier).status_code == 204
    assert client.get(f"/api/files/{replacement['id']}").status_code == 200
    reset = client.put(endpoint, headers=admin, json={"image_file_id": None})
    assert reset.json()["image_url"].endswith("/ciment-beton.svg")
    assert client.get(f"/api/files/{replacement['id']}").status_code == 404
