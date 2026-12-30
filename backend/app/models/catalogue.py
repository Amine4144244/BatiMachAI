import enum
import uuid
from datetime import datetime
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Float,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.identity import User


class VerificationStatus(str, enum.Enum):
    PENDING = "pending"
    UNDER_REVIEW = "under_review"
    VERIFIED = "verified"
    REJECTED = "rejected"
    NEEDS_INFO = "needs_info"


class AvailabilityStatus(str, enum.Enum):
    IN_STOCK = "in_stock"
    ON_ORDER = "on_order"
    OUT_OF_STOCK = "out_of_stock"
    UNCONFIRMED = "unconfirmed"


class Supplier(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "suppliers"
    __table_args__ = (
        Index("ix_suppliers_map_location", "latitude", "longitude", postgresql_where=text("is_active = true AND verification_status = 'verified' AND location_review_status = 'approved' AND location_consent_at IS NOT NULL AND location_withdrawn_at IS NULL")),
        CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_supplier_latitude"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_supplier_longitude"),
        CheckConstraint("location_precision IS NULL OR location_precision IN ('exact', 'approximate')", name="ck_supplier_location_precision"),
        CheckConstraint("location_review_status IN ('unsubmitted', 'pending', 'approved', 'rejected', 'withdrawn')", name="ck_supplier_location_review"),
        CheckConstraint("(latitude IS NULL AND longitude IS NULL AND location_consent_at IS NULL AND location_precision IS NULL AND location_label IS NULL AND location_review_status IN ('unsubmitted', 'withdrawn')) OR (latitude IS NOT NULL AND longitude IS NOT NULL AND location_consent_at IS NOT NULL AND location_precision IS NOT NULL AND location_label IS NOT NULL AND location_review_status IN ('pending', 'approved', 'rejected'))", name="ck_supplier_location_complete"),
    )

    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(220), unique=True, index=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    supplier_type: Mapped[str] = mapped_column(String(64), default="distributeur", nullable=False)
    city: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    region: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    location_precision: Mapped[str | None] = mapped_column(String(16), nullable=True)
    location_label: Mapped[str | None] = mapped_column(String(150), nullable=True)
    location_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    location_withdrawn_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    location_review_status: Mapped[str] = mapped_column(String(16), default="unsubmitted", server_default="unsubmitted", nullable=False)
    building_photo_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)
    logo_file_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("media_files.id", ondelete="SET NULL"),
        nullable=True,
    )
    building_image_file_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("media_files.id", ondelete="SET NULL"), nullable=True,
    )
    verification_status: Mapped[VerificationStatus] = mapped_column(
        Enum(
            VerificationStatus,
            name="verification_status",
            values_callable=lambda e: [m.value for m in e],
        ),
        default=VerificationStatus.PENDING,
        index=True,
        nullable=False,
    )
    verification_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    payment_terms: Mapped[str | None] = mapped_column(String(255), nullable=True)
    business_hours: Mapped[str | None] = mapped_column(String(255), nullable=True)
    commercial_terms: Mapped[dict] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False,
    )

    members: Mapped[list["SupplierMember"]] = relationship(
        back_populates="supplier",
        cascade="all, delete-orphan",
    )
    delivery_zones: Mapped[list["SupplierDeliveryZone"]] = relationship(
        back_populates="supplier",
        cascade="all, delete-orphan",
    )
    documents: Mapped[list["SupplierDocument"]] = relationship(
        back_populates="supplier",
        cascade="all, delete-orphan",
    )
    products: Mapped[list["Product"]] = relationship(
        back_populates="supplier",
        cascade="all, delete-orphan",
    )
    comments: Mapped[list["SupplierComment"]] = relationship(
        back_populates="supplier",
        cascade="all, delete-orphan",
        order_by="desc(SupplierComment.created_at)",
    )


class SupplierComment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "supplier_comments"
    __table_args__ = (
        CheckConstraint(
            "rating IS NULL OR (rating >= 1 AND rating <= 5)",
            name="ck_supplier_comment_rating",
        ),
    )

    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suppliers.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)

    supplier: Mapped["Supplier"] = relationship(back_populates="comments")
    user: Mapped["User"] = relationship()


