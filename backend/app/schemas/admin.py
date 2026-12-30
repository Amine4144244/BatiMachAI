import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

from app.models.catalogue import VerificationStatus
from app.models.identity import UserRole
from app.models.procurement import RFQStatus


class VerifySupplierRequest(BaseModel):
    action: Literal["approve", "reject", "needs_info"]
    note: str | None = Field(default=None, max_length=1000)


class ToggleActiveRequest(BaseModel):
    is_active: bool


class CategoryUpsertRequest(BaseModel):
    slug: str = Field(min_length=2, max_length=100)
    name_fr: str = Field(min_length=2, max_length=150)
    name_ar: str | None = Field(default=None, max_length=150)
    description_fr: str | None = Field(default=None, max_length=300)
    synonyms: list[str] = Field(default_factory=list)
    sort_order: int = 0
    is_active: bool = True


class CategoryImageRequest(BaseModel):
    image_file_id: uuid.UUID | None = None


class AdminDocumentItem(BaseModel):
    id: uuid.UUID
    media_file_id: uuid.UUID
    doc_type: str
    status: str
    original_filename: str
    download_url: str
    created_at: datetime


class AdminVerificationItem(BaseModel):
    supplier_id: uuid.UUID
    name: str
    slug: str
    city: str
    region: str
    supplier_type: str
    email: str | None
    phone: str | None
    verification_status: VerificationStatus
    verification_notes: str | None
    created_at: datetime
    documents: list[AdminDocumentItem]


class AdminSupplierRow(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    city: str
    supplier_type: str
    verification_status: VerificationStatus
    is_active: bool
    products_count: int
    created_at: datetime


class AdminUserRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    city: str | None
    role: UserRole
    is_active: bool
    created_at: datetime


class AdminProductRow(BaseModel):
    id: uuid.UUID
    name: str
    supplier_name: str
    category_name: str
    unit: str
    price_confirmed: bool
    price_negotiable: bool = True
    unit_price: str | None
    is_active: bool
    updated_at: datetime


class AdminCategoryRow(BaseModel):
    image_file_id: uuid.UUID | None = None
    image_url: str | None = None
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    name_fr: str
    name_ar: str | None
    description_fr: str | None
    synonyms: list[str]
    sort_order: int
    is_active: bool


class AdminRFQRow(BaseModel):
    id: uuid.UUID
    reference: str
    title: str
    buyer_name: str
    delivery_city: str
    status: RFQStatus
    invited_count: int
    quotes_count: int
    created_at: datetime


class AdminAuditLogRow(BaseModel):
    id: uuid.UUID
    actor_email: str | None
    action: str
    entity_type: str
    entity_id: str
    details: dict
    created_at: datetime


class AdminOverviewResponse(BaseModel):
    users_count: int
    suppliers_count: int
    verified_suppliers_count: int
    pending_verification_count: int
    active_products_count: int
    rfqs_count: int
    quotations_count: int
    recent_audit_logs: list[AdminAuditLogRow]
