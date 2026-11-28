"""API routes for per-user HR lead ingestion (Google Sheets + CSV), listing, and CSV export."""

import logging
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.database import get_db
from app.models import HRLead, SheetSyncRequest
from app.security import get_current_user
from app.services.csv_service import export_leads_to_csv, import_csv_bytes
from app.services.sheet_service import sync_from_google_sheet

logger = logging.getLogger("leads")
router = APIRouter(prefix="/api/leads", tags=["leads"])


@router.get("", response_model=List[HRLead])
def list_leads(current_user: dict = Depends(get_current_user)):
    """Return all HR leads belonging to the authenticated user."""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM hr_leads WHERE user_id = %s ORDER BY id ASC",
            (current_user["id"],),
        ).fetchall()
    logger.debug("[user=%s] Listed %d leads", current_user["id"], len(rows))
    return [HRLead(**dict(r)) for r in rows]


@router.post("/upload-csv")
async def upload_csv(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload a CSV file of HR contacts for the current user."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    logger.info("[user=%s] CSV upload started — file=%s", current_user["id"], file.filename)
    content = await file.read()

    try:
        total_valid, inserted, skipped = import_csv_bytes(content, user_id=current_user["id"])
    except Exception as exc:
        logger.error("[user=%s] CSV parse failed: %s", current_user["id"], exc, exc_info=True)
        raise HTTPException(status_code=400, detail=f"Failed to parse CSV: {exc}") from exc

    logger.info(
        "[user=%s] CSV imported — valid=%d, inserted=%d, skipped=%d",
        current_user["id"], total_valid, inserted, skipped,
    )
    return {
        "message": "CSV processed successfully",
        "total_valid": total_valid,
        "inserted": inserted,
        "skipped_duplicates": skipped,
    }


@router.post("/sync-sheet")
def sync_sheet(
    payload: SheetSyncRequest,
    current_user: dict = Depends(get_current_user),
):
    """Sync HR contacts from a Google Sheet URL or ID for the current user."""
    logger.info(
        "[user=%s] Google Sheet sync started — url=%s worksheet=%s",
        current_user["id"], payload.sheet_url_or_id, payload.worksheet_name,
    )
    try:
        total_valid, inserted, skipped = sync_from_google_sheet(
            payload.sheet_url_or_id,
            user_id=current_user["id"],
            worksheet_name=payload.worksheet_name,
        )
    except FileNotFoundError as exc:
        logger.error("[user=%s] Google credentials.json not found", current_user["id"])
        raise HTTPException(
            status_code=400,
            detail="Google credentials.json not found. Place your Service Account JSON at the configured path.",
        ) from exc
    except Exception as exc:
        logger.error("[user=%s] Sheet sync failed: %s", current_user["id"], exc, exc_info=True)
        raise HTTPException(status_code=400, detail=f"Google Sheet sync failed: {exc}") from exc

    logger.info(
        "[user=%s] Sheet synced — valid=%d, inserted=%d, skipped=%d",
        current_user["id"], total_valid, inserted, skipped,
    )
    return {
        "message": "Google Sheet synced successfully",
        "total_valid": total_valid,
        "inserted": inserted,
        "skipped_duplicates": skipped,
    }


@router.get("/export-csv")
def export_csv(current_user: dict = Depends(get_current_user)):
    """Export the authenticated user's HR leads and statuses as a downloadable CSV."""
    logger.info("[user=%s] CSV export requested", current_user["id"])
    export_path = export_leads_to_csv(user_id=current_user["id"])
    logger.info("[user=%s] CSV exported to %s", current_user["id"], export_path)
    return FileResponse(
        path=str(export_path),
        media_type="text/csv",
        filename="hr_leads_status_export.csv",
    )


@router.delete("/{lead_id}")
def delete_lead(
    lead_id: int,
    current_user: dict = Depends(get_current_user),
):
    """Delete a single HR lead owned by the authenticated user."""
    logger.info("[user=%s] Deleting lead_id=%d", current_user["id"], lead_id)
    with get_db() as conn:
        cur = conn.execute(
            "DELETE FROM hr_leads WHERE id = %s AND user_id = %s",
            (lead_id, current_user["id"]),
        )
        if cur.rowcount == 0:
            logger.warning("[user=%s] Lead %d not found for deletion", current_user["id"], lead_id)
            raise HTTPException(status_code=404, detail="Lead not found.")
    logger.info("[user=%s] Lead %d deleted", current_user["id"], lead_id)
    return {"message": "Lead deleted"}
