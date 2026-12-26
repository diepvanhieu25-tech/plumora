"""Helper dynamics for Unified SE Student Simulator v6.0 (ZPD Fatigue, Dropout, Hidden Aptitude & Completion)."""

from __future__ import annotations

from collections import deque
from typing import Any

import numpy as np

from plumora_rl.domain import EbbinghausMemoryModel, LearningMode
from plumora_rl.domain_graphs import SE_CLUSTERS, DomainGraphSpec, DomainNodeSpec


def sample_hidden_persona(
    rng: np.random.Generator,
) -> tuple[dict[str, float], float, float, float, float]:
    """Sample hidden learner persona: cluster aptitude vector, forget rate, code skill, cog load."""
    clusters = list(SE_CLUSTERS)
    order = rng.permutation(len(clusters))
    alpha_vec: dict[str, float] = {}
    alpha_vec[clusters[int(order[0])]] = float(rng.uniform(0.78, 0.92))
    alpha_vec[clusters[int(order[1])]] = float(rng.uniform(0.55, 0.65))
    for pos in order[2:]:
        alpha_vec[clusters[int(pos)]] = float(rng.uniform(0.22, 0.40))
    alpha_scalar = float(rng.uniform(0.42, 0.78))
    lambda_forget = float(rng.uniform(0.80, 1.25))
    beta_code = float(rng.uniform(0.35, 0.82))
    gamma_load = float(rng.uniform(0.04, 0.08))
    return alpha_vec, alpha_scalar, lambda_forget, beta_code, gamma_load


def get_node_alpha(
    node: DomainNodeSpec,
    graph: DomainGraphSpec,
    alpha_vec: dict[str, float],
    alpha_scalar: float,
    *,
    committed_branch: str | None = None,
) -> float:
    """Resolve latent aptitude for a concept node (zero leakage)."""
    if graph.path_mode != "se_adaptive":
        return alpha_scalar
    if node.is_core_spine or node.cluster == "core":
        vals = list(alpha_vec.values())
        return max(0.45, min(0.82, 0.65 * max(vals) + 0.35 * float(np.mean(vals))))
    raw = float(alpha_vec.get(node.cluster, alpha_scalar))
    if committed_branch is not None and node.cluster != committed_branch:
        return max(raw, 0.70 * float(alpha_vec.get(committed_branch, alpha_scalar)))
    return raw


def compute_session_fatigue(recent_outcomes: deque[int]) -> float:
    """Observed failure ratio across the learner's last 4 attempts in [0.0, 1.0]."""
    if not recent_outcomes:
        return 0.0
    fails = sum(1 - int(x) for x in recent_outcomes)
    return min(1.0, max(0.0, float(fails) / 4.0))


def compute_cluster_pass_rate(
    cluster: str,
    cluster_passes: dict[str, int],
    cluster_attempts: dict[str, int],
    *,
    alpha_vec: dict[str, float] | None = None,
) -> float:
    """Laplace-smoothed observed pass rate in an SDLC cluster (neutral prior = 0.50)."""
    if cluster == "core" and cluster_attempts:
        att = sum(cluster_attempts.values())
        pas = sum(cluster_passes.values())
        return float((pas + 1.0) / (att + 2.0))
    att = cluster_attempts.get(cluster, 0)
    pas = cluster_passes.get(cluster, 0)
    _ = alpha_vec  # strictly unused; kept only to guard signature compatibility
    return float((pas + 1.0) / (att + 2.0))


def seed_diagnostic_cluster_probes(
    rng: np.random.Generator,
    alpha_vec: dict[str, float],
    cluster_passes: dict[str, int],
    cluster_attempts: dict[str, int],
) -> None:
    """Simulate 6 noisy Cold-Start diagnostic quiz outcomes across clusters (observed history only)."""
    for cluster in SE_CLUSTERS:
        p = float(alpha_vec[cluster])
        for _ in range(6):
            cluster_attempts[cluster] = cluster_attempts.get(cluster, 0) + 1
            if bool(rng.random() < p):
                cluster_passes[cluster] = cluster_passes.get(cluster, 0) + 1


