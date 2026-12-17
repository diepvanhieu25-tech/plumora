"""Regression tests verifying thesis audit hardening fixes in plumora_rl."""

from __future__ import annotations

from pathlib import Path

from plumora_rl.domain import LearningMode, MultiObjectiveRewardCalculator
from plumora_rl.eval_v6_gates import (
    run_4_sanity_checks_on_predictor,
    run_5_sanity_checks_on_predictor,
)
from plumora_rl.inference import NumpyGnnPredictor


def test_reward_breakdown_fit_reward_reconciles_total_reward() -> None:
    """RewardBreakdown.fit_reward records SE aptitude/branch bonuses so all components sum to total_reward."""
    bd = MultiObjectiveRewardCalculator.compute(
        depth_before=0.25,
        depth_after=0.50,
        retention_before=1.0,
        retention_after=1.0,
        code_before=0.0,
        code_after=0.0,
        mode=LearningMode.DEEP_PROBE,
        step_passed=True,
        is_goal_path=True,
        aptitude_fit_delta=0.25,
        branch_commit_fit=1.5,
    )
    assert bd.fit_reward > 0.0
    reconstructed = (
        bd.step_cost
        + bd.depth_gain_reward
        + bd.retention_recovery_reward
        + bd.code_gain_reward
        + bd.fit_reward
        - bd.cognitive_cost
        + bd.goal_mastered_bonus
        + bd.dropout_penalty
    )
    assert abs(reconstructed - bd.total_reward) <= 1e-4


def test_run_5_sanity_checks_and_backwards_alias_identical() -> None:
    """run_5_sanity_checks_on_predictor passes 5/5 on v6.1 checkpoint and retains legacy alias."""
    ckpt = Path(__file__).resolve().parents[1] / "artifacts" / "gnn_ppo_v6_1_base.zip"
    assert ckpt.exists()
    pred = NumpyGnnPredictor.from_checkpoint_zip(ckpt)
    res_new = run_5_sanity_checks_on_predictor(pred)
    res_alias = run_4_sanity_checks_on_predictor(pred)
    assert res_new == res_alias
    assert res_new["total_checks"] == 5
    assert res_new["all_passed"] is True
