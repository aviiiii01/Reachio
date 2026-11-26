"""API routes for AI/Template email drafting, background queue, sending, and reply tracking."""

import json
from fastapi import APIRouter, HTTPException

from app.agents.email_agent import (
    DEFAULT_TEMPLATE_BODY,
    DEFAULT_TEMPLATE_SUBJECT,
    draft_outreach_email,
)
from app.config import settings
from app.database import get_db
from app.models import (
    CandidateProfile,
    DraftRequest,
    DraftUpdateRequest,
    HRLead,
    QueueStartRequest,
    SendRequest,
)
from app.services.mail_service import send_batch
from app.services.queue_service import queue_manager
from app.services.reply_service import check_hr_replies

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


def _get_latest_profile() -> CandidateProfile:
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles ORDER BY id DESC LIMIT 1"
        ).fetchone()
    if not row:
        raise HTTPException(
            status_code=400,
            detail="Please upload and parse your Resume before drafting emails.",
        )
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


@router.get("/template-defaults")
def get_template_defaults():
    """Return the default general email template with {hr_name} and {company_name} placeholders."""
    return {
        "subject": DEFAULT_TEMPLATE_SUBJECT,
        "body": DEFAULT_TEMPLATE_BODY,
        "placeholders": [
            "{hr_name}",
            "{company_name}",
            "{full_name}",
            "{experience}",
            "{roles}",
            "{skills}",
            "{notice_period}",
            "{email}",
            "{phone}",
        ],
    }


@router.post("/draft")
def generate_drafts(payload: DraftRequest):
    """Generate email drafts (General Template or AI) for specified leads or all Pending leads."""
    profile = _get_latest_profile()

    with get_db() as conn:
        if payload.lead_ids:
            placeholders = ",".join("?" for _ in payload.lead_ids)
            rows = conn.execute(
                f"SELECT * FROM hr_leads WHERE id IN ({placeholders})",
                payload.lead_ids,
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM hr_leads WHERE status = 'Pending'"
            ).fetchall()

    if not rows:
        return {"drafted": 0, "message": "No matching leads to draft."}

    if payload.mode == "ai" and len(rows) > 5:
        raise HTTPException(
            status_code=400,
            detail="For >5 leads in AI mode, use 'Start Queue' so the 60s LLM cooldown runs in the background.",
        )

    drafted_count = 0
    for row in rows:
        lead = HRLead(**dict(row))
        draft = draft_outreach_email(
            lead=lead,
            profile=profile,
            custom_note=payload.custom_note,
            mode=payload.mode,
            template_subject=payload.template_subject,
            template_body=payload.template_body,
        )
        with get_db() as conn:
            conn.execute(
                """
                UPDATE hr_leads
                SET draft_subject = ?, draft_body = ?, status = 'Drafted', updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (draft["subject"], draft["body"], lead.id),
            )
        drafted_count += 1

    return {"drafted": drafted_count, "message": f"Generated {drafted_count} draft(s) ({payload.mode})."}


@router.put("/draft/{lead_id}")
def update_draft(lead_id: int, payload: DraftUpdateRequest):
    """Manually edit a lead's drafted subject and body."""
    with get_db() as conn:
        cur = conn.execute(
            """
            UPDATE hr_leads
            SET draft_subject = ?, draft_body = ?, status = 'Drafted', updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (payload.draft_subject, payload.draft_body, lead_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Lead not found.")
    return {"message": "Draft updated"}


@router.post("/send")
def send_emails(payload: SendRequest):
    """Send drafted emails immediately for selected leads."""
    profile = _get_latest_profile()
    dry_run = settings.dry_run if payload.dry_run is None else payload.dry_run

    result = send_batch(
        lead_ids=payload.lead_ids,
        resume_path=profile.resume_path,
        dry_run=dry_run,
        sheet_url_or_id=payload.sheet_url_or_id,
        worksheet_name=payload.worksheet_name,
    )
    return {"dry_run": dry_run, **result}


@router.post("/queue/start")
def start_queue(payload: QueueStartRequest):
    """Start the background outreach queue with batch limit and LLM cooldown."""
    profile = _get_latest_profile()
    dry_run = settings.dry_run if payload.dry_run is None else payload.dry_run
    llm_delay = (
        settings.llm_delay_seconds
        if payload.llm_delay_seconds is None
        else max(0, payload.llm_delay_seconds)
    )

    with get_db() as conn:
        if payload.lead_ids:
            placeholders = ",".join("?" for _ in payload.lead_ids)
            rows = conn.execute(
                f"SELECT id FROM hr_leads WHERE id IN ({placeholders}) ORDER BY id ASC",
                payload.lead_ids,
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id FROM hr_leads WHERE status IN ('Pending', 'Drafted', 'Failed') ORDER BY id ASC"
            ).fetchall()

    target_ids = [r["id"] for r in rows]
    if not target_ids:
        raise HTTPException(status_code=400, detail="No Pending/Drafted leads found to queue.")

    try:
        return queue_manager.start(
            lead_ids=target_ids,
            profile=profile,
            mode=payload.mode,
            dry_run=dry_run,
            max_items=payload.max_items,
            llm_delay_seconds=llm_delay,
            custom_note=payload.custom_note,
            template_subject=payload.template_subject,
            template_body=payload.template_body,
            sheet_url_or_id=payload.sheet_url_or_id,
            worksheet_name=payload.worksheet_name,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/queue/stop")
def stop_queue():
    """Request the background queue to stop."""
    return queue_manager.stop()


@router.get("/queue/status")
def get_queue_status():
    """Return live background queue progress and cooldown status."""
    return queue_manager.status()


@router.post("/check-replies")
def check_replies():
    """Poll IMAP inbox for HR replies."""
    try:
        replied = check_hr_replies()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"replied_count": len(replied), "replied_emails": replied}


@router.get("/logs")
def get_logs():
    """Return recent email send logs."""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM send_logs ORDER BY id DESC LIMIT 100"
        ).fetchall()
    return [dict(r) for r in rows]
