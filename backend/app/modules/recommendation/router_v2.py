"""FastAPI router for /api/v2/recommendations (GNN-PPO + PolicyGuardrail)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.dependencies import CurrentUser, DbSession, require_internal_service
from app.modules.assessment.schemas_v2 import V2RecommendationRequest, V2RecommendationResponse
from app.modules.recommendation.models import ModelRegistryModel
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
