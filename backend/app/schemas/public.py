import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.catalogue import AvailabilityStatus, VerificationStatus
from app.schemas.commercial import CommercialTerms


class CategoryPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    name_fr: str
    name_ar: str | None
    description_fr: str | None
    sort_order: int
    product_count: int = 0
    image_url: str | None = None


class DeliveryZonePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    city: str
    region: str
    delivery_available: bool
    estimated_delay_days: int | None
    min_order_note: str | None


class ProductSummaryPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    category_slug: str
    category_name: str
    unit: str
    min_order_qty: Decimal
    price_confirmed: bool
    price_negotiable: bool = True
    unit_price: Decimal | None
    currency: str
    availability_status: AvailabilityStatus
    specifications: dict
    image_url: str | None = None


class SupplierSummaryPublic(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    description: str | None
    supplier_type: str
    city: str
    region: str
    logo_url: str | None = None
    verification_status: VerificationStatus
    is_verified: bool
    delivery_cities: list[str]
    categories: list[str]
    product_previews: list[ProductSummaryPublic]


class PaginatedSuppliersResponse(BaseModel):
    items: list[SupplierSummaryPublic]
    total: int
    page: int
    page_size: int


class MaterialItemPublic(BaseModel):
    id: uuid.UUID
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
    image_url: str | None = None
    price_updated_at: datetime | None
    category_slug: str
    category_name: str
    supplier_id: uuid.UUID
    supplier_name: str
    supplier_slug: str
    supplier_city: str
    supplier_verified: bool


class PaginatedMaterialsResponse(BaseModel):
    items: list[MaterialItemPublic]
    total: int
    page: int
    page_size: int


class SupplierProfileMap(BaseModel):
    latitude: float
    longitude: float
    location_label: str
    location_precision: Literal["exact", "approximate"]
    model_url: str
    model_bearing_deg: float


class SupplierCommentPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    supplier_id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    content: str
    rating: int | None = None
    created_at: datetime


class SupplierCommentCreate(BaseModel):
    content: str = Field(min_length=2, max_length=2000)
    rating: int | None = Field(default=None, ge=1, le=5)


class SupplierDetailPublic(BaseModel):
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
    logo_url: str | None = None
    building_image_url: str | None = None
    building_map: SupplierProfileMap | None = None
    verification_status: VerificationStatus
    is_verified: bool
    payment_terms: str | None
    business_hours: str | None
    commercial_terms: CommercialTerms = Field(default_factory=CommercialTerms)
    delivery_zones: list[DeliveryZonePublic]
    categories: list[CategoryPublic]
    products: list[ProductSummaryPublic]
    comments: list[SupplierCommentPublic] = []


class PublicMetaResponse(BaseModel):
    cities: list[str]
    regions: list[str]
    supplier_types: list[str]


class SupplierAskRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)


class SupplierAskResponse(BaseModel):
    answer: str
    matched_products: list[ProductSummaryPublic]
    grounded_only: bool = True


class StartConversationRequest(BaseModel):
    initial_message: str = Field(min_length=2, max_length=2000)


class StartConversationResponse(BaseModel):
    conversation_id: uuid.UUID
    title: str
    guest_session_id: str | None = None


class SupplierApplicationBase(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=6, max_length=40)
    company_name: str = Field(min_length=2, max_length=200)
    supplier_type: str = Field(default="distributeur", max_length=64)
    city: str = Field(min_length=2, max_length=100)
    region: str = Field(min_length=2, max_length=120)
    address: str | None = Field(default=None, max_length=300)
    description: str | None = Field(default=None, max_length=1500)
    delivery_cities: list[str] = Field(default_factory=list)


class SupplierApplicationRequest(SupplierApplicationBase):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class SupplierUpgradeRequest(SupplierApplicationBase):
    pass


class SupplierApplicationResponse(BaseModel):
    supplier_id: uuid.UUID
    supplier_slug: str
    verification_status: VerificationStatus
    access_token: str
    refresh_token: str
