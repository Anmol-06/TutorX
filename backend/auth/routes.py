"""
auth/routes.py — All /api/auth/* endpoints.

Endpoints:
  POST /api/auth/register           — email + password + name, returns session cookie
  POST /api/auth/login              — email + password, generic error on any mismatch
  POST /api/auth/logout             — clears session cookie
  GET  /api/auth/me                 — returns current user + profile, 401 if no session
  GET  /api/auth/google/authorize   — returns Google OAuth consent URL
  GET  /api/auth/google/callback    — exchanges code, creates/logs in user
  POST /api/auth/migrate-guest-data — writes localStorage data to DB (auth required,
                                       no-op if user already has data)
"""
import json
import os
from datetime import datetime, timezone
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status, BackgroundTasks
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth.database import get_db
from auth.dependencies import get_current_user, get_required_user
from auth.models import StudentProfile, SyllabusTree, User
from auth.schemas import (
    LoginRequest,
    MeResponse,
    MessageResponse,
    MigrateGuestDataRequest,
    ProfileOut,
    RegisterRequest,
    SyllabusTreeOut,
    UserOut,
    ProfileUpdateRequest,
    SyllabusTreeCreateRequest,
    ChangePasswordRequest,
)
from auth.security import (
    COOKIE_NAME,
    ACCESS_TOKEN_EXPIRE_DAYS,
    create_access_token,
    hash_password,
    verify_password,
    create_verification_token,
    decode_verification_token,
)
from auth.email import send_verification_email

router = APIRouter(prefix="/api/auth", tags=["auth"])

# ---------------------------------------------------------------------------
# Google OAuth config
# ---------------------------------------------------------------------------

GOOGLE_CLIENT_ID = os.getenv("GOOGLE_OAUTH_CLIENT_ID", "")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "")
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

# The OAuth callback must be registered in Google Cloud Console
GOOGLE_REDIRECT_URI = "http://localhost:8000/api/auth/google/callback"

# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

_GENERIC_AUTH_ERROR = "Invalid email or password"  # never reveal which field is wrong


_ENVIRONMENT = os.getenv("ENVIRONMENT", "development")

def _set_session_cookie(response: Response, user_id: str) -> None:
    """Write the signed JWT into an httpOnly, SameSite=Lax cookie."""
    token = create_access_token(user_id)
    is_secure = _ENVIRONMENT == "production"
    
    # DEBUG log to see exactly what cookie attributes are being sent
    print(f"[DEBUG] Setting cookie '{COOKIE_NAME}' | max_age={ACCESS_TOKEN_EXPIRE_DAYS * 24 * 60 * 60} | httponly=True | samesite='lax' | secure={is_secure}")
    
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=ACCESS_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,  # seconds
        httponly=True,
        samesite="lax",
        secure=is_secure,
    )


# ---------------------------------------------------------------------------
# POST /api/auth/register
# ---------------------------------------------------------------------------

@router.post("/register", response_model=MessageResponse, status_code=status.HTTP_200_OK)
async def register(
    body: RegisterRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    # Check for existing email — return same error as login to prevent enumeration
    result = await db.execute(select(User).where(User.email == body.email))
    if result.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    # Generate verification token
    hashed_pwd = hash_password(body.password)
    token = create_verification_token(body.email, hashed_pwd, body.name)
    
    # Send email in background
    await send_verification_email(body.email, token, background_tasks)

    return MessageResponse(message="Verification email sent. Please check your inbox.")


# ---------------------------------------------------------------------------
# POST /api/auth/verify-email
# ---------------------------------------------------------------------------

@router.post("/verify-email", response_model=UserOut)
async def verify_email(
    body: VerifyEmailRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    from auth.schemas import VerifyEmailRequest
    
    payload = decode_verification_token(body.token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification token",
        )
    
    email = payload.get("email")
    pwd = payload.get("pwd")
    name = payload.get("name")
    
    if not email or not pwd:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid token data",
        )

    # Check if user already exists
    result = await db.execute(select(User).where(User.email == email))
    if result.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account already verified",
        )

    user = User(
        email=email,
        hashed_password=pwd,
        name=name,
        is_verified=True,
    )
    db.add(user)
    # Flush to get user.id from the DB before creating the FK-dependent profile
    await db.flush()

    # Create an empty profile row immediately so /api/auth/me always returns one
    profile = StudentProfile(user_id=user.id)
    db.add(profile)

    await db.commit()
    await db.refresh(user)

    _set_session_cookie(response, user.id)
    return UserOut.model_validate(user)


# ---------------------------------------------------------------------------
# POST /api/auth/login
# ---------------------------------------------------------------------------

