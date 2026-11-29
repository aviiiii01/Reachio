"""Authentication and per-user mail settings routes."""

import logging

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, Depends, HTTPException, status

from app.database import get_db
from app.models import (
    AuthResponse,
    MailSettingsUpdate,
    OutreachPreferencesUpdate,
    UserLoginRequest,
    UserPublic,
    UserRegisterRequest,
)
from app.security import (
    create_access_token,
    decrypt_secret,
    encrypt_secret,
    get_current_user,
    hash_password,
    verify_password,
)

logger = logging.getLogger("auth")
router = APIRouter(prefix="/api/auth", tags=["auth"])


def _to_public_user(row: dict) -> UserPublic:
    return UserPublic(
        id=row["id"],
        email=row["email"],
        full_name=row["full_name"],
        sender_name=row["sender_name"],
        smtp_user=row["smtp_user"],
        smtp_host=row["smtp_host"],
        smtp_port=row["smtp_port"],
        imap_host=row["imap_host"],
        imap_port=row["imap_port"],
        smtp_configured=bool(row["smtp_user"] and row["smtp_password_enc"]),
        outreach_mode=row.get("outreach_mode") or "template",
        queue_limit=int(row["queue_limit"] if row.get("queue_limit") is not None else 40),
        llm_delay_seconds=int(row["llm_delay_seconds"] if row.get("llm_delay_seconds") is not None else 60),
        custom_note=row.get("custom_note") or "",
        onboarding_completed=bool(row.get("onboarding_completed", False)),
    )


@router.post("/register", response_model=AuthResponse)
def register(payload: UserRegisterRequest):
    """Create a new user account and return a JWT."""
    logger.info("Register attempt for email=%s", payload.email)
    try:
        email = validate_email(payload.email.strip(), check_deliverability=False).normalized.lower()
    except EmailNotValidError as exc:
        logger.warning("Register rejected — invalid email '%s': %s", payload.email, exc)
        raise HTTPException(status_code=400, detail=f"Invalid email address: {exc}") from exc

    if len(payload.password) < 6:
        logger.warning("Register rejected — password too short for email=%s", email)
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    pw_hash = hash_password(payload.password)
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = %s", (email,)).fetchone()
        if existing:
            logger.warning("Register rejected — email already exists: %s", email)
            raise HTTPException(status_code=409, detail="An account with this email already exists.")

        cur = conn.execute(
            """
            INSERT INTO users (email, password_hash, full_name, sender_name, smtp_user)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id
            """,
            (email, pw_hash, payload.full_name.strip(), payload.full_name.strip(), email),
        )
        user_id = cur.fetchone()["id"]
        row = conn.execute("SELECT * FROM users WHERE id = %s", (user_id,)).fetchone()

    logger.info("[user=%s] Account created successfully: %s", user_id, email)
    token = create_access_token(user_id, email)
    return AuthResponse(access_token=token, user=_to_public_user(dict(row)))


@router.post("/login", response_model=AuthResponse)
def login(payload: UserLoginRequest):
    """Authenticate user credentials and return a JWT."""
    email = payload.email.strip().lower()
    logger.info("Login attempt for email=%s", email)
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = %s", (email,)).fetchone()

    if not row or not verify_password(payload.password, row["password_hash"]):
        logger.warning("Login failed — wrong credentials for email=%s", email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    logger.info("[user=%s] Logged in successfully", row["id"])
    token = create_access_token(row["id"], row["email"])
    return AuthResponse(access_token=token, user=_to_public_user(dict(row)))


@router.get("/me", response_model=UserPublic)
def get_me(current_user: dict = Depends(get_current_user)):
    """Return the currently authenticated user's profile and SMTP configuration status."""
    logger.debug("[user=%s] /me called", current_user["id"])
    return _to_public_user(current_user)


@router.put("/mail-settings", response_model=UserPublic)
def update_mail_settings(
    payload: MailSettingsUpdate,
    current_user: dict = Depends(get_current_user),
):
    """Save the current user's SMTP email and encrypted App Password."""
    logger.info("[user=%s] Updating mail settings — smtp_user=%s", current_user["id"], payload.smtp_user)
    try:
        smtp_user = validate_email(
            payload.smtp_user.strip(), check_deliverability=False
        ).normalized.lower()
    except EmailNotValidError as exc:
        logger.warning("[user=%s] Invalid SMTP email: %s", current_user["id"], exc)
        raise HTTPException(status_code=400, detail=f"Invalid SMTP email: {exc}") from exc

    password_enc = current_user["smtp_password_enc"]
    if payload.smtp_password is not None and payload.smtp_password.strip():
        logger.debug("[user=%s] Encrypting new App Password", current_user["id"])
        password_enc = encrypt_secret(payload.smtp_password.strip())

    with get_db() as conn:
        conn.execute(
            """
            UPDATE users
            SET sender_name = %s, smtp_user = %s, smtp_password_enc = %s,
                smtp_host = %s, smtp_port = %s, imap_host = %s, imap_port = %s
            WHERE id = %s
            """,
            (
                payload.sender_name.strip(),
                smtp_user,
                password_enc,
                payload.smtp_host.strip() or "smtp.gmail.com",
                payload.smtp_port,
                payload.imap_host.strip() or "imap.gmail.com",
                payload.imap_port,
                current_user["id"],
            ),
        )
        row = conn.execute(
            "SELECT * FROM users WHERE id = %s", (current_user["id"],)
        ).fetchone()

    logger.info("[user=%s] Mail settings saved — smtp=%s", current_user["id"], smtp_user)
    return _to_public_user(dict(row))


@router.get("/mail-settings/reveal")
def reveal_mail_password(current_user: dict = Depends(get_current_user)):
    """Decrypt and return the authenticated user's stored App Password when explicitly requested."""
    logger.info("[user=%s] App Password reveal requested", current_user["id"])
    return {"smtp_password": decrypt_secret(current_user.get("smtp_password_enc", ""))}


@router.put("/preferences", response_model=UserPublic)
def update_outreach_preferences(
    payload: OutreachPreferencesUpdate,
    current_user: dict = Depends(get_current_user),
):
    """Save the current user's outreach mode, queue limit, LLM delay, and custom note."""
    mode = payload.outreach_mode if payload.outreach_mode in ("template", "ai") else "template"
    logger.info(
        "[user=%s] Saving outreach preferences — mode=%s, limit=%d, llm_delay=%ds",
        current_user["id"],
        mode,
        payload.queue_limit,
        payload.llm_delay_seconds,
    )
    with get_db() as conn:
        conn.execute(
            """
            UPDATE users
            SET outreach_mode = %s, queue_limit = %s, llm_delay_seconds = %s, custom_note = %s
            WHERE id = %s
            """,
            (
                mode,
                payload.queue_limit,
                payload.llm_delay_seconds,
                payload.custom_note.strip(),
                current_user["id"],
            ),
        )
        row = conn.execute(
            "SELECT * FROM users WHERE id = %s", (current_user["id"],)
        ).fetchone()
    return _to_public_user(dict(row))


@router.post("/onboarding/complete", response_model=UserPublic)
def complete_onboarding(current_user: dict = Depends(get_current_user)):
    """Mark the authenticated user's first-time onboarding as completed."""
    logger.info("[user=%s] Completing onboarding", current_user["id"])
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET onboarding_completed = TRUE WHERE id = %s",
            (current_user["id"],),
        )
        row = conn.execute(
            "SELECT * FROM users WHERE id = %s", (current_user["id"],)
        ).fetchone()
    return _to_public_user(dict(row))
