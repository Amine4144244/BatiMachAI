import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_admin
from app.core.database import get_db
from app.models.catalogue import (
    Category,
    Product,
    Supplier,
    SupplierMember,
    VerificationStatus,
)
from app.models.identity import MediaFile, User
from app.models.operations import AuditLog, Notification
from app.models.procurement import Quotation, RFQ
from app.schemas.admin import (
    AdminAuditLogRow,
    AdminCategoryRow,
    AdminDocumentItem,
    AdminOverviewResponse,
    AdminProductRow,
    AdminRFQRow,
    AdminSupplierRow,
    AdminUserRow,
    AdminVerificationItem,
    CategoryUpsertRequest,
    CategoryImageRequest,
    ToggleActiveRequest,
    VerifySupplierRequest,
)

from app.services.category_images import category_image_url
from app.services.media import collect_unused_media_key, load_media_urls
from app.services.storage import StorageService, get_storage_service

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _category_row(cat: Category, media_urls: dict[uuid.UUID, str]) -> AdminCategoryRow:
    return AdminCategoryRow.model_validate(cat).model_copy(update={"image_url": category_image_url(cat, media_urls)})


class SupplierLocationReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["approve", "reject"]
    note: str | None = Field(default=None, max_length=1000)


def _record_audit(
    db: Session,
    actor: User,
    action: str,
    entity_type: str,
    entity_id: str,
    details: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details or {},
        )
    )


@router.get("/overview", response_model=AdminOverviewResponse)
def get_admin_overview(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users_count = db.scalar(select(func.count(User.id))) or 0
    suppliers_count = db.scalar(select(func.count(Supplier.id))) or 0
    verified_count = (
        db.scalar(
            select(func.count(Supplier.id)).where(
                Supplier.verification_status == VerificationStatus.VERIFIED
            )
        )
        or 0
    )
    pending_count = (
        db.scalar(
            select(func.count(Supplier.id)).where(
                Supplier.verification_status.in_(
                    [
                        VerificationStatus.PENDING,
                        VerificationStatus.UNDER_REVIEW,
                        VerificationStatus.NEEDS_INFO,
                    ]
                )
            )
        )
        or 0
    )
    active_products_count = (
        db.scalar(select(func.count(Product.id)).where(Product.is_active.is_(True))) or 0
    )
    rfqs_count = db.scalar(select(func.count(RFQ.id))) or 0
    quotations_count = db.scalar(select(func.count(Quotation.id))) or 0

    logs = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(8)).all()
    actor_ids = {l.actor_user_id for l in logs if l.actor_user_id}
    actor_emails: dict[uuid.UUID, str] = {}
    if actor_ids:
        actors = db.scalars(select(User).where(User.id.in_(actor_ids))).all()
        actor_emails = {a.id: a.email for a in actors}

    return AdminOverviewResponse(
        users_count=int(users_count),
        suppliers_count=int(suppliers_count),
        verified_suppliers_count=int(verified_count),
        pending_verification_count=int(pending_count),
        active_products_count=int(active_products_count),
        rfqs_count=int(rfqs_count),
        quotations_count=int(quotations_count),
        recent_audit_logs=[
            AdminAuditLogRow(
                id=l.id,
                actor_email=actor_emails.get(l.actor_user_id) if l.actor_user_id else None,
                action=l.action,
                entity_type=l.entity_type,
                entity_id=l.entity_id,
                details=l.details or {},
                created_at=l.created_at,
            )
            for l in logs
        ],
    )