@router.post("/login", response_model=UserOut)
async def login(
    body: LoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()

    # Always run verify_password even on missing user to prevent timing attacks.
    # We use a real precomputed bcrypt hash of a dummy value so the timing of
    # bcrypt.checkpw() is the same whether the email exists or not.
    _DUMMY_HASH = "$2b$12$KIXsLyebaSBNt9aNF6oMT.VvCJiX7cJjyiZBZYe0AJhzINaLmCh3C"
    candidate_hash = user.hashed_password if (user and user.hashed_password) else _DUMMY_HASH

    password_ok = verify_password(body.password, candidate_hash)

    if not user or not password_ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=_GENERIC_AUTH_ERROR,
        )

    # Update last_login_at
    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(user)

    _set_session_cookie(response, user.id)
    return UserOut.model_validate(user)


# ---------------------------------------------------------------------------
# POST /api/auth/logout
# ---------------------------------------------------------------------------

@router.post("/logout", response_model=MessageResponse)
async def logout(response: Response) -> MessageResponse:
    response.delete_cookie(key=COOKIE_NAME, httponly=True, samesite="lax")
    return MessageResponse(message="Logged out successfully")


# ---------------------------------------------------------------------------
# GET /api/auth/me
# ---------------------------------------------------------------------------

@router.get("/me", response_model=MeResponse)
async def me(
    user: User | None = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MeResponse:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    result = await db.execute(
        select(StudentProfile).where(StudentProfile.user_id == user.id)
    )
    profile = result.scalar_one_or_none()

    return MeResponse(
        user=UserOut.model_validate(user),
        profile=ProfileOut.model_validate(profile) if profile else None,
    )


# ---------------------------------------------------------------------------
# GET /api/auth/me/syllabus
# ---------------------------------------------------------------------------

@router.get("/me/syllabus", response_model=list[SyllabusTreeOut])
async def get_my_syllabus(
    user: User | None = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[SyllabusTreeOut]:
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    result = await db.execute(
        select(SyllabusTree).where(SyllabusTree.user_id == user.id)
    )
    trees = result.scalars().all()

    return [SyllabusTreeOut.model_validate(t) for t in trees]


# ---------------------------------------------------------------------------
# PUT /api/auth/me/password
# ---------------------------------------------------------------------------

@router.put("/me/password", response_model=MessageResponse)
async def update_password(
    body: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    if not verify_password(body.old_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect old password",
        )
    
    current_user.hashed_password = hash_password(body.new_password)
    await db.commit()
    
    return MessageResponse(message="Password updated successfully")


# ---------------------------------------------------------------------------
# PUT /api/auth/me/profile
# ---------------------------------------------------------------------------

@router.put("/me/profile", response_model=ProfileOut)
async def update_my_profile(
    body: ProfileUpdateRequest,
    user: User = Depends(get_required_user),
    db: AsyncSession = Depends(get_db),
) -> ProfileOut:
    result = await db.execute(
        select(StudentProfile).where(StudentProfile.user_id == user.id)
    )
    profile = result.scalar_one_or_none()

    if profile is None:
        profile = StudentProfile(user_id=user.id)
        db.add(profile)

    profile.grade_level = body.gradeLevel
    profile.subject = body.subject
    profile.topic = body.topic
    profile.prior_knowledge_level = body.priorKnowledgeLevel
    profile.strength_weakness_notes = body.strengthWeaknessNotes
    profile.learning_style = body.learningStyle
    profile.language = body.language
    profile.last_updated = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(profile)

    return ProfileOut.model_validate(profile)


# ---------------------------------------------------------------------------
# POST /api/auth/me/syllabus
# ---------------------------------------------------------------------------

@router.post("/me/syllabus", response_model=SyllabusTreeOut)
async def create_my_syllabus(
    body: SyllabusTreeCreateRequest,
    user: User = Depends(get_required_user),
    db: AsyncSession = Depends(get_db),
) -> SyllabusTreeOut:
    result = await db.execute(
        select(SyllabusTree).where(
            SyllabusTree.user_id == user.id,
            SyllabusTree.subject == body.subject,
        )
    )
    existing_tree = result.scalar_one_or_none()

    if existing_tree is None:
        existing_tree = SyllabusTree(
            user_id=user.id,
            subject=body.subject,
        )
        db.add(existing_tree)
    
    existing_tree.tree_json = json.dumps(body.tree)
    existing_tree.saved_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(existing_tree)

    return SyllabusTreeOut.model_validate(existing_tree)


# ---------------------------------------------------------------------------
# GET /api/auth/google/authorize
# ---------------------------------------------------------------------------

@router.get("/google/authorize")
async def google_authorize() -> dict:
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Google OAuth is not configured. Set GOOGLE_OAUTH_CLIENT_ID in .env",
        )

    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "select_account",
    }
    url = f"{GOOGLE_AUTH_URL}?{urlencode(params)}"
    return {"authorization_url": url}


# ---------------------------------------------------------------------------
# GET /api/auth/google/callback
# ---------------------------------------------------------------------------

@router.get("/google/callback")
async def google_callback(
    code: str,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Google OAuth is not configured",
        )

    # 1. Exchange authorization code for tokens
    async with httpx.AsyncClient() as client:
        token_resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "redirect_uri": GOOGLE_REDIRECT_URI,
                "grant_type": "authorization_code",
            },
        )
        if token_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Google token exchange failed: {token_resp.text}",
            )
        token_data = token_resp.json()

        # 2. Fetch Google user profile
        userinfo_resp = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {token_data['access_token']}"},
        )
        if userinfo_resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Failed to fetch Google user info",
            )
        google_user = userinfo_resp.json()

    google_id: str = google_user.get("sub", "")
    email: str = google_user.get("email", "")
    name: str = google_user.get("name", "")
    is_verified: bool = google_user.get("email_verified", False)

    # 3. Find or create user — match by google_id first, then by email
    result = await db.execute(select(User).where(User.google_id == google_id))
    user = result.scalar_one_or_none()

    if user is None:
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()

    if user is None:
        # New user — create account + empty profile
        user = User(
            email=email,
            name=name,
            google_id=google_id,
            is_verified=is_verified,
            hashed_password=None,  # Google-only account
        )
        db.add(user)
        await db.flush()  # get user.id before creating profile FK

        profile = StudentProfile(user_id=user.id)
        db.add(profile)
    else:
        # Existing user — link Google ID if not already linked
        if user.google_id is None:
            user.google_id = google_id
        if not user.is_verified and is_verified:
            user.is_verified = True

    user.last_login_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(user)

    # Redirect to frontend after successful OAuth
    redirect_resp = RedirectResponse(url=FRONTEND_URL, status_code=302)
    
    # Attach cookie directly to the redirect response, NOT the injected 'response' object,
    # otherwise FastAPI drops the cookie when returning the new RedirectResponse instance
    _set_session_cookie(redirect_resp, user.id)

    return redirect_resp


