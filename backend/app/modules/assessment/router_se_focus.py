"""Sub-router for SE Adaptive Phase 2 sticky focus cluster selection (D-83)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app.dependencies import CurrentUser, DbSession
from app.modules.assessment.schemas_v2 import SeFocusClusterRequest
from app.modules.assessment.services.learning_path import set_se_focus_cluster

router = APIRouter()


@router.patch("/learning-paths/se-focus-cluster")
def patch_se_focus_cluster(
    payload: SeFocusClusterRequest,
    user: CurrentUser,
    db: DbSession,
) -> dict[str, Any]:
    """Persist Phase 2 preferred focus cluster inside se_adaptive without leaving SE Toàn diện."""
    return set_se_focus_cluster(db, user.id, payload.cluster_slug)
