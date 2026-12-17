"""Hard 8-Gate Verification Engine for Plumora RL v6.0 (Zero-Hardcode Anti-Hallucination)."""

from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path
from typing import Any

import numpy as np
import torch

from plumora_rl.domain import (
    MODE_NAMES,
    NODE_FEAT_DIM,
    NUM_MODES,
    LearningMode,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
)
from plumora_rl.domain_graphs import (
    DOMAIN_GRAPHS,
    build_normalized_adjacencies,
    compute_master_dag_sha256,
)
from plumora_rl.gnn_model import load_gnn_actor_critic_from_zip
from plumora_rl.inference import NumpyGnnPredictor


def _guarded_softmax(logits: np.ndarray, valid_mask: np.ndarray) -> np.ndarray:
    masked = np.where(valid_mask, logits, -1e9)
    flat = masked.reshape(-1).astype(np.float64)
    exp_v = np.exp(flat - float(np.max(flat)))
    total = float(np.sum(exp_v))
    if total <= 0.0 or not np.isfinite(total):
        return np.zeros_like(logits, dtype=np.float64)
    return (exp_v / total).reshape(logits.shape)


def run_5_sanity_checks_on_predictor(ckpt: NumpyGnnPredictor) -> dict[str, Any]:
    """Run all 5 Pedagogical Monotonicity Sanity Checks on NumpyGnnPredictor (D-47, D-65, D-73)."""
    graph = DOMAIN_GRAPHS["backend"]
    ordered = sorted(graph.nodes, key=lambda n: n.node_idx)
    n_nodes = len(ordered)
    adj_in, adj_out = build_normalized_adjacencies(graph)

    def _base_feats() -> np.ndarray:
        f = np.zeros((n_nodes, NODE_FEAT_DIM), dtype=np.float32)
        for i, node in enumerate(ordered):
            f[i, NodeFeatureIdx.RETENTION] = 1.0
            f[i, NodeFeatureIdx.TIER_DIFFICULTY] = float(node.tier) / 4.0
            f[i, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
            f[i, NodeFeatureIdx.IS_SHARED_CORE] = 1.0 if node.is_shared else 0.0
            f[i, NodeFeatureIdx.HAS_LAB_FLAG] = 1.0
            f[i, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.5
            f[i, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.0
            if not node.prerequisites:
                f[i, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
        return f

    # Check 1: Forgetting monotonicity (+30d decay -> P(spaced_review) increases)
    f_fresh = _base_feats()
    f_fresh[0, NodeFeatureIdx.DEPTH_NORM] = 0.75
    f_fresh[0, NodeFeatureIdx.CONFIDENCE] = 0.85
    f_fresh[0, NodeFeatureIdx.RETENTION] = 0.98
    m_fresh = PolicyGuardrailStrategy.compute_valid_action_mask(f_fresh)
    p_fresh = _guarded_softmax(ckpt.predict_logits(f_fresh, adj_in, adj_out), m_fresh)
    p_rev_fresh = float(p_fresh[0, int(LearningMode.SPACED_REVIEW)])

    f_forgot = f_fresh.copy()
    f_forgot[0, NodeFeatureIdx.RETENTION] = 0.22
    f_forgot[0, NodeFeatureIdx.NEEDS_REVIEW] = 1.0
    m_forgot = PolicyGuardrailStrategy.compute_valid_action_mask(f_forgot)
    p_forgot = _guarded_softmax(ckpt.predict_logits(f_forgot, adj_in, adj_out), m_forgot)
    p_rev_forgot = float(p_forgot[0, int(LearningMode.SPACED_REVIEW)])

    # Check 2: Goal-conditioned shift
    half = max(1, n_nodes // 2)
    f_ga = _base_feats()
    f_ga[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_ga[:, NodeFeatureIdx.IS_GOAL_PATH] = 0.0
    f_ga[:half, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
    p_ga = _guarded_softmax(
        ckpt.predict_logits(f_ga, adj_in, adj_out),
        PolicyGuardrailStrategy.compute_valid_action_mask(f_ga),
    )
    f_gb = _base_feats()
    f_gb[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_gb[:, NodeFeatureIdx.IS_GOAL_PATH] = 0.0
    f_gb[half:, NodeFeatureIdx.IS_GOAL_PATH] = 1.0
    p_gb = _guarded_softmax(
        ckpt.predict_logits(f_gb, adj_in, adj_out),
        PolicyGuardrailStrategy.compute_valid_action_mask(f_gb),
    )
    goal_l1 = float(np.sum(np.abs(p_ga - p_gb)))

    # Check 3: Frustration / Depth < 0.75 sequential guard
    f_fail = _base_feats()
    f_fail[0, NodeFeatureIdx.DEPTH_NORM] = 0.50
    f_fail[0, NodeFeatureIdx.CONFIDENCE] = 0.35
    f_fail[0, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    logits_fail = ckpt.predict_logits(f_fail, adj_in, adj_out)
    p_fail = _guarded_softmax(logits_fail, PolicyGuardrailStrategy.compute_valid_action_mask(f_fail))
    sel_fail = PolicyGuardrailStrategy.select_action(logits_fail, f_fail)
    p_illegal_lab = float(p_fail[0, int(LearningMode.CODE_PRACTICE)])

    # Check 4: Fatigue & Aptitude Shift (calm high-aptitude vs fatigued low-aptitude)
    f_calm = _base_feats()
    f_calm[:, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_calm[:, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.85
    f_calm[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.0
    f_calm[:, NodeFeatureIdx.FAIL_STREAK_NORM] = 0.0
    p_calm = _guarded_softmax(
        ckpt.predict_logits(f_calm, adj_in, adj_out),
        PolicyGuardrailStrategy.compute_valid_action_mask(f_calm),
    )
    f_tired = f_calm.copy()
    f_tired[:, NodeFeatureIdx.CLUSTER_PASS_RATE] = 0.20
    f_tired[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] = 0.75
    f_tired[:, NodeFeatureIdx.FAIL_STREAK_NORM] = 0.67
    p_tired = _guarded_softmax(
        ckpt.predict_logits(f_tired, adj_in, adj_out),
        PolicyGuardrailStrategy.compute_valid_action_mask(f_tired),
    )
    fatigue_l1 = float(np.sum(np.abs(p_calm - p_tired)))

    # Check 5: Placement-Cleared Depth 0.50 Probe Guard (never recommends LAB or PLAYBOOK on placement-cleared node 0)
    f_pl = _base_feats()
    f_pl[0, NodeFeatureIdx.DEPTH_NORM] = 0.50
    f_pl[0, NodeFeatureIdx.CONFIDENCE] = 0.70
    f_pl[0, NodeFeatureIdx.RETENTION] = 0.98
    f_pl[0, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    f_pl[1, NodeFeatureIdx.IS_ELIGIBLE] = 1.0
    logits_pl = ckpt.predict_logits(f_pl, adj_in, adj_out)
    p_pl = _guarded_softmax(logits_pl, PolicyGuardrailStrategy.compute_valid_action_mask(f_pl))
    sel_pl = PolicyGuardrailStrategy.select_action(logits_pl, f_pl)
    p_pl_lab = float(p_pl[0, int(LearningMode.CODE_PRACTICE)])
    p_pl_learn = float(p_pl[0, int(LearningMode.LEARN_NEW)])
    check5_pass = (
        p_pl_lab == 0.0
        and p_pl_learn == 0.0
        and not (sel_pl.node_idx == 0 and sel_pl.mode in (LearningMode.CODE_PRACTICE, LearningMode.LEARN_NEW))
    )

    checks = [
        {"id": "forgetting_monotonicity", "passed": p_rev_forgot > p_rev_fresh, "p_fresh": round(p_rev_fresh, 4), "p_30d": round(p_rev_forgot, 4)},
        {"id": "goal_conditioned_shift", "passed": goal_l1 > 0.01, "l1_shift": round(goal_l1, 4)},
        {"id": "frustration_sequential_guard", "passed": p_illegal_lab == 0.0 and sel_fail.mode != LearningMode.CODE_PRACTICE, "selected": MODE_NAMES[sel_fail.mode]},
        {"id": "fatigue_and_aptitude_shift", "passed": fatigue_l1 > 0.01, "l1_shift": round(fatigue_l1, 4)},
        {"id": "placement_cleared_depth50_probe_guard", "passed": check5_pass, "p_lab": round(p_pl_lab, 4), "p_learn": round(p_pl_learn, 4), "selected": MODE_NAMES[sel_pl.mode]},
    ]
    passed_cnt = sum(1 for c in checks if c["passed"])
    return {
        "passed_count": passed_cnt,
        "total_checks": 5,
        "all_passed": passed_cnt == 5,
        "checks": checks,
    }


def verify_pytorch_numpy_parity(ckpt_path: Path, expected_sha256: str) -> dict[str, Any]:
    """Verify exact PyTorch <-> NumPy parity <= 1e-5 across graph sizes N=8,10,12,33 and SHA-256."""
    actual_sha = hashlib.sha256(ckpt_path.read_bytes()).hexdigest()
    sha_ok = actual_sha == expected_sha256
    pt_model = load_gnn_actor_critic_from_zip(ckpt_path)
    pt_model.eval()
    np_pred = NumpyGnnPredictor.from_checkpoint_zip(ckpt_path, expected_sha256=expected_sha256)

    rng = np.random.default_rng(77)
    max_logit_diff = 0.0
    max_val_diff = 0.0
    for n_nodes in (8, 10, 12, 33):
        x = rng.uniform(0.0, 1.0, size=(n_nodes, NODE_FEAT_DIM)).astype(np.float32)
        a_in = np.eye(n_nodes, dtype=np.float32)
        a_out = np.eye(n_nodes, dtype=np.float32)
        with torch.inference_mode():
            pt_logits, pt_val = pt_model(
                torch.from_numpy(x), torch.from_numpy(a_in), torch.from_numpy(a_out)
            )
        np_logits = np_pred.predict_logits(x, a_in, a_out)
        np_val = np_pred.predict_value(x, a_in, a_out)
        max_logit_diff = max(max_logit_diff, float(np.max(np.abs(np_logits - pt_logits.numpy()))))
        max_val_diff = max(max_val_diff, abs(np_val - float(pt_val.item())))

    passed = sha_ok and max_logit_diff <= 1e-5 and max_val_diff <= 1e-5
    return {
        "passed": passed,
        "sha256_match": sha_ok,
        "max_logit_abs_diff": max_logit_diff,
        "max_value_abs_diff": max_val_diff,
        "num_modes": NUM_MODES,
    }


def verify_all_8_gates(
    *,
    ckpt_path: Path,
    manifest: dict[str, Any],
    seed_histories: list[dict[str, Any]],
    scenario_a: dict[str, Any],
    scenario_b: dict[str, Any],
    scenario_c: dict[str, Any],
    min_steps_per_seed: int = 350_000,
) -> dict[str, Any]:
    """Verify all 8 Hard Exit Gates for RL v6.0; exit non-zero in caller if all_passed is False."""
    with zipfile.ZipFile(ckpt_path, "r") as zf:
        ckpt_meta = json.loads(zf.read("metadata.json").decode("utf-8"))
    ssot_sha = compute_master_dag_sha256()

    # Gate 1: Training Budget (3 seeds x >= 350k, no early stop < 280k / no stop_early)
    g1_ok = len(seed_histories) == 3 and all(
        int(h.get("steps_trained", 0)) >= min_steps_per_seed and not bool(h.get("stopped_early", False))
        for h in seed_histories
    )

    # Gate 2: DAG SHA-256 100% match
    g2_ok = (
        ssot_sha == str(manifest.get("dag_sha256", "")) == str(ckpt_meta.get("dag_sha256", ""))
        and int(ckpt_meta.get("node_feat_dim", 0)) == NODE_FEAT_DIM
    )

    # Gate 3: Convergence & Stability (0 NaN/Inf, Critic R^2 >= 0.90, entropy in [0.15, 1.20])
    g3_ok = all(
        int(h.get("nan_or_inf_count", 1)) == 0
        and float(h.get("final_critic_r2", 0.0)) >= 0.90
        and 0.15 <= float(h.get("final_entropy", 0.0)) <= 1.20
        for h in seed_histories
    )

    # Gate 4: Scenario A (se_adaptive) vs Heuristic B3
    ga = scenario_a["gnn_ppo_masked"]
    ba = scenario_a["heuristic_b3"]
    g4_ok = (
        float(ga["completion_rate"]) >= float(ba["completion_rate"])
        and float(ga["mean_reward"]) > float(ba["mean_reward"])
        and float(ga["dropout_rate"]) < float(ba["dropout_rate"])
        and float(ga.get("aptitude_branch_alignment_rate", 0.0)) >= 0.65
        and float(ga.get("core_retention_mean", 0.0)) >= 0.65
    )

    # Gate 5: Scenario B (focused domains) vs Heuristic B3
    gb = scenario_b["gnn_ppo_masked"]
    bb = scenario_b["heuristic_b3"]
    g5_ok = (
        float(gb["completion_rate"]) >= float(bb["completion_rate"])
        and float(gb["completion_rate"]) >= 0.75
        and float(gb["mean_reward"]) > float(bb["mean_reward"])
        and float(gb["dropout_rate"]) < float(bb["dropout_rate"])
        and float(gb["steps_to_completion"]) <= float(bb["steps_to_completion"])
    )

    # Gate 6: Scenario C (Zero-Shot heldout_cloud_security_10)
    gc = scenario_c["gnn_ppo_masked"]
    gc_u = scenario_c["gnn_ppo_unmasked"]
    dqn_c = scenario_c["dqn_mlp_masked"]
    ppo_c = scenario_c["ppo_mlp_masked"]
    g6_ok = (
        float(gc["mean_reward"]) > float(dqn_c["mean_reward"])
        and float(gc["mean_reward"]) > float(ppo_c["mean_reward"])
        and float(gc["completion_rate"]) > float(dqn_c["completion_rate"])
        and float(gc["completion_rate"]) > float(ppo_c["completion_rate"])
        and float(gc_u["invalid_action_rate"]) < 0.05
        and float(gc["masked_violation_rate"]) == 0.0
    )

    # Gate 7: 5/5 Pedagogical Sanity Checks
    np_pred = NumpyGnnPredictor.from_checkpoint_zip(
        ckpt_path, expected_sha256=str(manifest["checkpoint_sha256"])
    )
    sanity = run_5_sanity_checks_on_predictor(np_pred)
    g7_ok = bool(sanity["all_passed"])

    # Gate 8: PyTorch <-> NumPy parity <= 1e-5 & SHA-256 verification
    parity = verify_pytorch_numpy_parity(ckpt_path, str(manifest["checkpoint_sha256"]))

    gates = {
        "gate_1_training_budget": {
            "passed": g1_ok,
            "steps_per_seed": [h.get("steps_trained") for h in seed_histories],
            "stopped_early": [h.get("stopped_early") for h in seed_histories],
        },
        "gate_2_dag_sha256_integrity": {
            "passed": g2_ok,
            "ssot_dag_sha256": ssot_sha,
            "manifest_dag_sha256": manifest.get("dag_sha256"),
            "ckpt_dag_sha256": ckpt_meta.get("dag_sha256"),
        },
        "gate_3_convergence_stability": {
            "passed": g3_ok,
            "critic_r2_per_seed": [h.get("final_critic_r2") for h in seed_histories],
            "entropy_per_seed": [h.get("final_entropy") for h in seed_histories],
            "nan_or_inf_per_seed": [h.get("nan_or_inf_count") for h in seed_histories],
        },
        "gate_4_scenario_a_se_adaptive": {
            "passed": g4_ok,
            "gnn_completion": ga["completion_rate"],
            "b3_completion": ba["completion_rate"],
            "gnn_reward": ga["mean_reward"],
            "b3_reward": ba["mean_reward"],
            "gnn_dropout": ga["dropout_rate"],
            "b3_dropout": ba["dropout_rate"],
            "aptitude_alignment": ga.get("aptitude_branch_alignment_rate"),
            "core_retention_mean": ga.get("core_retention_mean"),
        },
        "gate_5_scenario_b_focused_domains": {
            "passed": g5_ok,
            "gnn_completion": gb["completion_rate"],
            "b3_completion": bb["completion_rate"],
            "gnn_reward": gb["mean_reward"],
            "b3_reward": bb["mean_reward"],
            "gnn_dropout": gb["dropout_rate"],
            "b3_dropout": bb["dropout_rate"],
            "gnn_steps": gb["steps_to_completion"],
            "b3_steps": bb["steps_to_completion"],
        },
        "gate_6_scenario_c_zero_shot": {
            "passed": g6_ok,
            "gnn_reward": gc["mean_reward"],
            "dqn_reward": dqn_c["mean_reward"],
            "ppo_reward": ppo_c["mean_reward"],
            "gnn_completion": gc["completion_rate"],
            "dqn_completion": dqn_c["completion_rate"],
            "ppo_completion": ppo_c["completion_rate"],
            "gnn_unmasked_invalid": gc_u["invalid_action_rate"],
            "gnn_masked_violation": gc["masked_violation_rate"],
        },
        "gate_7_sanity_checks_5of5": {"passed": g7_ok, **sanity},
        "gate_8_parity_and_serving": parity,
    }
    all_ok = all(bool(v["passed"]) for v in gates.values())
    return {"all_passed": all_ok, "passed_gates": sum(1 for v in gates.values() if v["passed"]), "total_gates": 8, "gates": gates}


run_4_sanity_checks_on_predictor = run_5_sanity_checks_on_predictor
