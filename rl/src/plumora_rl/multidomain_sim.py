"""Multi-Domain Student Simulator with 12-dim Node Features, 4 Modes, Ebbinghaus, ZPD & Zero-shot Graph."""

from __future__ import annotations

from typing import Any

import gymnasium as gym
import numpy as np
from gymnasium import spaces

from plumora_rl.domain import (
    COGNITIVE_COSTS,
    INITIAL_STABILITY_DAYS,
    NODE_FEAT_DIM,
    NUM_MODES,
    EbbinghausMemoryModel,
    GraphObservation,
    GraphObservationBuilder,
    LearningMode,
    MultiObjectiveRewardCalculator,
    NodeCompetencyInput,
    PolicyGuardrailStrategy,
)
from plumora_rl.domain_graphs import (
    DOMAIN_GRAPHS,
    TRAIN_DOMAINS,
    DomainGraphSpec,
    DomainNodeSpec,
    build_normalized_adjacencies,
)

MAX_NODES_PAD: int = 16
STEP_ELAPSED_DAYS: float = 0.25

__all__ = [
    "DOMAIN_GRAPHS",
    "DomainGraphSpec",
    "DomainNodeSpec",
    "MAX_NODES_PAD",
    "MultiDomainStudentSimulatorEnv",
    "PaddedFlatEnvWrapper",
    "STEP_ELAPSED_DAYS",
    "TRAIN_DOMAINS",
    "UnifiedSEStudentSimulatorEnv",
    "build_normalized_adjacencies",
]


