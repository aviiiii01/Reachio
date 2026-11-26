"""SMTP Mail Dispatcher with resume attachment, dry-run mode, rate limiting, and logging."""

from email.message import EmailMessage
from pathlib import Path
import random
import smtplib
import time
from typing import Dict, List, Optional

from app.config import settings
from app.database import get_db
from app.services.sheet_service import update_sheet_status


def _today_sent_count() -> int:
    """Count non-dry-run emails sent today to enforce daily_send_limit."""
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT COUNT(*) AS cnt FROM send_logs
            WHERE dry_run = 0 AND status = 'Sent'
              AND DATE(created_at) = DATE('now')
            """
        ).fetchone()
    return int(row["cnt"]) if row else 0


def send_single_email(
    recipient_email: str,
    subject: str,
    body: str,
    resume_path: Optional[str] = None,
    dry_run: bool = True,
) -> None:
    """Send an email with optional resume attachment via SMTP (or simulate in dry-run mode)."""
    if dry_run:
        return

    if not settings.smtp_user or not settings.smtp_password:
        raise RuntimeError(
            "SMTP_USER and SMTP_PASSWORD must be configured in .env before sending real emails."
        )

    msg = EmailMessage()
    sender_display = (
        f"{settings.sender_name} <{settings.smtp_user}>"
        if settings.sender_name
        else settings.smtp_user
    )
    msg["From"] = sender_display
    msg["To"] = recipient_email
    msg["Subject"] = subject
    msg.set_content(body)

    if resume_path:
        path = Path(resume_path)
        if path.exists():
            data = path.read_bytes()
            subtype = "pdf" if path.suffix.lower() == ".pdf" else "octet-stream"
            msg.add_attachment(
                data,
                maintype="application",
                subtype=subtype,
                filename=path.name,
            )

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=30) as server:
        server.starttls()
        server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)


def send_batch(
    lead_ids: List[int],
    resume_path: Optional[str],
    dry_run: bool,
    sheet_url_or_id: Optional[str] = None,
    worksheet_name: Optional[str] = None,
) -> Dict[str, int]:
    """Send drafted emails for the given lead IDs with rate-limiting and DB/Sheet status sync."""
    sent = 0
    failed = 0
    skipped = 0

    sent_today = 0 if dry_run else _today_sent_count()

    for idx, lead_id in enumerate(lead_ids):
        if not dry_run and sent_today >= settings.daily_send_limit:
            skipped += len(lead_ids) - idx
            break

        with get_db() as conn:
            lead = conn.execute("SELECT * FROM hr_leads WHERE id = ?", (lead_id,)).fetchone()

        if not lead:
            skipped += 1
            continue

        if lead["status"] == "Sent" and not dry_run:
            skipped += 1
            continue

        if not lead["draft_subject"] or not lead["draft_body"]:
            skipped += 1
            continue

        try:
            send_single_email(
                recipient_email=lead["email"],
                subject=lead["draft_subject"],
                body=lead["draft_body"],
                resume_path=resume_path,
                dry_run=dry_run,
            )
            new_status = "Dry-Run Sent" if dry_run else "Sent"
            with get_db() as conn:
                conn.execute(
                    """
                    UPDATE hr_leads
                    SET status = ?, sent_at = CURRENT_TIMESTAMP, error_message = '', updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """,
                    (new_status, lead_id),
                )
                conn.execute(
                    """
                    INSERT INTO send_logs (lead_id, recipient_email, subject, dry_run, status, detail)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        lead_id,
                        lead["email"],
                        lead["draft_subject"],
                        1 if dry_run else 0,
                        new_status,
                        "Simulated in dry-run mode" if dry_run else "Sent via SMTP",
                    ),
                )
            if sheet_url_or_id and lead["sheet_row_index"]:
                update_sheet_status(
                    sheet_url_or_id,
                    lead["sheet_row_index"],
                    new_status,
                    worksheet_name,
                )
            sent += 1
            if not dry_run:
                sent_today += 1
                if idx < len(lead_ids) - 1:
                    delay = random.uniform(
                        settings.min_delay_seconds, settings.max_delay_seconds
                    )
                    time.sleep(delay)
        except Exception as exc:
            failed += 1
            with get_db() as conn:
                conn.execute(
                    """
                    UPDATE hr_leads
                    SET status = 'Failed', error_message = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                    """,
                    (str(exc), lead_id),
                )
                conn.execute(
                    """
                    INSERT INTO send_logs (lead_id, recipient_email, subject, dry_run, status, detail)
                    VALUES (?, ?, ?, ?, 'Failed', ?)
                    """,
                    (lead_id, lead["email"], lead["draft_subject"], 1 if dry_run else 0, str(exc)),
                )

    return {"sent": sent, "failed": failed, "skipped": skipped}