def compute_step_pass_probability(
    *,
    node: DomainNodeSpec,
    mode: int,
    depth_old: float,
    prereq_mean: float,
    node_alpha: float,
    beta_code: float,
    cognitive_load_pen: float,
    session_fatigue: float,
    is_se_adaptive: bool = False,
) -> float:
    """Compute latent pass probability including ZPD readiness and cognitive fatigue."""
    if mode == LearningMode.SPACED_REVIEW:
        return min(0.97, max(0.88, 0.88 + 0.12 * node_alpha - 0.05 * session_fatigue))

    tier_diff = float(node.tier) / 4.0
    fatigue_pen = (
        0.22 * session_fatigue if node.tier >= 3 else (0.10 * session_fatigue if node.tier == 2 else 0.0)
    )
    weak_pen = (
        0.22 * (0.45 - node_alpha) / 0.25
        if (is_se_adaptive and not node.is_core_spine and node_alpha < 0.45)
        else 0.0
    )
    if mode == LearningMode.CODE_PRACTICE:
        zpd_pen = 0.35 if depth_old < 0.25 else (0.10 if depth_old < 0.50 else 0.0)
        raw = 0.48 + 0.45 * beta_code - 0.15 * tier_diff - zpd_pen - cognitive_load_pen - fatigue_pen - 0.5 * weak_pen
        return min(0.95, max(0.15, raw))
    if mode == LearningMode.DEEP_PROBE:
        zpd_pen = 0.40 if depth_old < 0.25 else (0.12 if depth_old < 0.50 else 0.0)
        raw = (
            0.46
            + 0.40 * node_alpha * (1.0 - 0.4 * tier_diff)
            + 0.12 * prereq_mean
            - zpd_pen
            - cognitive_load_pen
            - fatigue_pen
            - weak_pen
        )
        return min(0.96, max(0.15, raw))

    raw = (
        0.48
        + 0.40 * node_alpha * (1.0 - 0.4 * tier_diff)
        + 0.12 * prereq_mean
        - cognitive_load_pen
        - fatigue_pen
        - weak_pen
    )
    return min(0.96, max(0.25, raw))


def update_frustration_state(
    *,
    frustration: float,
    passed: bool,
    mode: int,
    tier: int,
    session_fatigue: float,
) -> tuple[float, bool, bool]:
    """Update latent learner frustration; return (new_frustration, zpd_overload, dropped_out)."""
    if passed:
        relief = 0.50 if mode == LearningMode.SPACED_REVIEW else 0.35
        return max(0.0, frustration - relief), False, False
    zpd_overload = bool(session_fatigue >= 0.50 and tier >= 3 and mode != LearningMode.SPACED_REVIEW)
    delta = 0.11 + 0.02 * max(0, tier - 1) + (0.34 if zpd_overload else 0.0)
    new_f = float(frustration + delta)
    return new_f, zpd_overload, bool(new_f >= 1.0)


