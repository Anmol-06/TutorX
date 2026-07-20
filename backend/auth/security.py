"""
auth/security.py — Password hashing and JWT helpers.

Cookie name : tutorx_session
Algorithm   : HS256
Expiry      : 7 days
Storage     : httpOnly, Secure, SameSite=Lax cookie (not localStorage)
              so the token is never accessible to JS (XSS-safe).

Note on bcrypt: we call the bcrypt library directly rather than through
passlib, because passlib 1.7.4 (last released 2020) has an internal
compatibility probe that crashes against bcrypt >= 4.x's stricter 72-byte
password limit. Direct bcrypt calls are simpler and fully supported.
"""
import os
from datetime import datetime, timedelta, timezone

import bcrypt
from jose import JWTError, jwt

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

JWT_SECRET: str = os.getenv("JWT_SECRET", "")
if not JWT_SECRET:
    raise RuntimeError(
        "JWT_SECRET environment variable is not set. "
        "Generate one with: python3 -c \"import secrets; print(secrets.token_hex(32))\""
    )

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 7
COOKIE_NAME = "tutorx_session"

# ---------------------------------------------------------------------------
# Password hashing (direct bcrypt — no passlib wrapper)
# ---------------------------------------------------------------------------


def hash_password(plain: str) -> str:
    """Return a bcrypt hash of the plaintext password."""
    password_bytes = plain.encode("utf-8")
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    """Return True if plain matches the bcrypt hash."""
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False



# ---------------------------------------------------------------------------
# JWT
# ---------------------------------------------------------------------------

def create_access_token(user_id: str) -> str:
    """Create a signed JWT with the user's ID as the subject."""
    expire = datetime.now(timezone.utc) + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    payload = {
        "sub": user_id,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def decode_access_token(token: str) -> str | None:
    """
    Decode and validate a JWT. Returns the user_id (sub claim) on success,
    or None if the token is invalid or expired.
    """
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
        user_id: str | None = payload.get("sub")
        return user_id
    except jwt.ExpiredSignatureError:
        return None
    except JWTError:
        return None

def create_verification_token(email: str, hashed_password: str, name: str | None) -> str:
    """Create a signed JWT with the user's registration details."""
    expire = datetime.now(timezone.utc) + timedelta(hours=24)
    payload = {
        "email": email,
        "pwd": hashed_password,
        "name": name,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
        "type": "verify"
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)

def decode_verification_token(token: str) -> dict | None:
    """Decode and validate a verification JWT."""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
        if payload.get("type") != "verify":
            return None
        return payload
    except Exception:
        return None


def create_password_reset_token(user_id: str) -> str:
    """Create a short-lived JWT for password reset (1 hour)."""
    expire = datetime.now(timezone.utc) + timedelta(hours=1)
    payload = {
        "sub": user_id,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
        "type": "reset",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=ALGORITHM)


def decode_password_reset_token(token: str) -> str | None:
    """Decode a password reset JWT. Returns user_id or None."""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
        if payload.get("type") != "reset":
            return None
        return payload.get("sub")
    except Exception:
        return None
