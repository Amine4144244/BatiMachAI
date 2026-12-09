import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class MaterialRequirement(BaseModel):
    name: str
    category_slug: str | None = None
    quantity: float | None = None
    unit: str | None = None
    specifications: dict = Field(default_factory=dict)


class ProcurementContext(BaseModel):
    city: str | None = None
    delivery_address: str | None = None
    delivery_required: bool | None = None
    budget: str | None = None
    deadline: str | None = None
    notes: str | None = None
    materials: list[MaterialRequirement] = Field(default_factory=list)


class ConversationCreateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=220)
    initial_message: str | None = Field(default=None, max_length=2000)


class ConversationUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=220)
    is_archived: bool | None = None


class ChatMessageInput(BaseModel):
    content: str | None = Field(default=None, max_length=3000)
    request_id: uuid.UUID | None = None
    trigger_pending: bool = False
    selected_supplier_ids: list[str] = Field(default_factory=list)


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: str
    content: str
    structured_blocks: list
    created_at: datetime


class ConversationSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    is_archived: bool
    created_at: datetime
    updated_at: datetime


class ConversationDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    is_archived: bool
    context_jsonb: dict
    created_at: datetime
    updated_at: datetime
    messages: list[MessageResponse]
