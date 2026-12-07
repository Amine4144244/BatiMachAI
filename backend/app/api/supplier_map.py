import math

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.catalogue import Category, Product, Supplier, SupplierBuildingModel, SupplierDeliveryZone, VerificationStatus
from app.models.identity import User, UserRole
from app.schemas.supplier_map import SupplierMapCluster, SupplierMapPoint, SupplierMapResponse
from app.services.media import load_media_urls

router = APIRouter(prefix="/api/suppliers", tags=["supplier-map"])


@router.get("/map", response_model=SupplierMapResponse)
def list_supplier_map(
    response: Response,
    west: float = Query(ge=-180, le=180, allow_inf_nan=False),
    south: float = Query(ge=-90, le=90, allow_inf_nan=False),
    east: float = Query(ge=-180, le=180, allow_inf_nan=False),
    north: float = Query(ge=-90, le=90, allow_inf_nan=False),
    limit: int = Query(default=100, ge=1, le=200),
    q: str | None = Query(default=None, max_length=150),
    city: str | None = Query(default=None, max_length=100),
    region: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=100),
    supplier_type: str | None = Query(default=None, max_length=64),
    delivery_available: bool = False,
    _user: User = Depends(require_roles(UserRole.BUYER)),
    db: Session = Depends(get_db),
):
    """Return approved map points, or bounded clusters when the viewport is dense.

    Bounds use west,south,east,north order. west > east crosses the antimeridian.
    Clusters are viewport-relative geographic grid cells; zooming in requests a
    smaller viewport and reveals individual supplier points.
    """
    if south >= north or west == east or (west == 180 and east == -180):
        raise HTTPException(status_code=422, detail="Emprise géographique vide ou inversée.")
    response.headers["Cache-Control"] = "private, no-store"
    stmt = select(Supplier).where(
        Supplier.is_active.is_(True),
        Supplier.verification_status == VerificationStatus.VERIFIED,
        Supplier.location_review_status == "approved",
        Supplier.location_consent_at.is_not(None),
        Supplier.location_withdrawn_at.is_(None),
        Supplier.latitude.is_not(None),
        Supplier.longitude.is_not(None),
        Supplier.latitude.between(south, north),
    )
    if west < east:
        stmt = stmt.where(Supplier.longitude.between(west, east))
    else:
        stmt = stmt.where(or_(Supplier.longitude >= west, Supplier.longitude <= east))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(
            Supplier.name.ilike(pattern), Supplier.description.ilike(pattern),
            Supplier.city.ilike(pattern),
            Supplier.products.any(Product.is_active.is_(True) & Product.name.ilike(pattern)),
        ))
    if city and city.strip():
        stmt = stmt.where(or_(
            Supplier.city.ilike(city.strip()),
            Supplier.delivery_zones.any(
                SupplierDeliveryZone.city.ilike(city.strip())
                & SupplierDeliveryZone.delivery_available.is_(True)
            ),
        ))
    if region and region.strip():
        stmt = stmt.where(Supplier.region.ilike(region.strip()))
    if category and category.strip():
        stmt = stmt.where(Supplier.products.any(
            Product.is_active.is_(True)
            & Product.category.has(Category.slug == category.strip())
        ))
    if supplier_type and supplier_type.strip():
        stmt = stmt.where(Supplier.supplier_type == supplier_type.strip())
    if delivery_available:
        stmt = stmt.where(Supplier.delivery_zones.any(SupplierDeliveryZone.delivery_available.is_(True)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    result = dict(bbox=(west, south, east, north), limit=limit, total=total, items=[], clusters=[])
    if total > limit:
        # SQL aggregation avoids loading every supplier or product into Python.
        points = stmt.with_only_columns(Supplier.latitude, Supplier.longitude).subquery()
        longitude = points.c.longitude
        width = east - west
        if west > east:
            longitude = case((longitude < west, longitude + 360), else_=longitude)
            width += 360
        columns = math.isqrt(limit)
        rows = limit // columns
        x = func.least(columns - 1, func.floor((longitude - west) / width * columns)).label("x")
        y = func.least(rows - 1, func.floor((points.c.latitude - south) / (north - south) * rows)).label("y")
        aggregates = db.execute(
            select(x, y, func.avg(points.c.latitude), func.avg(longitude), func.count())
            .group_by(x, y).order_by(x, y)
        ).all()
        for column, row, latitude, lng, count in aggregates:
            result["clusters"].append(SupplierMapCluster(
                id=f"{int(column)}:{int(row)}", latitude=latitude,
                longitude=lng - 360 if lng > 180 else lng, count=count,
            ))
        return SupplierMapResponse(mode="clusters", **result)

    suppliers = db.scalars(stmt.order_by(Supplier.name, Supplier.id).limit(limit)).all()
    building_images = load_media_urls(db, [s.building_image_file_id for s in suppliers])
    categories: dict = {supplier.id: [] for supplier in suppliers}
    model_data: dict = {}
    if suppliers:
        pairs = db.execute(
            select(Product.supplier_id, Category.name_fr)
            .join(Category, Product.category_id == Category.id)
            .where(Product.supplier_id.in_(categories), Product.is_active.is_(True))
            .distinct().order_by(Category.name_fr)
        ).all()
        for supplier_id, name in pairs:
            categories[supplier_id].append(name)
        model_data = {supplier_id: (model_id, spec.get("front_bearing_deg", 0))
            for supplier_id, model_id, spec in db.execute(select(
                SupplierBuildingModel.supplier_id, SupplierBuildingModel.id, SupplierBuildingModel.spec)
            .join(Supplier, Supplier.id == SupplierBuildingModel.supplier_id)
            .where(SupplierBuildingModel.supplier_id.in_(categories), SupplierBuildingModel.status == "approved",
                   SupplierBuildingModel.source_consent_at == Supplier.building_photo_consent_at,
                   SupplierBuildingModel.public_key.is_not(None))).all()}
    result["items"] = [SupplierMapPoint(
        id=s.id, name=s.name, slug=s.slug, city=s.city, supplier_type=s.supplier_type,
        categories=categories[s.id], latitude=s.latitude, longitude=s.longitude,
        location_precision=s.location_precision, location_label=s.location_label,
        building_image_url=building_images.get(s.building_image_file_id) if s.building_image_file_id else None,
        model_url=f"/api/building-models/{model_data[s.id][0]}/public" if s.id in model_data else None,
        model_bearing_deg=model_data[s.id][1] if s.id in model_data else None,
    ) for s in suppliers]
    return SupplierMapResponse(mode="points", **result)
