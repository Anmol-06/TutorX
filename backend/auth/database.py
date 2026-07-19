"""
auth/database.py — Async SQLAlchemy engine and session factory.
Uses SQLite via aiosqlite for easy local dev; swap DATABASE_URL
to a Postgres URL later without changing any other code.
"""
import os
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tutorx.db")

engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    connect_args={"check_same_thread": False} if "sqlite" in DATABASE_URL else {},
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncSession:
    """FastAPI dependency that yields a DB session and auto-closes it."""
    async with AsyncSessionLocal() as session:
        yield session


async def create_all_tables():
    """Called on app startup to create tables if they don't exist."""
    # Import models here so Base.metadata is populated before create_all
    from auth import models  # noqa: F401
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
