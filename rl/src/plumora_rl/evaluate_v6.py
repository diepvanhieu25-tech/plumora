"""RL v6.0 Multi-Seed Training, 3-Scenario Evaluation & 8-Gate Enforcement CLI."""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import multiprocessing
import shutil
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import torch
from stable_baselines3 import DQN, PPO

from plumora_rl.config import EVAL_EPISODES, EVAL_SEED, TRAIN_SEEDS, VAL_SEED
from plumora_rl.domain import NODE_FEAT_DIM, NUM_MODES
from plumora_rl.domain_graphs import (
    HELDOUT_ZERO_SHOT_DOMAIN,
    TRAIN_DOMAINS,
    TRAIN_SCENARIOS,
    compute_master_dag_sha256,
)
from plumora_rl.eval_baselines import (
    _heuristic_b1_tier_action,
    _heuristic_b2_random_action,
    _heuristic_b3_greedy_action,
    _summarize_episodes,
    apply_policy_guardrail,
)
from plumora_rl.eval_v6_gates import verify_all_8_gates
from plumora_rl.gnn_model import (
    GnnActorCritic,
    export_gnn_ppo_checkpoint,
    load_gnn_actor_critic_from_zip,
)
from plumora_rl.gnn_ppo import train_gnn_ppo_on_seed, train_gnn_ppo_with_history
from plumora_rl.multidomain_sim import (
    MAX_NODES_PAD,
    MultiDomainStudentSimulatorEnv,
    PaddedFlatEnvWrapper,
)

ARTIFACTS_DIR = Path(__file__).resolve().parents[2] / "artifacts"
TIMESTEPS_PER_SEED_V6: int = 350_000
VAL_EPISODES_V6: int = 120


