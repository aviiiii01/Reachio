"""API routes for uploading, parsing, and updating the authenticated user's resume profile."""

import json
import logging
from pathlib import Path
import shutil

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.agents.resume_agent import parse_resume_to_profile
from app.config import RESUMES_DIR
from app.database import get_db
from app.models import CandidateProfile, CandidateProfileUpdate
from app.security import get_current_user

logger = logging.getLogger("resume")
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
def get_profile(current_user: dict = Depends(get_current_user)):
    """Return the authenticated user's latest parsed candidate profile, if any."""
    logger.debug("[user=%s] Fetching resume profile", current_user["id"])
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles WHERE user_id = %s ORDER BY id DESC LIMIT 1",
            (current_user["id"],),
        ).fetchone()
    if row:
        logger.debug("[user=%s] Profile found: %s", current_user["id"], row["resume_filename"])
    else:
        logger.debug("[user=%s] No profile found", current_user["id"])
    return _row_to_profile(row) if row else None


@router.post("/upload", response_model=CandidateProfile)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload a PDF/DOCX resume for the current user, parse it, and save for attachment."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    logger.info("[user=%s] Resume upload started — file=%s", current_user["id"], file.filename)

    user_dir = RESUMES_DIR / str(current_user["id"])
    user_dir.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename).name
    dest_path = user_dir / safe_name

    with dest_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    logger.debug("[user=%s] Resume saved to disk: %s", current_user["id"], dest_path)

    try:
        logger.info("[user=%s] Parsing resume with LLM/heuristics …", current_user["id"])
        profile, raw_text = parse_resume_to_profile(dest_path)
        logger.info(
            "[user=%s] Resume parsed — name=%s, exp=%.1f yrs, skills=%d",
            current_user["id"],
            profile.full_name,
            profile.total_experience_years,
            len(profile.skills),
        )
    except Exception as exc:
        logger.error("[user=%s] Resume parsing failed: %s", current_user["id"], exc, exc_info=True)
        raise HTTPException(status_code=400, detail=f"Resume parsing failed: {exc}") from exc

    with get_db() as conn:
        cur = conn.execute(
            """
            INSERT INTO candidate_profiles (
                user_id, full_name, email, phone, total_experience_years,
                target_roles, skills_json, highlights_json,
                notice_period, summary, resume_filename, resume_path, raw_text
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                current_user["id"],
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
        profile.id = cur.fetchone()["id"]

    logger.info("[user=%s] Resume profile saved to DB (profile_id=%s)", current_user["id"], profile.id)
    return profile


@router.put("", response_model=CandidateProfile)
def update_profile(
    payload: CandidateProfileUpdate,
    current_user: dict = Depends(get_current_user),
):
    """Allow the authenticated user to tweak their extracted candidate profile."""
    logger.info("[user=%s] Updating candidate profile", current_user["id"])
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM candidate_profiles WHERE user_id = %s ORDER BY id DESC LIMIT 1",
            (current_user["id"],),
        ).fetchone()
        if not row:
            logger.info("[user=%s] Creating initial candidate profile via PUT", current_user["id"])
            base = CandidateProfile(
                full_name=current_user.get("full_name", ""),
                email=current_user.get("email", ""),
            )
            updated = base.model_copy(update=payload.model_dump(exclude_none=True))
            cur = conn.execute(
                """
                INSERT INTO candidate_profiles (
                    user_id, full_name, email, phone, total_experience_years,
                    target_roles, skills_json, highlights_json,
                    notice_period, summary, resume_filename, resume_path, raw_text
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, '', '', '')
                RETURNING id
                """,
                (
                    current_user["id"],
                    updated.full_name,
                    updated.email,
                    updated.phone,
                    updated.total_experience_years,
                    json.dumps(updated.target_roles),
                    json.dumps(updated.skills),
                    json.dumps(updated.highlights),
                    updated.notice_period,
                    updated.summary,
                ),
            )
            updated.id = cur.fetchone()["id"]
            logger.info("[user=%s] Initial candidate profile created (id=%s)", current_user["id"], updated.id)
            return updated

        current = _row_to_profile(row)
        updated = current.model_copy(update=payload.model_dump(exclude_none=True))
        conn.execute(
            """
            UPDATE candidate_profiles
            SET full_name = %s, email = %s, phone = %s, total_experience_years = %s,
                target_roles = %s, skills_json = %s, highlights_json = %s,
                notice_period = %s, summary = %s, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND user_id = %s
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
                current_user["id"],
            ),
        )
    logger.info("[user=%s] Candidate profile updated successfully", current_user["id"])
    return updated
