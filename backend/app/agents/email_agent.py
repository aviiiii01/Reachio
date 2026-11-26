"""Email Drafting Agent: supports both General Template ({hr_name}, {company_name}) and AI Personalized modes."""

from typing import Dict, Optional

from app.agents.llm_client import generate_json, has_llm_key
from app.models import CandidateProfile, HRLead

DEFAULT_TEMPLATE_SUBJECT = (
    "{notice_period} | {roles} ({experience}) — Opportunities at {company_name}"
)

DEFAULT_TEMPLATE_BODY = """Hi {hr_name},

I hope you are doing well.

I am {full_name}, reaching out to explore {roles} opportunities at {company_name}. I have {experience} of hands-on experience in {skills}, and I am currently an {notice_period}.

I have attached my resume for your review. I would appreciate it if you could let me know of any suitable openings at {company_name} or a good time to connect.

Looking forward to your response.

Best regards,
{full_name}
{email}
{phone}"""


class _SafeDict(dict):
    def __missing__(self, key: str) -> str:
        return "{" + key + "}"


def draft_outreach_email(
    lead: HRLead,
    profile: CandidateProfile,
    custom_note: str = "",
    mode: str = "ai",
    template_subject: Optional[str] = None,
    template_body: Optional[str] = None,
) -> Dict[str, str]:
    """Generate a subject and email body using either the general template or LLM."""
    if mode == "template" or not has_llm_key():
        return _draft_with_template(
            lead, profile, custom_note, template_subject, template_body
        )
    return _draft_with_llm(lead, profile, custom_note)


def _draft_with_llm(
    lead: HRLead, profile: CandidateProfile, custom_note: str
) -> Dict[str, str]:
    """Use the configured LLM to draft a concise, personalized outreach email."""
    roles_str = ", ".join(profile.target_roles) or "AIML Engineer, AI/GenAI Engineer, SDE"
    skills_str = ", ".join(profile.skills[:10])
    highlights_str = "\n".join(f"- {h}" for h in profile.highlights[:3])
    exp_str = (
        f"{profile.total_experience_years:g}+ years"
        if profile.total_experience_years > 0
        else "Fresher / Early-Career"
    )

    prompt = f"""
You are an expert career coach helping a software & AI engineer write a cold outreach email to an HR/recruiter.
Write a concise, polite, high-converting email (150-200 words max) asking for job opportunities.

Candidate Details:
- Name: {profile.full_name}
- Experience: {exp_str}
- Target Roles: {roles_str}
- Availability: {profile.notice_period}
- Key Skills: {skills_str}
- Highlights:
{highlights_str or "- Strong hands-on experience building production AI/ML and software systems."}
- Summary: {profile.summary}

HR / Company Details:
- HR Name: {lead.hr_name}
- Company Name: {lead.company_name}
- Company Type: {lead.company_type or "IT Services / Product Company"}
- Extra User Note: {custom_note or "None"}

Requirements:
1. Address the HR by name ("Hi {lead.hr_name},").
2. Clearly state the candidate's experience ({exp_str}), target roles ({roles_str}), and that they are an {profile.notice_period}.
3. Mention 2-3 relevant skills/highlights naturally without sounding robotic.
4. Explicitly state that their resume is attached for review.
5. End with a polite call-to-action asking for a response or any suitable openings at {lead.company_name}.
6. Sign off with the candidate's name, email ({profile.email}), and phone ({profile.phone}).

Return JSON with exact keys:
- "subject": string
- "body": string (plain text with \\n line breaks)
"""
    result = generate_json(prompt)
    return {
        "subject": str(result.get("subject", "")).strip(),
        "body": str(result.get("body", "")).strip(),
    }


def _draft_with_template(
    lead: HRLead,
    profile: CandidateProfile,
    custom_note: str = "",
    template_subject: Optional[str] = None,
    template_body: Optional[str] = None,
) -> Dict[str, str]:
    """Render the general template using HR Name and Company Name directly from the HR lead."""
    roles_str = " / ".join(profile.target_roles) or "AIML Engineer / AI/GenAI Engineer / SDE"
    exp_str = (
        f"{profile.total_experience_years:g}+ years"
        if profile.total_experience_years > 0
        else "strong project"
    )
    skills_str = ", ".join(profile.skills[:8]) or "Python, Machine Learning, GenAI, Backend Engineering"

    values = _SafeDict(
        hr_name=lead.hr_name or "Hiring Team",
        company_name=lead.company_name or "your organization",
        full_name=profile.full_name or "Candidate",
        experience=exp_str,
        roles=roles_str,
        skills=skills_str,
        notice_period=profile.notice_period or "Immediate Joiner",
        email=profile.email or "",
        phone=profile.phone or "",
    )

    subj_tpl = (template_subject or "").strip() or DEFAULT_TEMPLATE_SUBJECT
    body_tpl = (template_body or "").strip() or DEFAULT_TEMPLATE_BODY

    subject = subj_tpl.format_map(values).strip()
    body = body_tpl.format_map(values).strip()

    if custom_note.strip():
        body = f"{body}\n\nNote: {custom_note.strip()}"

    return {"subject": subject, "body": body}
