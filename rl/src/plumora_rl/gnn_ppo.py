"""Dynamic-Layer Directed GNN Actor-Critic with CleanRL Maskable PPO, Residual Gating & Curriculum (v5.0)."""

from __future__ import annotations

import copy
from collections import deque
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F
from torch.distributions import Categorical

from plumora_rl.domain import (
    NODE_FEAT_DIM,
    NUM_MODES,
    LearningMode,
    NodeFeatureIdx,
    PolicyGuardrailStrategy,
)
from plumora_rl.gnn_model import (
    DirectedGnnLayer,
    GnnActorCritic,
    export_gnn_ppo_checkpoint,
    load_gnn_actor_critic_from_zip,
)
from plumora_rl.multidomain_sim import (
    TRAIN_SCENARIOS,
    MultiDomainStudentSimulatorEnv,
    compute_master_dag_sha256,
)

TRAIN_BALANCED_SCHEDULE: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
    "se_adaptive_master",
    "se_adaptive_master",
    "se_adaptive_master",
)

__all__ = [
    "DirectedGnnLayer",
    "GnnActorCritic",
    "export_gnn_ppo_checkpoint",
    "load_gnn_actor_critic_from_zip",
    "train_gnn_ppo_on_seed",
    "train_gnn_ppo_with_history",
]


def _build_valid_mask(obs: dict[str, np.ndarray]) -> torch.Tensor:
    """Build valid action mask via shared PolicyGuardrailStrategy (proactive review < 0.72 or fatigued < 0.96)."""
    feats = obs["node_features"]
    mask = PolicyGuardrailStrategy.compute_valid_action_mask(feats)
    depth_col = feats[:, NodeFeatureIdx.DEPTH_NORM]
    ret_col = feats[:, NodeFeatureIdx.RETENTION]
    fat_col = feats[:, NodeFeatureIdx.SESSION_FATIGUE_SIGNAL] >= 0.50
    goal_col = feats[:, NodeFeatureIdx.IS_GOAL_PATH] > 0.5
    in_scope = goal_col if bool(np.any(goal_col)) else np.ones(feats.shape[0], dtype=bool)
    critical = in_scope & (depth_col >= 0.50) & (ret_col < 0.45)
    if bool(np.any(critical)):
        mask[~critical, :] = False
        mask[critical, : LearningMode.SPACED_REVIEW] = False
        mask[critical, LearningMode.SPACED_REVIEW] = True
    elif not bool(np.any((depth_col >= 0.50) & ((ret_col < 0.72) | (fat_col & (ret_col < 0.96))))):
        mask[:, LearningMode.SPACED_REVIEW] = False
    if not np.any(mask):
        mask[:, LearningMode.DEEP_PROBE] = True
    return torch.from_numpy(mask)


