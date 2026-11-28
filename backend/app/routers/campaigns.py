"""API routes for per-user email drafting, background queue, sending, and reply tracking."""

import json
import logging

from fastapi import APIRouter, Depends, HTTPException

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
from app.security import get_current_user
from app.services.mail_service import send_batch, smtp_config_from_user
from app.services.queue_service import get_queue_manager
from app.services.reply_service import check_hr_replies

logger = logging.getLogger("campaigns")
router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


def _get_latest_profile(user_id: int) -> CandidateProfile:
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles WHERE user_id = %s ORDER BY id DESC LIMIT 1",
            (user_id,),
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
    """Return the default general email template."""
    logger.debug("Template defaults requested")
    return {
        "subject": DEFAULT_TEMPLATE_SUBJECT,
        "body": DEFAULT_TEMPLATE_BODY,
        "placeholders": [
            "{hr_name}", "{company_name}", "{full_name}", "{experience}",
            "{roles}", "{skills}", "{notice_period}", "{email}", "{phone}",
        ],
    }


@router.post("/draft")
def generate_drafts(
    payload: DraftRequest,
    current_user: dict = Depends(get_current_user),
):
    """Generate email drafts (General Template or AI) for the current user's leads."""
    user_id = current_user["id"]
    logger.info(
        "[user=%s] Draft generation — mode=%s, lead_ids=%s",
        user_id, payload.mode, payload.lead_ids or "all-pending",
    )
    profile = _get_latest_profile(user_id)

    with get_db() as conn:
        if payload.lead_ids:
            placeholders = ",".join("%s" for _ in payload.lead_ids)
            rows = conn.execute(
                f"SELECT * FROM hr_leads WHERE user_id = %s AND id IN ({placeholders})",
                [user_id, *payload.lead_ids],
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM hr_leads WHERE user_id = %s AND status = 'Pending'",
                (user_id,),
            ).fetchall()

    if not rows:
        logger.info("[user=%s] No matching leads to draft", user_id)
        return {"drafted": 0, "message": "No matching leads to draft."}

    if payload.mode == "ai" and len(rows) > 5:
        logger.warning(
            "[user=%s] AI draft rejected — %d leads > 5; use queue",
            user_id, len(rows),
        )
        raise HTTPException(
            status_code=400,
            detail="For >5 leads in AI mode, use 'Start Queue' so the 60s LLM cooldown runs in the background.",
        )

    drafted_count = 0
    for row in rows:
        lead = HRLead(**dict(row))
        logger.debug("[user=%s] Drafting lead=%d (%s @ %s)", user_id, lead.id, lead.email, lead.company_name)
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
                SET draft_subject = %s, draft_body = %s, status = 'Drafted', updated_at = CURRENT_TIMESTAMP
                WHERE id = %s AND user_id = %s
                """,
                (draft["subject"], draft["body"], lead.id, user_id),
            )
        drafted_count += 1

    logger.info("[user=%s] Drafted %d email(s) in mode=%s", user_id, drafted_count, payload.mode)
    return {"drafted": drafted_count, "message": f"Generated {drafted_count} draft(s) ({payload.mode})."}


@router.put("/draft/{lead_id}")
def update_draft(
    lead_id: int,
    payload: DraftUpdateRequest,
    current_user: dict = Depends(get_current_user),
):
    """Manually edit a lead's drafted subject and body."""
    logger.info("[user=%s] Manual draft edit — lead_id=%d", current_user["id"], lead_id)
    with get_db() as conn:
        cur = conn.execute(
            """
            UPDATE hr_leads
            SET draft_subject = %s, draft_body = %s, status = 'Drafted', updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND user_id = %s
            """,
            (payload.draft_subject, payload.draft_body, lead_id, current_user["id"]),
        )
        if cur.rowcount == 0:
            logger.warning("[user=%s] Draft update — lead %d not found", current_user["id"], lead_id)
            raise HTTPException(status_code=404, detail="Lead not found.")
    logger.info("[user=%s] Draft updated for lead_id=%d", current_user["id"], lead_id)
    return {"message": "Draft updated"}


