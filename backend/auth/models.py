"""
auth/models.py — SQLAlchemy ORM models for the auth system.

Tables:
  users              — core identity, compatible with both email/password
                       and Google OAuth (hashed_password is nullable)
  student_profiles   — per-user profile matching the current localStorage schema
  syllabus_trees     — per-user, per-subject syllabus JSON, keyed by (user_id, subject)
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean, DateTime, ForeignKey, String, Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from auth.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_uuid() -> str:
    """Generate a UUID string. Used as a Python-side column default."""
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    # nullable — Google-only users won't have a local password
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # nullable — only set for Google-linked accounts
    google_id: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __init__(self, **kwargs):
        if "id" not in kwargs:
            kwargs["id"] = _new_uuid()
        super().__init__(**kwargs)

    # Relationships
    profile: Mapped["StudentProfile | None"] = relationship(
        "StudentProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    syllabus_trees: Mapped[list["SyllabusTree"]] = relationship(
        "SyllabusTree", back_populates="user", cascade="all, delete-orphan"
    )



class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    grade_level: Mapped[str | None] = mapped_column(String(100), nullable=True)
    subject: Mapped[str | None] = mapped_column(String(255), nullable=True)
    topic: Mapped[str | None] = mapped_column(String(255), nullable=True)
    prior_knowledge_level: Mapped[str | None] = mapped_column(String(100), nullable=True)
    strength_weakness_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    learning_style: Mapped[str | None] = mapped_column(String(255), nullable=True)
    language: Mapped[str | None] = mapped_column(String(100), nullable=True)
    last_updated: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __init__(self, **kwargs):
        if "id" not in kwargs:
            kwargs["id"] = _new_uuid()
        super().__init__(**kwargs)

    user: Mapped["User"] = relationship("User", back_populates="profile")


class SyllabusTree(Base):
    __tablename__ = "syllabus_trees"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    # subject key mirrors localStorage: getSyllabusTree(studentId, subject)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    # Full tree JSON stored as text; parsed in/out by the routes
    tree_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    saved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    __table_args__ = (
        UniqueConstraint("user_id", "subject", name="uq_user_subject"),
    )

    def __init__(self, **kwargs):
        if "id" not in kwargs:
            kwargs["id"] = _new_uuid()
        super().__init__(**kwargs)

    user: Mapped["User"] = relationship("User", back_populates="syllabus_trees")
