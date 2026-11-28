"""Application configuration loaded from environment variables and .env."""

import json
from pathlib import Path
from typing import Any
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "data"
RESUMES_DIR = DATA_DIR / "resumes"
EXPORTS_DIR = DATA_DIR / "exports"


class Settings(BaseSettings):
    """Runtime settings for the Mail Agent application."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # LLM (DeepInfra / OpenAI / legacy Gemini)
    llm_provider: str = "deepinfra"
    deepinfra_base_url: str = "https://api.deepinfra.com/v1/openai"
    deepinfra_api_key: str = ""
    llm_model: str = "google/gemini-2.5-pro"
    llm_fast_model: str = "google/gemini-2.5-flash"
    # gemini_api_key: str = ""
    # gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    # Google Sheets
    google_credentials_path: str = str(BASE_DIR / "credentials.json")

    # Email / SMTP
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    sender_name: str = ""

    # IMAP
    imap_host: str = "imap.gmail.com"
    imap_port: int = 993

    # Safety & Rate Limits
    dry_run: bool = True
    daily_send_limit: int = 40
    min_delay_seconds: int = 15
    max_delay_seconds: int = 30
    llm_delay_seconds: int = 60

    # Database (PostgreSQL)
    database_url: str = "postgresql://localhost:5432/reachio"
    # Legacy SQLite path (commented out)
    # database_path: str = str(DATA_DIR / "mail_agent.db")

    # Multi-User Auth & Encryption
    jwt_secret_key: str = ""
    app_encryption_key: str = ""
    jwt_expire_hours: int = 72

    # CORS — stored as raw string; parsed by main.py at startup.
    # Accepts a JSON array OR comma-separated list:
    #   ["https://app.vercel.app","http://localhost:5173"]
    #   https://app.vercel.app,http://localhost:5173
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, v: Any) -> str:
        """Accept list, JSON array, comma-separated, or empty — always return str."""
        if isinstance(v, list):
            return ",".join(str(x) for x in v)
        if isinstance(v, str):
            return v.strip()
        return ""


settings = Settings()

# Ensure runtime data directories exist
RESUMES_DIR.mkdir(parents=True, exist_ok=True)
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
