"""Single Source of Truth for Policy Guardrail & Action Masking (INV-SEQ-01, INV-SEQ-03)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from plumora_rl.domain.specs import (
    NUM_MODES,
    GraphObservation,
    LearningMode,
    NodeFeatureIdx,
)


@dataclass(frozen=True)
class GuardedActionDecision:
    """Result of PolicyGuardrailStrategy.select_action."""

    node_idx: int
    mode: LearningMode
    policy_source: str  # "gnn_ppo" | "gnn_ppo_masked"
    guardrail_applied: bool


class PolicyGuardrailStrategy:
    """Unified Action Masking & Policy Guardrail shared by RL training, eval, Safety Gate & Serving."""

    @staticmethod
    def compute_valid_action_mask(
        obs: GraphObservation | np.ndarray,
        *,
        has_code_challenge: np.ndarray | None = None,
    ) -> np.ndarray:
        """Compute boolean mask of shape (N, 4) enforcing DAG, ZPD (INV-SEQ-01) & code availability (INV-SEQ-03).

        Rules:
        - `is_eligible == False` -> all modes blocked.
        - `depth < 0.25` -> `DEEP_PROBE` and `CODE_PRACTICE` blocked (`INV-SEQ-01`).
        - `depth >= 0.50` -> `LEARN_NEW` blocked.
        - `has_code_challenge == False` or (`code_score >= 1.0` and (`depth < 0.75` or `depth >= 1.0`)) -> `CODE_PRACTICE` blocked (`INV-SEQ-02`, `INV-SEQ-03`).
        - `depth >= 1.0` -> `DEEP_PROBE` blocked (`1.00 Mastery` already reached).
        - `SPACED_REVIEW` only allowed when `needs_review == True` (`R(t) < 0.60`), or `depth >= 0.50` and (`R(t) < 0.72` or `fatigue >= 0.50 and R(t) < 0.96`).
        """
        if isinstance(obs, GraphObservation):
            feats = obs.node_features
            code_avail = obs.has_code_challenge if has_code_challenge is None else has_code_challenge
        else:
            feats = obs
            if has_code_challenge is not None:
                code_avail = has_code_challenge
            elif feats.ndim == 2 and feats.shape[1] > int(NodeFeatureIdx.HAS_LAB_FLAG):
                code_avail = feats[:, NodeFeatureIdx.HAS_LAB_FLAG] > 0.5
            else:
                code_avail = np.ones(feats.shape[0], dtype=bool)

        n_nodes = int(feats.shape[0])
        mask = np.zeros((n_nodes, NUM_MODES), dtype=bool)
        if n_nodes == 0:
            return mask

        elig = feats[:, NodeFeatureIdx.IS_ELIGIBLE] > 0.5
        depth = feats[:, NodeFeatureIdx.DEPTH_NORM]
        retention = feats[:, NodeFeatureIdx.RETENTION]
        needs_review = feats[:, NodeFeatureIdx.NEEDS_REVIEW] > 0.5
        code_score = feats[:, NodeFeatureIdx.CODE_SCORE]
        node_has_code = np.asarray(code_avail, dtype=bool)

        fatigue_ok = (
            feats[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] >= 0.50
            if feats.ndim == 2 and feats.shape[1] > int(NodeFeatureIdx.SESSION_FATIGUE_SIGNAL)
            else np.zeros(n_nodes, dtype=bool)
        )
        mask[:, LearningMode.LEARN_NEW] = elig & (depth < 0.50)
        mask[:, LearningMode.DEEP_PROBE] = elig & (
            ((depth >= 0.25) & (depth < 0.75)) | ((depth >= 0.75) & (depth < 1.0) & (~node_has_code))
        )
        mask[:, LearningMode.CODE_PRACTICE] = elig & (
            (depth >= 0.75) & node_has_code & (depth < 1.0) & (code_score < 1.0)
        )
        mask[:, LearningMode.SPACED_REVIEW] = elig & (
            needs_review
            | ((depth >= 0.50) & ((retention < 0.72) | (fatigue_ok & (retention < 0.96))))
        )
        # ZPD Fatigue Safety Guard: shield fatigued learners from Tier >= 3 overload if relief exists
        if feats.ndim == 2 and feats.shape[1] > int(NodeFeatureIdx.TIER_DIFFICULTY) and bool(np.any(fatigue_ok)):
            tier_hard = feats[:, NodeFeatureIdx.TIER_DIFFICULTY] >= 0.74
            alt_mask = mask.copy()
            alt_mask[tier_hard, LearningMode.LEARN_NEW] = False
            alt_mask[tier_hard, LearningMode.DEEP_PROBE] = False
            alt_mask[tier_hard, LearningMode.CODE_PRACTICE] = False
            if bool(np.any(alt_mask)):
                mask = alt_mask
        return mask

    @staticmethod
    def select_action(
        logits: np.ndarray,
        obs: GraphObservation | np.ndarray,
        *,
        has_code_challenge: np.ndarray | None = None,
    ) -> GuardedActionDecision:
        """Select (node_idx, mode) enforcing due-review priority and valid action masking."""
        if isinstance(obs, GraphObservation):
            feats = obs.node_features
            code_avail = obs.has_code_challenge if has_code_challenge is None else has_code_challenge
        else:
            feats = obs
            if has_code_challenge is not None:
                code_avail = has_code_challenge
            elif feats.ndim == 2 and feats.shape[1] > int(NodeFeatureIdx.HAS_LAB_FLAG):
                code_avail = feats[:, NodeFeatureIdx.HAS_LAB_FLAG] > 0.5
            else:
                code_avail = np.ones(feats.shape[0], dtype=bool)

        n_nodes = int(feats.shape[0])
        if n_nodes == 0:
            return GuardedActionDecision(0, LearningMode.LEARN_NEW, "gnn_ppo_masked", True)

        needs_review = feats[:, NodeFeatureIdx.NEEDS_REVIEW] > 0.5
        retention = feats[:, NodeFeatureIdx.RETENTION]
        depth_col = feats[:, NodeFeatureIdx.DEPTH_NORM]

        # 1. Hard Ebbinghaus Critical-Decay Guard ONLY when IS_GOAL_PATH retention drops critically (< 0.45).
        # In the proactive zone (0.45 <= R(t) < 0.72 / 0.96 fatigued), GNN-PPO freely decides review vs advance.
        goal_col = feats[:, NodeFeatureIdx.IS_GOAL_PATH] > 0.5
        in_scope = goal_col if bool(np.any(goal_col)) else np.ones(n_nodes, dtype=bool)
        critical_decay = in_scope & (depth_col >= 0.50) & (retention < 0.45)
        if bool(np.any(critical_decay)):
            masked_ret = np.where(critical_decay, retention, np.inf)
            target_v = int(np.argmin(masked_ret))
            raw_idx_rev = int(np.argmax(logits.reshape(-1)))
            raw_matches = (
                (raw_idx_rev // NUM_MODES) == target_v
                and (raw_idx_rev % NUM_MODES) == int(LearningMode.SPACED_REVIEW)
            )
            return GuardedActionDecision(
                node_idx=target_v,
                mode=LearningMode.SPACED_REVIEW,
                policy_source="gnn_ppo" if raw_matches else "gnn_ppo_masked",
                guardrail_applied=not raw_matches,
            )

        # 1b. Goal-Retention Completion Seal: if all goal nodes reached depth >= 1.0, seal retention >= 0.65
        if bool(np.all(depth_col[in_scope] >= 1.0)):
            low_goal_ret = in_scope & (retention < 0.65)
            if bool(np.any(low_goal_ret)):
                seal_v = int(np.argmin(np.where(low_goal_ret, retention, np.inf)))
                raw_seal = int(np.argmax(logits.reshape(-1)))
                raw_ok = (raw_seal // NUM_MODES) == seal_v and (raw_seal % NUM_MODES) == int(LearningMode.SPACED_REVIEW)
                return GuardedActionDecision(
                    node_idx=seal_v,
                    mode=LearningMode.SPACED_REVIEW,
                    policy_source="gnn_ppo" if raw_ok else "gnn_ppo_masked",
                    guardrail_applied=not raw_ok,
                )

        # 2. Compute valid mask (allow proactive SPACED_REVIEW when R(t) < 0.72 or fatigued < 0.96)
        mask = PolicyGuardrailStrategy.compute_valid_action_mask(
            feats, has_code_challenge=code_avail
        )
        fatigue_col = (
            feats[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] >= 0.50
            if feats.ndim == 2 and feats.shape[1] > int(NodeFeatureIdx.SESSION_FATIGUE_SIGNAL)
            else np.zeros(n_nodes, dtype=bool)
        )
        if not bool(np.any(needs_review)) and not bool(
            np.any((depth_col >= 0.50) & ((retention < 0.72) | (fatigue_col & (retention < 0.96))))
        ):
            mask[:, LearningMode.SPACED_REVIEW] = False

        # Check raw argmax from GNN-PPO
        raw_idx = int(np.argmax(logits.reshape(-1)))
        raw_v = raw_idx // NUM_MODES
        raw_m = raw_idx % NUM_MODES
        if 0 <= raw_v < n_nodes and 0 <= raw_m < NUM_MODES and bool(mask[raw_v, raw_m]):
            return GuardedActionDecision(
                node_idx=raw_v,
                mode=LearningMode(raw_m),
                policy_source="gnn_ppo",
                guardrail_applied=False,
            )

        # 3. Fallback if mask is completely empty (e.g., all nodes depth >= 1.0): allow eligible non-review
        if not np.any(mask):
            for i in range(n_nodes):
                if float(feats[i, NodeFeatureIdx.IS_ELIGIBLE]) > 0.5:
                    mask[i, LearningMode.DEEP_PROBE] = True
        if not np.any(mask):
            return GuardedActionDecision(0, LearningMode.LEARN_NEW, "gnn_ppo_masked", True)

        masked_logits = np.where(mask, logits, -1e9)
        sel_idx = int(np.argmax(masked_logits.reshape(-1)))
        return GuardedActionDecision(
            node_idx=sel_idx // NUM_MODES,
            mode=LearningMode(sel_idx % NUM_MODES),
            policy_source="gnn_ppo_masked",
            guardrail_applied=True,
        )