def apply_mastery_transition(
    *,
    v: int,
    m: int,
    passed: bool,
    score: float,
    depth_old: float,
    node: DomainNodeSpec,
    depth: np.ndarray,
    confidence: np.ndarray,
    stability: np.ndarray,
    dt: np.ndarray,
    code_score: np.ndarray,
    fail_streak: np.ndarray,
    friction: np.ndarray,
) -> None:
    """Mutate learner mastery, stability, confidence & friction arrays after one step."""
    if passed:
        dt[v] = 0.0
        fail_streak[v] = 0
        friction[v] = max(0.0, float(friction[v]) * 0.5)
        if m in (LearningMode.DEEP_PROBE, LearningMode.CODE_PRACTICE):
            for p in node.prerequisites:
                if depth[p] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                    dt[p] = max(0.0, float(dt[p]) * 0.65)
        if m == LearningMode.LEARN_NEW:
            target = 0.50 if (depth_old >= 0.25 or score >= 0.80) else 0.25
            depth[v] = max(depth[v], target)
            confidence[v] = max(confidence[v], 0.75 if target >= 0.50 else 0.65)
        elif m == LearningMode.DEEP_PROBE:
            if code_score[v] >= 1.0 or (depth_old >= 0.75 and not node.has_code_challenge):
                target = 1.00
            elif depth_old >= 0.50 or score >= 0.85:
                target = 0.75
            else:
                target = 0.60
            depth[v] = max(depth[v], target)
            confidence[v] = max(confidence[v], 0.95 if target >= 1.0 else (0.85 if target >= 0.75 else 0.75))
            stability[v] = EbbinghausMemoryModel.update_stability(float(stability[v]), score, passed=True)
        elif m == LearningMode.CODE_PRACTICE:
            code_score[v] = max(code_score[v], 1.0)
            target = 1.00 if depth[v] >= 0.75 else max(float(depth[v]), 0.50)
            depth[v] = max(depth[v], target)
            confidence[v] = max(confidence[v], 0.95 if target >= 1.0 else 0.75)
            stability[v] = EbbinghausMemoryModel.update_stability(
                float(stability[v]), min(1.0, score + 0.08), passed=True
            )
        elif m == LearningMode.SPACED_REVIEW:
            stability[v] = EbbinghausMemoryModel.update_stability(float(stability[v]), score, passed=True)
        return

    fail_streak[v] = min(5, int(fail_streak[v]) + 1)
    friction[v] = min(1.0, float(friction[v]) + 0.25)
    if m == LearningMode.LEARN_NEW and depth_old == 0.0 and score >= 0.45:
        depth[v] = 0.25
        confidence[v] = max(confidence[v], 0.65)
    elif depth[v] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
        stability[v] = EbbinghausMemoryModel.update_stability(float(stability[v]), score, passed=False)


def maybe_seed_core_spine_prior(
    graph: DomainGraphSpec,
    depth: np.ndarray,
    confidence: np.ndarray,
    stability: np.ndarray,
    dt: np.ndarray,
    code_score: np.ndarray | None = None,
    *,
    full_mastery: bool = True,
) -> None:
    """Curriculum Stage-0/1 only: seed Core Spine so RL observes branch wins & retention early."""
    core_nodes = [n for n in graph.nodes if n.is_core_spine]
    target_nodes = core_nodes if full_mastery else core_nodes[: min(4, len(core_nodes))]
    for n in target_nodes:
        i = n.node_idx
        if full_mastery:
            depth[i] = 1.0
            confidence[i] = 0.92
            stability[i] = 4.0
            dt[i] = 0.25
            if code_score is not None:
                code_score[i] = 1.0
        else:
            depth[i] = 0.75
            confidence[i] = 0.82
            stability[i] = 3.5
            dt[i] = 0.5


def maybe_seed_placement_cleared_prior(
    rng: np.random.Generator,
    graph: DomainGraphSpec,
    depth: np.ndarray,
    confidence: np.ndarray,
    stability: np.ndarray,
    dt: np.ndarray,
    placement_cleared: np.ndarray,
) -> None:
    """Seed 1..3 early nodes at placement_cleared (depth=0.50), unlocking children at 0.50 (v6.1)."""
    k_seed = int(rng.integers(1, min(4, len(graph.nodes)) + 1))
    for _ in range(k_seed):
        cands = [
            n.node_idx
            for n in graph.nodes
            if float(depth[n.node_idx]) < 0.50
            and n.tier <= 2
            and all(
                float(depth[p]) >= 0.75 or (bool(placement_cleared[p]) and float(depth[p]) >= 0.50)
                for p in n.prerequisites
            )
        ]
        if not cands:
            break
        idx = int(rng.choice(cands))
        depth[idx] = 0.50
        placement_cleared[idx] = True
        confidence[idx] = float(rng.uniform(0.65, 0.80))
        stability[idx] = float(rng.uniform(3.0, 4.0))
        dt[idx] = float(rng.uniform(0.25, 1.5))


