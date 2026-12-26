"""Internal REST client helpers with keep-alive pool, Redis epoch sync & X-Service-Token (F06, R3-01, REM-03)."""

from __future__ import annotations

import logging
import os
import time
import uuid
from typing import Any

import httpx
import redis

from app.core.config import settings
from app.db.redis_pool import get_redis_client
from app.modules.auth.security import create_internal_service_token

logger = logging.getLogger(__name__)

_HTTP_CLIENT = httpx.Client(
    timeout=3.0,
    limits=httpx.Limits(max_connections=100, max_keepalive_connections=50),
)
_BUNDLE_CACHE: dict[str, tuple[float, int, dict[str, Any]]] = {}
_BUNDLE_TTL_S = 30.0
_SVC_TOKEN_CACHE: tuple[float, str] | None = None

_COHORTS_CACHE: tuple[float, dict[str, str]] | None = None
_COHORTS_TTL_S = 30.0
_DOMAINS_CACHE: tuple[float, int, list[str]] | None = None
_DOMAINS_TTL_S = 30.0
KG_EPOCH_REDIS_KEY = "plumora:kg:epoch"


def invalidate_cohorts_cache() -> None:
    """Clear in-memory auth cohort cache immediately after RBAC/cohort updates."""
    global _COHORTS_CACHE
    _COHORTS_CACHE = None


def _get_service_token() -> str:
    global _SVC_TOKEN_CACHE
    now = time.monotonic()
    if _SVC_TOKEN_CACHE is not None and (now - _SVC_TOKEN_CACHE[0]) < 60.0:
        return _SVC_TOKEN_CACHE[1]
    tok = create_internal_service_token("plumora-internal")
    _SVC_TOKEN_CACHE = (now, tok)
    return tok


def content_service_url() -> str:
    return os.environ.get("CONTENT_SERVICE_URL", "").strip().rstrip("/")


def assessment_service_url() -> str:
    return os.environ.get("ASSESSMENT_SERVICE_URL", "").strip().rstrip("/")


def recommendation_service_url() -> str:
    return os.environ.get("RECOMMENDATION_SERVICE_URL", "").strip().rstrip("/")


def auth_service_url() -> str:
    return os.environ.get("AUTH_SERVICE_URL", "").strip().rstrip("/")


def _get_current_kg_epoch() -> int | None:
    try:
        client = get_redis_client(settings.redis_url, decode_responses=True, socket_timeout=0.15)
        raw = client.get(KG_EPOCH_REDIS_KEY)
        return int(raw) if raw is not None else 0
    except (redis.RedisError, OSError, ValueError):
        return None


def bump_kg_cache_epoch(domain_slugs: list[str] | None = None) -> None:
    """Atomically increment Redis KG epoch & delete plumora:kg:* keys for cross-worker cache invalidation."""
    invalidate_bundle_cache(None)
    try:
        client = get_redis_client(settings.redis_url, decode_responses=True, socket_timeout=0.25)
        client.incr(KG_EPOCH_REDIS_KEY)
        if domain_slugs:
            for d_slug in set(domain_slugs) | {"se_adaptive"}:
                client.delete(f"plumora:kg:{d_slug}")
        else:
            keys_to_del = [
                str(k)
                for k in client.scan_iter(match="plumora:kg:*", count=100)
                if str(k) != KG_EPOCH_REDIS_KEY
            ]
            if keys_to_del:
                client.delete(*keys_to_del)
    except (redis.RedisError, OSError) as exc:
        logger.warning("Failed to bump Redis KG cache epoch: %s", exc)


def _get_json(url: str) -> dict[str, Any] | None:
    try:
        token = _get_service_token()
        resp = _HTTP_CLIENT.get(url, headers={"X-Service-Token": token})
        if resp.status_code == 200:
            return dict(resp.json())
    except (httpx.HTTPError, ValueError):
        return None
    return None


def _post_json(url: str, payload: dict[str, Any] | None = None) -> dict[str, Any] | None:
    try:
        token = _get_service_token()
        resp = _HTTP_CLIENT.post(
            url,
            json=payload or {},
            headers={"X-Service-Token": token},
        )
        if resp.status_code == 200:
            return dict(resp.json())
    except (httpx.HTTPError, ValueError):
        return None
    return None


