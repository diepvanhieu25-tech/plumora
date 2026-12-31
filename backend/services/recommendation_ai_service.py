"""recommendation-ai-service (Port 8004, schema: rec_ai_svc)."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI

from app.core.config import settings
from app.db.models import SessionLocal
from app.modules.recommendation.router_admin import router as admin_v2_router
from app.modules.recommendation.router_v2 import router as recommendation_v2_router
from app.modules.recommendation.services.backoffice_notifications import (
    router as backoffice_notifications_router,
)
from app.shared.events.outbox import (
    consume_competency_stream_once,
    consume_domain_events_stream_once,
)
from services._runtime import register_common_middleware_and_handlers, register_health_routes

logger = logging.getLogger(__name__)


def _consume_once_sync() -> None:
    with SessionLocal() as db:
        consume_competency_stream_once(db)
        consume_domain_events_stream_once(db, consumer_group="rec_ai_domain_cg")


async def _rec_ai_stream_consumer_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(_consume_once_sync)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Recommendation stream consumer iteration failed: %s", exc)
        await asyncio.sleep(0.5)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    try:
        with SessionLocal() as db:
            from app.modules.recommendation.services.model_registry import (
                _ensure_prod_model_seeded,
            )

            _ensure_prod_model_seeded(db)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Startup prod model seed skipped: %s", exc)
    task = asyncio.create_task(_rec_ai_stream_consumer_loop())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


_IS_PROD = settings.app_env.strip().lower() == "production"
app = FastAPI(
    title="Plumora recommendation-ai-service",
    version="2.0.0",
    lifespan=lifespan,
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)
register_common_middleware_and_handlers(app, service_name="recommendation-ai-service")
register_health_routes(
    app,
    service_name="recommendation-ai-service",
    schema_name="rec_ai_svc",
    check_rl_checkpoint=True,
)
app.include_router(recommendation_v2_router)
app.include_router(admin_v2_router)
app.include_router(backoffice_notifications_router)
