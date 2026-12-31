"""Single source of truth for Online RL experience buffer eligibility & readiness stats."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.db.models import ModelRegistryModel, RlExperienceBufferModel

EXCLUDED_ONLINE_RL_COHORTS: tuple[str, ...] = ("demo", "qa_internal", "legacy_archive", "unverified_cohort")
PILOT_BATCH_MIN_SAMPLES = 16
STANDARD_BATCH_SAMPLES = 128


def filter_latest_version_buffer_rows(
    rows: list[RlExperienceBufferModel],
) -> tuple[list[RlExperienceBufferModel], dict[str, tuple[int, int]]]:
    """Keep only rows matching the highest (graph_version, content_version) seen per domain."""
    latest_ver_by_domain: dict[str, tuple[int, int]] = {}
    for s in rows:
        ver = (int(getattr(s, "graph_version", 1)), int(getattr(s, "content_version", 1)))
        if ver > latest_ver_by_domain.get(s.domain_slug, (0, 0)):
            latest_ver_by_domain[s.domain_slug] = ver
    filtered = [
        s
        for s in rows
        if (int(getattr(s, "graph_version", 1)), int(getattr(s, "content_version", 1)))
        == latest_ver_by_domain.get(s.domain_slug, (1, 1))
    ]
    return filtered, latest_ver_by_domain


def get_last_online_train_timestamp(db: Session) -> datetime | None:
    """Return created_at of the most recent gnn_ppo_online_* candidate in model_registry."""
    row = db.scalars(
        select(ModelRegistryModel.created_at)
        .where(ModelRegistryModel.version_tag.like("gnn_ppo_online_%"))
        .order_by(desc(ModelRegistryModel.created_at))
        .limit(1)
    ).first()
    return row


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def get_eligible_online_rl_buffer_stats(
    db: Session,
    *,
    scan_limit: int = 1000,
) -> dict[str, Any]:
    """Compute unified, honest Online RL buffer statistics shared across UI, alerts & trainer."""
    excluded = list(EXCLUDED_ONLINE_RL_COHORTS)
    total_non_demo = int(
        db.scalar(
            select(func.count())
            .select_from(RlExperienceBufferModel)
            .where(RlExperienceBufferModel.cohort_type.notin_(excluded))
        )
        or 0
    )
    excluded_demo = int(
        db.scalar(
            select(func.count())
            .select_from(RlExperienceBufferModel)
            .where(RlExperienceBufferModel.cohort_type.in_(excluded))
        )
        or 0
    )
    rows = list(
        db.scalars(
            select(RlExperienceBufferModel)
            .where(RlExperienceBufferModel.cohort_type.notin_(excluded))
            .order_by(desc(RlExperienceBufferModel.created_at))
            .limit(scan_limit)
        ).all()
    )
    latest_rows, latest_ver_by_domain = filter_latest_version_buffer_rows(rows)
    last_train_at = get_last_online_train_timestamp(db)

    by_graph_version: dict[str, int] = {}
    for r in rows:
        gv_key = f"{r.domain_slug}@v{r.graph_version}.c{int(getattr(r, 'content_version', 1) or 1)}"
        by_graph_version[gv_key] = by_graph_version.get(gv_key, 0) + 1

    valid_behavior_prob = 0
    pilot_samples = 0
    non_trivial_state_change = 0
    new_samples_since_last_train = 0

    for r in latest_rows:
        if float(r.behavior_prob) > 0.0:
            valid_behavior_prob += 1
        if r.cohort_type == "pilot":
            pilot_samples += 1
        if r.obs_before_json != r.obs_after_json:
            non_trivial_state_change += 1
        if last_train_at is None or _as_utc(r.created_at) > _as_utc(last_train_at):
            new_samples_since_last_train += 1

    eligible_count = len(latest_rows)
    max_single_gv_count = max(by_graph_version.values(), default=0)
    ready_for_pilot = (
        eligible_count >= PILOT_BATCH_MIN_SAMPLES
        and new_samples_since_last_train >= PILOT_BATCH_MIN_SAMPLES
    )
    ready_for_standard = (
        eligible_count >= STANDARD_BATCH_SAMPLES
        and new_samples_since_last_train >= STANDARD_BATCH_SAMPLES
    )
    recommended_preset = (
        STANDARD_BATCH_SAMPLES
        if (eligible_count >= STANDARD_BATCH_SAMPLES and new_samples_since_last_train >= STANDARD_BATCH_SAMPLES)
        else (
            PILOT_BATCH_MIN_SAMPLES
            if (eligible_count >= PILOT_BATCH_MIN_SAMPLES and new_samples_since_last_train >= PILOT_BATCH_MIN_SAMPLES)
            else STANDARD_BATCH_SAMPLES
        )
    )

    return {
        "total_non_demo_all_versions": total_non_demo,
        "excluded_demo_samples": excluded_demo,
        "eligible_latest_version_count": eligible_count,
        "new_samples_since_last_train": new_samples_since_last_train,
        "last_online_train_at": last_train_at.isoformat() if last_train_at is not None else None,
        "last_online_train_marker": (
            last_train_at.strftime("%Y%m%d%H%M%S") if last_train_at is not None else "init"
        ),
        "latest_version_by_domain": {
            d: f"v{g}.c{c}" for d, (g, c) in latest_ver_by_domain.items()
        },
        "by_graph_version": by_graph_version,
        "max_single_domain_version_count": max_single_gv_count,
        "pilot_samples": pilot_samples,
        "behavior_prob_valid_rate": (
            round(valid_behavior_prob / max(1, eligible_count), 4) if eligible_count else 1.0
        ),
        "non_trivial_transition_rate": (
            round(non_trivial_state_change / max(1, eligible_count), 4) if eligible_count else 1.0
        ),
        "ready_for_pilot_batch": ready_for_pilot,
        "ready_for_standard_batch": ready_for_standard,
        "recommended_batch_preset": recommended_preset,
    }
