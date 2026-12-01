"""Domain Knowledge Graph DAG specifications for Multi-Domain Student Simulator (v5.0)."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from plumora_rl.domain import GraphObservationBuilder


@dataclass(frozen=True)
class DomainNodeSpec:
    """Single node inside a domain DAG."""

    node_idx: int
    slug: str
    tier: int
    prerequisites: tuple[int, ...]
    is_shared: bool = False


@dataclass(frozen=True)
class DomainGraphSpec:
    """Immutable domain DAG specification."""

    slug: str
    nodes: tuple[DomainNodeSpec, ...]


DOMAIN_GRAPHS: dict[str, DomainGraphSpec] = {
    "backend": DomainGraphSpec(
        slug="backend",
        nodes=(
            DomainNodeSpec(0, "net-internet", 1, (), True),
            DomainNodeSpec(1, "os-basics", 1, (), True),
            DomainNodeSpec(2, "web-http", 2, (0,), True),
            DomainNodeSpec(3, "db-relational", 2, (1,), False),
            DomainNodeSpec(4, "db-transactions", 2, (3,), False),
            DomainNodeSpec(5, "db-nosql", 2, (3,), False),
            DomainNodeSpec(6, "api-rest", 3, (2,), True),
            DomainNodeSpec(7, "api-validation", 3, (6,), False),
            DomainNodeSpec(8, "api-data", 3, (4, 6), False),
            DomainNodeSpec(9, "cache-redis", 3, (5, 6), True),
            DomainNodeSpec(10, "sec-authn", 4, (6, 9), True),
            DomainNodeSpec(11, "sec-api", 4, (7, 8, 10), True),
        ),
    ),
    "frontend": DomainGraphSpec(
        slug="frontend",
        nodes=(
            DomainNodeSpec(0, "net-internet", 1, (), True),
            DomainNodeSpec(1, "fe-dom-events", 1, (), False),
            DomainNodeSpec(2, "web-http", 2, (0,), True),
            DomainNodeSpec(3, "fe-js-async", 2, (1,), False),
            DomainNodeSpec(4, "fe-component-state", 2, (1,), False),
            DomainNodeSpec(5, "api-rest", 3, (2,), True),
            DomainNodeSpec(6, "fe-data-fetching", 3, (3, 4, 5), False),
            DomainNodeSpec(7, "sec-authn", 4, (5,), True),
            DomainNodeSpec(8, "fe-xss-csrf", 4, (4, 7), False),
            DomainNodeSpec(9, "fe-perf-caching", 4, (6,), False),
        ),
    ),
    "devops": DomainGraphSpec(
        slug="devops",
        nodes=(
            DomainNodeSpec(0, "os-basics", 1, (), True),
            DomainNodeSpec(1, "net-internet", 1, (), True),
            DomainNodeSpec(2, "web-http", 2, (1,), True),
            DomainNodeSpec(3, "docker-containers", 2, (0, 1), False),
            DomainNodeSpec(4, "reverse-proxy-caching", 3, (2, 3), False),
            DomainNodeSpec(5, "cache-redis", 3, (3, 2), True),
            DomainNodeSpec(6, "ci-cd-pipelines", 3, (3,), False),
            DomainNodeSpec(7, "k8s-orchestration", 4, (4, 6, 5), False),
            DomainNodeSpec(8, "sec-api", 4, (4, 7), True),
        ),
    ),
    "data_engineering": DomainGraphSpec(
        slug="data_engineering",
        nodes=(
            DomainNodeSpec(0, "db-relational", 1, (), True),
            DomainNodeSpec(1, "os-basics", 1, (), True),
            DomainNodeSpec(2, "de-sql-analytics", 2, (0,), False),
            DomainNodeSpec(3, "de-etl-pipelines", 2, (0, 1), False),
            DomainNodeSpec(4, "de-data-modeling", 3, (2,), False),
            DomainNodeSpec(5, "de-streaming-events", 3, (3,), False),
            DomainNodeSpec(6, "de-data-quality", 4, (4, 5), False),
            DomainNodeSpec(7, "de-warehouse-opt", 4, (4, 6), False),
        ),
    ),
    "testing_qa": DomainGraphSpec(
        slug="testing_qa",
        nodes=(
            DomainNodeSpec(0, "web-http", 1, (), True),
            DomainNodeSpec(1, "api-rest", 1, (0,), True),
            DomainNodeSpec(2, "qa-unit-tdd", 2, (), False),
            DomainNodeSpec(3, "qa-integration-contract", 2, (1, 2), False),
            DomainNodeSpec(4, "qa-e2e-automation", 3, (3,), False),
            DomainNodeSpec(5, "qa-mutation-testing", 3, (2,), False),
            DomainNodeSpec(6, "qa-load-perf", 4, (3, 4), False),
            DomainNodeSpec(7, "qa-chaos-reliability", 4, (5, 6), False),
        ),
    ),
    "heldout_data_eng_graph": DomainGraphSpec(
        slug="heldout_data_eng_graph",
        nodes=(
            DomainNodeSpec(0, "os-basics", 1, (), True),
            DomainNodeSpec(1, "db-relational", 1, (), True),
            DomainNodeSpec(2, "db-transactions", 2, (1,), True),
            DomainNodeSpec(3, "db-nosql", 2, (1,), True),
            DomainNodeSpec(4, "de-batch-etl", 2, (1, 0), False),
            DomainNodeSpec(5, "de-columnar-storage", 3, (4, 3), False),
            DomainNodeSpec(6, "de-data-warehouse", 3, (2, 4), False),
            DomainNodeSpec(7, "de-stream-kafka", 3, (0, 3), False),
            DomainNodeSpec(8, "de-spark-distributed", 4, (5, 6, 7), False),
            DomainNodeSpec(9, "de-data-quality-lineage", 4, (6, 8), False),
        ),
    ),
}

TRAIN_DOMAINS: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
)


def build_normalized_adjacencies(graph: DomainGraphSpec) -> tuple[np.ndarray, np.ndarray]:
    """Build degree-normalized incoming (prereq->node) and outgoing (node->dep) matrices via SSoT."""
    prereqs = [node.prerequisites for node in sorted(graph.nodes, key=lambda n: n.node_idx)]
    return GraphObservationBuilder.build_normalized_adjacencies_from_indices(
        len(graph.nodes), prereqs
    )
