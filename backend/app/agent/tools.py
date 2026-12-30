"""Deterministic backend procurement tools backed strictly by PostgreSQL data."""

from __future__ import annotations

import re
import uuid
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.agent.catalogue_search import hybrid_product_ids
from app.services.category_images import category_image_url
from app.services.media import load_media_urls
from app.models.catalogue import (
    Category,
    Product,
    Supplier,
    SupplierDeliveryZone,
    VerificationStatus,
)
from app.models.identity import User
from app.models.procurement import Quotation, RFQ
from app.schemas.commercial import format_commercial_terms_text


def _source_images(db: Session, products: list[Product]) -> dict[str, str]:
    media_urls = load_media_urls(db, (p.category.image_file_id for p in products if p.category))
    return {
        str(p.id): category_image_url(p.category, media_urls)
        for p in products if p.category
    }


def _supplier_source_details(supplier: Supplier) -> dict[str, Any]:
    return {
        "supplier_name": supplier.name,
        "supplier_type": supplier.supplier_type,
        "supplier_city": supplier.city,
        "supplier_verified": supplier.verification_status == VerificationStatus.VERIFIED,
    }


def _normalize_city(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = value.strip()
    aliases = {
        "casa": "Casablanca",
        "dar el beida": "Casablanca",
        "kech": "Marrakech",
        "marrakesh": "Marrakech",
        "fes": "Fès",
        "meknes": "Meknès",
        "tangier": "Tanger",
        "tanja": "Tanger",
        "kenitra": "Kénitra",
        "sale": "Salé",
        "temara": "Témara",
    }
    return aliases.get(cleaned.lower(), cleaned)


_SEARCH_STOPWORDS = frozenset({
    "de", "du", "des", "la", "le", "les", "et", "ou", "en", "un", "une",
    "au", "aux", "sur", "pour", "par", "avec", "sans", "dans", "vers",
    "je", "tu", "il", "nous", "vous", "ce", "cet", "cette", "ces",
    "dyal", "dial", "dyl", "bghit", "bighit", "hta", "ah", "oui", "non",
})


def _resolve_category_slug(db: Session, raw: str | None) -> str | None:
    if not raw:
        return None
    val = raw.strip().lower()
    categories = db.scalars(select(Category).where(Category.is_active.is_(True))).all()

    # Pass 1: exact match on slug, French name, or synonym
    for cat in categories:
        if cat.slug == val or cat.name_fr.lower() == val:
            return cat.slug
        if any(syn.strip().lower() == val for syn in (cat.synonyms or [])):
            return cat.slug

    # Pass 2: longest phrase/synonym match so "fer à béton" beats "béton"
    best_slug: str | None = None
    best_len = 0
    for cat in categories:
        candidates = [cat.name_fr.lower(), *(s.strip().lower() for s in (cat.synonyms or []) if s and s.strip())]
        for cand in candidates:
            if len(cand) < 3:
                continue
            if re.search(rf"(?<!\w){re.escape(cand)}(?!\w)", val) and len(cand) > best_len:
                best_len = len(cand)
                best_slug = cat.slug
    return best_slug


_DARIJA_FILLER_NAMES = frozenset({
    "bghit", "bighit", "beghit", "baghi", "bagha", "bghina",
    "kanqleb", "kan9leb", "dyal", "dial", "dyl", "3afak", "afak",
    "je veux", "je cherche", "besoin", "devis", "commande",
})

_LEADING_INTENT_RE = re.compile(
    r"^(?:(?:je\s+(?:veux|cherche|souhaite)|j['’]ai\s+besoin\s+d[e'’]|besoin\s+d[e'’]|"
    r"b[ei]?ghit|bagh[ia]|bghina|kan[q9]leb\s+(?:3la|ala)|3afak|afak|svp|s['’]il\s+vous\s+pla[iî]t)\s+)+",
    re.IGNORECASE,
)
_LEADING_LINK_RE = re.compile(r"^(?:(?:d[iy]?al|dyl|de|du|des|d['’])\s+)+", re.IGNORECASE)


def _clean_material_name(raw: object) -> str:
    """Strip Darija/French request verbs so words like 'bighit' never become product names."""
    if not isinstance(raw, str):
        return ""
    text = re.sub(r"\s+", " ", raw).strip(" -,:;.")
    text = _LEADING_INTENT_RE.sub("", text).strip(" -,:;.")
    text = _LEADING_LINK_RE.sub("", text).strip(" -,:;.")
    if not text or text.lower() in _DARIJA_FILLER_NAMES:
        return ""
    return text


def _compute_missing_fields(ctx: dict[str, Any]) -> list[str]:
    missing: list[str] = []
    if not ctx.get("city"):
        missing.append("Ville du chantier")
    materials = ctx.get("materials") or []
    if not materials:
        missing.append("Matériaux souhaités")
    else:
        if any(m.get("quantity") is None for m in materials):
            missing.append("Quantités précises")
    if ctx.get("delivery_required") is None:
        missing.append("Besoin de livraison")
    return missing


def extract_requirements_tool(
    db: Session,
    current_context: dict[str, Any],
    args: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Merge extracted procurement parameters into conversation context."""
    updated = dict(current_context or {})

    if args.get("city"):
        updated["city"] = _normalize_city(args["city"])
    if args.get("delivery_address"):
        updated["delivery_address"] = args["delivery_address"].strip()
    if args.get("delivery_required") is not None:
        updated["delivery_required"] = bool(args["delivery_required"])
    if args.get("budget"):
        updated["budget"] = str(args["budget"]).strip()
    if args.get("deadline"):
        updated["deadline"] = str(args["deadline"]).strip()
    if args.get("notes"):
        updated["notes"] = str(args["notes"]).strip()

    incoming_materials = args.get("materials")
    if isinstance(incoming_materials, list) and incoming_materials:
        normalized_mats = []
        for mat in incoming_materials:
            if not isinstance(mat, dict):
                continue
            clean_name = _clean_material_name(mat.get("name"))
            if not clean_name:
                continue
            cat_slug = _resolve_category_slug(
                db,
                mat.get("category_slug") or clean_name,
            )
            normalized_mats.append(
                {
                    "name": clean_name,
                    "category_slug": cat_slug,
                    "quantity": mat.get("quantity"),
                    "unit": mat.get("unit"),
                    "specifications": mat.get("specifications") or {},
                }
            )
        if normalized_mats:
            updated["materials"] = normalized_mats

    missing_fields = _compute_missing_fields(updated)
    block = {
        "type": "requirement_summary",
        "data": {
            "city": updated.get("city"),
            "delivery_address": updated.get("delivery_address"),
            "delivery_required": updated.get("delivery_required"),
            "budget": updated.get("budget"),
            "deadline": updated.get("deadline"),
            "materials": updated.get("materials") or [],
            "missing_fields": missing_fields,
        },
    }
    return updated, block


def search_suppliers_tool(
    db: Session,
    args: dict[str, Any],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Search real suppliers and matching products from PostgreSQL."""
    query_text = (args.get("query") or "").strip()
    city = _normalize_city(args.get("city"))
    cat_slug = _resolve_category_slug(db, args.get("category_slug") or query_text)
    verified_only = bool(args.get("verified_only", False))
    delivery_required = args.get("delivery_required")

    stmt = (
        select(Supplier)
        .where(Supplier.is_active.is_(True))
        .options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.products).selectinload(Product.category),
        )
    )
    if verified_only:
        stmt = stmt.where(Supplier.verification_status == VerificationStatus.VERIFIED)

    query_tokens = [
        tok
        for tok in re.findall(r"[a-zA-ZÀ-ÿ0-9]{2,}", query_text.lower())
        if tok not in _SEARCH_STOPWORDS
    ]
    search_diagnostics: dict[str, Any] = {}
    ranked_ids = hybrid_product_ids(
        db, query_text, city=city, category_slug=cat_slug,
        verified_only=verified_only, delivery_required=delivery_required,
        diagnostics=search_diagnostics,
    ) if query_text else []
    matching_ids = set(ranked_ids)
    if ranked_ids:
        stmt = stmt.where(Supplier.products.any(Product.id.in_([uuid.UUID(value) for value in ranked_ids])))
    all_suppliers = db.scalars(stmt).all()

    scored: list[tuple[int, dict[str, Any], list[dict[str, Any]]]] = []
    source_products: dict[str, Product] = {}
    for sup in all_suppliers:
        active_products = [p for p in sup.products if p.is_active]
        scored_products: list[tuple[int, Product]] = []

        for prod in active_products:
            cat_match = bool(cat_slug and prod.category and prod.category.slug == cat_slug)
            if cat_slug and not cat_match:
                continue
            product_haystack = " ".join(
                [
                    prod.name.lower(),
                    (prod.description or "").lower(),
                    prod.category.name_fr.lower() if prod.category else "",
                    " ".join(str(v).lower() for v in (prod.specifications or {}).values()),
                ]
            )
            token_hits = sum(
                1
                for tok in query_tokens
                if re.search(rf"(?<!\w){re.escape(tok)}", product_haystack)
            )
            if ranked_ids:
                if str(prod.id) in matching_ids:
                    scored_products.append((token_hits, prod))
            elif cat_match or token_hits > 0 or (not cat_slug and not query_tokens):
                scored_products.append((token_hits, prod))

        if ranked_ids:
            matching_products = [
                prod for _, prod in sorted(scored_products, key=lambda item: ranked_ids.index(str(item[1].id)))
            ]
        else:
            matching_products = [
                prod for _, prod in sorted(scored_products, key=lambda item: (-item[0], item[1].name))
            ]

        if (cat_slug or query_tokens) and not matching_products:
            continue

        delivery_zones = [z for z in sup.delivery_zones if z.delivery_available]
        delivers_to_city = False
        matched_zone_delay: int | None = None
        if city:
            for z in delivery_zones:
                if z.city.lower() == city.lower():
                    delivers_to_city = True
                    matched_zone_delay = z.estimated_delay_days
                    break
            based_in_city = sup.city.lower() == city.lower()
            if delivery_required and not delivers_to_city:
                continue
            if not delivers_to_city and not based_in_city:
                continue

        reasons: list[str] = []
        score = 0
        if sup.verification_status == VerificationStatus.VERIFIED:
            score += 30
            reasons.append("Fournisseur vérifié")
        if city and delivers_to_city:
            score += 25
            delay_txt = f" ({matched_zone_delay} j estimés)" if matched_zone_delay else ""
            reasons.append(f"Livraison confirmée à {city}{delay_txt}")
        elif city and sup.city.lower() == city.lower():
            score += 15
            reasons.append(f"Basé à {sup.city}")

        if matching_products:
            score += min(30, len(matching_products) * 10)
            if ranked_ids:
                score += max(0, 40 - ranked_ids.index(str(matching_products[0].id)))
            if any(p.price_confirmed for p in matching_products):
                score += 10
                reasons.append("Tarif catalogue confirmé disponible")
            else:
                reasons.append("Devis sur demande pour ce produit")

        serialized_prods = [
            {
                "id": str(p.id),
                "name": p.name,
                "category_name": p.category.name_fr if p.category else "",
                "unit": p.unit,
                "min_order_qty": float(p.min_order_qty),
                "price_confirmed": p.price_confirmed,
                "price_negotiable": p.price_negotiable,
                "unit_price": float(p.unit_price) if p.unit_price is not None else None,
                "currency": p.currency,
                "availability_status": p.availability_status.value,
                "stock_quantity": float(p.stock_quantity) if p.stock_quantity is not None else None,
                "specifications": p.specifications or {},
                "supplier_name": sup.name,
                "supplier_slug": sup.slug,
            }
            for p in matching_products[:3]
        ]
        source_products.update((str(p.id), p) for p in matching_products[:3])

        supplier_card = {
            "supplier_id": str(sup.id),
            "slug": sup.slug,
            "name": sup.name,
            "city": sup.city,
            "region": sup.region,
            "supplier_type": sup.supplier_type,
            "is_verified": sup.verification_status == VerificationStatus.VERIFIED,
            "delivery_cities": [z.city for z in delivery_zones],
            "commercial_terms_summary": format_commercial_terms_text(sup.commercial_terms),
            "match_reasons": reasons,
            "matching_products": serialized_prods,
        }
        scored.append((score, supplier_card, serialized_prods))

    scored.sort(key=lambda item: (-item[0], item[1]["name"]))
    top_suppliers = [item[1] for item in scored[:6]]
    source_images = _source_images(db, [source_products[p["id"]] for sup in top_suppliers for p in sup["matching_products"]])

    blocks: list[dict[str, Any]] = []
    if query_text:
        blocks.append({"type": "search_status", "data": search_diagnostics})
    if top_suppliers:
        blocks.append({"type": "supplier_cards", "data": {"suppliers": top_suppliers}})
        sources = []
        for sup in top_suppliers:
            for product in sup["matching_products"]:
                sources.append({
                    "number": len(sources) + 1,
                    "supplier_id": sup["supplier_id"],
                    "product_id": product["id"],
                    "title": f"{product['name']} — {sup['name']}",
                    "image_url": source_images.get(product["id"]),
                    "supplier_name": sup["name"],
                    "supplier_type": sup["supplier_type"],
                    "supplier_city": sup["city"],
                    "supplier_verified": sup["is_verified"],
                    "url": f"/suppliers/{sup['slug']}?product={product['id']}#product-{product['id']}",
                })
        if sources:
            blocks.append({"type": "sources", "data": {"items": sources}})
    else:
        blocks.append(
            {
                "type": "empty_state",
                "data": {
                    "message": "Aucun fournisseur de notre base ne correspond exactement à ces critères.",
                    "suggestions": [
                        "Élargir la zone de livraison à une ville voisine",
                        "Retirer une spécification optionnelle (ex. classe ou diamètre)",
                        "Consulter l'annuaire complet des fournisseurs",
                    ],
                },
            }
        )

    tool_summary = {
        "count": len(top_suppliers),
        "city": city,
        "category_slug": cat_slug,
        "suppliers": top_suppliers,
        "sources": sources if top_suppliers else [],
        "search_status": search_diagnostics,
    }
    return tool_summary, blocks


