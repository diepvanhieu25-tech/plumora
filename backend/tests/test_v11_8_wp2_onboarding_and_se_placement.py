"""Tests for Plumora v11.8 WP-2: Holland RIASEC Discovery & se_adaptive Core Spine Placement (AC-V11.8-06..07)."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.modules.auth.models import UserModel
from app.modules.auth.security import create_access_token, hash_password


def _make_learner_headers(prefix: str) -> tuple[uuid.UUID, dict[str, str]]:
    username = f"{prefix}_{uuid.uuid4().hex[:8]}"
    with SessionLocal() as db:
        u = UserModel(
            username=username,
            display_name=username,
            password_hash=hash_password("TestPass#2026"),
            role="learner",
            cohort_type="standard",
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        token = create_access_token(u.id, u.username, role=u.role)
        return u.id, {"Authorization": f"Bearer {token}"}


def _cleanup_user(user_id: uuid.UUID) -> None:
    from sqlalchemy import delete

    from app.db.models import (
        AssessmentSessionModel,
        AttemptRecordModel,
        LearnerDiscoveryProfileModel,
        UserLearningPathModel,
        UserNodeCompetencyModel,
    )

    with SessionLocal() as db:
        db.execute(delete(AttemptRecordModel).where(AttemptRecordModel.user_id == user_id))
        db.execute(delete(AssessmentSessionModel).where(AssessmentSessionModel.user_id == user_id))
        db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id))
        db.execute(delete(UserLearningPathModel).where(UserLearningPathModel.user_id == user_id))
        db.execute(delete(LearnerDiscoveryProfileModel).where(LearnerDiscoveryProfileModel.user_id == user_id))
        db.execute(delete(UserModel).where(UserModel.id == user_id))
        db.commit()


def test_wp2_riasec_neutral_beginner_prioritizes_fresher_se_core() -> None:
    """AC-V11.8-06: Neutral beginner scoring 0/10 gets fresher-se-core ranked #1, not random DevOps."""
    uid, headers = _make_learner_headers("wp2_neu")
    try:
        with TestClient(app) as client:
            start = client.post("/api/v2/onboarding/discover/start", headers=headers)
            assert start.status_code == 200
            qs = start.json()["questions"]
            assert len(qs) == 5
            answers = [
                {
                    "question_id": q["question_id"],
                    "cluster_slug": q["cluster_slug"],
                    "concept_slug": q["concept_slug"],
                    "selected_option": "UNSURE",
                }
                for q in qs
            ]
            sub = client.post(
                "/api/v2/onboarding/discover/submit",
                headers=headers,
                json={
                    "interest_tracks": ["unsure_core"],
                    "riasec_scores": {
                        "ui_craft": 1,
                        "backend_logic": 1,
                        "data_pipeline": 0,
                        "infra_ops": 0,
                        "quality_reliability": 1,
                    },
                    "challenge_readiness": "steady",
                    "experience_level": "beginner",
                    "weekly_minutes": 180,
                    "answers": answers,
                },
            )
            assert sub.status_code == 200, sub.text
            data = sub.json()
            assert data["recommended_blueprints"][0]["slug"] == "fresher-se-core"
            assert data["recommended_blueprints"][0]["challenge_track"] is False
    finally:
        _cleanup_user(uid)


def test_wp2_riasec_persistent_beginner_can_still_get_challenge_track_devops() -> None:
    """AC-V11.8-06: Beginner with high infra_ops affinity + deep_dive sees DevOps flagged as challenge_track."""
    uid, headers = _make_learner_headers("wp2_chal")
    try:
        with TestClient(app) as client:
            start = client.post("/api/v2/onboarding/discover/start", headers=headers)
            assert start.status_code == 200
            qs = start.json()["questions"]
            assert len(qs) == 5
            answers = [
                {
                    "question_id": q["question_id"],
                    "cluster_slug": q["cluster_slug"],
                    "concept_slug": q["concept_slug"],
                    "selected_option": "UNSURE",
                }
                for q in qs
            ]
            sub = client.post(
                "/api/v2/onboarding/discover/submit",
                headers=headers,
                json={
                    "interest_tracks": ["devops"],
                    "riasec_scores": {
                        "ui_craft": 0,
                        "backend_logic": 0,
                        "data_pipeline": 0,
                        "infra_ops": 2,
                        "quality_reliability": 0,
                    },
                    "challenge_readiness": "deep_dive",
                    "experience_level": "beginner",
                    "weekly_minutes": 420,
                    "answers": answers,
                },
            )
            assert sub.status_code == 200, sub.text
            ranked = sub.json()["all_blueprints_ranked"]
            devops_bp = next(bp for bp in ranked if bp["slug"] == "devops-cloud-sre")
            assert devops_bp["challenge_track"] is True
            assert devops_bp["guardrail_note"] is not None
            assert "Thử thách" in devops_bp["guardrail_note"]
    finally:
        _cleanup_user(uid)


