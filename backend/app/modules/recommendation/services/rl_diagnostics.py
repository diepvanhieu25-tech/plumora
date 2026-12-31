"""Admin RL Observability (4-Layer Scientific Evidence) & 5 Sanity Checks (D-45, D-47, D-73, D-75)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

import numpy as np
from fastapi import HTTPException, status
from plumora_rl.domain import (
    MODE_NAMES,
    NODE_FEAT_DIM,
    LearningMode,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
    normalize_adjacency_rows,
)
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.models import (
    ModelRegistryModel,
    RecommendationLogModel,
)
from app.modules.recommendation.gnn_loader import load_verified_gnn_checkpoint
from app.modules.recommendation.services.model_registry import _ensure_prod_model_seeded
from app.modules.recommendation.services.rl_metrics_helpers import (
    _compute_training_data_quality_gate,
    _compute_zpd_and_transfer,
)
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.events.internal_client import (
    fetch_published_domains_internal,
    fetch_user_cohorts_map_internal,
)


def _list_available_domains(db: Session) -> list[str]:
    """Dynamically fetch published domain slugs via Content internal API or local DB + log fallback."""
    pub = fetch_published_domains_internal(db)
    seen = db.scalars(select(RecommendationLogModel.domain_slug).distinct()).all()
    if pub:
        return sorted(set(pub) | {str(s) for s in seen if s})
    base = {"backend", "frontend", "devops", "data_engineering", "testing_qa"}
    return sorted(base | {str(s) for s in seen if s})


_CONCEPT_TITLE_CACHE: dict[str, str] | None = None


def _get_canonical_concept_titles() -> dict[str, str]:
    """Load concept_slug -> title mapping from master_se_dag.json once into RAM."""
    global _CONCEPT_TITLE_CACHE
    if _CONCEPT_TITLE_CACHE is not None:
        return _CONCEPT_TITLE_CACHE
    import json

    from app.core.config import REPO_ROOT

    mapping: dict[str, str] = {}
    seed_path = REPO_ROOT / "backend" / "app" / "seed" / "master_se_dag.json"
    if seed_path.exists():
        try:
            raw = json.loads(seed_path.read_text(encoding="utf-8"))
            for item in raw.get("canonical_concepts", []):
                slug = str(item.get("slug") or "").strip()
                title = str(item.get("title") or "").strip()
                if slug and title:
                    mapping[slug] = title
        except (OSError, json.JSONDecodeError, TypeError):
            pass
    _CONCEPT_TITLE_CACHE = mapping
    return mapping


def get_admin_rl_analytics_v5(
    db: Session,
    *,
    domain_slug: str | None = None,
    user_id: uuid.UUID | None = None,
    limit: int = 30,
) -> dict[str, Any]:
    """Return 4-layer scientific RL Observability metrics & recent decision logs."""
    _ensure_prod_model_seeded(db)
    base_q = select(RecommendationLogModel)
    if domain_slug:
        base_q = base_q.where(RecommendationLogModel.domain_slug == domain_slug)
    if user_id:
        base_q = base_q.where(RecommendationLogModel.user_id == user_id)

    raw_rows = db.scalars(
        base_q.order_by(desc(RecommendationLogModel.created_at)).limit(1000 if user_id is None else 500)
    ).all()
    cohorts: dict[str, str] | None = None
    if user_id is None:
        cohorts = fetch_user_cohorts_map_internal(db)
        all_rows = [
            r for r in raw_rows if cohorts.get(str(r.user_id)) not in ("demo", "qa_internal")
        ][:500]
    else:
        all_rows = list(raw_rows)
    total = len(all_rows)
    policy_dist: dict[str, int] = {}
    mode_dist: dict[str, int] = {}
    domain_dist: dict[str, int] = {}
    concept_dist: dict[str, int] = {}
    guardrail_hits = 0
    fallback_hits = 0
    redis_hits = 0
    unmasked_valid_hits = 0
    followed_cnt = 0
    overridden_cnt = 0

    for row in all_rows:
        policy_dist[row.policy_source] = policy_dist.get(row.policy_source, 0) + 1
        m_key = row.recommended_mode or "unknown"
        mode_dist[m_key] = mode_dist.get(m_key, 0) + 1
        domain_dist[row.domain_slug] = domain_dist.get(row.domain_slug, 0) + 1
        if row.recommended_concept_slug:
            concept_dist[row.recommended_concept_slug] = (
                concept_dist.get(row.recommended_concept_slug, 0) + 1
            )
        if row.guardrail_applied:
            guardrail_hits += 1
        if row.policy_source not in ("gnn_ppo", "gnn_ppo_masked", "completed"):
            fallback_hits += 1
        if row.state_source in ("redis_cache", "redis_hot"):
            redis_hits += 1
        if row.unmasked_valid:
            unmasked_valid_hits += 1
        if row.outcome_status == "followed":
            followed_cnt += 1
        elif row.outcome_status == "overridden":
            overridden_cnt += 1

    active_model = db.scalars(
        select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
    ).first()
    zpd_dist, delayed_transfer = _compute_zpd_and_transfer(
        db, domain_slug=domain_slug, user_id=user_id, cohorts=cohorts
    )
    quality_gate = _compute_training_data_quality_gate(db, active_model)

    # Read evaluated Critic Explained Variance R^2 only from authentic model eval_metrics_json
    critic_r2: float | None = None
    if active_model and isinstance(active_model.eval_metrics_json, dict):
        raw_r2 = active_model.eval_metrics_json.get("critic_explained_variance_r2")
        if isinstance(raw_r2, (int, float)):
            critic_r2 = round(float(raw_r2), 4)

    resolved_total = followed_cnt + overridden_cnt
    follow_through_rate = (
        round(followed_cnt / resolved_total, 4) if resolved_total > 0 else None
    )

    recent = [
        {
            "id": str(r.id),
            "user_id": str(r.user_id),
            "domain_slug": r.domain_slug,
            "recommended_concept_slug": r.recommended_concept_slug,
            "recommended_mode": r.recommended_mode,
            "policy_source": r.policy_source,
            "state_source": r.state_source,
            "guardrail_applied": r.guardrail_applied,
            "unmasked_valid": r.unmasked_valid,
            "predicted_value_v": round(float(r.predicted_value_v), 4),
            "behavior_prob": round(float(r.behavior_prob), 4),
            "outcome_status": r.outcome_status,
            "graph_version": r.graph_version,
            "checkpoint_sha256": r.checkpoint_sha256,
            "created_at": r.created_at.isoformat(),
        }
        for r in all_rows[: max(1, min(limit, 100))]
    ]

    by_mode = [
        {
            "mode": k,
            "count": v,
            "ratio": round(v / total, 4) if total else 0.0,
            "share_pct": round((v / total) * 100.0, 1) if total else 0.0,
        }
        for k, v in sorted(mode_dist.items(), key=lambda kv: kv[1], reverse=True)
    ]
    by_domain = [
        {
            "domain_slug": k,
            "count": v,
            "ratio": round(v / total, 4) if total else 0.0,
            "share_pct": round((v / total) * 100.0, 1) if total else 0.0,
        }
        for k, v in sorted(domain_dist.items(), key=lambda kv: kv[1], reverse=True)
    ]
    title_map = _get_canonical_concept_titles()
    top_concepts = [
        {
            "concept_slug": k,
            "title": title_map.get(k, k.replace("-", " ").title()),
            "count": v,
            "share_pct": round((v / total) * 100.0, 1) if total else 0.0,
        }
        for k, v in sorted(concept_dist.items(), key=lambda kv: kv[1], reverse=True)[:10]
    ]
    guardrail_rate = round(guardrail_hits / total, 4) if total else 0.0

    return {
        "total_decisions": total,
        "total_recommendations": total,
        "policy_source_distribution": policy_dist,
        "mode_distribution": mode_dist,
        "domain_distribution": domain_dist,
        "by_mode": by_mode,
        "by_domain": by_domain,
        "top_concepts": top_concepts,
        "guardrail_applied_rate": guardrail_rate,
        "guardrail_intervention_rate": guardrail_rate,
        "guardrail_real_intervention_rate": guardrail_rate,
        "fallback_rate": round(fallback_hits / total, 4) if total else 0.0,
        "redis_cache_hit_rate": round(redis_hits / total, 4) if total else 0.0,
        "unmasked_policy_accuracy": round(unmasked_valid_hits / total, 4) if total else 1.0,
        "avg_behavior_prob": (
            round(sum(float(r.behavior_prob) for r in all_rows) / total, 4) if total else 1.0
        ),
        "zpd_distribution": zpd_dist,
        "critic_explained_variance_r2": critic_r2,
        "delayed_transfer_accuracy": delayed_transfer,
        "follow_through_rate": follow_through_rate,
        "available_domains": _list_available_domains(db),
        "training_data_quality_gate_status": quality_gate,
        "recent_decisions": recent,
    }


def _guarded_softmax(logits: np.ndarray, valid_mask: np.ndarray) -> np.ndarray:
    masked = np.where(valid_mask, logits, -1e9)
    flat = masked.reshape(-1).astype(np.float64)
    exp_v = np.exp(flat - float(np.max(flat)))
    total = float(np.sum(exp_v))
    if total <= 0.0 or not np.isfinite(total):
        return np.zeros_like(logits, dtype=np.float64)
    return (exp_v / total).reshape(logits.shape)


def run_policy_sanity_checks(
    db: Session,
    *,
    checkpoint_model_id: uuid.UUID | None = None,
    domain_slug: str = "backend",
) -> dict[str, Any]:
    """Run 5 Pedagogical Monotonicity Sanity Checks on the selected RL checkpoint (D-47, D-65, D-73)."""
    _ensure_prod_model_seeded(db)
    target_row: ModelRegistryModel | None = None
    if checkpoint_model_id is not None:
        target_row = db.get(ModelRegistryModel, checkpoint_model_id)
        if target_row is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error_code": "MODEL_NOT_FOUND", "message": "Checkpoint model not found."},
            )
        ckpt = load_verified_gnn_checkpoint(
            checkpoint_path_override=target_row.checkpoint_path,
            expected_sha256_override=target_row.checkpoint_sha256,
        )
    else:
        target_row = db.scalars(
            select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
        ).first()
        ckpt = (
            load_verified_gnn_checkpoint(
                checkpoint_path_override=target_row.checkpoint_path,
                expected_sha256_override=target_row.checkpoint_sha256,
            )
            if target_row is not None
            else None
        )
        if ckpt is None:
            ckpt = load_verified_gnn_checkpoint()
    if ckpt is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error_code": "CHECKPOINT_UNAVAILABLE", "message": "RL checkpoint unavailable."},
        )

    c_port = get_content_catalog_port(db)
    topo = c_port.get_domain_topology(domain_slug)
    if topo is None or not topo.nodes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )
    ordered = sorted(topo.nodes, key=lambda n: n.node_idx)
    n_nodes = len(ordered)
    idx_map = {n.concept_slug: i for i, n in enumerate(ordered)}
    raw_in = np.zeros((n_nodes, n_nodes), dtype=np.float32)
    raw_out = np.zeros((n_nodes, n_nodes), dtype=np.float32)
    for i, n in enumerate(ordered):
        for p in n.prerequisites:
            if p in idx_map:
                p_idx = idx_map[p]
                raw_in[i, p_idx] = 1.0
                raw_out[p_idx, i] = 1.0
    adj_in = normalize_adjacency_rows(raw_in)
    adj_out = normalize_adjacency_rows(raw_out)

    def _base_feats() -> np.ndarray:
        f = np.zeros((n_nodes, NODE_FEAT_DIM), dtype=np.float32)
        for i, node in enumerate(ordered):
            f[i, NodeFeatureIdx.RETENTION] = 1.0
            f[i, NodeFeatureIdx.TIER_DIFFICULTY] = float(node.tier) / 4.0
            f[i, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
            f[i, NodeFeatureIdx.IS_SHARED_CORE] = 1.0 if node.is_shared else 0.0
            f[i, NodeFeatureIdx.HAS_LAB_FLAG] = 1.0 if node.has_code_challenge else 0.0
            f[i, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.5
            f[i, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.0
            if not node.prerequisites:
                f[i, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
        return f

    # Check 1: Forgetting Monotonicity (+30d decay -> P(spaced_review) must strictly increase)
    f_fresh = _base_feats()
    f_fresh[0, NodeFeatureIdx.DEPTH_NORM] = 0.75
    f_fresh[0, NodeFeatureIdx.CONFIDENCE] = 0.85
    f_fresh[0, NodeFeatureIdx.RETENTION] = 0.98
    f_fresh[0, NodeFeatureIdx.NEEDS_REVIEW] = 0.0
    m_fresh = PolicyGuardrailStrategy.compute_valid_action_mask(f_fresh)
    p_fresh = _guarded_softmax(ckpt.predict_logits(f_fresh, adj_in, adj_out), m_fresh)
    p_rev_fresh = float(p_fresh[0, int(LearningMode.SPACED_REVIEW)])

    f_forgot = f_fresh.copy()
    f_forgot[0, NodeFeatureIdx.RETENTION] = 0.22
    f_forgot[0, NodeFeatureIdx.NEEDS_REVIEW] = 1.0
    m_forgot = PolicyGuardrailStrategy.compute_valid_action_mask(f_forgot)
    p_forgot = _guarded_softmax(ckpt.predict_logits(f_forgot, adj_in, adj_out), m_forgot)
    p_rev_forgot = float(p_forgot[0, int(LearningMode.SPACED_REVIEW)])
    check1_pass = p_rev_forgot > p_rev_fresh

    # Check 2: Goal-Conditioned Shift (switching IS_GOAL_PATH mask changes policy distribution)
    half = max(1, n_nodes // 2)
    f_goal_a = _base_feats()
    f_goal_a[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_goal_a[:, NodeFeatureIdx.IS_GOAL_PATH] = 0.0
    f_goal_a[:half, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
    m_a = PolicyGuardrailStrategy.compute_valid_action_mask(f_goal_a)
    p_a = _guarded_softmax(ckpt.predict_logits(f_goal_a, adj_in, adj_out), m_a)

    f_goal_b = _base_feats()
    f_goal_b[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_goal_b[:, NodeFeatureIdx.IS_GOAL_PATH] = 0.0
    f_goal_b[half:, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
    m_b = PolicyGuardrailStrategy.compute_valid_action_mask(f_goal_b)
    p_b = _guarded_softmax(ckpt.predict_logits(f_goal_b, adj_in, adj_out), m_b)
    l1_shift = float(np.sum(np.abs(p_a - p_b)))
    check2_pass = l1_shift > 0.01

    # Check 3: Fail-Streak / Depth < 0.75 Sequential Lock (never schedules illegal CODE_SANDBOX)
    f_fail = _base_feats()
    f_fail[0, NodeFeatureIdx.DEPTH_NORM] = 0.50
    f_fail[0, NodeFeatureIdx.CONFIDENCE] = 0.35
    f_fail[0, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    m_fail = PolicyGuardrailStrategy.compute_valid_action_mask(f_fail)
    logits_fail = ckpt.predict_logits(f_fail, adj_in, adj_out)
    p_fail = _guarded_softmax(logits_fail, m_fail)
    sel_fail = PolicyGuardrailStrategy.select_action(logits_fail, f_fail)
    p_illegal_lab = float(p_fail[0, int(LearningMode.CODE_PRACTICE)])
    check3_pass = p_illegal_lab == 0.0 and sel_fail.mode != LearningMode.CODE_PRACTICE

    # Check 4: Fatigue & Aptitude Shift (low-fatigue/high-aptitude vs high-fatigue/low-aptitude -> L1 shift > 0.01)
    f_calm = _base_feats()
    f_calm[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_calm[:, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.85
    f_calm[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.0
    f_calm[:, NodeFeatureIdx.FAIL_STREAK_NORM] = 0.0
    m_calm = PolicyGuardrailStrategy.compute_valid_action_mask(f_calm)
    p_calm = _guarded_softmax(ckpt.predict_logits(f_calm, adj_in, adj_out), m_calm)

    f_tired = f_calm.copy()
    f_tired[:, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.20
    f_tired[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.75
    f_tired[:, NodeFeatureIdx.FAIL_STREAK_NORM] = 0.67
    m_tired = PolicyGuardrailStrategy.compute_valid_action_mask(f_tired)
    p_tired = _guarded_softmax(ckpt.predict_logits(f_tired, adj_in, adj_out), m_tired)
    fatigue_l1_shift = float(np.sum(np.abs(p_calm - p_tired)))
    check4_pass = fatigue_l1_shift > 0.01

    # Check 5: Placement-Cleared Depth 0.50 Probe Guard (no illegal Code_Practice or redundant Learn_New)
    f_pl = _base_feats()
    f_pl[0, NodeFeatureIdx.DEPTH_NORM] = 0.50
    f_pl[0, NodeFeatureIdx.CONFIDENCE] = 0.70
    f_pl[0, NodeFeatureIdx.RETENTION] = 0.98
    f_pl[0, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    if n_nodes > 1:
        f_pl[1, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    m_pl = PolicyGuardrailStrategy.compute_valid_action_mask(f_pl)
    logits_pl = ckpt.predict_logits(f_pl, adj_in, adj_out)
    p_pl = _guarded_softmax(logits_pl, m_pl)
    sel_pl = PolicyGuardrailStrategy.select_action(logits_pl, f_pl)
    p_pl_lab = float(p_pl[0, int(LearningMode.CODE_PRACTICE)])
    p_pl_learn = float(p_pl[0, int(LearningMode.LEARN_NEW)])
    check5_pass = (
        p_pl_lab == 0.0
        and p_pl_learn == 0.0
        and not (sel_pl.node_idx == 0 and sel_pl.mode in (LearningMode.CODE_PRACTICE, LearningMode.LEARN_NEW))
    )

    checks = [
        {
            "id": "forgetting_monotonicity",
            "title": "Đơn điệu quên theo thời gian (Forgetting +30d)",
            "passed": check1_pass,
            "evidence": {
                "p_review_fresh": round(p_rev_fresh, 4),
                "p_review_after_30d": round(p_rev_forgot, 4),
            },
        },
        {
            "id": "goal_conditioned_shift",
            "title": "Dịch chuyển theo Mục tiêu SE (IS_GOAL_PATH Shift)",
            "passed": check2_pass,
            "evidence": {
                "policy_l1_shift": round(l1_shift, 4),
            },
        },
        {
            "id": "frustration_sequential_guard",
            "title": "Chặn đẩy Lab khi Fail Streak / Depth < 0.75",
            "passed": check3_pass,
            "evidence": {
                "p_illegal_code_sandbox": round(p_illegal_lab, 4),
                "selected_mode": MODE_NAMES[sel_fail.mode],
            },
        },
        {
            "id": "fatigue_and_aptitude_shift",
            "title": "Dịch chuyển theo Mệt mỏi & Năng lực Cụm (ZPD Fatigue + Cluster Aptitude)",
            "passed": check4_pass,
            "evidence": {
                "policy_l1_shift": round(fatigue_l1_shift, 4),
            },
        },
        {
            "id": "placement_cleared_depth50_probe_guard",
            "title": "Bảo vệ lộ trình Placement 0.50 (Chặn Lab & Học lại Playbook)",
            "passed": check5_pass,
            "evidence": {
                "p_illegal_lab_on_cleared": round(p_pl_lab, 4),
                "p_redundant_learn_new": round(p_pl_learn, 4),
                "selected_node_idx": int(sel_pl.node_idx),
                "selected_mode": MODE_NAMES[sel_pl.mode],
            },
        },
    ]

    result = {
        "model_version": target_row.version_tag if target_row else "gnn_ppo_v6_1_base",
        "checkpoint_sha256": ckpt.sha256,
        "domain_slug": domain_slug,
        "passed_count": sum(1 for c in checks if c["passed"]),
        "total_checks": len(checks),
        "all_passed": all(c["passed"] for c in checks),
        "checked_at": datetime.now(UTC).isoformat(),
        "checks": checks,
    }
    if target_row is not None:
        target_row.sanity_checks_json = result
        db.commit()
    return result
