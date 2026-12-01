"""Dynamic-Layer Directed GNN Actor-Critic with CleanRL Maskable PPO, Residual Gating & Curriculum (v5.0)."""

from __future__ import annotations

import copy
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
    TRAIN_DOMAINS,
    MultiDomainStudentSimulatorEnv,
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
    """Build valid action mask via shared PolicyGuardrailStrategy (allowing proactive review in 0.45..0.85)."""
    feats = obs["node_features"]
    mask = PolicyGuardrailStrategy.compute_valid_action_mask(feats)
    depth_col = feats[:, NodeFeatureIdx.DEPTH_NORM]
    ret_col = feats[:, NodeFeatureIdx.RETENTION]
    critical = (depth_col >= 0.50) & (ret_col < 0.45)
    if bool(np.any(critical)):
        mask[~critical, :] = False
        mask[critical, : LearningMode.SPACED_REVIEW] = False
        mask[critical, LearningMode.SPACED_REVIEW] = True
    elif not bool(np.any((depth_col >= 0.50) & (ret_col < 0.85))):
        mask[:, LearningMode.SPACED_REVIEW] = False
    if not np.any(mask):
        mask[:, LearningMode.DEEP_PROBE] = True
    return torch.from_numpy(mask)


def _quick_eval_policy(
    model: GnnActorCritic,
    domain_slugs: tuple[str, ...],
    *,
    episodes: int = 30,
    seed: int = 999,
) -> tuple[float, float]:
    """Run deterministic evaluation on val_seed / zero-shot monitor returning (mean_reward, completion_rate)."""
    model.eval()
    env = MultiDomainStudentSimulatorEnv(domain_slug=None, seed=seed, max_steps=60)
    rewards: list[float] = []
    completed = 0
    for ep in range(episodes):
        slug = domain_slugs[ep % len(domain_slugs)]
        obs, _ = env.reset(seed=seed + ep, options={"domain_slug": slug, "curriculum_stage": 2})
        ep_rew = 0.0
        done = False
        info: dict[str, Any] = {}
        while not done:
            with torch.no_grad():
                logits, _ = model(
                    torch.from_numpy(obs["node_features"]),
                    torch.from_numpy(obs["adj_in"]),
                    torch.from_numpy(obs["adj_out"]),
                )
            dec = PolicyGuardrailStrategy.select_action(logits.numpy(), obs["node_features"])
            obs, r, term, trunc, info = env.step((dec.node_idx, int(dec.mode)))
            ep_rew += r
            done = term or trunc
        rewards.append(ep_rew)
        if info.get("goal_mastered"):
            completed += 1
    model.train()
    return float(np.mean(rewards)), float(completed / max(1, episodes))


