"""Multi-Domain & Unified SE Student Simulator (14-dim Zero-Leakage, Ebbinghaus, ZPD Fatigue & Dropout)."""

from __future__ import annotations

from collections import deque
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
    LearningMode,
    MultiObjectiveRewardCalculator,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
    compute_goal_path_mask,
)
from plumora_rl.domain_graphs import (
    DOMAIN_GRAPHS,
    HELDOUT_CLOUD_SECURITY_GRAPH,
    HELDOUT_ZERO_SHOT_DOMAIN,
    MASTER_SE_GRAPH,
    SE_CLUSTERS,
    TRAIN_DOMAINS,
    TRAIN_SCENARIOS,
    DomainGraphSpec,
    DomainNodeSpec,
    build_normalized_adjacencies,
    compute_master_dag_sha256,
)
from plumora_rl.sim_dynamics import (
    apply_mastery_transition,
    compute_cluster_pass_rate,
    compute_session_fatigue,
    compute_step_pass_probability,
    evaluate_goal_completion,
    get_node_alpha,
    maybe_seed_core_spine_prior,
    maybe_seed_placement_cleared_prior,
    resolve_se_active_branch,
    sample_hidden_persona,
    seed_diagnostic_cluster_probes,
    update_frustration_state,
)

MAX_NODES_PAD: int = 40
STEP_ELAPSED_DAYS: float = 0.25


