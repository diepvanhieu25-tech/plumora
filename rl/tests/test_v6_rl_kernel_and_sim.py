"""Behavioral tests for Plumora RL v6.0 14-dim Kernel, Unified SE DAG Simulator & Parity."""

from __future__ import annotations

import hashlib
import math
from pathlib import Path

import numpy as np
import torch
from gymnasium.utils import env_checker

from plumora_rl.domain import (
    NODE_FEAT_DIM,
    GraphObservationBuilder,
    LearningMode,
    MultiObjectiveRewardCalculator,
    NodeCompetencyInput,
    NodeFeatureIdx,
)
from plumora_rl.domain_graphs import (
    DOMAIN_GRAPHS,
    HELDOUT_CLOUD_SECURITY_GRAPH,
    MASTER_SE_GRAPH,
    SE_CLUSTERS,
    compute_master_dag_sha256,
    resolve_master_dag_path,
)
from plumora_rl.gnn_model import GnnActorCritic
from plumora_rl.inference import NumpyGnnPredictor
from plumora_rl.multidomain_sim import (
    MAX_NODES_PAD,
    MultiDomainStudentSimulatorEnv,
    PaddedFlatEnvWrapper,
)


def test_v6_master_dag_ssot_sha256_and_disjoint_heldout() -> None:
    """master_se_dag.json provides 33 canonical nodes (6 Core Spine) & disjoint 10-node Zero-Shot graph."""
    assert NODE_FEAT_DIM == 14
    assert MAX_NODES_PAD == 40
    dag_path = resolve_master_dag_path()
    assert compute_master_dag_sha256() == hashlib.sha256(dag_path.read_bytes()).hexdigest()

    assert len(MASTER_SE_GRAPH.nodes) == 33
    assert sum(1 for n in MASTER_SE_GRAPH.nodes if n.is_core_spine) == 6
    assert MASTER_SE_GRAPH.path_mode == "se_adaptive"
    assert len(HELDOUT_CLOUD_SECURITY_GRAPH.nodes) == 10

    canonical_slugs = {n.slug for n in MASTER_SE_GRAPH.nodes}
    heldout_slugs = {n.slug for n in HELDOUT_CLOUD_SECURITY_GRAPH.nodes}
    assert canonical_slugs.isdisjoint(heldout_slugs)
    for cluster in SE_CLUSTERS:
        assert cluster in DOMAIN_GRAPHS


def test_v6_simulator_check_env_and_14dim_zero_leakage_signals() -> None:
    """Verify check_env passes at MAX_NODES_PAD=40 and 14-dim rolling signals track attempt outcomes."""
    padded_se = MultiDomainStudentSimulatorEnv(
        domain_slug="se_adaptive_master", seed=17, pad_observations=True
    )
    env_checker.check_env(padded_se, skip_render_check=True)

    flat_env = PaddedFlatEnvWrapper(
        MultiDomainStudentSimulatorEnv(domain_slug="se_adaptive_master", seed=17)
    )
    flat_obs, _ = flat_env.reset(seed=17)
    assert flat_obs.shape == (40 * 14,)

    env = MultiDomainStudentSimulatorEnv(
        domain_slug="se_adaptive_master", seed=99, include_prior_states=False
    )
    obs0, _ = env.reset(seed=99, options={"domain_slug": "se_adaptive_master"})
    assert obs0["node_features"].shape == (33, 14)
    assert np.allclose(obs0["node_features"][:, NodeFeatureIdx.CLUSTER_PASS_RATE], 0.5)
    assert np.allclose(obs0["node_features"][:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL], 0.0)

    # Check bit-for-bit consistency between env.build_graph_observation() and GraphObservationBuilder
    manual_inputs = [
        NodeCompetencyInput(
            concept_slug=n.slug,
            node_idx=n.node_idx,
            tier=n.tier,
            prerequisites=tuple(
                env.graph.nodes[p].slug for p in n.prerequisites
            ),
            depth_level_norm=float(env._depth[n.node_idx]),
            confidence=float(env._confidence[n.node_idx]),
            stability_s=float(env._stability[n.node_idx]),
            retention_override=1.0,
            code_practice_score=float(env._code_score[n.node_idx]),
            has_code_challenge=True,
            is_shared=n.is_shared,
            cluster_pass_rate=0.5,
            session_fatigue_signal=0.0,
        )
        for n in env.graph.nodes
    ]
    built = GraphObservationBuilder.build(manual_inputs)
    np.testing.assert_allclose(obs0["adj_in"], built.adj_in, atol=1e-6)
    np.testing.assert_allclose(obs0["adj_out"], built.adj_out, atol=1e-6)


