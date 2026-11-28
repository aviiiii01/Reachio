"""IMAP Reply Tracker: checks each user's inbox for responses from their contacted HR emails."""

import imaplib
import logging
from typing import List

from app.database import get_db
from app.services.mail_service import SMTPConfig

logger = logging.getLogger("reply_service")


def check_hr_replies(user_id: int, smtp_config: SMTPConfig) -> List[str]:
    """Poll user's IMAP INBOX for emails from any of their 'Sent' HR leads."""
    if not smtp_config.smtp_user or not smtp_config.smtp_password:
        raise RuntimeError(
            "Configure your Email and App Password in Mail Account Settings to check IMAP replies."
        )

    with get_db() as conn:
        sent_rows = conn.execute(
            "SELECT id, email FROM hr_leads WHERE user_id = %s AND status = 'Sent'",
            (user_id,),
        ).fetchall()

    if not sent_rows:
        logger.info("[user=%s] No Sent leads to check for replies", user_id)
        return []

    logger.info(
        "[user=%s] Checking IMAP at %s for replies from %d lead(s)",
        user_id, smtp_config.imap_host, len(sent_rows),
    )

    email_to_id = {row["email"].lower(): row["id"] for row in sent_rows}
    replied_emails: List[str] = []

    with imaplib.IMAP4_SSL(smtp_config.imap_host, smtp_config.imap_port) as mail:
        mail.login(smtp_config.smtp_user, smtp_config.smtp_password)
        logger.debug("[user=%s] IMAP login successful as %s", user_id, smtp_config.smtp_user)
        mail.select("INBOX")

        for hr_email, lead_id in email_to_id.items():
            status, msg_nums = mail.search(None, f'(FROM "{hr_email}")')
            if status == "OK" and msg_nums and msg_nums[0].strip():
                logger.info("[user=%s] ✓ Reply detected from %s (lead_id=%d)", user_id, hr_email, lead_id)
                with get_db() as conn:
                    conn.execute(
                        """
                        UPDATE hr_leads
                        SET status = 'Replied', replied_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                        WHERE id = %s AND user_id = %s
                        """,
                        (lead_id, user_id),
                    )
                replied_emails.append(hr_email)
            else:
                logger.debug("[user=%s] No reply from %s", user_id, hr_email)

    logger.info(
        "[user=%s] IMAP check complete — %d/%d replied",
        user_id, len(replied_emails), len(email_to_id),
    )
    return replied_emails
