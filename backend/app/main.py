"""FastAPI application entry point (pure REST API backend)."""

import json
import logging
import os
import time
from contextlib import asynccontextmanager
from typing import List

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.logging_config import setup_logging
from app.routers import auth, campaigns, leads, resume, template

logger = logging.getLogger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize logging and database on startup; log shutdown on exit."""
    setup_logging(level="DEBUG")
    logger.info("Initialising database …")
    init_db()
    logger.info("Database ready. Routers mounted. Server is live.")
    yield
    logger.info("Server shutting down. Goodbye.")


def _get_cors_origins() -> List[str]:
    """Read CORS_ORIGINS from env directly — bypasses pydantic-settings JSON parsing.
    Accepts: JSON array, comma-separated string, or empty (falls back to localhost).
    """
    _default = ["http://localhost:5173", "http://127.0.0.1:5173"]
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    if not raw:
        return _default
    # Try JSON array: ["https://app.vercel.app","http://localhost:5173"]
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(o).rstrip("/") for o in parsed if o] or _default
    except json.JSONDecodeError:
        pass
    # Comma-separated: https://app.vercel.app,http://localhost:5173
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()] or _default


app = FastAPI(
    title="HR Outreach Mail Agent API",
    description="REST API for Resume Parsing, HR Lead Ingestion (Sheets/CSV), and Personalized Outreach.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def _request_logger(request: Request, call_next):
    """Log every incoming HTTP request and its response status."""
    response = await call_next(request)
    logger.info(
        "%-6s %-45s → %s",
        request.method,
        request.url.path,
        response.status_code,
    )
    return response


app.include_router(auth.router)
app.include_router(resume.router)
app.include_router(leads.router)
app.include_router(campaigns.router)
app.include_router(template.router)


@app.get("/")
@app.head("/")
def root():
    """Root probe endpoint."""
    return {"service": "reachio-backend", "status": "ok"}


@app.get("/health")
def health_check():
    """
    Comprehensive health check — reports DB connectivity, LLM config,
    SMTP config, and CORS origins currently active.
    Returns HTTP 200 when healthy, HTTP 503 if the DB is unreachable.
    """
    from app.database import get_db

    start = time.monotonic()

    # ── Database check ────────────────────────────────────────────────────────
    db_status = "ok"
    db_error: str | None = None
    try:
        with get_db() as conn:
            conn.execute("SELECT 1")
    except Exception as exc:
        db_status = "error"
        db_error = str(exc)

    db_latency_ms = round((time.monotonic() - start) * 1000, 1)

    # ── LLM config check (key present, not connecting) ────────────────────────
    llm_ok = bool(
        settings.deepinfra_api_key
        if settings.llm_provider == "deepinfra"
        else settings.openai_api_key
    )

    # ── SMTP config check (creds present, not connecting) ─────────────────────
    smtp_ok = bool(settings.smtp_user and settings.smtp_password)

    # ── Active CORS origins ───────────────────────────────────────────────────
    active_cors = _get_cors_origins()

    healthy = db_status == "ok"

    payload = {
        "status": "ok" if healthy else "degraded",
        "version": "2.0.0",
        "checks": {
            "database": {
                "status": db_status,
                "latency_ms": db_latency_ms,
                **({"error": db_error} if db_error else {}),
            },
            "llm": {
                "provider": settings.llm_provider,
                "model": settings.llm_model,
                "key_present": llm_ok,
            },
            "smtp": {
                "host": settings.smtp_host,
                "user": settings.smtp_user or "(not set)",
                "configured": smtp_ok,
            },
        },
        "config": {
            "dry_run": settings.dry_run,
            "daily_send_limit": settings.daily_send_limit,
            "cors_origins": active_cors,
        },
    }

    logger.info("Health check → %s  (db latency %s ms)", payload["status"], db_latency_ms)

    if not healthy:
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=503, content=payload)

    return payload
