"""
auth/dependencies.py — FastAPI dependency for optional authentication.

get_current_user reads the httpOnly session cookie, validates the JWT,
and returns the User ORM object — or None if no valid session exists.

Existing routes call this with `user = Depends(get_current_user)` and
check `if user:` to decide between authenticated and guest behavior.
Protected routes that REQUIRE a user use `get_required_user` instead.
"""
from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth.database import get_db
from auth.models import User
from auth.security import COOKIE_NAME, decode_access_token


async def get_current_user(
    session_token: str | None = Cookie(default=None, alias=COOKIE_NAME),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    """
    Optional auth dependency. Returns the authenticated User or None.
    Does NOT raise — routes that need a guaranteed user use get_required_user.
    """
    if not session_token:
        print("[AUTH_DEBUG] Request rejected: no session cookie present in request")
        return None

    user_id = decode_access_token(session_token)
    if not user_id:
        return None

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    # Treat deactivated accounts as unauthenticated
    if user and not user.is_active:
        return None

    return user


async def get_required_user(
    user: User | None = Depends(get_current_user),
) -> User:
    """
    Required auth dependency. Raises 401 if there is no valid session.
    Use this for routes that must be authenticated (e.g. migrate-guest-data).
    """
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