def train_gnn_ppo_with_history(
    seed: int,
    total_episodes: int = 180,
    *,
    total_timesteps: int | None = None,
    num_layers: int = 3,
    rollout_steps: int = 2048,
    minibatch_size: int = 256,
    lr: float = 8.0e-4,
    lr_end: float = 1.0e-4,
    gamma: float = 0.99,
    gae_lambda: float = 0.95,
    clip_eps: float = 0.2,
    target_kl: float = 0.02,
    validity_coef_start: float = 0.90,
    validity_coef_end: float = 0.25,
    eval_interval_steps: int = 20_000,
    val_seed: int = 999,
    early_stop_patience: int = 5,
) -> tuple[GnnActorCritic, list[float], dict[str, Any]]:
    """Train GnnActorCritic with CleanRL Maskable PPO, Value Clipping, KL Early-Stop & Goal Curriculum."""
    torch.manual_seed(seed)
    np.random.seed(seed)
    rng = np.random.default_rng(seed)

    model = GnnActorCritic(
        node_feat_dim=NODE_FEAT_DIM,
        hidden_dim=64,
        num_modes=NUM_MODES,
        num_layers=num_layers,
    )
    optimizer = torch.optim.Adam(model.parameters(), lr=lr, eps=1e-5)
    env = MultiDomainStudentSimulatorEnv(domain_slug=None, seed=seed, max_steps=60)

    episode_rewards: list[float] = []
    history_points: list[dict[str, Any]] = []
    env_steps_used = 0
    ep = 0
    budget_steps = total_timesteps if total_timesteps is not None else total_episodes * 45
    next_eval_step = eval_interval_steps
    best_val_score = -1e9
    best_state_dict = copy.deepcopy(model.state_dict())
    no_improve_evals = 0
    stopped_early = False

    while (total_timesteps is not None and env_steps_used < total_timesteps) or (
        total_timesteps is None and ep < total_episodes
    ):
        progress = min(1.0, float(env_steps_used) / float(max(1, budget_steps)))
        cur_lr = lr + (lr_end - lr) * progress
        for pg in optimizer.param_groups:
            pg["lr"] = cur_lr
        # Anneal auxiliary validity NLL loss (D-33): strong early DAG grounding -> gentle safety regularizer
        cur_validity_coef = validity_coef_start + (validity_coef_end - validity_coef_start) * progress
        # Goal Curriculum: 0..30% short goals, 30..65% medium, 65..100% full domain
        curriculum_stage = 0 if progress < 0.30 else (1 if progress < 0.65 else 2)

        domain_buffers: dict[str, dict[str, list[Any]]] = {
            d: {
                "x": [],
                "in": [],
                "out": [],
                "mask": [],
                "act": [],
                "logp": [],
                "val": [],
                "adv": [],
                "ret": [],
            }
            for d in TRAIN_DOMAINS
        }
        collected_in_rollout = 0

        while collected_in_rollout < rollout_steps:
            if (total_timesteps is not None and env_steps_used >= total_timesteps) or (
                total_timesteps is None and ep >= total_episodes
            ):
                break

            domain_slug = TRAIN_DOMAINS[ep % len(TRAIN_DOMAINS)]
            obs, _ = env.reset(
                seed=seed + ep,
                options={"domain_slug": domain_slug, "curriculum_stage": curriculum_stage},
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

                with torch.no_grad():
                    logits, val = model(x_t, in_t, out_t)
                    masked_logits = logits.reshape(-1).masked_fill(~valid_mask, -1e9)
                    dist = Categorical(logits=masked_logits)
                    act_idx = int(dist.sample().item())  # type: ignore[no-untyped-call]
                    logp = float(dist.log_prob(torch.tensor(act_idx)).item())  # type: ignore[no-untyped-call]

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
                with torch.no_grad():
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
        for d in TRAIN_DOMAINS:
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

        stacked_domains: list[tuple[torch.Tensor, ...]] = []
        for d in TRAIN_DOMAINS:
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
        for _ in range(5):
            epoch_kls: list[float] = []
            domain_order = rng.permutation(len(stacked_domains))
            for d_idx in domain_order:
                bx, b_in, b_out, b_mask, b_act, b_old_logp, b_old_val, b_adv, b_ret = (
                    stacked_domains[int(d_idx)]
                )
                n_samples = int(bx.shape[0])
                perm = torch.from_numpy(rng.permutation(n_samples)).long()
                for start in range(0, n_samples, minibatch_size):
                    mb_idx = perm[start : start + minibatch_size]
                    mb_len = int(mb_idx.shape[0])
                    if mb_len < 2:
                        continue
                    logits_b, val_b = model(bx[mb_idx], b_in[mb_idx], b_out[mb_idx])
                    flat_logits_b = logits_b.reshape(mb_len, -1)
                    masked_logits_b = flat_logits_b.masked_fill(~b_mask[mb_idx], -1e9)
                    dist_b = Categorical(logits=masked_logits_b)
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

                    # Scale-aware Value Clipping (returns ~[0, 80]) so Critic converges rapidly to R^2 >= 0.75
                    v_clip_range = 10.0
                    v_clipped = b_old_val[mb_idx] + torch.clamp(
                        val_b - b_old_val[mb_idx], -v_clip_range, v_clip_range
                    )
                    v_loss_unclipped = (val_b - b_ret[mb_idx]) ** 2
                    v_loss_clipped = (v_clipped - b_ret[mb_idx]) ** 2
                    value_loss = 0.5 * torch.max(v_loss_unclipped, v_loss_clipped).mean()

                    total_loss = policy_loss + 0.5 * value_loss - 0.01 * entropy_b.mean()
                    if cur_validity_coef > 0.0:
                        probs_unmasked = F.softmax(flat_logits_b, dim=-1)
                        valid_prob_mass = (probs_unmasked * b_mask[mb_idx].float()).sum(dim=-1)
                        validity_nll_loss = -torch.log(valid_prob_mass.clamp(min=1e-6)).mean()
                        total_loss = total_loss + cur_validity_coef * validity_nll_loss

                    optimizer.zero_grad()
                    total_loss.backward()
                    torch.nn.utils.clip_grad_norm_(model.parameters(), 0.5)
                    optimizer.step()

                    last_pg_loss = float(policy_loss.item())
                    last_v_loss = float(value_loss.item())
                    last_ent = float(entropy_b.mean().item())
            last_kl = float(np.mean(epoch_kls)) if epoch_kls else 0.0
            if target_kl > 0.0 and last_kl > 1.5 * target_kl:
                break

        if eval_interval_steps > 0 and env_steps_used >= next_eval_step:
            # Strict train/val/test separation: select checkpoints & early-stop ONLY on TRAIN_DOMAINS (val_seed).
            # Held-out Zero-Shot graph is never touched during training or model selection.
            val_rew, val_comp = _quick_eval_policy(model, TRAIN_DOMAINS, episodes=30, seed=val_seed)
            history_points.append(
                {
                    "step": env_steps_used,
                    "reward": round(val_rew, 3),
                    "completion_rate": round(val_comp, 4),
                    "critic_r2": round(critic_r2, 4),
                    "entropy": round(last_ent, 4),
                    "approx_kl": round(last_kl, 5),
                    "policy_loss": round(last_pg_loss, 4),
                    "value_loss": round(last_v_loss, 4),
                }
            )
            if val_rew > best_val_score + 0.15:
                best_val_score = val_rew
                best_state_dict = copy.deepcopy(model.state_dict())
                no_improve_evals = 0
            else:
                no_improve_evals += 1
            next_eval_step += eval_interval_steps
            if (
                no_improve_evals >= early_stop_patience
                and env_steps_used >= int(0.60 * budget_steps)
                and critic_r2 >= 0.70
            ):
                stopped_early = True
                break

    if history_points:
        model.load_state_dict(best_state_dict)

    history = {
        "seed": seed,
        "num_layers": num_layers,
        "steps_trained": env_steps_used,
        "stopped_early": stopped_early,
        "best_val_score": round(best_val_score, 4) if history_points else None,
        "final_critic_r2": history_points[-1]["critic_r2"] if history_points else 0.0,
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
    lr: float = 8.0e-4,
    lr_end: float = 1.0e-4,
    gamma: float = 0.99,
    gae_lambda: float = 0.95,
    clip_eps: float = 0.2,
    eval_interval_steps: int = 12_000,
) -> tuple[GnnActorCritic, list[float]]:
    """Entry returning (best_model, episode_rewards) with identical LR/val settings as main GNN-PPO."""
    model, ep_rewards, _ = train_gnn_ppo_with_history(
        seed=seed,
        total_episodes=total_episodes,
        total_timesteps=total_timesteps,
        num_layers=num_layers,
        rollout_steps=rollout_steps,
        minibatch_size=minibatch_size,
        lr=lr,
        lr_end=lr_end,
        gamma=gamma,
        gae_lambda=gae_lambda,
        clip_eps=clip_eps,
        eval_interval_steps=eval_interval_steps,
    )
    return model, ep_rewards