class SupplierBuildingPhoto(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "supplier_building_photos"
    __table_args__ = (
        UniqueConstraint("supplier_id", "view", name="uq_building_photo_view"),
        UniqueConstraint("supplier_id", "content_hash", name="uq_building_photo_content"),
        CheckConstraint("view IN ('front', 'left', 'right', 'rear', 'angle_left', 'angle_right')", name="ck_building_photo_view"),
    )
    supplier_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False, index=True)
    media_file_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("media_files.id", ondelete="RESTRICT"), nullable=False, unique=True)
    view: Mapped[str] = mapped_column(String(16), nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)


class SupplierBuildingModel(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "supplier_building_models"
    __table_args__ = (
        CheckConstraint("status IN ('queued', 'processing', 'needs_review', 'approved', 'rejected', 'failed', 'superseded', 'withdrawn')", name="ck_building_model_status"),
        Index("uq_building_model_active", "supplier_id", unique=True, postgresql_where=text("status IN ('queued', 'processing', 'needs_review')")),
        Index("uq_building_model_approved", "supplier_id", unique=True, postgresql_where=text("status = 'approved'")),
        Index("ix_building_model_work", "status", "lease_expires_at", "created_at"),
    )
    supplier_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), default="queued", nullable=False)
    generator_version: Mapped[str] = mapped_column(String(32), nullable=False)
    spec: Mapped[dict] = mapped_column(JSONB, nullable=False)
    source_photos: Mapped[list] = mapped_column(JSONB, nullable=False)
    source_consent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    lease_token: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    lease_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    private_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    public_key: Mapped[str | None] = mapped_column(String(500), nullable=True)
    public_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(100), nullable=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SupplierMember(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "supplier_members"
    __table_args__ = (UniqueConstraint("supplier_id", "user_id", name="uq_supplier_member"),)

    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suppliers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    member_role: Mapped[str] = mapped_column(String(40), default="owner", nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    supplier: Mapped["Supplier"] = relationship(back_populates="members")


class SupplierDeliveryZone(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "supplier_delivery_zones"

    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suppliers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    city: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    region: Mapped[str] = mapped_column(String(120), nullable=False)
    delivery_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    estimated_delay_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    min_order_note: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    supplier: Mapped["Supplier"] = relationship(back_populates="delivery_zones")


class SupplierDocument(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "supplier_documents"

    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suppliers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    media_file_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("media_files.id", ondelete="CASCADE"),
        nullable=False,
    )
    doc_type: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="pending", nullable=False)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    supplier: Mapped["Supplier"] = relationship(back_populates="documents")


class Category(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "categories"

    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    name_fr: Mapped[str] = mapped_column(String(150), nullable=False)
    name_ar: Mapped[str | None] = mapped_column(String(150), nullable=True)
    description_fr: Mapped[str | None] = mapped_column(String(300), nullable=True)
    synonyms: Mapped[list[str]] = mapped_column(JSONB, default=list, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    image_file_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("media_files.id", ondelete="SET NULL"), nullable=True,
    )

    products: Mapped[list["Product"]] = relationship(back_populates="category")


class Product(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("supplier_id", "slug", name="uq_supplier_product_slug"),
        Index("ix_products_specifications_gin", "specifications", postgresql_using="gin"),
    )

    supplier_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("suppliers.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("categories.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(220), index=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    specifications: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    unit: Mapped[str] = mapped_column(String(50), nullable=False)
    min_order_qty: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("1"), nullable=False)
    price_confirmed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    price_negotiable: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False,
    )
    unit_price: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="MAD", nullable=False)
    availability_status: Mapped[AvailabilityStatus] = mapped_column(
        Enum(
            AvailabilityStatus,
            name="availability_status",
            values_callable=lambda e: [m.value for m in e],
        ),
        default=AvailabilityStatus.UNCONFIRMED,
        nullable=False,
    )
    stock_quantity: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    image_file_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("media_files.id", ondelete="SET NULL"),
        nullable=True,
    )
    price_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    supplier: Mapped["Supplier"] = relationship(back_populates="products")
    category: Mapped["Category"] = relationship(back_populates="products")