def fetch_domain_bundle_internal(domain_slug: str) -> dict[str, Any] | None:
    base = content_service_url()
    if not base:
        return None
    now = time.monotonic()
    epoch = _get_current_kg_epoch()
    cached = _BUNDLE_CACHE.get(f"domain:{domain_slug}")
    if epoch is not None and cached is not None and cached[1] == epoch and (now - cached[0]) < _BUNDLE_TTL_S:
        return cached[2]
    data = _get_json(f"{base}/api/v2/internal/domains/{domain_slug}/bundle")
    if data is not None and epoch is not None:
        _BUNDLE_CACHE[f"domain:{domain_slug}"] = (now, epoch, data)
    return data


def fetch_concept_bundle_internal(concept_slug: str) -> dict[str, Any] | None:
    base = content_service_url()
    if not base:
        return None
    now = time.monotonic()
    epoch = _get_current_kg_epoch()
    cached = _BUNDLE_CACHE.get(f"concept:{concept_slug}")
    if epoch is not None and cached is not None and cached[1] == epoch and (now - cached[0]) < _BUNDLE_TTL_S:
        return cached[2]
    data = _get_json(f"{base}/api/v2/internal/concepts/{concept_slug}/bundle")
    if data is not None and epoch is not None:
        _BUNDLE_CACHE[f"concept:{concept_slug}"] = (now, epoch, data)
    return data


def invalidate_bundle_cache(domain_slug: str | None = None) -> None:
    """Invalidate in-memory bundle cache for a specific domain or all entries."""
    if domain_slug is None:
        _BUNDLE_CACHE.clear()
        return
    _BUNDLE_CACHE.pop(f"domain:{domain_slug}", None)
    _BUNDLE_CACHE.pop("domain:se_adaptive", None)
    for key in [k for k in _BUNDLE_CACHE if k.startswith("concept:")]:
        _BUNDLE_CACHE.pop(key, None)


def fetch_user_competencies_payload_internal(user_id: uuid.UUID) -> dict[str, Any] | None:
    """Fetch full internal competencies payload including state_version & completed_placement_domains."""
    base = assessment_service_url()
    if not base:
        return None
    return _get_json(f"{base}/api/v2/internal/users/{user_id}/competencies")


def count_blueprint_learners_internal(slug: str, db: Any = None) -> int | None:
    """Count distinct learners referencing a Goal Blueprint slug (None on upstream failure)."""
    base = assessment_service_url()
    if base:
        data = _get_json(f"{base}/api/v2/internal/blueprints/{slug}/learner-count")
        if isinstance(data, dict) and "active_learner_count" in data:
            return int(data["active_learner_count"])
        return None
    if db is not None:
        from sqlalchemy import func, select
        from sqlalchemy.exc import SQLAlchemyError

        from app.modules.assessment.models import UserLearningPathModel

        try:
            with db.begin_nested():
                cnt = db.scalar(
                    select(func.count(func.distinct(UserLearningPathModel.user_id))).where(
                        UserLearningPathModel.goal_blueprint_slug == slug
                    )
                )
                return int(cnt or 0)
        except SQLAlchemyError:
            return None
    return 0


def fetch_cohort_analytics_data_internal(concept_slugs: list[str]) -> dict[str, Any] | None:
    """Fetch competency and bottleneck session rows for Cohort Analytics from assessment-grader-service."""
    base = assessment_service_url()
    if not base:
        return None
    return _post_json(
        f"{base}/api/v2/internal/analytics/cohort",
        {"concept_slugs": concept_slugs},
    )


def fetch_user_cohorts_map_internal(db: Any = None) -> dict[str, str]:
    """Resolve {user_id_str: cohort_type} via 30s-cached Auth internal endpoint or local auth_svc SQL."""
    global _COHORTS_CACHE
    base = auth_service_url()
    if base:
        now = time.monotonic()
        if _COHORTS_CACHE is not None and (now - _COHORTS_CACHE[0]) < _COHORTS_TTL_S:
            return _COHORTS_CACHE[1]
        data = _get_json(f"{base}/api/v1/auth/internal/users")
        if isinstance(data, dict) and isinstance(data.get("users"), list):
            resolved = {
                str(u["id"]): str(u.get("cohort_type") or "standard")
                for u in data["users"]
                if isinstance(u, dict) and u.get("id")
            }
            _COHORTS_CACHE = (now, resolved)
            return resolved
        if _COHORTS_CACHE is not None:
            return _COHORTS_CACHE[1]
    if db is not None:
        from sqlalchemy import select
        from sqlalchemy.exc import SQLAlchemyError

        from app.modules.auth.models import UserModel

        try:
            with db.begin_nested():
                rows = db.execute(select(UserModel.id, UserModel.cohort_type)).all()
                return {str(uid): str(coh or "standard") for uid, coh in rows}
        except SQLAlchemyError:
            return {}
    return {}


