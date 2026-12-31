import re
import unicodedata
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.auth import _issue_session_tokens, issue_email_verification_otp
from app.api.deps import get_current_user, require_verified_email
from app.core.database import get_db
from app.core.security import hash_password
from app.services.email import EmailService, get_email_service
from app.models.catalogue import (
    Category,
    Product,
    Supplier,
    SupplierBuildingModel,
    SupplierComment,
    SupplierDeliveryZone,
    SupplierMember,
    VerificationStatus,
)
from app.models.chat import Conversation, Message
from app.models.identity import User, UserRole
from app.models.operations import SupplierViewEvent
from app.services.media import load_media_urls
from app.services.category_images import category_image_url
from app.core.cache import get, set
from app.schemas.commercial import (
    format_commercial_terms_text,
    normalize_commercial_terms,
)
from app.schemas.public import (
    CategoryPublic,
    DeliveryZonePublic,
    MaterialItemPublic,
    PaginatedMaterialsResponse,
    PaginatedSuppliersResponse,
    ProductSummaryPublic,
    PublicMetaResponse,
    StartConversationRequest,
    StartConversationResponse,
    SupplierApplicationBase,
    SupplierApplicationRequest,
    SupplierApplicationResponse,
    SupplierAskRequest,
    SupplierAskResponse,
    SupplierCommentCreate,
    SupplierCommentPublic,
    SupplierDetailPublic,
    SupplierProfileMap,
    SupplierSummaryPublic,
    SupplierUpgradeRequest,
)

router = APIRouter(prefix="/api/public", tags=["public"])