class MultiDomainStudentSimulatorEnv(gym.Env[Any, Any]):
    """Unified SE Student Simulator (v6.0) with 14-dim Zero-Leakage obs, Ebbinghaus, ZPD Fatigue & Dropout."""

    def __init__(
        self,
        domain_slug: str | None = "backend",
        seed: int | None = None,
        max_steps: int | None = None,
        *,
        pad_observations: bool = False,
        include_prior_states: bool = True,
    ) -> None:
        super().__init__()
        self.metadata = {"render_modes": []}
        self.fixed_domain_slug = domain_slug
        self._explicit_max_steps = max_steps
        self.max_steps = max_steps if max_steps is not None else (130 if domain_slug == "se_adaptive_master" else 75)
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
        self._placement_cleared = np.zeros(self._n_nodes, dtype=bool)
        self._has_lab_vec = np.array([1.0 if n.has_code_challenge else 0.0 for n in self.graph.nodes], dtype=np.float32)
        self._goal_target_slugs: tuple[str, ...] | None = None
        self._goal_target_indices: list[int] | None = None
        self._committed_se_branch: str | None = None
        self._goal_mask_indices: set[int] = set(range(self._n_nodes))
        self._goal_path_vec = np.ones(self._n_nodes, dtype=np.float32)
        self._goal_cache_depth = np.full(self._n_nodes, -1.0, dtype=np.float32)
        self._tier_norm_vec = np.array([float(n.tier) / 4.0 for n in self.graph.nodes], dtype=np.float32)
        self._is_shared_vec = np.array([1.0 if n.is_shared else 0.0 for n in self.graph.nodes], dtype=np.float32)
        self._prereqs_by_idx: list[tuple[int, ...]] = [n.prerequisites for n in self.graph.nodes]
        self._tiers_list: list[int] = [int(n.tier) for n in self.graph.nodes]
        self._cluster_names: tuple[str, ...] = tuple(n.cluster for n in self.graph.nodes)
        self._step_count = 0

        # Hidden learner state (NEVER leaked into obs)
        self._alpha_vec: dict[str, float] = {c: 0.55 for c in SE_CLUSTERS}
        self._alpha = 0.55
        self._lambda_forget = 1.0
        self._beta_code = 0.55
        self._gamma_load = 0.06
        self._frustration = 0.0

        # Observable rolling attempt telemetry (Zero-Leakage)
        self._cluster_passes: dict[str, int] = {}
        self._cluster_attempts: dict[str, int] = {}
        self._recent_outcomes: deque[int] = deque(maxlen=4)

    def _compute_retention_vec(self) -> np.ndarray:
        s_eff = np.maximum(
            EbbinghausMemoryModel.MIN_STABILITY_DAYS,
            self._stability / max(1e-6, self._lambda_forget),
        )
        raw_ret = np.exp(-self._dt / s_eff).astype(np.float32)
        return np.where(
            self._depth >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION,
            np.clip(raw_ret, 1e-6, 1.0),
            1.0,
        ).astype(np.float32)

    def _compute_eligible_vec(self) -> np.ndarray:
        elig = np.zeros(self._n_nodes, dtype=np.float32)
        for i, prereqs in enumerate(self._prereqs_by_idx):
            if all(
                self._depth[p] >= 0.75 or (bool(self._placement_cleared[p]) and self._depth[p] >= 0.50)
                for p in prereqs
            ):
                elig[i] = 1.0
        return elig

    def build_graph_observation(self) -> GraphObservation:
        """Build canonical 14-dim GraphObservation matching GraphObservationBuilder bit-for-bit."""
        ret = self._compute_retention_vec()
        elig = self._compute_eligible_vec()
        fatigue = compute_session_fatigue(self._recent_outcomes)
        cluster_rates = {
            c: compute_cluster_pass_rate(c, self._cluster_passes, self._cluster_attempts)
            for c in (*SE_CLUSTERS, "core", "cloud_security")
        }
        if not np.array_equal(self._depth, self._goal_cache_depth):
            t_idxs = self._goal_target_indices
            if self.graph.path_mode == "se_adaptive" and t_idxs is None:
                _, branch_t = resolve_se_active_branch(self.graph, self._depth, committed_branch=self._committed_se_branch)
                t_idxs = branch_t if branch_t is not None else t_idxs
            self._goal_path_vec = compute_goal_path_mask(
                self._n_nodes, self._prereqs_by_idx, self._depth, self._tiers_list, target_node_indices=t_idxs
            )
            self._goal_cache_depth = self._depth.copy()
        goal_path = self._goal_path_vec

        feats = np.zeros((self._n_nodes, NODE_FEAT_DIM), dtype=np.float32)
        feats[:, NodeFeatureIdx.DEPTH_NORM] = self._depth
        feats[:, NodeFeatureIdx.CONFIDENCE] = self._confidence
        feats[:, NodeFeatureIdx.RETENTION] = ret
        feats[:, NodeFeatureIdx.IS_ELIGIBLE] = elig
        feats[:, NodeFeatureIdx.NEEDS_REVIEW] = np.where(
            (self._depth >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION) & (ret < 0.60), 1.0, 0.0
        )
        feats[:, NodeFeatureIdx.TIER_DIFFICULTY] = self._tier_norm_vec
        feats[:, NodeFeatureIdx.CODE_SCORE] = self._code_score
        feats[:, NodeFeatureIdx.IS_GOAL_PATH] = goal_path
        feats[:, NodeFeatureIdx.IS_SHARED_CORE] = self._is_shared_vec
        feats[:, NodeFeatureIdx.FAIL_STREAK_NORM] = np.minimum(1.0, self._fail_streak.astype(np.float32) / 3.0)
        feats[:, NodeFeatureIdx.HINT_LATENCY_FRICTION] = self._friction
        feats[:, NodeFeatureIdx.HAS_LAB_FLAG] = self._has_lab_vec
        feats[:, NodeFeatureIdx.CLUSTER_PASS_RATE] = np.array(
            [cluster_rates.get(c, 0.5) for c in self._cluster_names], dtype=np.float32
        )
        feats[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = fatigue

        return GraphObservation(
            node_order=tuple(n.slug for n in self.graph.nodes),
            node_features=np.clip(feats, 0.0, 1.0),
            adj_in=self._adj_in,
            adj_out=self._adj_out,
            has_code_challenge=(self._has_lab_vec > 0.5),
        )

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
        return {"node_features": x_pad, "adj_in": in_pad, "adj_out": out_pad}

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
            slug = str(self._rng.choice(TRAIN_SCENARIOS))

        self.graph = DOMAIN_GRAPHS[slug]
        self.max_steps = self._explicit_max_steps if self._explicit_max_steps is not None else (130 if self.graph.path_mode == "se_adaptive" else 75)
        self._adj_in, self._adj_out = build_normalized_adjacencies(self.graph)
        self._n_nodes = len(self.graph.nodes)
        self._depth = np.zeros(self._n_nodes, dtype=np.float32)
        self._confidence = np.zeros(self._n_nodes, dtype=np.float32)
        self._stability = np.full(self._n_nodes, INITIAL_STABILITY_DAYS, dtype=np.float32)
        self._dt = np.zeros(self._n_nodes, dtype=np.float32)
        self._code_score = np.zeros(self._n_nodes, dtype=np.float32)
        self._fail_streak = np.zeros(self._n_nodes, dtype=np.int32)
        self._friction = np.zeros(self._n_nodes, dtype=np.float32)
        self._placement_cleared = np.zeros(self._n_nodes, dtype=bool)
        self._has_lab_vec = np.array([1.0 if n.has_code_challenge else 0.0 for n in self.graph.nodes], dtype=np.float32)
        self._tier_norm_vec = np.array([float(n.tier) / 4.0 for n in self.graph.nodes], dtype=np.float32)
        self._is_shared_vec = np.array([1.0 if n.is_shared else 0.0 for n in self.graph.nodes], dtype=np.float32)
        self._prereqs_by_idx = [n.prerequisites for n in self.graph.nodes]
        self._tiers_list = [int(n.tier) for n in self.graph.nodes]
        self._cluster_names = tuple(n.cluster for n in self.graph.nodes)
        self._goal_cache_depth = np.full(self._n_nodes, -1.0, dtype=np.float32)
        self._committed_se_branch = None
        self._step_count = 0
        self._frustration = 0.0
        self._cluster_passes = {}
        self._cluster_attempts = {}
        self._recent_outcomes = deque(maxlen=4)

        (
            self._alpha_vec,
            self._alpha,
            self._lambda_forget,
            self._beta_code,
            self._gamma_load,
        ) = sample_hidden_persona(self._rng)

        curriculum_stage = int(options.get("curriculum_stage", 2)) if options else 2
        if options and "goal_target_slugs" in options and options["goal_target_slugs"]:
            self._goal_target_slugs = tuple(str(s) for s in options["goal_target_slugs"])
        elif self.graph.path_mode == "se_adaptive":
            self._goal_target_slugs = None
        elif curriculum_stage == 0:
            cands = [n.slug for n in self.graph.nodes if n.tier in (2, 3)]
            self._goal_target_slugs = (str(self._rng.choice(cands)),) if cands else None
        elif curriculum_stage == 1:
            cands = [n.slug for n in self.graph.nodes if n.tier >= 3]
            self._goal_target_slugs = (str(self._rng.choice(cands)),) if cands else None
        else:
            if float(self._rng.random()) < 0.40:
                cands = [n.slug for n in self.graph.nodes if n.tier >= 3]
                k_targets = 2 if len(cands) >= 2 and float(self._rng.random()) < 0.35 else 1
                chosen = self._rng.choice(cands, size=min(k_targets, len(cands)), replace=False)
                self._goal_target_slugs = tuple(str(s) for s in chosen) if len(cands) else None
            else:
                self._goal_target_slugs = None

        slug_to_idx = {n.slug: n.node_idx for n in self.graph.nodes}
        self._goal_target_indices = (
            [slug_to_idx[s] for s in self._goal_target_slugs if s in slug_to_idx]
            if self._goal_target_slugs
            else None
        )

        obs0 = self.build_graph_observation()
        goal_col = obs0.node_features[:, NodeFeatureIdx.IS_GOAL_PATH]
        self._goal_mask_indices = {i for i in range(self._n_nodes) if float(goal_col[i]) > 0.5}
        if not self._goal_mask_indices:
            self._goal_mask_indices = set(range(self._n_nodes))

        use_prior = bool(options.get("include_prior_states", self.include_prior_states)) if options else self.include_prior_states
        seed_core_transfer = bool(options.get("seed_core_transfer", False)) if options else False
        seeded_core = False
        if use_prior and self.graph.path_mode == "se_adaptive":
            seed_diagnostic_cluster_probes(self._rng, self._alpha_vec, self._cluster_passes, self._cluster_attempts)
            core_p = 0.80 if curriculum_stage == 0 else (0.50 if curriculum_stage == 1 else 0.25)
            if seed_core_transfer and float(self._rng.random()) < core_p:
                maybe_seed_core_spine_prior(self.graph, self._depth, self._confidence, self._stability, self._dt, self._code_score, full_mastery=True)
                seeded_core = True
        force_pl = bool(options.get("seed_placement_cleared", False)) if options else False
        if (use_prior and not seeded_core) and (force_pl or float(self._rng.random()) < 0.20):
            maybe_seed_placement_cleared_prior(
                self._rng, self.graph, self._depth, self._confidence,
                self._stability, self._dt, self._placement_cleared,
            )
        elif use_prior and not seeded_core and float(self._rng.random()) < 0.30:
            k_prior = int(self._rng.integers(1, min(4, self._n_nodes)))
            for _ in range(k_prior):
                elig_cands = [
                    n.node_idx
                    for n in self.graph.nodes
                    if self._depth[n.node_idx] < 0.75
                    and (n.is_core_spine if self.graph.path_mode == "se_adaptive" else n.tier <= 2)
                    and all(self._depth[p] >= 0.75 for p in n.prerequisites)
                ]
                if not elig_cands:
                    break
                c_idx = int(self._rng.choice(elig_cands))
                self._depth[c_idx] = 0.75
                self._confidence[c_idx] = float(self._rng.uniform(0.70, 0.88))
                self._stability[c_idx] = float(self._rng.uniform(3.0, 4.5))
                self._dt[c_idx] = float(self._rng.uniform(0.25, 2.5))

        return self._get_obs(), {
            "domain_slug": slug,
            "path_mode": self.graph.path_mode,
            "n_nodes": self._n_nodes,
        }

    def step(
        self,
        action: tuple[int, int] | np.ndarray,
    ) -> tuple[dict[str, np.ndarray], float, bool, bool, dict[str, Any]]:
        v, m = int(action[0]), int(action[1])
        self._step_count += 1

        for u in range(self._n_nodes):
            if u != v and self._depth[u] >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                self._dt[u] += STEP_ELAPSED_DAYS

        if v < 0 or v >= self._n_nodes or m < 0 or m >= NUM_MODES:
            truncated = bool(self._step_count >= self.max_steps)
            return (
                self._get_obs(), float(MultiObjectiveRewardCalculator.PREREQ_VIOLATION_PENALTY), False, truncated,
                {"prerequisite_violation": True, "redundant_action": False, "invalid_pad": True, "goal_mastered": False, "dropped_out": False},
            )
        elig = self._compute_eligible_vec()
        if elig[v] < 0.5:
            truncated = bool(self._step_count >= self.max_steps)
            return (
                self._get_obs(), float(MultiObjectiveRewardCalculator.PREREQ_VIOLATION_PENALTY), False, truncated,
                {"prerequisite_violation": True, "redundant_action": False, "invalid_pad": False, "goal_mastered": False, "dropped_out": False},
            )

        ret_before_vec = self._compute_retention_vec()
        ret_before = float(ret_before_vec[v])
        fatigue_before = compute_session_fatigue(self._recent_outcomes)
        rev_max_ret = 0.96 if fatigue_before >= 0.50 else 0.72

        deep_invalid = self._depth[v] < 0.25 or self._depth[v] >= 1.0 or (self._depth[v] >= 0.75 and bool(self._has_lab_vec[v] > 0.5))
        if (
            (m == LearningMode.LEARN_NEW and self._depth[v] >= 0.50)
            or (m == LearningMode.DEEP_PROBE and deep_invalid)
            or (
                m == LearningMode.CODE_PRACTICE
                and (self._depth[v] < 0.75 or self._depth[v] >= 1.0 or self._code_score[v] >= 1.0)
            )
            or (m == LearningMode.SPACED_REVIEW and (self._depth[v] < 0.50 or ret_before >= rev_max_ret))
        ):
            truncated = bool(self._step_count >= self.max_steps)
            return (
                self._get_obs(),
                float(MultiObjectiveRewardCalculator.REDUNDANT_ACTION_PENALTY),
                False,
                truncated,
                {"prerequisite_violation": False, "redundant_action": True, "invalid_pad": False, "goal_mastered": False, "dropped_out": False},
            )

        node = self.graph.nodes[v]
        prereq_mean = float(np.mean([self._depth[p] for p in node.prerequisites])) if node.prerequisites else 1.0
        n_unfinished = int(
            np.sum((self._depth > 0.0) & (self._depth < 0.75) & (np.arange(self._n_nodes) != v))
        )
        cog_load_pen = min(0.22, self._gamma_load * n_unfinished)
        depth_old = float(self._depth[v])
        code_old = float(self._code_score[v])
        fail_streak_before = int(self._fail_streak[v])

        node_alpha = get_node_alpha(
            node, self.graph, self._alpha_vec, self._alpha,
            committed_branch=(self._committed_se_branch if float(self._goal_path_vec[v]) > 0.5 else None),
        )
        p_pass = compute_step_pass_probability(
            node=node, mode=m, depth_old=depth_old, prereq_mean=prereq_mean,
            node_alpha=node_alpha, beta_code=self._beta_code, cognitive_load_pen=cog_load_pen,
            session_fatigue=fatigue_before, is_se_adaptive=(self.graph.path_mode == "se_adaptive"),
        )
        passed = bool(self._rng.random() < p_pass)
        score = float(self._rng.uniform(0.75, 1.0)) if passed else float(self._rng.uniform(0.25, 0.60))

        self._recent_outcomes.append(1 if passed else 0)
        if passed and m == LearningMode.SPACED_REVIEW:
            self._recent_outcomes.clear()
        if m != LearningMode.SPACED_REVIEW and node.cluster != "core":
            self._cluster_attempts[node.cluster] = self._cluster_attempts.get(node.cluster, 0) + 1
            if passed:
                self._cluster_passes[node.cluster] = self._cluster_passes.get(node.cluster, 0) + 1

        apply_mastery_transition(
            v=v, m=m, passed=passed, score=score, depth_old=depth_old, node=node,
            depth=self._depth, confidence=self._confidence, stability=self._stability,
            dt=self._dt, code_score=self._code_score, fail_streak=self._fail_streak, friction=self._friction,
        )
        self._frustration, zpd_overload, dropped_out = update_frustration_state(
            frustration=self._frustration,
            passed=passed,
            mode=m,
            tier=node.tier,
            session_fatigue=fatigue_before,
        )

        ret_after_vec = self._compute_retention_vec()
        ret_after = float(ret_after_vec[v])
        just_committed = False
        if (
            self.graph.path_mode == "se_adaptive"
            and self._committed_se_branch is None
            and node.cluster in SE_CLUSTERS
            and float(self._depth[v]) >= 0.50
            and all(float(self._depth[n.node_idx]) >= 0.75 for n in self.graph.nodes if n.is_core_spine)
        ):
            self._committed_se_branch = node.cluster
            just_committed = True
        active_branch, _ = resolve_se_active_branch(
            self.graph, self._depth, committed_branch=self._committed_se_branch
        )
        comp = evaluate_goal_completion(
            graph=self.graph,
            depth=self._depth,
            retention=ret_after_vec,
            goal_mask_indices=self._goal_mask_indices,
            alpha_vec=self._alpha_vec,
            active_branch=active_branch,
        )
        goal_mastered = bool(comp["goal_mastered"]) and not dropped_out
        is_goal_node = bool(float(self._goal_path_vec[v]) > 0.5)
        apt_fit = (
            compute_cluster_pass_rate(node.cluster, self._cluster_passes, self._cluster_attempts) - 0.50
            if (self.graph.path_mode == "se_adaptive" and not node.is_core_spine and node.cluster != "core")
            else 0.0
        )
        commit_fit = 0.0
        if just_committed:
            obs_rates = {c: compute_cluster_pass_rate(c, self._cluster_passes, self._cluster_attempts) for c in SE_CLUSTERS}
            diff = obs_rates.get(node.cluster, 0.5) - max(obs_rates.values())
            commit_fit = max(-3.75, 3.0 + 12.0 * diff)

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
            is_goal_path=is_goal_node,
            dropped_out=dropped_out,
            zpd_overload=zpd_overload,
            aptitude_fit_delta=apt_fit,
            branch_commit_fit=commit_fit,
        )
        terminated = bool(goal_mastered or dropped_out)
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
                "dropped_out": dropped_out,
                "zpd_overload": zpd_overload,
                "core_retention_mean": comp["core_retention_mean"],
                "completed_branch_cluster": comp["completed_branch_cluster"],
                "strongest_alpha_cluster": comp["strongest_alpha_cluster"],
                "aptitude_branch_aligned": comp["aptitude_branch_aligned"],
            },
        )


