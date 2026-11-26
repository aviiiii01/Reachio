"""API routes for HR lead ingestion (Google Sheets + CSV), listing, and CSV export."""

from typing import List
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.database import get_db
from app.models import HRLead, SheetSyncRequest
from app.services.csv_service import export_leads_to_csv, import_csv_bytes
from app.services.sheet_service import sync_from_google_sheet

router = APIRouter(prefix="/api/leads", tags=["leads"])


@router.get("", response_model=List[HRLead])
def list_leads():
    """Return all HR leads ordered by ID."""
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM hr_leads ORDER BY id ASC").fetchall()
    return [HRLead(**dict(r)) for r in rows]


@router.post("/upload-csv")
async def upload_csv(file: UploadFile = File(...)):
    """Upload a CSV file of HR contacts and import them."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")
    content = await file.read()
    try:
        total_valid, inserted, skipped = import_csv_bytes(content)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}") from exc
    return {
        "message": "CSV processed successfully",
        "total_valid": total_valid,
        "inserted": inserted,
        "skipped_duplicates": skipped,
    }


@router.post("/sync-sheet")
def sync_sheet(payload: SheetSyncRequest):
    """Sync HR contacts from a Google Sheet URL or ID."""
    try:
        total_valid, inserted, skipped = sync_from_google_sheet(
            payload.sheet_url_or_id, payload.worksheet_name
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=400,
            detail="Google credentials.json not found. Place your Service Account JSON at the configured path.",
        ) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Google Sheet sync failed: {exc}") from exc

    return {
        "message": "Google Sheet synced successfully",
        "total_valid": total_valid,
        "inserted": inserted,
        "skipped_duplicates": skipped,
    }


@router.get("/export-csv")
def export_csv():
    """Export all HR leads and statuses as a downloadable CSV."""
    export_path = export_leads_to_csv()
    return FileResponse(
        path=str(export_path),
        media_type="text/csv",
        filename="hr_leads_status_export.csv",
    )


@router.delete("/{lead_id}")
def delete_lead(lead_id: int):
    """Delete a single HR lead."""
    with get_db() as conn:
        cur = conn.execute("DELETE FROM hr_leads WHERE id = ?", (lead_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Lead not found.")
    return {"message": "Lead deleted"}
