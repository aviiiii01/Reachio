"""SQLite database initialization and connection helpers."""

import sqlite3
from contextlib import contextmanager
from typing import Iterator

from app.config import settings


def init_db() -> None:
    """Create required tables if they do not already exist."""
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS candidate_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                total_experience_years REAL NOT NULL DEFAULT 0.0,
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

            CREATE TABLE IF NOT EXISTS hr_leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                hr_name TEXT NOT NULL DEFAULT '',
                company_name TEXT NOT NULL DEFAULT '',
                email TEXT NOT NULL UNIQUE,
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
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS send_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lead_id INTEGER NOT NULL,
                recipient_email TEXT NOT NULL,
                subject TEXT NOT NULL,
                dry_run INTEGER NOT NULL DEFAULT 1,
                status TEXT NOT NULL,
                detail TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (lead_id) REFERENCES hr_leads (id) ON DELETE CASCADE
            );
            """
        )


@contextmanager
def get_db() -> Iterator[sqlite3.Connection]:
    """Yield a SQLite connection with row_factory enabled and auto-commit."""
    conn = sqlite3.connect(settings.database_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