def _slugify(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", normalized.lower()).strip("-")
    return slug or "fournisseur"


def _to_product_summary(product: Product, media_urls: dict[uuid.UUID, str] | None = None) -> ProductSummaryPublic:
    image_url = category_image_url(product.category, media_urls)
    return ProductSummaryPublic(
        id=product.id,
        name=product.name,
        slug=product.slug,
        category_slug=product.category.slug,
        category_name=product.category.name_fr,
        unit=product.unit,
        min_order_qty=product.min_order_qty,
        price_confirmed=product.price_confirmed,
        price_negotiable=product.price_negotiable,
        unit_price=product.unit_price,
        currency=product.currency,
        availability_status=product.availability_status,
        specifications=product.specifications or {},
        image_url=image_url,
    )


@router.get("/categories", response_model=list[CategoryPublic])
def list_categories(db: Session = Depends(get_db)):
    cached = get("categories:list")
    if cached is not None:
        return [CategoryPublic.model_validate(item) for item in cached]

    rows = db.execute(
        select(
            Category,
            func.count(Product.id).label("product_count"),
        )
        .outerjoin(
            Product,
            (Product.category_id == Category.id) & (Product.is_active.is_(True)),
        )
        .where(Category.is_active.is_(True))
        .group_by(Category.id)
        .order_by(Category.sort_order.asc(), Category.name_fr.asc())
    ).all()

    media_urls = load_media_urls(db, [cat.image_file_id for cat, _ in rows])
    items = [
        CategoryPublic(
            id=cat.id,
            slug=cat.slug,
            name_fr=cat.name_fr,
            name_ar=cat.name_ar,
            description_fr=cat.description_fr,
            sort_order=cat.sort_order,
            product_count=int(count or 0),
            image_url=category_image_url(cat, media_urls),
        )
        for cat, count in rows
    ]
    set("categories:list", [item.model_dump() for item in items], ttl=300)
    return items


@router.get("/meta", response_model=PublicMetaResponse)
def get_public_meta(db: Session = Depends(get_db)):
    cached = get("public:meta")
    if cached is not None:
        return PublicMetaResponse.model_validate(cached)

    supplier_cities = db.scalars(
        select(Supplier.city).where(Supplier.is_active.is_(True)).distinct()
    ).all()
    zone_cities = db.scalars(
        select(SupplierDeliveryZone.city)
        .where(SupplierDeliveryZone.delivery_available.is_(True))
        .distinct()
    ).all()
    regions = db.scalars(
        select(Supplier.region).where(Supplier.is_active.is_(True)).distinct()
    ).all()
    supplier_types = db.scalars(
        select(Supplier.supplier_type).where(Supplier.is_active.is_(True)).distinct()
    ).all()

    response = PublicMetaResponse(
        cities=sorted({c for c in [*supplier_cities, *zone_cities] if c}),
        regions=sorted({r for r in regions if r}),
        supplier_types=sorted({t for t in supplier_types if t}),
    )
    set("public:meta", response.model_dump(), ttl=600)
    return response


@router.get("/suppliers", response_model=PaginatedSuppliersResponse)
def list_suppliers(
    q: str | None = Query(default=None, max_length=150),
    city: str | None = Query(default=None, max_length=100),
    region: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=100),
    verified_only: bool = Query(default=False),
    delivery_available: bool = Query(default=False),
    supplier_type: str | None = Query(default=None, max_length=64),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
):
    stmt: Select = select(Supplier).where(Supplier.is_active.is_(True))

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Supplier.name.ilike(pattern),
                Supplier.description.ilike(pattern),
                Supplier.city.ilike(pattern),
                Supplier.products.any(
                    (Product.is_active.is_(True)) & (Product.name.ilike(pattern))
                ),
            )
        )

    if city and city.strip():
        city_val = city.strip()
        stmt = stmt.where(
            or_(
                Supplier.city.ilike(city_val),
                Supplier.delivery_zones.any(
                    (SupplierDeliveryZone.city.ilike(city_val))
                    & (SupplierDeliveryZone.delivery_available.is_(True))
                ),
            )
        )

    if region and region.strip():
        stmt = stmt.where(Supplier.region.ilike(region.strip()))

    if category and category.strip():
        cat_slug = category.strip()
        stmt = stmt.where(
            Supplier.products.any(
                (Product.is_active.is_(True))
                & (Product.category.has(Category.slug == cat_slug))
            )
        )

    if verified_only:
        stmt = stmt.where(Supplier.verification_status == VerificationStatus.VERIFIED)

    if delivery_available:
        stmt = stmt.where(
            Supplier.delivery_zones.any(SupplierDeliveryZone.delivery_available.is_(True))
        )

    if supplier_type and supplier_type.strip():
        stmt = stmt.where(Supplier.supplier_type == supplier_type.strip())

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    suppliers = db.scalars(
        stmt.options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.products).selectinload(Product.category),
        )
        .order_by(
            (Supplier.verification_status == VerificationStatus.VERIFIED).desc(),
            Supplier.name.asc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    media_ids: list[uuid.UUID | None] = [s.logo_file_id for s in suppliers]
    for s in suppliers:
        for p in s.products:
            if p.is_active:
                media_ids.append(p.category.image_file_id)
    media_urls = load_media_urls(db, media_ids)

    items: list[SupplierSummaryPublic] = []
    for s in suppliers:
        active_products = [p for p in s.products if p.is_active]
        cat_names = sorted({p.category.name_fr for p in active_products if p.category})
        delivery_cities = sorted(
            {z.city for z in s.delivery_zones if z.delivery_available}
        )
        items.append(
            SupplierSummaryPublic(
                id=s.id,
                name=s.name,
                slug=s.slug,
                description=s.description,
                supplier_type=s.supplier_type,
                city=s.city,
                region=s.region,
                logo_url=media_urls.get(s.logo_file_id) if s.logo_file_id else None,
                verification_status=s.verification_status,
                is_verified=s.verification_status == VerificationStatus.VERIFIED,
                delivery_cities=delivery_cities,
                categories=cat_names,
                product_previews=[_to_product_summary(p, media_urls) for p in active_products[:3]],
            )
        )

    return PaginatedSuppliersResponse(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
    )


@router.get("/suppliers/{slug}", response_model=SupplierDetailPublic)
def get_supplier_by_slug(
    slug: str,
    product: uuid.UUID | None = Query(default=None),
    db: Session = Depends(get_db),
):
    supplier = db.scalar(
        select(Supplier)
        .where(Supplier.slug == slug, Supplier.is_active.is_(True))
        .options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.products).selectinload(Product.category),
            selectinload(Supplier.comments).selectinload(SupplierComment.user),
        )
    )
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Fournisseur introuvable.",
        )

    active_products = [p for p in supplier.products if p.is_active]

    # Record real profile (and optional cited-product) view telemetry safely.
    try:
        db.add(SupplierViewEvent(supplier_id=supplier.id, event_type="profile_view"))
        if product is not None and any(p.id == product for p in active_products):
            db.add(
                SupplierViewEvent(
                    supplier_id=supplier.id,
                    product_id=product,
                    event_type="product_view",
                )
            )
        db.commit()
    except Exception:
        db.rollback()
    media_urls = load_media_urls(db, [supplier.logo_file_id, supplier.building_image_file_id,
                                      *(p.category.image_file_id for p in active_products)])
    categories_map: dict[str, Category] = {}
    for p in active_products:
        if p.category and p.category.slug not in categories_map:
            categories_map[p.category.slug] = p.category

    building_map = None
    if (supplier.verification_status == VerificationStatus.VERIFIED
            and supplier.location_review_status == "approved"
            and supplier.location_consent_at is not None
            and supplier.location_withdrawn_at is None
            and supplier.latitude is not None and supplier.longitude is not None
            and supplier.location_label and supplier.location_precision in ("exact", "approximate")):
        model = db.scalar(select(SupplierBuildingModel).where(
            SupplierBuildingModel.supplier_id == supplier.id,
            SupplierBuildingModel.status == "approved",
            SupplierBuildingModel.public_key.is_not(None),
            SupplierBuildingModel.source_consent_at == supplier.building_photo_consent_at,
        ))
        if model:
            building_map = SupplierProfileMap(
                latitude=supplier.latitude, longitude=supplier.longitude,
                location_label=supplier.location_label,
                location_precision=supplier.location_precision,
                model_url=f"/api/building-models/{model.id}/public",
                model_bearing_deg=model.spec.get("front_bearing_deg", 0),
            )

    return SupplierDetailPublic(
        id=supplier.id,
        name=supplier.name,
        slug=supplier.slug,
        description=supplier.description,
        supplier_type=supplier.supplier_type,
        city=supplier.city,
        region=supplier.region,
        address=supplier.address,
        phone=supplier.phone,
        email=supplier.email,
        website=supplier.website,
        logo_url=media_urls.get(supplier.logo_file_id) if supplier.logo_file_id else None,
        building_image_url=media_urls.get(supplier.building_image_file_id) if supplier.building_image_file_id else None,
        building_map=building_map,
        verification_status=supplier.verification_status,
        is_verified=supplier.verification_status == VerificationStatus.VERIFIED,
        payment_terms=supplier.payment_terms,
        business_hours=supplier.business_hours,
        commercial_terms=normalize_commercial_terms(supplier.commercial_terms),
        delivery_zones=[DeliveryZonePublic.model_validate(z) for z in supplier.delivery_zones],
        categories=[
            CategoryPublic(
                id=c.id,
                slug=c.slug,
                name_fr=c.name_fr,
                name_ar=c.name_ar,
                description_fr=c.description_fr,
                sort_order=c.sort_order,
                product_count=sum(1 for p in active_products if p.category_id == c.id),
                image_url=category_image_url(c, media_urls),
            )
            for c in sorted(categories_map.values(), key=lambda c: c.sort_order)
        ],
        products=[_to_product_summary(p, media_urls) for p in active_products],
        comments=[
            SupplierCommentPublic(
                id=c.id,
                supplier_id=c.supplier_id,
                user_id=c.user_id,
                user_name=c.user.full_name,
                content=c.content,
                rating=c.rating,
                created_at=c.created_at,
            )
            for c in (supplier.comments or [])
        ],
    )


