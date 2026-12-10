"""Shared SHA-256 Verified GNN-PPO Checkpoint Loader & Path Containment Guard (Zero Cross-Context Coupling)."""

from __future__ import annotations

import hashlib
import json
import os
import threading
import zipfile
from collections import OrderedDict
from pathlib import Path

from plumora_rl.inference import NumpyGnnPredictor

from app.core.config import REPO_ROOT, settings

_V6_1_GNN_CKPT_PATH = REPO_ROOT / "rl" / "artifacts" / "gnn_ppo_v6_1_base.zip"
_V6_GNN_CKPT_PATH = REPO_ROOT / "rl" / "artifacts" / "gnn_ppo_v6_base.zip"
_V5_GNN_CKPT_PATH = REPO_ROOT / "rl" / "artifacts" / "gnn_ppo_v5_base.zip"
_V2_GNN_CKPT_PATH = REPO_ROOT / "rl" / "artifacts" / "gnn_ppo_v2_base.zip"
_V6_1_GNN_MANIFEST_PATH = REPO_ROOT / "rl" / "artifacts" / "manifest_v6_1.json"
_V6_GNN_MANIFEST_PATH = REPO_ROOT / "rl" / "artifacts" / "manifest_v6.json"
DEFAULT_GNN_MANIFEST_PATH = REPO_ROOT / "rl" / "artifacts" / "manifest_v6_1.json"

VerifiedGnnPpoCheckpoint = NumpyGnnPredictor


def resolve_default_checkpoint_path() -> Path:
    """Single source of truth for resolving the default base GNN-PPO checkpoint path."""
    if _V6_1_GNN_CKPT_PATH.exists():
        return _V6_1_GNN_CKPT_PATH
    if _V6_GNN_CKPT_PATH.exists():
        return _V6_GNN_CKPT_PATH
    if _V5_GNN_CKPT_PATH.exists():
        return _V5_GNN_CKPT_PATH
    cfg_path = Path(settings.rl_checkpoint_path)
    if cfg_path.exists():
        return cfg_path
    return _V2_GNN_CKPT_PATH


def resolve_default_manifest_path() -> Path:
    """Resolve matching manifest JSON for default base GNN-PPO checkpoint."""
    if _V6_1_GNN_CKPT_PATH.exists() and _V6_1_GNN_MANIFEST_PATH.exists():
        return _V6_1_GNN_MANIFEST_PATH
    if _V6_GNN_CKPT_PATH.exists() and _V6_GNN_MANIFEST_PATH.exists():
        return _V6_GNN_MANIFEST_PATH
    return DEFAULT_GNN_MANIFEST_PATH


DEFAULT_GNN_CKPT_PATH = resolve_default_checkpoint_path()


def is_allowed_checkpoint_path(resolved: Path) -> bool:
    """Enforce path traversal containment within allowed RL artifact or candidate directories."""
    try:
        real = resolved.resolve()
    except OSError:
        return False
    allowed_roots = [(REPO_ROOT / "rl" / "artifacts").resolve()]
    cand_env = os.getenv("PLUMORA_CANDIDATES_DIR", "").strip()
    if cand_env:
        allowed_roots.append(Path(cand_env).resolve())
    return any(real.is_relative_to(root) for root in allowed_roots)


def _resolve_path(raw: str | Path) -> Path:
    p = Path(raw)
    if p.exists():
        return p.resolve()
    candidate = REPO_ROOT / p
    if candidate.exists():
        return candidate.resolve()
    return p


class LRUCheckpointProvider:
    """Thread-safe bounded LRU cache for SHA-256 verified NumpyGnnPredictor checkpoints."""

    def __init__(self, max_cached_models: int = 4) -> None:
        self._max_cached_models = max(1, max_cached_models)
        self._lock = threading.Lock()
        self._cache: OrderedDict[tuple[str, str], tuple[str, NumpyGnnPredictor]] = OrderedDict()

    def clear(self) -> None:
        with self._lock:
            self._cache.clear()

    def load(
        self,
        checkpoint_path_override: str | None = None,
        manifest_path_override: str | None = None,
        expected_sha256_override: str | None = None,
    ) -> NumpyGnnPredictor | None:
        """Load and SHA-256 verify a GNN-PPO checkpoint; return None on missing/corrupt."""
        if checkpoint_path_override:
            ckpt_path = _resolve_path(checkpoint_path_override)
            if not is_allowed_checkpoint_path(ckpt_path):
                return None
        else:
            ckpt_path = resolve_default_checkpoint_path()

        if not ckpt_path.exists():
            return None

        try:
            if expected_sha256_override:
                expected_sha = expected_sha256_override.strip()
                cache_id = expected_sha
            else:
                if manifest_path_override:
                    manifest_path = _resolve_path(manifest_path_override)
                elif _V6_1_GNN_CKPT_PATH.exists() and ckpt_path == _V6_1_GNN_CKPT_PATH.resolve() and _V6_1_GNN_MANIFEST_PATH.exists():
                    manifest_path = _V6_1_GNN_MANIFEST_PATH
                elif _V6_GNN_CKPT_PATH.exists() and ckpt_path == _V6_GNN_CKPT_PATH.resolve() and _V6_GNN_MANIFEST_PATH.exists():
                    manifest_path = _V6_GNN_MANIFEST_PATH
                else:
                    manifest_path = _resolve_path(settings.rl_manifest_path)
                    if not manifest_path.exists() and DEFAULT_GNN_MANIFEST_PATH.exists():
                        manifest_path = DEFAULT_GNN_MANIFEST_PATH
                if not manifest_path.exists():
                    return None
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
                expected_sha = str(manifest.get("checkpoint_sha256", ""))
                cache_id = str(manifest_path)

            if not expected_sha:
                return None

            actual_sha = hashlib.sha256(ckpt_path.read_bytes()).hexdigest()
            if actual_sha != expected_sha:
                return None

            cache_key = (str(ckpt_path), cache_id)
            with self._lock:
                cached = self._cache.get(cache_key)
                if cached is not None and cached[0] == actual_sha:
                    self._cache.move_to_end(cache_key)
                    return cached[1]

            verified = NumpyGnnPredictor.from_checkpoint_zip(
                ckpt_path, expected_sha256=expected_sha
            )
            with self._lock:
                self._cache[cache_key] = (actual_sha, verified)
                self._cache.move_to_end(cache_key)
                while len(self._cache) > self._max_cached_models:
                    self._cache.popitem(last=False)
            return verified
        except (OSError, ValueError, KeyError, zipfile.BadZipFile):
            return None


_DEFAULT_PROVIDER = LRUCheckpointProvider(max_cached_models=4)


def get_checkpoint_provider() -> LRUCheckpointProvider:
    """Return the shared bounded LRU checkpoint provider."""
    return _DEFAULT_PROVIDER


def load_verified_gnn_checkpoint(
    checkpoint_path_override: str | None = None,
    manifest_path_override: str | None = None,
    expected_sha256_override: str | None = None,
) -> NumpyGnnPredictor | None:
    """Load and SHA-256 verify a GNN-PPO checkpoint via bounded LRUCheckpointProvider."""
    return _DEFAULT_PROVIDER.load(
        checkpoint_path_override=checkpoint_path_override,
        manifest_path_override=manifest_path_override,
        expected_sha256_override=expected_sha256_override,
    )
