"""SQLite database initialization and connection helpers for multi-user mode."""

import sqlite3
from contextlib import contextmanager
from typing import Iterator

from app.config import settings


def _table_has_column(conn: sqlite3.Connection, table: str, column: str) -> bool:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return any(r["name"] == column for r in rows)


def _table_exists(conn: sqlite3.Connection, table: str) -> bool:
    row = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?", (table,)
    ).fetchone()
    return row is not None


def init_db() -> None:
    """Create multi-user tables (backing up legacy single-user tables if present)."""
    with get_db() as conn:
        # If upgrading from single-user dev DB, back up old tables once so new schema has user_id
        for legacy_table in ("send_logs", "hr_leads", "candidate_profiles"):
            if _table_exists(conn, legacy_table) and not _table_has_column(
                conn, legacy_table, "user_id"
            ):
                backup_name = f"{legacy_table}_v1_backup"
                if _table_exists(conn, backup_name):
                    conn.execute(f"DROP TABLE {legacy_table}")
                else:
                    conn.execute(f"ALTER TABLE {legacy_table} RENAME TO {backup_name}")

        # Migrate existing `users` table to add new columns if they are absent
        if _table_exists(conn, "users"):
            for col, definition in [
                ("template_subject", "TEXT NOT NULL DEFAULT ''"),
                ("template_body", "TEXT NOT NULL DEFAULT ''"),
                ("outreach_mode", "TEXT NOT NULL DEFAULT 'template'"),
                ("queue_limit", "INTEGER NOT NULL DEFAULT 40"),
                ("llm_delay_seconds", "INTEGER NOT NULL DEFAULT 60"),
                ("custom_note", "TEXT NOT NULL DEFAULT ''"),
            ]:
                if not _table_has_column(conn, "users", col):
                    conn.execute(f"ALTER TABLE users ADD COLUMN {col} {definition}")

        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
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
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS candidate_profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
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
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS hr_leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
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
                UNIQUE(user_id, email),
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS send_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                lead_id INTEGER NOT NULL,
                recipient_email TEXT NOT NULL,
                subject TEXT NOT NULL,
                dry_run INTEGER NOT NULL DEFAULT 1,
                status TEXT NOT NULL,
                detail TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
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
