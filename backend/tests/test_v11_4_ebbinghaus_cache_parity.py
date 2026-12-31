"""Tests for WP-06 Ebbinghaus dynamic retention on Redis cache read & Auth OAuth providers alias."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.main import app
from app.modules.recommendation.services import feature_store
from app.shared.contracts.dtos import (
    ConceptNodeDTO,
    DomainTopologyDTO,
    UserCompetencySnapshotDTO,
    UserNodeCompetencyDTO,
)


def test_auth_oauth_providers_alias_matches_providers() -> None:
    client = TestClient(app)
    r1 = client.get("/api/v1/auth/providers")
    r2 = client.get("/api/v1/auth/oauth/providers")
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json() == r2.json()
    assert set(r2.json().keys()) == {
        "google_enabled",
        "github_enabled",
        "smtp_enabled",
        "local_register_enabled",
        "require_pilot_invite_code",
    }


class _FakeRedis:
    def __init__(self, payload_str: str) -> None:
        self._payload = payload_str
        self.incr_keys: list[str] = []

    def get(self, key: str) -> str | None:
        return self._payload if "raw_comp_state" in key else None

    def incr(self, key: str) -> int:
        self.incr_keys.append(key)
        return 1

    def set(self, *args: object, **kwargs: object) -> bool:
        return True


def test_feature_store_recomputes_ebbinghaus_dynamically_on_redis_cache_hit(
    monkeypatch: Any,
) -> None:
    """When time passes while cached in Redis, R(t) and effective_mastery must decay dynamically."""
    user_id = uuid.uuid4()
    stale_practiced_at = datetime.now(UTC) - timedelta(days=14)
    topology = DomainTopologyDTO(
        domain_slug="backend",
        title="Backend Engineering",
        description="Backend track",
        graph_version=1,
        content_version=1,
        nodes=(
            ConceptNodeDTO(
                concept_slug="net-internet",
                title="Internet & DNS",
                domain_slug="backend",
                tier=1,
                node_idx=0,
                prerequisites=(),
                has_code_challenge=True,
                is_shared=True,
            ),
        ),
    )

    cached_json = json.dumps(
        {
            "schema_version": 4,
            "state_version": 5,
            "graph_version": 1,
            "goal_targets": ["net-internet"],
            "cluster_pass_rates": {"core": 0.9},
            "cluster_attempt_counts": {"core": [2, 2]},
            "session_fatigue_signal": 0.0,
            "preferred_cluster_slug": None,
            "competencies": {
                "net-internet": {
                    "concept_slug": "net-internet",
                    "depth_level_norm": 1.0,
                    "peak_depth_level_norm": 1.0,
                    "effective_mastery": 1.0,
                    "uncertainty": 0.1,
                    "fail_streak": 0,
                    "hint_usage_rate": 0.0,
                    "avg_latency_ms": 12000,
                    "depth_label": "Làm chủ",
                    "confidence": 0.95,
                    "stability_s": 3.0,
                    "last_practiced_at": stale_practiced_at.isoformat(),
                    "playbook_completed_at": stale_practiced_at.isoformat(),
                    "code_practice_score": 1.0,
                    "placement_cleared": False,
                    "highest_verified_tier": 5,
                    "review_snoozed_until": None,
                }
            },
        }
    )
    fake_redis = _FakeRedis(cached_json)
    monkeypatch.setattr(feature_store, "get_redis_client", lambda **_: fake_redis)

    dummy_port = SimpleNamespace(
        get_user_competency_snapshot=lambda _uid: UserCompetencySnapshotDTO(
            user_id=_uid, state_version=5, competencies=()
        )
    )
    comp_map, _, state_source, _, _, _, _ = feature_store._read_through_state_and_goals_v2(
        user_id, "backend", topology, dummy_port
    )

    assert state_source == "redis_cache"
    node_state: UserNodeCompetencyDTO = comp_map["net-internet"]
    assert node_state.effective_mastery < 0.05
    assert "plumora:metrics:kg_cache_hits" in fake_redis.incr_keys
