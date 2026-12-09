"""Canonical Master Unified SE DAG & Held-Out Graph Loader for RL v6.0 (SSoT)."""

from __future__ import annotations

import hashlib
import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from plumora_rl.domain import GraphObservationBuilder


@dataclass(frozen=True)
class DomainNodeSpec:
    """Single node inside a domain or unified SE DAG."""

    node_idx: int
    slug: str
    tier: int
    prerequisites: tuple[int, ...]
    is_shared: bool = False
    cluster: str = "core"
    is_core_spine: bool = False
    has_code_challenge: bool = True


@dataclass(frozen=True)
class DomainGraphSpec:
    """Immutable domain or unified SE DAG specification."""

    slug: str
    nodes: tuple[DomainNodeSpec, ...]
    path_mode: str = "focused_domain"


GraphNodeSpec = DomainNodeSpec

SE_CLUSTERS: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
)
FOCUSED_DOMAINS: tuple[str, ...] = SE_CLUSTERS
TRAIN_DOMAINS: tuple[str, ...] = SE_CLUSTERS
TRAIN_SCENARIOS: tuple[str, ...] = (*SE_CLUSTERS, "se_adaptive_master")
HELDOUT_ZERO_SHOT_DOMAIN: str = "heldout_cloud_security_10"


def resolve_master_dag_path() -> Path:
    """Resolve canonical master_se_dag.json from env override, repo root, or container layout."""
    env_override = os.getenv("PLUMORA_MASTER_DAG_PATH", "").strip()
    candidates = [
        *(Path(env_override) for _ in (1,) if env_override),
        Path(__file__).resolve().parents[3] / "backend" / "app" / "seed" / "master_se_dag.json",
        Path("/app/backend/app/seed/master_se_dag.json"),
    ]
    for path in candidates:
        if path.exists() and path.is_file():
            return path
    raise FileNotFoundError(
        "Canonical master_se_dag.json not found in env override, repo root, or /app/backend/app/seed/"
    )


def compute_master_dag_sha256() -> str:
    """Compute SHA-256 hex digest of canonical master_se_dag.json raw bytes."""
    dag_path = resolve_master_dag_path()
    return hashlib.sha256(dag_path.read_bytes()).hexdigest()


def _parse_node_list(
    raw_nodes: list[dict[str, Any]],
    *,
    canonical_meta: dict[str, dict[str, Any]] | None = None,
    core_slugs: set[str] | None = None,
) -> tuple[DomainNodeSpec, ...]:
    ordered = sorted(raw_nodes, key=lambda n: int(n["node_idx"]))
    slug_to_idx = {str(n["slug"]): int(n["node_idx"]) for n in ordered}
    core_set = core_slugs or set()
    meta_map = canonical_meta or {}
    specs: list[DomainNodeSpec] = []
    for raw in ordered:
        slug = str(raw["slug"])
        c_meta = meta_map.get(slug, {})
        cluster = str(raw.get("cluster") or c_meta.get("cluster") or "core")
        is_core = bool(raw.get("is_core_spine", c_meta.get("is_core_spine", slug in core_set)))
        is_shared = bool(raw.get("is_shared", c_meta.get("is_shared", is_core)))
        prereqs = tuple(
            slug_to_idx[str(p)]
            for p in raw.get("prerequisites", [])
            if str(p) in slug_to_idx
        )
        specs.append(
            DomainNodeSpec(
                node_idx=int(raw["node_idx"]),
                slug=slug,
                tier=int(raw["tier"]),
                prerequisites=prereqs,
                is_shared=is_shared,
                cluster=cluster,
                is_core_spine=is_core,
                has_code_challenge=bool(
                    raw.get("has_code_challenge", c_meta.get("has_code_challenge", True))
                ),
            )
        )
    return tuple(specs)


def load_domain_graphs_from_ssot() -> dict[str, DomainGraphSpec]:
    """Load all 5 focused domain DAGs, Unified 33-node Master SE DAG & disjoint Held-Out graph."""
    payload = json.loads(resolve_master_dag_path().read_text(encoding="utf-8"))
    core_slugs = {str(s) for s in payload.get("core_spine_slugs", [])}
    raw_canonical: list[dict[str, Any]] = payload["canonical_concepts"]
    canonical_meta = {str(c["slug"]): c for c in raw_canonical}
    canonical_slugs = set(canonical_meta.keys())

    graphs: dict[str, DomainGraphSpec] = {}
    projections: dict[str, dict[str, Any]] = payload["domain_projections"]
    for d_slug in FOCUSED_DOMAINS:
        proj = projections[d_slug]
        graphs[d_slug] = DomainGraphSpec(
            slug=d_slug,
            nodes=_parse_node_list(
                proj["nodes"], canonical_meta=canonical_meta, core_slugs=core_slugs
            ),
            path_mode="focused_domain",
        )

    master_nodes = _parse_node_list(
        raw_canonical, canonical_meta=canonical_meta, core_slugs=core_slugs
    )
    graphs["se_adaptive_master"] = DomainGraphSpec(
        slug="se_adaptive_master",
        nodes=master_nodes,
        path_mode="se_adaptive",
    )

    heldout_raw = payload["heldout_graphs"][HELDOUT_ZERO_SHOT_DOMAIN]
    heldout_nodes = _parse_node_list(heldout_raw["nodes"])
    heldout_slugs = {n.slug for n in heldout_nodes}
    overlap = canonical_slugs & heldout_slugs
    if overlap:
        raise ValueError(f"Zero-Shot held-out graph overlaps canonical concepts: {sorted(overlap)}")
    graphs[HELDOUT_ZERO_SHOT_DOMAIN] = DomainGraphSpec(
        slug=HELDOUT_ZERO_SHOT_DOMAIN,
        nodes=heldout_nodes,
        path_mode="focused_domain",
    )
    return graphs


DOMAIN_GRAPHS: dict[str, DomainGraphSpec] = load_domain_graphs_from_ssot()
MASTER_SE_GRAPH: DomainGraphSpec = DOMAIN_GRAPHS["se_adaptive_master"]
HELDOUT_CLOUD_SECURITY_GRAPH: DomainGraphSpec = DOMAIN_GRAPHS[HELDOUT_ZERO_SHOT_DOMAIN]

_ADJ_CACHE: dict[str, tuple[np.ndarray, np.ndarray]] = {}


def build_normalized_adjacencies(graph: DomainGraphSpec) -> tuple[np.ndarray, np.ndarray]:
    """Build (and cache) degree-normalized incoming (prereq->node) and outgoing (node->dep) matrices."""
    cached = _ADJ_CACHE.get(graph.slug)
    if cached is not None:
        return cached
    prereqs = [node.prerequisites for node in sorted(graph.nodes, key=lambda n: n.node_idx)]
    adj_pair = GraphObservationBuilder.build_normalized_adjacencies_from_indices(
        len(graph.nodes), prereqs
    )
    _ADJ_CACHE[graph.slug] = adj_pair
    return adj_pair