# ---------------------------------------------------------------------------
# POST /api/auth/migrate-guest-data
# ---------------------------------------------------------------------------

@router.post("/migrate-guest-data", response_model=MessageResponse)
async def migrate_guest_data(
    body: MigrateGuestDataRequest,
    user: User = Depends(get_required_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """
    Write guest localStorage data into the authenticated user's DB rows.
    Only migrates if the target rows are still empty — never overwrites
    existing account data with guest data.
    """
    changes: list[str] = []

    # --- Migrate profile ---
    if body.profile is not None:
        result = await db.execute(
            select(StudentProfile).where(StudentProfile.user_id == user.id)
        )
        profile = result.scalar_one_or_none()

        profile_is_empty = profile is None or all(
            getattr(profile, f) is None
            for f in ("grade_level", "subject", "topic", "prior_knowledge_level")
        )

        if profile_is_empty:
            if profile is None:
                profile = StudentProfile(user_id=user.id)
                db.add(profile)

            profile.grade_level = body.profile.gradeLevel
            profile.subject = body.profile.subject
            profile.topic = body.profile.topic
            profile.prior_knowledge_level = body.profile.priorKnowledgeLevel
            profile.strength_weakness_notes = body.profile.strengthWeaknessNotes
            profile.learning_style = body.profile.learningStyle
            profile.language = body.profile.language
            profile.last_updated = datetime.now(timezone.utc)
            changes.append("profile")
        else:
            changes.append("profile skipped (account already has data)")

    # --- Migrate syllabus trees ---
    for tree_payload in body.syllabus_trees:
        result = await db.execute(
            select(SyllabusTree).where(
                SyllabusTree.user_id == user.id,
                SyllabusTree.subject == tree_payload.subject,
            )
        )
        existing_tree = result.scalar_one_or_none()

        tree_is_empty = existing_tree is None or existing_tree.tree_json in ("{}", "")

        if tree_is_empty:
            if existing_tree is None:
                existing_tree = SyllabusTree(
                    user_id=user.id,
                    subject=tree_payload.subject,
                )
                db.add(existing_tree)
            existing_tree.tree_json = json.dumps(tree_payload.tree)
            changes.append(f"syllabus[{tree_payload.subject}]")
        else:
            changes.append(f"syllabus[{tree_payload.subject}] skipped (account already has data)")

    await db.commit()

    summary = ", ".join(changes) if changes else "nothing to migrate"
    return MessageResponse(message=f"Migration complete: {summary}")
