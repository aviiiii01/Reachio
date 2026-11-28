"""Google Sheets connector for reading HR leads and syncing outreach status."""

import re
from typing import Any, Dict, List, Optional, Tuple

import gspread
from google.oauth2.service_account import Credentials

from app.config import settings
from app.services.csv_service import normalize_records, upsert_leads

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive.readonly",
]


def _extract_sheet_id(sheet_url_or_id: str) -> str:
    """Extract spreadsheet ID from a full Google Sheets URL or return as-is."""
    match = re.search(r"/spreadsheets/d/([a-zA-Z0-9-_]+)", sheet_url_or_id)
    return match.group(1) if match else sheet_url_or_id.strip()


def _get_worksheet(sheet_url_or_id: str, worksheet_name: Optional[str] = None):
    """Authenticate via Service Account JSON and return the target gspread Worksheet."""
    creds = Credentials.from_service_account_file(
        settings.google_credentials_path, scopes=SCOPES
    )
    client = gspread.authorize(creds)
    sheet_id = _extract_sheet_id(sheet_url_or_id)
    spreadsheet = client.open_by_key(sheet_id)
    if worksheet_name:
        return spreadsheet.worksheet(worksheet_name)
    return spreadsheet.sheet1


def sync_from_google_sheet(
    sheet_url_or_id: str, user_id: int, worksheet_name: Optional[str] = None
) -> Tuple[int, int, int]:
    """Read rows from Google Sheet and upsert into SQLite for user_id. Returns (valid, inserted, skipped)."""
    ws = _get_worksheet(sheet_url_or_id, worksheet_name)
    records = ws.get_all_records()

    # Track 1-based sheet row index (row 1 is header, data starts at row 2)
    normalized = normalize_records(records)
    email_to_row: Dict[str, int] = {}
    for idx, rec in enumerate(records, start=2):
        for k, v in rec.items():
            if "mail" in str(k).lower() and v:
                email_to_row[str(v).strip().lower()] = idx
                break

    for item in normalized:
        item["sheet_row_index"] = email_to_row.get(item["email"])

    inserted, skipped = upsert_leads(normalized, user_id=user_id, source="google_sheet")
    return len(normalized), inserted, skipped


def update_sheet_status(
    sheet_url_or_id: str,
    row_index: Optional[int],
    status: str,
    worksheet_name: Optional[str] = None,
) -> None:
    """Write outreach status back to a 'Status' column in the Google Sheet if row_index is known."""
    if not row_index or not sheet_url_or_id:
        return
    try:
        ws = _get_worksheet(sheet_url_or_id, worksheet_name)
        headers = ws.row_values(1)
        lower_headers = [h.strip().lower() for h in headers]
        if "status" in lower_headers:
            col_idx = lower_headers.index("status") + 1
        else:
            col_idx = len(headers) + 1
            ws.update_cell(1, col_idx, "Status")
        ws.update_cell(row_index, col_idx, status)
    except Exception:
        # Never fail email sending because of a non-critical sheet write-back error
        pass
