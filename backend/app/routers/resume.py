"""API routes for uploading, parsing, and updating the candidate's resume profile."""

import json
import shutil
from fastapi import APIRouter, File, HTTPException, UploadFile

from app.agents.resume_agent import parse_resume_to_profile
from app.config import RESUMES_DIR
from app.database import get_db
from app.models import CandidateProfile, CandidateProfileUpdate

router = APIRouter(prefix="/api/resume", tags=["resume"])


def _row_to_profile(row) -> CandidateProfile:
    return CandidateProfile(
        id=row["id"],
        full_name=row["full_name"],
        email=row["email"],
        phone=row["phone"],
        total_experience_years=row["total_experience_years"],
        target_roles=json.loads(row["target_roles"] or "[]"),
        skills=json.loads(row["skills_json"] or "[]"),
        highlights=json.loads(row["highlights_json"] or "[]"),
        notice_period=row["notice_period"],
        summary=row["summary"],
        resume_filename=row["resume_filename"],
        resume_path=row["resume_path"],
    )


@router.get("", response_model=CandidateProfile | None)
def get_profile():
    """Return the latest parsed candidate profile, if any."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles ORDER BY id DESC LIMIT 1"
        ).fetchone()
    return _row_to_profile(row) if row else None


@router.post("/upload", response_model=CandidateProfile)
async def upload_resume(file: UploadFile = File(...)):
    """Upload a PDF/DOCX resume, extract structured profile, and save for email attachment."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")
    dest_path = RESUMES_DIR / file.filename
    with dest_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        profile, raw_text = parse_resume_to_profile(dest_path)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Resume parsing failed: {exc}") from exc

    with get_db() as conn:
        cur = conn.execute(
            """
            INSERT INTO candidate_profiles (
                full_name, email, phone, total_experience_years,
                target_roles, skills_json, highlights_json,
                notice_period, summary, resume_filename, resume_path, raw_text
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                profile.full_name,
                profile.email,
                profile.phone,
                profile.total_experience_years,
                json.dumps(profile.target_roles),
                json.dumps(profile.skills),
                json.dumps(profile.highlights),
                profile.notice_period,
                profile.summary,
                profile.resume_filename,
                profile.resume_path,
                raw_text,
            ),
        )
        profile.id = cur.lastrowid

    return profile


@router.put("", response_model=CandidateProfile)
def update_profile(payload: CandidateProfileUpdate):
    """Allow the user to tweak the extracted candidate profile."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="No resume profile found. Upload a resume first.")

        current = _row_to_profile(row)
        updated = current.model_copy(update=payload.model_dump(exclude_none=True))
        conn.execute(
            """
            UPDATE candidate_profiles
            SET full_name = ?, email = ?, phone = ?, total_experience_years = ?,
                target_roles = ?, skills_json = ?, highlights_json = ?,
                notice_period = ?, summary = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (
                updated.full_name,
                updated.email,
                updated.phone,
                updated.total_experience_years,
                json.dumps(updated.target_roles),
                json.dumps(updated.skills),
                json.dumps(updated.highlights),
                updated.notice_period,
                updated.summary,
                row["id"],
            ),
        )
    return updated
