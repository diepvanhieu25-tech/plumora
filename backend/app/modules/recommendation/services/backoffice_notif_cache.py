"""Redis cache & sync throttle helpers for Back-Office notifications."""

from __future__ import annotations

import json
import logging
from typing import Any

from sqlalchemy.orm import Session

from app.shared.events.internal_client import (
    _get_current_kg_epoch,
    fetch_cms_readiness_gaps_internal,
)

logger = logging.getLogger(__name__)

BO_CMS_GAPS_TTL_S = 60
BO_NOTIF_SYNC_TTL_S = 20
BO_NOTIF_SYNC_KEY = "plumora:bo:notif_sync_ts"


def invalidate_backoffice_notif_sync_throttle() -> None:
    """Force the next GET /backoffice/notifications to re-evaluate live alerts immediately."""
    try:
        from app.db.redis_pool import get_redis_client

        client = get_redis_client(decode_responses=True, socket_timeout=0.25)
        client.delete(BO_NOTIF_SYNC_KEY)
    except Exception as exc:  # noqa: BLE001
        logger.debug("BO notif throttle invalidation skipped: %s", exc)


def fetch_cms_readiness_gaps_cached(
    db: Session,
    *,
    fetcher: Any = None,
    use_cache: bool = True,
) -> list[dict[str, Any]] | None:
    """Cache cross-service CMS readiness gaps keyed by plumora:kg:epoch (60s TTL)."""
    run_fetch = fetcher if fetcher is not None else fetch_cms_readiness_gaps_internal
    bind = db.get_bind() if hasattr(db, "get_bind") else None
    is_pg = use_cache and bind is not None and bind.dialect.name == "postgresql"
    epoch = _get_current_kg_epoch() if is_pg else None
    cache_key = f"plumora:bo:cms_readiness_gaps:{epoch}" if epoch is not None else None
    if cache_key is not None:
        try:
            from app.db.redis_pool import get_redis_client

            client = get_redis_client(decode_responses=True, socket_timeout=0.25)
            raw = client.get(cache_key)
            if isinstance(raw, str):
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    return parsed
        except Exception as exc:  # noqa: BLE001
            logger.debug("BO CMS readiness cache read skipped: %s", exc)

    gaps = run_fetch(db)
    if gaps is not None and cache_key is not None:
        try:
            from app.db.redis_pool import get_redis_client

            client = get_redis_client(decode_responses=True, socket_timeout=0.25)
            client.set(cache_key, json.dumps(gaps), ex=BO_CMS_GAPS_TTL_S)
        except Exception as exc:  # noqa: BLE001
            logger.debug("BO CMS readiness cache write skipped: %s", exc)
    return gaps


def should_run_notif_sync(db: Session, *, force_sync: bool) -> bool:
    """Allow full DB notification sync once per 20s window on PostgreSQL GET requests."""
    if force_sync:
        return True
    bind = db.get_bind() if hasattr(db, "get_bind") else None
    if bind is None or bind.dialect.name != "postgresql":
        return True
    try:
        from app.db.redis_pool import get_redis_client

        client = get_redis_client(decode_responses=True, socket_timeout=0.25)
        return bool(client.set(BO_NOTIF_SYNC_KEY, "1", nx=True, ex=BO_NOTIF_SYNC_TTL_S))
    except Exception:  # noqa: BLE001
        return True
