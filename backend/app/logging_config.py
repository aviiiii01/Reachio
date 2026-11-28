"""
Centralized logging configuration for the HR Outreach Mail Agent backend.

Format (console):
  2026-11-28 14:35:01  INFO     auth          | [user=12] Logged in successfully
  2026-11-28 14:35:02  WARNING  mail_service  | [user=12] SMTP connection dropped — reconnecting
  2026-11-28 14:35:03  ERROR    queue_service | [user=12] Send failed for hr@company.com: timeout

Log levels:
  DEBUG   – detailed internal state (SQL, LLM prompts)
  INFO    – every significant user action (login, upload, send, queue events)
  WARNING – recoverable issues (retries, skips, fallbacks)
  ERROR   – failures that the user should know about
"""

import logging
import sys
from pathlib import Path

# ── File output path ──────────────────────────────────────────────────────────
LOG_DIR = Path(__file__).parent.parent / "logs"
LOG_DIR.mkdir(exist_ok=True)
LOG_FILE = LOG_DIR / "mail_agent.log"

# ── Formatter ─────────────────────────────────────────────────────────────────
_FMT = "%(asctime)s  %(levelname)-8s %(name)-18s | %(message)s"
_DATE_FMT = "%Y-%m-%d %H:%M:%S"


def setup_logging(level: str = "INFO") -> None:
    """
    Call once at application startup (from main.py lifespan).

    Installs:
      • A coloured StreamHandler to stdout (dev-friendly terminal output)
      • A rotating FileHandler → backend/logs/mail_agent.log
    """
    root = logging.getLogger()
    if root.handlers:
        # Already configured — don't add duplicate handlers on hot-reload
        return

    numeric_level = getattr(logging, level.upper(), logging.INFO)
    root.setLevel(numeric_level)

    formatter = logging.Formatter(_FMT, datefmt=_DATE_FMT)

    # ── Console handler ───────────────────────────────────────────────────────
    console = logging.StreamHandler(sys.stdout)
    console.setLevel(numeric_level)
    console.setFormatter(_ColouredFormatter(_FMT, datefmt=_DATE_FMT))
    root.addHandler(console)

    # ── File handler (plain, no colour codes) ─────────────────────────────────
    try:
        from logging.handlers import RotatingFileHandler
        file_handler = RotatingFileHandler(
            LOG_FILE,
            maxBytes=5 * 1024 * 1024,   # 5 MB per file
            backupCount=5,               # keep last 5 rotated files
            encoding="utf-8",
        )
        file_handler.setLevel(numeric_level)
        file_handler.setFormatter(formatter)
        root.addHandler(file_handler)
    except Exception as exc:
        root.warning("Could not open log file %s: %s", LOG_FILE, exc)

    # Silence noisy third-party loggers
    for noisy in ("httpx", "httpcore", "urllib3", "charset_normalizer", "multipart"):
        logging.getLogger(noisy).setLevel(logging.WARNING)

    root.info("=" * 60)
    root.info("Mail Agent backend starting — log level: %s", level.upper())
    root.info("Log file: %s", LOG_FILE)
    root.info("=" * 60)


# ── ANSI colour codes for terminal ────────────────────────────────────────────
_COLOURS = {
    "DEBUG":    "\033[36m",   # cyan
    "INFO":     "\033[32m",   # green
    "WARNING":  "\033[33m",   # yellow
    "ERROR":    "\033[31m",   # red
    "CRITICAL": "\033[35m",   # magenta
}
_RESET = "\033[0m"


class _ColouredFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        colour = _COLOURS.get(record.levelname, "")
        record.levelname = f"{colour}{record.levelname}{_RESET}"
        return super().format(record)