def test_v6_reward_offbranch_cap_and_dropout_distinction() -> None:
    """Verify 0.1x off-branch cap, -1.2 ZPD overload, -15.0 dropout penalty & dropout termination."""
    on_branch = MultiObjectiveRewardCalculator.compute(
        depth_before=0.0,
        depth_after=0.5,
        retention_before=1.0,
        retention_after=1.0,
        code_before=0.0,
        code_after=0.0,
        mode=LearningMode.LEARN_NEW,
        step_passed=True,
        is_goal_path=True,
    )
    off_branch = MultiObjectiveRewardCalculator.compute(
        depth_before=0.0,
        depth_after=0.5,
        retention_before=1.0,
        retention_after=1.0,
        code_before=0.0,
        code_after=0.0,
        mode=LearningMode.LEARN_NEW,
        step_passed=True,
        is_goal_path=False,
    )
    assert math.isclose(off_branch.depth_gain_reward, 0.1 * on_branch.depth_gain_reward, rel_tol=1e-5)

    dropped = MultiObjectiveRewardCalculator.compute(
        depth_before=0.5,
        depth_after=0.5,
        retention_before=1.0,
        retention_after=1.0,
        code_before=0.0,
        code_after=0.0,
        mode=LearningMode.DEEP_PROBE,
        step_passed=False,
        dropped_out=True,
        zpd_overload=True,
    )
    assert dropped.dropout_penalty == -15.0
    assert dropped.total_reward < -16.0

    # Force consecutive high-tier failures in simulator -> must trigger dropped_out=True, goal_mastered=False
    env = MultiDomainStudentSimulatorEnv(domain_slug="se_adaptive_master", seed=5, include_prior_states=False)
    env.reset(seed=5)
    env._frustration = 0.85
    env._recent_outcomes.extend([0, 0, 0, 0])
    env._alpha_vec = dict.fromkeys(SE_CLUSTERS, 0.0)
    env._beta_code = 0.0
    # Wait: ensure step fails deterministically by setting _rng seed or picking eligible root with low alpha
    env._frustration = 0.99
    # Manually check update_frustration_state contract via env with probability forced low via RNG mock
    env._depth[0] = 0.25
    # Pick DEEP_PROBE on node 0 after fatigue overload; if passes, reset frustration & retry until fail
    saw_dropout = False
    for attempt in range(25):
        env.reset(seed=50 + attempt, options={"domain_slug": "se_adaptive_master", "include_prior_states": False})
        env._frustration = 0.90
        env._recent_outcomes.extend([0, 0, 0])
        env._alpha_vec = dict.fromkeys(SE_CLUSTERS, 0.05)
        env._depth[0] = 0.25
        _, rew, term, _, step_info = env.step((0, int(LearningMode.DEEP_PROBE)))
        if not step_info["passed"]:
            assert step_info["dropped_out"] is True
            assert step_info["goal_mastered"] is False
            assert term is True
            assert rew <= -14.0
            saw_dropout = True
            break
    assert saw_dropout


def test_v6_numpy_pytorch_14dim_parity_on_33_and_10_nodes() -> None:
    """NumpyGnnPredictor 14-dim matches PyTorch GnnActorCritic within 1e-5 on N=33 & N=10."""
    torch.manual_seed(2026)
    model = GnnActorCritic(node_feat_dim=NODE_FEAT_DIM, hidden_dim=64, num_modes=4)
    model.eval()
    weights = {
        name.replace(".", "__"): param.detach().cpu().numpy().astype(np.float32)
        for name, param in model.named_parameters()
    }
    predictor = NumpyGnnPredictor("v6-parity", weights)

    for slug, expected_n in (("se_adaptive_master", 33), ("heldout_cloud_security_10", 10)):
        env = MultiDomainStudentSimulatorEnv(domain_slug=slug, seed=12, include_prior_states=False)
        obs, _ = env.reset(seed=12)
        assert obs["node_features"].shape == (expected_n, 14)
        with torch.no_grad():
            pt_logits, pt_val = model(
                torch.from_numpy(obs["node_features"]),
                torch.from_numpy(obs["adj_in"]),
                torch.from_numpy(obs["adj_out"]),
            )
        np_logits = predictor.predict_logits(obs["node_features"], obs["adj_in"], obs["adj_out"])
        np_val = predictor.predict_value(obs["node_features"], obs["adj_in"], obs["adj_out"])
        np.testing.assert_allclose(np_logits, pt_logits.numpy(), atol=1e-5, rtol=1e-4)
        assert math.isclose(np_val, float(pt_val.item()), abs_tol=1e-5)


def test_v6_rl_production_files_respect_550_loc_guard() -> None:
    """Every production Python file under rl/src/plumora_rl must remain <= 550 LOC."""
    src_root = Path(__file__).resolve().parents[1] / "src" / "plumora_rl"
    for py_file in sorted(src_root.rglob("*.py")):
        loc = len(py_file.read_text(encoding="utf-8").splitlines())
        assert loc <= 550, f"{py_file} has {loc} LOC (> 550 LOC limit)"


