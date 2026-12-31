"""Tests for v12.0 WP-2, WP-4 & WP-6: perf caching, unified Online RL buffer & async jobs."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.db.base import Base
from app.db.models import ModelRegistryModel, OnlineRlJobModel, RlExperienceBufferModel
from app.db.v12_0_schema_upgrade import apply_v12_0_schema
from app.modules.recommendation.admin_schemas import MicroBatchTrainRequest
from app.modules.recommendation.services.online_rl_buffer import (
    get_eligible_online_rl_buffer_stats,
)
from app.modules.recommendation.services.online_rl_jobs import (
    _acquire_train_lock,
    get_latest_online_rl_job,
    start_online_rl_job,
)


def _make_sqlite_session() -> Session:
    engine = create_engine("sqlite:///:memory:", future=True)
    Base.metadata.create_all(engine)
    with engine.begin() as conn:
        apply_v12_0_schema(conn)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False)()


def _seed_buffer_rows(db: Session, count: int, *, created_at: datetime, cohort: str = "standard", gv: int = 1) -> None:
    for i in range(count):
        db.add(
            RlExperienceBufferModel(
                id=uuid.uuid4(),
                event_id=uuid.uuid4(),
                user_id=uuid.uuid4(),
                domain_slug="backend",
                concept_slug=f"c-{i}",
                action_mode="Learn_New",
                reward=1.0,
                graph_version=gv,
                content_version=1,
                behavior_prob=0.5,
                cohort_type=cohort,
                obs_before_json=[[0.0]],
                obs_after_json=[[0.25]],
                created_at=created_at + timedelta(seconds=i),
            )
        )
    db.commit()


def test_unified_buffer_stats_subtracts_pre_train_samples_and_excludes_unverified() -> None:
    db = _make_sqlite_session()
    try:
        t0 = datetime.now(UTC) - timedelta(hours=2)
        _seed_buffer_rows(db, 16, created_at=t0, cohort="standard", gv=1)
        _seed_buffer_rows(db, 4, created_at=t0, cohort="unverified_cohort", gv=1)
        _seed_buffer_rows(db, 4, created_at=t0, cohort="qa_internal", gv=1)

        stats_before = get_eligible_online_rl_buffer_stats(db)
        assert stats_before["eligible_latest_version_count"] == 16
        assert stats_before["new_samples_since_last_train"] == 16
        assert stats_before["ready_for_pilot_batch"] is True
        assert stats_before["ready_for_standard_batch"] is False
        assert stats_before["recommended_batch_preset"] == 16

        # Record a completed online RL candidate trained AFTER those 16 rows
        db.add(
            ModelRegistryModel(
                id=uuid.uuid4(),
                version_tag="gnn_ppo_online_20261231_000000_abcd",
                checkpoint_path="rl/artifacts/candidates/test.zip",
                checkpoint_sha256="a" * 64,
                kl_divergence=0.01,
                gate_verdict="PASSED",
                is_active=False,
                created_at=datetime.now(UTC) - timedelta(minutes=30),
            )
        )
        db.commit()

        stats_after = get_eligible_online_rl_buffer_stats(db)
        assert stats_after["eligible_latest_version_count"] == 16
        assert stats_after["new_samples_since_last_train"] == 0
        assert stats_after["ready_for_pilot_batch"] is False
    finally:
        db.close()


def test_async_online_rl_job_lock_conflict_and_stale_reconciliation() -> None:
    db = _make_sqlite_session()
    try:
        _seed_buffer_rows(db, 16, created_at=datetime.now(UTC) - timedelta(minutes=10))
        req = MicroBatchTrainRequest(batch_size=16, kl_target_max=0.02)

        with (
            patch(
                "app.modules.recommendation.services.online_rl_jobs._acquire_train_lock",
                return_value=True,
            ),
            patch(
                "app.modules.recommendation.services.online_rl_jobs._is_train_lock_held",
                return_value=False,
            ),
        ):
            job1 = start_online_rl_job(db, req, spawn_thread=False)
            assert job1["status"] == "queued"
            assert job1["progress_pct"] == 5

            # Second start while job1 is active MUST raise 409 ONLINE_RL_JOB_ALREADY_RUNNING
            try:
                start_online_rl_job(db, req, spawn_thread=False)
                raise AssertionError("Expected 409 conflict while job is running")
            except Exception as exc:
                assert getattr(exc, "status_code", None) == 409

            # Age job1 beyond 10m with lock released -> get_latest reconciles to failed
            row = db.get(OnlineRlJobModel, uuid.UUID(job1["id"]))
            assert row is not None
            row.started_at = datetime.now(UTC) - timedelta(minutes=15)
            db.commit()

            latest = get_latest_online_rl_job(db)
            assert latest is not None
            assert latest["status"] == "failed"

        # Fail closed when Redis lock is unavailable on non-PostgreSQL backend
        with patch("app.db.redis_pool.get_redis_client", side_effect=RuntimeError("redis down")):
            assert _acquire_train_lock(db, "tok-1") is False

        # Reject re-training when all 16 rows precede latest completed candidate (0 new samples)
        db.add(
            ModelRegistryModel(
                id=uuid.uuid4(),
                version_tag="gnn_ppo_online_20261231_120000_beef",
                checkpoint_path="rl/artifacts/candidates/test2.zip",
                checkpoint_sha256="b" * 64,
                kl_divergence=0.01,
                gate_verdict="PASSED",
                is_active=False,
                created_at=datetime.now(UTC) + timedelta(minutes=1),
            )
        )
        db.commit()
        with patch(
            "app.modules.recommendation.services.online_rl_jobs._acquire_train_lock",
            return_value=True,
        ):
            try:
                start_online_rl_job(db, req, spawn_thread=False)
                raise AssertionError("Expected 409 INSUFFICIENT_NEW_SAMPLES")
            except Exception as exc:
                assert getattr(exc, "status_code", None) == 409
                assert exc.detail["error_code"] == "INSUFFICIENT_NEW_SAMPLES"  # type: ignore[attr-defined]
    finally:
        db.close()
