"""FastAPI application entry point (pure REST API backend)."""

import logging
from contextlib import asynccontextmanager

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


app = FastAPI(
    title="HR Outreach Mail Agent API",
    description="REST API for Resume Parsing, HR Lead Ingestion (Sheets/CSV), and Personalized Outreach.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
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


@app.get("/health")
def health_check():
    """Health check endpoint."""
    logger.debug("Health check called")
    return {
        "status": "ok",
        "dry_run": settings.dry_run,
        "llm_provider": settings.llm_provider,
    }
