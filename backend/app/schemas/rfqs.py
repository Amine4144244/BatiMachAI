import uuid
from datetime import date, datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field

from app.models.procurement import InvitationStatus, QuotationStatus, RFQStatus
from app.schemas.commercial import CommercialTerms, ReturnRequestResponse


class RFQItemInput(BaseModel):
    product_name: str = Field(min_length=1, max_length=220)
    category_slug: str | None = None
    quantity: Decimal = Field(gt=0)
    unit: str = Field(min_length=1, max_length=50)
    specifications: dict = Field(default_factory=dict)
    notes: str | None = Field(default=None, max_length=500)


class CreateRFQRequest(BaseModel):
    conversation_id: uuid.UUID | None = None
    title: str = Field(min_length=2, max_length=220)
    delivery_city: str = Field(min_length=2, max_length=100)
    delivery_address: str | None = Field(default=None, max_length=300)
    delivery_required: bool = True
    deadline_date: date | None = None
    notes: str | None = Field(default=None, max_length=2000)
    items: list[RFQItemInput] = Field(min_length=1)
    supplier_ids: list[uuid.UUID] = Field(min_length=1)


class RFQItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    product_name: str
    quantity: Decimal
    unit: str
    specifications: dict
    notes: str | None


class RFQInvitationResponse(BaseModel):
    id: uuid.UUID
    supplier_id: uuid.UUID
    supplier_name: str
    supplier_slug: str
    supplier_city: str
    supplier_verified: bool
    status: InvitationStatus
    viewed_at: datetime | None
    responded_at: datetime | None


class QuotationItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    rfq_item_id: uuid.UUID | None
    product_id: uuid.UUID | None
    description: str
    quantity: Decimal
    unit: str
    unit_price: Decimal
    line_total: Decimal


class NegotiateQuotationRequest(BaseModel):
    note: str = Field(min_length=3, max_length=1500)


class BuyerQuotationResponse(BaseModel):
    id: uuid.UUID
    reference: str
    supplier_id: uuid.UUID
    supplier_name: str
    supplier_slug: str
    supplier_phone: str | None = None
    supplier_verified: bool
    subtotal_ht: Decimal
    delivery_fee: Decimal
    tax_rate: Decimal
    tax_amount: Decimal
    total_ttc: Decimal
    currency: str
    delivery_lead_days: int | None
    valid_until: date | None
    notes: str | None
    commercial_terms_snapshot: CommercialTerms | None = None
    revision_count: int = 0
    buyer_negotiation_note: str | None = None
    buyer_negotiation_at: datetime | None = None
    status: QuotationStatus
    submitted_at: datetime
    items: list[QuotationItemResponse]


class BuyerRFQSummaryResponse(BaseModel):
    id: uuid.UUID
    reference: str
    title: str
    delivery_city: str
    delivery_required: bool
    deadline_date: date | None
    status: RFQStatus
    items_summary: str
    invited_count: int
    quotes_count: int
    created_at: datetime


class BuyerRFQDetailResponse(BaseModel):
    id: uuid.UUID
    reference: str
    title: str
    conversation_id: uuid.UUID | None
    delivery_city: str
    delivery_address: str | None
    delivery_required: bool
    deadline_date: date | None
    notes: str | None
    status: RFQStatus
    created_at: datetime
    items: list[RFQItemResponse]
    invitations: list[RFQInvitationResponse]
    quotations: list[BuyerQuotationResponse]
    return_requests: list[ReturnRequestResponse] = Field(default_factory=list)
