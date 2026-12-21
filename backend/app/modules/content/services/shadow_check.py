"""Expert Studio: Zero-Shot Shadow Topology Check using Production GNN-PPO Checkpoint (D-46)."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
import uuid
from datetime import UTC, datetime
from typing import Any

import numpy as np
from fastapi import HTTPException, status
from plumora_rl.domain import (
    NODE_FEAT_DIM,
    EbbinghausMemoryModel,
    LearningMode,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
    normalize_adjacency_rows,
)
from plumora_rl.inference import NumpyGnnPredictor
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models import (
    BackOfficeNotificationModel,
    CodeChallengeModel,
    DomainConceptMapModel,
    DomainModel,
    ModelRegistryModel,
)
from app.modules.auth.security import create_internal_service_token
from app.shared.events.outbox import record_outbox_event_in_tx, relay_pending_outbox_events
from app.shared.rl_checkpoint import load_verified_gnn_checkpoint


def _load_prod_predictor(db: Session | None = None) -> tuple[NumpyGnnPredictor | None, str, bool]:
    """Resolve and load SHA-256 verified active GNN-PPO checkpoint across services or DB."""
    rec_url = os.environ.get("RECOMMENDATION_SERVICE_URL", "").strip()
    if rec_url and rec_url.startswith(("http://", "https://")):
        req = urllib.request.Request(  # noqa: S310
            f"{rec_url.rstrip('/')}/api/v2/internal/active-model",
            headers={"X-Service-Token": create_internal_service_token("content-kg-service")},
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=2.0) as resp:  # noqa: S310
                data = json.loads(resp.read().decode("utf-8"))
                c_path = str(data.get("checkpoint_path") or "").strip()
                c_sha = str(data.get("checkpoint_sha256") or "").strip()
                v_tag = str(data.get("version_tag") or "").strip()
                if c_path and c_sha:
                    loaded = load_verified_gnn_checkpoint(
                        checkpoint_path_override=c_path,
                        expected_sha256_override=c_sha,
                    )
                    if loaded is not None:
                        return loaded, v_tag or "active_model", False
        except (urllib.error.URLError, OSError, json.JSONDecodeError, ValueError):
            pass

    if db is not None:
        try:
            with db.begin_nested():
                active = db.scalars(
                    select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
                ).first()
                if active is not None and active.checkpoint_path and active.checkpoint_sha256:
                    loaded = load_verified_gnn_checkpoint(
                        checkpoint_path_override=active.checkpoint_path,
                        expected_sha256_override=active.checkpoint_sha256,
                    )
                    if loaded is not None:
                        return loaded, active.version_tag, False
        except SQLAlchemyError:
            pass

    fallback = load_verified_gnn_checkpoint()
    return fallback, "gnn_ppo_v6_1_base", True


def _sync_retrain_flag(
    db: Session,
    *,
    retrain_recommended: bool,
    domain_slug: str,
    graph_version: int,
    unmasked_validity: float,
    masked_violation_rate: float,
    completion_rate: float,
) -> bool:
    """Propagate retrain_recommended set/clear lifecycle across microservices or local DB."""
    payload = {
        "retrain_recommended": retrain_recommended,
        "domain_slug": domain_slug,
        "graph_version": graph_version,
        "unmasked_validity_rate": unmasked_validity,
        "masked_violation_rate": masked_violation_rate,
        "completion_rate": completion_rate,
    }
    rec_url = os.environ.get("RECOMMENDATION_SERVICE_URL", "").strip()
    if rec_url and rec_url.startswith(("http://", "https://")):
        req = urllib.request.Request(  # noqa: S310
            f"{rec_url.rstrip('/')}/api/v2/internal/retrain-recommended",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "X-Service-Token": create_internal_service_token("content-kg-service"),
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=2.0) as resp:  # noqa: S310
                return int(getattr(resp, "status", 200)) < 400
        except (urllib.error.URLError, OSError):
            return False

    try:
        with db.begin_nested():
            active = db.scalars(
                select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
            ).first()
            if active is None:
                return False
            metrics = dict(active.eval_metrics_json or {})
            now_dt = datetime.now(UTC)
            if retrain_recommended:
                active.retrain_recommended = True
                metrics["retrain_reason"] = {**payload, "flagged_at": now_dt.isoformat()}
                active.eval_metrics_json = metrics
            else:
                reason_obj = metrics.get("retrain_reason") if isinstance(metrics.get("retrain_reason"), dict) else None
                recorded_dom = reason_obj.get("domain_slug") if reason_obj else None
                if not recorded_dom or recorded_dom == domain_slug:
                    active.retrain_recommended = False
                    metrics.pop("retrain_reason", None)
                    metrics["last_retrain_cleared_at"] = now_dt.isoformat()
                    metrics["last_retrain_cleared_domain"] = domain_slug
                    active.eval_metrics_json = metrics
                    db.execute(
                        update(BackOfficeNotificationModel)
                        .where(
                            BackOfficeNotificationModel.dedupe_key == "rl:retrain_recommended",
                            BackOfficeNotificationModel.resolved_at.is_(None),
                        )
                        .values(resolved_at=now_dt, updated_at=now_dt)
                    )
        db.commit()
        return True
    except SQLAlchemyError:
        return False


def run_shadow_topology_check(
    db: Session,
    domain_slug: str,
    *,
    episodes: int = 30,
) -> dict[str, Any]:
    """Run 20-50 shadow rollout episodes with Production RL checkpoint on the domain's DAG."""
    dom = db.get(DomainModel, domain_slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )
    active_nodes = db.scalars(
        select(DomainConceptMapModel)
        .where(
            DomainConceptMapModel.domain_slug == domain_slug,
            DomainConceptMapModel.lifecycle_status != "archived",
        )
        .order_by(DomainConceptMapModel.node_idx)
    ).all()
    if not active_nodes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"error_code": "EMPTY_DOMAIN", "message": "Domain has no active concepts."},
        )

    ckpt, evaluated_model_version, used_fallback_checkpoint = _load_prod_predictor(db)
    if ckpt is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error_code": "CHECKPOINT_UNAVAILABLE", "message": "Production RL checkpoint unavailable."},
        )

    slugs = [n.concept_slug for n in active_nodes]
    idx_map = {s: i for i, s in enumerate(slugs)}
    n_nodes = len(slugs)
    prereq_indices = [
        [idx_map[p] for p in (n.prerequisites_json or []) if p in idx_map]
        for n in active_nodes
    ]
    raw_in = np.zeros((n_nodes, n_nodes), dtype=np.float32)
    raw_out = np.zeros((n_nodes, n_nodes), dtype=np.float32)
    for i, plist in enumerate(prereq_indices):
        for p in plist:
            raw_in[i, p] = 1.0
            raw_out[p, i] = 1.0
    adj_in = normalize_adjacency_rows(raw_in)
    adj_out = normalize_adjacency_rows(raw_out)
    tiers = [n.tier for n in active_nodes]
    active_lab_slugs = set(
        db.scalars(
            select(CodeChallengeModel.concept_slug).where(
                CodeChallengeModel.concept_slug.in_(slugs),
                CodeChallengeModel.is_active.is_(True),
            )
        ).all()
    )
    has_code_arr = np.array([s in active_lab_slugs for s in slugs], dtype=bool)
    target_completion_vec = np.where(has_code_arr, 1.0, 0.75)

    n_eps = max(20, min(episodes, 50))
    rng = np.random.default_rng(2026)
    total_steps = 0
    unmasked_valid_steps = 0
    masked_violations = 0
    completed_eps = 0

    for _ in range(n_eps):
        depth = np.zeros(n_nodes, dtype=np.float32)
        stability = np.full(n_nodes, EbbinghausMemoryModel.INITIAL_STABILITY_DAYS, dtype=np.float32)
        dt_days = np.zeros(n_nodes, dtype=np.float32)
        code_score = np.zeros(n_nodes, dtype=np.float32)
        max_steps = min(90, max(24, n_nodes * 6 + 3))

        for _step in range(max_steps):
            feats = np.zeros((n_nodes, NODE_FEAT_DIM), dtype=np.float32)
            for i in range(n_nodes):
                ret = (
                    float(EbbinghausMemoryModel.compute_retention(float(dt_days[i]), float(stability[i])))
                    if depth[i] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION
                    else 1.0
                )
                prereq_ok = all(depth[p] >= 0.75 for p in prereq_indices[i])
                feats[i, NodeFeatureIdx.DEPTH_NORM] = depth[i]
                feats[i, NodeFeatureIdx.CONFIDENCE] = min(1.0, depth[i] + 0.1) if depth[i] > 0 else 0.0
                feats[i, NodeFeatureIdx.RETENTION] = ret
                feats[i, NodeFeatureIdx.IS_ELIGIBLE] = 1.0 if prereq_ok else 0.0
                feats[i, NodeFeatureIdx.NEEDS_REVIEW] = (
                    1.0 if EbbinghausMemoryModel.is_review_needed(float(depth[i]), ret) else 0.0
                )
                feats[i, NodeFeatureIdx.TIER_DIFFICULTY] = float(tiers[i]) / 4.0
                feats[i, NodeFeatureIdx.CODE_SCORE] = code_score[i]
                feats[i, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
                feats[i, NodeFeatureIdx.HAS_LAB_FLAG] = 1.0 if has_code_arr[i] else 0.0
                feats[i, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.5
                feats[i, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.0

            logits = ckpt.predict_logits(feats, adj_in, adj_out)
            valid_mask = PolicyGuardrailStrategy.compute_valid_action_mask(
                feats, has_code_challenge=has_code_arr
            )
            raw_flat = int(np.argmax(logits.reshape(-1)))
            raw_v, raw_m = divmod(raw_flat, logits.shape[1])
            if bool(valid_mask[raw_v, raw_m]):
                unmasked_valid_steps += 1
            decision = PolicyGuardrailStrategy.select_action(
                logits, feats, has_code_challenge=has_code_arr
            )
            if not bool(valid_mask[decision.node_idx, int(decision.mode)]):
                masked_violations += 1
            total_steps += 1

            sel_v = decision.node_idx
            sel_m = decision.mode
            dt_days += 0.25
            dt_days[sel_v] = 0.0
            passed = bool(rng.random() < 0.78)
            if passed:
                if sel_m == LearningMode.LEARN_NEW:
                    target = 0.50 if depth[sel_v] >= 0.25 else 0.25
                    depth[sel_v] = max(float(depth[sel_v]), target)
                elif sel_m == LearningMode.DEEP_PROBE:
                    target = 1.0 if (not has_code_arr[sel_v] or code_score[sel_v] >= 1.0) else 0.75
                    depth[sel_v] = max(float(depth[sel_v]), target)
                elif sel_m == LearningMode.CODE_PRACTICE:
                    code_score[sel_v] = 1.0
                    depth[sel_v] = max(float(depth[sel_v]), 1.0)
                stability[sel_v] = EbbinghausMemoryModel.update_stability(
                    float(stability[sel_v]), 0.85, passed=True
                )
            if bool(np.all(depth >= target_completion_vec)):
                completed_eps += 1
                break

    unmasked_validity = round(unmasked_valid_steps / max(1, total_steps), 4)
    masked_violation_rate = round(masked_violations / max(1, total_steps), 4)
    completion_rate = round(completed_eps / max(1, n_eps), 4)
    retrain_recommended = unmasked_validity < 0.90 or masked_violation_rate > 0.0 or completion_rate < 0.45

    if retrain_recommended:
        ev_id = uuid.uuid4()
        record_outbox_event_in_tx(
            db,
            event_id=ev_id,
            event_type="ShadowTopologyRetrainFlaggedEvent",
            stream_name="plumora:stream:domain_events",
            payload={
                "event_id": str(ev_id),
                "occurred_at": datetime.now(UTC).isoformat(),
                "domain_slug": domain_slug,
                "graph_version": dom.graph_version,
                "unmasked_validity_rate": unmasked_validity,
                "completion_rate": completion_rate,
            },
        )
        db.commit()
        relay_pending_outbox_events(db)
    retrain_sync_ok = _sync_retrain_flag(
        db,
        retrain_recommended=retrain_recommended,
        domain_slug=domain_slug,
        graph_version=dom.graph_version,
        unmasked_validity=unmasked_validity,
        masked_violation_rate=masked_violation_rate,
        completion_rate=completion_rate,
    )

    return {
        "domain_slug": domain_slug,
        "graph_version": dom.graph_version,
        "episodes_evaluated": n_eps,
        "total_steps": total_steps,
        "unmasked_validity_rate": unmasked_validity,
        "masked_violation_rate": masked_violation_rate,
        "completion_rate": completion_rate,
        "retrain_recommended": retrain_recommended,
        "retrain_sync_ok": retrain_sync_ok,
        "verdict": "WARNING_RETRAIN_RECOMMENDED" if retrain_recommended else "PASSED_ZERO_SHOT",
        "evaluated_model_version": evaluated_model_version,
        "used_fallback_checkpoint": used_fallback_checkpoint,
        "checkpoint_sha256": ckpt.sha256,
    }
