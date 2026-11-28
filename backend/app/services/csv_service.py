"""CSV import, column normalization, per-user lead upsert, and CSV export service."""

import io
import logging
from pathlib import Path
from typing import Any, Dict, List, Tuple

import pandas as pd
from email_validator import EmailNotValidError, validate_email

from app.config import EXPORTS_DIR
from app.database import get_db

logger = logging.getLogger("csv_service")

# Flexible column aliases for HR sheets/CSVs
COLUMN_ALIASES = {
    "hr_name": ["hr_name", "hr name", "name", "recruiter", "recruiter name", "contact name", "hr"],
    "company_name": ["company_name", "company name", "company", "organization", "org"],
    "email": ["email", "email id", "email address", "hr email", "mail", "e-mail"],
    "phone": ["phone", "phone number", "mobile", "contact", "contact number", "ph"],
    "company_type": ["company_type", "company type", "type", "domain", "category", "sector"],
}


def normalize_records(records: List[Dict[str, Any]]) -> List[Dict[str, str]]:
    """Map arbitrary header names from Sheets/CSV into canonical HR lead fields."""
    normalized: List[Dict[str, str]] = []
    invalid_count = 0

    for row in records:
        lower_row = {
            str(k).strip().lower(): ("" if pd.isna(v) else str(v).strip())
            for k, v in row.items()
        }

        def pick(field: str) -> str:
            for alias in COLUMN_ALIASES[field]:
                if alias in lower_row and lower_row[alias]:
                    return lower_row[alias]
            return ""

        email = pick("email").lower()
        if not email:
            invalid_count += 1
            continue
        try:
            email = validate_email(email, check_deliverability=False).normalized
        except EmailNotValidError:
            logger.debug("Skipping invalid email: %s", email)
            invalid_count += 1
            continue

        normalized.append(
            {
                "hr_name": pick("hr_name") or "Hiring Team",
                "company_name": pick("company_name") or "Your Organization",
                "email": email,
                "phone": pick("phone"),
                "company_type": pick("company_type"),
            }
        )

    if invalid_count:
        logger.warning("normalize_records: %d row(s) skipped (missing/invalid email)", invalid_count)
    logger.debug("normalize_records: %d valid out of %d rows", len(normalized), len(records))
    return normalized


def upsert_leads(
    leads: List[Dict[str, Any]], user_id: int, source: str = "csv"
) -> Tuple[int, int]:
    """Insert new HR leads for a user, skipping duplicates for that user. Returns (inserted, skipped)."""
    inserted = 0
    skipped = 0
    with get_db() as conn:
        for item in leads:
            existing = conn.execute(
                "SELECT id FROM hr_leads WHERE user_id = %s AND email = %s",
                (user_id, item["email"]),
            ).fetchone()
            if existing:
                skipped += 1
                continue
            conn.execute(
                """
                INSERT INTO hr_leads (
                    user_id, hr_name, company_name, email, phone, company_type,
                    source, sheet_row_index, status
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Pending')
                """,
                (
                    user_id,
                    item["hr_name"],
                    item["company_name"],
                    item["email"],
                    item.get("phone", ""),
                    item.get("company_type", ""),
                    source,
                    item.get("sheet_row_index"),
                ),
            )
            inserted += 1

    logger.info("[user=%s] upsert_leads (%s) — inserted=%d, skipped=%d", user_id, source, inserted, skipped)
    return inserted, skipped


def import_csv_bytes(content: bytes, user_id: int) -> Tuple[int, int, int]:
    """Parse CSV bytes and upsert valid leads for user_id. Returns (total_valid, inserted, skipped)."""
    logger.info("[user=%s] Parsing CSV (%d bytes)", user_id, len(content))
    df = pd.read_csv(io.BytesIO(content))
    logger.debug("[user=%s] CSV rows=%d, cols=%s", user_id, len(df), list(df.columns))
    records = df.to_dict(orient="records")
    normalized = normalize_records(records)
    inserted, skipped = upsert_leads(normalized, user_id=user_id, source="csv")
    logger.info(
        "[user=%s] CSV import done — valid=%d, inserted=%d, skipped=%d",
        user_id, len(normalized), inserted, skipped,
    )
    return len(normalized), inserted, skipped


def export_leads_to_csv(user_id: int) -> Path:
    """Export all HR leads and outreach statuses for user_id to a CSV file."""
    logger.info("[user=%s] Exporting leads to CSV", user_id)
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, hr_name, company_name, email, phone, company_type,
                   source, status, draft_subject, sent_at, replied_at, error_message
            FROM hr_leads
            WHERE user_id = %s
            ORDER BY id ASC
            """,
            (user_id,),
        ).fetchall()
    data = [dict(r) for r in rows]
    df = pd.DataFrame(data)
    export_path = EXPORTS_DIR / f"hr_leads_status_user_{user_id}.csv"
    df.to_csv(export_path, index=False)
    logger.info("[user=%s] CSV exported — %d rows → %s", user_id, len(data), export_path)
    return export_path
