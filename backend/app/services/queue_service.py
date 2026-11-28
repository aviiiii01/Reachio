"""Per-user Background Queue Manager with rate limits and 1-minute LLM API cooldown."""

import logging
import random
import threading
import time
from typing import Any, Dict, List, Optional

from app.agents.email_agent import draft_outreach_email
from app.config import settings
from app.database import get_db
from app.models import CandidateProfile, HRLead
from app.services.mail_service import (
    SMTPConfig,
    _today_sent_count,
    load_resume_attachment,
    open_smtp_session,
    send_single_email,
)
from app.services.sheet_service import update_sheet_status

logger = logging.getLogger("queue_service")


class OutreachQueueManager:
    """Manages a background worker for one user that drafts (with cooldown) and sends emails."""

    def __init__(self, user_id: int) -> None:
        self.user_id = user_id
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._state: Dict[str, Any] = {
            "running": False,
            "stop_requested": False,
            "mode": "template",
            "dry_run": True,
            "total": 0,
            "processed": 0,
            "sent": 0,
            "failed": 0,
            "skipped": 0,
            "current_lead_email": "",
            "waiting_seconds": 0,
            "last_message": "Idle",
        }

    def status(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._state)

    def stop(self) -> Dict[str, Any]:
        with self._lock:
            if not self._state["running"]:
                return dict(self._state)
            self._state["stop_requested"] = True
            self._state["last_message"] = "Stopping after current step..."
        self._stop_event.set()
        logger.info("[user=%s] Queue stop requested", self.user_id)
        return self.status()

    def start(
        self,
        lead_ids: List[int],
        profile: CandidateProfile,
        smtp_config: SMTPConfig,
        mode: str,
        dry_run: bool,
        max_items: int,
        llm_delay_seconds: int,
        custom_note: str = "",
        template_subject: Optional[str] = None,
        template_body: Optional[str] = None,
        sheet_url_or_id: Optional[str] = None,
        worksheet_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            if self._state["running"]:
                raise RuntimeError("Your queue is already running. Stop it first or wait for completion.")

            capped_ids = lead_ids[: max(1, max_items)]
            self._stop_event.clear()
            self._state = {
                "running": True,
                "stop_requested": False,
                "mode": mode,
                "dry_run": dry_run,
                "total": len(capped_ids),
                "processed": 0,
                "sent": 0,
                "failed": 0,
                "skipped": 0,
                "current_lead_email": "",
                "waiting_seconds": 0,
                "last_message": f"Starting queue for {len(capped_ids)} lead(s)...",
            }
        logger.info(
            "[user=%s] Queue starting — mode=%s, dry_run=%s, leads=%d (capped from %d), llm_delay=%ds",
            self.user_id, mode, dry_run, len(capped_ids), len(lead_ids), llm_delay_seconds,
        )

        self._thread = threading.Thread(
            target=self._run,
            args=(
                capped_ids,
                profile,
                smtp_config,
                mode,
                dry_run,
                llm_delay_seconds,
                custom_note,
                template_subject,
                template_body,
                sheet_url_or_id,
                worksheet_name,
            ),
            daemon=True,
        )
        self._thread.start()
        return self.status()

    def _sleep_with_countdown(self, seconds: int, reason: str) -> bool:
        """Sleep in 1s ticks updating waiting_seconds. Returns False if stop was requested."""
        for remaining in range(seconds, 0, -1):
            if self._stop_event.is_set():
                return False
            with self._lock:
                self._state["waiting_seconds"] = remaining
                self._state["last_message"] = f"{reason} ({remaining}s)"
            time.sleep(1)
        with self._lock:
            self._state["waiting_seconds"] = 0
        return True

    def _run(
        self,
        lead_ids: List[int],
        profile: CandidateProfile,
        smtp_config: SMTPConfig,
        mode: str,
        dry_run: bool,
        llm_delay_seconds: int,
        custom_note: str,
        template_subject: Optional[str],
        template_body: Optional[str],
        sheet_url_or_id: Optional[str],
        worksheet_name: Optional[str],
    ) -> None:
        sent_today = 0 if dry_run else _today_sent_count(self.user_id)
        cached_resume = load_resume_attachment(profile.resume_path)

        try:
            with open_smtp_session(smtp_config=smtp_config, dry_run=dry_run) as smtp_client:
                for idx, lead_id in enumerate(lead_ids):
                    if self._stop_event.is_set():
                        break

                    if not dry_run and sent_today >= settings.daily_send_limit:
                        with self._lock:
                            remaining = len(lead_ids) - idx
                            self._state["skipped"] += remaining
                            self._state["last_message"] = (
                                f"Daily send limit ({settings.daily_send_limit}) reached. Queue paused."
                            )
                        break

                    with get_db() as conn:
                        row = conn.execute(
                            "SELECT * FROM hr_leads WHERE id = %s AND user_id = %s",
                            (lead_id, self.user_id),
                        ).fetchone()

                    if not row:
                        with self._lock:
                            self._state["skipped"] += 1
                            self._state["processed"] += 1
                        continue

                    lead = HRLead(**dict(row))
                    if lead.status == "Sent" and not dry_run:
                        with self._lock:
                            self._state["skipped"] += 1
                            self._state["processed"] += 1
                        continue

                    with self._lock:
                        self._state["current_lead_email"] = lead.email
                        self._state["last_message"] = f"Processing {lead.hr_name} ({lead.company_name})..."

                    try:
                        used_llm = False
                        if not lead.draft_subject or not lead.draft_body:
                            draft = draft_outreach_email(
                                lead=lead,
                                profile=profile,
                                custom_note=custom_note,
                                mode=mode,
                                template_subject=template_subject,
                                template_body=template_body,
                            )
                            lead.draft_subject = draft["subject"]
                            lead.draft_body = draft["body"]
                            with get_db() as conn:
                                conn.execute(
                                    """
                                    UPDATE hr_leads
                                    SET draft_subject = %s, draft_body = %s, status = 'Drafted',
                                        updated_at = CURRENT_TIMESTAMP
                                    WHERE id = %s AND user_id = %s
                                    """,
                                    (lead.draft_subject, lead.draft_body, lead.id, self.user_id),
                                )
                            used_llm = mode == "ai"

                        if used_llm and llm_delay_seconds > 0:
                            ok = self._sleep_with_countdown(
                                llm_delay_seconds,
                                f"LLM cooldown before sending to {lead.email}",
                            )
                            if not ok:
                                break

                        send_single_email(
                            recipient_email=lead.email,
                            subject=lead.draft_subject,
                            body=lead.draft_body,
                            smtp_config=smtp_config,
                            resume_path=profile.resume_path,
                            dry_run=dry_run,
                            smtp_client=smtp_client,
                            cached_resume=cached_resume,
                        )
                        new_status = "Dry-Run Sent" if dry_run else "Sent"
                        with get_db() as conn:
                            conn.execute(
                                """
                                UPDATE hr_leads
                                SET status = %s, sent_at = CURRENT_TIMESTAMP, error_message = '',
                                    updated_at = CURRENT_TIMESTAMP
                                WHERE id = %s AND user_id = %s
                                """,
                                (new_status, lead.id, self.user_id),
                            )
                            conn.execute(
                                """
                                INSERT INTO send_logs (user_id, lead_id, recipient_email, subject, dry_run, status, detail)
                                VALUES (%s, %s, %s, %s, %s, %s, %s)
                                """,
                                (
                                    self.user_id,
                                    lead.id,
                                    lead.email,
                                    lead.draft_subject,
                                    1 if dry_run else 0,
                                    new_status,
                                    "Queued dry-run" if dry_run else "Queued SMTP send",
                                ),
                            )
                        if sheet_url_or_id and lead.sheet_row_index:
                            update_sheet_status(
                                sheet_url_or_id,
                                lead.sheet_row_index,
                                new_status,
                                worksheet_name,
                            )

                        with self._lock:
                            self._state["sent"] += 1
                            self._state["processed"] += 1
                            self._state["last_message"] = f"{new_status} to {lead.email}"

                        if not dry_run:
                            sent_today += 1
                            if idx < len(lead_ids) - 1 and not used_llm:
                                delay = int(
                                    random.uniform(
                                        settings.min_delay_seconds,
                                        settings.max_delay_seconds,
                                    )
                                )
                                if delay > 0:
                                    ok = self._sleep_with_countdown(
                                        delay, "Rate-limit delay before next email"
                                    )
                                    if not ok:
                                        break
                    except Exception as exc:
                        with get_db() as conn:
                            conn.execute(
                                """
                                UPDATE hr_leads
                                SET status = 'Failed', error_message = %s, updated_at = CURRENT_TIMESTAMP
                                WHERE id = %s AND user_id = %s
                                """,
                                (str(exc), lead.id, self.user_id),
                            )
                        with self._lock:
                            self._state["failed"] += 1
                            self._state["processed"] += 1
                            self._state["last_message"] = f"Failed {lead.email}: {exc}"
                        logger.error(
                            "[user=%s] Queue send FAILED for %s (lead_id=%d): %s",
                            self.user_id, lead.email, lead.id, exc, exc_info=True,
                        )
        finally:
            with self._lock:
                self._state["running"] = False
                self._state["waiting_seconds"] = 0
                self._state["current_lead_email"] = ""
                if self._state["stop_requested"]:
                    self._state["last_message"] = "Queue stopped by user."
                elif "Daily send limit" not in self._state["last_message"]:
                    self._state["last_message"] = (
                        f"Queue finished: {self._state['sent']} sent, "
                        f"{self._state['failed']} failed, {self._state['skipped']} skipped."
                    )
                final_msg = self._state["last_message"]
            logger.info("[user=%s] Queue finished — %s", self.user_id, final_msg)


_registry_lock = threading.Lock()
_user_queues: Dict[int, OutreachQueueManager] = {}


def get_queue_manager(user_id: int) -> OutreachQueueManager:
    """Return the dedicated OutreachQueueManager instance for user_id."""
    with _registry_lock:
        if user_id not in _user_queues:
            _user_queues[user_id] = OutreachQueueManager(user_id)
        return _user_queues[user_id]
