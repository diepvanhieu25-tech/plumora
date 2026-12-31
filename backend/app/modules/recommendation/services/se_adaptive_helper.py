"""Helper for 33-node se_adaptive goal phasing, snooze masking & alternative action selection."""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
from plumora_rl.domain import (
    MODE_NAMES,
    NUM_MODES,
    GraphObservation,
    LearningMode,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
)

from app.modules.assessment.schemas_v2 import (
    ClusterAccuracyStatOut,
    V2RecommendationResponse,
    V2RecommendedAction,
)
from app.modules.recommendation.rationale_builder import PedagogicalRationaleBuilder
from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO

CORE_SPINE_SLUGS: tuple[str, ...] = (
    "net-internet",
    "os-basics",
    "web-http",
    "db-relational",
    "docker-containers",
    "api-rest",
)


def resolve_se_adaptive_goals_and_phase(
    ordered_nodes: list[ConceptNodeDTO],
    comp_map: dict[str, UserNodeCompetencyDTO],
    cluster_rates: dict[str, float],
    *,
    preferred_cluster_slug: str | None = None,
) -> tuple[list[str] | None, str, str | None]:
    """Return (goal_target_slugs, se_phase, recommended_cluster) for unified 33-node SE graph.

    Phase 1 (`core_spine`): lock targets to incomplete 6 Core Spine concepts.
    Phase 2 (`specialization`):
      1. If `preferred_cluster_slug` is set and incomplete, stay strictly sticky to it.
      2. If `preferred_cluster_slug` is set and now 100% mastered, auto-advance to the next
         incomplete branch with highest (cluster_pass_rate, -canonical_idx) until 33/33 done.
      3. Otherwise if learner started any incomplete branch (depth >= 0.25), stay sticky to
         the best one (deterministic canonical tie-break, NOT reverse alphabetical).
      4. Otherwise return `goal_targets=None` so the Phase 1 -> 2 transition invites choosing.
    """
    node_slugs = {n.concept_slug for n in ordered_nodes}
    core_slugs = [s for s in CORE_SPINE_SLUGS if s in node_slugs]
    core_incomplete = any(
        (comp_map.get(s) is None or float(comp_map[s].depth_level_norm) < 0.75)
        for s in core_slugs
    )
    if core_incomplete:
        return core_slugs, "core_spine", "core"

    core_set = set(core_slugs)
    clusters = ("backend", "frontend", "devops", "data_engineering", "testing_qa")
    incomplete_clusters: list[tuple[int, str, bool]] = []
    for idx, c_name in enumerate(clusters):
        c_nodes = [n for n in ordered_nodes if n.concept_slug not in core_set and n.sdlc_cluster == c_name]
        if not c_nodes:
            continue
        incomplete = [
            n
            for n in c_nodes
            if (
                comp_map.get(n.concept_slug) is None
                or float(comp_map[n.concept_slug].depth_level_norm)
                < (1.0 if n.has_code_challenge else 0.75)
            )
        ]
        if not incomplete:
            continue
        has_started = any(
            (c := comp_map.get(n.concept_slug)) is not None and float(c.depth_level_norm) >= 0.25
            for n in c_nodes
        )
        incomplete_clusters.append((idx, c_name, has_started))

    if not incomplete_clusters:
        return None, "specialization", None

    pref_clean = preferred_cluster_slug.strip().lower() if preferred_cluster_slug else None
    if pref_clean and any(c_name == pref_clean for _, c_name, _ in incomplete_clusters):
        best_cluster = pref_clean
    else:
        started_candidates = [
            (float(cluster_rates.get(c_name, 0.5)), -idx, c_name)
            for idx, c_name, started in incomplete_clusters
            if started
        ]
        if started_candidates:
            _, _, best_cluster = max(started_candidates)
        elif pref_clean:
            # Preferred cluster reached 100% -> auto-advance to next incomplete branch until 33/33
            remaining = [
                (float(cluster_rates.get(c_name, 0.5)), -idx, c_name)
                for idx, c_name, _ in incomplete_clusters
            ]
            _, _, best_cluster = max(remaining)
        else:
            return None, "specialization", None

    spec_slugs = [n.concept_slug for n in ordered_nodes if n.sdlc_cluster == best_cluster]
    return list(dict.fromkeys([*core_slugs, *spec_slugs])), "specialization", best_cluster


