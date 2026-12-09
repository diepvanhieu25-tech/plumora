"""GNN-PPO Serving, 3-Step Rollout & Policy Guardrail Service (PL3-GUARD-01)."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

import numpy as np
from plumora_rl.domain import (
    MODE_NAMES,
    EbbinghausMemoryModel,
    GraphObservation,
    GraphObservationBuilder,
    LearningMode,
    NodeCompetencyInput,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
)
from plumora_rl.inference import NumpyGnnPredictor
from sqlalchemy.orm import Session

from app.modules.assessment.schemas_v2 import (
    V2PlannedStep,
    V2RecommendationResponse,
    V2RecommendedAction,
)
from app.modules.recommendation.gnn_loader import load_verified_gnn_checkpoint
from app.modules.recommendation.guardrail import select_guarded_action_from_obs
from app.modules.recommendation.rationale_builder import PedagogicalRationaleBuilder
from app.modules.recommendation.services.feature_store import (
    _get_active_model_meta,
    _raw_comp_redis_key,
    _read_through_raw_competencies,
    _read_through_state_and_goals,
    _record_recommendation_log_safe,
    compute_live_cluster_and_fatigue_signals,
    invalidate_active_model_cache,
    publish_active_model_pointer,
)
from app.shared.contracts.adapters import (
    get_competency_reader_port,
    get_content_catalog_port,
)
from app.shared.contracts.dtos import (
    ConceptNodeDTO,
    DomainTopologyDTO,
    UserNodeCompetencyDTO,
)
from app.shared.contracts.ports import CompetencyReaderPort, ContentCatalogPort

__all__ = [
    "_raw_comp_redis_key",
    "_read_through_raw_competencies",
    "build_domain_graph_observation",
    "invalidate_active_model_cache",
    "publish_active_model_pointer",
    "recommend_gnn_ppo_v2",
]

logger = logging.getLogger(__name__)


def _resolve_goal_target_slugs_safe(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
) -> list[str] | None:
    """Safely read personal target_concept_slugs from assess_svc.user_learning_paths if accessible."""
    try:
        from sqlalchemy import select

        from app.db.models import UserLearningPathModel

        with db.begin_nested():
            row = db.scalars(
                select(UserLearningPathModel).where(
                    UserLearningPathModel.user_id == user_id,
                    UserLearningPathModel.domain_slug == domain_slug,
                )
            ).first()
            if row is not None and row.goal_type == "target_concept" and row.target_concept_slugs_json:
                return [str(s) for s in row.target_concept_slugs_json]
    except Exception:  # noqa: BLE001
        return None
    return None


def build_domain_graph_observation(
    topology: DomainTopologyDTO,
    comp_map: dict[str, UserNodeCompetencyDTO],
    *,
    now: datetime | None = None,
    simulated_time_offset_days: float = 0.0,
    goal_target_slugs: list[str] | None = None,
    cluster_pass_rates: dict[str, float] | None = None,
    session_fatigue_signal: float = 0.0,
) -> GraphObservation:
    """Build canonical (N, 14) GraphObservation + normalized adjacencies via GraphObservationBuilder."""
    eval_now = now if now is not None else datetime.now(UTC)
    c_rates = cluster_pass_rates or {}
    inputs: list[NodeCompetencyInput] = []
    for n in topology.nodes:
        c = comp_map.get(n.concept_slug)
        fail_streak_norm = min(1.0, float(getattr(c, "fail_streak", 0)) / 3.0) if c else 0.0
        hint_rate = float(getattr(c, "hint_usage_rate", 0.0)) if c else 0.0
        avg_lat = float(getattr(c, "avg_latency_ms", 0)) if c else 0.0
        friction = min(1.0, 0.6 * hint_rate + 0.4 * min(1.0, avg_lat / 60000.0)) if c else 0.0
        raw_depth = float(c.depth_level_norm) if c else 0.0
        verified_tier = int(getattr(c, "highest_verified_tier", 0) or 0) if c else 0
        # Parity guard with INV-SEQ-05: prevent recommending Code_Practice on legacy/unverified 0.75 nodes locked from Lab
        effective_depth = min(raw_depth, 0.65) if (0.75 <= raw_depth < 1.0 and verified_tier < 5) else raw_depth
        inputs.append(
            NodeCompetencyInput(
                concept_slug=n.concept_slug,
                node_idx=n.node_idx,
                tier=n.tier,
                prerequisites=n.prerequisites,
                depth_level_norm=effective_depth,
                confidence=c.confidence if c else 0.0,
                stability_s=c.stability_s if c else EbbinghausMemoryModel.INITIAL_STABILITY_DAYS,
                last_practiced_at=c.last_practiced_at if c else None,
                code_practice_score=c.code_practice_score if c else 0.0,
                has_code_challenge=n.has_code_challenge,
                is_shared=n.is_shared,
                fail_streak_norm=fail_streak_norm,
                hint_latency_friction=friction,
                cluster_pass_rate=float(c_rates.get(n.concept_slug, 0.5)),
                session_fatigue_signal=float(session_fatigue_signal),
                placement_cleared=bool(getattr(c, "placement_cleared", False)) if c else False,
            )
        )
    return GraphObservationBuilder.build(
        inputs,
        now=eval_now,
        simulated_time_offset_days=simulated_time_offset_days,
        goal_target_slugs=goal_target_slugs,
    )


def _fallback_recommendation(
    domain_slug: str,
    ordered_nodes: list[ConceptNodeDTO],
    obs: GraphObservation,
    comp_map: dict[str, UserNodeCompetencyDTO],
    state_source: str,
    snapshot: list[list[float]],
) -> V2RecommendationResponse:
    """Deterministic pedagogical fallback when checkpoint is missing/corrupt (never labeled gnn_ppo)."""
    feats = obs.node_features
    needs_review_mask = feats[:, NodeFeatureIdx.NEEDS_REVIEW] > 0.5
    retention_vec = feats[:, NodeFeatureIdx.RETENTION]

    if bool(np.any(needs_review_mask)):
        masked_ret = np.where(needs_review_mask, retention_vec, np.inf)
        idx = int(np.argmin(masked_ret))
        target = ordered_nodes[idx]
        reason = PedagogicalRationaleBuilder.build_reason(
            target_node=target,
            mode=LearningMode.SPACED_REVIEW,
            all_nodes=ordered_nodes,
            comp_map=comp_map,
            retention=float(retention_vec[idx]),
        )
        return V2RecommendationResponse(
            domain_slug=domain_slug,
            status="active",
            recommended_action=V2RecommendedAction(
                concept_slug=target.concept_slug,
                title=target.title,
                tier=target.tier,
                learning_mode=MODE_NAMES[LearningMode.SPACED_REVIEW],
                reason_vi=reason,
            ),
            policy_source="fallback_rule",
            state_source=state_source,
            guardrail_applied=True,
            retention_alert=True,
            checkpoint_sha256="",
            node_features_snapshot=snapshot,
        )

    eligible_incomplete = [
        (i, n)
        for i, n in enumerate(ordered_nodes)
        if feats[i, NodeFeatureIdx.IS_ELIGIBLE] > 0.5 and feats[i, NodeFeatureIdx.DEPTH_NORM] < 1.0
    ]
    if not eligible_incomplete:
        return V2RecommendationResponse(
            domain_slug=domain_slug,
            status="completed",
            recommended_action=None,
            policy_source="fallback_rule",
            state_source=state_source,
            guardrail_applied=True,
            retention_alert=False,
            checkpoint_sha256="",
            node_features_snapshot=snapshot,
        )

    idx, target = min(
        eligible_incomplete,
        key=lambda pair: (
            pair[1].tier,
            float(feats[pair[0], NodeFeatureIdx.DEPTH_NORM]),
            pair[1].node_idx,
        ),
    )
    depth = float(feats[idx, NodeFeatureIdx.DEPTH_NORM])
    code_sc = float(feats[idx, NodeFeatureIdx.CODE_SCORE])
    if depth >= 0.75 and target.has_code_challenge and code_sc < 1.0:
        mode = LearningMode.CODE_PRACTICE
    elif depth >= 0.25:
        mode = LearningMode.DEEP_PROBE
    else:
        mode = LearningMode.LEARN_NEW

    reason = PedagogicalRationaleBuilder.build_reason(
        target_node=target,
        mode=mode,
        all_nodes=ordered_nodes,
        comp_map=comp_map,
        retention=float(retention_vec[idx]),
    )
    factors = PedagogicalRationaleBuilder.build_decision_factors(
        target_node=target,
        mode=mode,
        all_nodes=ordered_nodes,
        comp_map=comp_map,
        retention=float(retention_vec[idx]),
    )
    return V2RecommendationResponse(
        domain_slug=domain_slug,
        status="active",
        recommended_action=V2RecommendedAction(
            concept_slug=target.concept_slug,
            title=target.title,
            tier=target.tier,
            learning_mode=MODE_NAMES[mode],
            reason_vi=reason,
        ),
        policy_source="fallback_rule",
        state_source=state_source,
        guardrail_applied=True,
        retention_alert=False,
        checkpoint_sha256="",
        node_features_snapshot=snapshot,
        decision_factors=factors,
    )



def _project_planned_steps(
    *,
    ordered_nodes: list[ConceptNodeDTO],
    obs: GraphObservation,
    ckpt: NumpyGnnPredictor | None,
    first_v: int,
    first_mode: LearningMode,
    max_steps: int = 3,
) -> list[V2PlannedStep]:
    """Project a 3-step adaptive learning path from current state using GNN-PPO + PolicyGuardrail."""
    steps: list[V2PlannedStep] = []
    sim_feats = obs.node_features.copy()
    cur_v, cur_mode = first_v, first_mode

    for step_idx in range(1, max_steps + 1):
        node = ordered_nodes[cur_v]
        est_min, goal_summary = PedagogicalRationaleBuilder.goal_summary_for_mode(cur_mode)
        steps.append(
            V2PlannedStep(
                step_order=step_idx,
                concept_slug=node.concept_slug,
                title=node.title,
                tier=node.tier,
                learning_mode=MODE_NAMES[cur_mode],
                estimated_minutes=est_min,
                goal_summary=goal_summary,
            )
        )
        if step_idx >= max_steps:
            break

        # Advance simulated state cleanly for next step projection
        if cur_mode == LearningMode.SPACED_REVIEW:
            sim_feats[cur_v, NodeFeatureIdx.RETENTION] = 1.0
            sim_feats[cur_v, NodeFeatureIdx.NEEDS_REVIEW] = 0.0
        elif cur_mode == LearningMode.LEARN_NEW:
            sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM] = max(
                float(sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM]), 0.50
            )
        elif cur_mode == LearningMode.DEEP_PROBE:
            sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM] = max(
                float(sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM]), 0.75
            )
        else:
            sim_feats[cur_v, NodeFeatureIdx.CODE_SCORE] = 1.0
            if float(sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM]) >= 0.75:
                sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM] = 1.0
            else:
                sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM] = max(
                    float(sim_feats[cur_v, NodeFeatureIdx.DEPTH_NORM]), 0.50
                )

        # Recompute eligibility based on simulated depths
        slug_to_idx = {n.concept_slug: i for i, n in enumerate(ordered_nodes)}
        for idx, n in enumerate(ordered_nodes):
            prereqs_ok = all(
                float(sim_feats[slug_to_idx[p], NodeFeatureIdx.DEPTH_NORM]) >= 0.75
                for p in n.prerequisites
                if p in slug_to_idx
            )
            sim_feats[idx, NodeFeatureIdx.IS_ELIGIBLE] = 1.0 if prereqs_ok else 0.0

        depths = sim_feats[:, NodeFeatureIdx.DEPTH_NORM]
        needs_rev = sim_feats[:, NodeFeatureIdx.NEEDS_REVIEW] > 0.5
        if bool(np.all(depths >= 0.75)) and not bool(np.any(needs_rev)):
            break

        sim_obs = GraphObservation(
            node_features=sim_feats,
            adj_in=obs.adj_in,
            adj_out=obs.adj_out,
            node_order=obs.node_order,
            has_code_challenge=obs.has_code_challenge,
        )
        if ckpt is not None:
            nxt_logits = ckpt.predict_logits(sim_obs.node_features, sim_obs.adj_in, sim_obs.adj_out)
            cur_v, nxt_m_int, _, _ = select_guarded_action_from_obs(nxt_logits, sim_obs)
            cur_mode = LearningMode(nxt_m_int)
        else:
            valid_mask = PolicyGuardrailStrategy.compute_valid_action_mask(sim_obs)
            valid_pairs = np.argwhere(valid_mask)
            if len(valid_pairs) == 0:
                break
            cur_v = int(valid_pairs[0][0])
            cur_mode = LearningMode(int(valid_pairs[0][1]))

    return steps


def recommend_gnn_ppo_v2(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    *,
    checkpoint_path_override: str | None = None,
    manifest_path_override: str | None = None,
    content_port: ContentCatalogPort | None = None,
    competency_port: CompetencyReaderPort | None = None,
) -> V2RecommendationResponse:
    """Serve GNN-PPO with shared PolicyGuardrailStrategy, Hexagonal Ports & Time-Aware Feature Store."""
    c_port = content_port if content_port is not None else get_content_catalog_port(db)
    u_port = competency_port if competency_port is not None else get_competency_reader_port(db)

    topology = c_port.get_domain_topology(domain_slug)
    if topology is None or not topology.nodes:
        return V2RecommendationResponse(
            domain_slug=domain_slug,
            status="completed",
            recommended_action=None,
            policy_source="completed",
            state_source="postgres_fallback",
            guardrail_applied=False,
            retention_alert=False,
            checkpoint_sha256="",
            node_features_snapshot=[],
        )

    ordered_nodes = sorted(topology.nodes, key=lambda n: n.node_idx)
    comp_map, port_goal_targets, state_source = _read_through_state_and_goals(
        user_id, domain_slug, topology, u_port
    )
    goal_targets = port_goal_targets or _resolve_goal_target_slugs_safe(db, user_id, domain_slug)
    cluster_rates, fatigue_sig = compute_live_cluster_and_fatigue_signals(db, user_id, topology)

    obs = build_domain_graph_observation(
        topology,
        comp_map,
        goal_target_slugs=goal_targets,
        cluster_pass_rates=cluster_rates,
        session_fatigue_signal=fatigue_sig,
    )
    snapshot = [[round(float(val), 4) for val in row] for row in obs.node_features.tolist()]

    # Completed check: all nodes reached 1.00 Mastery (or >=0.75 if no Engineering Lab) and no node needs_review
    depths = obs.node_features[:, NodeFeatureIdx.DEPTH_NORM]
    needs_rev = obs.node_features[:, NodeFeatureIdx.NEEDS_REVIEW] > 0.5
    node_complete = np.where(obs.has_code_challenge, depths >= 1.0, depths >= 0.75)
    if bool(np.all(node_complete)) and not bool(np.any(needs_rev)):
        done_resp = V2RecommendationResponse(
            domain_slug=domain_slug,
            status="completed",
            recommended_action=None,
            policy_source="completed",
            state_source=state_source,
            guardrail_applied=False,
            retention_alert=False,
            checkpoint_sha256="",
            node_features_snapshot=snapshot,
        )
        _record_recommendation_log_safe(
            db, user_id, done_resp, graph_version=topology.graph_version
        )
        return done_resp

    ckpt: NumpyGnnPredictor | None = None
    if checkpoint_path_override is not None or manifest_path_override is not None:
        ckpt = load_verified_gnn_checkpoint(
            checkpoint_path_override=checkpoint_path_override,
            manifest_path_override=manifest_path_override,
        )
    else:
        active_meta = _get_active_model_meta(db)
        if active_meta is not None:
            ckpt = load_verified_gnn_checkpoint(
                checkpoint_path_override=active_meta[0],
                expected_sha256_override=active_meta[1],
            )
        if ckpt is None:
            ckpt = load_verified_gnn_checkpoint()

    if ckpt is None:
        fb_resp = _fallback_recommendation(
            domain_slug=domain_slug,
            ordered_nodes=ordered_nodes,
            obs=obs,
            comp_map=comp_map,
            state_source=state_source,
            snapshot=snapshot,
        )
        _record_recommendation_log_safe(db, user_id, fb_resp)
        return fb_resp

    logits = ckpt.predict_logits(obs.node_features, obs.adj_in, obs.adj_out)
    predicted_value_v = float(ckpt.predict_value(obs.node_features, obs.adj_in, obs.adj_out))
    sel_v, sel_m_int, policy_source, guardrail_applied = select_guarded_action_from_obs(logits, obs)
    sel_mode = LearningMode(sel_m_int)
    valid_mask = PolicyGuardrailStrategy.compute_valid_action_mask(obs)
    masked_flat = np.where(valid_mask, logits, -1e9).reshape(-1).astype(np.float64)
    exp_m = np.exp(masked_flat - float(np.max(masked_flat)))
    sum_m = float(np.sum(exp_m))
    if sum_m > 0.0 and np.isfinite(sum_m):
        probs_m = exp_m / sum_m
        behavior_prob = max(1e-6, min(1.0, float(probs_m[sel_v * len(MODE_NAMES) + sel_m_int])))
        pos = probs_m[probs_m > 1e-12]
        policy_entropy = float(-np.sum(pos * np.log(pos)))
    else:
        behavior_prob = 1.0
        policy_entropy = 0.0
    selected_node = ordered_nodes[sel_v]
    retention_alert = bool(np.any(needs_rev))

    reason_vi = PedagogicalRationaleBuilder.build_reason(
        target_node=selected_node,
        mode=sel_mode,
        all_nodes=ordered_nodes,
        comp_map=comp_map,
        retention=float(obs.node_features[sel_v, NodeFeatureIdx.RETENTION]),
    )
    factors = PedagogicalRationaleBuilder.build_decision_factors(
        target_node=selected_node,
        mode=sel_mode,
        all_nodes=ordered_nodes,
        comp_map=comp_map,
        retention=float(obs.node_features[sel_v, NodeFeatureIdx.RETENTION]),
        is_goal_node=float(obs.node_features[sel_v, NodeFeatureIdx.IS_GOAL_PATH]) > 0.5,
        has_custom_goal=bool(goal_targets),
    )
    planned_steps = _project_planned_steps(
        ordered_nodes=ordered_nodes,
        obs=obs,
        ckpt=ckpt,
        first_v=sel_v,
        first_mode=sel_mode,
    )

    resp = V2RecommendationResponse(
        domain_slug=domain_slug,
        status="active",
        recommended_action=V2RecommendedAction(
            concept_slug=selected_node.concept_slug,
            title=selected_node.title,
            tier=selected_node.tier,
            learning_mode=MODE_NAMES[sel_mode],
            reason_vi=reason_vi,
        ),
        planned_next_steps=planned_steps,
        decision_factors=factors,
        policy_source=policy_source,
        state_source=state_source,
        guardrail_applied=guardrail_applied,
        retention_alert=retention_alert,
        checkpoint_sha256=ckpt.sha256,
        node_features_snapshot=snapshot,
        behavior_prob=round(behavior_prob, 6),
        predicted_value_v=round(predicted_value_v, 4),
        policy_entropy=round(policy_entropy, 4),
    )
    _record_recommendation_log_safe(
        db,
        user_id,
        resp,
        graph_version=topology.graph_version,
        predicted_value_v=predicted_value_v,
        unmasked_valid=not guardrail_applied,
        behavior_prob=behavior_prob,
    )
    return resp
