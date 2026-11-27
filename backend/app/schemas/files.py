import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict


class MediaFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    purpose: str
    is_public: bool
    original_filename: str
    url: str
    mime_type: str
    size_bytes: int
    created_at: datetime