@router.get(
    "/suppliers/{slug}/comments",
    response_model=list[SupplierCommentPublic],
)
def list_supplier_comments(slug: str, db: Session = Depends(get_db)):
    """List the comments published on a supplier's profile (public read)."""
    supplier = db.scalar(
        select(Supplier).where(Supplier.slug == slug, Supplier.is_active.is_(True))
    )
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Fournisseur introuvable.",
        )
    comments = db.scalars(
        select(SupplierComment)
        .where(SupplierComment.supplier_id == supplier.id)
        .options(selectinload(SupplierComment.user))
        .order_by(SupplierComment.created_at.desc())
    ).all()
    return [
        SupplierCommentPublic(
            id=c.id,
            supplier_id=c.supplier_id,
            user_id=c.user_id,
            user_name=c.user.full_name,
            content=c.content,
            rating=c.rating,
            created_at=c.created_at,
        )
        for c in comments
    ]


@router.post(
    "/suppliers/{slug}/comments",
    response_model=SupplierCommentPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_supplier_comment(
    slug: str,
    payload: SupplierCommentCreate,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    """Add a comment to a supplier's profile. Requires a verified email."""
    supplier = db.scalar(
        select(Supplier).where(Supplier.slug == slug, Supplier.is_active.is_(True))
    )
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Fournisseur introuvable.",
        )
    comment = SupplierComment(
        supplier_id=supplier.id,
        user_id=current_user.id,
        content=payload.content.strip(),
        rating=payload.rating,
    )
    if not comment.content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le commentaire ne peut pas être vide.",
        )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return SupplierCommentPublic(
        id=comment.id,
        supplier_id=comment.supplier_id,
        user_id=comment.user_id,
        user_name=current_user.full_name,
        content=comment.content,
        rating=comment.rating,
        created_at=comment.created_at,
    )


