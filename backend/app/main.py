"""FastAPI application entry point (pure REST API backend)."""

import json
import logging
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


def _parse_cors_origins(raw: str) -> List[str]:
    """Parse cors_origins string — JSON array or comma-separated."""
    _default = ["http://localhost:5173", "http://127.0.0.1:5173"]
    raw = (raw or "").strip()
    if not raw:
        return _default
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return parsed or _default
    except json.JSONDecodeError:
        pass
    return [o.strip() for o in raw.split(",") if o.strip()] or _default


app = FastAPI(
    title="HR Outreach Mail Agent API",
    description="REST API for Resume Parsing, HR Lead Ingestion (Sheets/CSV), and Personalized Outreach.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_parse_cors_origins(settings.cors_origins),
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
    """Health check endpoint."""
    logger.debug("Health check called")
    return {
        "status": "ok",
        "dry_run": settings.dry_run,
        "llm_provider": settings.llm_provider,
    }
