"""
auth/schemas.py — Pydantic v2 request/response schemas for auth routes.
Separate from ORM models to avoid coupling API contracts to DB internals.
"""
from __future__ import annotations
from datetime import datetime
from typing import Any

from pydantic import BaseModel, EmailStr, field_validator


# ---------------------------------------------------------------------------
# Registration / Login
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: str | None = None

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class VerifyEmailRequest(BaseModel):
    token: str

class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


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
    gradeLevel: str | None = None
    subject: str | None = None
    topic: str | None = None
    priorKnowledgeLevel: str | None = None
    strengthWeaknessNotes: str | None = None
    learningStyle: str | None = None
    language: str | None = None


class SyllabusTreeCreateRequest(BaseModel):
    subject: str
    tree: dict[str, Any]


# ---------------------------------------------------------------------------
# Guest data migration
# ---------------------------------------------------------------------------

class GuestProfilePayload(BaseModel):
    """Mirrors the localStorage studentProfile shape."""
    gradeLevel: str | None = None
    subject: str | None = None
    topic: str | None = None
    priorKnowledgeLevel: str | None = None
    strengthWeaknessNotes: str | None = None
    learningStyle: str | None = None
    language: str | None = None


class GuestSyllabusPayload(BaseModel):
    """A single syllabus tree from localStorage, keyed by subject."""
    subject: str
    tree: dict[str, Any]


class MigrateGuestDataRequest(BaseModel):
    profile: GuestProfilePayload | None = None
    syllabus_trees: list[GuestSyllabusPayload] = []


class SyllabusTreeOut(BaseModel):
    subject: str
    tree_json: str

    model_config = {"from_attributes": True}
