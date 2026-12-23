"""Behavioral tests for Web Learn v6.0 End-to-End Business Logic & Playbook Overhaul."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.models import (
    CodeChallengeModel,
    DomainConceptMapModel,
    OutboxEventModel,
    UserNodeCompetencyModel,
)
from app.db.session import SessionLocal
from app.main import app


def _register_learner(client: TestClient, prefix: str) -> tuple[str, dict[str, str]]:
    uname = f"v6_{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": f"V6 {prefix}", "password": "StrongPass!2026"},
    )
    assert res.status_code == 201
    data = res.json()
    return str(data["user"]["id"]), {"Authorization": f"Bearer {data['access_token']}"}


def test_v6_discovery_and_placement_one_shot_locks() -> None:
    """Item 1: Step 1 Discovery & Domain Placement return 409 once completed or domain already progressed."""
    with TestClient(app) as client:
        _, headers = _register_learner(client, "lock1")

        start_disc = client.post("/api/v2/onboarding/discover/start", headers=headers)
        assert start_disc.status_code == 200
        questions = start_disc.json()["questions"]
        answers = [
            {
                "question_id": q["question_id"],
                "cluster_slug": q["cluster_slug"],
                "concept_slug": q["concept_slug"],
                "selected_option": "A",
            }
            for q in questions
        ]
        sub_disc = client.post(
            "/api/v2/onboarding/discover/submit",
            headers=headers,
            json={
                "interest_tracks": ["backend"],
                "experience_level": "beginner",
                "weekly_minutes": 180,
                "answers": answers,
            },
        )
        assert sub_disc.status_code == 200

        status_res = client.get("/api/v2/onboarding/discover/status", headers=headers)
        assert status_res.status_code == 200
        assert status_res.json()["completed"] is True
        assert status_res.json()["completed_at"] is not None

        repeat_disc = client.post(
            "/api/v2/onboarding/discover/submit",
            headers=headers,
            json={
                "interest_tracks": ["backend"],
                "experience_level": "beginner",
                "weekly_minutes": 180,
                "answers": answers,
            },
        )
        assert repeat_disc.status_code == 409
        assert repeat_disc.json()["detail"]["error_code"] == "DISCOVERY_ALREADY_COMPLETED"

        # Placement lock after completing placement
        p_start = client.post("/api/v2/domains/backend/placement/start", headers=headers)
        assert p_start.status_code == 201
        sess_id = p_start.json()["session_id"]
        cur_q = p_start.json()["current_question"]
        while cur_q is not None:
            ans = client.post(
                f"/api/v2/domains/backend/placement/{sess_id}/answer",
                headers=headers,
                json={
                    "submission_id": str(uuid.uuid4()),
                    "question_id": cur_q["question_id"],
                    "selected_option": "UNSURE",
                },
            )
            assert ans.status_code == 200
            if ans.json()["placement_status"] == "completed":
                break
            cur_q = ans.json()["next_question"]

        p_repeat = client.post("/api/v2/domains/backend/placement/start", headers=headers)
        assert p_repeat.status_code == 409
        assert p_repeat.json()["detail"]["error_code"] == "PLACEMENT_ALREADY_COMPLETED"

        # Placement lock when user already reached depth >= 0.25 on domain via Playbook
        _, h2 = _register_learner(client, "lock2")
        with SessionLocal() as db:
            row = db.get(DomainConceptMapModel, ("frontend", "net-internet"))
            assert row is not None
            checks = (row.diagram_dsl_json or {}).get("micro_checks") or []
        ans_payload = [
            {"question_id": mc["id"], "selected_option": mc["correct_key"]} for mc in checks
        ]
        pb_done = client.post(
            "/api/v2/domains/frontend/concepts/net-internet/playbook/complete",
            headers=h2,
            json={
                "submission_id": str(uuid.uuid4()),
                "quick_check_answers": ans_payload,
                "enforce_quick_check": bool(checks),
            },
        )
        assert pb_done.status_code == 200
        p_blocked = client.post("/api/v2/domains/frontend/placement/start", headers=h2)
        assert p_blocked.status_code == 409
        assert p_blocked.json()["detail"]["error_code"] == "PLACEMENT_ALREADY_COMPLETED"


def test_v6_active_learning_path_and_notifications_accuracy() -> None:
    """Items 2 & 3: Active goal endpoint, spaced_review deep-link, Vietnamese title, auto-clear on due==0."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "goalnotif")

        active_empty = client.get("/api/v2/learning-paths/active", headers=headers)
        assert active_empty.status_code == 200
        assert active_empty.json() == {
            "has_active_goal": False,
            "active_path": None,
            "se_placement_completed": False,
        }

        put_res = client.put(
            "/api/v2/domains/backend/learning-path",
            headers=headers,
            json={
                "goal_type": "target_concept",
                "goal_blueprint_slug": "backend-api-architect",
                "target_concept_slugs": ["sec-api", "cache-redis"],
                "weekly_minutes": 240,
            },
        )
        assert put_res.status_code == 200

        active_set = client.get("/api/v2/learning-paths/active", headers=headers)
        assert active_set.status_code == 200
        body = active_set.json()
        assert body["has_active_goal"] is True
        assert body["active_path"]["domain_slug"] == "backend"
        assert body["active_path"]["goal_blueprint_slug"] == "backend-api-architect"

        # Seed a due Ebbinghaus review and verify notification deep-link + auto-clear when due==0
        with SessionLocal() as db:
            db.add(
                UserNodeCompetencyModel(
                    user_id=uuid.UUID(uid),
                    concept_slug="net-internet",
                    depth_level_norm=0.75,
                    peak_depth_level_norm=0.75,
                    effective_mastery=0.35,
                    uncertainty=0.15,
                    depth_label="Deep Understanding",
                    confidence=0.85,
                    stability_s=1.0,
                    last_practiced_at=datetime.now(UTC) - timedelta(days=6),
                    playbook_completed_at=datetime.now(UTC) - timedelta(days=6),
                    updated_at=datetime.now(UTC),
                )
            )
            db.commit()

        notifs_due = client.get("/api/v2/notifications", headers=headers)
        assert notifs_due.status_code == 200
        review_items = [n for n in notifs_due.json()["notifications"] if n["category"] == "spaced_review"]
        assert len(review_items) >= 1
        assert "?mode=spaced_review" in (review_items[0]["action_url"] or "")

        # Refresh review so due==0 and verify unread spaced_review auto-clears
        with SessionLocal() as db:
            comp = db.scalars(
                select(UserNodeCompetencyModel).where(
                    UserNodeCompetencyModel.user_id == uuid.UUID(uid),
                    UserNodeCompetencyModel.concept_slug == "net-internet",
                )
            ).first()
            assert comp is not None
            comp.last_practiced_at = datetime.now(UTC)
            db.commit()

        notifs_clear = client.get("/api/v2/notifications", headers=headers)
        assert notifs_clear.status_code == 200
        unread_review = [
            n
            for n in notifs_clear.json()["notifications"]
            if n["category"] == "spaced_review" and not n["is_read"]
        ]
        assert unread_review == []


