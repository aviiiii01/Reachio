"""Pydantic schemas for requests, responses, and agent outputs."""

from datetime import datetime
from typing import List, Optional, Union
from pydantic import BaseModel, Field


class UserRegisterRequest(BaseModel):
    """Payload to register a new user account."""

    email: str
    password: str
    full_name: str = ""


class UserLoginRequest(BaseModel):
    """Payload to log in an existing user."""

    email: str
    password: str


class UserPublic(BaseModel):
    """Safe user profile returned to the client (never exposes secrets)."""

    id: int
    email: str
    full_name: str
    sender_name: str
    smtp_user: str
    smtp_host: str
    smtp_port: int
    imap_host: str
    imap_port: int
    smtp_configured: bool
    outreach_mode: str = "template"
    queue_limit: int = 40
    llm_delay_seconds: int = 60
    custom_note: str = ""
    onboarding_completed: bool = False


class OutreachPreferencesUpdate(BaseModel):
    """Per-user saved outreach mode, queue limits, and optional note."""

    outreach_mode: str = "template"
    queue_limit: int = Field(default=40, ge=1, le=500)
    llm_delay_seconds: int = Field(default=60, ge=0, le=300)
    custom_note: str = ""


class AuthResponse(BaseModel):
    """JWT token + public user info."""

    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class MailSettingsUpdate(BaseModel):
    """Per-user SMTP/IMAP credentials (App Password stored encrypted)."""

    sender_name: str = ""
    smtp_user: str
    smtp_password: Optional[str] = None
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    imap_host: str = "imap.gmail.com"
    imap_port: int = 993


class CandidateProfile(BaseModel):
    """Structured candidate profile extracted from a resume."""

    id: Optional[int] = None
    full_name: str = ""
    email: str = ""
    phone: str = ""
    total_experience_years: float = 0.0
    target_roles: List[str] = Field(
        default_factory=lambda: ["AIML Engineer", "AI/GenAI Engineer", "SDE"]
    )
    skills: List[str] = Field(default_factory=list)
    highlights: List[str] = Field(default_factory=list)
    notice_period: str = "Immediate Joiner"
    summary: str = ""
    resume_filename: str = ""
    resume_path: str = ""


class CandidateProfileUpdate(BaseModel):
    """Editable fields for candidate profile."""

    full_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    total_experience_years: Optional[float] = None
    target_roles: Optional[List[str]] = None
    skills: Optional[List[str]] = None
    highlights: Optional[List[str]] = None
    notice_period: Optional[str] = None
    summary: Optional[str] = None


class HRLead(BaseModel):
    """Normalized HR lead record."""

    id: int
    hr_name: str
    company_name: str
    email: str
    phone: str = ""
    company_type: str = ""
    source: str = "csv"
    sheet_row_index: Optional[int] = None
    status: str = "Pending"
    draft_subject: str = ""
    draft_body: str = ""
    sent_at: Optional[Union[datetime, str]] = None
    replied_at: Optional[Union[datetime, str]] = None
    error_message: str = ""


class SheetSyncRequest(BaseModel):
    """Request payload to sync HR leads from a Google Sheet."""

    sheet_url_or_id: str
    worksheet_name: Optional[str] = None


class DraftRequest(BaseModel):
    """Request to generate drafts for specific or all pending leads."""

    lead_ids: Optional[List[int]] = None
    custom_note: str = ""
    mode: str = "template"  # "template" or "ai"
    template_subject: Optional[str] = None
    template_body: Optional[str] = None


class DraftUpdateRequest(BaseModel):
    """Request to manually edit a drafted email."""

    draft_subject: str
    draft_body: str


class SendRequest(BaseModel):
    """Request to send drafted emails."""

    lead_ids: List[int]
    dry_run: Optional[bool] = None
    sheet_url_or_id: Optional[str] = None
    worksheet_name: Optional[str] = None


class QueueStartRequest(BaseModel):
    """Request to start the background queue (draft + send with limits & cooldown)."""

    lead_ids: Optional[List[int]] = None
    mode: str = "template"  # "template" or "ai"
    dry_run: Optional[bool] = None
    max_items: int = 40
    llm_delay_seconds: Optional[int] = None
    custom_note: str = ""
    template_subject: Optional[str] = None
    template_body: Optional[str] = None
    sheet_url_or_id: Optional[str] = None
    worksheet_name: Optional[str] = None
