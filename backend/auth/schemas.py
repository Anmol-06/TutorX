"""
auth/schemas.py — Pydantic v2 request/response schemas for auth routes.
Separate from ORM models to avoid coupling API contracts to DB internals.
"""
from __future__ import annotations
import re
from datetime import datetime
from typing import Any

from pydantic import BaseModel, EmailStr, Field, field_validator


# ---------------------------------------------------------------------------
# Shared password validator
# ---------------------------------------------------------------------------

def _validate_password_strength(v: str) -> str:
    """Enforce strong password: min 8 chars, upper, lower, digit, special."""
    if len(v) < 8:
        raise ValueError("Password must be at least 8 characters")
    if len(v) > 128:
        raise ValueError("Password must be at most 128 characters")
    if not re.search(r"[A-Z]", v):
        raise ValueError("Password must contain at least one uppercase letter")
    if not re.search(r"[a-z]", v):
        raise ValueError("Password must contain at least one lowercase letter")
    if not re.search(r"[0-9]", v):
        raise ValueError("Password must contain at least one digit")
    if not re.search(r"[^A-Za-z0-9]", v):
        raise ValueError("Password must contain at least one special character")
    return v


# ---------------------------------------------------------------------------
# Registration / Login
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    name: str | None = Field(default=None, max_length=100)

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        return _validate_password_strength(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., max_length=128)

class VerifyEmailRequest(BaseModel):
    token: str = Field(..., max_length=2048)

class ChangePasswordRequest(BaseModel):
    old_password: str = Field(..., max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def new_password_strength(cls, v: str) -> str:
        return _validate_password_strength(v)


# ---------------------------------------------------------------------------
# Responses
# ---------------------------------------------------------------------------

class UserOut(BaseModel):
    id: str
    email: str
    name: str | None
    is_verified: bool
    created_at: datetime
    last_login_at: datetime | None

    model_config = {"from_attributes": True}


class ProfileOut(BaseModel):
    grade_level: str | None = None
    subject: str | None = None
    topic: str | None = None
    prior_knowledge_level: str | None = None
    strength_weakness_notes: str | None = None
    learning_style: str | None = None
    language: str | None = None
    last_updated: datetime | None = None

    model_config = {"from_attributes": True}


class MeResponse(BaseModel):
    user: UserOut
    profile: ProfileOut | None


class MessageResponse(BaseModel):
    message: str


# ---------------------------------------------------------------------------
# Updates / Creation
# ---------------------------------------------------------------------------

class ProfileUpdateRequest(BaseModel):
    gradeLevel: str | None = Field(default=None, max_length=100)
    subject: str | None = Field(default=None, max_length=255)
    topic: str | None = Field(default=None, max_length=255)
    priorKnowledgeLevel: str | None = Field(default=None, max_length=100)
    strengthWeaknessNotes: str | None = Field(default=None, max_length=2000)
    learningStyle: str | None = Field(default=None, max_length=255)
    language: str | None = Field(default=None, max_length=100)


class SyllabusTreeCreateRequest(BaseModel):
    subject: str = Field(..., max_length=255)
    tree: dict[str, Any]


# ---------------------------------------------------------------------------
# Guest data migration
# ---------------------------------------------------------------------------

class GuestProfilePayload(BaseModel):
    """Mirrors the localStorage studentProfile shape."""
    gradeLevel: str | None = Field(default=None, max_length=100)
    subject: str | None = Field(default=None, max_length=255)
    topic: str | None = Field(default=None, max_length=255)
    priorKnowledgeLevel: str | None = Field(default=None, max_length=100)
    strengthWeaknessNotes: str | None = Field(default=None, max_length=2000)
    learningStyle: str | None = Field(default=None, max_length=255)
    language: str | None = Field(default=None, max_length=100)


class GuestSyllabusPayload(BaseModel):
    """A single syllabus tree from localStorage, keyed by subject."""
    subject: str = Field(..., max_length=255)
    tree: dict[str, Any]


class MigrateGuestDataRequest(BaseModel):
    profile: GuestProfilePayload | None = None
    syllabus_trees: list[GuestSyllabusPayload] = Field(default=[], max_length=50)


class SyllabusTreeOut(BaseModel):
    subject: str
    tree_json: str

    model_config = {"from_attributes": True}