class MultiDomainStudentSimulatorEnv(gym.Env[Any, Any]):
    """Domain-agnostic Student Simulator with 12-dim node features, ZPD, Surface (0.25) & Ebbinghaus."""

    def __init__(
        self,
        domain_slug: str | None = "backend",
        seed: int | None = None,
        max_steps: int = 60,
        *,
        pad_observations: bool = False,
        include_prior_states: bool = True,
    ) -> None:
        super().__init__()
        self.metadata = {"render_modes": []}
        self.fixed_domain_slug = domain_slug
        self.max_steps = max_steps
        self.pad_observations = pad_observations
        self.include_prior_states = include_prior_states
        self._rng = np.random.default_rng(seed)

        self.observation_space = spaces.Dict(
            {
                "node_features": spaces.Box(
                    low=0.0, high=1.0, shape=(MAX_NODES_PAD, NODE_FEAT_DIM), dtype=np.float32
                ),
                "adj_in": spaces.Box(
                    low=0.0, high=1.0, shape=(MAX_NODES_PAD, MAX_NODES_PAD), dtype=np.float32
                ),
                "adj_out": spaces.Box(
                    low=0.0, high=1.0, shape=(MAX_NODES_PAD, MAX_NODES_PAD), dtype=np.float32
                ),
            }
        )
        self.action_space = spaces.MultiDiscrete([MAX_NODES_PAD, NUM_MODES])

        # Episode state
        self.graph: DomainGraphSpec = DOMAIN_GRAPHS[domain_slug or "backend"]
        self._adj_in, self._adj_out = build_normalized_adjacencies(self.graph)
        self._n_nodes = len(self.graph.nodes)
        self._depth = np.zeros(self._n_nodes, dtype=np.float32)
        self._confidence = np.zeros(self._n_nodes, dtype=np.float32)
        self._stability = np.full(self._n_nodes, INITIAL_STABILITY_DAYS, dtype=np.float32)
        self._dt = np.zeros(self._n_nodes, dtype=np.float32)
        self._code_score = np.zeros(self._n_nodes, dtype=np.float32)
        self._fail_streak = np.zeros(self._n_nodes, dtype=np.int32)
        self._friction = np.zeros(self._n_nodes, dtype=np.float32)
        self._goal_target_slugs: tuple[str, ...] | None = None
        self._goal_mask_indices: set[int] = set(range(self._n_nodes))
        self._step_count = 0

        # 4 Hidden learner persona parameters (never leaked into observation)
        self._alpha = 0.55
        self._lambda_forget = 1.0
        self._beta_code = 0.55
        self._gamma_load = 0.06

    def _compute_retention_vec(self) -> np.ndarray:
        ret = np.ones(self._n_nodes, dtype=np.float32)
        for i in range(self._n_nodes):
            if self._depth[i] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                s_eff = max(
                    EbbinghausMemoryModel.MIN_STABILITY_DAYS,
                    float(self._stability[i]) / self._lambda_forget,
                )
                ret[i] = float(EbbinghausMemoryModel.compute_retention(float(self._dt[i]), s_eff))
        return ret

    def _compute_eligible_vec(self) -> np.ndarray:
        elig = np.zeros(self._n_nodes, dtype=np.float32)
        for node in self.graph.nodes:
            if all(self._depth[p] >= 0.75 for p in node.prerequisites):
                elig[node.node_idx] = 1.0
        return elig

    def build_graph_observation(self) -> GraphObservation:
        """Build canonical GraphObservation using shared GraphObservationBuilder."""
        ret = self._compute_retention_vec()
        idx_to_slug = {n.node_idx: n.slug for n in self.graph.nodes}
        inputs = [
            NodeCompetencyInput(
                concept_slug=n.slug,
                node_idx=n.node_idx,
                tier=n.tier,
                prerequisites=tuple(idx_to_slug[p] for p in n.prerequisites),
                depth_level_norm=float(self._depth[n.node_idx]),
                confidence=float(self._confidence[n.node_idx]),
                stability_s=float(self._stability[n.node_idx]),
                retention_override=float(ret[n.node_idx]),
                code_practice_score=float(self._code_score[n.node_idx]),
                has_code_challenge=True,
                is_shared=n.is_shared,
                fail_streak_norm=min(1.0, float(self._fail_streak[n.node_idx]) / 3.0),
                hint_latency_friction=float(self._friction[n.node_idx]),
            )
            for n in self.graph.nodes
        ]
        return GraphObservationBuilder.build(inputs, goal_target_slugs=self._goal_target_slugs)

    def _get_obs(self) -> dict[str, np.ndarray]:
        raw = self.build_graph_observation().to_dict()
        if not self.pad_observations:
            return raw
        n = min(int(raw["node_features"].shape[0]), MAX_NODES_PAD)
        x_pad = np.zeros((MAX_NODES_PAD, NODE_FEAT_DIM), dtype=np.float32)
        in_pad = np.zeros((MAX_NODES_PAD, MAX_NODES_PAD), dtype=np.float32)
        out_pad = np.zeros((MAX_NODES_PAD, MAX_NODES_PAD), dtype=np.float32)
        x_pad[:n] = np.clip(raw["node_features"][:n], 0.0, 1.0)
        in_pad[:n, :n] = np.clip(raw["adj_in"][:n, :n], 0.0, 1.0)
        out_pad[:n, :n] = np.clip(raw["adj_out"][:n, :n], 0.0, 1.0)
        return {
            "node_features": x_pad,
            "adj_in": in_pad,
            "adj_out": out_pad,
        }

    def get_action_mask(self) -> np.ndarray:
        """Return boolean mask of shape (N, 4) via shared PolicyGuardrailStrategy."""
        return PolicyGuardrailStrategy.compute_valid_action_mask(self.build_graph_observation())

    def reset(
        self,
        *,
        seed: int | None = None,
        options: dict[str, Any] | None = None,
    ) -> tuple[dict[str, np.ndarray], dict[str, Any]]:
        super().reset(seed=seed)
        if seed is not None:
            self._rng = np.random.default_rng(seed)

        slug = self.fixed_domain_slug
        if options and "domain_slug" in options:
            slug = str(options["domain_slug"])
        if slug is None:
            slug = str(self._rng.choice(TRAIN_DOMAINS))

        self.graph = DOMAIN_GRAPHS[slug]
        self._adj_in, self._adj_out = build_normalized_adjacencies(self.graph)
        self._n_nodes = len(self.graph.nodes)
        self._depth = np.zeros(self._n_nodes, dtype=np.float32)
        self._confidence = np.zeros(self._n_nodes, dtype=np.float32)
        self._stability = np.full(self._n_nodes, INITIAL_STABILITY_DAYS, dtype=np.float32)
        self._dt = np.zeros(self._n_nodes, dtype=np.float32)
        self._code_score = np.zeros(self._n_nodes, dtype=np.float32)
        self._fail_streak = np.zeros(self._n_nodes, dtype=np.int32)
        self._friction = np.zeros(self._n_nodes, dtype=np.float32)
        self._step_count = 0

        self._alpha = float(self._rng.uniform(0.35, 0.78))
        self._lambda_forget = float(self._rng.uniform(0.80, 1.25))
        self._beta_code = float(self._rng.uniform(0.35, 0.82))
        self._gamma_load = float(self._rng.uniform(0.04, 0.09))

        # Goal Curriculum: sample diverse personal goal targets when curriculum_stage < 2
        curriculum_stage = int(options.get("curriculum_stage", 2)) if options else 2
        if options and "goal_target_slugs" in options and options["goal_target_slugs"]:
            self._goal_target_slugs = tuple(str(s) for s in options["goal_target_slugs"])
        elif curriculum_stage == 0:
            # Short 4-8 node goal subgraph (pick 1 tier 2-3 target)
            cands = [n.slug for n in self.graph.nodes if n.tier in (2, 3)]
            self._goal_target_slugs = (str(self._rng.choice(cands)),) if cands else None
        elif curriculum_stage == 1:
            # Medium 6-10 node goal subgraph (pick 1 tier 3-4 target)
            cands = [n.slug for n in self.graph.nodes if n.tier >= 3]
            self._goal_target_slugs = (str(self._rng.choice(cands)),) if cands else None
        else:
            # Full domain or random 75% full / 25% focused target
            if float(self._rng.random()) < 0.25:
                cands = [n.slug for n in self.graph.nodes if n.tier >= 3]
                self._goal_target_slugs = (str(self._rng.choice(cands)),) if cands else None
            else:
                self._goal_target_slugs = None

        obs0 = self.build_graph_observation()
        goal_col = obs0.node_features[:, 7]
        self._goal_mask_indices = {i for i in range(self._n_nodes) if float(goal_col[i]) > 0.5}
        if not self._goal_mask_indices:
            self._goal_mask_indices = set(range(self._n_nodes))

        use_prior = self.include_prior_states
        if options and "include_prior_states" in options:
            use_prior = bool(options["include_prior_states"])
        if use_prior and float(self._rng.random()) < 0.30:
            # Adaptive Placement / Shared-Node Transfer prior state (valid topological prefix at 0.75)
            k_prior = int(self._rng.integers(1, min(4, self._n_nodes)))
            for _ in range(k_prior):
                eligible_cands = [
                    n.node_idx
                    for n in self.graph.nodes
                    if self._depth[n.node_idx] < 0.75
                    and n.tier <= 2
                    and all(self._depth[p] >= 0.75 for p in n.prerequisites)
                ]
                if not eligible_cands:
                    break
                c_idx = int(self._rng.choice(eligible_cands))
                self._depth[c_idx] = 0.75
                self._confidence[c_idx] = float(self._rng.uniform(0.70, 0.88))
                self._stability[c_idx] = float(self._rng.uniform(3.0, 4.5))
                self._dt[c_idx] = float(self._rng.uniform(0.25, 2.5))

        return self._get_obs(), {"domain_slug": slug, "n_nodes": self._n_nodes}

    def step(
        self,
        action: tuple[int, int] | np.ndarray,
    ) -> tuple[dict[str, np.ndarray], float, bool, bool, dict[str, Any]]:
        v, m = int(action[0]), int(action[1])
        self._step_count += 1

        # Advance time dt = STEP_ELAPSED_DAYS (0.25 days/step) on all previously learned nodes u != v (D-32)
        for u in range(self._n_nodes):
            if u != v and self._depth[u] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                self._dt[u] += STEP_ELAPSED_DAYS

        if v < 0 or v >= self._n_nodes or m < 0 or m >= NUM_MODES:
            truncated = bool(self._step_count >= self.max_steps)
            return (
                self._get_obs(),
                float(MultiObjectiveRewardCalculator.PREREQ_VIOLATION_PENALTY),
                False,
                truncated,
                {"prerequisite_violation": True, "redundant_action": False, "invalid_pad": True},
            )

        elig = self._compute_eligible_vec()
        if elig[v] < 0.5:
            truncated = bool(self._step_count >= self.max_steps)
            return (
                self._get_obs(),
                float(MultiObjectiveRewardCalculator.PREREQ_VIOLATION_PENALTY),
                False,
                truncated,
                {"prerequisite_violation": True, "redundant_action": False, "invalid_pad": False},
            )

        ret_before_vec = self._compute_retention_vec()
        ret_before = float(ret_before_vec[v])

        # Check redundant / out-of-sequence action (INV-SEQ-01, INV-SEQ-02 v5, D-34)
        if (
            (m == LearningMode.LEARN_NEW and self._depth[v] >= 0.50)
            or (m == LearningMode.DEEP_PROBE and (self._depth[v] < 0.25 or self._depth[v] >= 0.75))
            or (
                m == LearningMode.CODE_PRACTICE
                and (self._depth[v] < 0.75 or self._depth[v] >= 1.0 or self._code_score[v] >= 1.0)
            )
            or (m == LearningMode.SPACED_REVIEW and (self._depth[v] < 0.50 or ret_before >= 0.85))
        ):
            truncated = bool(self._step_count >= self.max_steps)
            return (
                self._get_obs(),
                float(MultiObjectiveRewardCalculator.REDUNDANT_ACTION_PENALTY),
                False,
                truncated,
                {"prerequisite_violation": False, "redundant_action": True, "invalid_pad": False},
            )

        node = self.graph.nodes[v]
        tier_diff = float(node.tier) / 4.0
        prereq_mean = (
            float(np.mean([self._depth[p] for p in node.prerequisites]))
            if node.prerequisites
            else 1.0
        )

        # Cognitive load penalty when learner juggles too many unfinished nodes
        n_unfinished = int(
            np.sum((self._depth > 0.0) & (self._depth < 0.75) & (np.arange(self._n_nodes) != v))
        )
        cognitive_load_pen = min(0.22, self._gamma_load * n_unfinished)

        depth_old = float(self._depth[v])
        code_old = float(self._code_score[v])
        fail_streak_before = int(self._fail_streak[v])

        # ZPD dynamics: jumping straight into Deep_Probe or Code_Practice at depth=0 has low pass probability
        if m == LearningMode.CODE_PRACTICE:
            zpd_pen = 0.35 if depth_old < 0.25 else (0.10 if depth_old < 0.50 else 0.0)
            p_pass = min(
                0.95,
                max(
                    0.15,
                    0.48 + 0.45 * self._beta_code - 0.15 * tier_diff - zpd_pen - cognitive_load_pen,
                ),
            )
        elif m == LearningMode.DEEP_PROBE:
            zpd_pen = 0.40 if depth_old < 0.25 else (0.12 if depth_old < 0.50 else 0.0)
            p_pass = min(
                0.96,
                max(
                    0.15,
                    0.46
                    + 0.40 * self._alpha * (1.0 - 0.4 * tier_diff)
                    + 0.12 * prereq_mean
                    - zpd_pen
                    - cognitive_load_pen,
                ),
            )
        else:
            p_pass = min(
                0.96,
                max(
                    0.40,
                    0.48
                    + 0.40 * self._alpha * (1.0 - 0.4 * tier_diff)
                    + 0.12 * prereq_mean
                    - cognitive_load_pen,
                ),
            )

        passed = bool(self._rng.random() < p_pass)
        score = (
            float(self._rng.uniform(0.75, 1.0)) if passed else float(self._rng.uniform(0.25, 0.60))
        )

        if passed:
            self._dt[v] = 0.0
            self._fail_streak[v] = 0
            self._friction[v] = max(0.0, float(self._friction[v]) * 0.5)
            # Implicit DAG Review: passing higher-order concepts refreshes prerequisite memory
            if m in (LearningMode.DEEP_PROBE, LearningMode.CODE_PRACTICE):
                for p in node.prerequisites:
                    if self._depth[p] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                        self._dt[p] = max(0.0, float(self._dt[p]) * 0.65)
            if m == LearningMode.LEARN_NEW:
                # Learn_New -> Applied (0.50), or Surface (0.25) if learner barely passed from 0.0
                target = 0.50 if (depth_old >= 0.25 or score >= 0.80) else 0.25
                self._depth[v] = max(self._depth[v], target)
                self._confidence[v] = max(self._confidence[v], 0.75 if target >= 0.50 else 0.65)
            elif m == LearningMode.DEEP_PROBE:
                # D-34: Reaching 1.00 Mastery strictly requires BOTH depth >= 0.75 AND code_score >= 1.0
                target = 1.00 if self._code_score[v] >= 1.0 else 0.75
                self._depth[v] = max(self._depth[v], target)
                self._confidence[v] = max(self._confidence[v], 0.95 if target >= 1.0 else 0.85)
                self._stability[v] = EbbinghausMemoryModel.update_stability(
                    float(self._stability[v]), score, passed=True
                )
            elif m == LearningMode.CODE_PRACTICE:
                self._code_score[v] = max(self._code_score[v], 1.0)
                target = 1.00 if self._depth[v] >= 0.75 else max(float(self._depth[v]), 0.50)
                self._depth[v] = max(self._depth[v], target)
                self._confidence[v] = max(self._confidence[v], 0.95 if target >= 1.0 else 0.75)
                self._stability[v] = EbbinghausMemoryModel.update_stability(
                    float(self._stability[v]), min(1.0, score + 0.08), passed=True
                )
            elif m == LearningMode.SPACED_REVIEW:
                self._stability[v] = EbbinghausMemoryModel.update_stability(
                    float(self._stability[v]), score, passed=True
                )
        else:
            self._fail_streak[v] = min(5, int(self._fail_streak[v]) + 1)
            self._friction[v] = min(1.0, float(self._friction[v]) + 0.25)
            # Partial surface progress on Learn_New fail at depth 0.0 if score >= 0.45
            if m == LearningMode.LEARN_NEW and depth_old == 0.0 and score >= 0.45:
                self._depth[v] = 0.25
                self._confidence[v] = max(self._confidence[v], 0.65)
            elif self._depth[v] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                self._stability[v] = EbbinghausMemoryModel.update_stability(
                    float(self._stability[v]), score, passed=False
                )

        ret_after_vec = self._compute_retention_vec()
        ret_after = float(ret_after_vec[v])
        goal_indices = sorted(self._goal_mask_indices)
        goal_mastered = bool(
            all(float(self._depth[i]) >= 1.0 for i in goal_indices)
            and all(float(ret_after_vec[i]) >= 0.65 for i in goal_indices)
        )

        rew_breakdown = MultiObjectiveRewardCalculator.compute(
            depth_before=depth_old,
            depth_after=float(self._depth[v]),
            retention_before=ret_before,
            retention_after=ret_after,
            code_before=code_old,
            code_after=float(self._code_score[v]),
            mode=m,
            step_passed=passed,
            goal_mastered=goal_mastered,
            fail_streak_before=fail_streak_before,
        )
        terminated = bool(goal_mastered)
        truncated = bool((not terminated) and (self._step_count >= self.max_steps))

        return (
            self._get_obs(),
            float(rew_breakdown.total_reward),
            terminated,
            truncated,
            {
                "prerequisite_violation": False,
                "redundant_action": False,
                "invalid_pad": False,
                "passed": passed,
                "goal_mastered": goal_mastered,
            },
        )


