"""RED -> GREEN tests for Round 3 Package 3: R3-07 (Honest Telemetry) & R3-08 (Stream DLQ & Per-Message Error Handling)."""

from __future__ import annotations

import json
import uuid

import pytest
import redis
from sqlalchemy import select

from app.core.config import settings
from app.db.models import RlExperienceBufferModel, SessionLocal


def test_r3_07_cross_service_internal_clients_return_none_when_unset_or_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """R3-07: Internal cross-service HTTP helpers must never fake metrics when target service is unreachable."""
    from app.shared.events.internal_client import (
        fetch_published_domains_internal,
        fetch_zpd_attempts_internal,
    )

    for var in (
        "AUTH_SERVICE_URL",
        "CONTENT_SERVICE_URL",
        "ASSESSMENT_SERVICE_URL",
        "RECOMMENDATION_SERVICE_URL",
    ):
        monkeypatch.delenv(var, raising=False)

    assert fetch_zpd_attempts_internal() is None

    monkeypatch.setenv("ASSESSMENT_SERVICE_URL", "http://127.0.0.1:19999")
    monkeypatch.setenv("CONTENT_SERVICE_URL", "http://127.0.0.1:19998")
    assert fetch_zpd_attempts_internal() is None
    assert fetch_published_domains_internal() == []


def test_r3_08_poison_message_goes_to_dlq_and_does_not_block_valid_events() -> None:
    """R3-08: Poison/malformed messages must go to DLQ and never block subsequent valid events."""
    from app.shared.events.outbox import consume_competency_stream_once

    stream_name = f"plumora:test_stream_{uuid.uuid4().hex[:8]}"
    dlq_name = f"{stream_name}:dlq"
    valid_event_id = uuid.uuid4()
    test_user_id = uuid.uuid4()

    r_client = redis.Redis.from_url(settings.redis_url, decode_responses=True)
    try:
        # 1. Push poison message (corrupt JSON & invalid UUID)
        r_client.xadd(
            stream_name,
            {
                "event_type": "CompetencyUpdatedEvent",
                "event_id": "not-a-valid-uuid",
                "payload": "{corrupt-json",
            },
        )
        # 2. Push valid message right after
        r_client.xadd(
            stream_name,
            {
                "event_type": "CompetencyUpdatedEvent",
                "event_id": str(valid_event_id),
                "payload": json.dumps(
                    {
                        "user_id": str(test_user_id),
                        "domain_slug": "frontend",
                        "concept_slug": "fe-html-css",
                        "action_mode": "Learn_New",
                        "reward": 1.0,
                        "obs_before": {"node_order": ["fe-html-css"], "nodes": []},
                        "obs_after": {"node_order": ["fe-html-css"], "nodes": []},
                    }
                ),
            },
        )

        with SessionLocal() as db:
            stats = consume_competency_stream_once(
                db,
                stream_name=stream_name,
                consumer_group="test_dlq_cg",
                consumer_name="test-worker",
            )

        assert stats["consumed"] == 1, f"Valid event blocked by poison message: {stats}"
        assert stats.get("dlq", 0) == 1, f"Poison message not routed to DLQ: {stats}"
        assert r_client.xlen(dlq_name) == 1

        with SessionLocal() as db:
            row = db.scalar(
                select(RlExperienceBufferModel).where(RlExperienceBufferModel.event_id == valid_event_id)
            )
            assert row is not None
    finally:
        r_client.delete(stream_name, dlq_name, "plumora:worker:test_dlq_cg")
        r_client.close()
