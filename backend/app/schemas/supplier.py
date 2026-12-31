import uuid
from typing import Literal
from datetime import date, datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.catalogue import AvailabilityStatus, VerificationStatus
from app.models.procurement import InvitationStatus, QuotationStatus, RFQStatus
from app.schemas.commercial import CommercialTerms


class DeliveryZoneInput(BaseModel):
    city: str = Field(min_length=2, max_length=100)
    region: str = Field(min_length=2, max_length=120)
    delivery_available: bool = True
    estimated_delay_days: int | None = Field(default=None, ge=0, le=60)
    min_order_note: str | None = Field(default=None, max_length=255)


class SupplierLocationInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False, strict=True)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False, strict=True)
    location_precision: Literal["exact", "approximate"]
    location_label: str = Field(min_length=2, max_length=150)
    consent: Literal[True]

    @field_validator("consent", mode="before")
    @classmethod
    def require_explicit_consent(cls, value):
        if value is not True:
            raise ValueError("Le consentement explicite est obligatoire.")
        return value

    @field_validator("location_label", mode="before")
    @classmethod
    def trim_label(cls, value):
        return value.strip() if isinstance(value, str) else value


class SupplierLocationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    latitude: float | None
    longitude: float | None
    location_precision: str | None
    location_label: str | None
    location_consent_at: datetime | None
    location_withdrawn_at: datetime | None
    location_review_status: str


class DeliveryZoneResponse(DeliveryZoneInput):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID


class SupplierProfileUpdateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    supplier_type: str = Field(min_length=2, max_length=64)
    city: str = Field(min_length=2, max_length=100)
    region: str = Field(min_length=2, max_length=120)
    address: str | None = Field(default=None, max_length=300)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=255)
    website: str | None = Field(default=None, max_length=255)
    payment_terms: str | None = Field(default=None, max_length=255)
    business_hours: str | None = Field(default=None, max_length=255)
    commercial_terms: CommercialTerms | None = None
    logo_file_id: uuid.UUID | None = None
    building_image_file_id: uuid.UUID | None = None
    delivery_zones: list[DeliveryZoneInput] = Field(default_factory=list)


class SupplierDocumentInput(BaseModel):
    media_file_id: uuid.UUID
    doc_type: str = Field(min_length=2, max_length=40)


class SupplierDocumentResponse(BaseModel):
    id: uuid.UUID
    media_file_id: uuid.UUID
    doc_type: str
    status: str
    review_note: str | None
    original_filename: str
    download_url: str
    created_at: datetime


class SupplierProfileResponse(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    description: str | None
    supplier_type: str
    city: str
    region: str
    address: str | None
    phone: str | None
    email: str | None
    website: str | None
    logo_file_id: uuid.UUID | None
    logo_url: str | None
    building_image_file_id: uuid.UUID | None
    building_image_url: str | None
    verification_status: VerificationStatus
    verification_notes: str | None
    payment_terms: str | None
    business_hours: str | None
    commercial_terms: CommercialTerms = Field(default_factory=CommercialTerms)
    delivery_zones: list[DeliveryZoneResponse]
    documents: list[SupplierDocumentResponse]


class SupplierProductInput(BaseModel):
    category_slug: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=2, max_length=220)
    description: str | None = Field(default=None, max_length=2000)
    specifications: dict = Field(default_factory=dict)
    unit: str = Field(min_length=1, max_length=50)
    min_order_qty: Decimal = Field(default=Decimal("1"), gt=0)
    price_confirmed: bool = True
    price_negotiable: bool = True
    unit_price: Decimal = Field(gt=0)
    availability_status: AvailabilityStatus = AvailabilityStatus.IN_STOCK
    stock_quantity: Decimal | None = Field(default=None, ge=0)
    # Kept nullable for older clients; a supplier cannot select an image.
    image_file_id: None = None
    is_active: bool = True


