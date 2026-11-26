"""CSV import, column normalization, lead upsert, and CSV export service."""

import io
from pathlib import Path
from typing import Any, Dict, List, Tuple

import pandas as pd
from email_validator import EmailNotValidError, validate_email

from app.config import EXPORTS_DIR
from app.database import get_db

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
    for row in records:
        lower_row = {str(k).strip().lower(): ("" if pd.isna(v) else str(v).strip()) for k, v in row.items()}

        def pick(field: str) -> str:
            for alias in COLUMN_ALIASES[field]:
                if alias in lower_row and lower_row[alias]:
                    return lower_row[alias]
            return ""

        email = pick("email").lower()
        if not email:
            continue
        try:
            email = validate_email(email, check_deliverability=False).normalized
        except EmailNotValidError:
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
    return normalized


def upsert_leads(
    leads: List[Dict[str, Any]], source: str = "csv"
) -> Tuple[int, int]:
    """Insert new HR leads or update metadata if email already exists. Returns (inserted, skipped)."""
    inserted = 0
    skipped = 0
    with get_db() as conn:
        for item in leads:
            existing = conn.execute(
                "SELECT id FROM hr_leads WHERE email = ?", (item["email"],)
            ).fetchone()
            if existing:
                skipped += 1
                continue
            conn.execute(
                """
                INSERT INTO hr_leads (
                    hr_name, company_name, email, phone, company_type, source, sheet_row_index, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')
                """,
                (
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
    return inserted, skipped


def import_csv_bytes(content: bytes) -> Tuple[int, int, int]:
    """Parse CSV bytes and upsert valid leads. Returns (total_valid, inserted, skipped)."""
    df = pd.read_csv(io.BytesIO(content))
    records = df.to_dict(orient="records")
    normalized = normalize_records(records)
    inserted, skipped = upsert_leads(normalized, source="csv")
    return len(normalized), inserted, skipped


def export_leads_to_csv() -> Path:
    """Export all HR leads and their outreach statuses to a CSV file."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT id, hr_name, company_name, email, phone, company_type,
                   source, status, draft_subject, sent_at, replied_at, error_message
            FROM hr_leads
            ORDER BY id ASC
            """
        ).fetchall()
    data = [dict(r) for r in rows]
    df = pd.DataFrame(data)
    export_path = EXPORTS_DIR / "hr_leads_status_export.csv"
    df.to_csv(export_path, index=False)
    return export_path
