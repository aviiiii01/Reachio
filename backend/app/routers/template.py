"""Per-user editable email template — save, load, and AI-generate."""

import json
import logging

from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel

from app.agents.email_agent import DEFAULT_TEMPLATE_BODY, DEFAULT_TEMPLATE_SUBJECT
from app.agents.llm_client import has_llm_key
from app.agents.template_agent import generate_best_template
from app.database import get_db
from app.models import CandidateProfile
from app.security import get_current_user

logger = logging.getLogger("template")
router = APIRouter(prefix="/api/template", tags=["template"])


class TemplateSave(BaseModel):
    subject: str
    body: str


class TemplateGenerateRequest(BaseModel):
    user_instruction: str = ""


def _get_profile_or_none(user_id: int) -> CandidateProfile | None:
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles WHERE user_id = %s ORDER BY id DESC LIMIT 1",
            (user_id,),
        ).fetchone()
    if not row:
        return None
    return CandidateProfile(
        id=row["id"],
        full_name=row["full_name"],
        email=row["email"],
        phone=row["phone"],
        total_experience_years=row["total_experience_years"],
        target_roles=json.loads(row["target_roles"] or "[]"),
        skills=json.loads(row["skills_json"] or "[]"),
        highlights=json.loads(row["highlights_json"] or "[]"),
        notice_period=row["notice_period"],
        summary=row["summary"],
        resume_filename=row["resume_filename"],
        resume_path=row["resume_path"],
    )


@router.get("")
def get_user_template(current_user: dict = Depends(get_current_user)):
    """Return the user's saved template, or fallback to defaults."""
    subject = current_user.get("template_subject") or DEFAULT_TEMPLATE_SUBJECT
    body = current_user.get("template_body") or DEFAULT_TEMPLATE_BODY
    source = "saved" if current_user.get("template_subject") else "default"
    logger.debug("[user=%s] Template fetched — source=%s", current_user["id"], source)
    return {"subject": subject, "body": body}


@router.put("")
def save_user_template(
    payload: TemplateSave,
    current_user: dict = Depends(get_current_user),
):
    """Save the user's custom email template to their DB record."""
    subject = payload.subject.strip()
    body = payload.body.strip()
    if not subject or not body:
        raise HTTPException(status_code=400, detail="Subject and body cannot be empty.")

    logger.info("[user=%s] Saving template — subject='%s…'", current_user["id"], subject[:50])
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET template_subject = %s, template_body = %s WHERE id = %s",
            (subject, body, current_user["id"]),
        )
    logger.info("[user=%s] Template saved to DB", current_user["id"])
    return {"subject": subject, "body": body, "saved": True}


@router.post("/generate")
def generate_template(
    payload: Optional[TemplateGenerateRequest] = Body(default=None),
    current_user: dict = Depends(get_current_user),
):
    """Use the AI agent to generate the best template for this user based on their resume profile."""
    user_instruction = (payload.user_instruction if payload else "").strip()
    logger.info(
        "[user=%s] AI template generation requested (custom_instruction=%s)",
        current_user["id"],
        bool(user_instruction),
    )

    if not has_llm_key():
        logger.warning("[user=%s] AI generate failed — no LLM key", current_user["id"])
        raise HTTPException(
            status_code=400,
            detail="No LLM API key configured. Add DEEPINFRA_API_KEY or OPENAI_API_KEY to your .env file.",
        )

    profile = _get_profile_or_none(current_user["id"])
    if not profile:
        logger.warning("[user=%s] AI generate failed — no resume profile", current_user["id"])
        raise HTTPException(
            status_code=400,
            detail="Please upload and parse your resume first so the AI can personalise the template.",
        )

    logger.info("[user=%s] Calling LLM for template — candidate=%s", current_user["id"], profile.full_name)
    result = generate_best_template(profile, user_instruction=user_instruction)
    logger.info("[user=%s] AI template done — subject='%s…'", current_user["id"], result["subject"][:60])
    return {"subject": result["subject"], "body": result["body"], "ai_generated": True}
