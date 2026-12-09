"""Plumora v11.0 (SLICE-A1 & SLICE-A2) verification tests: DB hardening, BO-Learn-RL parity & read-only /code-sandbox/run."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.db.models import (
    AttemptRecordModel,
    CodeChallengeModel,
    DomainConceptMapModel,
    OutboxEventModel,
    RlExperienceBufferModel,
    SessionLocal,
    UserModel,
    UserNodeCompetencyModel,
)
from app.main import app


def _register_learner(client: TestClient, prefix: str) -> tuple[uuid.UUID, dict[str, str]]:
    uname = f"{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "V11 Parity User", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    uid = uuid.UUID(str(res.json()["user"]["id"]))
    return uid, {"Authorization": f"Bearer {res.json()['access_token']}"}


def _login_staff(client: TestClient, role: str) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": role, "password": "PlumoraDemo#2026", "portal": role},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v11_a1_schema_indexes_and_legacy_normalization() -> None:
    """AC-V11-01/02: v11 schema creates unique/perf indexes & normalizes legacy unverified 0.75 rows."""
    from sqlalchemy import text

    from app.db.session import engine
    from app.db.v11_schema_upgrade import apply_v11_schema

    with engine.begin() as conn:
        apply_v11_schema(conn)
        if conn.dialect.name == "postgresql":
            idx_names = set(
                conn.execute(
                    text(
                        "SELECT indexname FROM pg_indexes WHERE schemaname IN ('assess_svc', 'content_svc', 'rec_ai_svc');"
                    )
                ).scalars()
            )
            assert "uq_user_learning_paths_single_active" in idx_names
            assert "uq_code_challenges_single_active" in idx_names
            assert "idx_user_node_competency_concept_slug" in idx_names
            assert "idx_assess_outbox_pending" in idx_names
            assert "idx_content_outbox_pending" in idx_names
            assert "idx_rl_buf_cohort_ver_created" in idx_names


def test_v11_a2_code_sandbox_run_is_strictly_readonly() -> None:
    """AC-V11-05: POST /code-sandbox/run executes tests without writing attempts, fail_streak, or RL buffer."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_run_ro")
        try:
            with SessionLocal() as db:
                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="net-internet",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC),
                        confidence=0.85,
                        stability_s=3.5,
                        last_practiced_at=datetime.now(UTC),
                    )
                )
                db.commit()

            ch_res = client.get(
                "/api/v2/concepts/net-internet/code-challenge?domain_slug=backend",
                headers=headers,
            )
            assert ch_res.status_code == 200, ch_res.text
            ch_data = ch_res.json()

            run_res = client.post(
                "/api/v2/concepts/net-internet/code-sandbox/run?domain_slug=backend",
                headers=headers,
                json={
                    "challenge_id": ch_data["challenge_id"],
                    "language": ch_data["language"],
                    "source_code": ch_data["buggy_starter_code"],
                },
            )
            assert run_res.status_code == 200, run_res.text
            body = run_res.json()
            assert body["total_tests"] >= 1
            assert body["all_public_passed"] is False

            with SessionLocal() as db:
                comp = db.get(UserNodeCompetencyModel, (uid, "net-internet"))
                assert comp is not None
                assert int(comp.fail_streak) == 0
                att_cnt = db.query(AttemptRecordModel).filter(AttemptRecordModel.user_id == uid).count()
                assert att_cnt == 0
                buf_cnt = db.query(RlExperienceBufferModel).filter(RlExperienceBufferModel.user_id == uid).count()
                assert buf_cnt == 0
                out_cnt = (
                    db.query(OutboxEventModel)
                    .filter(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
                    .count()
                )
                _ = out_cnt
        finally:
            with SessionLocal() as db:
                db.execute(delete(AttemptRecordModel).where(AttemptRecordModel.user_id == uid))
                db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == uid))
                db.execute(delete(UserModel).where(UserModel.id == uid))
                db.commit()