class SupplierProductResponse(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    category_slug: str
    category_name: str
    name: str
    slug: str
    description: str | None
    specifications: dict
    unit: str
    min_order_qty: Decimal
    price_confirmed: bool
    price_negotiable: bool = True
    unit_price: Decimal | None
    currency: str
    availability_status: AvailabilityStatus
    stock_quantity: Decimal | None
    image_file_id: uuid.UUID | None
    image_url: str | None
    price_updated_at: datetime | None
    is_active: bool
    updated_at: datetime


class SupplierInvitationSummary(BaseModel):
    invitation_id: uuid.UUID
    rfq_id: uuid.UUID
    rfq_reference: str
    rfq_title: str
    items_summary: str
    delivery_city: str
    deadline_date: date | None
    invitation_status: InvitationStatus
    rfq_status: RFQStatus
    created_at: datetime


class QuotationLineInput(BaseModel):
    rfq_item_id: uuid.UUID | None = None
    product_id: uuid.UUID | None = None
    description: str = Field(min_length=1, max_length=220)
    quantity: Decimal = Field(gt=0)
    unit: str = Field(min_length=1, max_length=50)
    unit_price: Decimal = Field(gt=0)


class SubmitQuotationRequest(BaseModel):
    items: list[QuotationLineInput] = Field(min_length=1)
    delivery_fee: Decimal = Field(default=Decimal("0"), ge=0)
    tax_rate: Decimal = Field(default=Decimal("20.00"), ge=0, le=100)
    delivery_lead_days: int | None = Field(default=None, ge=0, le=365)
    valid_until: date | None = None
    notes: str | None = Field(default=None, max_length=2000)


class SupplierQuotationResponse(BaseModel):
    id: uuid.UUID
    rfq_id: uuid.UUID
    rfq_reference: str
    rfq_title: str
    delivery_city: str
    reference: str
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
    items: list[dict]


class SupplierRequestDetailResponse(BaseModel):
    invitation_id: uuid.UUID
    invitation_status: InvitationStatus
    rfq_id: uuid.UUID
    rfq_reference: str
    title: str
    delivery_city: str
    delivery_address: str | None
    delivery_required: bool
    deadline_date: date | None
    notes: str | None
    rfq_status: RFQStatus
    created_at: datetime
    items: list[dict]
    existing_quotation: SupplierQuotationResponse | None


class SupplierOverviewResponse(BaseModel):
    supplier_name: str
    supplier_slug: str
    verification_status: VerificationStatus
    profile_completion_pct: int
    incoming_rfqs_count: int
    pending_responses_count: int
    submitted_quotations_count: int
    accepted_quotations_count: int
    products_count: int
    unconfirmed_price_products_count: int
    recent_requests: list[SupplierInvitationSummary]
    recent_quotations: list[SupplierQuotationResponse]


class KpiMetric(BaseModel):
    value: int
    previous_value: int | None = None
    change_pct: float | None = None


class ActivitySeriesPoint(BaseModel):
    key: str
    label: str
    profile_views: int
    quotation_requests: int


class CategoryOption(BaseModel):
    slug: str
    name: str


class ProductPerformancePoint(BaseModel):
    product_id: uuid.UUID
    name: str
    category_slug: str
    category_name: str
    image_url: str | None = None
    views: int
    rfqs_count: int
    accepted_quotations_count: int


class ReturnReasonBreakdown(BaseModel):
    incorrect_specifications: int = 0
    incorrect_quantities: int = 0
    damaged_products: int = 0
    buyer_requirement_changes: int = 0
    other: int = 0


class MonthlyActivityPoint(BaseModel):
    month: str
    label: str
    invitations: int
    quotations: int
    accepted: int
    accepted_volume_mad: Decimal


class CityDemandPoint(BaseModel):
    city: str
    invitations: int
    accepted: int
    share_pct: float = 0.0


class SupplierAnalyticsResponse(BaseModel):
    supplier_name: str = ""
    supplier_slug: str = ""
    range_key: str = "30d"
    period_start: date
    period_end: date
    period_label: str
    comparison_label: str
    view_tracking_active: bool = True
    available_categories: list[CategoryOption] = Field(default_factory=list)

    # Primary KPIs with period-over-period comparisons
    profile_views: KpiMetric
    quotation_requests: KpiMetric
    responses_sent: KpiMetric
    accepted_quotations_kpi: KpiMetric

    # Time-series chart
    activity_series: list[ActivitySeriesPoint] = Field(default_factory=list)

    # RFQ & Quotation Performance
    total_invitations: int
    awaiting_response_count: int = 0
    responded_invitations: int
    response_rate_pct: float
    submitted_quotations: int
    accepted_quotations: int
    rejected_quotations: int = 0
    expired_or_unanswered_count: int = 0
    conversion_rate_pct: float
    accepted_volume_mad: Decimal

    # Response Performance
    avg_response_hours: float | None
    pending_rfqs_count: int = 0
    on_time_quotations_count: int = 0
    quotations_with_deadline_count: int = 0

    # Product & Geographic Performance
    product_performance: list[ProductPerformancePoint] = Field(default_factory=list)
    top_cities: list[CityDemandPoint] = Field(default_factory=list)

    # Returns & Cancellations
    total_returns: int = 0
    open_returns: int = 0
    resolved_returns: int = 0
    cancellation_requests_count: int = 0
    return_reasons: ReturnReasonBreakdown = Field(default_factory=ReturnReasonBreakdown)

    # Auxiliary status breakdowns
    monthly_activity: list[MonthlyActivityPoint] = Field(default_factory=list)
    invitation_status_counts: dict[str, int] = Field(default_factory=dict)
    quotation_status_counts: dict[str, int] = Field(default_factory=dict)