@router.post("/send")
def send_emails(
    payload: SendRequest,
    current_user: dict = Depends(get_current_user),
):
    """Send drafted emails immediately for the current user's selected leads."""
    user_id = current_user["id"]
    dry_run = False if payload.dry_run is None else payload.dry_run
    logger.info(
        "[user=%s] Immediate send — %d lead(s), dry_run=%s",
        user_id, len(payload.lead_ids), dry_run,
    )
    profile = _get_latest_profile(user_id)
    smtp_config = smtp_config_from_user(current_user)

    result = send_batch(
        user_id=user_id,
        lead_ids=payload.lead_ids,
        smtp_config=smtp_config,
        resume_path=profile.resume_path,
        dry_run=dry_run,
        sheet_url_or_id=payload.sheet_url_or_id,
        worksheet_name=payload.worksheet_name,
    )
    logger.info(
        "[user=%s] Send complete — sent=%d, failed=%d, skipped=%d, dry_run=%s",
        user_id, result["sent"], result["failed"], result["skipped"], dry_run,
    )
    return {"dry_run": dry_run, **result}


@router.post("/queue/start")
def start_queue(
    payload: QueueStartRequest,
    current_user: dict = Depends(get_current_user),
):
    """Start the current user's background outreach queue."""
    user_id = current_user["id"]
    dry_run = False if payload.dry_run is None else payload.dry_run
    llm_delay = (
        settings.llm_delay_seconds
        if payload.llm_delay_seconds is None
        else max(0, payload.llm_delay_seconds)
    )
    logger.info(
        "[user=%s] Queue start — mode=%s, dry_run=%s, max=%d, llm_delay=%ds",
        user_id, payload.mode, dry_run, payload.max_items, llm_delay,
    )
    profile = _get_latest_profile(user_id)
    smtp_config = smtp_config_from_user(current_user)

    with get_db() as conn:
        if payload.lead_ids:
            placeholders = ",".join("%s" for _ in payload.lead_ids)
            rows = conn.execute(
                f"SELECT id FROM hr_leads WHERE user_id = %s AND id IN ({placeholders}) ORDER BY id ASC",
                [user_id, *payload.lead_ids],
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id FROM hr_leads WHERE user_id = %s AND status IN ('Pending','Drafted','Failed') ORDER BY id ASC",
                (user_id,),
            ).fetchall()

    target_ids = [r["id"] for r in rows]
    if not target_ids:
        logger.warning("[user=%s] Queue start rejected — no eligible leads", user_id)
        raise HTTPException(status_code=400, detail="No Pending/Drafted leads found to queue.")

    logger.info("[user=%s] Queue will process %d lead(s)", user_id, len(target_ids))
    qm = get_queue_manager(user_id)
    try:
        return qm.start(
            lead_ids=target_ids,
            profile=profile,
            smtp_config=smtp_config,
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
        logger.warning("[user=%s] Queue already running: %s", user_id, exc)
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/queue/stop")
def stop_queue(current_user: dict = Depends(get_current_user)):
    """Request the current user's background queue to stop."""
    logger.info("[user=%s] Queue stop requested", current_user["id"])
    return get_queue_manager(current_user["id"]).stop()


@router.get("/queue/status")
def get_queue_status(current_user: dict = Depends(get_current_user)):
    """Return live background queue progress for the current user."""
    return get_queue_manager(current_user["id"]).status()


@router.post("/check-replies")
def check_replies(current_user: dict = Depends(get_current_user)):
    """Poll the current user's IMAP inbox for HR replies."""
    logger.info("[user=%s] Checking IMAP replies …", current_user["id"])
    smtp_config = smtp_config_from_user(current_user)
    try:
        replied = check_hr_replies(current_user["id"], smtp_config)
    except Exception as exc:
        logger.error("[user=%s] IMAP reply check failed: %s", current_user["id"], exc, exc_info=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    logger.info("[user=%s] Reply check done — %d new replies", current_user["id"], len(replied))
    return {"replied_count": len(replied), "replied_emails": replied}


@router.get("/logs")
def get_logs(current_user: dict = Depends(get_current_user)):
    """Return recent email send logs for the current user."""
    logger.debug("[user=%s] Fetching send logs", current_user["id"])
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM send_logs WHERE user_id = %s ORDER BY id DESC LIMIT 100",
            (current_user["id"],),
        ).fetchall()
    return [dict(r) for r in rows]