def _quick_eval_policy(
    model: GnnActorCritic,
    domain_slugs: tuple[str, ...],
    *,
    episodes: int = 36,
    seed: int = 999,
    gamma: float = 0.99,
    gae_lambda: float = 0.95,
) -> tuple[float, float, float, float]:
    """Run deterministic val_seed evaluation returning (mean_reward, completion_rate, mean_entropy, val_critic_r2)."""
    model.eval()
    env = MultiDomainStudentSimulatorEnv(domain_slug=None, seed=seed, max_steps=None)
    rewards: list[float] = []
    entropies: list[float] = []
    vals_all: list[float] = []
    rets_all: list[float] = []
    completed = 0
    for ep in range(episodes):
        slug = domain_slugs[ep % len(domain_slugs)]
        obs, _ = env.reset(seed=seed + ep, options={"domain_slug": slug, "curriculum_stage": 2})
        ep_rew, done = 0.0, False
        info: dict[str, Any] = {}
        ev: list[float] = []
        er: list[float] = []
        et: list[bool] = []
        while not done:
            valid_mask = _build_valid_mask(obs).reshape(-1)
            with torch.inference_mode():
                logits, val = model(
                    torch.from_numpy(obs["node_features"]),
                    torch.from_numpy(obs["adj_in"]),
                    torch.from_numpy(obs["adj_out"]),
                )
                masked_logits = logits.reshape(-1).masked_fill(~valid_mask, -1e9)
                entropies.append(float(Categorical(logits=masked_logits).entropy().item()))  # type: ignore[no-untyped-call]
            dec = PolicyGuardrailStrategy.select_action(logits.numpy(), obs["node_features"])
            obs, r, term, trunc, info = env.step((dec.node_idx, int(dec.mode)))
            ev.append(float(val.item()))
            er.append(float(r))
            et.append(bool(term))
            ep_rew += r
            done = term or trunc
        boot = 0.0
        if et and not et[-1]:
            with torch.inference_mode():
                boot = float(model.predict_value(
                    torch.from_numpy(obs["node_features"]), torch.from_numpy(obs["adj_in"]), torch.from_numpy(obs["adj_out"])
                ).item())
        adv = np.zeros(len(er), dtype=np.float32)
        gae, nv = 0.0, boot
        for t in reversed(range(len(er))):
            nt = 0.0 if et[t] else 1.0
            delta = er[t] + gamma * nv * nt - ev[t]
            gae = delta + gamma * gae_lambda * nt * gae
            adv[t] = gae
            nv = ev[t]
        vals_all.extend(ev)
        rets_all.extend((adv + np.array(ev, dtype=np.float32)).tolist())
        rewards.append(ep_rew)
        if info.get("goal_mastered"):
            completed += 1
    model.train()
    va, ra = np.array(vals_all, dtype=np.float32), np.array(rets_all, dtype=np.float32)
    var_r = float(np.var(ra))
    val_r2 = float(1.0 - np.var(ra - va) / var_r) if var_r > 1e-8 else 0.0
    mean_ent = float(np.mean(entropies)) if entropies else 0.0
    return float(np.mean(rewards)), float(completed / max(1, episodes)), mean_ent, val_r2