def test_wp2_se_adaptive_core_spine_placement_and_skip() -> None:
    """AC-V11.8-07: se_adaptive supports placement start on Core Spine and persistent /placement/skip."""
    uid, headers = _make_learner_headers("wp2_sepl")
    core_slugs = {
        "net-internet",
        "os-basics",
        "web-http",
        "db-relational",
        "docker-containers",
        "api-rest",
    }
    try:
        with TestClient(app) as client:
            start = client.post("/api/v2/domains/se_adaptive/placement/start", headers=headers)
            assert start.status_code == 201, start.text
            q = start.json()["current_question"]
            assert q["concept_slug"] in core_slugs

            active_before = client.get("/api/v2/learning-paths/active", headers=headers)
            assert active_before.status_code == 200
            assert active_before.json()["se_placement_completed"] is False

            skipped = client.post("/api/v2/domains/se_adaptive/placement/skip", headers=headers)
            assert skipped.status_code == 200, skipped.text
            assert skipped.json()["status"] == "skipped"
            assert skipped.json()["placement_completed"] is True

            active_after = client.get("/api/v2/learning-paths/active", headers=headers)
            assert active_after.status_code == 200
            assert active_after.json()["se_placement_completed"] is True
    finally:
        _cleanup_user(uid)


def test_wp2_adaptive_beginner_zero_quiz_fast_path_and_no_riasec_jargon() -> None:
    """Adaptive single-flow Discovery: beginner skips technical quiz (answers=[]) cleanly."""
    uid1, h1 = _make_learner_headers("wp2_beg_n")
    uid2, h2 = _make_learner_headers("wp2_beg_c")
    try:
        with TestClient(app) as client:
            neutral = client.post(
                "/api/v2/onboarding/discover/submit",
                headers=h1,
                json={
                    "interest_tracks": ["unsure_core"],
                    "riasec_scores": {},
                    "challenge_readiness": "steady",
                    "experience_level": "beginner",
                    "weekly_minutes": 120,
                    "answers": [],
                },
            )
            assert neutral.status_code == 200, neutral.text
            ndata = neutral.json()
            assert ndata["answered_count"] == 0
            assert ndata["recommended_blueprints"][0]["slug"] == "fresher-se-core"

            challenge = client.post(
                "/api/v2/onboarding/discover/submit",
                headers=h2,
                json={
                    "interest_tracks": ["devops"],
                    "riasec_scores": {"infra_ops": 2},
                    "challenge_readiness": "deep_dive",
                    "experience_level": "beginner",
                    "weekly_minutes": 420,
                    "answers": [],
                },
            )
            assert challenge.status_code == 200, challenge.text
            ranked = challenge.json()["all_blueprints_ranked"]
            devops_bp = next(bp for bp in ranked if bp["slug"] == "devops-cloud-sre")
            assert devops_bp["challenge_track"] is True
            for bp in ranked:
                combined = " ".join(bp.get("reasons") or []) + " " + (bp.get("guardrail_note") or "")
                assert "RIASEC" not in combined.upper()
    finally:
        _cleanup_user(uid1)
        _cleanup_user(uid2)


def test_wp2_discovery_dedupes_question_ids_and_ignores_spoofed_cluster() -> None:
    """Server-side grading deduplicates question_id and ignores client-supplied cluster_slug."""
    uid, headers = _make_learner_headers("wp2_dedup")
    try:
        with TestClient(app) as client:
            qs = client.post("/api/v2/onboarding/discover/start", headers=headers).json()["questions"]
            first = qs[0]
            spoofed_answers = [
                {
                    "question_id": first["question_id"],
                    "cluster_slug": "devops" if first["cluster_slug"] != "devops" else "frontend",
                    "concept_slug": "fake-concept",
                    "selected_option": "A",
                },
                {
                    "question_id": first["question_id"],
                    "cluster_slug": "data_engineering",
                    "concept_slug": "fake-concept",
                    "selected_option": "A",
                },
            ]
            sub = client.post(
                "/api/v2/onboarding/discover/submit",
                headers=headers,
                json={
                    "interest_tracks": ["unsure_core"],
                    "riasec_scores": {},
                    "challenge_readiness": "balanced",
                    "experience_level": "fresher",
                    "weekly_minutes": 240,
                    "answers": spoofed_answers,
                },
            )
            assert sub.status_code == 200, sub.text
            assert sub.json()["answered_count"] == 1
    finally:
        _cleanup_user(uid)