def has_completed_any_se_specialization_cluster(
    ordered_nodes: list[ConceptNodeDTO],
    comp_map: dict[str, UserNodeCompetencyDTO],
) -> bool:
    """Return True if at least one Phase 2 specialization cluster has reached 100% completion."""
    node_slugs = {n.concept_slug for n in ordered_nodes}
    core_set = {s for s in CORE_SPINE_SLUGS if s in node_slugs}
    for c_name in ("backend", "frontend", "devops", "data_engineering", "testing_qa"):
        c_nodes = [n for n in ordered_nodes if n.concept_slug not in core_set and n.sdlc_cluster == c_name]
        if not c_nodes:
            continue
        if all(
            (c := comp_map.get(n.concept_slug)) is not None
            and float(c.depth_level_norm) >= (1.0 if n.has_code_challenge else 0.75)
            for n in c_nodes
        ):
            return True
    return False


def build_cluster_attempt_stats(
    counts: dict[str, tuple[int, int]] | None,
) -> dict[str, ClusterAccuracyStatOut]:
    """Convert (passed, total) counts into UI-safe accuracy stats with None for unmeasured clusters."""
    keys = ("core", "backend", "frontend", "devops", "data_engineering", "testing_qa")
    src = counts or {}
    out: dict[str, ClusterAccuracyStatOut] = {}
    for k in keys:
        p, t = src.get(k, (0, 0))
        out[k] = ClusterAccuracyStatOut(
            passed=int(p),
            total=int(t),
            raw_accuracy_pct=round((int(p) / int(t)) * 100) if int(t) > 0 else None,
        )
    return out


def build_fallback_recommendation(
    domain_slug: str,
    ordered_nodes: list[ConceptNodeDTO],
    obs: GraphObservation,
    comp_map: dict[str, UserNodeCompetencyDTO],
    state_source: str,
    snapshot: list[list[float]],
    attempt_stats: dict[str, ClusterAccuracyStatOut] | None = None,
    *,
    se_phase: str | None = None,
    recommended_cluster: str | None = None,
    se_phase1_transition_pending: bool = False,
    cluster_pass_rates: dict[str, float] | None = None,
    session_fatigue_signal: float = 0.0,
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
                target_domain_slug=target.domain_slug,
            ),
            policy_source="fallback_rule",
            state_source=state_source,
            guardrail_applied=True,
            retention_alert=True,
            checkpoint_sha256="",
            node_features_snapshot=snapshot,
            se_phase=se_phase,
            recommended_cluster=recommended_cluster,
            se_phase1_transition_pending=se_phase1_transition_pending,
            cluster_pass_rates=cluster_pass_rates or {},
            cluster_attempt_stats=attempt_stats or {},
            session_fatigue_signal=session_fatigue_signal,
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
            se_phase=se_phase,
            recommended_cluster=recommended_cluster,
            se_phase1_transition_pending=se_phase1_transition_pending,
            cluster_pass_rates=cluster_pass_rates or {},
            cluster_attempt_stats=attempt_stats or {},
            session_fatigue_signal=session_fatigue_signal,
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
            target_domain_slug=target.domain_slug,
        ),
        policy_source="fallback_rule",
        state_source=state_source,
        guardrail_applied=True,
        retention_alert=False,
        checkpoint_sha256="",
        node_features_snapshot=snapshot,
        decision_factors=factors,
        se_phase=se_phase,
        recommended_cluster=recommended_cluster,
        se_phase1_transition_pending=se_phase1_transition_pending,
        cluster_pass_rates=cluster_pass_rates or {},
        cluster_attempt_stats=attempt_stats or {},
        session_fatigue_signal=session_fatigue_signal,
    )