def get_supplier_details_tool(
    db: Session,
    args: dict[str, Any],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    identifier = (args.get("supplier_slug") or args.get("supplier_name") or "").strip()
    if not identifier:
        return {"error": "Identifiant fournisseur requis."}, []

    sup = db.scalar(
        select(Supplier)
        .where(
            Supplier.is_active.is_(True),
            or_(Supplier.slug == identifier, Supplier.name.ilike(f"%{identifier}%")),
        )
        .options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.products).selectinload(Product.category),
        )
    )
    if not sup:
        return {"found": False, "message": "Fournisseur introuvable."}, []

    products = [
        {
            "id": str(p.id),
            "name": p.name,
            "category_name": p.category.name_fr if p.category else "",
            "unit": p.unit,
            "min_order_qty": float(p.min_order_qty),
            "price_confirmed": p.price_confirmed,
            "price_negotiable": p.price_negotiable,
            "unit_price": float(p.unit_price) if p.unit_price is not None else None,
            "currency": p.currency,
            "availability_status": p.availability_status.value,
            "stock_quantity": float(p.stock_quantity) if p.stock_quantity is not None else None,
            "specifications": p.specifications or {},
            "supplier_name": sup.name,
            "supplier_slug": sup.slug,
        }
        for p in sup.products
        if p.is_active
    ]
    product_images = _source_images(db, [p for p in sup.products if p.is_active][:6])
    data = {
        "found": True,
        "supplier_id": str(sup.id),
        "name": sup.name,
        "slug": sup.slug,
        "city": sup.city,
        "region": sup.region,
        "is_verified": sup.verification_status == VerificationStatus.VERIFIED,
        "payment_terms": sup.payment_terms,
        "business_hours": sup.business_hours,
        "commercial_terms_summary": format_commercial_terms_text(sup.commercial_terms),
        "delivery_zones": [
            {
                "city": z.city,
                "delivery_available": z.delivery_available,
                "estimated_delay_days": z.estimated_delay_days,
            }
            for z in sup.delivery_zones
        ],
        "products": products[:6],
    }
    blocks = [{"type": "product_cards", "data": {"products": products[:6]}}] if products else []
    blocks.append({"type": "sources", "data": {"items": [
        {
            "number": idx + 1, "supplier_id": str(sup.id),
            "product_id": product["id"],
            "title": f"{product['name']} — {sup.name}",
            "image_url": product_images.get(product["id"]),
            **_supplier_source_details(sup),
            "url": f"/suppliers/{sup.slug}?product={product['id']}#product-{product['id']}",
        }
        for idx, product in enumerate(products[:6])
    ] or [{"number": 1, "supplier_id": str(sup.id), "product_id": "",
            "title": f"Fiche fournisseur — {sup.name}",
            **_supplier_source_details(sup), "url": f"/suppliers/{sup.slug}"}]}})
    data["sources"] = blocks[-1]["data"]["items"]
    return data, blocks