@router.post("/suppliers/{slug}/ask", response_model=SupplierAskResponse)
def ask_supplier_assistant(
    slug: str,
    payload: SupplierAskRequest,
    db: Session = Depends(get_db),
):
    """Answer questions strictly from the supplier's verified profile and catalogue."""
    supplier = db.scalar(
        select(Supplier)
        .where(Supplier.slug == slug, Supplier.is_active.is_(True))
        .options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.products).selectinload(Product.category),
        )
    )
    if not supplier:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fournisseur introuvable.")

    question_lower = payload.question.lower()
    tokens = [t for t in re.findall(r"[a-zA-ZÀ-ÿ0-9]{2,}", question_lower) if t not in {"est", "que", "ce", "fournisseur", "propose", "avec", "pour", "des", "les", "une", "dans", "sur"}]

    active_products = [p for p in supplier.products if p.is_active]
    matched: list[Product] = []
    for p in active_products:
        haystack = " ".join(
            [
                p.name.lower(),
                (p.description or "").lower(),
                p.category.name_fr.lower() if p.category else "",
                " ".join(str(v).lower() for v in (p.specifications or {}).values()),
            ]
        )
        if any(tok in haystack for tok in tokens):
            matched.append(p)

    delivery_zones = [z for z in supplier.delivery_zones if z.delivery_available]
    matched_zones = [z for z in delivery_zones if z.city.lower() in question_lower]

    parts: list[str] = []
    if matched:
        lines = []
        for p in matched[:4]:
            price_text = (
                f"{p.unit_price} {p.currency}/{p.unit}"
                + (" (négociable)" if p.price_negotiable else "")
                if p.unit_price is not None
                else "Prix sur demande"
            )
            lines.append(f"• {p.name} — {price_text}, min. {p.min_order_qty} {p.unit}")
        parts.append(
            f"D'après le catalogue enregistré de {supplier.name}, voici les produits correspondants :\n"
            + "\n".join(lines)
        )
    elif any(k in question_lower for k in ("retour", "retourner", "échange", "echange", "rembours", "condition", "restriction", "déchargement", "dechargement", "chrout", "chourout")):
        terms_text = format_commercial_terms_text(supplier.commercial_terms)
        if terms_text:
            parts.append(f"Conditions commerciales déclarées par {supplier.name} : {terms_text}")
        else:
            parts.append(
                f"{supplier.name} n'a pas encore renseigné de politique de retour ou de conditions commerciales détaillées. "
                "Confirmez ces modalités avant d'accepter le devis."
            )
    elif any(k in question_lower for k in ("livraison", "livre", "livrer", "zone", "ville", "délai")):
        if matched_zones:
            zone_desc = ", ".join(
                f"{z.city} (délai estimé {z.estimated_delay_days} j)" if z.estimated_delay_days else z.city
                for z in matched_zones
            )
            parts.append(f"{supplier.name} couvre bien la livraison sur : {zone_desc}.")
        elif delivery_zones:
            cities = ", ".join(z.city for z in delivery_zones)
            parts.append(f"Les zones de livraison renseignées par {supplier.name} sont : {cities}.")
        else:
            parts.append(f"{supplier.name} n'a pas encore renseigné de zones de livraison confirmées.")
    elif any(k in question_lower for k in ("paiement", "horaire", "adresse", "contact", "vérifié")):
        info = [f"Localisation : {supplier.city} ({supplier.region})."]
        if supplier.payment_terms:
            info.append(f"Conditions de paiement : {supplier.payment_terms}.")
        if supplier.business_hours:
            info.append(f"Horaires : {supplier.business_hours}.")
        parts.append(" ".join(info))
    else:
        cities = ", ".join(z.city for z in delivery_zones) or supplier.city
        parts.append(
            f"Je n'ai pas trouvé de correspondance exacte dans le catalogue de {supplier.name} pour cette demande. "
            f"Ce fournisseur propose {len(active_products)} produit(s) actif(s) et livre sur : {cities}. "
            "Vous pouvez demander un devis pour confirmer la disponibilité."
        )

    top_matched = matched[:4]
    media_urls = load_media_urls(db, [p.category.image_file_id for p in top_matched])
    return SupplierAskResponse(
        answer="\n".join(parts),
        matched_products=[_to_product_summary(p, media_urls) for p in top_matched],
        grounded_only=True,
    )


