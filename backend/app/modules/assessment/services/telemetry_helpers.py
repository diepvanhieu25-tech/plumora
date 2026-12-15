"""Behavioral telemetry, Implicit DAG Review, Playbook Micro-Check & SE Radar helpers (D-43..D-45)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from plumora_rl.domain import EbbinghausMemoryModel
from sqlalchemy.orm import Session

from app.db.models import UserNodeCompetencyModel
from app.shared.contracts.dtos import ConceptNodeDTO, DomainTopologyDTO, UserNodeCompetencyDTO
from app.shared.contracts.se_adaptive_catalog import (
    compute_user_cluster_and_fatigue as compute_user_cluster_and_fatigue,
)


def apply_zpd_feedback_telemetry(
    comp: UserNodeCompetencyModel,
    zpd_feedback: str,
    *,
    now: datetime | None = None,
) -> None:
    """Fold learner self-reported ZPD difficulty into competency hint/confidence telemetry."""
    ref_now = now or datetime.now(UTC)
    if zpd_feedback == "too_hard":
        comp.hint_usage_rate = round(min(1.0, max(float(comp.hint_usage_rate), 0.35) + 0.15), 4)
        comp.confidence = round(max(0.35, float(comp.confidence) - 0.05), 4)
    elif zpd_feedback == "too_easy":
        comp.confidence = round(min(0.98, float(comp.confidence) + 0.05), 4)
        comp.hint_usage_rate = round(max(0.0, float(comp.hint_usage_rate) - 0.10), 4)
    elif zpd_feedback == "just_right":
        comp.confidence = round(min(0.95, max(float(comp.confidence), 0.70)), 4)
    comp.updated_at = ref_now


def update_node_behavioral_telemetry(
    comp: UserNodeCompetencyModel,
    *,
    passed: bool,
    retention: float,
    latency_ms: int = 0,
    hint_count: int = 0,
    now: datetime | None = None,
) -> None:
    """Update fail_streak, hint_usage_rate, avg_latency_ms & effective_mastery = depth * retention."""
    _ = now
    if passed:
        comp.fail_streak = 0
    else:
        comp.fail_streak = min(10, int(comp.fail_streak) + 1)

    if latency_ms > 0:
        prev_lat = int(comp.avg_latency_ms)
        comp.avg_latency_ms = latency_ms if prev_lat <= 0 else int(0.6 * prev_lat + 0.4 * latency_ms)

    hint_signal = min(1.0, float(max(0, hint_count)) / 3.0)
    prev_hint = float(comp.hint_usage_rate)
    comp.hint_usage_rate = round(
        hint_signal if prev_hint <= 0.0 else (0.7 * prev_hint + 0.3 * hint_signal),
        4,
    )
    comp.effective_mastery = round(
        max(0.0, min(1.0, float(comp.depth_level_norm) * float(retention))),
        4,
    )


def apply_implicit_dag_review(
    db: Session,
    user_id: uuid.UUID,
    node: ConceptNodeDTO | None,
    *,
    now: datetime | None = None,
) -> list[str]:
    """Grant partial Ebbinghaus retention credit to prerequisite nodes when a higher node is passed (D-43)."""
    if node is None:
        return []
    weights = dict(node.implicit_review_weights_json or {})
    if not weights and node.prerequisites:
        weights = {p: 0.35 for p in node.prerequisites}
    if not weights:
        return []

    ref_now = now or datetime.now(UTC)
    refreshed: list[str] = []
    for prereq_slug, raw_w in weights.items():
        w = max(0.0, min(1.0, float(raw_w)))
        if w <= 0.0:
            continue
        p_comp = db.get(UserNodeCompetencyModel, (user_id, prereq_slug))
        if p_comp is None or p_comp.depth_level_norm < EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
            continue
        if p_comp.last_practiced_at is not None:
            elapsed = EbbinghausMemoryModel.compute_elapsed_days(p_comp.last_practiced_at, 0.0, now=ref_now)
            # Pull last_practiced_at forward proportionally to implicit review weight
            new_elapsed = max(0.0, elapsed * (1.0 - w))
            p_comp.last_practiced_at = ref_now - timedelta(days=new_elapsed)
        else:
            p_comp.last_practiced_at = ref_now
        p_comp.stability_s = min(
            EbbinghausMemoryModel.MAX_STABILITY_DAYS,
            round(float(p_comp.stability_s) * (1.0 + 0.12 * w), 4),
        )
        new_ret = EbbinghausMemoryModel.compute_retention(
            EbbinghausMemoryModel.compute_elapsed_days(p_comp.last_practiced_at, 0.0, now=ref_now),
            p_comp.stability_s,
        )
        p_comp.effective_mastery = round(float(p_comp.depth_level_norm) * new_ret, 4)
        p_comp.updated_at = ref_now
        refreshed.append(prereq_slug)
    return refreshed


def compute_se_competency_radar(
    topo: DomainTopologyDTO,
    comp_map: dict[str, UserNodeCompetencyDTO],
) -> dict[str, float]:
    """Compute per-SDLC-cluster average competency (0..1) for the SE Competency Radar chart."""
    buckets: dict[str, list[float]] = {}
    for n in topo.nodes:
        cluster = n.sdlc_cluster or topo.domain_slug
        c = comp_map.get(n.concept_slug)
        val = float(c.depth_level_norm) if c is not None else 0.0
        buckets.setdefault(cluster, []).append(val)
    return {
        cluster: round(sum(vals) / max(1, len(vals)), 4)
        for cluster, vals in sorted(buckets.items())
    }