def test_v6_quick_check_no_answer_leak_guidance_and_mastered_reentry() -> None:
    """Items 4, 5 & 6: Strip answers pre-complete, 422 guidance/cooldown, mastered re-entry safety, last_passed_code."""
    with TestClient(app) as client:
        uid, headers = _register_learner(client, "quickreentry")

        # Learner GET before completion must NOT expose correct_key/correct_option/explanation
        pb_get = client.get("/api/v2/domains/backend/concepts/net-internet", headers=headers)
        assert pb_get.status_code == 200
        checks_client = pb_get.json()["node"]["diagram_dsl_json"]["micro_checks"]
        assert len(checks_client) >= 2
        for mc in checks_client:
            assert "correct_key" not in mc
            assert "correct_option" not in mc
            assert "explanation" not in mc

        with SessionLocal() as db:
            row = db.get(DomainConceptMapModel, ("backend", "net-internet"))
            assert row is not None
            real_checks = (row.diagram_dsl_json or {}).get("micro_checks") or []

        # Wrong answers trigger 422 with review_sections + retry_after_seconds=20 (no answers leaked)
        wrong_ans = [
            {
                "question_id": mc["id"],
                "selected_option": "B" if mc["correct_key"] != "B" else "C",
            }
            for mc in real_checks
        ]
        fail_res = client.post(
            "/api/v2/domains/backend/concepts/net-internet/playbook/complete",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "quick_check_answers": wrong_ans,
                "enforce_quick_check": True,
            },
        )
        assert fail_res.status_code == 422
        detail = fail_res.json()["detail"]
        assert detail["error_code"] == "QUICK_CHECK_NOT_PASSED"
        assert detail["retry_after_seconds"] == 20
        assert len(detail["review_sections"]) >= 1

        # Correct answers succeed with explanations
        ok_ans = [
            {"question_id": mc["id"], "selected_option": mc["correct_key"]} for mc in real_checks
        ]
        pass_res = client.post(
            "/api/v2/domains/backend/concepts/net-internet/playbook/complete",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "quick_check_answers": ok_ans,
                "enforce_quick_check": True,
            },
        )
        assert pass_res.status_code == 200
        assert len(pass_res.json()["quick_check_explanations"]) >= 2

        # Advance to Deep Understanding (0.75) then pass Code Sandbox cleanly -> saves last_passed_code + unlocks children
        with SessionLocal() as db:
            comp = db.scalars(
                select(UserNodeCompetencyModel).where(
                    UserNodeCompetencyModel.user_id == uuid.UUID(uid),
                    UserNodeCompetencyModel.concept_slug == "net-internet",
                )
            ).first()
            assert comp is not None
            comp.depth_level_norm = 0.75
            comp.peak_depth_level_norm = 0.75
            comp.highest_verified_tier = 5
            comp.depth_label = "Deep Understanding"
            db.commit()

            challenge = db.scalars(
                select(CodeChallengeModel).where(
                    CodeChallengeModel.concept_slug == "net-internet",
                    CodeChallengeModel.is_active.is_(True),
                )
            ).first()
            assert challenge is not None

        lab_sub = client.post(
            "/api/v2/concepts/net-internet/code-sandbox/submit?domain_slug=backend",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": str(challenge.id),
                "language": challenge.language,
                "source_code": challenge.solution_code,
            },
        )
        assert lab_sub.status_code == 200
        lab_body = lab_sub.json()
        assert lab_body["code_score"] >= 1.0
        assert lab_body["concept_completed_now"] is True
        assert any(u["slug"] == "web-http" for u in lab_body["unlocked_concepts"])

        # Re-fetch Code Challenge shows already_passed=True + last_passed_code
        ch_after = client.get(
            "/api/v2/concepts/net-internet/code-challenge?domain_slug=backend",
            headers=headers,
        )
        assert ch_after.status_code == 200
        assert ch_after.json()["already_passed"] is True
        assert ch_after.json()["last_passed_code"] == challenge.solution_code
        assert ch_after.json()["passed_at"] is not None

        # Mastered re-entry in Depth Probe must NOT penalize mastery/fail_streak or emit RL outbox event
        with SessionLocal() as db:
            outbox_before = sum(
                1
                for e in db.scalars(
                    select(OutboxEventModel).where(
                        OutboxEventModel.event_type == "CompetencyUpdatedEvent"
                    )
                )
                if str((e.payload_json or {}).get("user_id")) == uid
            )

        dp_guard = client.post(
            "/api/v2/assessments/start",
            headers=headers,
            json={
                "domain_slug": "backend",
                "concept_slug": "net-internet",
                "session_mode": "depth_probe",
            },
        )
        assert dp_guard.status_code == 201
        assert dp_guard.json()["already_completed"] is True

        dp_start = client.post(
            "/api/v2/assessments/start",
            headers=headers,
            json={
                "domain_slug": "backend",
                "concept_slug": "net-internet",
                "session_mode": "depth_probe",
                "force_restart": True,
            },
        )
        assert dp_start.status_code == 201
        step_q = dp_start.json()["step_item"]
        dp_sub = client.post(
            f"/api/v2/assessments/{dp_start.json()['session_id']}/submit",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": step_q["question_id"],
                "selected_option": "UNSURE" if step_q["task_type"] == "mcq" else None,
                "written_explanation": "Tôi không chắc chắn về phần này."
                if step_q["task_type"] != "mcq"
                else None,
            },
        )
        assert dp_sub.status_code == 200
        assert dp_sub.json()["updated_competency"]["depth_level_norm"] == 1.0

        with SessionLocal() as db:
            comp_after = db.scalars(
                select(UserNodeCompetencyModel).where(
                    UserNodeCompetencyModel.user_id == uuid.UUID(uid),
                    UserNodeCompetencyModel.concept_slug == "net-internet",
                )
            ).first()
            assert comp_after is not None
            assert comp_after.depth_level_norm == 1.0
            assert comp_after.fail_streak == 0
            outbox_after = sum(
                1
                for e in db.scalars(
                    select(OutboxEventModel).where(
                        OutboxEventModel.event_type == "CompetencyUpdatedEvent"
                    )
                )
                if str((e.payload_json or {}).get("user_id")) == uid
            )
            assert outbox_after == outbox_before
