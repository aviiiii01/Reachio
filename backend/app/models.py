"""Pydantic schemas for requests, responses, and agent outputs."""

from typing import List, Optional
from pydantic import BaseModel, Field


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
    sent_at: Optional[str] = None
    replied_at: Optional[str] = None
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
