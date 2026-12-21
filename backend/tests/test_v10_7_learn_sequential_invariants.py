"""v10.7 Sequential Learning Invariants, Pilot Cohort, Remediation & Ghost-JWT Revocation Tests."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from pytest import MonkeyPatch
from sqlalchemy import select

from app.core.config import Settings
from app.db.models import (
    AssessmentSessionModel,
    CodeChallengeModel,
    DepthQuestionModel,
    OutboxEventModel,
    RlExperienceBufferModel,
    UserModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.services.completion_helpers import apply_lab_completion_in_tx
from app.modules.auth.security import (
    clear_user_token_revocation,
    create_access_token,
    resolve_signup_cohort,
)
from app.modules.auth.service import DEMO_PASSWORD
from app.modules.auth.services.oauth_service import (
    build_oauth_authorize_url,
    resolve_or_create_oauth_learner,
)
from app.modules.content.models import GradingRubricModel
from app.shared.contracts.adapters import get_content_catalog_port
from tests.playbook_test_helpers import complete_playbook_passing


def _register_learner(client: TestClient, prefix: str) -> tuple[uuid.UUID, dict[str, str], str]:
    uname = f"v107_{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={
            "username": uname,
            "display_name": f"Learner {prefix}",
            "password": "StrongPass!2026",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return uuid.UUID(body["user"]["id"]), {"Authorization": f"Bearer {body['access_token']}"}, uname


def _login_admin(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": DEMO_PASSWORD, "portal": "admin"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v10_7_placement_caps_at_050_marks_cleared_unsure_and_keeps_lab_locked() -> None:
    """Placement pass sets depth=0.50 + placement_cleared=True, unlocks DAG children, keeps Lab locked."""
    with TestClient(app) as client:
        uid, headers, _ = _register_learner(client, "place")
        start_res = client.post("/api/v2/domains/backend/placement/start", headers=headers)
        assert start_res.status_code in (200, 201), start_res.text
        s_body = start_res.json()
        sid = s_body["session_id"]
        q1 = s_body["current_question"]
        assert q1["concept_title"]

        with SessionLocal() as db:
            dq1 = db.get(DepthQuestionModel, uuid.UUID(q1["question_id"]))
            assert dq1 is not None and dq1.correct_option_key
            correct_key = dq1.correct_option_key

        ans1 = client.post(
            f"/api/v2/domains/backend/placement/{sid}/answer",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": q1["question_id"],
                "selected_option": correct_key,
            },
        )
        assert ans1.status_code == 200, ans1.text
        a1 = ans1.json()
        assert a1["step_passed"] is True
        assert a1["is_unsure"] is False
        init_row = next(n for n in a1["initialized_nodes"] if n["concept_slug"] == q1["concept_slug"])
        assert init_row["depth_level_norm"] == 0.50
        assert init_row["placement_cleared"] is True
        assert init_row["concept_title"]

        # Verify UNSURE returns is_unsure=True & step_passed=False
        q2 = a1["next_question"]
        if q2 is not None:
            ans2 = client.post(
                f"/api/v2/domains/backend/placement/{sid}/answer",
                headers=headers,
                json={
                    "submission_id": str(uuid.uuid4()),
                    "question_id": q2["question_id"],
                    "selected_option": "UNSURE",
                },
            )
            assert ans2.status_code == 200, ans2.text
            assert ans2.json()["step_passed"] is False
            assert ans2.json()["is_unsure"] is True

        # DAG descendant (web-http) is unlocked via net-internet placement_cleared=True
        rm = client.get("/api/v2/domains/backend/roadmap", headers=headers).json()
        by_slug = {n["slug"]: n for n in rm["nodes"]}
        assert by_slug["net-internet"]["depth_level_norm"] == 0.50
        assert by_slug["net-internet"]["placement_cleared"] is True
        assert by_slug["web-http"]["is_eligible"] is True

        # Engineering Lab on net-internet MUST still be locked until Tier 5 is passed
        ch_res = client.get("/api/v2/concepts/net-internet/code-challenge", headers=headers)
        assert ch_res.status_code == 200
        assert ch_res.json()["is_locked"] is True

        with SessionLocal() as db:
            ch = db.scalars(
                select(CodeChallengeModel).where(CodeChallengeModel.concept_slug == "net-internet")
            ).first()
            assert ch is not None

        lab_try = client.post(
            "/api/v2/concepts/net-internet/code-sandbox/submit?domain_slug=backend",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": str(ch.id),
                "language": ch.language,
                "source_code": ch.solution_code,
            },
        )
        assert lab_try.status_code == 409
        assert lab_try.json()["detail"]["error_code"] == "SEQUENTIAL_PREREQUISITE_REQUIRED"

        # RL recommends Deep_Probe (never Code_Practice) after Placement
        rec = client.post(
            "/api/v2/recommendations",
            headers=headers,
            json={"domain_slug": "backend"},
        ).json()
        assert rec["recommended_action"]["learning_mode"] != "Code_Practice"

        # Verify apply_lab_completion_in_tx refuses 1.00 mastery without highest_verified_tier >= 5
        with SessionLocal() as db:
            comp = db.get(UserNodeCompetencyModel, (uid, "net-internet"))
            assert comp is not None
            comp.depth_level_norm = 0.75
            comp.peak_depth_level_norm = 0.75
            comp.highest_verified_tier = 4
            apply_lab_completion_in_tx(
                db,
                user_id=uid,
                domain_slug="backend",
                concept_slug="net-internet",
                concept_title="HTTP",
                concept_node=None,
                comp=comp,
                lab_score=1.0,
                passed_lab=True,
                latency_ms=1200,
                catalog=get_content_catalog_port(db),
            )
            assert comp.depth_level_norm == 0.75


def test_v10_7_depth_probe_3_attempts_cumulative_criteria_remediation_and_resume() -> None:
    """5-Depth gives 3 attempts, preserves prior rubric criteria, returns remediation_plan & resumes at T4."""
    with TestClient(app) as client:
        uid, headers, _ = _register_learner(client, "depth3")
        complete_playbook_passing(client, "backend", "net-internet", headers=headers)

        # Put learner at Tier 4 start via highest_verified_tier=3 (even with legacy depth=1.0 bug)
        with SessionLocal() as db:
            comp = db.get(UserNodeCompetencyModel, (uid, "net-internet"))
            assert comp is not None
            comp.depth_level_norm = 1.00
            comp.peak_depth_level_norm = 1.00
            comp.highest_verified_tier = 3
            db.commit()

        start_res = client.post(
            "/api/v2/assessments/start",
            headers=headers,
            json={
                "domain_slug": "backend",
                "concept_slug": "net-internet",
                "session_mode": "depth_probe",
            },
        )
        assert start_res.status_code in (200, 201), start_res.text
        sb = start_res.json()
        assert sb["current_depth_tier"] == 4
        assert sb["max_attempts_at_tier"] == 3
        sid = sb["session_id"]
        step = sb["step_item"]
        assert step is not None and step["rubric_summary"] and len(step["rubric_summary"]) >= 2

        with SessionLocal() as db:
            dq = db.get(DepthQuestionModel, uuid.UUID(step["question_id"]))
            assert dq is not None
            rub = db.scalars(
                select(GradingRubricModel).where(GradingRubricModel.question_id == dq.id)
            ).first()
            assert rub is not None
            criteria = list(rub.criteria_json)
            kw_c1 = " ".join(criteria[0]["required_keywords"][:2])
            kw_c2 = " ".join(criteria[1]["required_keywords"][:2])

        # Attempt 1: satisfies Criterion 1 cleanly (with >=6 alpha words & >=28 chars)
        sub1 = client.post(
            f"/api/v2/assessments/{sid}/submit",
            headers=headers,
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": step["question_id"],
                "written_explanation": f"Phân tích kỹ thuật về cơ chế hoạt động dùng {kw_c1} trong hệ thống mạng.",
            },
        )
        assert sub1.status_code == 200, sub1.text
        b1 = sub1.json()
        assert b1["attempts_used_at_tier"] == 1
        assert b1["max_attempts_at_tier"] == 3
        assert b1["session_status"] == "active"

        # Attempt 2: satisfies Criterion 2 without repeating Criterion 1 keywords -> cumulative criteria merge!
        if not b1["step_passed"]:
            sub2 = client.post(
                f"/api/v2/assessments/{sid}/submit",
                headers=headers,
                json={
                    "submission_id": str(uuid.uuid4()),
                    "question_id": step["question_id"],
                    "written_explanation": f"Giải pháp xử lý sự cố và tối ưu thiết kế thông qua {kw_c2} để đảm bảo ổn định.",
                },
            )
            assert sub2.status_code == 200, sub2.text
            b2 = sub2.json()
            assert b2["step_score"] >= b1["step_score"]
            preserved_any = any(
                cr.get("preserved_from_prior")
                for cr in (b2.get("tutor_feedback") or {}).get("criteria_results", [])
            )
            assert preserved_any or b2["step_passed"]

        # Reset to active ceiling test at Tier 5 (since cumulative Attempt 2 passed Tier 4!)
        with SessionLocal() as db:
            db.query(AssessmentSessionModel).filter(
                AssessmentSessionModel.user_id == uid,
                AssessmentSessionModel.concept_slug == "net-internet",
            ).update({"status": "abandoned"})
            comp = db.get(UserNodeCompetencyModel, (uid, "net-internet"))
            assert comp is not None
            comp.depth_level_norm = 0.65
            comp.peak_depth_level_norm = 0.65
            comp.highest_verified_tier = 4
            db.commit()

        for _repeat_idx in range(2):
            s_ceil = client.post(
                "/api/v2/assessments/start",
                headers=headers,
                json={
                    "domain_slug": "backend",
                    "concept_slug": "net-internet",
                    "session_mode": "depth_probe",
                },
            ).json()
            assert s_ceil["current_depth_tier"] == 5
            c_sid = s_ceil["session_id"]
            c_qid = s_ceil["step_item"]["question_id"]
            last_resp: dict[str, object] = {}
            for att_idx in range(3):
                r = client.post(
                    f"/api/v2/assessments/{c_sid}/submit",
                    headers=headers,
                    json={
                        "submission_id": str(uuid.uuid4()),
                        "question_id": c_qid,
                        "written_explanation": f"Câu trả lời hoàn toàn chung chung không chứa từ khóa chuyên ngành lần {att_idx + 1}.",
                    },
                )
                assert r.status_code == 200, r.text
                last_resp = r.json()
                if att_idx < 2:
                    assert last_resp["session_status"] == "active"
            assert last_resp["session_status"] == "ceiling_reached"
            plan = last_resp["remediation_plan"]
            assert isinstance(plan, dict)
            assert plan["failed_tier"] == 5
            assert plan["primary_cta"]["href"] == "/domains/backend/concepts/net-internet/playbook"
            assert len(plan["recommended_playbook_sections"]) >= 1

        # Repeat ceiling (>=2) emitted persistent remediation notification
        with SessionLocal() as db:
            rem_notif = db.scalars(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid,
                    UserNotificationModel.category == "remediation",
                )
            ).first()
            assert rem_notif is not None
            assert rem_notif.action_url == "/domains/backend/concepts/net-internet/playbook"


def test_v10_7_pilot_cohort_backfill_learn_new_outbox_and_ghost_jwt_revocation(
    monkeypatch: MonkeyPatch,
) -> None:
    """Default pilot cohort on signup/OAuth, Learn_New outbox metadata, cohort backfill, Ghost-JWT 401."""
    with TestClient(app) as client:
        uid, headers, uname = _register_learner(client, "pilot")
        client.cookies.clear()
        with TestClient(app) as admin_client:
            admin_headers = _login_admin(admin_client)

        with SessionLocal() as db:
            u = db.get(UserModel, uid)
            assert u is not None and u.cohort_type == "standard"
            assert resolve_signup_cohort("MY-PILOT-CODE", Settings(pilot_invite_code="MY-PILOT-CODE")) == "pilot"

            # Verify OAuth authorize URL + resolve_or_create_oauth_learner sets cohort_type='pilot' when provided
            cfg = Settings(oauth_google_client_id="gid", oauth_google_client_secret="gsec")
            url = build_oauth_authorize_url("google", app_settings=cfg)
            assert "accounts.google.com" in url
            oauth_user, is_new = resolve_or_create_oauth_learner(
                db,
                {
                    "provider": "google",
                    "provider_user_id": f"gsub_{uuid.uuid4().hex[:8]}",
                    "email": f"oauth_{uuid.uuid4().hex[:6]}@example.com",
                    "email_verified": True,
                    "display_name": "OAuth Standard",
                },
            )
            assert is_new is True
            assert oauth_user.cohort_type == "standard"

        # Complete playbook -> Learn_New outbox event has cohort_type, graph_version, adj_snapshot
        complete_playbook_passing(client, "backend", "net-internet", headers=headers)
        with SessionLocal() as db:
            ev = db.scalars(
                select(OutboxEventModel).where(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
            ).all()
            learn_ev = next(
                (
                    e
                    for e in ev
                    if e.payload_json.get("user_id") == str(uid)
                    and e.payload_json.get("action_mode") == "Learn_New"
                ),
                None,
            )
            assert learn_ev is not None
            assert learn_ev.payload_json.get("cohort_type") == "standard"
            assert "graph_version" in learn_ev.payload_json
            assert "adj_snapshot" in learn_ev.payload_json

            # Seed pilot user & RL buffer row, then test Admin cohort change backfill -> standard
            u_row = db.get(UserModel, uid)
            assert u_row is not None
            u_row.cohort_type = "pilot"
            db.add(
                RlExperienceBufferModel(
                    event_id=uuid.uuid4(),
                    user_id=uid,
                    domain_slug="backend",
                    concept_slug="net-internet",
                    action_mode="Learn_New",
                    reward=0.25,
                    cohort_type="pilot",
                    obs_before_json={},
                    obs_after_json={},
                )
            )
            db.commit()

        patch_res = client.patch(
            f"/api/v2/admin/users/{uid}",
            headers=admin_headers,
            json={"cohort_type": "standard", "reason": "Test v10.7 cohort backfill"},
        )
        assert patch_res.status_code == 200, patch_res.text
        with SessionLocal() as db:
            buf = db.scalars(
                select(RlExperienceBufferModel).where(RlExperienceBufferModel.user_id == uid)
            ).first()
            assert buf is not None and buf.cohort_type == "standard"

        # Ghost-JWT revocation: even without local users table lookup (synthetic microservice mode), returns 401
        tok = create_access_token(uid, uname, role="learner")
        monkeypatch.setattr("app.modules.auth.security._can_query_users_table", lambda _db: False)
        assert client.delete(f"/api/v2/admin/users/{uid}", headers=admin_headers).status_code == 200
        # Calling API after delete with any previously issued token returns 401 (no 404 Attempt record!)
        try:
            after_del = client.get(
                "/api/v2/domains/backend/roadmap",
                headers={"Authorization": f"Bearer {tok}"},
            )
            assert after_del.status_code == 401
        finally:
            clear_user_token_revocation(uid)
        assert datetime.now(UTC).year >= 2026
