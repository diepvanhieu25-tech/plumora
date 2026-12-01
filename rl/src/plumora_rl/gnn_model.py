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
    ) -> None:
        super().__init__()
        self.node_feat_dim = node_feat_dim
        self.hidden_dim = hidden_dim
        self.num_modes = num_modes
        self.num_layers = num_layers

        self.input_proj = nn.Linear(node_feat_dim, hidden_dim)
        _ortho_init(self.input_proj, math.sqrt(2.0))

        self.layers = nn.ModuleList([DirectedGnnLayer(hidden_dim) for _ in range(num_layers)])

        a0 = nn.Linear(hidden_dim * 2, hidden_dim)
        a2 = nn.Linear(hidden_dim, num_modes)
        _ortho_init(a0, math.sqrt(2.0))
        _ortho_init(a2, 0.01)
        self.actor_head = nn.Sequential(a0, nn.GELU(), a2)

        c0 = nn.Linear(hidden_dim, hidden_dim)
        c2 = nn.Linear(hidden_dim, 1)
        _ortho_init(c0, math.sqrt(2.0))
        _ortho_init(c2, 1.0)
        self.critic_head = nn.Sequential(c0, nn.GELU(), c2)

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
            value = self.critic_head(g).squeeze(-1)
            return logits, value

        g_b = h.mean(dim=1, keepdim=True)
        g_b_exp = g_b.expand(-1, h.shape[1], -1)
        actor_in_b = torch.cat([h, g_b_exp], dim=-1)
        logits_b = self.actor_head(actor_in_b)
        value_b = self.critic_head(g_b.squeeze(1)).squeeze(-1)
        return logits_b, value_b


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
        model = GnnActorCritic(
            node_feat_dim=int(meta.get("node_feat_dim", NODE_FEAT_DIM)),
            hidden_dim=hidden_dim,
            num_modes=int(meta.get("num_modes", NUM_MODES)),
            num_layers=num_layers,
        )
        if "weights.npz" in names:
            npz = np.load(io.BytesIO(zf.read("weights.npz")))
            state_dict = {
                k.replace("__", "."): torch.from_numpy(npz[k].astype(np.float32))
                for k in npz.files
            }
            model.load_state_dict(state_dict, strict=False)
        elif "model_state_dict.pt" in names:
            pt_state = torch.load(io.BytesIO(zf.read("model_state_dict.pt")), weights_only=True)
            model.load_state_dict(pt_state, strict=False)
        else:
            raise ValueError(f"Checkpoint {ckpt_path} missing weights.npz and model_state_dict.pt")
    return model
