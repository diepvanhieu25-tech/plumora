"""Plumora v11.1 Stage 2 RED/GREEN tests: 5-Depth practice retake mode, abandon guard, and review lab persistence."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi.testclient import TestClient

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    CodeChallengeModel,
    SessionLocal,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.main import app


def _register_learner(client: TestClient, prefix: str) -> tuple[uuid.UUID, dict[str, str]]:
    uname = f"{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": "V11.1 Stage2 User", "password": "StrongPassword!123"},
    )
    assert res.status_code in (200, 201), res.text
    uid = uuid.UUID(str(res.json()["user"]["id"]))
    return uid, {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v11_1_depth_probe_practice_retake_preserves_completion_and_ends_cleanly() -> None:
    """AC-V11.1-06 (#11, #12): Retake after Tier 5 keeps updated_competency, guards re-entry, and abandons as practice_ended."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_retake")
        try:
            with SessionLocal() as db:
                db.add(
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="backend-system-design",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        status="active",
                    )
                )
                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug="net-internet",
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC),
                        confidence=0.9,
                        stability_s=5.0,
                        last_practiced_at=datetime.now(UTC),
                        code_practice_score=0.0,
                        effective_mastery=0.75,
                    )
                )
                db.add(
                    AssessmentSessionModel(
                        id=uuid.uuid4(),
                        user_id=uid,
                        domain_slug="backend",
                        concept_slug="net-internet",
                        session_mode="depth_probe",
                        status="completed",
                        current_depth_tier=5,
                        highest_passed_tier=5,
                        steps_completed=5,
                    )
                )
                db.commit()

            # 1. Start retake (force_restart=True)
            start_retake = client.post(
                "/api/v2/assessments/start",
                headers=headers,
                json={
                    "domain_slug": "backend",
                    "concept_slug": "net-internet",
                    "session_mode": "depth_probe",
                    "force_restart": True,
                },
            )
            assert start_retake.status_code == 201, start_retake.text
            rs = start_retake.json()
            assert rs["is_practice_retake"] is True
            assert rs["updated_competency"] is not None
            assert rs["updated_competency"]["depth_level_norm"] >= 0.75
            assert rs["updated_competency"]["highest_verified_tier"] >= 5

            # 2. Submit 2 steps during retake (so steps_completed >= 2 & updated_at > completed_tier5.updated_at)
            sess_id = rs["session_id"]
            with SessionLocal() as db:
                s_row = db.get(AssessmentSessionModel, uuid.UUID(sess_id))
                assert s_row is not None
                s_row.steps_completed = 2
                s_row.highest_passed_tier = 2
                s_row.current_depth_tier = 3
                s_row.updated_at = datetime.now(UTC)
                db.commit()

            # 3. Re-entering without force_restart MUST return already_completed=True (never drop into unfinished retake!)
            reenter = client.post(
                "/api/v2/assessments/start",
                headers=headers,
                json={
                    "domain_slug": "backend",
                    "concept_slug": "net-internet",
                    "session_mode": "depth_probe",
                    "force_restart": False,
                },
            )
            assert reenter.status_code == 201, reenter.text
            re_data = reenter.json()
            assert re_data["already_completed"] is True
            assert re_data["session_status"] == "completed"

            # 4. Restart retake again and abandon -> MUST return practice_ended, NEVER ceiling_reached
            start_retake2 = client.post(
                "/api/v2/assessments/start",
                headers=headers,
                json={
                    "domain_slug": "backend",
                    "concept_slug": "net-internet",
                    "session_mode": "depth_probe",
                    "force_restart": True,
                },
            )
            assert start_retake2.status_code == 201
            sess2_id = start_retake2.json()["session_id"]
            with SessionLocal() as db:
                s2 = db.get(AssessmentSessionModel, uuid.UUID(sess2_id))
                assert s2 is not None
                s2.steps_completed = 2
                s2.highest_passed_tier = 2
                s2.current_depth_tier = 3
                db.commit()

            ab = client.post(f"/api/v2/assessments/{sess2_id}/abandon", headers=headers)
            assert ab.status_code == 200, ab.text
            ab_data = ab.json()
            assert ab_data["session_status"] == "practice_ended"
            assert ab_data["updated_competency"]["depth_level_norm"] >= 0.75
            assert ab_data["updated_competency"]["highest_verified_tier"] >= 5
        finally:
            with SessionLocal() as db:
                db.query(AttemptRecordModel).filter(AttemptRecordModel.user_id == uid).delete()
                db.query(AssessmentSessionModel).filter(AssessmentSessionModel.user_id == uid).delete()
                db.query(UserLearningPathModel).filter(UserLearningPathModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()


def test_v11_1_incident_triage_persists_and_returns_last_passed_review() -> None:
    """AC-V11.1-07 (#15): Passing incident_triage/pr_review persists submitted selections and returns last_passed_review."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "v11_1_triage_save")
        try:
            with SessionLocal() as db:
                ch = db.query(CodeChallengeModel).filter(
                    CodeChallengeModel.lab_type == "incident_triage",
                    CodeChallengeModel.is_active.is_(True),
                ).first()
                assert ch is not None, "Seeded incident_triage lab must exist"
                c_slug = str(ch.concept_slug)
                cfg = dict(ch.lab_config_json or {})
                buggy_lines = [int(x) for x in cfg.get("buggy_lines", [1])]
                correct_causes = [str(x) for x in cfg.get("correct_causes", [])]
                ref_exp = str(
                    cfg.get("reference_explanation")
                    or "Cần xử lý triệt để điểm nghẽn kết nối và bổ sung circuit breaker, timeout hợp lý."
                )

                db.add(
                    UserNodeCompetencyModel(
                        user_id=uid,
                        concept_slug=c_slug,
                        depth_level_norm=0.75,
                        peak_depth_level_norm=0.75,
                        highest_verified_tier=5,
                        placement_cleared=True,
                        playbook_completed_at=datetime.now(UTC),
                        confidence=0.9,
                        stability_s=5.0,
                        last_practiced_at=datetime.now(UTC),
                        code_practice_score=0.0,
                        effective_mastery=0.75,
                    )
                )
                db.commit()

            sub = client.post(
                f"/api/v2/concepts/{c_slug}/engineering-lab/review-submit",
                headers=headers,
                json={
                    "submission_id": str(uuid.uuid4()),
                    "challenge_id": str(ch.id),
                    "selected_lines": buggy_lines,
                    "selected_causes": correct_causes,
                    "review_explanation": ref_exp,
                    "latency_ms": 1500,
                },
            )
            assert sub.status_code == 200, sub.text
            sub_body = sub.json()
            assert sub_body["passed"] is True

            get_ch = client.get(f"/api/v2/concepts/{c_slug}/code-challenge", headers=headers)
            assert get_ch.status_code == 200, get_ch.text
            ch_out = get_ch.json()
            assert ch_out["already_passed"] is True
            saved = ch_out.get("last_passed_review")
            assert saved is not None
            assert saved["selected_lines"] == buggy_lines
            assert saved["selected_causes"] == correct_causes
            assert saved["review_explanation"] == ref_exp
            assert saved["overall_score"] >= 0.75
        finally:
            with SessionLocal() as db:
                db.query(AttemptRecordModel).filter(AttemptRecordModel.user_id == uid).delete()
                db.query(UserNodeCompetencyModel).filter(UserNodeCompetencyModel.user_id == uid).delete()
                db.query(UserModel).filter(UserModel.id == uid).delete()
                db.commit()
