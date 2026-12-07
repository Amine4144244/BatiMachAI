import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.identity import UserRole


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=40)
    city: str | None = Field(default=None, max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str | None = None


class NeonAuthExchangeRequest(BaseModel):
    # Let the verifier reject malformed short tokens with the same 403 guard
    # response as other invalid OAuth assertions.
    token: str = Field(min_length=1, max_length=8192)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    phone: str | None
    city: str | None
    role: UserRole
    is_active: bool
    email_verified: bool
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    claimed_conversations: int = 0
    user: UserResponse


class GuestSessionResponse(BaseModel):
    guest_session_id: str


class VerifyEmailOtpRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class ResendVerificationResponse(BaseModel):
    detail: str
    already_verified: bool = False
