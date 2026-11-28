"""Resume Parser Agent: extracts text from PDF/DOCX and structures candidate profile."""

import logging
import re
import time
from pathlib import Path
from typing import Any, Dict

import docx
from pypdf import PdfReader

from app.agents.llm_client import generate_json, has_llm_key
from app.models import CandidateProfile

logger = logging.getLogger("resume_agent")


def extract_text_from_resume(file_path: Path) -> str:
    """Extract plain text from a PDF or DOCX resume file."""
    suffix = file_path.suffix.lower()
    logger.debug("Extracting text from %s (format=%s)", file_path.name, suffix)
    if suffix == ".pdf":
        reader = PdfReader(str(file_path))
        pages = [page.extract_text() or "" for page in reader.pages]
        text = "\n".join(pages).strip()
        logger.debug("PDF extracted — %d pages, %d chars", len(reader.pages), len(text))
        return text
    if suffix in {".docx", ".doc"}:
        doc = docx.Document(str(file_path))
        text = "\n".join(p.text for p in doc.paragraphs if p.text.strip()).strip()
        logger.debug("DOCX extracted — %d chars", len(text))
        return text
    raise ValueError(f"Unsupported resume format: {suffix}. Please upload a PDF or DOCX.")


def parse_resume_to_profile(file_path: Path) -> tuple[CandidateProfile, str]:
    """Parse resume file into a structured CandidateProfile and return (profile, raw_text)."""
    logger.info("Parsing resume: %s", file_path.name)
    t0 = time.monotonic()

    raw_text = extract_text_from_resume(file_path)
    if not raw_text:
        raise ValueError("Could not extract any readable text from the uploaded resume.")

    if has_llm_key():
        logger.info("Using LLM parser for resume (%d chars)", len(raw_text))
        data = _parse_with_llm(raw_text)
        parser_used = "LLM"
    else:
        logger.warning("No LLM key — falling back to heuristic parser")
        data = _parse_with_heuristics(raw_text)
        parser_used = "heuristic"

    profile = CandidateProfile(
        full_name=data.get("full_name", "") or "Candidate",
        email=data.get("email", ""),
        phone=data.get("phone", ""),
        total_experience_years=float(data.get("total_experience_years", 0.0) or 0.0),
        target_roles=data.get("target_roles") or ["AIML Engineer", "AI/GenAI Engineer", "SDE"],
        skills=data.get("skills") or [],
        highlights=data.get("highlights") or [],
        notice_period=data.get("notice_period") or "Immediate Joiner",
        summary=data.get("summary", ""),
        resume_filename=file_path.name,
        resume_path=str(file_path),
    )

    elapsed = time.monotonic() - t0
    logger.info(
        "Resume parsed in %.2fs using %s — name=%s, exp=%.1f yrs, roles=%s, skills=%d",
        elapsed, parser_used,
        profile.full_name,
        profile.total_experience_years,
        profile.target_roles,
        len(profile.skills),
    )
    return profile, raw_text


def _parse_with_llm(raw_text: str) -> Dict[str, Any]:
    """Use configured LLM to extract structured candidate profile JSON."""
    prompt = f"""
You are a technical recruiter and resume parser.
Extract the candidate's details from the resume text below into a JSON object with these exact keys:
- "full_name": string
- "email": string
- "phone": string
- "total_experience_years": number (e.g., 2.5; use 0 if fresher/intern only)
- "target_roles": array of matching roles from ["AIML Engineer", "AI/GenAI Engineer", "SDE"] based on their background
- "skills": array of top 10-15 technical skills (languages, ML/GenAI frameworks, cloud, backend)
- "highlights": array of 2-3 concise bullet strings summarizing strongest projects or work impact
- "notice_period": string (default "Immediate Joiner" unless explicitly stated otherwise)
- "summary": 2-sentence professional summary tailored to AIML / GenAI / SDE roles

Resume Text:
\"\"\"
{raw_text[:12000]}
\"\"\"
"""
    logger.debug("Sending resume to LLM (%d chars of raw text)", len(raw_text))
    result = generate_json(prompt)
    logger.debug("LLM resume parse result — keys=%s", list(result.keys()))
    return result


def _parse_with_heuristics(raw_text: str) -> Dict[str, Any]:
    """Fallback regex/keyword parser when no LLM API key is configured."""
    logger.debug("Running heuristic resume parser")
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    full_name = lines[0][:60] if lines else "Candidate"

    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", raw_text)
    phone_match = re.search(r"(\+?\d[\d\s\-()]{8,15}\d)", raw_text)
    exp_match = re.search(r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)", raw_text, re.I)

    known_skills = [
        "Python", "PyTorch", "TensorFlow", "LangChain", "LangGraph", "RAG",
        "LLM", "GenAI", "FastAPI", "React", "Next.js", "Docker", "AWS",
        "GCP", "SQL", "Machine Learning", "Deep Learning", "NLP", "Java", "C++"
    ]
    lower_text = raw_text.lower()
    skills = [s for s in known_skills if s.lower() in lower_text]

    result = {
        "full_name": full_name,
        "email": email_match.group(0) if email_match else "",
        "phone": phone_match.group(1).strip() if phone_match else "",
        "total_experience_years": float(exp_match.group(1)) if exp_match else 0.0,
        "target_roles": ["AIML Engineer", "AI/GenAI Engineer", "SDE"],
        "skills": skills,
        "highlights": [],
        "notice_period": "Immediate Joiner",
        "summary": "Parsed using offline heuristics. Add an LLM API key in .env for deeper extraction.",
    }
    logger.debug("Heuristic parse result — name=%s, skills=%d", result["full_name"], len(skills))
    return result
