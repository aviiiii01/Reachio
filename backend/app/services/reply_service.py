"""IMAP Reply Tracker: checks inbox for responses from contacted HR emails."""

import email
import imaplib
from typing import List

from app.config import settings
from app.database import get_db


def check_hr_replies() -> List[str]:
    """Poll IMAP INBOX for emails from any 'Sent' HR lead addresses and mark them 'Replied'."""
    if not settings.smtp_user or not settings.smtp_password:
        raise RuntimeError("SMTP_USER and SMTP_PASSWORD must be configured to check IMAP replies.")

    with get_db() as conn:
        sent_rows = conn.execute(
            "SELECT id, email FROM hr_leads WHERE status = 'Sent'"
        ).fetchall()

    if not sent_rows:
        return []

    email_to_id = {row["email"].lower(): row["id"] for row in sent_rows}
    replied_emails: List[str] = []

    with imaplib.IMAP4_SSL(settings.imap_host, settings.imap_port) as mail:
        mail.login(settings.smtp_user, settings.smtp_password)
        mail.select("INBOX")

        for hr_email, lead_id in email_to_id.items():
            status, msg_nums = mail.search(None, f'(FROM "{hr_email}")')
            if status == "OK" and msg_nums and msg_nums[0].strip():
                with get_db() as conn:
                    conn.execute(
                        """
                        UPDATE hr_leads
                        SET status = 'Replied', replied_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?
                        """,
                        (lead_id,),
                    )
                replied_emails.append(hr_email)

    return replied_emails
