"""Directed GNN Actor-Critic architecture and checkpoint I/O (v5.0)."""

from __future__ import annotations

import hashlib
import io
import json
import math
import zipfile
from pathlib import Path
from typing import Any, cast

import numpy as np
import torch
import torch.nn.functional as F
from torch import nn

from plumora_rl.domain import NODE_FEAT_DIM, NUM_MODES


def _ortho_init(layer: nn.Linear, gain: float) -> None:
    nn.init.orthogonal_(layer.weight, gain=gain)
    if layer.bias is not None:
        nn.init.zeros_(layer.bias)


class DirectedGnnLayer(nn.Module):
    """Single directed message-passing layer over (A_in, A_out) with Residual Gating + LayerNorm."""

    def __init__(self, hidden_dim: int) -> None:
        super().__init__()
        self.w_self = nn.Linear(hidden_dim, hidden_dim, bias=True)
        self.w_prereq = nn.Linear(hidden_dim, hidden_dim, bias=False)
        self.w_dep = nn.Linear(hidden_dim, hidden_dim, bias=False)
        self.res_gate = nn.Parameter(torch.zeros(hidden_dim))
        self.norm = nn.LayerNorm(hidden_dim)
        gain = math.sqrt(2.0)
        _ortho_init(self.w_self, gain)
        _ortho_init(self.w_prereq, gain)
        _ortho_init(self.w_dep, gain)

    def forward(
        self,
        h: torch.Tensor,
        adj_in: torch.Tensor,
        adj_out: torch.Tensor,
    ) -> torch.Tensor:
        msg = (
            self.w_self(h)
            + self.w_prereq(torch.matmul(adj_in, h))
            + self.w_dep(torch.matmul(adj_out, h))
        )
        gate = torch.sigmoid(self.res_gate)
        return cast(torch.Tensor, self.norm(h + gate * F.gelu(msg)))


class GnnActorCritic(nn.Module):
    """Domain-size-agnostic Directed GNN Actor-Critic for (concept, learning_mode) selection."""

    def __init__(
        self,
        node_feat_dim: int = NODE_FEAT_DIM,
        hidden_dim: int = 64,
        num_modes: int = NUM_MODES,
        num_layers: int = 3,
        critic_input_dim: int | None = None,
        separate_critic_encoder: bool = True,
        critic_num_layers: int = 3,
    ) -> None:
        super().__init__()
        self.node_feat_dim = node_feat_dim
        self.hidden_dim = hidden_dim
        self.num_modes = num_modes
        self.num_layers = num_layers
        self.separate_critic_encoder = separate_critic_encoder
        self.critic_num_layers = critic_num_layers if separate_critic_encoder else 0
        self.critic_input_dim = (
            critic_input_dim if critic_input_dim is not None else hidden_dim * 2
        )

        self.input_proj = nn.Linear(node_feat_dim, hidden_dim)
        _ortho_init(self.input_proj, math.sqrt(2.0))

        self.layers = nn.ModuleList([DirectedGnnLayer(hidden_dim) for _ in range(num_layers)])

        a0 = nn.Linear(hidden_dim * 2, hidden_dim)
        a2 = nn.Linear(hidden_dim, num_modes)
        _ortho_init(a0, math.sqrt(2.0))
        _ortho_init(a2, 0.01)
        self.actor_head = nn.Sequential(a0, nn.GELU(), a2)

        self.critic_input_proj: nn.Linear | None
        if separate_critic_encoder:
            self.critic_input_proj = nn.Linear(node_feat_dim, hidden_dim)
            _ortho_init(self.critic_input_proj, math.sqrt(2.0))
            self.critic_layers = nn.ModuleList(
                [DirectedGnnLayer(hidden_dim) for _ in range(critic_num_layers)]
            )
        else:
            self.critic_input_proj = None
            self.critic_layers = nn.ModuleList()

        c0 = nn.Linear(self.critic_input_dim, hidden_dim)
        c2 = nn.Linear(hidden_dim, 1)
        _ortho_init(c0, math.sqrt(2.0))
        _ortho_init(c2, 1.0)
        self.critic_head = nn.Sequential(c0, nn.GELU(), c2)

    def actor_parameters(self) -> list[nn.Parameter]:
        """Return parameters belonging strictly to the Actor encoder and head."""
        return [
            *self.input_proj.parameters(),
            *self.layers.parameters(),
            *self.actor_head.parameters(),
        ]

    def critic_parameters(self) -> list[nn.Parameter]:
        """Return parameters belonging strictly to the Critic encoder (if separate) and head."""
        params: list[nn.Parameter] = [*self.critic_head.parameters()]
        if self.critic_input_proj is not None:
            params.extend(self.critic_input_proj.parameters())
            params.extend(self.critic_layers.parameters())
        return params

    def _pool_critic(self, h: torch.Tensor) -> torch.Tensor:
        dim_node = 0 if h.dim() == 2 else 1
        g_mean = h.mean(dim=dim_node)
        if self.critic_input_dim == self.hidden_dim * 2:
            return torch.cat([g_mean, h.sum(dim=dim_node) / 10.0], dim=-1)
        return g_mean

    def encode_critic_features(
        self,
        node_features: torch.Tensor,
        adj_in: torch.Tensor,
        adj_out: torch.Tensor,
    ) -> torch.Tensor:
        """Encode graph state into critic_head input tensor ((128,) or (B, 128))."""
        if self.critic_input_proj is not None:
            h = F.gelu(self.critic_input_proj(node_features))
            for layer in self.critic_layers:
                h = layer(h, adj_in, adj_out)
            return self._pool_critic(h)
        h = F.gelu(self.input_proj(node_features))
        for layer in self.layers:
            h = layer(h, adj_in, adj_out)
        return self._pool_critic(h)

    def predict_value(
        self,
        node_features: torch.Tensor,
        adj_in: torch.Tensor,
        adj_out: torch.Tensor,
    ) -> torch.Tensor:
        """Compute scalar value V(G) (shape () or (B,)) using dedicated or shared Critic encoder."""
        return cast(
            torch.Tensor,
            self.critic_head(self.encode_critic_features(node_features, adj_in, adj_out)).squeeze(-1),
        )

    def forward(
        self,
        node_features: torch.Tensor,
        adj_in: torch.Tensor,
        adj_out: torch.Tensor,
    ) -> tuple[torch.Tensor, torch.Tensor]:
        """Forward pass for unbatched (N, F) -> ((N, 4), ()) or batched (B, N, F) -> ((B, N, 4), (B,))."""
        h = F.gelu(self.input_proj(node_features))
        for layer in self.layers:
            h = layer(h, adj_in, adj_out)
        if h.dim() == 2:
            g = h.mean(dim=0)
            g_expanded = g.unsqueeze(0).expand(h.shape[0], -1)
            actor_in = torch.cat([h, g_expanded], dim=-1)
            logits = self.actor_head(actor_in)
        else:
            g_b = h.mean(dim=1, keepdim=True)
            g_b_exp = g_b.expand(-1, h.shape[1], -1)
            actor_in_b = torch.cat([h, g_b_exp], dim=-1)
            logits = self.actor_head(actor_in_b)

        if self.critic_input_proj is not None:
            value = self.predict_value(node_features, adj_in, adj_out)
        else:
            value = self.critic_head(self._pool_critic(h)).squeeze(-1)
        return logits, value


