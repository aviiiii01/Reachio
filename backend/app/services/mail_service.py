"""SMTP Mail Dispatcher with per-user credentials, persistent connection reuse, and rate limiting."""

import logging
import random
import smtplib
import time
from contextlib import contextmanager
from dataclasses import dataclass
from email.message import EmailMessage
from pathlib import Path
from typing import Dict, Iterator, List, Optional

from app.config import settings
from app.database import get_db
from app.security import decrypt_secret
from app.services.sheet_service import update_sheet_status

logger = logging.getLogger("mail_service")


@dataclass
class SMTPConfig:
    """Per-user SMTP/IMAP connection details."""

    smtp_user: str
    smtp_password: str
    sender_name: str = ""
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    imap_host: str = "imap.gmail.com"
    imap_port: int = 993


def smtp_config_from_user(user_row: dict) -> SMTPConfig:
    """Build an SMTPConfig from a database user row (decrypting App Password)."""
    return SMTPConfig(
        smtp_user=user_row.get("smtp_user", ""),
        smtp_password=decrypt_secret(user_row.get("smtp_password_enc", "")),
        sender_name=user_row.get("sender_name", "") or user_row.get("full_name", ""),
        smtp_host=user_row.get("smtp_host", "") or "smtp.gmail.com",
        smtp_port=int(user_row.get("smtp_port") or 587),
        imap_host=user_row.get("imap_host", "") or "imap.gmail.com",
        imap_port=int(user_row.get("imap_port") or 993),
    )