def resolve_se_active_branch(
    graph: DomainGraphSpec,
    depth: np.ndarray,
    *,
    committed_branch: str | None = None,
) -> tuple[str | None, list[int] | None]:
    """Observable-only Core-First + Sticky Specialization Cluster for se_adaptive_master."""
    if graph.path_mode != "se_adaptive":
        return None, None
    core_idxs = [n.node_idx for n in graph.nodes if n.is_core_spine]
    if any(float(depth[i]) < 0.75 for i in core_idxs):
        return None, core_idxs
    if committed_branch is not None:
        targets = [n.node_idx for n in graph.nodes if n.is_core_spine or n.cluster == committed_branch]
        return committed_branch, targets
    return None, None


def evaluate_goal_completion(
    *,
    graph: DomainGraphSpec,
    depth: np.ndarray,
    retention: np.ndarray,
    goal_mask_indices: set[int],
    alpha_vec: dict[str, float],
    active_branch: str | None = None,
) -> dict[str, Any]:
    """Check Scenario A (se_adaptive) vs Scenario B/C (focused) completion & aptitude alignment."""
    strongest_cluster = max(SE_CLUSTERS, key=lambda c: alpha_vec.get(c, 0.0))
    if graph.path_mode != "se_adaptive":
        idxs = sorted(goal_mask_indices)
        mastered = bool(
            all(float(depth[i]) >= 1.0 for i in idxs)
            and all(float(retention[i]) >= 0.65 for i in idxs)
        )
        return {
            "goal_mastered": mastered,
            "core_retention_mean": float(np.mean(retention)),
            "completed_branch_cluster": graph.slug,
            "strongest_alpha_cluster": strongest_cluster,
            "aptitude_branch_aligned": True,
        }

    core_idxs = [n.node_idx for n in graph.nodes if n.is_core_spine]
    core_ret_mean = float(np.mean([float(retention[i]) for i in core_idxs])) if core_idxs else 1.0
    core_ok = bool(
        all(float(depth[i]) >= 1.0 for i in core_idxs)
        and all(float(retention[i]) >= 0.65 for i in core_idxs)
    )
    completed_clusters: list[str] = []
    cluster_progress: dict[str, float] = {}
    for cluster in SE_CLUSTERS:
        c_idxs = [n.node_idx for n in graph.nodes if n.cluster == cluster]
        if not c_idxs:
            continue
        cluster_progress[cluster] = float(np.mean([float(depth[i]) for i in c_idxs]))
        if all(float(depth[i]) >= 1.0 and float(retention[i]) >= 0.65 for i in c_idxs):
            completed_clusters.append(cluster)

    if active_branch is not None:
        mastered = core_ok and (active_branch in completed_clusters)
        chosen_branch = active_branch
    else:
        mastered = core_ok and bool(completed_clusters)
        chosen_branch = (
            max(completed_clusters, key=lambda c: alpha_vec.get(c, 0.0))
            if completed_clusters
            else max(cluster_progress, key=lambda c: cluster_progress[c], default=strongest_cluster)
        )
    max_alpha = max(alpha_vec.values()) if alpha_vec else 0.0
    aligned = bool(
        chosen_branch == strongest_cluster
        or alpha_vec.get(chosen_branch, 0.0) >= max_alpha - 0.05
    )
    return {
        "goal_mastered": mastered,
        "core_retention_mean": round(core_ret_mean, 4),
        "completed_branch_cluster": chosen_branch,
        "strongest_alpha_cluster": strongest_cluster,
        "aptitude_branch_aligned": aligned,
    }
