import re
import unicodedata
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_supplier, require_verified_supplier
from app.core.database import get_db
from app.models.catalogue import (
    Category,
    Product,
    Supplier,
    SupplierDeliveryZone,
    SupplierDocument,
    SupplierMember,
    VerificationStatus,
)
from app.models.identity import MediaFile, User
from app.models.operations import Notification, SupplierViewEvent
from app.models.procurement import (
    InvitationStatus,
    Quotation,
    QuotationItem,
    QuotationStatus,
    ReturnRequest,
    RFQ,
    RFQInvitation,
    RFQStatus,
)
from app.schemas.commercial import (
    CommercialTerms,
    ReturnRequestResponse,
    ReturnRequestStatus,
    ReturnRequestUpdateStatus,
    has_commercial_terms,
    normalize_commercial_terms,
)
from app.schemas.supplier import (
    ActivitySeriesPoint,
    CategoryOption,
    CityDemandPoint,
    DeliveryZoneResponse,
    KpiMetric,
    MonthlyActivityPoint,
    ProductPerformancePoint,
    ReturnReasonBreakdown,
    SupplierLocationInput,
    SupplierLocationResponse,
    SubmitQuotationRequest,
    SupplierAnalyticsResponse,
    SupplierDocumentInput,
    SupplierDocumentResponse,
    SupplierInvitationSummary,
    SupplierOverviewResponse,
    SupplierProductInput,
    SupplierProductResponse,
    SupplierProfileResponse,
    SupplierProfileUpdateRequest,
    SupplierQuotationResponse,
    SupplierRequestDetailResponse,
)
from app.services.category_images import category_image_url
from app.services.media import load_media_urls
from app.services.category_images import category_image_url
from app.services.media import collect_unused_media_key, load_media_urls
from app.services.storage import StorageService, get_storage_service

router = APIRouter(prefix="/api/supplier", tags=["supplier"])


def _slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-zA-Z0-9]+", "-", norm.lower()).strip("-") or "produit"


def _resolve_supplier(db: Session, user: User) -> Supplier:
    membership = db.scalar(
        select(SupplierMember).where(SupplierMember.user_id == user.id)
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Aucun profil fournisseur associé à ce compte.",
        )
    supplier = db.scalar(
        select(Supplier)
        .where(Supplier.id == membership.supplier_id)
        .options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.documents),
            selectinload(Supplier.products).selectinload(Product.category),
        )
    )
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profil fournisseur introuvable.",
        )
    return supplier


