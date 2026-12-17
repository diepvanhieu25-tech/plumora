"""FastAPI router for /api/v2/recommendations (GNN-PPO + PolicyGuardrail)."""

from __future__ import annotations

import uuid
from typing import Any

import redis
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update

from app.core.config import settings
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
) -> V2RecommendationResponse:
    """Return GNN-PPO + Policy Guardrail (concept_slug, learning_mode) recommendation."""
    return recommend_gnn_ppo_v2(db, user.id, payload.domain_slug)


@router.post("/internal/retrain-recommended", dependencies=[Depends(require_internal_service)])
def post_mark_retrain_recommended_internal(db: DbSession) -> dict[str, Any]:
    """Internal endpoint for content-kg-service Shadow Check to flag active model for offline retrain."""
    active_model = db.scalars(
        select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
    ).first()
    if active_model is not None:
        active_model.retrain_recommended = True
        db.commit()
        return {"flagged": True, "version_tag": active_model.version_tag}
    return {"flagged": False, "version_tag": None}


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

    cohort_type: str = Field(pattern="^(pilot|standard|demo)$")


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
        )
    )
    db.commit()
    return {"recorded": True}
