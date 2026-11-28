"""AI-powered email template generator based on the user's parsed resume profile."""

import logging
import time
from typing import Dict

from app.agents.email_agent import DEFAULT_TEMPLATE_BODY, DEFAULT_TEMPLATE_SUBJECT
from app.agents.llm_client import generate_json, has_llm_key
from app.models import CandidateProfile

logger = logging.getLogger("template_agent")


def generate_best_template(
    profile: CandidateProfile,
    user_instruction: str = "",
) -> Dict[str, str]:
    """
    Use LLM to craft the best personalised email subject + body for the candidate.

    Returns a dict with keys ``subject`` and ``body``.
    Falls back to the static defaults when no LLM key is configured.
    """
    if not has_llm_key():
        logger.warning("No LLM key configured — returning default template")
        return {"subject": DEFAULT_TEMPLATE_SUBJECT, "body": DEFAULT_TEMPLATE_BODY}

    roles = ", ".join(profile.target_roles) if profile.target_roles else "Software Engineer"
    skills_top = ", ".join(profile.skills[:10]) if profile.skills else "various technologies"
    highlights = "\n".join(f"  - {h}" for h in profile.highlights[:3]) if profile.highlights else "  - N/A"
    exp = profile.total_experience_years
    exp_str = (
        "Fresher / 0–1 year" if exp < 1
        else f"{exp:.1f} years" if exp < 2
        else f"{int(exp)} years"
    )

    logger.info(
        "Generating AI template for candidate=%s, exp=%s, roles=%s, has_user_instruction=%s",
        profile.full_name, exp_str, roles, bool(user_instruction.strip()),
    )

    custom_section = ""
    if user_instruction.strip():
        custom_section = f"""
USER CUSTOM INSTRUCTIONS (prioritize these directions carefully while still obeying all placeholder & plain-text rules below):
{user_instruction.strip()}
"""

    prompt = f"""You are an elite technical career coach who has helped engineers land interviews at top startups and product companies through high-reply cold emails to HR and Talent Acquisition leads.

CANDIDATE PROFILE (ground every claim strictly in this data — never invent metrics, companies, degrees, or projects):
- Name: {profile.full_name}
- Target Roles: {roles}
- Experience: {exp_str}
- Top Skills: {skills_top}
- Notice Period: {profile.notice_period}
- Resume Highlights:
{highlights}
- Summary: {profile.summary[:600] if profile.summary else 'N/A'}
{custom_section}
SITUATION:
The candidate does NOT know whether the company has an open position. This is a cold inquiry to an HR / Talent Acquisition contact asking whether there are current or upcoming openings in the candidate's domain, and asking to be kept on file if there are none. It is NOT a job application for a specific listing, so never reference a job ID, job posting, or "the opening".

YOUR TASK:
Write a reusable cold-outreach email **subject** and **body** template. It will be sent as a plain-text email, so it must read like a sharp, confident, polite human wrote it: concise, specific, respectful of the recruiter's time, and easy to skim on a phone. After reading it, the HR should clearly understand (1) who the candidate is, (2) what domain and skills they bring, (3) one or two pieces of real proof, and (4) exactly how to reach them with minimal effort.

DYNAMIC PLACEHOLDER CONTRACT (critical — the app replaces these via Python `str.format_map`):
1. Use ONLY these exact lowercase placeholders (do NOT invent others like {{role}}, {{company}}, {{name}}, {{years}}, {{linkedin}}):
   {{hr_name}}, {{company_name}}, {{full_name}}, {{experience}}, {{roles}}, {{skills}}, {{notice_period}}, {{email}}, {{phone}}
2. Never hardcode an HR's name or a company name; always use {{hr_name}} and {{company_name}}.
3. Write placeholders so they are 100% grammatical with their runtime values:
   - {{roles}} renders as slash-separated titles (e.g. "AIML Engineer / AI/GenAI Engineer / SDE"). Always pair it with plural/neutral phrasing like "{{roles}} roles" or "{{roles}} opportunities". NEVER write "a {{roles}}" or "an {{roles}}".
   - {{experience}} renders as either "<N>+ years" (e.g. "2+ years") or "strong project". Write "with {{experience}} experience" or "bringing {{experience}} background". NEVER write "{{experience}} of years".
   - {{notice_period}} renders as e.g. "Immediate Joiner" or "30 Days". Write "Availability: {{notice_period}}" or "({{notice_period}})". NEVER write "I am an {{notice_period}}".
4. Do not mention anything about the company that the candidate profile does not support (no invented products, news, or "I admire your work on X"). The only company reference allowed is {{company_name}} itself.
5. Do not repeat the same skills twice: if {{skills}} appears in the intro, the proof bullets must focus on what was built and its impact, not re-list the stack.

STRUCTURE (110–150 words in the body):
1. **Subject (under 70 characters)**: clear that this is an inquiry and scannable in a crowded inbox. {{roles}} can be long at runtime, so keep the rest of the subject short. Good patterns:
   - "Inquiry: {{roles}} opportunities at {{company_name}}"
   - "{{company_name}} | {{roles}} — {{experience}} ({{notice_period}})"
2. **Greeting**: "Hi {{hr_name}},"
3. **Who I am + why I'm writing (2 short sentences)**: Introduce {{full_name}}'s domain, with {{experience}} experience in {{skills}}, and ask whether {{company_name}} has current or upcoming {{roles}} openings.
4. **About me / proof (2–3 bullets using "- ")**: Pick the strongest real items from the Resume Highlights and Summary: a project, internship or achievement with its result. One line each. Mention the domain focus clearly, but only facts present in the profile.
5. **Make it easy to reply (2–3 short sentences)**:
   - Say the resume is attached and availability is {{notice_period}}.
   - Ask one easy question, e.g. whether they can point to the right team, or spare 10 minutes this week for a quick call.
   - Say that if there is nothing open right now, they can keep the profile on file for future openings.
6. **Sign-off** (exactly this format):
   Best regards,
   {{full_name}}
   {{email}} | {{phone}}

STRICTLY FORBIDDEN:
- NO markdown formatting (`**bold**`, `*italics*`, `# headings`). Plain text only.
- NO AI clichés or filler: "I hope this email finds you well", "I am writing to express my keen interest", "esteemed organization", "fast-paced environment", "hit the ground running", "passionate self-starter", "synergy", "thrilled to apply", "please find attached my resume for your perusal", "Dear Sir/Madam".
- NO walls of text: max 2–3 lines per paragraph, separated by \\n\\n.
- NO begging or over-apologizing tone ("sorry to bother you"). Stay confident and polite.

Before answering, silently verify: (a) every placeholder is spelled exactly right and no extra ones were added, (b) grammar works for both freshers and experienced candidates, (c) body is 110–150 words, (d) no invented facts, (e) zero clichés, (f) the email ends with a clear, easy way for HR to respond.

Return ONLY a valid JSON object with exactly two string keys:
{{
  "subject": "<subject template>",
  "body": "<body template>"
}}"""

    t0 = time.monotonic()
    try:
        result = generate_json(prompt)
        subject = str(result.get("subject", DEFAULT_TEMPLATE_SUBJECT)).strip()
        body = str(result.get("body", DEFAULT_TEMPLATE_BODY)).strip()
        if not subject or not body:
            raise ValueError("Empty response from LLM")
        elapsed = time.monotonic() - t0
        logger.info(
            "AI template generated in %.2fs — subject='%s…'",
            elapsed, subject[:60],
        )
        return {"subject": subject, "body": body}
    except Exception as exc:
        logger.warning(
            "AI template generation failed (%.2fs): %s — using default template",
            time.monotonic() - t0, exc, exc_info=True,
        )
        return {"subject": DEFAULT_TEMPLATE_SUBJECT, "body": DEFAULT_TEMPLATE_BODY}