def evaluate_policy_v6(
    policy_name: str,
    domains: tuple[str, ...],
    eval_seed: int,
    episodes: int,
    *,
    gnn_model: GnnActorCritic | None = None,
    sb3_model: Any = None,
    masked: bool = False,
    track_se_metrics: bool = False,
) -> dict[str, Any]:
    """Evaluate a policy deterministically tracking mastery vs dropout separately."""
    env = MultiDomainStudentSimulatorEnv(domain_slug=None, seed=eval_seed, max_steps=None)
    rng = np.random.default_rng(eval_seed)
    ep_rewards: list[float] = []
    ep_steps: list[int] = []
    completed_steps: list[int] = []
    censored_steps: list[int] = []
    invalid_steps = 0
    prereq_steps = 0
    redundant_steps = 0
    total_steps = 0
    completed = 0
    dropouts = 0
    aligned = 0
    core_retentions: list[float] = []

    if gnn_model is not None:
        gnn_model.eval()

    for ep in range(episodes):
        d_slug = domains[ep % len(domains)]
        obs, _ = env.reset(seed=eval_seed + ep, options={"domain_slug": d_slug, "curriculum_stage": 2})
        done = False
        ep_rew = 0.0
        steps_in_ep = 0
        n_nodes = obs["node_features"].shape[0]
        last_info: dict[str, Any] = {}

        while not done:
            if policy_name == "heuristic_b1":
                action = _heuristic_b1_tier_action(obs)
            elif policy_name == "heuristic_b2":
                action = _heuristic_b2_random_action(obs, rng)
            elif policy_name == "heuristic_b3":
                action = _heuristic_b3_greedy_action(obs)
            elif policy_name in ("dqn_mlp", "ppo_mlp"):
                padded = np.zeros((MAX_NODES_PAD, NODE_FEAT_DIM), dtype=np.float32)
                padded[:n_nodes] = obs["node_features"]
                flat_obs = padded.reshape(-1)
                if masked and hasattr(sb3_model, "policy"):
                    obs_t, _ = sb3_model.policy.obs_to_tensor(flat_obs)
                    with torch.inference_mode():
                        if policy_name == "dqn_mlp":
                            q_vals = sb3_model.q_net(obs_t).cpu().numpy().reshape(-1)[: n_nodes * NUM_MODES]
                            raw_logits = q_vals.reshape(n_nodes, NUM_MODES)
                        else:
                            dist = sb3_model.policy.get_distribution(obs_t)
                            raw_logits = (
                                dist.distribution.logits.cpu().numpy().reshape(-1)[: n_nodes * NUM_MODES].reshape(n_nodes, NUM_MODES)
                            )
                    action = apply_policy_guardrail(env, obs, raw_logits)
                else:
                    act_raw, _ = sb3_model.predict(flat_obs, deterministic=True)
                    act_int = int(act_raw)
                    action = (act_int // NUM_MODES, act_int % NUM_MODES)
            else:
                if gnn_model is None:
                    raise RuntimeError("gnn_model must be provided")
                with torch.inference_mode():
                    logits, _ = gnn_model(
                        torch.from_numpy(obs["node_features"]),
                        torch.from_numpy(obs["adj_in"]),
                        torch.from_numpy(obs["adj_out"]),
                    )
                    if masked:
                        action = apply_policy_guardrail(env, obs, logits.cpu().numpy())
                    else:
                        act_idx = int(torch.argmax(logits.reshape(-1)).item())
                        action = (act_idx // NUM_MODES, act_idx % NUM_MODES)

            obs, rew, term, trunc, info = env.step(action)
            last_info = info
            total_steps += 1
            steps_in_ep += 1
            is_prereq = bool(info.get("prerequisite_violation") or info.get("invalid_pad"))
            is_redundant = bool(info.get("redundant_action"))
            if is_prereq:
                prereq_steps += 1
            if is_redundant:
                redundant_steps += 1
            if is_prereq or is_redundant:
                invalid_steps += 1
            ep_rew += rew
            done = term or trunc

        if bool(last_info.get("goal_mastered", False)):
            completed += 1
            completed_steps.append(steps_in_ep)
            censored_steps.append(steps_in_ep)
        else:
            censored_steps.append(env.max_steps)
        if bool(last_info.get("dropped_out", False)):
            dropouts += 1
        if track_se_metrics:
            if bool(last_info.get("aptitude_branch_aligned", False)):
                aligned += 1
            if "core_retention_mean" in last_info:
                core_retentions.append(float(last_info["core_retention_mean"]))
        ep_rewards.append(ep_rew)
        ep_steps.append(steps_in_ep)

    res = _summarize_episodes(
        ep_rewards,
        ep_steps,
        invalid_steps,
        prereq_steps,
        redundant_steps,
        total_steps,
        completed,
        dropouts=dropouts,
        aligned_episodes=aligned if track_se_metrics else None,
        core_retentions=core_retentions if track_se_metrics else None,
        completed_steps_list=completed_steps,
        censored_steps_list=censored_steps,
    )
    if masked:
        res["masked_violation_rate"] = round(invalid_steps / max(1, total_steps), 6)
    return res


def _worker_train_gnn(
    args: tuple[int, int, str, int, tuple[int, ...]]
) -> tuple[int, str, dict[str, Any], dict[str, Any], dict[str, Any]]:
    seed, timesteps, tmp_dir_str, val_episodes, snap_steps = args
    done_file = Path(tmp_dir_str) / f"gnn_seed_{seed}.done.json"
    out_path = Path(tmp_dir_str) / f"gnn_seed_{seed}.zip"
    if done_file.exists() and out_path.exists():
        saved = json.loads(done_file.read_text(encoding="utf-8"))
        return seed, str(out_path), saved["hist"], saved["val_m"], saved["val_u"]
    torch.set_num_threads(1)
    snap_dir = Path(tmp_dir_str) / f"snaps_{seed}"
    candidate, _, hist = train_gnn_ppo_with_history(
        seed=seed,
        total_timesteps=timesteps,
        eval_interval_steps=max(4096, timesteps // 14),
        val_seed=VAL_SEED,
        allow_early_stop=False,
        snapshot_steps=snap_steps,
        snapshot_dir=snap_dir,
    )
    export_gnn_ppo_checkpoint(candidate, out_path, {"seed": seed, "dag_sha256": hist["dag_sha256"]})
    val_m = evaluate_policy_v6("gnn_ppo", TRAIN_SCENARIOS, VAL_SEED, val_episodes, gnn_model=candidate, masked=True)
    val_u = evaluate_policy_v6("gnn_ppo", TRAIN_SCENARIOS, VAL_SEED, val_episodes, gnn_model=candidate, masked=False)
    done_file.write_text(json.dumps({"hist": hist, "val_m": val_m, "val_u": val_u}), encoding="utf-8")
    return seed, str(out_path), hist, val_m, val_u


def _worker_train_sb3(args: tuple[str, int, int, str, int]) -> tuple[int, str, dict[str, Any]]:
    algo, seed, timesteps, tmp_dir_str, val_episodes = args
    done_file = Path(tmp_dir_str) / f"{algo}_seed_{seed}.done.json"
    out_path = Path(tmp_dir_str) / f"{algo}_seed_{seed}.zip"
    if done_file.exists() and out_path.exists():
        return seed, str(out_path), json.loads(done_file.read_text(encoding="utf-8"))["val_res"]
    torch.set_num_threads(1)
    inner = MultiDomainStudentSimulatorEnv(domain_slug=None, seed=seed, max_steps=None)
    flat = PaddedFlatEnvWrapper(inner)
    model: Any = (
        DQN("MlpPolicy", flat, seed=seed, verbose=0)
        if algo == "dqn_mlp"
        else PPO("MlpPolicy", flat, seed=seed, verbose=0)
    )
    model.learn(total_timesteps=timesteps)
    val_res = evaluate_policy_v6(algo, TRAIN_SCENARIOS, VAL_SEED, val_episodes, sb3_model=model, masked=True)
    model.save(str(out_path))
    done_file.write_text(json.dumps({"val_res": val_res}), encoding="utf-8")
    return seed, str(out_path), val_res


def _worker_train_ablation(args: tuple[str, int, int, int, str]) -> tuple[str, str]:
    label, seed, steps, n_layers, tmp_dir_str = args
    done_file = Path(tmp_dir_str) / f"ablation_{label}.done.json"
    out_path = Path(tmp_dir_str) / f"ablation_{label}.zip"
    if done_file.exists() and out_path.exists():
        return label, str(out_path)
    torch.set_num_threads(1)
    model, _ = train_gnn_ppo_on_seed(seed=seed, total_timesteps=steps, num_layers=n_layers)
    export_gnn_ppo_checkpoint(model, out_path, {"label": label, "num_layers": n_layers})
    done_file.write_text(json.dumps({"label": label, "out_path": str(out_path)}), encoding="utf-8")
    return label, str(out_path)


def _eval_all_policies(
    domains: tuple[str, ...],
    eval_seed: int,
    episodes: int,
    best_gnn: GnnActorCritic,
    dqn_mlp: DQN,
    ppo_mlp: PPO,
    *,
    track_se_metrics: bool = False,
) -> dict[str, Any]:
    return {
        "heuristic_b1": evaluate_policy_v6("heuristic_b1", domains, eval_seed, episodes, track_se_metrics=track_se_metrics),
        "heuristic_b2": evaluate_policy_v6("heuristic_b2", domains, eval_seed, episodes, track_se_metrics=track_se_metrics),
        "heuristic_b3": evaluate_policy_v6("heuristic_b3", domains, eval_seed, episodes, track_se_metrics=track_se_metrics),
        "dqn_mlp_unmasked": evaluate_policy_v6("dqn_mlp", domains, eval_seed, episodes, sb3_model=dqn_mlp, masked=False, track_se_metrics=track_se_metrics),
        "dqn_mlp_masked": evaluate_policy_v6("dqn_mlp", domains, eval_seed, episodes, sb3_model=dqn_mlp, masked=True, track_se_metrics=track_se_metrics),
        "ppo_mlp_unmasked": evaluate_policy_v6("ppo_mlp", domains, eval_seed, episodes, sb3_model=ppo_mlp, masked=False, track_se_metrics=track_se_metrics),
        "ppo_mlp_masked": evaluate_policy_v6("ppo_mlp", domains, eval_seed, episodes, sb3_model=ppo_mlp, masked=True, track_se_metrics=track_se_metrics),
        "gnn_ppo_unmasked": evaluate_policy_v6("gnn_ppo", domains, eval_seed, episodes, gnn_model=best_gnn, masked=False, track_se_metrics=track_se_metrics),
        "gnn_ppo_masked": evaluate_policy_v6("gnn_ppo", domains, eval_seed, episodes, gnn_model=best_gnn, masked=True, track_se_metrics=track_se_metrics),
    }


def run_v6_pipeline(
    *,
    episodes: int = EVAL_EPISODES,
    eval_seed: int = EVAL_SEED,
    timesteps_per_seed: int = TIMESTEPS_PER_SEED_V6,
    val_episodes: int = VAL_EPISODES_V6,
    output_prefix: str = "",
    version_tag: str = "v6",
    resume: bool = False,
) -> dict[str, Any]:
    """Train GNN-PPO, DQN-MLP & PPO-MLP across 3 seeds, evaluate 3 scenarios & run 8 Hard Exit Gates."""
    sim_ver = "6.1.0" if version_tag == "v6_1" else "6.0.0"
    tmp_dir = ARTIFACTS_DIR / f"_tmp_{version_tag}_{output_prefix or 'run'}"
    if not resume and tmp_dir.exists():
        shutil.rmtree(tmp_dir)
    tmp_dir.mkdir(parents=True, exist_ok=True)
    mp_ctx = multiprocessing.get_context("spawn")

    t0 = time.perf_counter()
    b25 = max(4096, timesteps_per_seed // 4)
    b50 = max(8192, timesteps_per_seed // 2)
    snap_steps = (b25, b50)

    try:
        with concurrent.futures.ProcessPoolExecutor(max_workers=2, mp_context=mp_ctx) as pool:
            gnn_futs = [
                pool.submit(_worker_train_gnn, (s, timesteps_per_seed, str(tmp_dir), val_episodes, snap_steps))
                for s in TRAIN_SEEDS
            ]
            ppo_futs = [
                pool.submit(_worker_train_sb3, ("ppo_mlp", s, timesteps_per_seed, str(tmp_dir), val_episodes))
                for s in TRAIN_SEEDS
            ]
            dqn_futs = [
                pool.submit(_worker_train_sb3, ("dqn_mlp", s, timesteps_per_seed, str(tmp_dir), val_episodes))
                for s in TRAIN_SEEDS
            ]
            all_futs: list[concurrent.futures.Future[Any]] = [*gnn_futs, *ppo_futs, *dqn_futs]
            for fut in concurrent.futures.as_completed(all_futs):
                _ = fut.result()
                print(f"[v6] Worker task complete at t={time.perf_counter() - t0:.1f}s", flush=True)
            gnn_results = [f.result() for f in gnn_futs]
            ppo_results = [f.result() for f in ppo_futs]
            dqn_results = [f.result() for f in dqn_futs]
        print(f"[v6] All 9 base seeds complete in {time.perf_counter() - t0:.1f}s", flush=True)

        best_gnn_tuple = max(
            gnn_results,
            key=lambda item: float(item[3]["mean_reward"]) + 60.0 * float(item[3]["completion_rate"]),
        )
        best_seed, best_gnn_path, best_hist, val_m, _ = best_gnn_tuple
        best_model = load_gnn_actor_critic_from_zip(Path(best_gnn_path))
        seed_models = {s: load_gnn_actor_critic_from_zip(Path(p)) for s, p, _, _, _ in gnn_results}
        seed_histories = [h for _, _, h, _, _ in gnn_results]

        best_dqn_path = max(dqn_results, key=lambda item: float(item[2]["mean_reward"]))[1]
        best_ppo_path = max(ppo_results, key=lambda item: float(item[2]["mean_reward"]))[1]
        dqn_mlp = DQN.load(best_dqn_path)
        ppo_mlp = PPO.load(best_ppo_path)

        t_ab = time.perf_counter()
        _, ab_1l_path = _worker_train_ablation(("1layer", best_seed, timesteps_per_seed, 1, str(tmp_dir)))
        ab_1l = load_gnn_actor_critic_from_zip(Path(ab_1l_path))
        snap_map = {int(k): v for k, v in best_hist.get("snapshots", {}).items()}
        ab_b25 = load_gnn_actor_critic_from_zip(Path(snap_map[b25])) if b25 in snap_map else best_model
        ab_b50 = load_gnn_actor_critic_from_zip(Path(snap_map[b50])) if b50 in snap_map else best_model
        print(f"[v6] 1-layer ablation complete in {time.perf_counter() - t_ab:.1f}s", flush=True)

        dag_sha256 = compute_master_dag_sha256()
        ckpt_name = f"{output_prefix}gnn_ppo_{version_tag}_base.zip"
        ckpt_path = ARTIFACTS_DIR / ckpt_name
        created_at = datetime.now(UTC).isoformat()
        metadata = {
            "model_type": "GnnActorCritic",
            "simulator_version": sim_ver,
            "dag_sha256": dag_sha256,
            "selected_seed": best_seed,
            "train_seeds": list(TRAIN_SEEDS),
            "timesteps_per_seed": timesteps_per_seed,
            "steps_trained": best_hist["steps_trained"],
            "val_seed": VAL_SEED,
            "val_episodes": val_episodes,
            "val_mean_reward": float(val_m["mean_reward"]),
            "final_critic_r2": float(best_hist["final_critic_r2"]),
            "final_entropy": float(best_hist["final_entropy"]),
            "node_feat_dim": NODE_FEAT_DIM,
            "hidden_dim": 64,
            "num_modes": NUM_MODES,
            "num_layers": 3,
            "step_elapsed_days": 0.25,
            "created_at": created_at,
        }
        sha256 = export_gnn_ppo_checkpoint(best_model, ckpt_path, metadata)

        manifest = {
            "checkpoint_file": ckpt_name,
            "checkpoint_sha256": sha256,
            "simulator_version": sim_ver,
            "dag_sha256": dag_sha256,
            "node_feat_dim": NODE_FEAT_DIM,
            "selected_seed": best_seed,
            "train_seeds": list(TRAIN_SEEDS),
            "timesteps_per_seed": timesteps_per_seed,
            "val_seed": VAL_SEED,
            "eval_seed": eval_seed,
            "eval_episodes": episodes,
            "final_critic_r2": float(best_hist["final_critic_r2"]),
            "final_entropy": float(best_hist["final_entropy"]),
            "created_at": created_at,
        }
        (ARTIFACTS_DIR / f"{output_prefix}manifest_{version_tag}.json").write_text(
            json.dumps(manifest, indent=2), encoding="utf-8"
        )
        history_doc = {
            "simulator_version": sim_ver,
            "dag_sha256": dag_sha256,
            "selected_seed": best_seed,
            "checkpoint_file": ckpt_name,
            "checkpoint_sha256": sha256,
            "points": best_hist.get("points", []),
            "seeds": seed_histories,
            "created_at": created_at,
        }
        (ARTIFACTS_DIR / f"{output_prefix}training_history_{version_tag}.json").write_text(
            json.dumps(history_doc, indent=2), encoding="utf-8"
        )

        sc_a = _eval_all_policies(("se_adaptive_master",), eval_seed, episodes, best_model, dqn_mlp, ppo_mlp, track_se_metrics=True)
        sc_b = _eval_all_policies(TRAIN_DOMAINS, eval_seed, episodes, best_model, dqn_mlp, ppo_mlp)
        sc_c = _eval_all_policies((HELDOUT_ZERO_SHOT_DOMAIN,), eval_seed, episodes, best_model, dqn_mlp, ppo_mlp)

        multi_in = [evaluate_policy_v6("gnn_ppo", TRAIN_DOMAINS, eval_seed, episodes, gnn_model=m, masked=True) for m in seed_models.values()]
        multi_zs = [evaluate_policy_v6("gnn_ppo", (HELDOUT_ZERO_SHOT_DOMAIN,), eval_seed, episodes, gnn_model=m, masked=True) for m in seed_models.values()]

        ablation_study = {
            "selected_seed": best_seed,
            "encoder_depth_zero_shot": {
                "mlp_ppo_masked": sc_c["ppo_mlp_masked"],
                "mlp_ppo_unmasked": sc_c["ppo_mlp_unmasked"],
                "gnn_1layer_masked": evaluate_policy_v6("gnn_ppo", (HELDOUT_ZERO_SHOT_DOMAIN,), eval_seed, episodes, gnn_model=ab_1l, masked=True),
                "gnn_1layer_unmasked": evaluate_policy_v6("gnn_ppo", (HELDOUT_ZERO_SHOT_DOMAIN,), eval_seed, episodes, gnn_model=ab_1l, masked=False),
                "gnn_3layer_masked": sc_c["gnn_ppo_masked"],
                "gnn_3layer_unmasked": sc_c["gnn_ppo_unmasked"],
            },
            "sample_budget_curve_known_domains": {
                f"steps_{b25}": evaluate_policy_v6("gnn_ppo", TRAIN_DOMAINS, eval_seed, episodes, gnn_model=ab_b25, masked=True),
                f"steps_{b50}": evaluate_policy_v6("gnn_ppo", TRAIN_DOMAINS, eval_seed, episodes, gnn_model=ab_b50, masked=True),
                f"steps_{timesteps_per_seed}": sc_b["gnn_ppo_masked"],
            },
        }

        gates_v6 = verify_all_8_gates(
            ckpt_path=ckpt_path,
            manifest=manifest,
            seed_histories=seed_histories,
            scenario_a=sc_a,
            scenario_b=sc_b,
            scenario_c=sc_c,
            min_steps_per_seed=timesteps_per_seed if output_prefix else TIMESTEPS_PER_SEED_V6,
        )
        report = {
            "simulator_version": sim_ver,
            "dag_sha256": dag_sha256,
            "node_feat_dim": NODE_FEAT_DIM,
            "step_elapsed_days": 0.25,
            "eval_seed": eval_seed,
            "episodes": episodes,
            "timesteps_per_seed": timesteps_per_seed,
            "checkpoint_file": ckpt_name,
            "checkpoint_sha256": sha256,
            "selected_seed": best_seed,
            "critic_explained_variance_r2": float(best_hist["final_critic_r2"]),
            "final_entropy": float(best_hist["final_entropy"]),
            "multi_seed_gnn_ppo_summary": {
                "in_domain_mean_reward": round(float(np.mean([r["mean_reward"] for r in multi_in])), 4),
                "in_domain_std_reward": round(float(np.std([r["mean_reward"] for r in multi_in])), 4),
                "in_domain_completion_rate": round(float(np.mean([r["completion_rate"] for r in multi_in])), 4),
                "zero_shot_mean_reward": round(float(np.mean([r["mean_reward"] for r in multi_zs])), 4),
                "zero_shot_std_reward": round(float(np.std([r["mean_reward"] for r in multi_zs])), 4),
                "zero_shot_completion_rate": round(float(np.mean([r["completion_rate"] for r in multi_zs])), 4),
            },
            "scenario_a_se_adaptive": sc_a,
            "scenario_b_focused_domains": sc_b,
            "scenario_c_zero_shot_transfer": sc_c,
            "scenario_a_known_domains": sc_b,
            "scenario_b_zero_shot_transfer": sc_c,
            "ablation_study": ablation_study,
            "gates_v6": gates_v6,
        }
        (ARTIFACTS_DIR / f"{output_prefix}evaluation_{version_tag}_report.json").write_text(
            json.dumps(report, indent=2), encoding="utf-8"
        )
        if gates_v6["all_passed"] and tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)
        return report
    except Exception:
        raise


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train & evaluate RL v6.x with 8 Hard Exit Gates.")
    parser.add_argument("--eval-seed", type=int, default=EVAL_SEED)
    parser.add_argument("--episodes", "--eval-episodes", dest="episodes", type=int, default=EVAL_EPISODES)
    parser.add_argument("--timesteps-per-seed", type=int, default=TIMESTEPS_PER_SEED_V6)
    parser.add_argument("--val-episodes", type=int, default=VAL_EPISODES_V6)
    parser.add_argument("--output-prefix", type=str, default="")
    parser.add_argument("--version-tag", type=str, default="v6")
    parser.add_argument("--allow-smoke-only", action="store_true")
    parser.add_argument("--resume", action="store_true")
    args = parser.parse_args(argv)

    report = run_v6_pipeline(
        episodes=args.episodes,
        eval_seed=args.eval_seed,
        timesteps_per_seed=args.timesteps_per_seed,
        val_episodes=args.val_episodes,
        output_prefix=args.output_prefix,
        version_tag=args.version_tag,
        resume=args.resume,
    )
    print(json.dumps({"gates_v6": report["gates_v6"]}, indent=2))
    if not report["gates_v6"]["all_passed"] and not args.allow_smoke_only:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
