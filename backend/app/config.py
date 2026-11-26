"""Application configuration loaded from environment variables and .env."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "data"
RESUMES_DIR = DATA_DIR / "resumes"
EXPORTS_DIR = DATA_DIR / "exports"
FRONTEND_DIR = BASE_DIR / "frontend"


class Settings(BaseSettings):
    """Runtime settings for the Mail Agent application."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # LLM
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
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

    # Database
    database_path: str = str(DATA_DIR / "mail_agent.db")


settings = Settings()

# Ensure runtime data directories exist
RESUMES_DIR.mkdir(parents=True, exist_ok=True)
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
