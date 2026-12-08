"""Heuristic baselines, Policy Guardrail adapter, and episode statistics for Phase 3/5 Evaluation."""

from __future__ import annotations

from typing import Any

import numpy as np

from plumora_rl.domain import LearningMode, NodeFeatureIdx, PolicyGuardrailStrategy
from plumora_rl.multidomain_sim import MultiDomainStudentSimulatorEnv


def _heuristic_b1_tier_action(obs: dict[str, np.ndarray]) -> tuple[int, int]:
    """B1 (Naive Theory-Only Tier Baseline): Review due nodes, then lowest-tier incomplete (<0.75)."""
    feats = obs["node_features"]
    n = feats.shape[0]
    for i in range(n):
        if feats[i, NodeFeatureIdx.NEEDS_REVIEW] > 0.5:
            return (i, int(LearningMode.SPACED_REVIEW))
    eligible = [
        i
        for i in range(n)
        if feats[i, NodeFeatureIdx.IS_ELIGIBLE] > 0.5 and feats[i, NodeFeatureIdx.DEPTH_NORM] < 0.75
    ]
    if eligible:
        best = min(
            eligible,
            key=lambda idx: (
                feats[idx, NodeFeatureIdx.TIER_DIFFICULTY],
                feats[idx, NodeFeatureIdx.DEPTH_NORM],
            ),
        )
        mode = (
            int(LearningMode.DEEP_PROBE)
            if feats[best, NodeFeatureIdx.DEPTH_NORM] >= 0.50
            else int(LearningMode.LEARN_NEW)
        )
        return (best, mode)
    return (0, int(LearningMode.DEEP_PROBE))


def _heuristic_b2_random_action(
    obs: dict[str, np.ndarray],
    rng: np.random.Generator,
) -> tuple[int, int]:
    """B2: Valid-Random over PolicyGuardrailStrategy valid action mask (D-08 / RL_PLAN)."""
    feats = obs["node_features"]
    needs_rev = [i for i in range(feats.shape[0]) if feats[i, NodeFeatureIdx.NEEDS_REVIEW] > 0.5]
    if needs_rev:
        v = int(rng.choice(needs_rev))
        return (v, int(LearningMode.SPACED_REVIEW))
    mask = PolicyGuardrailStrategy.compute_valid_action_mask(feats)
    mask[:, LearningMode.SPACED_REVIEW] = False
    valid_pairs = np.argwhere(mask)
    if len(valid_pairs) == 0:
        return (0, int(LearningMode.LEARN_NEW))
    chosen = valid_pairs[int(rng.integers(0, len(valid_pairs)))]
    return (int(chosen[0]), int(chosen[1]))


def _heuristic_b3_greedy_action(obs: dict[str, np.ndarray]) -> tuple[int, int]:
    """B3 (Strong Pedagogical Rule): Review critical decay, then advance IS_GOAL_PATH nodes respecting INV-SEQ-02."""
    feats = obs["node_features"]
    n = feats.shape[0]
    for i in range(n):
        if feats[i, NodeFeatureIdx.DEPTH_NORM] >= 0.50 and feats[i, NodeFeatureIdx.RETENTION] < 0.60:
            return (i, int(LearningMode.SPACED_REVIEW))
    eligible_incomplete = [
        i
        for i in range(n)
        if feats[i, NodeFeatureIdx.IS_ELIGIBLE] > 0.5 and feats[i, NodeFeatureIdx.DEPTH_NORM] < 1.0
    ]
    if eligible_incomplete:
        best = max(
            eligible_incomplete,
            key=lambda idx: (
                feats[idx, NodeFeatureIdx.IS_GOAL_PATH],
                feats[idx, NodeFeatureIdx.DEPTH_NORM],
                -feats[idx, NodeFeatureIdx.TIER_DIFFICULTY],
            ),
        )
        depth = float(feats[best, NodeFeatureIdx.DEPTH_NORM])
        code_sc = float(feats[best, NodeFeatureIdx.CODE_SCORE])
        if depth >= 0.75 and code_sc < 1.0:
            return (best, int(LearningMode.CODE_PRACTICE))
        if depth >= 0.25 and depth < 0.75:
            return (best, int(LearningMode.DEEP_PROBE))
        return (best, int(LearningMode.LEARN_NEW))
    return (0, int(LearningMode.SPACED_REVIEW))


def _summarize_episodes(
    rewards: list[float],
    steps_list: list[int],
    invalid_steps: int,
    prereq_steps: int,
    redundant_steps: int,
    total_steps: int,
    completed: int,
    *,
    dropouts: int = 0,
    aligned_episodes: int | None = None,
    core_retentions: list[float] | None = None,
    completed_steps_list: list[int] | None = None,
    censored_steps_list: list[int] | None = None,
) -> dict[str, Any]:
    arr = np.array(rewards, dtype=np.float64)
    q75, q25 = np.percentile(arr, [75, 25])
    all_steps_arr = np.array(steps_list, dtype=np.float64)
    eval_steps_arr = (
        np.array(censored_steps_list, dtype=np.float64)
        if censored_steps_list
        else all_steps_arr
    )
    sq75, sq25 = np.percentile(eval_steps_arr, [75, 25])
    denom = max(1, total_steps)
    n_eps = max(1, len(rewards))
    comp_only_mean = (
        round(float(np.mean(completed_steps_list)), 4)
        if completed_steps_list
        else round(float(np.max(all_steps_arr)), 4)
    )
    out: dict[str, Any] = {
        "episodes": len(rewards),
        "mean_reward": round(float(arr.mean()), 4),
        "std_reward": round(float(arr.std()), 4),
        "median_reward": round(float(np.median(arr)), 4),
        "iqr_reward": round(float(q75 - q25), 4),
        "steps_to_completion": round(float(eval_steps_arr.mean()), 4),
        "completed_only_mean_steps": comp_only_mean,
        "all_episodes_mean_steps": round(float(all_steps_arr.mean()), 4),
        "std_steps_to_completion": round(float(eval_steps_arr.std()), 4),
        "median_steps_to_completion": round(float(np.median(eval_steps_arr)), 4),
        "iqr_steps_to_completion": round(float(sq75 - sq25), 4),
        "invalid_action_rate": round(invalid_steps / denom, 6),
        "prerequisite_violation_rate": round(prereq_steps / denom, 6),
        "redundant_action_rate": round(redundant_steps / denom, 6),
        "masked_violation_rate": 0.0,
        "completion_rate": round(completed / n_eps, 4),
        "dropout_rate": round(dropouts / n_eps, 4),
    }
    if aligned_episodes is not None:
        out["aptitude_branch_alignment_rate"] = round(aligned_episodes / n_eps, 4)
    if core_retentions:
        out["core_retention_mean"] = round(float(np.mean(core_retentions)), 4)
    return out


def apply_policy_guardrail(
    env: MultiDomainStudentSimulatorEnv,
    obs: dict[str, np.ndarray],
    raw_logits: np.ndarray,
) -> tuple[int, int]:
    """Shared Policy Guardrail used identically across DQN-MLP, PPO-MLP, and GNN-PPO masked branches."""
    _ = env
    decision = PolicyGuardrailStrategy.select_action(raw_logits, obs["node_features"])
    return (decision.node_idx, int(decision.mode))
