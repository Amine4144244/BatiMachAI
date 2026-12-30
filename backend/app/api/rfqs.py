import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user, get_guest_session_id, require_verified_email
from app.core.database import get_db
from app.models.catalogue import Category, Supplier, SupplierMember, VerificationStatus
from app.models.chat import Conversation
from app.models.identity import User
from app.models.operations import Notification
from app.models.procurement import (
    InvitationStatus,
    Quotation,
    QuotationItem,
    QuotationStatus,
    ReturnRequest,
    RFQ,
    RFQInvitation,
    RFQItem,
    RFQStatus,
)
from app.schemas.commercial import (
    ReturnRequestCreate,
    ReturnRequestResponse,
    normalize_commercial_terms,
)
from app.schemas.rfqs import (
    BuyerQuotationResponse,
    BuyerRFQDetailResponse,
    BuyerRFQSummaryResponse,
    CreateRFQRequest,
    NegotiateQuotationRequest,
    QuotationItemResponse,
    RFQInvitationResponse,
    RFQItemResponse,
)

router = APIRouter(tags=["rfqs"])


def _generate_rfq_reference(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    while True:
        candidate = f"RFQ-{year}-{uuid.uuid4().hex[:6].upper()}"
        if not db.scalar(select(RFQ.id).where(RFQ.reference == candidate)):
            return candidate


def _load_buyer_rfq(db: Session, rfq_id: uuid.UUID, buyer_id: uuid.UUID) -> RFQ:
    rfq = db.scalar(
        select(RFQ)
        .where(RFQ.id == rfq_id)
        .options(
            selectinload(RFQ.items),
            selectinload(RFQ.invitations),
            selectinload(RFQ.quotations).selectinload(Quotation.items),
        )
    )
    if not rfq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demande de devis introuvable.")
    if rfq.buyer_user_id != buyer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Accès refusé à cette demande de devis.")
    return rfq


def _build_rfq_detail(db: Session, rfq: RFQ) -> BuyerRFQDetailResponse:
    supplier_ids = {inv.supplier_id for inv in rfq.invitations} | {q.supplier_id for q in rfq.quotations}
    suppliers_map: dict[uuid.UUID, Supplier] = {}
    if supplier_ids:
        suppliers = db.scalars(select(Supplier).where(Supplier.id.in_(supplier_ids))).all()
        suppliers_map = {s.id: s for s in suppliers}

    invitations_out: list[RFQInvitationResponse] = []
    for inv in rfq.invitations:
        sup = suppliers_map.get(inv.supplier_id)
        invitations_out.append(
            RFQInvitationResponse(
                id=inv.id,
                supplier_id=inv.supplier_id,
                supplier_name=sup.name if sup else "Fournisseur",
                supplier_slug=sup.slug if sup else "",
                supplier_city=sup.city if sup else "",
                supplier_verified=bool(sup and sup.verification_status == VerificationStatus.VERIFIED),
                status=inv.status,
                viewed_at=inv.viewed_at,
                responded_at=inv.responded_at,
            )
        )

    quotations_out: list[BuyerQuotationResponse] = []
    for q in sorted(rfq.quotations, key=lambda x: x.total_ttc):
        sup = suppliers_map.get(q.supplier_id)
        quotations_out.append(
            BuyerQuotationResponse(
                id=q.id,
                reference=q.reference,
                supplier_id=q.supplier_id,
                supplier_name=sup.name if sup else "Fournisseur",
                supplier_slug=sup.slug if sup else "",
                supplier_phone=sup.phone if sup else None,
                supplier_verified=bool(sup and sup.verification_status == VerificationStatus.VERIFIED),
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
                else (
                    normalize_commercial_terms(sup.commercial_terms)
                    if sup and sup.commercial_terms
                    else None
                ),
                revision_count=q.revision_count,
                buyer_negotiation_note=q.buyer_negotiation_note,
                buyer_negotiation_at=q.buyer_negotiation_at,
                status=q.status,
                submitted_at=q.submitted_at,
                items=[QuotationItemResponse.model_validate(it) for it in q.items],
            )
        )

    return_rows = db.scalars(
        select(ReturnRequest)
        .where(ReturnRequest.rfq_id == rfq.id)
        .options(selectinload(ReturnRequest.quotation))
        .order_by(ReturnRequest.created_at.desc())
    ).all()
    buyer = db.scalar(select(User).where(User.id == rfq.buyer_user_id)) if return_rows else None
    return_requests_out = [
        ReturnRequestResponse(
            id=r.id,
            reference=r.reference,
            quotation_id=r.quotation_id,
            quotation_reference=r.quotation.reference if r.quotation else "",
            rfq_id=rfq.id,
            rfq_reference=rfq.reference,
            rfq_title=rfq.title,
            supplier_id=r.supplier_id,
            supplier_name=suppliers_map[r.supplier_id].name
            if r.supplier_id in suppliers_map
            else "Fournisseur",
            buyer_user_id=r.buyer_user_id,
            buyer_name=buyer.full_name if buyer else "Acheteur",
            quotation_item_id=r.quotation_item_id,
            product_name=r.product_name,
            quantity_affected=r.quantity_affected,
            unit=r.unit,
            reason=r.reason,
            description=r.description,
            status=r.status,
            supplier_response=r.supplier_response,
            commercial_terms_snapshot=normalize_commercial_terms(r.quotation.commercial_terms_snapshot)
            if r.quotation and r.quotation.commercial_terms_snapshot
            else None,
            resolved_at=r.resolved_at,
            created_at=r.created_at,
            updated_at=r.updated_at,
        )
        for r in return_rows
    ]

    return BuyerRFQDetailResponse(
        id=rfq.id,
        reference=rfq.reference,
        title=rfq.title,
        conversation_id=rfq.conversation_id,
        delivery_city=rfq.delivery_city,
        delivery_address=rfq.delivery_address,
        delivery_required=rfq.delivery_required,
        deadline_date=rfq.deadline_date,
        notes=rfq.notes,
        status=rfq.status,
        created_at=rfq.created_at,
        items=[RFQItemResponse.model_validate(it) for it in rfq.items],
        invitations=invitations_out,
        quotations=quotations_out,
        return_requests=return_requests_out,
    )


@router.post("/api/rfqs", response_model=BuyerRFQDetailResponse, status_code=status.HTTP_201_CREATED)
def create_rfq(
    payload: CreateRFQRequest,
    request: Request,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    unique_supplier_ids = list(dict.fromkeys(payload.supplier_ids))
    suppliers = db.scalars(
        select(Supplier).where(Supplier.id.in_(unique_supplier_ids), Supplier.is_active.is_(True))
    ).all()
    if len(suppliers) != len(unique_supplier_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Un ou plusieurs fournisseurs sélectionnés sont invalides ou inactifs.",
        )

    if payload.conversation_id:
        conv = db.scalar(select(Conversation).where(Conversation.id == payload.conversation_id))
        if conv:
            guest_id = get_guest_session_id(request)
            if conv.user_id is None and guest_id and conv.guest_session_id == guest_id:
                conv.user_id = current_user.id
                conv.guest_session_id = None
            elif conv.user_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Conversation non autorisée pour cette demande.",
                )

    categories_by_slug = {
        c.slug: c.id for c in db.scalars(select(Category).where(Category.is_active.is_(True))).all()
    }

    rfq = RFQ(
        reference=_generate_rfq_reference(db),
        buyer_user_id=current_user.id,
        conversation_id=payload.conversation_id,
        title=payload.title.strip(),
        delivery_city=payload.delivery_city.strip(),
        delivery_address=payload.delivery_address.strip() if payload.delivery_address else None,
        delivery_required=payload.delivery_required,
        deadline_date=payload.deadline_date,
        notes=payload.notes.strip() if payload.notes else None,
        status=RFQStatus.SENT,
    )
    db.add(rfq)
    db.flush()

    for item in payload.items:
        db.add(
            RFQItem(
                rfq_id=rfq.id,
                category_id=categories_by_slug.get(item.category_slug or ""),
                product_name=item.product_name.strip(),
                quantity=item.quantity,
                unit=item.unit.strip(),
                specifications=item.specifications or {},
                notes=item.notes.strip() if item.notes else None,
            )
        )

    for sup in suppliers:
        db.add(
            RFQInvitation(
                rfq_id=rfq.id,
                supplier_id=sup.id,
                status=InvitationStatus.PENDING,
            )
        )

    # Notify supplier team members
    members = db.scalars(
        select(SupplierMember).where(SupplierMember.supplier_id.in_(unique_supplier_ids))
    ).all()
    for member in members:
        db.add(
            Notification(
                user_id=member.user_id,
                kind="rfq_received",
                title=f"Nouvelle demande de devis : {rfq.reference}",
                body=f"{rfq.title} — Livraison : {rfq.delivery_city}",
                link_url=f"/supplier/requests/{rfq.id}",
            )
        )

    db.commit()
    loaded = _load_buyer_rfq(db, rfq.id, current_user.id)
    return _build_rfq_detail(db, loaded)


@router.get("/api/buyer/rfqs", response_model=list[BuyerRFQSummaryResponse])
def list_buyer_rfqs(
    status_filter: RFQStatus | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(RFQ)
        .where(RFQ.buyer_user_id == current_user.id)
        .options(
            selectinload(RFQ.items),
            selectinload(RFQ.invitations),
            selectinload(RFQ.quotations),
        )
        .order_by(RFQ.created_at.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(RFQ.status == status_filter)

    rfqs = db.scalars(stmt).all()
    out: list[BuyerRFQSummaryResponse] = []
    for r in rfqs:
        items_preview = ", ".join(f"{it.quantity:g} {it.unit} {it.product_name}" for it in r.items[:2])
        if len(r.items) > 2:
            items_preview += f" (+{len(r.items) - 2})"
        out.append(
            BuyerRFQSummaryResponse(
                id=r.id,
                reference=r.reference,
                title=r.title,
                delivery_city=r.delivery_city,
                delivery_required=r.delivery_required,
                deadline_date=r.deadline_date,
                status=r.status,
                items_summary=items_preview,
                invited_count=len(r.invitations),
                quotes_count=len(r.quotations),
                created_at=r.created_at,
            )
        )
    return out


@router.get("/api/buyer/rfqs/{rfq_id}", response_model=BuyerRFQDetailResponse)
def get_buyer_rfq_detail(
    rfq_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rfq = _load_buyer_rfq(db, rfq_id, current_user.id)
    return _build_rfq_detail(db, rfq)


@router.post("/api/buyer/rfqs/{rfq_id}/cancel", response_model=BuyerRFQDetailResponse)
def cancel_buyer_rfq(
    rfq_id: uuid.UUID,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    rfq = _load_buyer_rfq(db, rfq_id, current_user.id)
    if rfq.status == RFQStatus.ACCEPTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Impossible d'annuler un RFQ dont un devis a déjà été accepté.",
        )
    rfq.status = RFQStatus.CANCELLED
    db.commit()
    loaded = _load_buyer_rfq(db, rfq_id, current_user.id)
    return _build_rfq_detail(db, loaded)


def _notify_supplier_members(
    db: Session,
    supplier_id: uuid.UUID,
    kind: str,
    title: str,
    body: str,
    link_url: str,
) -> None:
    members = db.scalars(
        select(SupplierMember).where(SupplierMember.supplier_id == supplier_id)
    ).all()
    for m in members:
        db.add(
            Notification(
                user_id=m.user_id,
                kind=kind,
                title=title,
                body=body,
                link_url=link_url,
            )
        )


@router.post("/api/buyer/quotations/{quotation_id}/accept", response_model=BuyerRFQDetailResponse)
def accept_quotation(
    quotation_id: uuid.UUID,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    quote = db.scalar(
        select(Quotation)
        .where(Quotation.id == quotation_id)
        .options(selectinload(Quotation.rfq).selectinload(RFQ.quotations))
    )
    if not quote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Devis introuvable.")
    if quote.rfq.buyer_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Action non autorisée.")
    if quote.rfq.status in (RFQStatus.ACCEPTED, RFQStatus.CANCELLED, RFQStatus.CLOSED):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cette demande de devis est déjà clôturée ou acceptée.",
        )
    if quote.status != QuotationStatus.SUBMITTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ce devis ne peut plus être accepté.",
        )

    quote.status = QuotationStatus.ACCEPTED
    quote.rfq.status = RFQStatus.ACCEPTED
    _notify_supplier_members(
        db,
        quote.supplier_id,
        "quotation_accepted",
        f"Devis accepté : {quote.reference}",
        f"Votre offre pour {quote.rfq.reference} a été acceptée par l'acheteur.",
        "/supplier/quotations",
    )

    for other in quote.rfq.quotations:
        if other.id != quote.id and other.status == QuotationStatus.SUBMITTED:
            other.status = QuotationStatus.DECLINED
            _notify_supplier_members(
                db,
                other.supplier_id,
                "quotation_declined",
                f"Devis non retenu : {other.reference}",
                f"L'acheteur a retenu une autre offre pour {quote.rfq.reference}.",
                "/supplier/quotations",
            )

    db.commit()
    loaded = _load_buyer_rfq(db, quote.rfq_id, current_user.id)
    return _build_rfq_detail(db, loaded)


@router.post("/api/buyer/quotations/{quotation_id}/negotiate", response_model=BuyerRFQDetailResponse)
def negotiate_quotation(
    quotation_id: uuid.UUID,
    payload: NegotiateQuotationRequest,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    """Send a negotiation / revision request to the supplier on a submitted quotation."""
    quote = db.scalar(
        select(Quotation)
        .where(Quotation.id == quotation_id)
        .options(selectinload(Quotation.rfq))
    )
    if not quote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Devis introuvable.")
    if quote.rfq.buyer_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Action non autorisée.")
    if quote.rfq.status in (RFQStatus.ACCEPTED, RFQStatus.CANCELLED, RFQStatus.CLOSED):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cette demande de devis est déjà clôturée.",
        )
    if quote.status != QuotationStatus.SUBMITTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Seul un devis en attente de décision peut être négocié.",
        )

    cleaned_note = payload.note.strip()
    if len(cleaned_note) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Veuillez préciser votre proposition ou message de négociation.",
        )

    quote.buyer_negotiation_note = cleaned_note
    quote.buyer_negotiation_at = datetime.now(timezone.utc)
    _notify_supplier_members(
        db,
        quote.supplier_id,
        "quotation_negotiation",
        f"Demande de négociation : {quote.reference}",
        f"{current_user.full_name} souhaite discuter ou réviser votre devis ({quote.rfq.reference}).",
        f"/supplier/requests/{quote.rfq_id}",
    )
    db.commit()
    loaded = _load_buyer_rfq(db, quote.rfq_id, current_user.id)
    return _build_rfq_detail(db, loaded)


@router.post("/api/buyer/quotations/{quotation_id}/decline", response_model=BuyerRFQDetailResponse)
def decline_quotation(
    quotation_id: uuid.UUID,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    quote = db.scalar(
        select(Quotation)
        .where(Quotation.id == quotation_id)
        .options(selectinload(Quotation.rfq))
    )
    if not quote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Devis introuvable.")
    if quote.rfq.buyer_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Action non autorisée.")
    if quote.status != QuotationStatus.SUBMITTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ce devis n'est plus en attente de décision.",
        )

    quote.status = QuotationStatus.DECLINED
    _notify_supplier_members(
        db,
        quote.supplier_id,
        "quotation_declined",
        f"Devis décliné : {quote.reference}",
        f"L'acheteur a décliné votre offre pour {quote.rfq.reference}.",
        "/supplier/quotations",
    )
    db.commit()
    loaded = _load_buyer_rfq(db, quote.rfq_id, current_user.id)
    return _build_rfq_detail(db, loaded)


def _generate_return_reference(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    while True:
        candidate = f"RET-{year}-{uuid.uuid4().hex[:6].upper()}"
        if not db.scalar(select(ReturnRequest.id).where(ReturnRequest.reference == candidate)):
            return candidate


@router.post(
    "/api/buyer/quotations/{quotation_id}/returns",
    response_model=ReturnRequestResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_buyer_return_request(
    quotation_id: uuid.UUID,
    payload: ReturnRequestCreate,
    current_user: User = Depends(require_verified_email),
    db: Session = Depends(get_db),
):
    """Report a return or non-conformity strictly linked to an accepted quotation."""
    quote = db.scalar(
        select(Quotation)
        .where(Quotation.id == quotation_id)
        .options(selectinload(Quotation.rfq), selectinload(Quotation.items))
    )
    if not quote:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Devis introuvable.")
    if quote.rfq.buyer_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Action non autorisée.")
    if quote.status != QuotationStatus.ACCEPTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un signalement de retour ne peut être ouvert que sur un devis accepté.",
        )

    matched_item: QuotationItem | None = None
    if payload.quotation_item_id is not None:
        matched_item = next((it for it in quote.items if it.id == payload.quotation_item_id), None)
        if matched_item is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Ligne de devis introuvable pour ce devis.",
            )

    description = payload.description.strip()
    product_name = payload.product_name.strip() or (matched_item.description if matched_item else "")
    if not description or not product_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Le produit concerné et le motif détaillé sont obligatoires.",
        )

    ret = ReturnRequest(
        reference=_generate_return_reference(db),
        quotation_id=quote.id,
        rfq_id=quote.rfq_id,
        buyer_user_id=current_user.id,
        supplier_id=quote.supplier_id,
        quotation_item_id=matched_item.id if matched_item else None,
        product_name=product_name,
        quantity_affected=payload.quantity_affected,
        unit=(payload.unit.strip() if payload.unit else (matched_item.unit if matched_item else None)),
        reason=payload.reason,
        description=description,
        status="reported",
    )
    db.add(ret)
    db.flush()

    _notify_supplier_members(
        db,
        quote.supplier_id,
        "return_reported",
        f"Nouveau signalement de retour : {ret.reference}",
        f"{current_user.full_name} a signalé un retour pour {ret.product_name} ({quote.reference}).",
        "/supplier/returns",
    )
    db.commit()
    db.refresh(ret)

    sup = db.scalar(select(Supplier).where(Supplier.id == quote.supplier_id))
    return ReturnRequestResponse(
        id=ret.id,
        reference=ret.reference,
        quotation_id=quote.id,
        quotation_reference=quote.reference,
        rfq_id=quote.rfq_id,
        rfq_reference=quote.rfq.reference,
        rfq_title=quote.rfq.title,
        supplier_id=quote.supplier_id,
        supplier_name=sup.name if sup else "Fournisseur",
        buyer_user_id=current_user.id,
        buyer_name=current_user.full_name,
        quotation_item_id=ret.quotation_item_id,
        product_name=ret.product_name,
        quantity_affected=ret.quantity_affected,
        unit=ret.unit,
        reason=ret.reason,
        description=ret.description,
        status=ret.status,
        supplier_response=ret.supplier_response,
        commercial_terms_snapshot=normalize_commercial_terms(quote.commercial_terms_snapshot)
        if quote.commercial_terms_snapshot
        else None,
        resolved_at=ret.resolved_at,
        created_at=ret.created_at,
        updated_at=ret.updated_at,
    )
