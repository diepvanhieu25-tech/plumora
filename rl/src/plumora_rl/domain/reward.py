"""Single Source of Truth for verified multi-objective RL reward calculation (INV-DEPTH-01)."""

from __future__ import annotations

from dataclasses import dataclass

from plumora_rl.domain.ebbinghaus import NEEDS_REVIEW_RETENTION_THRESHOLD
from plumora_rl.domain.specs import COGNITIVE_COSTS, LearningMode


@dataclass(frozen=True)
class RewardBreakdown:
    """Auditable breakdown of each multi-objective reward component."""

    step_cost: float
    depth_gain_reward: float
    retention_recovery_reward: float
    code_gain_reward: float
    cognitive_cost: float
    goal_mastered_bonus: float
    total_reward: float


class MultiObjectiveRewardCalculator:
    """Verified multi-objective reward formula shared by Simulator & Online Experience Buffer (v5.0).

    R = -0.35 + 5.0 * max(0, depth_after - depth_before)
              + 2.0 * proactive_retention_gain (active for R(t) < 0.85)
              + 2.5 * max(0, code_after - code_before)
              - cognitive_cost(mode)
              - overload_penalty
              + (25.0 if goal_mastered else 0.0)
    """

    STEP_COST: float = -0.35
    DEPTH_WEIGHT: float = 5.0
    RETENTION_WEIGHT: float = 2.0
    PROACTIVE_RETENTION_THRESHOLD: float = 0.85
    CODE_WEIGHT: float = 2.5
    GOAL_BONUS: float = 25.0
    OVERLOAD_PENALTY: float = 0.4
    PREREQ_VIOLATION_PENALTY: float = -5.0
    REDUNDANT_ACTION_PENALTY: float = -3.0

    @classmethod
    def compute(
        cls,
        *,
        depth_before: float,
        depth_after: float,
        retention_before: float,
        retention_after: float,
        code_before: float,
        code_after: float,
        mode: LearningMode | int,
        step_passed: bool = True,
        goal_mastered: bool = False,
        fail_streak_before: int = 0,
    ) -> RewardBreakdown:
        """Compute verified multi-objective reward strictly from competency state deltas."""
        mode_idx = int(mode)
        if mode_idx < 0 or mode_idx >= len(COGNITIVE_COSTS):
            raise ValueError(f"Unknown learning mode index: {mode_idx}")

        delta_depth = max(0.0, float(depth_after) - float(depth_before))
        delta_code = max(0.0, float(code_after) - float(code_before))
        ret_b = float(retention_before)
        if ret_b < cls.PROACTIVE_RETENTION_THRESHOLD and step_passed:
            urgency = (
                1.5
                if ret_b < NEEDS_REVIEW_RETENTION_THRESHOLD
                else max(0.4, (cls.PROACTIVE_RETENTION_THRESHOLD - ret_b) / cls.PROACTIVE_RETENTION_THRESHOLD)
            )
            delta_ret_rec = max(0.0, float(retention_after) - ret_b) * urgency
        else:
            delta_ret_rec = 0.0

        depth_rew = cls.DEPTH_WEIGHT * delta_depth
        ret_rew = cls.RETENTION_WEIGHT * delta_ret_rec
        code_rew = cls.CODE_WEIGHT * delta_code
        cog_cost = COGNITIVE_COSTS[mode_idx]
        overload = (
            cls.OVERLOAD_PENALTY
            if (fail_streak_before >= 2 and not step_passed and mode_idx != int(LearningMode.SPACED_REVIEW))
            else 0.0
        )
        goal_rew = cls.GOAL_BONUS if goal_mastered else 0.0
        total = cls.STEP_COST + depth_rew + ret_rew + code_rew - cog_cost - overload + goal_rew

        return RewardBreakdown(
            step_cost=cls.STEP_COST,
            depth_gain_reward=round(depth_rew, 6),
            retention_recovery_reward=round(ret_rew, 6),
            code_gain_reward=round(code_rew, 6),
            cognitive_cost=round(cog_cost + overload, 6),
            goal_mastered_bonus=goal_rew,
            total_reward=round(total, 6),
        )