def calculate_quotation_totals(payload: SubmitQuotationRequest) -> tuple[Decimal, Decimal, Decimal, list[Decimal]]:
    """Deterministically compute line totals, HT subtotal, TVA, and TTC total."""
    line_totals: list[Decimal] = []
    for it in payload.items:
        lt = (it.quantity * it.unit_price).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        line_totals.append(lt)

    subtotal_ht = sum(line_totals, Decimal("0.00")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    delivery_fee = payload.delivery_fee.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    taxable_base = subtotal_ht + delivery_fee
    tax_amount = (taxable_base * payload.tax_rate / Decimal("100")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    total_ttc = (taxable_base + tax_amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return subtotal_ht, tax_amount, total_ttc, line_totals


def _serialize_quotation(q: Quotation) -> SupplierQuotationResponse:
    return SupplierQuotationResponse(
        id=q.id,
        rfq_id=q.rfq_id,
        rfq_reference=q.rfq.reference,
        rfq_title=q.rfq.title,
        delivery_city=q.rfq.delivery_city,
        reference=q.reference,
        subtotal_ht=q.subtotal_ht,
        delivery_fee=q.delivery_fee,
        tax_rate=q.tax_rate,
        tax_amount=q.tax_amount,
        total_ttc=q.total_ttc,
        currency=q.currency,
        delivery_lead_days=q.delivery_lead_days,
        valid_until=q.valid_until,
        notes=q.notes,
        commercial_terms_snapshot=normalize_commercial_terms(q.commercial_terms_snapshot)
        if q.commercial_terms_snapshot
        else None,
        revision_count=q.revision_count,
        buyer_negotiation_note=q.buyer_negotiation_note,
        buyer_negotiation_at=q.buyer_negotiation_at,
        status=q.status,
        submitted_at=q.submitted_at,
        items=[
            {
                "id": str(it.id),
                "rfq_item_id": str(it.rfq_item_id) if it.rfq_item_id else None,
                "description": it.description,
                "quantity": float(it.quantity),
                "unit": it.unit,
                "unit_price": float(it.unit_price),
                "line_total": float(it.line_total),
            }
            for it in q.items
        ],
    )


def _validate_public_media(
    db: Session,
    media_id: uuid.UUID,
    expected_purpose: str,
    current_user: User,
    existing_media_id: uuid.UUID | None = None,
) -> uuid.UUID:
    """Verify an uploaded MediaFile exists, is public, matches purpose, and belongs to the caller."""
    media = db.scalar(select(MediaFile).where(MediaFile.id == media_id))
    if (
        not media
        or not media.is_public
        or media.purpose != expected_purpose
        or (media.uploaded_by_user_id != current_user.id and media.id != existing_media_id)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fichier image invalide ou non autorisé.",
        )
    return media.id


def _serialize_product(
    p: Product,
    media_urls: dict[uuid.UUID, str] | None = None,
) -> SupplierProductResponse:
    image_url = category_image_url(p.category, media_urls)
    return SupplierProductResponse(
        id=p.id,
        category_id=p.category_id,
        category_slug=p.category.slug,
        category_name=p.category.name_fr,
        name=p.name,
        slug=p.slug,
        description=p.description,
        specifications=p.specifications or {},
        unit=p.unit,
        min_order_qty=p.min_order_qty,
        price_confirmed=p.price_confirmed,
        price_negotiable=p.price_negotiable,
        unit_price=p.unit_price,
        currency=p.currency,
        availability_status=p.availability_status,
        stock_quantity=p.stock_quantity,
        image_file_id=None,
        image_url=image_url,
        price_updated_at=p.price_updated_at,
        is_active=p.is_active,
        updated_at=p.updated_at,
    )


@router.get("/overview", response_model=SupplierOverviewResponse)
def get_supplier_overview(
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)

    checks = [
        bool(sup.description),
        bool(sup.phone),
        bool(sup.address),
        bool(sup.payment_terms),
        len(sup.delivery_zones) > 0,
        len([p for p in sup.products if p.is_active]) > 0,
        len(sup.documents) > 0,
    ]
    completion = round((sum(1 for c in checks if c) / len(checks)) * 100)

    invitations = db.scalars(
        select(RFQInvitation)
        .where(RFQInvitation.supplier_id == sup.id)
        .options(selectinload(RFQInvitation.rfq).selectinload(RFQ.items))
        .order_by(RFQInvitation.created_at.desc())
    ).all()

    quotations = db.scalars(
        select(Quotation)
        .where(Quotation.supplier_id == sup.id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
        .order_by(Quotation.submitted_at.desc())
    ).all()

    active_products = [p for p in sup.products if p.is_active]
    unconfirmed_count = sum(1 for p in active_products if p.unit_price is None)

    recent_requests = [
        SupplierInvitationSummary(
            invitation_id=inv.id,
            rfq_id=inv.rfq.id,
            rfq_reference=inv.rfq.reference,
            rfq_title=inv.rfq.title,
            items_summary=", ".join(
                f"{it.quantity:g} {it.unit} {it.product_name}" for it in inv.rfq.items[:2]
            ),
            delivery_city=inv.rfq.delivery_city,
            deadline_date=inv.rfq.deadline_date,
            invitation_status=inv.status,
            rfq_status=inv.rfq.status,
            created_at=inv.created_at,
        )
        for inv in invitations[:5]
    ]

    return SupplierOverviewResponse(
        supplier_name=sup.name,
        supplier_slug=sup.slug,
        verification_status=sup.verification_status,
        profile_completion_pct=completion,
        incoming_rfqs_count=len(invitations),
        pending_responses_count=sum(
            1 for inv in invitations if inv.status in (InvitationStatus.PENDING, InvitationStatus.VIEWED)
        ),
        submitted_quotations_count=len(quotations),
        accepted_quotations_count=sum(
            1 for q in quotations if q.status == QuotationStatus.ACCEPTED
        ),
        products_count=len(active_products),
        unconfirmed_price_products_count=unconfirmed_count,
        recent_requests=recent_requests,
        recent_quotations=[_serialize_quotation(q) for q in quotations[:5]],
    )


def _build_profile_response(db: Session, sup: Supplier) -> SupplierProfileResponse:
    public_media = load_media_urls(db, [sup.logo_file_id, sup.building_image_file_id])
    logo_url = public_media.get(sup.logo_file_id) if sup.logo_file_id else None

    doc_file_ids = [d.media_file_id for d in sup.documents]
    media_map: dict[uuid.UUID, MediaFile] = {}
    if doc_file_ids:
        files = db.scalars(select(MediaFile).where(MediaFile.id.in_(doc_file_ids))).all()
        media_map = {f.id: f for f in files}

    docs_out = [
        SupplierDocumentResponse(
            id=d.id,
            media_file_id=d.media_file_id,
            doc_type=d.doc_type,
            status=d.status,
            review_note=d.review_note,
            original_filename=media_map[d.media_file_id].original_filename
            if d.media_file_id in media_map
            else "document",
            download_url=media_map[d.media_file_id].url
            if d.media_file_id in media_map
            else f"/api/files/{d.media_file_id}",
            created_at=d.created_at,
        )
        for d in sup.documents
    ]

    return SupplierProfileResponse(
        id=sup.id,
        name=sup.name,
        slug=sup.slug,
        description=sup.description,
        supplier_type=sup.supplier_type,
        city=sup.city,
        region=sup.region,
        address=sup.address,
        phone=sup.phone,
        email=sup.email,
        website=sup.website,
        logo_file_id=sup.logo_file_id,
        logo_url=logo_url,
        building_image_file_id=sup.building_image_file_id,
        building_image_url=public_media.get(sup.building_image_file_id) if sup.building_image_file_id else None,
        verification_status=sup.verification_status,
        verification_notes=sup.verification_notes,
        payment_terms=sup.payment_terms,
        business_hours=sup.business_hours,
        commercial_terms=normalize_commercial_terms(sup.commercial_terms),
        delivery_zones=[DeliveryZoneResponse.model_validate(z) for z in sup.delivery_zones],
        documents=docs_out,
    )


@router.get("/location", response_model=SupplierLocationResponse)
def get_supplier_location(
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    return _resolve_supplier(db, current_user)


@router.put("/location", response_model=SupplierLocationResponse)
def set_supplier_location(
    payload: SupplierLocationInput,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    sup.latitude = payload.latitude
    sup.longitude = payload.longitude
    sup.location_precision = payload.location_precision
    sup.location_label = payload.location_label
    sup.location_consent_at = datetime.now(timezone.utc)
    sup.location_withdrawn_at = None
    # Company verification never approves a new or changed map location.
    sup.location_review_status = "pending"
    db.commit()
    db.refresh(sup)
    return sup


@router.delete("/location", response_model=SupplierLocationResponse)
def withdraw_supplier_location(
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    sup.latitude = sup.longitude = None
    sup.location_precision = sup.location_label = None
    sup.location_consent_at = None
    sup.location_review_status = "withdrawn"
    sup.location_withdrawn_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(sup)
    return sup


@router.get("/profile", response_model=SupplierProfileResponse)
def get_supplier_profile(
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    return _build_profile_response(db, sup)


@router.put("/profile", response_model=SupplierProfileResponse)
def update_supplier_profile(
    payload: SupplierProfileUpdateRequest,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    sup = _resolve_supplier(db, current_user)
    old_logo_id = sup.logo_file_id
    old_building_image_id = sup.building_image_file_id
    sup.name = payload.name.strip()
    sup.description = payload.description.strip() if payload.description else None
    sup.supplier_type = payload.supplier_type.strip()
    sup.city = payload.city.strip()
    sup.region = payload.region.strip()
    sup.address = payload.address.strip() if payload.address else None
    sup.phone = payload.phone.strip() if payload.phone else None
    sup.email = payload.email.strip() if payload.email else None
    sup.website = payload.website.strip() if payload.website else None
    sup.payment_terms = payload.payment_terms.strip() if payload.payment_terms else None
    sup.business_hours = payload.business_hours.strip() if payload.business_hours else None
    if payload.commercial_terms is not None:
        sup.commercial_terms = payload.commercial_terms.model_dump()

    if payload.logo_file_id:
        sup.logo_file_id = _validate_public_media(
            db,
            payload.logo_file_id,
            "supplier_logo",
            current_user,
            existing_media_id=sup.logo_file_id,
        )
    else:
        sup.logo_file_id = None

    if "building_image_file_id" in payload.model_fields_set:
        if payload.building_image_file_id:
            sup.building_image_file_id = _validate_public_media(
                db, payload.building_image_file_id, "supplier_building_cover", current_user,
                existing_media_id=sup.building_image_file_id,
            )
        else:
            sup.building_image_file_id = None

    # Replace delivery zones
    for z in list(sup.delivery_zones):
        db.delete(z)
    db.flush()
    for z_in in payload.delivery_zones:
        db.add(
            SupplierDeliveryZone(
                supplier_id=sup.id,
                city=z_in.city.strip(),
                region=z_in.region.strip(),
                delivery_available=z_in.delivery_available,
                estimated_delay_days=z_in.estimated_delay_days,
                min_order_note=z_in.min_order_note.strip() if z_in.min_order_note else None,
            )
        )

    stale_logo_key = (
        collect_unused_media_key(db, old_logo_id)
        if old_logo_id and old_logo_id != sup.logo_file_id
        else None
    )
    stale_building_image_key = (
        collect_unused_media_key(db, old_building_image_id)
        if old_building_image_id and old_building_image_id != sup.building_image_file_id
        else None
    )

    db.commit()
    if stale_logo_key:
        storage.delete(stale_logo_key)
    if stale_building_image_key:
        storage.delete(stale_building_image_key)
    refreshed = _resolve_supplier(db, current_user)
    return _build_profile_response(db, refreshed)


@router.post("/documents", response_model=SupplierDocumentResponse, status_code=status.HTTP_201_CREATED)
def attach_supplier_document(
    payload: SupplierDocumentInput,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    media = db.scalar(select(MediaFile).where(MediaFile.id == payload.media_file_id))
    if (
        not media
        or media.uploaded_by_user_id != current_user.id
        or media.purpose != "supplier_doc"
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Document média invalide.")

    doc = SupplierDocument(
        supplier_id=sup.id,
        media_file_id=media.id,
        doc_type=payload.doc_type.strip().lower(),
        status="pending",
    )
    db.add(doc)
    if sup.verification_status in (VerificationStatus.PENDING, VerificationStatus.NEEDS_INFO):
        sup.verification_status = VerificationStatus.UNDER_REVIEW
    db.commit()
    db.refresh(doc)

    return SupplierDocumentResponse(
        id=doc.id,
        media_file_id=doc.media_file_id,
        doc_type=doc.doc_type,
        status=doc.status,
        review_note=doc.review_note,
        original_filename=media.original_filename,
        download_url=media.url,
        created_at=doc.created_at,
    )


@router.get("/products", response_model=list[SupplierProductResponse])
def list_supplier_products(
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    products = db.scalars(
        select(Product)
        .where(Product.supplier_id == sup.id)
        .options(selectinload(Product.category))
        .order_by(Product.updated_at.desc())
    ).all()
    media_urls = load_media_urls(db, [p.category.image_file_id for p in products])
    return [_serialize_product(p, media_urls) for p in products]


@router.post("/products", response_model=SupplierProductResponse, status_code=status.HTTP_201_CREATED)
def create_supplier_product(
    payload: SupplierProductInput,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    category = db.scalar(select(Category).where(Category.slug == payload.category_slug))
    if not category:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Catégorie invalide.")

    base_slug = _slugify(payload.name)
    slug = base_slug
    idx = 2
    while db.scalar(select(Product.id).where(Product.supplier_id == sup.id, Product.slug == slug)):
        slug = f"{base_slug}-{idx}"
        idx += 1

    now = datetime.now(timezone.utc)
    prod = Product(
        supplier_id=sup.id,
        category_id=category.id,
        name=payload.name.strip(),
        slug=slug,
        description=payload.description.strip() if payload.description else None,
        specifications=payload.specifications or {},
        unit=payload.unit.strip(),
        min_order_qty=payload.min_order_qty,
        price_confirmed=True,
        price_negotiable=payload.price_negotiable,
        unit_price=payload.unit_price,
        availability_status=payload.availability_status,
        stock_quantity=payload.stock_quantity,
        price_updated_at=now,
        is_active=payload.is_active,
    )
    db.add(prod)
    db.commit()
    loaded = db.scalar(
        select(Product).where(Product.id == prod.id).options(selectinload(Product.category))
    )
    assert loaded is not None
    return _serialize_product(loaded, load_media_urls(db, [loaded.category.image_file_id]))


@router.put("/products/{product_id}", response_model=SupplierProductResponse)
def update_supplier_product(
    product_id: uuid.UUID,
    payload: SupplierProductInput,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    prod = db.scalar(
        select(Product)
        .where(Product.id == product_id)
        .options(selectinload(Product.category))
    )
    if not prod or prod.supplier_id != sup.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable.")

    category = db.scalar(select(Category).where(Category.slug == payload.category_slug))
    if not category:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Catégorie invalide.")

    prod.category_id = category.id
    prod.name = payload.name.strip()
    prod.description = payload.description.strip() if payload.description else None
    prod.specifications = payload.specifications or {}
    prod.unit = payload.unit.strip()
    prod.min_order_qty = payload.min_order_qty
    prod.price_confirmed = True
    prod.price_negotiable = payload.price_negotiable
    prod.unit_price = payload.unit_price
    prod.availability_status = payload.availability_status
    prod.stock_quantity = payload.stock_quantity
    prod.is_active = payload.is_active
    prod.price_updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(prod)
    loaded = db.scalar(
        select(Product).where(Product.id == prod.id).options(selectinload(Product.category))
    )
    assert loaded is not None
    return _serialize_product(loaded, load_media_urls(db, [loaded.category.image_file_id]))


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_supplier_product(
    product_id: uuid.UUID,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service),
):
    sup = _resolve_supplier(db, current_user)
    prod = db.scalar(select(Product).where(Product.id == product_id))
    if not prod or prod.supplier_id != sup.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable.")
    old_image_id = prod.image_file_id
    db.delete(prod)
    stale_image_key = collect_unused_media_key(db, old_image_id)
    db.commit()
    if stale_image_key:
        storage.delete(stale_image_key)


@router.get("/requests", response_model=list[SupplierInvitationSummary])
def list_supplier_requests(
    status_filter: InvitationStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    stmt = (
        select(RFQInvitation)
        .where(RFQInvitation.supplier_id == sup.id)
        .options(selectinload(RFQInvitation.rfq).selectinload(RFQ.items))
        .order_by(RFQInvitation.created_at.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(RFQInvitation.status == status_filter)

    invs = db.scalars(stmt).all()
    return [
        SupplierInvitationSummary(
            invitation_id=inv.id,
            rfq_id=inv.rfq.id,
            rfq_reference=inv.rfq.reference,
            rfq_title=inv.rfq.title,
            items_summary=", ".join(
                f"{it.quantity:g} {it.unit} {it.product_name}" for it in inv.rfq.items[:3]
            ),
            delivery_city=inv.rfq.delivery_city,
            deadline_date=inv.rfq.deadline_date,
            invitation_status=inv.status,
            rfq_status=inv.rfq.status,
            created_at=inv.created_at,
        )
        for inv in invs
    ]


@router.get("/requests/{rfq_id}", response_model=SupplierRequestDetailResponse)
def get_supplier_request_detail(
    rfq_id: uuid.UUID,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    inv = db.scalar(
        select(RFQInvitation)
        .where(RFQInvitation.rfq_id == rfq_id, RFQInvitation.supplier_id == sup.id)
        .options(selectinload(RFQInvitation.rfq).selectinload(RFQ.items))
    )
    if not inv:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cette demande de devis ne vous est pas adressée.",
        )

    if inv.status == InvitationStatus.PENDING:
        inv.status = InvitationStatus.VIEWED
        inv.viewed_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(inv)

    existing_quote = db.scalar(
        select(Quotation)
        .where(Quotation.rfq_id == rfq_id, Quotation.supplier_id == sup.id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
    )

    return SupplierRequestDetailResponse(
        invitation_id=inv.id,
        invitation_status=inv.status,
        rfq_id=inv.rfq.id,
        rfq_reference=inv.rfq.reference,
        title=inv.rfq.title,
        delivery_city=inv.rfq.delivery_city,
        delivery_address=inv.rfq.delivery_address,
        delivery_required=inv.rfq.delivery_required,
        deadline_date=inv.rfq.deadline_date,
        notes=inv.rfq.notes,
        rfq_status=inv.rfq.status,
        created_at=inv.rfq.created_at,
        items=[
            {
                "id": str(it.id),
                "product_name": it.product_name,
                "quantity": float(it.quantity),
                "unit": it.unit,
                "specifications": it.specifications or {},
                "notes": it.notes,
            }
            for it in inv.rfq.items
        ],
        existing_quotation=_serialize_quotation(existing_quote) if existing_quote else None,
    )


@router.post(
    "/requests/{rfq_id}/quotation",
    response_model=SupplierQuotationResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_supplier_quotation(
    rfq_id: uuid.UUID,
    payload: SubmitQuotationRequest,
    current_user: User = Depends(require_verified_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    inv = db.scalar(
        select(RFQInvitation)
        .where(RFQInvitation.rfq_id == rfq_id, RFQInvitation.supplier_id == sup.id)
        .options(selectinload(RFQInvitation.rfq).selectinload(RFQ.invitations))
    )
    if not inv:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cette demande de devis ne vous est pas adressée.",
        )
    if inv.rfq.status in (RFQStatus.ACCEPTED, RFQStatus.CANCELLED, RFQStatus.CLOSED):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cette demande de devis n'accepte plus de nouvelles offres.",
        )

    existing = db.scalar(
        select(Quotation).where(Quotation.rfq_id == rfq_id, Quotation.supplier_id == sup.id)
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vous avez déjà soumis un devis pour cette demande.",
        )

    subtotal_ht, tax_amount, total_ttc, line_totals = calculate_quotation_totals(payload)
    year = datetime.now(timezone.utc).year
    ref = f"DEV-{year}-{uuid.uuid4().hex[:6].upper()}"

    terms_obj = normalize_commercial_terms(sup.commercial_terms)
    quote = Quotation(
        rfq_id=rfq_id,
        supplier_id=sup.id,
        reference=ref,
        subtotal_ht=subtotal_ht,
        delivery_fee=payload.delivery_fee.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        tax_rate=payload.tax_rate.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        tax_amount=tax_amount,
        total_ttc=total_ttc,
        delivery_lead_days=payload.delivery_lead_days,
        valid_until=payload.valid_until,
        notes=payload.notes.strip() if payload.notes else None,
        commercial_terms_snapshot=terms_obj.model_dump() if has_commercial_terms(terms_obj) else None,
        status=QuotationStatus.SUBMITTED,
    )
    db.add(quote)
    db.flush()

    for idx, line in enumerate(payload.items):
        db.add(
            QuotationItem(
                quotation_id=quote.id,
                rfq_item_id=line.rfq_item_id,
                product_id=line.product_id,
                description=line.description.strip(),
                quantity=line.quantity,
                unit=line.unit.strip(),
                unit_price=line.unit_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
                line_total=line_totals[idx],
            )
        )

    now = datetime.now(timezone.utc)
    inv.status = InvitationStatus.QUOTED
    inv.responded_at = now

    all_invs = inv.rfq.invitations
    all_responded = all(
        (i.id == inv.id) or (i.status in (InvitationStatus.QUOTED, InvitationStatus.DECLINED))
        for i in all_invs
    )
    inv.rfq.status = RFQStatus.QUOTED if all_responded else RFQStatus.PARTIALLY_QUOTED

    db.add(
        Notification(
            user_id=inv.rfq.buyer_user_id,
            kind="quotation_received",
            title=f"Nouveau devis reçu : {quote.reference}",
            body=f"{sup.name} a répondu à {inv.rfq.reference} ({total_ttc} MAD TTC).",
            link_url=f"/app/rfqs/{rfq_id}",
        )
    )

    db.commit()
    loaded = db.scalar(
        select(Quotation)
        .where(Quotation.id == quote.id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
    )
    return _serialize_quotation(loaded)


@router.post("/requests/{rfq_id}/decline")
def decline_supplier_request(
    rfq_id: uuid.UUID,
    current_user: User = Depends(require_verified_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    inv = db.scalar(
        select(RFQInvitation).where(
            RFQInvitation.rfq_id == rfq_id, RFQInvitation.supplier_id == sup.id
        )
    )
    if not inv:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accès refusé.")
    if inv.status == InvitationStatus.QUOTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un devis a déjà été soumis pour cette demande.",
        )
    inv.status = InvitationStatus.DECLINED
    inv.responded_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": inv.status.value}


@router.get("/quotations", response_model=list[SupplierQuotationResponse])
def list_supplier_quotations(
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    quotes = db.scalars(
        select(Quotation)
        .where(Quotation.supplier_id == sup.id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
        .order_by(Quotation.submitted_at.desc())
    ).all()
    return [_serialize_quotation(q) for q in quotes]


@router.put("/quotations/{quotation_id}", response_model=SupplierQuotationResponse)
def revise_supplier_quotation(
    quotation_id: uuid.UUID,
    payload: SubmitQuotationRequest,
    current_user: User = Depends(require_verified_supplier),
    db: Session = Depends(get_db),
):
    """Revise a submitted quotation after phone or in-app negotiation with the buyer."""
    sup = _resolve_supplier(db, current_user)
    quote = db.scalar(
        select(Quotation)
        .where(Quotation.id == quotation_id, Quotation.supplier_id == sup.id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
    )
    if not quote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Devis introuvable.")
    if quote.status != QuotationStatus.SUBMITTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Seul un devis en attente de décision peut être révisé.",
        )
    if quote.rfq.status in (RFQStatus.ACCEPTED, RFQStatus.CANCELLED, RFQStatus.CLOSED):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cette demande de devis est déjà clôturée.",
        )

    subtotal_ht, tax_amount, total_ttc, line_totals = calculate_quotation_totals(payload)
    terms_obj = normalize_commercial_terms(sup.commercial_terms)

    quote.subtotal_ht = subtotal_ht
    quote.delivery_fee = payload.delivery_fee.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    quote.tax_rate = payload.tax_rate.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    quote.tax_amount = tax_amount
    quote.total_ttc = total_ttc
    quote.delivery_lead_days = payload.delivery_lead_days
    quote.valid_until = payload.valid_until
    quote.notes = payload.notes.strip() if payload.notes else None
    quote.commercial_terms_snapshot = (
        terms_obj.model_dump() if has_commercial_terms(terms_obj) else None
    )
    quote.revision_count = (quote.revision_count or 0) + 1
    quote.submitted_at = datetime.now(timezone.utc)

    for old_item in list(quote.items):
        db.delete(old_item)
    db.flush()

    for idx, line in enumerate(payload.items):
        db.add(
            QuotationItem(
                quotation_id=quote.id,
                rfq_item_id=line.rfq_item_id,
                product_id=line.product_id,
                description=line.description.strip(),
                quantity=line.quantity,
                unit=line.unit.strip(),
                unit_price=line.unit_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
                line_total=line_totals[idx],
            )
        )

    db.add(
        Notification(
            user_id=quote.rfq.buyer_user_id,
            kind="quotation_revised",
            title=f"Devis révisé : {quote.reference}",
            body=f"{sup.name} a mis à jour son offre à {total_ttc} {quote.currency} TTC pour {quote.rfq.reference}.",
            link_url=f"/app/rfqs/{quote.rfq_id}",
        )
    )
    db.commit()

    loaded = db.scalar(
        select(Quotation)
        .where(Quotation.id == quote.id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
    )
    assert loaded is not None
    return _serialize_quotation(loaded)


_MONTH_LABELS_EN = (
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
)


def _last_six_month_keys(now: datetime) -> list[tuple[str, str]]:
    year, month = now.year, now.month
    keys: list[tuple[str, str]] = []
    for _ in range(6):
        keys.append((f"{year:04d}-{month:02d}", f"{_MONTH_LABELS_EN[month - 1]} {str(year)[2:]}"))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    keys.reverse()
    return keys


def _normalize_search_text(raw: str | None) -> str:
    if not raw:
        return ""
    decomposed = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", decomposed.lower()).strip()


def _pct_change(current: int, previous: int | None) -> float | None:
    """Return percentage delta only when a non-zero previous baseline exists."""
    if previous is None or previous <= 0:
        return None
    return round(((current - previous) / previous) * 100.0, 1)


def _resolve_analytics_window(
    range_key: str,
    start_date: date | None,
    end_date: date | None,
    today: date,
) -> tuple[date, date, datetime, datetime, datetime, datetime, str, str]:
    if range_key == "7d":
        p_start = today - timedelta(days=6)
        p_end = today
        period_label = "Last 7 days"
        comparison_label = "vs previous 7 days"
    elif range_key == "90d":
        p_start = today - timedelta(days=89)
        p_end = today
        period_label = "Last 90 days"
        comparison_label = "vs previous 90 days"
    elif range_key == "year":
        p_start = date(today.year, 1, 1)
        p_end = today
        period_label = f"This year ({today.year})"
        comparison_label = f"vs same period in {today.year - 1}"
    elif range_key == "custom":
        p_end = end_date or today
        p_start = start_date or (p_end - timedelta(days=29))
        if p_start > p_end:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Start date must be on or before end date.",
            )
        span_days = (p_end - p_start).days + 1
        period_label = f"{p_start.isoformat()} to {p_end.isoformat()}"
        comparison_label = f"vs previous {span_days} days"
    else:
        p_start = today - timedelta(days=29)
        p_end = today
        period_label = "Last 30 days"
        comparison_label = "vs previous 30 days"

    span_days = (p_end - p_start).days + 1
    cur_start_dt = datetime(p_start.year, p_start.month, p_start.day, tzinfo=timezone.utc)
    cur_end_dt = datetime(p_end.year, p_end.month, p_end.day, tzinfo=timezone.utc) + timedelta(days=1)

    if range_key == "year":
        prev_start_dt = datetime(today.year - 1, 1, 1, tzinfo=timezone.utc)
        prev_end_dt = prev_start_dt + timedelta(days=span_days)
    else:
        prev_end_dt = cur_start_dt
        prev_start_dt = cur_start_dt - timedelta(days=span_days)

    return (
        p_start,
        p_end,
        cur_start_dt,
        cur_end_dt,
        prev_start_dt,
        prev_end_dt,
        period_label,
        comparison_label,
    )


def _build_activity_buckets(
    p_start: date,
    p_end: date,
) -> tuple[str, list[dict]]:
    """Create evenly spaced daily, weekly, or monthly buckets covering [p_start, p_end]."""
    span_days = (p_end - p_start).days + 1
    buckets: list[dict] = []

    if span_days <= 31:
        granularity = "day"
        cursor = p_start
        while cursor <= p_end:
            buckets.append(
                {
                    "key": cursor.isoformat(),
                    "label": f"{_MONTH_LABELS_EN[cursor.month - 1]} {cursor.day}",
                    "profile_views": 0,
                    "quotation_requests": 0,
                }
            )
            cursor += timedelta(days=1)
        return granularity, buckets

    if span_days <= 120:
        granularity = "week"
        # Align weekly buckets to Monday
        cursor = p_start - timedelta(days=p_start.weekday())
        while cursor <= p_end:
            buckets.append(
                {
                    "key": cursor.isoformat(),
                    "label": f"{_MONTH_LABELS_EN[cursor.month - 1]} {cursor.day}",
                    "profile_views": 0,
                    "quotation_requests": 0,
                }
            )
            cursor += timedelta(days=7)
        return granularity, buckets

    granularity = "month"
    year, month = p_start.year, p_start.month
    while (year, month) <= (p_end.year, p_end.month):
        buckets.append(
            {
                "key": f"{year:04d}-{month:02d}",
                "label": f"{_MONTH_LABELS_EN[month - 1]} {str(year)[2:]}",
                "profile_views": 0,
                "quotation_requests": 0,
            }
        )
        month += 1
        if month == 13:
            month = 1
            year += 1
    return granularity, buckets


def _bucket_key_for_dt(dt: datetime, granularity: str) -> str:
    d = dt.astimezone(timezone.utc).date()
    if granularity == "day":
        return d.isoformat()
    if granularity == "week":
        monday = d - timedelta(days=d.weekday())
        return monday.isoformat()
    return f"{d.year:04d}-{d.month:02d}"


def _matches_category_filter(
    rfq: RFQ | None,
    quote: Quotation | None,
    category_slug: str | None,
    product_cat_slug: dict[uuid.UUID, str],
    category_id_to_slug: dict[uuid.UUID, str],
    cat_product_names: dict[str, list[str]],
) -> bool:
    if not category_slug:
        return True
    if quote is not None:
        for q_item in quote.items:
            if q_item.product_id and product_cat_slug.get(q_item.product_id) == category_slug:
                return True
    if rfq is not None:
        for r_item in rfq.items:
            if r_item.category_id and category_id_to_slug.get(r_item.category_id) == category_slug:
                return True
        target_names = cat_product_names.get(category_slug, [])
        if target_names:
            for r_item in rfq.items:
                norm_item = _normalize_search_text(r_item.product_name)
                if any(pname in norm_item or (len(norm_item) >= 4 and norm_item in pname) for pname in target_names):
                    return True
    return False


def _matches_rfq_status_filter(
    inv: RFQInvitation,
    quote: Quotation | None,
    rfq_status: str | None,
) -> bool:
    if not rfq_status or rfq_status == "all":
        return True
    is_cancelled = inv.rfq is not None and inv.rfq.status == RFQStatus.CANCELLED
    if rfq_status == "cancelled":
        return is_cancelled
    if rfq_status == "pending":
        return not is_cancelled and inv.status in (InvitationStatus.PENDING, InvitationStatus.VIEWED)
    if rfq_status == "quoted":
        return quote is not None or inv.status == InvitationStatus.QUOTED
    if rfq_status == "accepted":
        return quote is not None and quote.status == QuotationStatus.ACCEPTED
    if rfq_status == "declined":
        return (quote is not None and quote.status == QuotationStatus.DECLINED) or inv.status == InvitationStatus.DECLINED
    if rfq_status == "expired":
        return inv.status == InvitationStatus.EXPIRED or (
            quote is not None and quote.status in (QuotationStatus.EXPIRED, QuotationStatus.WITHDRAWN)
        )
    return True


def _resolve_rfq_product_ids(
    rfq: RFQ | None,
    quote: Quotation | None,
    active_products: list[Product],
    norm_product_names: dict[uuid.UUID, str],
    single_product_by_cat_id: dict[uuid.UUID, uuid.UUID],
) -> set[uuid.UUID]:
    """Attribute an RFQ/quotation to the supplier's catalogue products without double-counting."""
    matched: set[uuid.UUID] = set()
    valid_ids = {p.id for p in active_products}

    if quote is not None:
        for q_item in quote.items:
            if q_item.product_id and q_item.product_id in valid_ids:
                matched.add(q_item.product_id)

    if matched or rfq is None:
        return matched

    for r_item in rfq.items:
        norm_req = _normalize_search_text(r_item.product_name)
        item_matched = False
        if norm_req:
            for pid, norm_prod in norm_product_names.items():
                if not norm_prod:
                    continue
                if norm_prod in norm_req or (len(norm_req) >= 4 and norm_req in norm_prod):
                    matched.add(pid)
                    item_matched = True
        if not item_matched and r_item.category_id and r_item.category_id in single_product_by_cat_id:
            matched.add(single_product_by_cat_id[r_item.category_id])

    return matched


@router.get("/analytics", response_model=SupplierAnalyticsResponse)
def get_supplier_analytics(
    range_key: Literal["7d", "30d", "90d", "year", "custom"] = Query(default="30d", alias="range"),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    category_slug: str | None = Query(default=None),
    rfq_status: Literal["all", "pending", "quoted", "accepted", "declined", "expired", "cancelled"] = Query(
        default="all"
    ),
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    now = datetime.now(timezone.utc)
    today = now.date()

    (
        p_start,
        p_end,
        cur_start_dt,
        cur_end_dt,
        prev_start_dt,
        prev_end_dt,
        period_label,
        comparison_label,
    ) = _resolve_analytics_window(range_key, start_date, end_date, today)

    # Load supplier catalogue products and categories
    products = db.scalars(
        select(Product)
        .where(Product.supplier_id == sup.id, Product.is_active.is_(True))
        .options(selectinload(Product.category))
        .order_by(Product.name.asc())
    ).all()
    all_categories = db.scalars(select(Category)).all()
    category_id_to_slug = {c.id: c.slug for c in all_categories}

    cat_options_map: dict[str, str] = {}
    product_cat_slug: dict[uuid.UUID, str] = {}
    cat_product_names: dict[str, list[str]] = {}
    norm_product_names: dict[uuid.UUID, str] = {}
    products_per_cat_id: dict[uuid.UUID, list[uuid.UUID]] = {}

    for prod in products:
        if prod.category:
            cat_options_map[prod.category.slug] = prod.category.name_fr
            product_cat_slug[prod.id] = prod.category.slug
            norm_name = _normalize_search_text(prod.name)
            norm_product_names[prod.id] = norm_name
            if norm_name:
                cat_product_names.setdefault(prod.category.slug, []).append(norm_name)
            products_per_cat_id.setdefault(prod.category_id, []).append(prod.id)

    single_product_by_cat_id = {
        cid: pids[0] for cid, pids in products_per_cat_id.items() if len(pids) == 1
    }
    available_categories = [
        CategoryOption(slug=slug, name=name)
        for slug, name in sorted(cat_options_map.items(), key=lambda kv: kv[1])
    ]

    # Load invitations and quotations with line items
    invs = db.scalars(
        select(RFQInvitation)
        .where(RFQInvitation.supplier_id == sup.id)
        .options(selectinload(RFQInvitation.rfq).selectinload(RFQ.items))
    ).all()
    quotes = db.scalars(
        select(Quotation)
        .where(Quotation.supplier_id == sup.id)
        .options(
            selectinload(Quotation.rfq).selectinload(RFQ.items),
            selectinload(Quotation.items),
        )
    ).all()
    quote_by_rfq_id: dict[uuid.UUID, Quotation] = {q.rfq_id: q for q in quotes}

    normalized_category = category_slug.strip() if category_slug else None

    # Apply category + status filters uniformly across current and previous periods
    filtered_invs = [
        inv
        for inv in invs
        if _matches_category_filter(
            inv.rfq,
            quote_by_rfq_id.get(inv.rfq_id),
            normalized_category,
            product_cat_slug,
            category_id_to_slug,
            cat_product_names,
        )
        and _matches_rfq_status_filter(inv, quote_by_rfq_id.get(inv.rfq_id), rfq_status)
    ]

    cur_invs = [inv for inv in filtered_invs if cur_start_dt <= inv.created_at < cur_end_dt]
    prev_invs = [inv for inv in filtered_invs if prev_start_dt <= inv.created_at < prev_end_dt]

    cur_quotes = [quote_by_rfq_id[inv.rfq_id] for inv in cur_invs if inv.rfq_id in quote_by_rfq_id]
    prev_quotes = [quote_by_rfq_id[inv.rfq_id] for inv in prev_invs if inv.rfq_id in quote_by_rfq_id]

    def _is_responded(inv: RFQInvitation) -> bool:
        return inv.status in (InvitationStatus.QUOTED, InvitationStatus.DECLINED) or inv.rfq_id in quote_by_rfq_id

    cur_responded = [inv for inv in cur_invs if _is_responded(inv)]
    prev_responded = [inv for inv in prev_invs if _is_responded(inv)]

    cur_accepted = [q for q in cur_quotes if q.status == QuotationStatus.ACCEPTED]
    prev_accepted = [q for q in prev_quotes if q.status == QuotationStatus.ACCEPTED]
    cur_rejected = [q for q in cur_quotes if q.status == QuotationStatus.DECLINED]

    awaiting_response_count = sum(
        1
        for inv in cur_invs
        if inv.status in (InvitationStatus.PENDING, InvitationStatus.VIEWED)
        and inv.rfq_id not in quote_by_rfq_id
        and (inv.rfq is None or inv.rfq.status != RFQStatus.CANCELLED)
    )
    expired_or_unanswered_count = sum(
        1
        for inv in cur_invs
        if inv.status == InvitationStatus.EXPIRED
        or (
            inv.rfq_id in quote_by_rfq_id
            and quote_by_rfq_id[inv.rfq_id].status in (QuotationStatus.EXPIRED, QuotationStatus.WITHDRAWN)
        )
        or (
            inv.status in (InvitationStatus.PENDING, InvitationStatus.VIEWED)
            and inv.rfq_id not in quote_by_rfq_id
            and inv.rfq is not None
            and inv.rfq.deadline_date is not None
            and inv.rfq.deadline_date < today
            and inv.rfq.status != RFQStatus.CANCELLED
        )
    )
    cancellation_requests_count = sum(
        1 for inv in cur_invs if inv.rfq is not None and inv.rfq.status == RFQStatus.CANCELLED
    )

    total_invs = len(cur_invs)
    response_rate = round((len(cur_responded) / total_invs) * 100.0, 1) if total_invs else 0.0
    conv_rate = round((len(cur_accepted) / len(cur_quotes)) * 100.0, 1) if cur_quotes else 0.0
    accepted_vol = sum((q.total_ttc for q in cur_accepted), Decimal("0.00"))

    # Response timing & deadline compliance
    deltas_hours: list[float] = []
    for inv in cur_responded:
        q = quote_by_rfq_id.get(inv.rfq_id)
        answered_at = inv.responded_at or (q.submitted_at if q else None)
        if answered_at is not None:
            diff_h = max(0.0, (answered_at - inv.created_at).total_seconds() / 3600.0)
            deltas_hours.append(diff_h)
    avg_hours = round(sum(deltas_hours) / len(deltas_hours), 1) if deltas_hours else None

    quotations_with_deadline_count = 0
    on_time_quotations_count = 0
    for q in cur_quotes:
        if q.rfq and q.rfq.deadline_date is not None:
            quotations_with_deadline_count += 1
            if q.submitted_at.astimezone(timezone.utc).date() <= q.rfq.deadline_date:
                on_time_quotations_count += 1

    # Profile & product views from supplier_view_events (if table exists)
    view_tracking_active = db.scalar(text("SELECT to_regclass('supplier_view_events')")) is not None
    cur_profile_views = 0
    prev_profile_views: int | None = 0 if view_tracking_active else None
    cur_profile_view_dts: list[datetime] = []
    product_views_by_id: dict[uuid.UUID, int] = {}

    if view_tracking_active:
        view_rows = db.scalars(
            select(SupplierViewEvent).where(
                SupplierViewEvent.supplier_id == sup.id,
                SupplierViewEvent.created_at >= prev_start_dt,
                SupplierViewEvent.created_at < cur_end_dt,
            )
        ).all()
        for ev in view_rows:
            if ev.event_type == "profile_view":
                if cur_start_dt <= ev.created_at < cur_end_dt:
                    cur_profile_views += 1
                    cur_profile_view_dts.append(ev.created_at)
                elif prev_start_dt <= ev.created_at < prev_end_dt:
                    prev_profile_views = (prev_profile_views or 0) + 1
            elif ev.event_type == "product_view" and ev.product_id is not None:
                if cur_start_dt <= ev.created_at < cur_end_dt:
                    product_views_by_id[ev.product_id] = product_views_by_id.get(ev.product_id, 0) + 1

    # Activity Overview time-series buckets (Profile Views vs Quotation Requests)
    granularity, raw_buckets = _build_activity_buckets(p_start, p_end)
    bucket_map = {b["key"]: b for b in raw_buckets}
    for dt in cur_profile_view_dts:
        bkey = _bucket_key_for_dt(dt, granularity)
        if bkey in bucket_map:
            bucket_map[bkey]["profile_views"] += 1
    for inv in cur_invs:
        bkey = _bucket_key_for_dt(inv.created_at, granularity)
        if bkey in bucket_map:
            bucket_map[bkey]["quotation_requests"] += 1
    activity_series = [ActivitySeriesPoint(**b) for b in raw_buckets]

    # Product Performance
    visible_products = [
        p
        for p in products
        if not normalized_category or (p.category and p.category.slug == normalized_category)
    ]
    rfq_count_by_pid: dict[uuid.UUID, int] = {p.id: 0 for p in visible_products}
    accepted_count_by_pid: dict[uuid.UUID, int] = {p.id: 0 for p in visible_products}

    for inv in cur_invs:
        quote = quote_by_rfq_id.get(inv.rfq_id)
        matched_pids = _resolve_rfq_product_ids(
            inv.rfq, quote, visible_products, norm_product_names, single_product_by_cat_id
        )
        for pid in matched_pids:
            rfq_count_by_pid[pid] = rfq_count_by_pid.get(pid, 0) + 1
            if quote is not None and quote.status == QuotationStatus.ACCEPTED:
                accepted_count_by_pid[pid] = accepted_count_by_pid.get(pid, 0) + 1

    cat_media_ids = [p.category.image_file_id for p in visible_products if p.category and p.category.image_file_id]
    media_urls = load_media_urls(db, cat_media_ids) if cat_media_ids else {}

    product_performance = [
        ProductPerformancePoint(
            product_id=p.id,
            name=p.name,
            category_slug=p.category.slug if p.category else "",
            category_name=p.category.name_fr if p.category else "Uncategorized",
            image_url=category_image_url(p.category, media_urls) if p.category else None,
            views=product_views_by_id.get(p.id, 0),
            rfqs_count=rfq_count_by_pid.get(p.id, 0),
            accepted_quotations_count=accepted_count_by_pid.get(p.id, 0),
        )
        for p in visible_products
    ]
    product_performance.sort(
        key=lambda item: (-item.rfqs_count, -item.accepted_quotations_count, -item.views, item.name.lower())
    )

    # Geographic Insights (with percentage share)
    city_stats: dict[str, dict[str, int]] = {}
    for inv in cur_invs:
        city = (inv.rfq.delivery_city or "").strip() if inv.rfq else ""
        if not city:
            continue
        entry = city_stats.setdefault(city, {"invitations": 0, "accepted": 0})
        entry["invitations"] += 1
        quote = quote_by_rfq_id.get(inv.rfq_id)
        if quote is not None and quote.status == QuotationStatus.ACCEPTED:
            entry["accepted"] += 1

    total_city_rfqs = sum(vals["invitations"] for vals in city_stats.values())
    top_cities = [
        CityDemandPoint(
            city=city,
            invitations=vals["invitations"],
            accepted=vals["accepted"],
            share_pct=round((vals["invitations"] / total_city_rfqs) * 100.0, 1) if total_city_rfqs else 0.0,
        )
        for city, vals in sorted(
            city_stats.items(),
            key=lambda kv: (-kv[1]["invitations"], -kv[1]["accepted"], kv[0]),
        )[:8]
    ]

    # Status counts for auxiliary breakdown
    invitation_status_counts = {s.value: 0 for s in InvitationStatus}
    for inv in cur_invs:
        invitation_status_counts[inv.status.value] = invitation_status_counts.get(inv.status.value, 0) + 1

    quotation_status_counts = {s.value: 0 for s in QuotationStatus}
    for q in cur_quotes:
        quotation_status_counts[q.status.value] = quotation_status_counts.get(q.status.value, 0) + 1

    # 6-month rollup (backward compatibility)
    month_buckets: dict[str, dict] = {
        key: {
            "month": key,
            "label": label,
            "invitations": 0,
            "quotations": 0,
            "accepted": 0,
            "accepted_volume_mad": Decimal("0.00"),
        }
        for key, label in _last_six_month_keys(now)
    }
    for inv in filtered_invs:
        key = inv.created_at.strftime("%Y-%m")
        if key in month_buckets:
            month_buckets[key]["invitations"] += 1
    for inv in filtered_invs:
        q = quote_by_rfq_id.get(inv.rfq_id)
        if not q:
            continue
        key = q.submitted_at.strftime("%Y-%m")
        if key in month_buckets:
            month_buckets[key]["quotations"] += 1
            if q.status == QuotationStatus.ACCEPTED:
                month_buckets[key]["accepted"] += 1
                month_buckets[key]["accepted_volume_mad"] += q.total_ttc

    # Returns & Cancellations breakdown (neutral reported reasons)
    total_returns = 0
    open_returns = 0
    resolved_returns = 0
    reasons_counts = {
        "incorrect_specifications": 0,
        "incorrect_quantities": 0,
        "damaged_products": 0,
        "buyer_requirement_changes": 0,
        "other": 0,
    }
    if db.scalar(text("SELECT to_regclass('return_requests')")) is not None:
        return_rows = db.scalars(
            select(ReturnRequest)
            .where(
                ReturnRequest.supplier_id == sup.id,
                ReturnRequest.created_at >= cur_start_dt,
                ReturnRequest.created_at < cur_end_dt,
            )
            .options(
                selectinload(ReturnRequest.rfq).selectinload(RFQ.items),
                selectinload(ReturnRequest.quotation).selectinload(Quotation.items),
            )
        ).all()
        for ret in return_rows:
            if not _matches_category_filter(
                ret.rfq,
                ret.quotation,
                normalized_category,
                product_cat_slug,
                category_id_to_slug,
                cat_product_names,
            ):
                continue
            total_returns += 1
            if ret.status in ("reported", "under_review"):
                open_returns += 1
            elif ret.status in ("accepted", "resolved"):
                resolved_returns += 1

            if ret.reason in ("non_conforming", "wrong_reference"):
                reasons_counts["incorrect_specifications"] += 1
            elif ret.reason == "missing_quantity":
                reasons_counts["incorrect_quantities"] += 1
            elif ret.reason == "damaged_delivery":
                reasons_counts["damaged_products"] += 1
            elif ret.reason == "unopened_surplus":
                reasons_counts["buyer_requirement_changes"] += 1
            else:
                reasons_counts["other"] += 1

    return SupplierAnalyticsResponse(
        supplier_name=sup.name,
        supplier_slug=sup.slug,
        range_key=range_key,
        period_start=p_start,
        period_end=p_end,
        period_label=period_label,
        comparison_label=comparison_label,
        view_tracking_active=view_tracking_active,
        available_categories=available_categories,
        profile_views=KpiMetric(
            value=cur_profile_views,
            previous_value=prev_profile_views,
            change_pct=_pct_change(cur_profile_views, prev_profile_views),
        ),
        quotation_requests=KpiMetric(
            value=len(cur_invs),
            previous_value=len(prev_invs),
            change_pct=_pct_change(len(cur_invs), len(prev_invs)),
        ),
        responses_sent=KpiMetric(
            value=len(cur_responded),
            previous_value=len(prev_responded),
            change_pct=_pct_change(len(cur_responded), len(prev_responded)),
        ),
        accepted_quotations_kpi=KpiMetric(
            value=len(cur_accepted),
            previous_value=len(prev_accepted),
            change_pct=_pct_change(len(cur_accepted), len(prev_accepted)),
        ),
        activity_series=activity_series,
        total_invitations=total_invs,
        awaiting_response_count=awaiting_response_count,
        responded_invitations=len(cur_responded),
        response_rate_pct=response_rate,
        submitted_quotations=len(cur_quotes),
        accepted_quotations=len(cur_accepted),
        rejected_quotations=len(cur_rejected),
        expired_or_unanswered_count=expired_or_unanswered_count,
        conversion_rate_pct=conv_rate,
        accepted_volume_mad=accepted_vol,
        avg_response_hours=avg_hours,
        pending_rfqs_count=awaiting_response_count,
        on_time_quotations_count=on_time_quotations_count,
        quotations_with_deadline_count=quotations_with_deadline_count,
        product_performance=product_performance,
        top_cities=top_cities,
        total_returns=total_returns,
        open_returns=open_returns,
        resolved_returns=resolved_returns,
        cancellation_requests_count=cancellation_requests_count,
        return_reasons=ReturnReasonBreakdown(**reasons_counts),
        monthly_activity=[MonthlyActivityPoint(**b) for b in month_buckets.values()],
        invitation_status_counts=invitation_status_counts,
        quotation_status_counts=quotation_status_counts,
    )


def _serialize_supplier_return(
    req: ReturnRequest,
    sup: Supplier,
    buyers_map: dict[uuid.UUID, User],
) -> ReturnRequestResponse:
    buyer = buyers_map.get(req.buyer_user_id)
    snapshot = (
        normalize_commercial_terms(req.quotation.commercial_terms_snapshot)
        if req.quotation and req.quotation.commercial_terms_snapshot
        else None
    )
    return ReturnRequestResponse(
        id=req.id,
        reference=req.reference,
        quotation_id=req.quotation_id,
        quotation_reference=req.quotation.reference if req.quotation else "",
        rfq_id=req.rfq_id,
        rfq_reference=req.rfq.reference if req.rfq else "",
        rfq_title=req.rfq.title if req.rfq else "",
        supplier_id=sup.id,
        supplier_name=sup.name,
        buyer_user_id=req.buyer_user_id,
        buyer_name=buyer.full_name if buyer else "Acheteur",
        buyer_phone=buyer.phone if buyer else None,
        buyer_email=buyer.email if buyer else None,
        quotation_item_id=req.quotation_item_id,
        product_name=req.product_name,
        quantity_affected=req.quantity_affected,
        unit=req.unit,
        reason=req.reason,
        description=req.description,
        status=req.status,
        supplier_response=req.supplier_response,
        commercial_terms_snapshot=snapshot,
        resolved_at=req.resolved_at,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


@router.get("/returns", response_model=list[ReturnRequestResponse])
def list_supplier_returns(
    status_filter: ReturnRequestStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    stmt = (
        select(ReturnRequest)
        .where(ReturnRequest.supplier_id == sup.id)
        .options(selectinload(ReturnRequest.quotation), selectinload(ReturnRequest.rfq))
        .order_by(ReturnRequest.created_at.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(ReturnRequest.status == status_filter)
    items = db.scalars(stmt).all()
    buyer_ids = {r.buyer_user_id for r in items}
    buyers_map = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(buyer_ids))).all()}
        if buyer_ids
        else {}
    )
    return [_serialize_supplier_return(r, sup, buyers_map) for r in items]


@router.patch("/returns/{return_id}", response_model=ReturnRequestResponse)
def update_supplier_return_status(
    return_id: uuid.UUID,
    payload: ReturnRequestUpdateStatus,
    current_user: User = Depends(require_supplier),
    db: Session = Depends(get_db),
):
    sup = _resolve_supplier(db, current_user)
    req = db.scalar(
        select(ReturnRequest)
        .where(ReturnRequest.id == return_id, ReturnRequest.supplier_id == sup.id)
        .options(selectinload(ReturnRequest.quotation), selectinload(ReturnRequest.rfq))
    )
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demande de retour introuvable.",
        )

    req.status = payload.status
    if payload.supplier_response is not None:
        cleaned = payload.supplier_response.strip()
        req.supplier_response = cleaned or None
    if payload.status in ("accepted", "rejected", "resolved"):
        req.resolved_at = datetime.now(timezone.utc)
    else:
        req.resolved_at = None

    status_labels = {
        "under_review": "en cours d'examen",
        "accepted": "acceptée",
        "rejected": "refusée",
        "resolved": "résolue",
    }
    db.add(
        Notification(
            user_id=req.buyer_user_id,
            kind="return_updated",
            title=f"Retour {req.reference} : {status_labels.get(payload.status, payload.status)}",
            body=f"{sup.name} a mis à jour votre signalement pour {req.product_name}.",
            link_url=f"/app/rfqs/{req.rfq_id}",
        )
    )
    db.commit()
    db.refresh(req)

    buyer = db.scalar(select(User).where(User.id == req.buyer_user_id))
    return _serialize_supplier_return(req, sup, {buyer.id: buyer} if buyer else {})