def fetch_published_domains_internal(db: Any = None) -> list[str]:
    """Resolve published domain slugs via epoch-cached Content internal API or local content_svc SQL."""
    global _DOMAINS_CACHE
    base = content_service_url()
    if base:
        now = time.monotonic()
        epoch = _get_current_kg_epoch()
        if epoch is not None and _DOMAINS_CACHE is not None and _DOMAINS_CACHE[1] == epoch and (now - _DOMAINS_CACHE[0]) < _DOMAINS_TTL_S:
            return list(_DOMAINS_CACHE[2])
        data = _get_json(f"{base}/api/v2/internal/domains")
        if isinstance(data, dict) and isinstance(data.get("domains"), list):
            slugs = [str(s) for s in data["domains"] if s]
            if epoch is not None:
                _DOMAINS_CACHE = (now, epoch, slugs)
            return list(slugs)
    if db is not None:
        from sqlalchemy import select
        from sqlalchemy.exc import SQLAlchemyError

        from app.modules.content.models import DomainModel

        try:
            with db.begin_nested():
                rows = db.scalars(
                    select(DomainModel.slug)
                    .where(DomainModel.is_published.is_(True))
                    .order_by(DomainModel.slug)
                ).all()
                return [str(r) for r in rows]
        except SQLAlchemyError:
            return []
    return []


def fetch_zpd_attempts_internal(
    *,
    concept_slugs: list[str] | None = None,
    user_id: uuid.UUID | None = None,
    limit: int = 500,
) -> list[dict[str, Any]] | None:
    """Fetch recent AttemptRecord summaries from assessment-grader-service for cross-schema ZPD stats."""
    base = assessment_service_url()
    if not base:
        return None
    payload: dict[str, Any] = {"limit": max(1, min(int(limit), 500))}
    if concept_slugs is not None:
        payload["concept_slugs"] = concept_slugs
    if user_id is not None:
        payload["user_id"] = str(user_id)
    data = _post_json(f"{base}/api/v2/internal/analytics/zpd-attempts", payload)
    if isinstance(data, dict) and isinstance(data.get("attempts"), list):
        return [dict(a) for a in data["attempts"] if isinstance(a, dict)]
    return None


def fetch_cms_readiness_gaps_internal(db: Any = None) -> list[dict[str, Any]] | None:
    """Fetch CMS incomplete-concept gaps across domains via Content internal API or local DB (None on failure)."""
    base = content_service_url()
    if base:
        data = _get_json(f"{base}/api/v2/internal/readiness-summary")
        if isinstance(data, dict) and isinstance(data.get("gaps"), list):
            return [dict(x) for x in data["gaps"]]
        return None
    if db is not None:
        from sqlalchemy.exc import SQLAlchemyError

        try:
            with db.begin_nested():
                from app.modules.content.services.domain_graph import list_expert_domains
                from app.modules.content.services.readiness_gate import get_domain_readiness

                gaps: list[dict[str, Any]] = []
                for d in list_expert_domains(db).get("domains", []):
                    d_slug = str(d["slug"])
                    r = get_domain_readiness(db, d_slug)
                    for item in r.get("matrix", []):
                        missing = list(item.get("missing") or [])
                        if not item.get("is_ready") and missing:
                            gaps.append(
                                {
                                    "domain_slug": d_slug,
                                    "concept_slug": str(item["concept_slug"]),
                                    "title": str(item["title"]),
                                    "missing_items": missing,
                                    "lifecycle_status": str(item.get("lifecycle_status", "draft")),
                                }
                            )
                return gaps
        except SQLAlchemyError:
            return None
    return []