def build_snooze_masked_observation(
    obs: GraphObservation,
    ordered_nodes: list[ConceptNodeDTO],
    comp_map: dict[str, UserNodeCompetencyDTO],
    *,
    now: datetime | None = None,
) -> tuple[GraphObservation, set[str]]:
    """Return a guardrail observation copy where actively snoozed nodes bypass forced review."""
    eval_now = now or datetime.now(UTC)
    snoozed_indices: list[int] = []
    snoozed_slugs: set[str] = set()
    for idx, node in enumerate(ordered_nodes):
        c = comp_map.get(node.concept_slug)
        sn_until = getattr(c, "review_snoozed_until", None) if c is not None else None
        if sn_until is not None:
            sn_aware = sn_until if sn_until.tzinfo is not None else sn_until.replace(tzinfo=UTC)
            if sn_aware > eval_now:
                snoozed_indices.append(idx)
                snoozed_slugs.add(node.concept_slug)

    if not snoozed_indices:
        return obs, snoozed_slugs

    feats = obs.node_features.copy()
    for idx in snoozed_indices:
        feats[idx, NodeFeatureIdx.NEEDS_REVIEW] = 0.0
        feats[idx, NodeFeatureIdx.RETENTION] = max(float(feats[idx, NodeFeatureIdx.RETENTION]), 0.72)

    return (
        GraphObservation(
            node_features=feats,
            adj_in=obs.adj_in,
            adj_out=obs.adj_out,
            node_order=obs.node_order,
            has_code_challenge=obs.has_code_challenge,
        ),
        snoozed_slugs,
    )


def select_alternative_non_review_action(
    logits: np.ndarray,
    obs: GraphObservation,
    sel_mode: LearningMode,
) -> tuple[int, LearningMode] | None:
    """When primary action is Spaced_Review, pick highest-logit valid non-review action."""
    if sel_mode != LearningMode.SPACED_REVIEW:
        return None
    valid_mask = PolicyGuardrailStrategy.compute_valid_action_mask(obs).copy()
    valid_mask[:, int(LearningMode.SPACED_REVIEW)] = False
    if not bool(np.any(valid_mask)):
        return None
    masked = np.where(valid_mask, logits, -1e9).reshape(-1)
    flat_idx = int(np.argmax(masked))
    return flat_idx // NUM_MODES, LearningMode(flat_idx % NUM_MODES)


def build_alternative_recommended_action(
    logits: np.ndarray,
    obs: GraphObservation,
    sel_mode: LearningMode,
    ordered_nodes: list[ConceptNodeDTO],
    comp_map: dict[str, UserNodeCompetencyDTO],
) -> V2RecommendedAction | None:
    """When primary action is Spaced_Review, return highest-logit valid non-review V2RecommendedAction."""
    pair = select_alternative_non_review_action(logits, obs, sel_mode)
    if pair is None:
        return None
    alt_v, alt_mode = pair
    alt_node = ordered_nodes[alt_v]
    return V2RecommendedAction(
        concept_slug=alt_node.concept_slug,
        title=alt_node.title,
        tier=alt_node.tier,
        learning_mode=MODE_NAMES[alt_mode],
        reason_vi=PedagogicalRationaleBuilder.build_reason(
            target_node=alt_node,
            mode=alt_mode,
            all_nodes=ordered_nodes,
            comp_map=comp_map,
            retention=float(obs.node_features[alt_v, NodeFeatureIdx.RETENTION]),
        ),
        target_domain_slug=alt_node.domain_slug,
    )


def map_node_cluster_rates_for_topology(
    topology_nodes: list[ConceptNodeDTO],
    cluster_pass_rates: dict[str, float],
    default_domain_slug: str,
) -> dict[str, float]:
    """Expand cluster_pass_rates dict (by cluster name) to per-concept_slug dict."""
    if not cluster_pass_rates:
        return {}
    return {
        n.concept_slug: float(
            cluster_pass_rates.get(
                n.sdlc_cluster or default_domain_slug,
                cluster_pass_rates.get(default_domain_slug, 0.5),
            )
        )
        for n in topology_nodes
    }