def train_gnn_ppo_with_history(
    seed: int,
    total_episodes: int = 180,
    *,
    total_timesteps: int | None = None,
    num_layers: int = 3,
    rollout_steps: int = 2048,
    minibatch_size: int = 256,
    ppo_epochs: int = 4,
    lr: float = 5.0e-4,
    lr_end: float = 5.0e-5,
    gamma: float = 0.99,
    gae_lambda: float = 0.95,
    clip_eps: float = 0.2,
    target_kl: float = 0.02,
    ent_coef_start: float = 0.005,
    ent_coef_end: float = 0.0008,
    validity_coef_start: float = 0.70,
    validity_coef_end: float = 0.20,
    eval_interval_steps: int = 25_000,
    val_seed: int = 999,
    early_stop_patience: int = 5,
    allow_early_stop: bool = False,
    snapshot_steps: tuple[int, ...] = (),
    snapshot_dir: Path | None = None,
) -> tuple[GnnActorCritic, list[float], dict[str, Any]]:
    """Train GnnActorCritic with Decoupled Actor/Critic Maskable PPO v6.0 across Focused + Adaptive SE Scenarios."""
    torch.manual_seed(seed)
    np.random.seed(seed)
    rng = np.random.default_rng(seed)

    model = GnnActorCritic(
        node_feat_dim=NODE_FEAT_DIM,
        hidden_dim=64,
        num_modes=NUM_MODES,
        num_layers=num_layers,
    )
    actor_params = model.actor_parameters()
    critic_params = model.critic_parameters()
    actor_opt = torch.optim.Adam(actor_params, lr=lr, eps=1e-5)
    critic_lr_start, critic_lr_end = 1.5e-3, 1.0e-4
    critic_opt = torch.optim.Adam(critic_params, lr=critic_lr_start, eps=1e-5)
    env = MultiDomainStudentSimulatorEnv(domain_slug=None, seed=seed, max_steps=None)

    episode_rewards: list[float] = []
    history_points: list[dict[str, Any]] = []
    recent_critic_pairs: deque[tuple[np.ndarray, np.ndarray]] = deque(maxlen=2)
    env_steps_used, ep = 0, 0
    budget_steps = total_timesteps if total_timesteps is not None else total_episodes * 45
    next_eval_step = eval_interval_steps
    best_val_score, best_state_dict = -1e9, copy.deepcopy(model.state_dict())
    no_improve_evals, stopped_early, consol_entered, nan_or_inf_count = 0, False, False, 0
    pending_snaps = sorted(int(s) for s in snapshot_steps if s > 0)
    saved_snaps: dict[int, str] = {}

    while (total_timesteps is not None and env_steps_used < total_timesteps) or (
        total_timesteps is None and ep < total_episodes
    ):
        progress = min(1.0, float(env_steps_used) / float(max(1, budget_steps)))
        consol = progress >= 0.85
        if consol and not consol_entered:
            consol_entered = True
            recent_critic_pairs.clear()
            if best_val_score > -1e8:
                model.load_state_dict(best_state_dict)
        sample_temp = 0.25 if consol else 1.0
        cur_lr = 1.0e-5 if consol else (lr + (lr_end - lr) * progress)
        for pg in actor_opt.param_groups:
            pg["lr"] = cur_lr
        cur_crit_lr = critic_lr_start + (critic_lr_end - critic_lr_start) * progress
        for pg in critic_opt.param_groups:
            pg["lr"] = cur_crit_lr
        cur_ent_coef = ent_coef_start + (ent_coef_end - ent_coef_start) * progress
        cur_validity_coef = validity_coef_start + (validity_coef_end - validity_coef_start) * progress
        curriculum_stage = 0 if progress < 0.20 else (1 if progress < 0.45 else 2)

        keys = ("x", "in", "out", "mask", "act", "logp", "val", "adv", "ret")
        domain_buffers: dict[str, dict[str, list[Any]]] = {
            d: {k: [] for k in keys} for d in TRAIN_SCENARIOS
        }
        collected_in_rollout = 0

        while collected_in_rollout < rollout_steps:
            if (total_timesteps is not None and env_steps_used >= total_timesteps) or (
                total_timesteps is None and ep >= total_episodes
            ):
                break

            domain_slug = TRAIN_BALANCED_SCHEDULE[ep % len(TRAIN_BALANCED_SCHEDULE)]
            obs, _ = env.reset(
                seed=seed + ep,
                options={
                    "domain_slug": domain_slug,
                    "curriculum_stage": curriculum_stage,
                    "seed_core_transfer": True,
                },
            )
            ep += 1
            done = False
            ep_reward = 0.0

            traj_x: list[torch.Tensor] = []
            traj_in: list[torch.Tensor] = []
            traj_out: list[torch.Tensor] = []
            traj_mask: list[torch.Tensor] = []
            traj_act: list[int] = []
            traj_logp: list[float] = []
            traj_val: list[float] = []
            traj_rew: list[float] = []
            traj_terminated: list[bool] = []
            last_next_obs: dict[str, np.ndarray] = obs

            while not done:
                x_t = torch.from_numpy(obs["node_features"])
                in_t = torch.from_numpy(obs["adj_in"])
                out_t = torch.from_numpy(obs["adj_out"])
                valid_mask = _build_valid_mask(obs).reshape(-1)

                with torch.inference_mode():
                    logits, val = model(x_t, in_t, out_t)
                    if not torch.isfinite(logits).all() or not torch.isfinite(val):
                        nan_or_inf_count += 1
                    masked_logits = logits.reshape(-1).masked_fill(~valid_mask, -1e9)
                    probs = F.softmax(masked_logits / sample_temp, dim=-1)
                    act_idx = int(torch.multinomial(probs, 1).item())
                    logp = float(torch.log(probs[act_idx].clamp_min(1e-12)).item())

                v_idx = act_idx // NUM_MODES
                m_idx = act_idx % NUM_MODES
                next_obs, reward, terminated, truncated, _ = env.step((v_idx, m_idx))
                env_steps_used += 1
                collected_in_rollout += 1
                budget_cut = total_timesteps is not None and env_steps_used >= total_timesteps
                done = terminated or truncated or budget_cut
                ep_reward += reward

                traj_x.append(x_t)
                traj_in.append(in_t)
                traj_out.append(out_t)
                traj_mask.append(valid_mask)
                traj_act.append(act_idx)
                traj_logp.append(logp)
                traj_val.append(float(val.item()))
                traj_rew.append(float(reward))
                traj_terminated.append(bool(terminated))
                last_next_obs = next_obs
                obs = next_obs

            episode_rewards.append(ep_reward)
            T = len(traj_rew)
            if T == 0:
                continue
            bootstrap_val = 0.0
            if not traj_terminated[-1]:
                with torch.inference_mode():
                    _, v_boot = model(
                        torch.from_numpy(last_next_obs["node_features"]),
                        torch.from_numpy(last_next_obs["adj_in"]),
                        torch.from_numpy(last_next_obs["adj_out"]),
                    )
                    bootstrap_val = float(v_boot.item())

            advantages = np.zeros(T, dtype=np.float32)
            gae = 0.0
            next_val = bootstrap_val
            for t in reversed(range(T)):
                non_terminal = 0.0 if traj_terminated[t] else 1.0
                delta = traj_rew[t] + gamma * next_val * non_terminal - traj_val[t]
                gae = delta + gamma * gae_lambda * non_terminal * gae
                advantages[t] = gae
                next_val = traj_val[t]
            returns = advantages + np.array(traj_val, dtype=np.float32)

            dbuf = domain_buffers[domain_slug]
            dbuf["x"].extend(traj_x)
            dbuf["in"].extend(traj_in)
            dbuf["out"].extend(traj_out)
            dbuf["mask"].extend(traj_mask)
            dbuf["act"].extend(traj_act)
            dbuf["logp"].extend(traj_logp)
            dbuf["val"].extend(traj_val)
            dbuf["adv"].extend(advantages.tolist())
            dbuf["ret"].extend(returns.tolist())

        all_adv_list: list[float] = []
        all_val_list: list[float] = []
        all_ret_list: list[float] = []
        for d in TRAIN_SCENARIOS:
            all_adv_list.extend(domain_buffers[d]["adv"])
            all_val_list.extend(domain_buffers[d]["val"])
            all_ret_list.extend(domain_buffers[d]["ret"])
        if not all_adv_list:
            break

        adv_arr = np.array(all_adv_list, dtype=np.float32)
        adv_mean = float(adv_arr.mean())
        adv_std = float(adv_arr.std()) + 1e-8

        ret_arr = np.array(all_ret_list, dtype=np.float32)
        val_arr = np.array(all_val_list, dtype=np.float32)
        var_y = float(np.var(ret_arr))
        critic_r2 = float(1.0 - np.var(ret_arr - val_arr) / var_y) if var_y > 1e-8 else 0.0
        if len(ret_arr) >= rollout_steps // 2 or not recent_critic_pairs:
            recent_critic_pairs.append((ret_arr, val_arr))
        roll_r = np.concatenate([r for r, _ in recent_critic_pairs])
        roll_v = np.concatenate([v for _, v in recent_critic_pairs])
        roll_var = float(np.var(roll_r))
        rolling_critic_r2 = float(1.0 - np.var(roll_r - roll_v) / roll_var) if roll_var > 1e-8 else 0.0

        stacked_domains: list[tuple[torch.Tensor, ...]] = []
        for d in TRAIN_SCENARIOS:
            dbuf = domain_buffers[d]
            if not dbuf["x"]:
                continue
            d_adv = (np.array(dbuf["adv"], dtype=np.float32) - adv_mean) / adv_std
            stacked_domains.append(
                (
                    torch.stack(dbuf["x"], dim=0),
                    torch.stack(dbuf["in"], dim=0),
                    torch.stack(dbuf["out"], dim=0),
                    torch.stack(dbuf["mask"], dim=0),
                    torch.tensor(dbuf["act"], dtype=torch.long),
                    torch.tensor(dbuf["logp"], dtype=torch.float32),
                    torch.tensor(dbuf["val"], dtype=torch.float32),
                    torch.tensor(d_adv, dtype=torch.float32),
                    torch.tensor(dbuf["ret"], dtype=torch.float32),
                )
            )

        last_pg_loss = 0.0
        last_v_loss = 0.0
        last_ent = 0.0
        last_kl = 0.0
        if not consol:
            for _ in range(ppo_epochs):
                epoch_kls: list[float] = []
                domain_order = rng.permutation(len(stacked_domains))
                for d_idx in domain_order:
                    bx, b_in, b_out, b_mask, b_act, b_old_logp, _old_val, b_adv, b_ret = (
                        stacked_domains[int(d_idx)]
                    )
                    n_samples = int(bx.shape[0])
                    perm = torch.from_numpy(rng.permutation(n_samples)).long()
                    for start in range(0, n_samples, minibatch_size):
                        mb_idx = perm[start : start + minibatch_size]
                        mb_len = int(mb_idx.shape[0])
                        if mb_len < 2:
                            continue
                        logits_b, _ = model(bx[mb_idx], b_in[mb_idx], b_out[mb_idx])
                        flat_logits_b = logits_b.reshape(mb_len, -1)
                        masked_logits_b = flat_logits_b.masked_fill(~b_mask[mb_idx], -1e9)
                        dist_b = Categorical(logits=masked_logits_b, validate_args=False)
                        new_logp_b = dist_b.log_prob(b_act[mb_idx])  # type: ignore[no-untyped-call]
                        entropy_b = dist_b.entropy()  # type: ignore[no-untyped-call]
                        log_ratio = new_logp_b - b_old_logp[mb_idx]
                        ratio_b = torch.exp(log_ratio)
                        with torch.no_grad():
                            approx_kl = float(((ratio_b - 1.0) - log_ratio).mean().item())
                            epoch_kls.append(max(0.0, approx_kl))

                        surr1 = ratio_b * b_adv[mb_idx]
                        surr2 = torch.clamp(ratio_b, 1.0 - clip_eps, 1.0 + clip_eps) * b_adv[mb_idx]
                        policy_loss = -torch.min(surr1, surr2).mean()
                        actor_loss = policy_loss - cur_ent_coef * entropy_b.mean()
                        if cur_validity_coef > 0.0:
                            probs_unmasked = F.softmax(flat_logits_b, dim=-1)
                            valid_prob_mass = (probs_unmasked * b_mask[mb_idx].float()).sum(dim=-1)
                            validity_nll_loss = -torch.log(valid_prob_mass.clamp(min=1e-6)).mean()
                            actor_loss = actor_loss + cur_validity_coef * validity_nll_loss

                        if not torch.isfinite(actor_loss):
                            nan_or_inf_count += 1
                            continue

                        actor_opt.zero_grad()
                        actor_loss.backward()
                        torch.nn.utils.clip_grad_norm_(actor_params, 0.5)
                        actor_opt.step()

                        last_pg_loss = float(policy_loss.item())
                        last_ent = float(entropy_b.mean().item())
                if epoch_kls:
                    last_kl = float(np.mean(epoch_kls))
                    if target_kl > 0.0 and last_kl > 1.5 * target_kl:
                        break

        # Multi-domain gradient-accumulated Critic update (4 epochs -> 6 in final 15% frozen-Actor calibration)
        total_n = sum(int(t[0].shape[0]) for t in stacked_domains)
        n_chunks = 8
        for _ in range(6 if consol else 5):
            perms = [
                torch.from_numpy(rng.permutation(int(t[0].shape[0]))).long()
                for t in stacked_domains
            ]
            for ch in range(n_chunks):
                critic_opt.zero_grad()
                step_has_grad = False
                for (bx, b_in, b_out, _m, _a, _lp, _old_v, _adv, b_ret), perm in zip(
                    stacked_domains, perms, strict=True
                ):
                    m_len = int(bx.shape[0])
                    s_i = (m_len * ch) // n_chunks
                    e_i = (m_len * (ch + 1)) // n_chunks
                    if e_i - s_i < 2:
                        continue
                    c_idx = perm[s_i:e_i]
                    pred_v = model.predict_value(bx[c_idx], b_in[c_idx], b_out[c_idx])
                    vl = 0.5 * ((pred_v - b_ret[c_idx]) ** 2).mean()
                    if not torch.isfinite(vl):
                        nan_or_inf_count += 1
                        continue
                    weight = float(e_i - s_i) / max(1.0, float(total_n) / float(n_chunks))
                    (vl * weight).backward()  # type: ignore[no-untyped-call]
                    last_v_loss = float(vl.item())
                    step_has_grad = True
                if step_has_grad:
                    torch.nn.utils.clip_grad_norm_(critic_params, 0.5)
                    critic_opt.step()

        if eval_interval_steps > 0 and env_steps_used >= next_eval_step:
            val_rew, val_comp, val_ent, val_r2 = _quick_eval_policy(model, TRAIN_SCENARIOS, episodes=48, seed=val_seed)
            history_points.append({
                "step": env_steps_used, "reward": round(val_rew, 3), "completion_rate": round(val_comp, 4),
                "critic_r2": round(rolling_critic_r2, 4), "val_critic_r2": round(val_r2, 4),
                "single_rollout_critic_r2": round(critic_r2, 4), "entropy": round(val_ent, 4),
                "batch_entropy": round(last_ent, 4), "approx_kl": round(last_kl, 5),
                "policy_loss": round(last_pg_loss, 4), "value_loss": round(last_v_loss, 4),
            })
            val_metric = val_rew + 25.0 * val_comp
            if consol or (progress >= 0.65 and val_metric > best_val_score + 0.10):
                best_val_score = max(best_val_score, val_metric)
                best_state_dict = copy.deepcopy(model.state_dict())
                no_improve_evals = 0
            elif progress >= 0.65:
                no_improve_evals += 1
            next_eval_step += eval_interval_steps
            if (
                allow_early_stop
                and no_improve_evals >= early_stop_patience
                and env_steps_used >= max(280_000, int(0.80 * budget_steps))
                and critic_r2 >= 0.90
            ):
                stopped_early = True
                break

        while pending_snaps and env_steps_used >= pending_snaps[0]:
            s_step = pending_snaps.pop(0)
            if snapshot_dir is not None:
                snap_p = snapshot_dir / f"snap_{s_step}.zip"
                export_gnn_ppo_checkpoint(model, snap_p, {"seed": seed, "step": s_step})
                saved_snaps[s_step] = str(snap_p)

    if history_points and best_val_score > -1e8:
        model.load_state_dict(best_state_dict)
    _, _, final_eval_ent, final_val_r2 = _quick_eval_policy(model, TRAIN_SCENARIOS, episodes=60, seed=val_seed)

    for p in model.parameters():
        if not torch.isfinite(p).all():
            nan_or_inf_count += 1

    history = {
        "seed": seed,
        "num_layers": num_layers,
        "steps_trained": env_steps_used,
        "stopped_early": stopped_early,
        "dag_sha256": compute_master_dag_sha256(),
        "best_val_score": round(best_val_score, 4) if history_points else None,
        "final_critic_r2": history_points[-1]["critic_r2"] if history_points else 0.0,
        "final_val_critic_r2": round(final_val_r2, 4),
        "final_entropy": round(final_eval_ent, 4),
        "nan_or_inf_count": nan_or_inf_count,
        "snapshots": saved_snaps,
        "points": history_points,
    }
    return model, episode_rewards, history


def train_gnn_ppo_on_seed(
    seed: int,
    total_episodes: int = 180,
    *,
    total_timesteps: int | None = None,
    num_layers: int = 3,
    rollout_steps: int = 2048,
    minibatch_size: int = 256,
    lr: float = 5.0e-4,
    lr_end: float = 5.0e-5,
    gamma: float = 0.99,
    gae_lambda: float = 0.95,
    clip_eps: float = 0.2,
    eval_interval_steps: int = 25_000,
) -> tuple[GnnActorCritic, list[float]]:
    """Entry returning (best_model, episode_rewards) with identical LR/val settings as main GNN-PPO."""
    model, ep_rewards, _ = train_gnn_ppo_with_history(
        seed=seed, total_episodes=total_episodes, total_timesteps=total_timesteps, num_layers=num_layers,
        rollout_steps=rollout_steps, minibatch_size=minibatch_size, lr=lr, lr_end=lr_end,
        gamma=gamma, gae_lambda=gae_lambda, clip_eps=clip_eps, eval_interval_steps=eval_interval_steps,
    )
    return model, ep_rewards