def purge_user_cross_schema_data_internal(
    user_id: uuid.UUID,
    db: Any = None,
) -> dict[str, int]:
    """Purge all assess_svc and rec_ai_svc user rows via internal APIs or local DB fallback."""
    counts: dict[str, int] = {}

    assess_base = assessment_service_url()
    if assess_base:
        data = _post_json(f"{assess_base}/api/v2/internal/users/{user_id}/purge")
        if data is None or not data.get("purged"):
            raise RuntimeError("Failed to purge assessment-grader-service user data.")
        counts.update({str(k): int(v) for k, v in dict(data.get("counts") or {}).items()})
    elif db is not None:
        from sqlalchemy import delete

        from app.modules.assessment.models import (
            AssessmentSessionModel,
            AttemptRecordModel,
            LearnerDiscoveryProfileModel,
            UserLearningPathModel,
            UserNodeCompetencyModel,
            UserNotificationModel,
        )

        with db.begin_nested():
            assess_tables: tuple[tuple[str, Any], ...] = (
                ("attempt_records", AttemptRecordModel),
                ("assessment_sessions", AssessmentSessionModel),
                ("user_node_competency", UserNodeCompetencyModel),
                ("user_learning_paths", UserLearningPathModel),
                ("learner_discovery_profiles", LearnerDiscoveryProfileModel),
                ("user_notifications", UserNotificationModel),
            )
            for name, assess_mdl in assess_tables:
                res = db.execute(delete(assess_mdl).where(assess_mdl.user_id == user_id))
                counts[name] = int(getattr(res, "rowcount", 0) or 0)

    rec_base = recommendation_service_url()
    if rec_base:
        data = _post_json(f"{rec_base}/api/v2/internal/users/{user_id}/purge")
        if data is None or not data.get("purged"):
            raise RuntimeError("Failed to purge recommendation-ai-service user data.")
        counts.update({str(k): int(v) for k, v in dict(data.get("counts") or {}).items()})
    elif db is not None:
        from sqlalchemy import delete

        from app.modules.recommendation.models import (
            RecommendationLogModel,
            RlExperienceBufferModel,
        )

        with db.begin_nested():
            rec_tables: tuple[tuple[str, Any], ...] = (
                ("recommendation_logs", RecommendationLogModel),
                ("rl_experience_buffer", RlExperienceBufferModel),
            )
            for name, rec_mdl in rec_tables:
                res = db.execute(delete(rec_mdl).where(rec_mdl.user_id == user_id))
                counts[name] = int(getattr(res, "rowcount", 0) or 0)

    return counts


def sync_user_cohort_internal(
    user_id: uuid.UUID,
    cohort_type: str,
    db: Any = None,
) -> int | None:
    """Backfill rl_experience_buffer.cohort_type when Admin updates a user's cohort (None on failure)."""
    rec_base = recommendation_service_url()
    if rec_base:
        data = _post_json(
            f"{rec_base}/api/v2/internal/users/{user_id}/sync-cohort",
            {"cohort_type": cohort_type},
        )
        return int(data.get("updated_rows", 0)) if isinstance(data, dict) else None
    if db is not None:
        from sqlalchemy import update
        from sqlalchemy.exc import SQLAlchemyError

        from app.modules.recommendation.models import RlExperienceBufferModel

        try:
            res = db.execute(
                update(RlExperienceBufferModel)
                .where(RlExperienceBufferModel.user_id == user_id)
                .values(cohort_type=cohort_type)
            )
            db.commit()
            return int(getattr(res, "rowcount", 0) or 0)
        except SQLAlchemyError:
            db.rollback()
            return None
    return 0


def record_llm_usage_internal(
    *,
    caller_feature: str,
    model_name: str,
    status: str,
    latency_ms: int,
    tokens_total: int,
    error_summary: str | None = None,
) -> bool:
    """Best-effort internal HTTP forwarder for rec_ai_svc.llm_usage_logs (1.5s timeout)."""
    rec_base = recommendation_service_url()
    if not rec_base:
        return False
    try:
        token = _get_service_token()
        payload: dict[str, Any] = {
            "caller_feature": caller_feature[:48],
            "model_name": model_name[:64],
            "status": status[:24],
            "latency_ms": max(0, int(latency_ms)),
            "tokens_total": max(0, int(tokens_total)),
        }
        if error_summary:
            payload["error_summary"] = str(error_summary)[:240]
        resp = _HTTP_CLIENT.post(
            f"{rec_base}/api/v2/internal/llm-usage",
            json=payload,
            headers={"X-Service-Token": token},
            timeout=1.5,
        )
        if resp.status_code != 200:
            logger.warning(
                "Internal LLM usage forward rejected (%s): HTTP %s",
                caller_feature,
                resp.status_code,
            )
            return False
        return True
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Internal LLM usage forward failed (%s): %s", caller_feature, exc)
        return False
