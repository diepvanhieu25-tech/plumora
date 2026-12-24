"""FastAPI application entrypoint and infrastructure health probe for Plumora."""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager, suppress
from pathlib import Path

import redis
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.db.models import SessionLocal, engine
from app.db.redis_pool import get_redis_client
from app.modules.assessment.router_v2 import router as assessment_v2_router
from app.modules.auth.router import admin_users_router
from app.modules.auth.router import router as auth_router
from app.modules.content import init_db_and_seed
from app.modules.content.router_expert import router as expert_v2_router
from app.modules.content.router_v2 import router as content_kg_router
from app.modules.recommendation.router_admin import router as admin_v2_router
from app.modules.recommendation.router_v2 import router as recommendation_v2_router
from app.modules.recommendation.services.backoffice_notifications import (
    router as backoffice_notifications_router,
)
from app.shared.events.outbox import run_outbox_relay_and_consume_once

_DB_INITIALIZED = False


def ensure_db_initialized() -> None:
    """Idempotently initialize PostgreSQL tables and seed data once per process."""
    global _DB_INITIALIZED
    if not _DB_INITIALIZED:
        init_db_and_seed()
        _DB_INITIALIZED = True


async def _outbox_background_worker() -> None:
    """Periodically relay outbox events to Redis Streams and consume CompetencyUpdatedEvent."""
    log = logging.getLogger(__name__)
    while True:
        try:
            with SessionLocal() as db:
                run_outbox_relay_and_consume_once(db)
        except Exception as exc:  # noqa: BLE001
            log.warning("Outbox worker iteration failed: %s", exc)
        await asyncio.sleep(2.0)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize PostgreSQL schema, seed data, and run background outbox/stream worker."""
    ensure_db_initialized()
    worker_task = asyncio.create_task(_outbox_background_worker())
    try:
        yield
    finally:
        worker_task.cancel()
        with suppress(asyncio.CancelledError):
            await worker_task


_IS_PROD = settings.app_env.strip().lower() == "production"
_CORS_ORIGINS = (
    [settings.frontend_origin.strip()]
    if _IS_PROD
    else list(dict.fromkeys([settings.frontend_origin.strip(), "http://localhost:5173"]))
)

app = FastAPI(
    title="Plumora API",
    version="2.0.0",
    description="Adaptive Multi-Domain Learning Path & 5-Depth Assessment Platform using GNN-PPO",
    lifespan=lifespan,
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-Token", "Idempotency-Key"],
)

app.include_router(auth_router)
app.include_router(admin_users_router)
app.include_router(content_kg_router)
app.include_router(assessment_v2_router)
app.include_router(recommendation_v2_router)
app.include_router(expert_v2_router)
app.include_router(admin_v2_router)
app.include_router(backoffice_notifications_router)


@app.middleware("http")
async def security_headers_middleware(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Attach mandatory security headers to every HTTP response."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path in ("/docs", "/docs/oauth2-redirect", "/redoc"):
        # TODO(security): Self-host Swagger UI bundle to eliminate cdn.jsdelivr.net & unsafe-inline on /docs.
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "img-src 'self' data: https://fastapi.tiangolo.com; "
            "frame-ancestors 'self'; object-src 'none'"
        )
    else:
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; frame-ancestors 'self'; object-src 'none'"
        )
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cache-Control"] = "no-store"
    return response


def _check_postgres() -> str:
    """Verify live PostgreSQL SSoT connection via shared engine pool."""
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return "up"


def _check_redis() -> str:
    """Verify live Redis State Cache connection via shared pool."""
    client: redis.Redis = get_redis_client(
        settings.redis_url,
        decode_responses=True,
        socket_timeout=0.5,
    )
    try:
        if client.ping():
            return "up"
        return "down"
    except redis.RedisError:
        return "down"


def _resolve_repo_path(raw_path: str) -> Path:
    """Resolve a path directly or relative to the repository root."""
    candidate = Path(raw_path)
    if candidate.exists():
        return candidate
    repo_root = Path(__file__).resolve().parents[2]
    return repo_root / raw_path


def _check_rl_checkpoint() -> dict[str, bool | str | None]:
    """Verify RL checkpoint existence and SHA-256 integrity if present."""
    ckpt_path = _resolve_repo_path(settings.rl_checkpoint_path)
    manifest_path = _resolve_repo_path(settings.rl_manifest_path)
    if not ckpt_path.exists() or not manifest_path.exists():
        return {"loaded": False, "sha256_verified": False, "sha256": None}
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        expected_sha = str(manifest.get("checkpoint_sha256", ""))
        actual_sha = hashlib.sha256(ckpt_path.read_bytes()).hexdigest()
        verified = bool(expected_sha) and (actual_sha == expected_sha)
        return {
            "loaded": verified,
            "sha256_verified": verified,
            "sha256": actual_sha if verified else None,
        }
    except (OSError, ValueError, KeyError):
        return {"loaded": False, "sha256_verified": False, "sha256": None}


@app.get("/api/v1/health")
def get_health() -> JSONResponse:
    """Health check endpoint verifying PostgreSQL SSoT, Redis Cache, and RL Checkpoint."""
    try:
        pg_status = _check_postgres()
    except (SQLAlchemyError, OSError):
        return JSONResponse(
            status_code=503,
            content={
                "error_code": "DATABASE_UNAVAILABLE",
                "message": "PostgreSQL Single Source of Truth is unavailable.",
                "details": {"postgres": "down"},
            },
        )

    redis_status = _check_redis()
    rl_status = _check_rl_checkpoint()
    overall = "ok" if (pg_status == "up" and redis_status == "up") else "degraded"
    return JSONResponse(
        status_code=200,
        content={
            "status": overall,
            "postgres": pg_status,
            "redis": redis_status,
            "rl_checkpoint": rl_status,
        },
    )