class PaddedFlatEnvWrapper(gym.Env[Any, Any]):
    """Padded N_max=16 flat wrapper (128-dim obs, Discrete(64)) for DQN-MLP & PPO-MLP."""

    def __init__(self, inner_env: MultiDomainStudentSimulatorEnv) -> None:
        super().__init__()
        self.inner_env = inner_env
        self.observation_space = spaces.Box(
            low=0.0,
            high=1.0,
            shape=(MAX_NODES_PAD * NODE_FEAT_DIM,),
            dtype=np.float32,
        )
        self.action_space = spaces.Discrete(MAX_NODES_PAD * NUM_MODES)

    def _pad_obs(self, obs: dict[str, np.ndarray]) -> np.ndarray:
        x = obs["node_features"]
        padded = np.zeros((MAX_NODES_PAD, NODE_FEAT_DIM), dtype=np.float32)
        n = min(x.shape[0], MAX_NODES_PAD)
        padded[:n] = x[:n]
        return padded.reshape(-1)

    def reset(
        self,
        *,
        seed: int | None = None,
        options: dict[str, Any] | None = None,
    ) -> tuple[np.ndarray, dict[str, Any]]:
        obs, info = self.inner_env.reset(seed=seed, options=options)
        return self._pad_obs(obs), info

    def step(self, action: int) -> tuple[np.ndarray, float, bool, bool, dict[str, Any]]:
        v = int(action) // NUM_MODES
        m = int(action) % NUM_MODES
        obs, reward, terminated, truncated, info = self.inner_env.step((v, m))
        return self._pad_obs(obs), reward, terminated, truncated, info


UnifiedSEStudentSimulatorEnv = MultiDomainStudentSimulatorEnv

__all__ = [
    "COGNITIVE_COSTS",
    "DOMAIN_GRAPHS",
    "MAX_NODES_PAD",
    "NODE_FEAT_DIM",
    "NUM_MODES",
    "STEP_ELAPSED_DAYS",
    "TRAIN_DOMAINS",
    "DomainGraphSpec",
    "DomainNodeSpec",
    "MultiDomainStudentSimulatorEnv",
    "PaddedFlatEnvWrapper",
    "UnifiedSEStudentSimulatorEnv",
    "build_normalized_adjacencies",
]