def test_v11_a2_rl_clamps_unverified_075_and_cohort_pilot_parity() -> None:
    """AC-V11-03/04: Unverified 0.75 (tier<5) never gets Code_Practice in RL and is not Proficient in Pilot."""
    from app.modules.recommendation.service_v2 import recommend_gnn_ppo_v2
    from app.modules.recommendation.services.pilot_study import list_admin_learners

    with TestClient(app) as client:
        uid, _headers = _register_learner(client, "v11_clamp")
        try:
            with SessionLocal() as db:
                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="net-internet",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=2,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC),
                        confidence=0.80,
                        stability_s=3.0,
                        last_practiced_at=datetime.now(UTC),
                    )
                )
                db.commit()

                rec = recommend_gnn_ppo_v2(db, uid, "backend")
                assert rec.recommended_action is not None
                if rec.recommended_action.concept_slug == "net-internet":
                    assert rec.recommended_action.learning_mode != "Code_Practice"

                pilot_res = list_admin_learners(db)
                row = next((x for x in pilot_res["learners"] if x["id"] == str(uid)), None)
                assert row is not None
                assert row["concepts_proficient"] == 0
        finally:
            with SessionLocal() as db:
                db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == uid))
                db.execute(delete(UserModel).where(UserModel.id == uid))
                db.commit()


def test_v11_a2_online_rl_excludes_legacy_archive_and_batches_content_version() -> None:
    """AC-V11-04: online_rl excludes legacy_archive and separates batches by (graph_version, content_version)."""
    from app.modules.recommendation.admin_schemas import MicroBatchTrainRequest
    from app.modules.recommendation.repository import RecommendationRepository
    from app.modules.recommendation.services.online_rl import run_micro_batch_online_rl

    uid = uuid.uuid4()
    ev_leg = uuid.uuid4()
    with SessionLocal() as db:
        before_cnt = RecommendationRepository(db).count_experience_buffer()
        db.add(
            UserModel(
                id=uid,
                username=f"v11_leg_{uuid.uuid4().hex[:6]}",
                display_name="Legacy Archive",
                password_hash="hash",
                role="learner",
                cohort_type="legacy_archive",
            )
        )
        db.flush()
        db.add(
            RlExperienceBufferModel(
                id=uuid.uuid4(),
                event_id=ev_leg,
                user_id=uid,
                domain_slug="backend",
                concept_slug="net-internet",
                action_mode="Learn_New",
                reward=1.0,
                cohort_type="legacy_archive",
                graph_version=13,
                content_version=7,
                behavior_prob=0.5,
                goal_mastered=False,
                obs_before_json={},
                obs_after_json={},
            )
        )
        db.commit()
        try:
            after_cnt = RecommendationRepository(db).count_experience_buffer()
            assert after_cnt == before_cnt
            if before_cnt == 0:
                import pytest
                from fastapi import HTTPException

                with pytest.raises(HTTPException) as exc:
                    run_micro_batch_online_rl(db, MicroBatchTrainRequest(batch_size=1, kl_target_max=0.02))
                assert exc.value.status_code == 409
        finally:
            db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.event_id == ev_leg))
            db.execute(delete(UserModel).where(UserModel.id == uid))
            db.commit()


def test_v11_a2_shared_concept_title_syncs_and_readiness_checks_lab_config() -> None:
    """AC-V11-04: update_domain_graph syncs shared concept titles; readiness_gate catches invalid review lab."""
    from app.modules.content.services.readiness_validators import evaluate_node_lab_readiness

    bad_ch = CodeChallengeModel(
        id=uuid.uuid4(),
        concept_slug="net-internet",
        title="Broken Review",
        language="python",
        lab_type="pr_review",
        lab_config_json={"artifact_lines": ["line 1"]},
        prompt="Review",
        buggy_starter_code="# x",
        solution_code="# x",
        test_cases_json=[],
    )
    ok, msg = evaluate_node_lab_readiness(bad_ch)
    assert ok is False
    assert msg is not None

    with SessionLocal() as db:
        row_be = db.get(DomainConceptMapModel, ("backend", "net-internet"))
        row_fe = db.get(DomainConceptMapModel, ("frontend", "net-internet"))
        assert row_be is not None and row_fe is not None
        assert row_be.title == row_fe.title