class PaddedFlatEnvWrapper(gym.Env[Any, Any]):
    """Padded N_max=40 flat wrapper (560-dim obs, Discrete(160)) for DQN-MLP & PPO-MLP."""

    def __init__(self, inner_env: MultiDomainStudentSimulatorEnv) -> None:
        super().__init__()
        self.inner_env = inner_env
        self.observation_space = spaces.Box(
            low=0.0, high=1.0, shape=(MAX_NODES_PAD * NODE_FEAT_DIM,), dtype=np.float32
        )
        self.action_space = spaces.Discrete(MAX_NODES_PAD * NUM_MODES)

    def _pad_obs(self, obs: dict[str, np.ndarray]) -> np.ndarray:
        x = obs["node_features"]
        padded = np.zeros((MAX_NODES_PAD, NODE_FEAT_DIM), dtype=np.float32)
        n = min(x.shape[0], MAX_NODES_PAD)
        padded[:n] = x[:n]
        return padded.reshape(-1)

    def reset(
        self, *, seed: int | None = None, options: dict[str, Any] | None = None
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
    "COGNITIVE_COSTS", "DOMAIN_GRAPHS", "HELDOUT_CLOUD_SECURITY_GRAPH", "HELDOUT_ZERO_SHOT_DOMAIN",
    "MASTER_SE_GRAPH", "MAX_NODES_PAD", "NODE_FEAT_DIM", "NUM_MODES", "SE_CLUSTERS",
    "STEP_ELAPSED_DAYS", "TRAIN_DOMAINS", "TRAIN_SCENARIOS", "DomainGraphSpec", "DomainNodeSpec",
    "MultiDomainStudentSimulatorEnv", "PaddedFlatEnvWrapper", "UnifiedSEStudentSimulatorEnv",
    "build_normalized_adjacencies", "compute_master_dag_sha256",
]
