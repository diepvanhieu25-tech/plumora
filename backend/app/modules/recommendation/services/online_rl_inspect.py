"""Read-only Admin Online RL Buffer Summary & Policy Inspector."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import numpy as np
from fastapi import HTTPException, status
from plumora_rl.domain import (
    MODE_NAMES,
    PolicyGuardrailStrategy,
)
from plumora_rl.inference import NumpyGnnPredictor
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import (
    ModelRegistryModel,
    RlExperienceBufferModel,
)
from app.modules.recommendation.admin_schemas import (
    PolicyInspectRequest,
)
from app.modules.recommendation.gnn_loader import load_verified_gnn_checkpoint
from app.modules.recommendation.service_v2 import (
    _resolve_goal_target_slugs_safe,
    build_domain_graph_observation,
)
from app.modules.recommendation.services.feature_store import (
    compute_live_cluster_and_fatigue_signals,
)
from app.modules.recommendation.services.model_registry import (
    BASE_VERSION_TAG,
    _ensure_prod_model_seeded,
)
from app.modules.recommendation.services.se_adaptive_helper import (
    build_snooze_masked_observation,
    map_node_cluster_rates_for_topology,
    resolve_se_adaptive_goals_and_phase,
)
from app.shared.contracts.adapters import (
    get_competency_reader_port,
    get_content_catalog_port,
)

logger = logging.getLogger(__name__)
WORKER_HEARTBEAT_KEY = "plumora:worker:rec_ai_cg"
COMPETENCY_STREAM_NAME = "plumora:competency_events"
DOMAIN_STREAM_NAME = "plumora:stream:domain_events"


def get_online_rl_buffer_summary(
    db: Session,
    *,
    recent_limit: int = 20,
) -> dict[str, Any]:
    """Return Experience Buffer distribution by domain/mode/reward excluding demo/legacy rows."""
    from app.modules.recommendation.services.online_rl_buffer import EXCLUDED_ONLINE_RL_COHORTS

    excluded = list(EXCLUDED_ONLINE_RL_COHORTS)
    non_demo_filter = RlExperienceBufferModel.cohort_type.notin_(excluded)
    non_demo_count = int(
        db.scalar(select(func.count()).select_from(RlExperienceBufferModel).where(non_demo_filter)) or 0
    )
    excluded_demo = int(
        db.scalar(
            select(func.count())
            .select_from(RlExperienceBufferModel)
            .where(RlExperienceBufferModel.cohort_type.in_(excluded))
        )
        or 0
    )

    domain_rows = db.execute(
        select(RlExperienceBufferModel.domain_slug, func.count())
        .where(non_demo_filter)
        .group_by(RlExperienceBufferModel.domain_slug)
    ).all()
    by_domain = {str(slug): int(cnt) for slug, cnt in domain_rows}

    mode_rows = db.execute(
        select(RlExperienceBufferModel.action_mode, func.count())
        .where(non_demo_filter)
        .group_by(RlExperienceBufferModel.action_mode)
    ).all()
    by_mode = {str(mode): int(cnt) for mode, cnt in mode_rows}

    rew_stats = db.execute(
        select(
            func.avg(RlExperienceBufferModel.reward),
            func.min(RlExperienceBufferModel.reward),
            func.max(RlExperienceBufferModel.reward),
            func.avg(RlExperienceBufferModel.behavior_prob),
        ).where(non_demo_filter)
    ).first()
    mean_rew = round(float(rew_stats[0]), 4) if (rew_stats and rew_stats[0] is not None) else 0.0
    min_rew = round(float(rew_stats[1]), 4) if (rew_stats and rew_stats[1] is not None) else 0.0
    max_rew = round(float(rew_stats[2]), 4) if (rew_stats and rew_stats[2] is not None) else 0.0
    avg_b_prob = round(float(rew_stats[3]), 4) if (rew_stats and rew_stats[3] is not None) else None

    recent_rows = db.scalars(
        select(RlExperienceBufferModel)
        .where(non_demo_filter)
        .order_by(RlExperienceBufferModel.created_at.desc())
        .limit(max(1, min(recent_limit, 100)))
    ).all()

    recent_items: list[dict[str, Any]] = []
    for r in recent_rows:
        depth_before: float | None = None
        depth_after: float | None = None
        if isinstance(r.obs_before_json, dict) and isinstance(r.obs_after_json, dict):
            idx = r.obs_before_json.get("action_node_idx")
            b_nodes = r.obs_before_json.get("nodes")
            a_nodes = r.obs_after_json.get("nodes")
            if (
                isinstance(idx, int)
                and isinstance(b_nodes, list)
                and isinstance(a_nodes, list)
                and 0 <= idx < len(b_nodes)
                and 0 <= idx < len(a_nodes)
            ):
                b_entry = b_nodes[idx]
                a_entry = a_nodes[idx]
                if isinstance(b_entry, dict):
                    depth_before = float(b_entry.get("mastery", 0.0))
                if isinstance(a_entry, dict):
                    depth_after = float(a_entry.get("mastery", 0.0))

        recent_items.append(
            {
                "id": str(r.id),
                "event_id": str(r.event_id),
                "user_id": str(r.user_id),
                "domain_slug": r.domain_slug,
                "concept_slug": r.concept_slug,
                "action_mode": r.action_mode,
                "reward": round(float(r.reward), 4),
                "depth_before": depth_before,
                "depth_after": depth_after,
                "created_at": r.created_at.isoformat(),
            }
        )

    return {
        "total_transitions": non_demo_count,
        "non_demo_samples": non_demo_count,
        "excluded_demo_samples": excluded_demo,
        "avg_behavior_prob": avg_b_prob,
        "by_domain": by_domain,
        "by_mode": by_mode,
        "reward_stats": {
            "mean": mean_rew,
            "min": min_rew,
            "max": max_rew,
        },
        "recent_transitions": recent_items,
    }


def inspect_policy_for_admin(
    db: Session,
    payload: PolicyInspectRequest,
    *,
    default_user_id: uuid.UUID,
) -> dict[str, Any]:
    """Admin-only Policy Inspector with N x 14 features, raw & guarded action probabilities, and What-If clock."""
    c_port = get_content_catalog_port(db)
    u_port = get_competency_reader_port(db)

    topology = c_port.get_domain_topology(payload.domain_slug)
    if topology is None or not topology.nodes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "DOMAIN_NOT_FOUND",
                "message": f"Domain '{payload.domain_slug}' not found.",
            },
        )

    target_user_id = payload.user_id if payload.user_id is not None else default_user_id
    comp_snap = u_port.get_user_competency_snapshot(target_user_id)
    comp_map = comp_snap.by_slug()
    ordered_nodes = sorted(topology.nodes, key=lambda n: n.node_idx)

    snap_rates = dict(getattr(comp_snap, "cluster_pass_rates", {}) or {})
    fatigue_sig = float(getattr(comp_snap, "session_fatigue_signal", 0.0) or 0.0)
    if payload.domain_slug == "se_adaptive":
        goal_targets, _, _ = resolve_se_adaptive_goals_and_phase(ordered_nodes, comp_map, snap_rates)
    else:
        raw_goal = comp_snap.goal_targets_by_domain.get(payload.domain_slug)
        goal_targets = (
            [str(s) for s in raw_goal]
            if raw_goal
            else _resolve_goal_target_slugs_safe(db, target_user_id, payload.domain_slug)
        )

    if snap_rates:
        cluster_rates = map_node_cluster_rates_for_topology(
            ordered_nodes,
            snap_rates,
            "backend" if payload.domain_slug == "se_adaptive" else payload.domain_slug,
        )
    else:
        cluster_rates, _, fatigue_sig = compute_live_cluster_and_fatigue_signals(
            db, target_user_id, topology
        )

    obs = build_domain_graph_observation(
        topology,
        comp_map,
        simulated_time_offset_days=payload.simulated_time_offset_days,
        goal_target_slugs=goal_targets,
        cluster_pass_rates=cluster_rates,
        session_fatigue_signal=fatigue_sig,
    )
    eval_now = datetime.now(UTC) + timedelta(days=float(payload.simulated_time_offset_days))
    guard_obs, _ = build_snooze_masked_observation(obs, ordered_nodes, comp_map, now=eval_now)

    _ensure_prod_model_seeded(db)
    ckpt: NumpyGnnPredictor | None = None
    version_tag = BASE_VERSION_TAG
    if payload.checkpoint_model_id is not None:
        m_row = db.get(ModelRegistryModel, payload.checkpoint_model_id)
        if m_row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error_code": "MODEL_NOT_FOUND", "message": "Checkpoint model not found."},
            )
        version_tag = m_row.version_tag
        ckpt = load_verified_gnn_checkpoint(
            checkpoint_path_override=m_row.checkpoint_path,
            expected_sha256_override=m_row.checkpoint_sha256,
        )
    else:
        active_row = db.scalars(
            select(ModelRegistryModel)
            .where(ModelRegistryModel.is_active.is_(True))
            .order_by(ModelRegistryModel.activated_at.desc(), ModelRegistryModel.created_at.desc())
            .limit(1)
        ).first()
        if active_row is not None:
            ckpt = load_verified_gnn_checkpoint(
                checkpoint_path_override=active_row.checkpoint_path,
                expected_sha256_override=active_row.checkpoint_sha256,
            )
            if ckpt is not None:
                version_tag = active_row.version_tag
        if ckpt is None:
            ckpt = load_verified_gnn_checkpoint()
            if ckpt is not None:
                matched_row = db.scalars(
                    select(ModelRegistryModel)
                    .where(ModelRegistryModel.checkpoint_sha256 == ckpt.sha256)
                    .order_by(ModelRegistryModel.version_tag != BASE_VERSION_TAG)
                    .limit(1)
                ).first()
                version_tag = matched_row.version_tag if matched_row is not None else BASE_VERSION_TAG

    if ckpt is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error_code": "CHECKPOINT_UNAVAILABLE",
                "message": "Verified GNN-PPO checkpoint not found on disk.",
            },
        )

    raw_logits = ckpt.predict_logits(guard_obs.node_features, guard_obs.adj_in, guard_obs.adj_out)
    raw_probs = ckpt.predict_action_probs(guard_obs.node_features, guard_obs.adj_in, guard_obs.adj_out)
    valid_mask = PolicyGuardrailStrategy.compute_valid_action_mask(guard_obs)
    decision = PolicyGuardrailStrategy.select_action(raw_logits, guard_obs)

    raw_best_flat = int(np.argmax(raw_logits.reshape(-1)))
    raw_best_node, raw_best_mode = divmod(raw_best_flat, raw_logits.shape[1])
    unmasked_valid = bool(valid_mask[raw_best_node, raw_best_mode])

    if bool(np.any(valid_mask)):
        masked_logits = np.where(valid_mask, raw_logits, -1e9)
        flat_m = masked_logits.reshape(-1).astype(np.float64)
        m_exp = np.exp(flat_m - float(np.max(flat_m)))
        guarded_probs = (m_exp / np.sum(m_exp)).reshape(raw_logits.shape)
    else:
        guarded_probs = np.zeros_like(raw_logits, dtype=np.float64)
        guarded_probs[decision.node_idx, int(decision.mode)] = 1.0

    # Guarantee guarded_probs argmax stays 100% consistent with PolicyGuardrailStrategy.select_action
    sel_prob = float(guarded_probs[decision.node_idx, int(decision.mode)])
    max_prob = float(np.max(guarded_probs))
    if sel_prob < max_prob:
        guarded_probs = np.zeros_like(raw_logits, dtype=np.float64)
        guarded_probs[decision.node_idx, int(decision.mode)] = 1.0

    value_estimate_v = (
        round(float(ckpt.predict_value(guard_obs.node_features, guard_obs.adj_in, guard_obs.adj_out)), 4)
        if hasattr(ckpt, "predict_value")
        else 0.0
    )

    rows_out: list[dict[str, Any]] = []
    for i, node in enumerate(ordered_nodes):
        rows_out.append(
            {
                "node_idx": i,
                "concept_slug": node.concept_slug,
                "title": node.title,
                "tier": node.tier,
                "has_code_challenge": node.has_code_challenge,
                "features": [round(float(v), 4) for v in guard_obs.node_features[i].tolist()],
                "valid_modes": {
                    MODE_NAMES[m]: bool(valid_mask[i, m]) for m in range(len(MODE_NAMES))
                },
                "raw_logits": {
                    MODE_NAMES[m]: round(float(raw_logits[i, m]), 4) for m in range(len(MODE_NAMES))
                },
                "raw_probs": {
                    MODE_NAMES[m]: round(float(raw_probs[i, m]), 4) for m in range(len(MODE_NAMES))
                },
                "guarded_probs": {
                    MODE_NAMES[m]: round(float(guarded_probs[i, m]), 4)
                    for m in range(len(MODE_NAMES))
                },
            }
        )

    sel_node = ordered_nodes[decision.node_idx]
    return {
        "domain_slug": payload.domain_slug,
        "user_id": str(target_user_id),
        "simulated_time_offset_days": payload.simulated_time_offset_days,
        "model_version": version_tag,
        "checkpoint_sha256": ckpt.sha256,
        "value_estimate_v": value_estimate_v,
        "unmasked_valid": unmasked_valid,
        "selected_action": {
            "concept_slug": sel_node.concept_slug,
            "node_idx": decision.node_idx,
            "learning_mode": MODE_NAMES[decision.mode],
            "policy_source": decision.policy_source,
            "guardrail_applied": decision.guardrail_applied,
        },
        "nodes": rows_out,
    }