def export_gnn_ppo_checkpoint(
    model: GnnActorCritic,
    output_path: Path,
    metadata: dict[str, Any],
) -> str:
    """Export GNN-PPO checkpoint zip with PyTorch state_dict + NumPy weights.npz; return SHA-256."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    pt_buf = io.BytesIO()
    torch.save(model.state_dict(), pt_buf)

    np_weights: dict[str, np.ndarray] = {
        name.replace(".", "__"): param.detach().cpu().numpy().astype(np.float32)
        for name, param in model.named_parameters()
    }
    npz_buf = io.BytesIO()
    np.savez(npz_buf, **np_weights)  # type: ignore[arg-type]

    with zipfile.ZipFile(output_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("model_state_dict.pt", pt_buf.getvalue())
        zf.writestr("weights.npz", npz_buf.getvalue())
        zf.writestr("metadata.json", json.dumps(metadata, indent=2))

    return hashlib.sha256(output_path.read_bytes()).hexdigest()


def load_gnn_actor_critic_from_zip(ckpt_path: Path) -> GnnActorCritic:
    """Load GnnActorCritic from either weights.npz (canonical Zero-Torch format) or model_state_dict.pt."""
    with zipfile.ZipFile(ckpt_path, "r") as zf:
        names = set(zf.namelist())
        meta = json.loads(zf.read("metadata.json").decode("utf-8")) if "metadata.json" in names else {}
        num_layers = int(meta.get("num_layers", 3))
        hidden_dim = int(meta.get("hidden_dim", 64))
        node_feat_dim = int(meta.get("node_feat_dim", NODE_FEAT_DIM))
        num_modes = int(meta.get("num_modes", NUM_MODES))
        if "weights.npz" in names:
            npz = np.load(io.BytesIO(zf.read("weights.npz")))
            state_dict = {
                k.replace("__", "."): torch.from_numpy(npz[k].astype(np.float32))
                for k in npz.files
            }
        elif "model_state_dict.pt" in names:
            state_dict = torch.load(io.BytesIO(zf.read("model_state_dict.pt")), weights_only=True)
        else:
            raise ValueError(f"Checkpoint {ckpt_path} missing weights.npz and model_state_dict.pt")
        c_w = state_dict.get("critic_head.0.weight")
        crit_in = int(c_w.shape[1]) if c_w is not None and c_w.ndim == 2 else hidden_dim
        has_sep = "critic_input_proj.weight" in state_dict
        crit_layers = 0
        while f"critic_layers.{crit_layers}.w_self.weight" in state_dict:
            crit_layers += 1
        model = GnnActorCritic(
            node_feat_dim=node_feat_dim,
            hidden_dim=hidden_dim,
            num_modes=num_modes,
            num_layers=num_layers,
            critic_input_dim=crit_in,
            separate_critic_encoder=has_sep,
            critic_num_layers=max(1, crit_layers) if has_sep else 0,
        )
        model.load_state_dict(state_dict, strict=False)
    return model