@router.get("/verification-queue", response_model=list[AdminVerificationItem])
def list_verification_queue(
    status_filter: VerificationStatus | None = Query(default=None, alias="status"),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Supplier)
        .options(selectinload(Supplier.documents))
        .order_by(Supplier.created_at.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(Supplier.verification_status == status_filter)
    else:
        stmt = stmt.where(
            Supplier.verification_status.in_(
                [
                    VerificationStatus.PENDING,
                    VerificationStatus.UNDER_REVIEW,
                    VerificationStatus.NEEDS_INFO,
                ]
            )
        )

    suppliers = db.scalars(stmt).all()
    file_ids = {d.media_file_id for s in suppliers for d in s.documents}
    media_map: dict[uuid.UUID, MediaFile] = {}
    if file_ids:
        files = db.scalars(select(MediaFile).where(MediaFile.id.in_(file_ids))).all()
        media_map = {f.id: f for f in files}

    return [
        AdminVerificationItem(
            supplier_id=s.id,
            name=s.name,
            slug=s.slug,
            city=s.city,
            region=s.region,
            supplier_type=s.supplier_type,
            email=s.email,
            phone=s.phone,
            verification_status=s.verification_status,
            verification_notes=s.verification_notes,
            created_at=s.created_at,
            documents=[
                AdminDocumentItem(
                    id=d.id,
                    media_file_id=d.media_file_id,
                    doc_type=d.doc_type,
                    status=d.status,
                    original_filename=media_map[d.media_file_id].original_filename
                    if d.media_file_id in media_map
                    else "document",
                    download_url=f"/api/files/{d.media_file_id}",
                    created_at=d.created_at,
                )
                for d in s.documents
            ],
        )
        for s in suppliers
    ]


@router.post("/suppliers/{supplier_id}/verify")
def verify_supplier(
    supplier_id: uuid.UUID,
    payload: VerifySupplierRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    sup = db.scalar(
        select(Supplier)
        .where(Supplier.id == supplier_id)
        .options(selectinload(Supplier.documents))
    )
    if not sup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fournisseur introuvable.")

    action_map = {
        "approve": VerificationStatus.VERIFIED,
        "reject": VerificationStatus.REJECTED,
        "needs_info": VerificationStatus.NEEDS_INFO,
    }
    new_status = action_map[payload.action]
    sup.verification_status = new_status
    sup.verification_notes = payload.note.strip() if payload.note else None

    now = datetime.now(timezone.utc)
    for doc in sup.documents:
        if payload.action == "approve":
            doc.status = "approved"
        elif payload.action == "reject":
            doc.status = "rejected"
        doc.review_note = sup.verification_notes
        doc.reviewed_by_user_id = admin.id
        doc.reviewed_at = now

    members = db.scalars(
        select(SupplierMember).where(SupplierMember.supplier_id == sup.id)
    ).all()
    title_by_status = {
        VerificationStatus.VERIFIED: "Entreprise vérifiée sur BatiMatch AI",
        VerificationStatus.REJECTED: "Demande de vérification refusée",
        VerificationStatus.NEEDS_INFO: "Complément d'information requis",
    }
    for m in members:
        db.add(
            Notification(
                user_id=m.user_id,
                kind="supplier_verification",
                title=title_by_status[new_status],
                body=sup.verification_notes or f"Statut mis à jour : {new_status.value}",
                link_url="/supplier/profile",
            )
        )

    _record_audit(
        db,
        admin,
        "supplier.verification_updated",
        "supplier",
        str(sup.id),
        {"action": payload.action, "status": new_status.value, "note": sup.verification_notes},
    )
    db.commit()
    return {"supplier_id": str(sup.id), "verification_status": new_status.value}


@router.get("/supplier-locations")
def list_supplier_location_queue(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    suppliers = db.scalars(select(Supplier).where(
        Supplier.location_review_status == "pending",
        Supplier.location_consent_at.is_not(None),
        Supplier.location_withdrawn_at.is_(None),
    ).order_by(Supplier.updated_at.desc(), Supplier.id).limit(100)).all()
    return [{"supplier_id": s.id, "name": s.name, "slug": s.slug, "city": s.city,
             "region": s.region, "latitude": s.latitude, "longitude": s.longitude,
             "precision": s.location_precision, "label": s.location_label,
             "submitted_at": s.updated_at} for s in suppliers]


@router.post("/suppliers/{supplier_id}/location-review")
def review_supplier_location(supplier_id: uuid.UUID, payload: SupplierLocationReviewRequest,
                             admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    sup = db.scalar(select(Supplier).where(Supplier.id == supplier_id).with_for_update())
    if not sup:
        raise HTTPException(status_code=404, detail="Fournisseur introuvable.")
    if (sup.location_review_status != "pending" or sup.location_consent_at is None
            or sup.location_withdrawn_at is not None or sup.latitude is None or sup.longitude is None):
        raise HTTPException(status_code=409, detail="Cette localisation n’attend pas de validation.")
    note = payload.note.strip() if payload.note else None
    if payload.action == "reject" and not note:
        raise HTTPException(status_code=422, detail="Indiquez la raison du refus.")
    sup.location_review_status = "approved" if payload.action == "approve" else "rejected"
    _record_audit(db, admin, f"supplier.location_{payload.action}", "supplier", str(sup.id),
                  {"precision": sup.location_precision, "label": sup.location_label, "note": note})
    db.commit()
    return {"supplier_id": str(sup.id), "location_review_status": sup.location_review_status}


@router.get("/suppliers", response_model=list[AdminSupplierRow])
def list_admin_suppliers(
    q: str | None = Query(default=None, max_length=150),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(Supplier).options(selectinload(Supplier.products)).order_by(Supplier.created_at.desc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(Supplier.name.ilike(pat), Supplier.city.ilike(pat)))
    suppliers = db.scalars(stmt).all()
    return [
        AdminSupplierRow(
            id=s.id,
            name=s.name,
            slug=s.slug,
            city=s.city,
            supplier_type=s.supplier_type,
            verification_status=s.verification_status,
            is_active=s.is_active,
            products_count=len(s.products),
            created_at=s.created_at,
        )
        for s in suppliers
    ]


@router.patch("/suppliers/{supplier_id}")
def toggle_supplier_active(
    supplier_id: uuid.UUID,
    payload: ToggleActiveRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    sup = db.scalar(select(Supplier).where(Supplier.id == supplier_id))
    if not sup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fournisseur introuvable.")
    sup.is_active = payload.is_active
    _record_audit(
        db,
        admin,
        "supplier.active_toggled",
        "supplier",
        str(sup.id),
        {"is_active": payload.is_active},
    )
    db.commit()
    return {"id": str(sup.id), "is_active": sup.is_active}


@router.get("/users", response_model=list[AdminUserRow])
def list_admin_users(
    q: str | None = Query(default=None, max_length=150),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = select(User).order_by(User.created_at.desc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.email.ilike(pat), User.full_name.ilike(pat)))
    return [AdminUserRow.model_validate(u) for u in db.scalars(stmt).all()]


@router.patch("/users/{user_id}")
def toggle_user_active(
    user_id: uuid.UUID,
    payload: ToggleActiveRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if user_id == admin.id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vous ne pouvez pas désactiver votre propre compte administrateur.",
        )
    user = db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Utilisateur introuvable.")
    user.is_active = payload.is_active
    _record_audit(
        db,
        admin,
        "user.active_toggled",
        "user",
        str(user.id),
        {"is_active": payload.is_active},
    )
    db.commit()
    return {"id": str(user.id), "is_active": user.is_active}


@router.get("/products", response_model=list[AdminProductRow])
def list_admin_products(
    q: str | None = Query(default=None, max_length=150),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(selectinload(Product.supplier), selectinload(Product.category))
        .order_by(Product.updated_at.desc())
    )
    if q and q.strip():
        stmt = stmt.where(Product.name.ilike(f"%{q.strip()}%"))
    prods = db.scalars(stmt).all()
    return [
        AdminProductRow(
            id=p.id,
            name=p.name,
            supplier_name=p.supplier.name if p.supplier else "",
            category_name=p.category.name_fr if p.category else "",
            unit=p.unit,
            price_confirmed=p.price_confirmed,
            price_negotiable=p.price_negotiable,
            unit_price=str(p.unit_price) if p.unit_price is not None else None,
            is_active=p.is_active,
            updated_at=p.updated_at,
        )
        for p in prods
    ]


@router.patch("/products/{product_id}")
def toggle_product_active(
    product_id: uuid.UUID,
    payload: ToggleActiveRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prod = db.scalar(select(Product).where(Product.id == product_id))
    if not prod:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable.")
    prod.is_active = payload.is_active
    _record_audit(
        db,
        admin,
        "product.active_toggled",
        "product",
        str(prod.id),
        {"is_active": payload.is_active},
    )
    db.commit()
    return {"id": str(prod.id), "is_active": prod.is_active}


@router.get("/categories", response_model=list[AdminCategoryRow])
def list_admin_categories(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cats = db.scalars(select(Category).order_by(Category.sort_order.asc())).all()
    media_urls = load_media_urls(db, [c.image_file_id for c in cats])
    return [_category_row(c, media_urls) for c in cats]


@router.post("/categories", response_model=AdminCategoryRow, status_code=status.HTTP_201_CREATED)
def create_admin_category(
    payload: CategoryUpsertRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    slug = payload.slug.strip().lower()
    if db.scalar(select(Category).where(Category.slug == slug)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Slug catégorie déjà utilisé.")
    cat = Category(
        slug=slug,
        name_fr=payload.name_fr.strip(),
        name_ar=payload.name_ar.strip() if payload.name_ar else None,
        description_fr=payload.description_fr.strip() if payload.description_fr else None,
        synonyms=[s.strip() for s in payload.synonyms if s.strip()],
        sort_order=payload.sort_order,
        is_active=payload.is_active,
    )
    db.add(cat)
    db.flush()
    _record_audit(db, admin, "category.created", "category", str(cat.id), {"slug": slug})
    db.commit()
    db.refresh(cat)
    return _category_row(cat, load_media_urls(db, [cat.image_file_id]))


@router.patch("/categories/{category_id}", response_model=AdminCategoryRow)
def update_admin_category(
    category_id: uuid.UUID,
    payload: CategoryUpsertRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.scalar(select(Category).where(Category.id == category_id))
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catégorie introuvable.")
    cat.name_fr = payload.name_fr.strip()
    cat.name_ar = payload.name_ar.strip() if payload.name_ar else None
    cat.description_fr = payload.description_fr.strip() if payload.description_fr else None
    cat.synonyms = [s.strip() for s in payload.synonyms if s.strip()]
    cat.sort_order = payload.sort_order
    cat.is_active = payload.is_active
    _record_audit(db, admin, "category.updated", "category", str(cat.id), {"slug": cat.slug})
    db.commit()
    db.refresh(cat)
    return _category_row(cat, load_media_urls(db, [cat.image_file_id]))



@router.put("/categories/{category_id}/image", response_model=AdminCategoryRow)
def set_category_image(
    category_id: uuid.UUID,
    payload: CategoryImageRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    cat = db.scalar(select(Category).where(Category.id == category_id).with_for_update())
    if not cat:
        raise HTTPException(404, "Catégorie introuvable.")
    if payload.image_file_id:
        media = db.get(MediaFile, payload.image_file_id)
        if not media or not media.is_public or media.purpose != "category_image":
            raise HTTPException(400, "Image de catégorie invalide.")
    old_image_id = cat.image_file_id
    cat.image_file_id = payload.image_file_id
    stale_key = collect_unused_media_key(db, old_image_id) if old_image_id != cat.image_file_id else None
    _record_audit(db, admin, "category.image_updated", "category", str(cat.id),
                  {"image_file_id": str(cat.image_file_id) if cat.image_file_id else None})
    db.commit()
    if stale_key:
        storage.delete(stale_key)
    db.refresh(cat)
    return _category_row(cat, load_media_urls(db, [cat.image_file_id]))


@router.get("/rfqs", response_model=list[AdminRFQRow])
def list_admin_rfqs(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rfqs = db.scalars(
        select(RFQ)
        .options(selectinload(RFQ.invitations), selectinload(RFQ.quotations))
        .order_by(RFQ.created_at.desc())
        .limit(100)
    ).all()
    buyer_ids = {r.buyer_user_id for r in rfqs}
    buyers: dict[uuid.UUID, User] = {}
    if buyer_ids:
        buyers = {
            u.id: u for u in db.scalars(select(User).where(User.id.in_(buyer_ids))).all()
        }
    return [
        AdminRFQRow(
            id=r.id,
            reference=r.reference,
            title=r.title,
            buyer_name=buyers[r.buyer_user_id].full_name if r.buyer_user_id in buyers else "",
            delivery_city=r.delivery_city,
            status=r.status,
            invited_count=len(r.invitations),
            quotes_count=len(r.quotations),
            created_at=r.created_at,
        )
        for r in rfqs
    ]


@router.get("/audit-logs", response_model=list[AdminAuditLogRow])
def list_admin_audit_logs(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    logs = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(100)).all()
    actor_ids = {l.actor_user_id for l in logs if l.actor_user_id}
    actor_emails: dict[uuid.UUID, str] = {}
    if actor_ids:
        actor_emails = {
            u.id: u.email for u in db.scalars(select(User).where(User.id.in_(actor_ids))).all()
        }
    return [
        AdminAuditLogRow(
            id=l.id,
            actor_email=actor_emails.get(l.actor_user_id) if l.actor_user_id else None,
            action=l.action,
            entity_type=l.entity_type,
            entity_id=l.entity_id,
            details=l.details or {},
            created_at=l.created_at,
        )
        for l in logs
    ]
