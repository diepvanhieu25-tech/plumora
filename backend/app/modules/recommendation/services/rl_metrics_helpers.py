"""Shared ZPD Outcome, Delayed Transfer & Online RL Data Quality Gate helpers."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models import (
    AttemptRecordModel,
    ModelRegistryModel,
    RlExperienceBufferModel,
)
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.events.internal_client import (
    assessment_service_url,
    fetch_zpd_attempts_internal,
)


def _compute_zpd_and_transfer(
    db: Session,
    *,
    domain_slug: str | None = None,
    user_id: uuid.UUID | None = None,
) -> tuple[dict[str, Any], float | None]:
    """Read real AttemptRecord outcomes & 1-click Pilot ZPD feedback scoped by domain/user."""
    zpd_self = {"just_right": 0, "too_hard": 0, "too_easy": 0}
    zpd_outcome = {"just_right": 0, "too_hard": 0, "too_easy": 0}
    transfer_scores: list[float] = []
    domain_concept_slugs: set[str] | None = None
    if domain_slug:
        topo = get_content_catalog_port(db).get_domain_topology(domain_slug)
        if topo is not None and topo.nodes:
            domain_concept_slugs = {n.concept_slug for n in topo.nodes}

    rows_data: list[dict[str, Any]] | None = None
    if assessment_service_url():
        rows_data = fetch_zpd_attempts_internal(
            concept_slugs=sorted(domain_concept_slugs) if domain_concept_slugs else None,
            user_id=user_id,
            limit=500,
        )

    if rows_data is None:
        try:
            stmt = select(AttemptRecordModel)
            if domain_concept_slugs:
                stmt = stmt.where(AttemptRecordModel.concept_slug.in_(domain_concept_slugs))
            if user_id is not None:
                stmt = stmt.where(AttemptRecordModel.user_id == user_id)
            attempts = db.scalars(
                stmt.order_by(desc(AttemptRecordModel.created_at)).limit(500)
            ).all()
            rows_data = [
                {
                    "step_score": float(a.step_score),
                    "zpd_feedback": a.zpd_feedback,
                    "attempt_type": a.attempt_type,
                    "passed": bool(a.passed),
                }
                for a in attempts
            ]
        except SQLAlchemyError:
            db.rollback()
            rows_data = fetch_zpd_attempts_internal(
                concept_slugs=sorted(domain_concept_slugs) if domain_concept_slugs else None,
                user_id=user_id,
                limit=500,
            ) or []

    for a in rows_data or ():
        fb = a.get("zpd_feedback")
        if isinstance(fb, str) and fb in zpd_self:
            zpd_self[fb] += 1
        score = float(a.get("step_score", 0.0))
        if 0.55 <= score <= 0.90:
            zpd_outcome["just_right"] += 1
        elif score < 0.55:
            zpd_outcome["too_hard"] += 1
        else:
            zpd_outcome["too_easy"] += 1
        if a.get("attempt_type") in ("spaced_review", "transfer_review", "depth_probe"):
            transfer_scores.append(1.0 if a.get("passed") else 0.0)

    total_self = sum(zpd_self.values())
    total_out = sum(zpd_outcome.values())
    zpd_dist = {
        "from_outcomes": {
            **zpd_outcome,
            "total": total_out,
            "zpd_hit_rate": round(zpd_outcome["just_right"] / max(1, total_out), 4) if total_out else 0.0,
        },
        "from_pilot_feedback": {
            **zpd_self,
            "total": total_self,
            "just_right_rate": round(zpd_self["just_right"] / max(1, total_self), 4) if total_self else 0.0,
        },
    }
    delayed_transfer = (
        round(sum(transfer_scores) / len(transfer_scores), 4) if transfer_scores else None
    )
    return zpd_dist, delayed_transfer


def _compute_training_data_quality_gate(
    db: Session,
    active_model: ModelRegistryModel | None,
) -> dict[str, Any]:
    """Evaluate Training Data Quality Gate for Safe Micro-batch Online RL (D-46, D-47)."""
    rows = db.scalars(
        select(RlExperienceBufferModel)
        .where(RlExperienceBufferModel.cohort_type.notin_(["demo", "legacy_archive"]))
        .order_by(desc(RlExperienceBufferModel.created_at))
        .limit(500)
    ).all()
    excluded_demo = int(
        db.scalar(
            select(func.count())
            .select_from(RlExperienceBufferModel)
            .where(RlExperienceBufferModel.cohort_type.in_(["demo", "legacy_archive"]))
        )
        or 0
    )
    by_graph_version: dict[str, int] = {}
    valid_behavior_prob = 0
    pilot_samples = 0
    non_trivial_state_change = 0

    for r in rows:
        gv_key = f"{r.domain_slug}@v{r.graph_version}"
        by_graph_version[gv_key] = by_graph_version.get(gv_key, 0) + 1
        if float(r.behavior_prob) > 0.0:
            valid_behavior_prob += 1
        if r.cohort_type == "pilot":
            pilot_samples += 1
        if r.obs_before_json != r.obs_after_json:
            non_trivial_state_change += 1

    total = int(
        db.scalar(
            select(func.count())
            .select_from(RlExperienceBufferModel)
            .where(RlExperienceBufferModel.cohort_type.notin_(["demo", "legacy_archive"]))
        )
        or 0
    )
    sample_len = len(rows)
    max_single_gv_count = max(by_graph_version.values()) if by_graph_version else 0
    retrain_recommended = bool(active_model.retrain_recommended) if active_model is not None else False
    ready_for_online_rl = max_single_gv_count >= 16 and not retrain_recommended

    return {
        "total_buffer_samples": total,
        "excluded_demo_samples": excluded_demo,
        "pilot_samples": pilot_samples,
        "by_graph_version": by_graph_version,
        "max_homogeneous_batch": max_single_gv_count,
        "min_pilot_batch_size": 16,
        "behavior_prob_valid_rate": round(valid_behavior_prob / max(1, sample_len), 4) if sample_len else 1.0,
        "non_trivial_transition_rate": round(non_trivial_state_change / max(1, sample_len), 4) if sample_len else 1.0,
        "retrain_recommended": retrain_recommended,
        "status": (
            "RETRAIN_RECOMMENDED"
            if retrain_recommended
            else ("READY" if ready_for_online_rl else "COLLECTING_SAMPLES")
        ),
    }
