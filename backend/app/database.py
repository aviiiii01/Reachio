"""PostgreSQL database initialization and connection helpers for multi-user mode."""

from contextlib import contextmanager
from typing import Iterator

import psycopg
from psycopg.rows import dict_row

from app.config import settings


def init_db() -> None:
    """Create multi-user PostgreSQL tables and run safe column migrations."""
    with get_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL DEFAULT '',
                sender_name TEXT NOT NULL DEFAULT '',
                smtp_user TEXT NOT NULL DEFAULT '',
                smtp_password_enc TEXT NOT NULL DEFAULT '',
                smtp_host TEXT NOT NULL DEFAULT 'smtp.gmail.com',
                smtp_port INTEGER NOT NULL DEFAULT 587,
                imap_host TEXT NOT NULL DEFAULT 'imap.gmail.com',
                imap_port INTEGER NOT NULL DEFAULT 993,
                template_subject TEXT NOT NULL DEFAULT '',
                template_body TEXT NOT NULL DEFAULT '',
                outreach_mode TEXT NOT NULL DEFAULT 'template',
                queue_limit INTEGER NOT NULL DEFAULT 40,
                llm_delay_seconds INTEGER NOT NULL DEFAULT 60,
                custom_note TEXT NOT NULL DEFAULT '',
                onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
        )

        # Ensure columns exist if `users` was created in an earlier version
        for col, definition in [
            ("template_subject", "TEXT NOT NULL DEFAULT ''"),
            ("template_body", "TEXT NOT NULL DEFAULT ''"),
            ("outreach_mode", "TEXT NOT NULL DEFAULT 'template'"),
            ("queue_limit", "INTEGER NOT NULL DEFAULT 40"),
            ("llm_delay_seconds", "INTEGER NOT NULL DEFAULT 60"),
            ("custom_note", "TEXT NOT NULL DEFAULT ''"),
            ("onboarding_completed", "BOOLEAN NOT NULL DEFAULT FALSE"),
        ]:
            conn.execute(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {col} {definition};")

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS candidate_profiles (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                full_name TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                total_experience_years DOUBLE PRECISION NOT NULL DEFAULT 0.0,
                target_roles TEXT NOT NULL DEFAULT '["AIML Engineer", "AI/GenAI Engineer", "SDE"]',
                skills_json TEXT NOT NULL DEFAULT '[]',
                highlights_json TEXT NOT NULL DEFAULT '[]',
                notice_period TEXT NOT NULL DEFAULT 'Immediate Joiner',
                summary TEXT NOT NULL DEFAULT '',
                resume_filename TEXT NOT NULL DEFAULT '',
                resume_path TEXT NOT NULL DEFAULT '',
                raw_text TEXT NOT NULL DEFAULT '',
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS hr_leads (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                hr_name TEXT NOT NULL DEFAULT '',
                company_name TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL,
                phone TEXT NOT NULL DEFAULT '',
                company_type TEXT NOT NULL DEFAULT '',
                source TEXT NOT NULL DEFAULT 'csv',
                sheet_row_index INTEGER,
                status TEXT NOT NULL DEFAULT 'Pending',
                draft_subject TEXT NOT NULL DEFAULT '',
                draft_body TEXT NOT NULL DEFAULT '',
                sent_at TIMESTAMP,
                replied_at TIMESTAMP,
                error_message TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id, email)
            );
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS send_logs (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                lead_id INTEGER NOT NULL REFERENCES hr_leads (id) ON DELETE CASCADE,
                recipient_email TEXT NOT NULL,
                subject TEXT NOT NULL,
                dry_run INTEGER NOT NULL DEFAULT 1,
                status TEXT NOT NULL,
                detail TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
        )


@contextmanager
def get_db() -> Iterator[psycopg.Connection]:
    """Yield a PostgreSQL connection with dict_row enabled and auto-commit."""
    conn = psycopg.connect(settings.database_url, row_factory=dict_row)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