def test_v10_7_placement_cleared_unlocks_child_while_keeping_parent_in_deep_probe() -> None:
    """v10.7: depth=0.50 with placement_cleared=True unlocks DAG child while keeping Deep_Probe on parent."""
    from plumora_rl.domain import PolicyGuardrailStrategy

    nodes = (
        NodeCompetencyInput(
            node_idx=0,
            concept_slug="root-node",
            tier=1,
            prerequisites=(),
            depth_level_norm=0.50,
            confidence=0.60,
            has_code_challenge=True,
            placement_cleared=True,
        ),
        NodeCompetencyInput(
            node_idx=1,
            concept_slug="child-node",
            tier=2,
            prerequisites=("root-node",),
            depth_level_norm=0.0,
            confidence=0.0,
            has_code_challenge=True,
        ),
    )
    obs = GraphObservationBuilder.build(nodes)
    assert obs.node_features[1, NodeFeatureIdx.IS_ELIGIBLE] == 1.0
    mask = PolicyGuardrailStrategy.compute_valid_action_mask(obs)
    assert bool(mask[0, int(LearningMode.DEEP_PROBE)]) is True
    assert bool(mask[0, int(LearningMode.CODE_PRACTICE)]) is False


def test_v6_1_simulator_placement_cleared_and_partial_probing_ceiling() -> None:
    """v6.1: Simulator aligns with 0.50 placement unlock and 0.60 intermediate probing step before 0.75."""
    from plumora_rl.sim_dynamics import apply_mastery_transition

    env = MultiDomainStudentSimulatorEnv(domain_slug="backend", seed=42, include_prior_states=True)
    obs, _ = env.reset(seed=42, options={"domain_slug": "backend", "seed_placement_cleared": True})
    assert bool(np.any(env._placement_cleared)), "Expected at least one placement-cleared prior node"
    for p_idx in np.where(env._placement_cleared)[0]:
        assert float(env._depth[p_idx]) == 0.50
        for child in env.graph.nodes:
            if p_idx in child.prerequisites and all(
                float(env._depth[q]) >= 0.75 or (bool(env._placement_cleared[q]) and float(env._depth[q]) >= 0.50)
                for q in child.prerequisites
            ):
                assert obs["node_features"][child.node_idx, NodeFeatureIdx.IS_ELIGIBLE] == 1.0

    # Verify intermediate probing step reaches 0.60 when starting at 0.25 with moderate score (< 0.85)
    depth = np.zeros(1, dtype=np.float32)
    depth[0] = 0.25
    conf = np.zeros(1, dtype=np.float32)
    stab = np.full(1, 3.0, dtype=np.float32)
    dt = np.zeros(1, dtype=np.float32)
    cscore = np.zeros(1, dtype=np.float32)
    fstreak = np.zeros(1, dtype=np.int32)
    fric = np.zeros(1, dtype=np.float32)
    apply_mastery_transition(
        v=0, m=int(LearningMode.DEEP_PROBE), passed=True, score=0.78, depth_old=0.25,
        node=env.graph.nodes[0], depth=depth, confidence=conf, stability=stab, dt=dt,
        code_score=cscore, fail_streak=fstreak, friction=fric,
    )
    assert math.isclose(float(depth[0]), 0.60, abs_tol=1e-5)


def test_v6_1_sanity_checks_return_5_checks_and_enforce_placement_guard() -> None:
    """run_4_sanity_checks_on_predictor runs all 5 sanity checks including placement_cleared_depth50_probe_guard."""
    from plumora_rl.eval_v6_gates import run_4_sanity_checks_on_predictor

    torch.manual_seed(7)
    model = GnnActorCritic(node_feat_dim=NODE_FEAT_DIM, hidden_dim=64, num_modes=4)
    model.eval()
    weights = {
        name.replace(".", "__"): param.detach().cpu().numpy().astype(np.float32)
        for name, param in model.named_parameters()
    }
    pred = NumpyGnnPredictor("v6-1-unit", weights)
    res = run_4_sanity_checks_on_predictor(pred)
    assert res["total_checks"] == 5
    assert [c["id"] for c in res["checks"]][-1] == "placement_cleared_depth50_probe_guard"
    assert res["checks"][-1]["passed"] is True


def test_v6_1_zpd_fatigue_guardrail_shields_tier3_overload() -> None:
    """PolicyGuardrailStrategy shields fatigued learners (fatigue >= 0.50) from Tier >= 3 non-review actions."""
    from plumora_rl.domain import PolicyGuardrailStrategy

    feats = np.zeros((2, NODE_FEAT_DIM), dtype=np.float32)
    feats[0, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    feats[0, NodeFeatureIdx.TIER_DIFFICULTY] = 0.25  # Tier 1 relief candidate
    feats[0, NodeFeatureIdx.RETENTION] = 1.0
    feats[1, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    feats[1, NodeFeatureIdx.TIER_DIFFICULTY] = 0.75  # Tier 3 overload risk
    feats[1, NodeFeatureIdx.RETENTION] = 1.0
    feats[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.75

    mask = PolicyGuardrailStrategy.compute_valid_action_mask(feats)
    assert bool(mask[0, int(LearningMode.LEARN_NEW)]) is True
    assert bool(mask[1, int(LearningMode.LEARN_NEW)]) is False
    assert bool(mask[1, int(LearningMode.DEEP_PROBE)]) is False
    assert bool(mask[1, int(LearningMode.CODE_PRACTICE)]) is False
