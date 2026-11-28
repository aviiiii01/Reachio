"""Authentication, JWT, password hashing, and per-user SMTP credential encryption."""

from datetime import datetime, timedelta, timezone
import secrets
from typing import Any, Dict

import bcrypt
from cryptography.fernet import Fernet
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

from app.config import DATA_DIR, settings
from app.database import get_db

_bearer_scheme = HTTPBearer(auto_error=False)


def _get_jwt_secret() -> str:
    if settings.jwt_secret_key:
        return settings.jwt_secret_key
    key_file = DATA_DIR / ".dev_jwt.key"
    if key_file.exists():
        return key_file.read_text().strip()
    generated = secrets.token_urlsafe(32)
    key_file.write_text(generated)
    return generated


def _get_fernet() -> Fernet:
    if settings.app_encryption_key:
        return Fernet(settings.app_encryption_key.encode("utf-8"))
    key_file = DATA_DIR / ".dev_fernet.key"
    if key_file.exists():
        return Fernet(key_file.read_bytes().strip())
    generated = Fernet.generate_key()
    key_file.write_bytes(generated)
    return Fernet(generated)


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a user's SMTP App Password for storage."""
    if not plaintext:
        return ""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypt a stored SMTP App Password."""
    if not ciphertext:
        return ""
    return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")


def create_access_token(user_id: int, email: str) -> str:
    """Issue a signed JWT for the given user."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "iat": now,
        "exp": now + timedelta(hours=settings.jwt_expire_hours),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm="HS256")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> Dict[str, Any]:
    """Validate Bearer JWT and return the active user row as a dict."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
        )

    try:
        payload = jwt.decode(
            credentials.credentials, _get_jwt_secret(), algorithms=["HS256"]
        )
        user_id = int(payload["sub"])
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token. Please log in again.",
        ) from exc

    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = %s", (user_id,)).fetchone()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    return dict(row)
