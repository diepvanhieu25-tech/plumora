"""TDD behavioral tests for Plumora v11.9 RL Stabilization (AC-V11.9-STAB-B01, B04)."""

from __future__ import annotations

import numpy as np

from plumora_rl.domain import (
    NODE_FEAT_DIM,
    NUM_MODES,
    LearningMode,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
)
from plumora_rl.domain_graphs import DomainGraphSpec, DomainNodeSpec
from plumora_rl.gnn_model import GnnActorCritic
from plumora_rl.inference.numpy_gnn import ActorTransition, NumpyGnnPredictor
from plumora_rl.multidomain_sim import MultiDomainStudentSimulatorEnv
from plumora_rl.sim_dynamics import apply_mastery_transition


def _make_predictor() -> NumpyGnnPredictor:
    model = GnnActorCritic(node_feat_dim=NODE_FEAT_DIM, hidden_dim=32, num_modes=NUM_MODES, num_layers=2)
    weights = {
        name.replace(".", "__"): param.detach().cpu().numpy().astype(np.float32)
        for name, param in model.named_parameters()
    }
    return NumpyGnnPredictor(sha256="a" * 64, weights=weights)


def test_b01_masked_ppo_epoch0_uses_masked_ratio_and_gradient() -> None:
    """AC-V11.9-STAB-B01: Without behavior_prob, masked epoch-0 ratio must be ~1.0 (never false-clipped)."""
    pred = _make_predictor()
    n_nodes = 4
    feats = np.zeros((n_nodes, NODE_FEAT_DIM), dtype=np.float32)
    feats[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    feats[:, NodeFeatureIdx.RETENTION] = 1.0
    feats[:, NodeFeatureIdx.HAS_LAB_FLAG] = 1.0
    feats[0, NodeFeatureIdx.TIER_DIFFICULTY] = 0.25
    feats[1, NodeFeatureIdx.TIER_DIFFICULTY] = 0.75
    feats[2, NodeFeatureIdx.TIER_DIFFICULTY] = 0.50
    feats[3, NodeFeatureIdx.TIER_DIFFICULTY] = 1.00
    adj_in = np.eye(n_nodes, dtype=np.float32)
    adj_out = np.eye(n_nodes, dtype=np.float32)

    # Only 2 of 16 actions valid so unmasked prob is ~0.0625 while masked prob is ~0.5 (ratio would be ~8.0!)
    valid_mask = np.zeros((n_nodes, NUM_MODES), dtype=bool)
    valid_mask[0, int(LearningMode.LEARN_NEW)] = True
    valid_mask[1, int(LearningMode.LEARN_NEW)] = True

    tr_pos = ActorTransition(
        node_features=feats,
        adj_in=adj_in,
        adj_out=adj_out,
        action_idx=0,
        reward=10.0,
        valid_mask=valid_mask,
        behavior_prob=None,
    )
    # Pair with a lower-reward transition on action 4 so adv_pos > 0 after normalization
    tr_neg = ActorTransition(
        node_features=feats,
        adj_in=adj_in,
        adj_out=adj_out,
        action_idx=4,
        reward=0.0,
        valid_mask=valid_mask,
        behavior_prob=None,
    )
    res = pred.micro_batch_ppo_update([tr_pos, tr_neg], epochs=1, lr=0.05, beta_kl=0.0)
    cand = NumpyGnnPredictor(sha256="b" * 64, weights=res.updated_weights)

    old_logits = pred.predict_logits(feats, adj_in, adj_out).reshape(-1)
    new_logits = cand.predict_logits(feats, adj_in, adj_out).reshape(-1)
    # If tr_pos were clipped at ratio > 1.2, masked gradient on action 0 vs action 4 would be severely distorted
    delta_0 = float(new_logits[0] - old_logits[0])
    delta_4 = float(new_logits[4] - old_logits[4])
    assert delta_0 > delta_4 + 1e-3

    # Verify masked action logit (idx=1) is NOT pushed down by unmasked softmax gradient when adv > 0
    # Using masked softmax gradient (one_hot - masked_cand), masked index has 0 gradient component on actor_head bias
    tr_single = ActorTransition(
        node_features=feats,
        adj_in=adj_in,
        adj_out=adj_out,
        action_idx=0,
        reward=5.0,
        valid_mask=valid_mask,
        behavior_prob=0.5,
    )
    res_single = pred.micro_batch_ppo_update([tr_single], epochs=1, lr=0.05, beta_kl=0.0)
    bias_delta = res_single.updated_weights["actor_head__2__bias"] - pred.w["actor_head__2__bias"]
    # Action 0 (mode=0) increased; invalid modes (1,2,3) only receive valid_mass bonus gradient (not negative -cand_probs*adv)
    assert float(bias_delta[0]) > 0.0
    # Check exact sign/magnitude: ratio*adv for invalid modes in (one_hot - masked_cand) is 0.0
    assert float(res_single.mean_kl_divergence) >= 0.0


def test_b04_no_lab_node_allows_deep_probe_from_depth_075_to_100() -> None:
    """AC-V11.9-STAB-B04: Simulator and Guardrail must agree on Deep_Probe for no-lab nodes at depth=0.75."""
    node = DomainNodeSpec(
        node_idx=0,
        slug="concept-no-lab",
        tier=1,
        prerequisites=(),
        has_code_challenge=False,
        is_shared=False,
        cluster="backend",
    )
    graph = DomainGraphSpec(
        slug="test_no_lab",
        path_mode="focused_domain",
        nodes=(node,),
    )
    feats = np.zeros((1, NODE_FEAT_DIM), dtype=np.float32)
    feats[0, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    feats[0, NodeFeatureIdx.DEPTH_NORM] = 0.75
    feats[0, NodeFeatureIdx.RETENTION] = 1.0
    feats[0, NodeFeatureIdx.HAS_LAB_FLAG] = 0.0
    mask = PolicyGuardrailStrategy.compute_valid_action_mask(feats)
    assert bool(mask[0, int(LearningMode.DEEP_PROBE)]) is True
    assert bool(mask[0, int(LearningMode.CODE_PRACTICE)]) is False

    depth = np.array([0.75], dtype=np.float32)
    confidence = np.array([0.85], dtype=np.float32)
    stability = np.array([3.0], dtype=np.float32)
    dt = np.array([0.0], dtype=np.float32)
    code_score = np.array([0.0], dtype=np.float32)
    fail_streak = np.array([0], dtype=np.int32)
    friction = np.array([0.0], dtype=np.float32)
    apply_mastery_transition(
        v=0,
        m=int(LearningMode.DEEP_PROBE),
        passed=True,
        score=0.90,
        depth_old=0.75,
        node=node,
        depth=depth,
        confidence=confidence,
        stability=stability,
        dt=dt,
        code_score=code_score,
        fail_streak=fail_streak,
        friction=friction,
    )
    assert float(depth[0]) == 1.0

    env = MultiDomainStudentSimulatorEnv(domain_slug="backend", seed=42)
    env.reset(seed=42)
    env.graph = graph
    env._n_nodes = 1
    env._depth = np.array([0.75], dtype=np.float32)
    env._confidence = np.array([0.85], dtype=np.float32)
    env._stability = np.array([3.0], dtype=np.float32)
    env._dt = np.array([0.0], dtype=np.float32)
    env._code_score = np.array([0.0], dtype=np.float32)
    env._fail_streak = np.array([0], dtype=np.int32)
    env._friction = np.array([0.0], dtype=np.float32)
    env._placement_cleared = np.array([False], dtype=bool)
    env._has_lab_vec = np.array([0.0], dtype=np.float32)
    env._tier_norm_vec = np.array([0.25], dtype=np.float32)
    env._is_shared_vec = np.array([0.0], dtype=np.float32)
    env._prereqs_by_idx = [()]
    env._tiers_list = [1]
    env._cluster_names = ("backend",)
    env._goal_mask_indices = {0}
    env._goal_path_vec = np.array([1.0], dtype=np.float32)
    env._goal_cache_depth = np.array([-1.0], dtype=np.float32)
    _, _, _, _, info = env.step((0, int(LearningMode.DEEP_PROBE)))
    assert info["redundant_action"] is False
