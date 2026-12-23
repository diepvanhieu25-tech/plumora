"""Pydantic request/response schemas for Authentication (D-11, PL-AUTH-01, D-50)."""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.db.models import UserModel

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    """Learner registration payload supporting both email+verification (v5.1) and legacy username."""

    username: str | None = Field(default=None, min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$")
    email: str | None = Field(default=None, max_length=255)
    display_name: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=8, max_length=128)
    pilot_code: str | None = Field(default=None, max_length=64)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip().lower()
        if not cleaned:
            return None
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("Địa chỉ email không hợp lệ.")
        return cleaned

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Tên hiển thị không được để trống.")
        if "<" in cleaned or ">" in cleaned:
            raise ValueError("Tên hiển thị không được chứa ký tự HTML (< hoặc >).")
        return cleaned

    @model_validator(mode="after")
    def require_username_or_email(self) -> RegisterRequest:
        if not self.username and not self.email:
            raise ValueError("Vui lòng nhập địa chỉ email hoặc tên đăng nhập.")
        return self


class VerifyEmailRequest(BaseModel):
    """Email verification submission supporting 1-tab 6-digit OTP or backup URL token."""

    token: str | None = Field(default=None, min_length=16, max_length=256)
    email: str | None = Field(default=None, min_length=5, max_length=255)
    otp_code: str | None = Field(default=None, pattern=r"^\d{6}$")

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip().lower()
        if not cleaned:
            return None
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("Địa chỉ email không hợp lệ.")
        return cleaned

    @model_validator(mode="after")
    def require_token_or_otp(self) -> VerifyEmailRequest:
        if self.token:
            return self
        if self.email and self.otp_code:
            return self
        raise ValueError("Vui lòng nhập mã xác thực 6 số cùng email hoặc dùng liên kết xác thực.")


class ResendVerificationRequest(BaseModel):
    """Resend email verification link request."""

    email: str = Field(..., min_length=5, max_length=255)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("Địa chỉ email không hợp lệ.")
        return cleaned


class LoginRequest(BaseModel):
    """Portal-aware login payload accepting email or username (D-11, PL3-ROLE-01, D-50)."""

    username: str = Field(..., min_length=1, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)
    portal: Literal["learner", "expert", "admin"] = "learner"


def serialize_user(user: UserModel) -> dict[str, Any]:
    """Serialize UserModel without password_hash."""
    return {
        "id": str(user.id),
        "username": user.username,
        "email": getattr(user, "email", None),
        "email_verified": bool(getattr(user, "email_verified", True)),
        "auth_provider": getattr(user, "auth_provider", "local"),
        "avatar_url": getattr(user, "avatar_url", None),
        "display_name": user.display_name,
        "role": getattr(user, "role", "learner"),
        "state_version": user.state_version,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at is not None else None,
    }