def _today_sent_count(user_id: int) -> int:
    """Count non-dry-run emails sent today for user_id to enforce daily_send_limit."""
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT COUNT(*) AS cnt FROM send_logs
            WHERE user_id = %s AND dry_run = 0 AND status = 'Sent'
              AND DATE(created_at) = CURRENT_DATE
            """,
            (user_id,),
        ).fetchone()
    count = int(row["cnt"]) if row else 0
    logger.debug("[user=%s] Today's sent count: %d / %d", user_id, count, settings.daily_send_limit)
    return count


def _build_email_message(
    recipient_email: str,
    subject: str,
    body: str,
    smtp_config: SMTPConfig,
    resume_path: Optional[str] = None,
    cached_resume: Optional[tuple[bytes, str, str]] = None,
) -> EmailMessage:
    """Construct an EmailMessage with optional resume attachment."""
    msg = EmailMessage()
    sender_display = (
        f"{smtp_config.sender_name} <{smtp_config.smtp_user}>"
        if smtp_config.sender_name
        else smtp_config.smtp_user
    )
    msg["From"] = sender_display
    msg["To"] = recipient_email
    msg["Subject"] = subject
    msg.set_content(body)

    if cached_resume is not None:
        data, subtype, filename = cached_resume
        msg.add_attachment(data, maintype="application", subtype=subtype, filename=filename)
        logger.debug("Attached resume (cached): %s", filename)
    elif resume_path:
        path = Path(resume_path)
        if path.exists():
            data = path.read_bytes()
            subtype = "pdf" if path.suffix.lower() == ".pdf" else "octet-stream"
            msg.add_attachment(data, maintype="application", subtype=subtype, filename=path.name)
            logger.debug("Attached resume from disk: %s", path.name)
        else:
            logger.warning("Resume file not found at: %s — email sent without attachment", resume_path)
    return msg


def load_resume_attachment(resume_path: Optional[str]) -> Optional[tuple[bytes, str, str]]:
    """Read resume file once for reuse across a batch."""
    if not resume_path:
        return None
    path = Path(resume_path)
    if not path.exists():
        logger.warning("Resume not found for batch attachment: %s", resume_path)
        return None
    subtype = "pdf" if path.suffix.lower() == ".pdf" else "octet-stream"
    logger.debug("Resume loaded for batch attachment: %s (%.1f KB)", path.name, path.stat().st_size / 1024)
    return (path.read_bytes(), subtype, path.name)


class ReusableSMTPClient:
    """Keeps a single SMTP session open across multiple sends, reconnecting if dropped."""

    def __init__(self, smtp_config: SMTPConfig, dry_run: bool = True) -> None:
        self.smtp_config = smtp_config
        self.dry_run = dry_run
        self._server: Optional[smtplib.SMTP] = None

    def _connect(self) -> smtplib.SMTP:
        if not self.smtp_config.smtp_user or not self.smtp_config.smtp_password:
            raise RuntimeError(
                "Please configure your Email and Gmail App Password in Mail Account Settings before sending real emails."
            )
        logger.info("SMTP connecting to %s:%s as %s",
                    self.smtp_config.smtp_host, self.smtp_config.smtp_port, self.smtp_config.smtp_user)
        server = smtplib.SMTP(self.smtp_config.smtp_host, self.smtp_config.smtp_port, timeout=30)
        server.starttls()
        server.login(self.smtp_config.smtp_user, self.smtp_config.smtp_password)
        logger.info("SMTP connected and authenticated as %s", self.smtp_config.smtp_user)
        return server

    def _ensure_connected(self) -> smtplib.SMTP:
        if self._server is not None:
            try:
                status, _ = self._server.noop()
                if status == 250:
                    return self._server
            except smtplib.SMTPException:
                logger.warning("SMTP session dropped — reconnecting …")
                self.close()
        self._server = self._connect()
        return self._server

    def send_message(self, msg: EmailMessage) -> None:
        """Send a pre-built EmailMessage. Reconnects once on failure."""
        if self.dry_run:
            logger.info("[DRY-RUN] Would send to %s — subject: '%s'", msg["To"], msg["Subject"])
            return
        server = self._ensure_connected()
        try:
            server.send_message(msg)
            logger.debug("SMTP send_message completed for %s", msg["To"])
        except smtplib.SMTPException as exc:
            logger.warning("SMTP send failed — retrying once: %s", exc)
            self.close()
            server = self._connect()
            self._server = server
            server.send_message(msg)

    def close(self) -> None:
        if self._server:
            try:
                self._server.quit()
                logger.debug("SMTP session closed")
            except Exception:
                pass
            self._server = None


@contextmanager
def open_smtp_session(smtp_config: SMTPConfig, dry_run: bool) -> Iterator[ReusableSMTPClient]:
    """Context manager that opens (and auto-closes) a reusable SMTP session."""
    client = ReusableSMTPClient(smtp_config, dry_run=dry_run)
    try:
        yield client
    finally:
        client.close()


def send_single_email(
    recipient_email: str,
    subject: str,
    body: str,
    smtp_config: SMTPConfig,
    resume_path: Optional[str] = None,
    dry_run: bool = True,
    smtp_client: Optional[ReusableSMTPClient] = None,
    cached_resume: Optional[tuple[bytes, str, str]] = None,
) -> None:
    """Build and send one email, optionally reusing an existing SMTP client."""
    msg = _build_email_message(
        recipient_email=recipient_email,
        subject=subject,
        body=body,
        smtp_config=smtp_config,
        resume_path=resume_path,
        cached_resume=cached_resume,
    )

    if smtp_client is not None:
        smtp_client.send_message(msg)
        return

    with open_smtp_session(smtp_config=smtp_config, dry_run=False) as client:
        client.send_message(msg)


def send_batch(
    user_id: int,
    lead_ids: List[int],
    smtp_config: SMTPConfig,
    resume_path: Optional[str],
    dry_run: bool,
    sheet_url_or_id: Optional[str] = None,
    worksheet_name: Optional[str] = None,
) -> Dict[str, int]:
    """Send drafted emails for user_id's lead IDs over a single reused SMTP connection."""
    sent = 0
    failed = 0
    skipped = 0

    logger.info(
        "[user=%s] send_batch start — %d lead(s), dry_run=%s",
        user_id, len(lead_ids), dry_run,
    )
    sent_today = 0 if dry_run else _today_sent_count(user_id)
    cached_resume = load_resume_attachment(resume_path)

    with open_smtp_session(smtp_config=smtp_config, dry_run=dry_run) as smtp_client:
        for idx, lead_id in enumerate(lead_ids):
            if not dry_run and sent_today >= settings.daily_send_limit:
                remaining = len(lead_ids) - idx
                logger.warning(
                    "[user=%s] Daily send limit reached (%d). Skipping %d remaining lead(s).",
                    user_id, settings.daily_send_limit, remaining,
                )
                skipped += remaining
                break

            with get_db() as conn:
                lead = conn.execute(
                    "SELECT * FROM hr_leads WHERE id = %s AND user_id = %s",
                    (lead_id, user_id),
                ).fetchone()

            if not lead:
                logger.warning("[user=%s] Lead %d not found — skipping", user_id, lead_id)
                skipped += 1
                continue

            if lead["status"] == "Sent" and not dry_run:
                logger.debug("[user=%s] Lead %d already Sent — skipping", user_id, lead_id)
                skipped += 1
                continue

            if not lead["draft_subject"] or not lead["draft_body"]:
                logger.warning("[user=%s] Lead %d has no draft — skipping", user_id, lead_id)
                skipped += 1
                continue

            try:
                logger.info(
                    "[user=%s] Sending to %s (%s) — subject: '%s'",
                    user_id, lead["email"], lead["company_name"], lead["draft_subject"][:60],
                )
                send_single_email(
                    recipient_email=lead["email"],
                    subject=lead["draft_subject"],
                    body=lead["draft_body"],
                    smtp_config=smtp_config,
                    resume_path=resume_path,
                    dry_run=dry_run,
                    smtp_client=smtp_client,
                    cached_resume=cached_resume,
                )
                new_status = "Dry-Run Sent" if dry_run else "Sent"
                with get_db() as conn:
                    conn.execute(
                        """
                        UPDATE hr_leads
                        SET status = %s, sent_at = CURRENT_TIMESTAMP, error_message = '', updated_at = CURRENT_TIMESTAMP
                        WHERE id = %s AND user_id = %s
                        """,
                        (new_status, lead_id, user_id),
                    )
                    conn.execute(
                        """
                        INSERT INTO send_logs (user_id, lead_id, recipient_email, subject, dry_run, status, detail)
                        VALUES (%s, %s, %s, %s, %s, %s, %s)
                        """,
                        (
                            user_id,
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
                logger.info("[user=%s] ✓ %s → %s", user_id, new_status, lead["email"])
                sent += 1
                if not dry_run:
                    sent_today += 1
                    if idx < len(lead_ids) - 1:
                        delay = random.uniform(settings.min_delay_seconds, settings.max_delay_seconds)
                        logger.debug("[user=%s] Rate-limit delay %.1fs before next send", user_id, delay)
                        time.sleep(delay)

            except Exception as exc:
                logger.error(
                    "[user=%s] ✗ Send FAILED for %s: %s",
                    user_id, lead["email"], exc, exc_info=True,
                )
                failed += 1
                with get_db() as conn:
                    conn.execute(
                        """
                        UPDATE hr_leads
                        SET status = 'Failed', error_message = %s, updated_at = CURRENT_TIMESTAMP
                        WHERE id = %s AND user_id = %s
                        """,
                        (str(exc), lead_id, user_id),
                    )
                    conn.execute(
                        """
                        INSERT INTO send_logs (user_id, lead_id, recipient_email, subject, dry_run, status, detail)
                        VALUES (%s, %s, %s, %s, %s, 'Failed', %s)
                        """,
                        (
                            user_id,
                            lead_id,
                            lead["email"],
                            lead["draft_subject"],
                            1 if dry_run else 0,
                            str(exc),
                        ),
                    )

    logger.info(
        "[user=%s] send_batch complete — sent=%d, failed=%d, skipped=%d",
        user_id, sent, failed, skipped,
    )
    return {"sent": sent, "failed": failed, "skipped": skipped}
