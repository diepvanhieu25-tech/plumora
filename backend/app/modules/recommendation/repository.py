"""Data access repository for the Recommendation & Online RL bounded context (schema: rec_ai_svc)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.modules.recommendation.models import (
    ModelRegistryModel,
    RecommendationLogModel,
    RlExperienceBufferModel,
)


class RecommendationRepository:
    """SQLAlchemy repository for recommendation_logs, rl_experience_buffer & model_registry."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_active_model(self) -> ModelRegistryModel | None:
        return self.db.scalars(
            select(ModelRegistryModel)
            .where(ModelRegistryModel.is_active.is_(True))
            .order_by(ModelRegistryModel.activated_at.desc(), ModelRegistryModel.created_at.desc())
            .limit(1)
        ).first()

    def list_models(self, limit: int = 50) -> list[ModelRegistryModel]:
        return list(
            self.db.scalars(
                select(ModelRegistryModel)
                .order_by(ModelRegistryModel.created_at.desc())
                .limit(max(1, min(limit, 200)))
            ).all()
        )

    def count_experience_buffer(self) -> int:
        return int(
            self.db.scalar(
                select(func.count())
                .select_from(RlExperienceBufferModel)
                .where(RlExperienceBufferModel.cohort_type.notin_(["demo", "qa_internal", "legacy_archive"]))
            )
            or 0
        )

    def list_recent_recommendation_logs(
        self,
        *,
        domain_slug: str | None = None,
        user_id: uuid.UUID | None = None,
        limit: int = 1000,
    ) -> list[RecommendationLogModel]:
        stmt = select(RecommendationLogModel)
        if domain_slug:
            stmt = stmt.where(RecommendationLogModel.domain_slug == domain_slug)
        if user_id is not None:
            stmt = stmt.where(RecommendationLogModel.user_id == user_id)
        return list(
            self.db.scalars(
                stmt.order_by(RecommendationLogModel.created_at.desc()).limit(limit)
            ).all()
        )


def persist_competency_experience_in_tx(
    db: Session,
    event_id: uuid.UUID,
    payload: dict[str, Any],
) -> None:
    """Populate all RlExperienceBufferModel metadata & match pending RecommendationLogModel (AC-V10-04)."""
    uid_val = uuid.UUID(str(payload["user_id"]))
    dom_val = str(payload["domain_slug"])
    c_val = str(payload["concept_slug"])
    mode_val = str(payload["action_mode"])

    behavior_prob = 1.0
    try:
        with db.begin_nested():
            # AC-V11.9-ADHERENCE-01..03: Match pending recommendations across both the completed
            # sub-cluster and cross-domain "se_adaptive"; resolve once and supersede remaining stale rows.
            candidate_domains = list({dom_val, "se_adaptive"})
            pending_rows = list(
                db.scalars(
                    select(RecommendationLogModel)
                    .where(
                        RecommendationLogModel.user_id == uid_val,
                        RecommendationLogModel.domain_slug.in_(candidate_domains),
                        RecommendationLogModel.outcome_status == "pending",
                    )
                    .order_by(RecommendationLogModel.created_at.desc())
                ).all()
            )
            if pending_rows:
                now_utc = datetime.now(UTC)
                matching_rec = next(
                    (
                        r
                        for r in pending_rows
                        if r.recommended_concept_slug == c_val
                        and r.recommended_mode == mode_val
                    ),
                    None,
                )
                target_rec = matching_rec if matching_rec is not None else pending_rows[0]
                matched = matching_rec is not None
                target_rec.outcome_status = "followed" if matched else "overridden"
                target_rec.resolved_at = now_utc
                for other in pending_rows:
                    if other.id != target_rec.id:
                        other.outcome_status = "superseded"
                        other.resolved_at = now_utc
                rec_prob = float(getattr(target_rec, "behavior_prob", 1.0) or 1.0)
                if matched:
                    behavior_prob = round(max(1e-6, min(1.0, rec_prob)), 6)
                else:
                    behavior_prob = round(max(0.05, min(0.95, 1.0 - rec_prob)), 6)
    except SQLAlchemyError:
        pass

    if "behavior_prob" in payload and isinstance(payload["behavior_prob"], (int, float)):
        behavior_prob = round(max(1e-6, min(1.0, float(payload["behavior_prob"]))), 6)

    obs_before = payload.get("obs_before", {})
    raw_node_order = payload.get("node_order") or (
        obs_before.get("node_order", []) if isinstance(obs_before, dict) else []
    )
    raw_has_lab = payload.get("has_lab_mask")
    if raw_has_lab is None and isinstance(obs_before, dict) and isinstance(obs_before.get("nodes"), list):
        raw_has_lab = [bool(n.get("has_lab", True)) for n in obs_before["nodes"] if isinstance(n, dict)]

    db.add(
        RlExperienceBufferModel(
            id=uuid.uuid4(),
            event_id=event_id,
            user_id=uid_val,
            domain_slug=dom_val,
            concept_slug=c_val,
            action_mode=mode_val,
            reward=float(payload["reward"]),
            graph_version=max(1, int(payload.get("graph_version") or 1)),
            content_version=max(1, int(payload.get("content_version") or 1)),
            behavior_prob=behavior_prob,
            goal_mastered=bool(payload.get("goal_mastered", False)),
            cohort_type=str(payload.get("cohort_type") or "standard")[:16],
            node_order_json=[str(x) for x in (raw_node_order or [])],
            adj_snapshot_json=dict(payload.get("adj_snapshot") or {}),
            has_lab_mask_json=[bool(x) for x in (raw_has_lab or [])],
            obs_before_json=obs_before,
            obs_after_json=payload.get("obs_after", {}),
        )
    )