@router.get("/materials", response_model=PaginatedMaterialsResponse)
def list_materials(
    q: str | None = Query(default=None, max_length=150),
    category: str | None = Query(default=None, max_length=100),
    city: str | None = Query(default=None, max_length=100),
    verified_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .join(Product.supplier)
        .join(Product.category)
        .where(Product.is_active.is_(True), Supplier.is_active.is_(True))
    )

    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Product.name.ilike(pattern),
                Product.description.ilike(pattern),
                Supplier.name.ilike(pattern),
            )
        )

    if category and category.strip():
        stmt = stmt.where(Category.slug == category.strip())

    if city and city.strip():
        city_val = city.strip()
        stmt = stmt.where(
            or_(
                Supplier.city.ilike(city_val),
                Supplier.delivery_zones.any(
                    (SupplierDeliveryZone.city.ilike(city_val))
                    & (SupplierDeliveryZone.delivery_available.is_(True))
                ),
            )
        )

    if verified_only:
        stmt = stmt.where(Supplier.verification_status == VerificationStatus.VERIFIED)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    products = db.scalars(
        stmt.options(
            selectinload(Product.supplier),
            selectinload(Product.category),
        )
        .order_by(
            (Supplier.verification_status == VerificationStatus.VERIFIED).desc(),
            Product.price_confirmed.desc(),
            Product.name.asc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    media_urls = load_media_urls(db, [p.category.image_file_id for p in products])
    items = [
        MaterialItemPublic(
            id=p.id,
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
            image_url=category_image_url(p.category, media_urls),
            price_updated_at=p.price_updated_at,
            category_slug=p.category.slug,
            category_name=p.category.name_fr,
            supplier_id=p.supplier.id,
            supplier_name=p.supplier.name,
            supplier_slug=p.supplier.slug,
            supplier_city=p.supplier.city,
            supplier_verified=p.supplier.verification_status == VerificationStatus.VERIFIED,
        )
        for p in products
    ]

    return PaginatedMaterialsResponse(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
    )


@router.post("/conversations", response_model=StartConversationResponse, status_code=status.HTTP_201_CREATED)
def start_public_conversation(
    payload: StartConversationRequest,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    """Create a conversation for an authenticated user from the homepage or supplier page."""
    initial_text = payload.initial_message.strip()
    title = initial_text[:72] + ("..." if len(initial_text) > 72 else "")

    conv = Conversation(
        user_id=current_user.id,
        title=title,
        context_jsonb={"initial_query": initial_text},
    )
    db.add(conv)
    db.flush()

    db.add(
        Message(
            conversation_id=conv.id,
            role="user",
            content=initial_text,
            structured_blocks=[],
        )
    )
    db.commit()
    db.refresh(conv)

    return StartConversationResponse(
        conversation_id=conv.id,
        title=conv.title,
        guest_session_id=None,
    )


@router.get("/conversations/{conversation_id}")
def get_public_conversation_preview(
    conversation_id: uuid.UUID,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    """Read a conversation owned by the current authenticated user."""
    conv = db.scalar(
        select(Conversation)
        .where(Conversation.id == conversation_id)
        .options(selectinload(Conversation.messages))
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation introuvable.")

    if conv.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accès refusé à cette conversation.")

    return {
        "id": str(conv.id),
        "title": conv.title,
        "context": conv.context_jsonb,
        "messages": [
            {
                "id": str(m.id),
                "role": m.role,
                "content": m.content,
                "structured_blocks": m.structured_blocks,
                "created_at": m.created_at.isoformat(),
            }
            for m in conv.messages
        ],
    }


def _create_supplier_for_user(
    db: Session,
    user: User,
    payload: SupplierApplicationBase,
) -> Supplier:
    """Create a pending Supplier profile, owner membership, and delivery zones for a user."""
    base_slug = _slugify(payload.company_name)
    slug = base_slug
    suffix = 2
    while db.scalar(select(Supplier).where(Supplier.slug == slug)):
        slug = f"{base_slug}-{suffix}"
        suffix += 1

    supplier = Supplier(
        name=payload.company_name.strip(),
        slug=slug,
        description=payload.description.strip() if payload.description else None,
        supplier_type=payload.supplier_type.strip(),
        city=payload.city.strip(),
        region=payload.region.strip(),
        address=payload.address.strip() if payload.address else None,
        phone=payload.phone.strip(),
        email=user.email,
        verification_status=VerificationStatus.PENDING,
    )
    db.add(supplier)
    db.flush()

    db.add(
        SupplierMember(
            supplier_id=supplier.id,
            user_id=user.id,
            member_role="owner",
        )
    )

    cities = {c.strip() for c in payload.delivery_cities if c.strip()} or {payload.city.strip()}
    for c in sorted(cities):
        db.add(
            SupplierDeliveryZone(
                supplier_id=supplier.id,
                city=c,
                region=payload.region.strip(),
                delivery_available=True,
            )
        )
    return supplier


@router.post(
    "/supplier-applications",
    response_model=SupplierApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_supplier_application(
    payload: SupplierApplicationRequest,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    email_service: EmailService = Depends(get_email_service),
):
    normalized_email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == normalized_email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un compte existe déjà avec cette adresse e-mail.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        city=payload.city.strip(),
        role=UserRole.SUPPLIER,
    )
    db.add(user)
    db.flush()

    supplier = _create_supplier_for_user(db, user, payload)
    access_token, raw_refresh = _issue_session_tokens(db, user, request, response)
    issue_email_verification_otp(db, user, email_service, background_tasks)
    db.commit()

    return SupplierApplicationResponse(
        supplier_id=supplier.id,
        supplier_slug=supplier.slug,
        verification_status=supplier.verification_status,
        access_token=access_token,
        refresh_token=raw_refresh,
    )


@router.post(
    "/supplier-applications/upgrade",
    response_model=SupplierApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
def upgrade_to_supplier(
    payload: SupplierUpgradeRequest,
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Promote an authenticated buyer account to supplier and create its company profile."""
    if current_user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Les comptes administrateurs ne peuvent pas devenir fournisseurs.",
        )

    existing_membership = db.scalar(
        select(SupplierMember).where(SupplierMember.user_id == current_user.id)
    )
    if current_user.role == UserRole.SUPPLIER or existing_membership:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un profil fournisseur est déjà associé à ce compte.",
        )

    current_user.role = UserRole.SUPPLIER
    current_user.full_name = payload.full_name.strip()
    current_user.phone = payload.phone.strip()
    current_user.city = payload.city.strip()

    supplier = _create_supplier_for_user(db, current_user, payload)
    access_token, raw_refresh = _issue_session_tokens(db, current_user, request, response)
    db.commit()

    return SupplierApplicationResponse(
        supplier_id=supplier.id,
        supplier_slug=supplier.slug,
        verification_status=supplier.verification_status,
        access_token=access_token,
        refresh_token=raw_refresh,
    )