def compare_suppliers_tool(
    db: Session,
    args: dict[str, Any],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    supplier_ids = args.get("supplier_ids") or []
    city = _normalize_city(args.get("city"))
    cat_slug = _resolve_category_slug(db, args.get("category_slug"))

    parsed_ids: list[uuid.UUID] = []
    for raw_id in supplier_ids:
        try:
            parsed_ids.append(uuid.UUID(str(raw_id)))
        except ValueError:
            continue

    stmt = (
        select(Supplier)
        .where(Supplier.is_active.is_(True))
        .options(
            selectinload(Supplier.delivery_zones),
            selectinload(Supplier.products).selectinload(Product.category),
        )
    )
    if parsed_ids:
        stmt = stmt.where(Supplier.id.in_(parsed_ids))
    elif city:
        stmt = stmt.where(
            or_(
                Supplier.city.ilike(city),
                Supplier.delivery_zones.any(SupplierDeliveryZone.city.ilike(city)),
            )
        )

    suppliers = db.scalars(stmt.limit(4)).all()
    if not suppliers:
        return {"rows": [], "message": "Aucun fournisseur à comparer."}, []

    rows = []
    sources = []
    best_products: list[Product] = []
    for sup in suppliers:
        prods = [
            p for p in sup.products
            if p.is_active and (not cat_slug or (p.category and p.category.slug == cat_slug))
        ] or [p for p in sup.products if p.is_active]

        best_prod = next((p for p in prods if p.price_confirmed), prods[0] if prods else None)
        if best_prod:
            best_products.append(best_prod)
        sources.append({
            "number": len(sources) + 1, "supplier_id": str(sup.id),
            "product_id": str(best_prod.id) if best_prod else "",
            "title": f"{best_prod.name} — {sup.name}" if best_prod else f"Fiche fournisseur — {sup.name}",
            **_supplier_source_details(sup),
            "url": (f"/suppliers/{sup.slug}?product={best_prod.id}#product-{best_prod.id}"
                    if best_prod else f"/suppliers/{sup.slug}"),
        })
        zones = [z for z in sup.delivery_zones if z.delivery_available]
        city_zone = next((z for z in zones if city and z.city.lower() == city.lower()), None)

        rows.append(
            {
                "supplier_id": str(sup.id),
                "slug": sup.slug,
                "name": sup.name,
                "city": sup.city,
                "is_verified": sup.verification_status == VerificationStatus.VERIFIED,
                "product_name": best_prod.name if best_prod else "Catalogue général",
                "unit_price_display": (
                    f"{best_prod.unit_price} {best_prod.currency}/{best_prod.unit}"
                    + (" · Négociable" if best_prod.price_negotiable else "")
                    if best_prod and best_prod.unit_price is not None
                    else "Prix sur demande"
                ),
                "min_order_qty": (
                    f"{best_prod.min_order_qty} {best_prod.unit}" if best_prod else "À préciser"
                ),
                "delivery_display": (
                    f"Oui ({city_zone.estimated_delay_days} j)"
                    if city_zone and city_zone.estimated_delay_days
                    else ("Oui" if city_zone else ", ".join(z.city for z in zones[:3]) or "À confirmer")
                ),
                "commercial_terms_summary": format_commercial_terms_text(sup.commercial_terms) or "Non renseignées",
            }
        )

    source_images = _source_images(db, best_products)
    for source in sources:
        source["image_url"] = source_images.get(source["product_id"])

    return {"rows": rows, "sources": sources}, [
        {"type": "comparison_table", "data": {"rows": rows}},
        {"type": "sources", "data": {"items": sources}},
    ]


def prepare_rfq_draft_tool(
    db: Session,
    current_context: dict[str, Any],
    args: dict[str, Any],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Assemble an RFQ draft card for buyer confirmation without submitting it."""
    raw_ids = list(args.get("supplier_ids") or [])
    raw_names = list(args.get("supplier_names") or [])
    parsed_ids: list[uuid.UUID] = []
    lookup_tokens: list[str] = []

    for sid in raw_ids:
        token = str(sid).strip()
        if not token:
            continue
        try:
            parsed_ids.append(uuid.UUID(token))
        except ValueError:
            lookup_tokens.append(token)

    for name in raw_names:
        token = str(name).strip()
        if token:
            lookup_tokens.append(token)

    # Fall back to the single recently discussed supplier when user confirms ("ah" / "oui")
    # without clicking a checkbox in the UI.
    if not parsed_ids and not lookup_tokens:
        recent = current_context.get("recent_suppliers") or []
        if len(recent) == 1 and recent[0].get("supplier_id"):
            try:
                parsed_ids.append(uuid.UUID(str(recent[0]["supplier_id"])))
            except ValueError:
                pass

    suppliers_by_id: dict[uuid.UUID, Supplier] = {}
    if parsed_ids:
        for sup in db.scalars(
            select(Supplier).where(Supplier.id.in_(parsed_ids), Supplier.is_active.is_(True))
        ).all():
            suppliers_by_id[sup.id] = sup

    for token in lookup_tokens:
        matched = db.scalar(
            select(Supplier).where(
                Supplier.is_active.is_(True),
                or_(Supplier.slug == token.lower(), Supplier.name.ilike(f"%{token}%")),
            )
        )
        if matched:
            suppliers_by_id[matched.id] = matched

    suppliers = list(suppliers_by_id.values())

    city = _normalize_city(args.get("delivery_city") or current_context.get("city"))
    context_materials = [
        m for m in (current_context.get("materials") or [])
        if isinstance(m, dict) and _clean_material_name(m.get("name"))
    ]
    raw_items = args.get("items") or context_materials
    cleaned_items: list[dict[str, Any]] = []
    for idx, it in enumerate(raw_items):
        if not isinstance(it, dict):
            continue
        fallback_name = (
            _clean_material_name(context_materials[idx].get("name"))
            if idx < len(context_materials)
            else ""
        )
        prod_name = (
            _clean_material_name(it.get("product_name"))
            or _clean_material_name(it.get("name"))
            or fallback_name
        )
        if not prod_name:
            continue
        cleaned_items.append(
            {
                "product_name": prod_name,
                "category_slug": it.get("category_slug") or _resolve_category_slug(db, prod_name),
                "quantity": it.get("quantity") or 1,
                "unit": it.get("unit") or "unité",
                "specifications": it.get("specifications") or {},
            }
        )

    if not cleaned_items:
        return {
            "ready": False,
            "error": "Aucun matériau précisé pour préparer la demande de devis.",
        }, []
    if not suppliers:
        return {
            "ready": False,
            "error": "Veuillez sélectionner au moins un fournisseur réel pour préparer le devis.",
        }, []

    rfq_data = {
        "title": args.get("title") or f"Demande de devis — {city or 'Chantier'}",
        "delivery_city": city or "",
        "delivery_address": args.get("delivery_address") or current_context.get("delivery_address"),
        "delivery_required": (
            args["delivery_required"]
            if args.get("delivery_required") is not None
            else bool(current_context.get("delivery_required", True))
        ),
        "deadline_date": args.get("deadline_date") or current_context.get("deadline"),
        "notes": args.get("notes") or current_context.get("notes"),
        "items": cleaned_items,
        "suppliers": [
            {
                "supplier_id": str(s.id),
                "slug": s.slug,
                "name": s.name,
                "city": s.city,
                "is_verified": s.verification_status == VerificationStatus.VERIFIED,
            }
            for s in suppliers
        ],
    }

    return {"ready": True, "draft": rfq_data}, [{"type": "rfq_review", "data": rfq_data}]


def get_quotation_status_tool(
    db: Session,
    current_user: User | None,
) -> dict[str, Any]:
    if not current_user:
        return {
            "authenticated": False,
            "message": "Connectez-vous pour consulter le statut de vos demandes de devis.",
            "rfqs": [],
        }

    rfqs = db.scalars(
        select(RFQ)
        .where(RFQ.buyer_user_id == current_user.id)
        .options(selectinload(RFQ.quotations))
        .order_by(RFQ.created_at.desc())
        .limit(5)
    ).all()
    return {
        "authenticated": True,
        "rfqs": [
            {
                "id": str(r.id),
                "reference": r.reference,
                "title": r.title,
                "status": r.status.value,
                "delivery_city": r.delivery_city,
                "quotes_count": len(r.quotations),
            }
            for r in rfqs
        ],
    }


def compare_quotations_tool(
    db: Session,
    current_user: User | None,
    args: dict[str, Any],
) -> dict[str, Any]:
    if not current_user:
        return {"authenticated": False, "message": "Connexion requise.", "quotations": []}
    rfq_id = args.get("rfq_id")
    if not rfq_id:
        return {"error": "rfq_id requis"}
    rfq = db.scalar(
        select(RFQ)
        .where(RFQ.id == rfq_id, RFQ.buyer_user_id == current_user.id)
        .options(selectinload(RFQ.quotations))
    )
    if not rfq:
        return {"error": "Demande de devis introuvable."}
    return {
        "rfq_reference": rfq.reference,
        "quotations": [
            {
                "id": str(q.id),
                "reference": q.reference,
                "total_ttc": float(q.total_ttc),
                "delivery_fee": float(q.delivery_fee),
                "delivery_lead_days": q.delivery_lead_days,
                "status": q.status.value,
            }
            for q in sorted(rfq.quotations, key=lambda x: x.total_ttc)
        ],
    }
