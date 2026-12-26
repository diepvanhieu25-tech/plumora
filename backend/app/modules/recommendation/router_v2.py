"""FastAPI router for /api/v2/recommendations (GNN-PPO + PolicyGuardrail)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

import redis
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update

from app.core.config import settings
from app.db.models import BackOfficeNotificationModel
from app.db.redis_pool import get_redis_client
from app.dependencies import CurrentUser, DbSession, require_internal_service
from app.modules.assessment.schemas_v2 import V2RecommendationRequest, V2RecommendationResponse
from app.modules.recommendation.models import (
    LlmUsageLogModel,
    ModelRegistryModel,
    RecommendationLogModel,
    RlExperienceBufferModel,
)
from app.modules.recommendation.service_v2 import recommend_gnn_ppo_v2

router = APIRouter(prefix="/api/v2", tags=["recommendation_v2"])


@router.post("/recommendations", response_model=V2RecommendationResponse)
def post_v2_recommendations(
    payload: V2RecommendationRequest,
    user: CurrentUser,
    db: DbSession,
    preview: bool = Query(default=False),
) -> V2RecommendationResponse:
    """Return GNN-PPO + Policy Guardrail (concept_slug, learning_mode) recommendation."""
    is_preview = bool(payload.preview or preview)
    return recommend_gnn_ppo_v2(db, user.id, payload.domain_slug, record_log=not is_preview)


class RetrainFlagRequest(BaseModel):
    """Internal request to set or auto-clear active model retrain_recommended flag."""

    retrain_recommended: bool = True
    domain_slug: str | None = None
    graph_version: int | None = None
    unmasked_validity_rate: float | None = None
    masked_violation_rate: float | None = None
    completion_rate: float | None = None
    reason: str | None = None
    force: bool = False


@router.get("/internal/active-model", dependencies=[Depends(require_internal_service)])
def get_active_model_internal(db: DbSession) -> dict[str, Any]:
    """Return active RL checkpoint pointer & version tag for cross-service Shadow Check."""
    from app.modules.recommendation.services.model_registry import _ensure_prod_model_seeded

    _ensure_prod_model_seeded(db)
    active_model = db.scalars(
        select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
    ).first()
    if active_model is None:
        return {"active": False, "version_tag": None, "checkpoint_path": None, "checkpoint_sha256": None}
    return {
        "active": True,
        "version_tag": active_model.version_tag,
        "checkpoint_path": active_model.checkpoint_path,
        "checkpoint_sha256": active_model.checkpoint_sha256,
        "retrain_recommended": bool(active_model.retrain_recommended),
    }


@router.post("/internal/retrain-recommended", dependencies=[Depends(require_internal_service)])
def post_mark_retrain_recommended_internal(
    db: DbSession,
    payload: RetrainFlagRequest | None = None,
) -> dict[str, Any]:
    """Set or clear active model retrain_recommended flag from Shadow Topology Check."""
    req = payload or RetrainFlagRequest()
    active_model = db.scalars(
        select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
    ).first()
    if active_model is None:
        return {"flagged": False, "cleared": False, "version_tag": None}
    metrics = dict(active_model.eval_metrics_json or {})
    now_iso = datetime.now(UTC).isoformat()
    if req.retrain_recommended:
        active_model.retrain_recommended = True
        metrics["retrain_reason"] = {
            "domain_slug": req.domain_slug,
            "graph_version": req.graph_version,
            "unmasked_validity_rate": req.unmasked_validity_rate,
            "masked_violation_rate": req.masked_violation_rate,
            "completion_rate": req.completion_rate,
            "reason": req.reason or "Shadow Topology Check chưa đạt ngưỡng an toàn",
            "flagged_at": now_iso,
        }
        active_model.eval_metrics_json = metrics
        db.commit()
        return {"flagged": True, "cleared": False, "version_tag": active_model.version_tag}

    reason_obj = metrics.get("retrain_reason") if isinstance(metrics.get("retrain_reason"), dict) else None
    recorded_domain = reason_obj.get("domain_slug") if reason_obj else None
    can_clear = req.force or not recorded_domain or not req.domain_slug or recorded_domain == req.domain_slug
    if not can_clear:
        return {"flagged": True, "cleared": False, "version_tag": active_model.version_tag}

    active_model.retrain_recommended = False
    metrics.pop("retrain_reason", None)
    metrics["last_retrain_cleared_at"] = now_iso
    if req.domain_slug:
        metrics["last_retrain_cleared_domain"] = req.domain_slug
    active_model.eval_metrics_json = metrics
    now_dt = datetime.now(UTC)
    db.execute(
        update(BackOfficeNotificationModel)
        .where(
            BackOfficeNotificationModel.dedupe_key == "rl:retrain_recommended",
            BackOfficeNotificationModel.resolved_at.is_(None),
        )
        .values(resolved_at=now_dt, updated_at=now_dt)
    )
    db.commit()
    return {"flagged": False, "cleared": True, "version_tag": active_model.version_tag}


@router.post("/internal/users/{user_id}/purge", dependencies=[Depends(require_internal_service)])
def post_purge_recommendation_user_internal(user_id: uuid.UUID, db: DbSession) -> dict[str, Any]:
    """Internal endpoint purging rec_ai_svc logs/buffer & Redis features for a deleted user (D-66 P1)."""
    counts: dict[str, int] = {}
    with db.begin_nested():
        rec_tables: tuple[tuple[str, Any], ...] = (
            ("recommendation_logs", RecommendationLogModel),
            ("rl_experience_buffer", RlExperienceBufferModel),
        )
        for name, tbl in rec_tables:
            res = db.execute(delete(tbl).where(tbl.user_id == user_id))
            counts[name] = int(getattr(res, "rowcount", 0) or 0)
    db.commit()
    try:
        r_client = get_redis_client(settings.redis_url, decode_responses=True, socket_timeout=0.2)
        feat_keys = list(r_client.scan_iter(match=f"plumora:features:{user_id}:*", count=100))
        if feat_keys:
            r_client.delete(*feat_keys)
    except (redis.RedisError, OSError):
        pass
    return {"purged": True, "counts": counts}


class SyncCohortRequest(BaseModel):
    """Internal request to backfill rl_experience_buffer.cohort_type."""

    cohort_type: str = Field(pattern="^(pilot|standard|demo|qa_internal)$")


@router.post("/internal/users/{user_id}/sync-cohort", dependencies=[Depends(require_internal_service)])
def post_sync_user_cohort_internal(
    user_id: uuid.UUID,
    payload: SyncCohortRequest,
    db: DbSession,
) -> dict[str, int]:
    """Backfill rl_experience_buffer.cohort_type for a learner whose cohort changed."""
    res = db.execute(
        update(RlExperienceBufferModel)
        .where(RlExperienceBufferModel.user_id == user_id)
        .values(cohort_type=payload.cohort_type)
    )
    db.commit()
    return {"updated_rows": int(getattr(res, "rowcount", 0) or 0)}


class LlmUsageInternalRequest(BaseModel):
    """Internal telemetry payload forwarded from isolated services lacking rec_ai_svc write access."""

    caller_feature: str = Field(min_length=1, max_length=48)
    model_name: str = Field(min_length=1, max_length=64)
    status: str = Field(min_length=1, max_length=24)
    latency_ms: int = Field(ge=0)
    tokens_total: int = Field(ge=0)
    error_summary: str | None = Field(default=None, max_length=240)


@router.post("/internal/llm-usage", dependencies=[Depends(require_internal_service)])
def post_record_llm_usage_internal(
    payload: LlmUsageInternalRequest,
    db: DbSession,
) -> dict[str, bool]:
    """Persist SharedLlmGatewayAdapter telemetry into rec_ai_svc.llm_usage_logs."""
    db.add(
        LlmUsageLogModel(
            caller_feature=payload.caller_feature[:48],
            model_name=payload.model_name[:64],
            status=payload.status[:24],
            latency_ms=payload.latency_ms,
            tokens_total=payload.tokens_total,
            error_summary=payload.error_summary[:240] if payload.error_summary else None,
        )
    )
    db.commit()
    return {"recorded": True}
