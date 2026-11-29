"""Dashboard, onboarding, and auth-page metadata API routes."""

import json
import logging

from fastapi import APIRouter, Depends

from app.database import get_db
from app.models import CandidateProfile, HRLead
from app.routers.auth import _to_public_user
from app.security import get_current_user
from app.services.queue_service import get_queue_manager

logger = logging.getLogger("dashboard")
router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _load_user_profile(conn, user_id: int):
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


@router.get("/auth-meta")
def get_auth_meta():
    """Public metadata for Reachio Sign In / Create Account pages."""
    return {
        "platform": "Reachio",
        "registration_enabled": True,
        "password_min_length": 6,
    }


@router.get("/onboarding")
def get_onboarding_state(current_user: dict = Depends(get_current_user)):
    """Return the authenticated user's onboarding status, profile, and lead count."""
    user_id = current_user["id"]
    with get_db() as conn:
        profile = _load_user_profile(conn, user_id)
        count_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM hr_leads WHERE user_id = %s",
            (user_id,),
        ).fetchone()
    return {
        "user": _to_public_user(current_user),
        "profile": profile,
        "lead_count": int(count_row["cnt"] if count_row else 0),
        "onboarding_completed": bool(current_user.get("onboarding_completed", False)),
    }


@router.get("")
def get_dashboard(current_user: dict = Depends(get_current_user)):
    """Return full per-user dashboard payload: user, profile, leads, template, queue, and KPI stats."""
    user_id = current_user["id"]
    logger.debug("[user=%s] Fetching full dashboard payload", user_id)

    with get_db() as conn:
        profile = _load_user_profile(conn, user_id)
        lead_rows = conn.execute(
            "SELECT * FROM hr_leads WHERE user_id = %s ORDER BY id ASC",
            (user_id,),
        ).fetchall()

    leads = [HRLead(**dict(r)) for r in lead_rows]
    sent_or_replied = sum(1 for l in leads if l.status in ("Sent", "Replied"))
    replied_count = sum(1 for l in leads if l.status == "Replied")

    stats = {
        "total_leads": len(leads),
        "pending": sum(1 for l in leads if l.status == "Pending"),
        "drafted": sum(1 for l in leads if l.status == "Drafted"),
        "sent": sent_or_replied,
        "replied": replied_count,
        "failed": sum(1 for l in leads if l.status == "Failed"),
        "reply_rate": round((replied_count / sent_or_replied) * 100) if sent_or_replied else 0,
    }

    return {
        "user": _to_public_user(current_user),
        "profile": profile,
        "leads": leads,
        "template": {
            "subject": current_user.get("template_subject") or "",
            "body": current_user.get("template_body") or "",
        },
        "queue_status": get_queue_manager(user_id).status(),
        "stats": stats,
    }
