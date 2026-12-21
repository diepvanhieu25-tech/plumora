"""Behavioral & Regression Tests for Web Learn v9.0 Comprehensive Overhaul (D-60)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, cast

from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.db.models import (
    UserLearningPathModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.services.competency_helpers import _build_domain_obs_snapshot
from app.modules.assessment.services.notifications import _sync_ebbinghaus_coalesced_reminder
from app.shared.contracts.adapters import get_content_catalog_port
from tests.playbook_test_helpers import complete_playbook_passing


def _register_learner(client: TestClient, prefix: str) -> tuple[str, dict[str, str]]:
    uname = f"v9_{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": f"V9 {prefix}", "password": "StrongPass!2026"},
    )
    assert res.status_code == 201
    data = res.json()
    return str(data["user"]["id"]), {"Authorization": f"Bearer {data['access_token']}"}


def _set_active_goal(client: TestClient, headers: dict[str, str], domain_slug: str) -> dict[str, Any]:
    bp_map = {
        "backend": ("backend-api-reliability", ["sec-authn"]),
        "frontend": ("frontend-react-resilience", ["fe-dom-events"]),
        "devops": ("devops-ci-deployment", ["do-cicd"]),
        "data_engineering": ("data-pipeline-reliability", ["de-stream-events"]),
        "testing_qa": ("testing-qa-automation", ["qa-unit-mock"]),
    }
    bp_slug, targets = bp_map[domain_slug]
    res = client.put(
        f"/api/v2/domains/{domain_slug}/learning-path",
        json={
            "goal_type": "target_concept",
            "goal_blueprint_slug": bp_slug,
            "target_concept_slugs": targets,
            "weekly_minutes": 180,
        },
        headers=headers,
    )
    assert res.status_code == 200
    return cast(dict[str, Any], res.json())


def _seed_completed_concepts(db: Session, uid: uuid.UUID, slugs: list[str], depth: float = 0.75) -> None:
    for slug in slugs:
        row = db.get(UserNodeCompetencyModel, (uid, slug))
        if row is None:
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug=slug,
                    depth_level_norm=depth,
                    peak_depth_level_norm=depth,
                    highest_verified_tier=5 if depth >= 0.75 else 0,
                    depth_label="Mastery" if depth >= 1.0 else "Deep",
                    confidence=0.9,
                    stability_s=5.0,
                    playbook_completed_at=datetime.now(UTC),
                    last_practiced_at=datetime.now(UTC),
                )
            )
        else:
            row.depth_level_norm = depth
            row.peak_depth_level_norm = max(row.peak_depth_level_norm, depth)
            row.depth_label = "Mastery" if depth >= 1.0 else "Deep"
            row.playbook_completed_at = row.playbook_completed_at or datetime.now(UTC)


def test_v9_single_active_goal_locks_depth_probe_spaced_review_and_notifications() -> None:
    """Hướng A (D-60): switching active goal scopes bell notifications, Hub due reviews & spaced_review to active domain."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "goallock")
        uid = uuid.UUID(uid_str)

        _set_active_goal(client, headers, "backend")
        with SessionLocal() as db:
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug="net-internet",
                    depth_level_norm=0.75,
                    depth_label="Applied",
                    confidence=0.8,
                    stability_s=1.0,
                    playbook_completed_at=datetime.now(UTC) - timedelta(days=5),
                    last_practiced_at=datetime.now(UTC) - timedelta(days=5),
                )
            )
            db.commit()

        # Confirm overdue backend review creates a backend spaced_review notification while backend is active
        be_notifs = client.get("/api/v2/notifications", headers=headers)
        assert be_notifs.status_code == 200
        be_rev = [n for n in be_notifs.json()["notifications"] if n["category"] == "spaced_review"]
        assert len(be_rev) == 1
        assert "/domains/backend/" in (be_rev[0]["action_url"] or "")

        # Switch active goal to data_engineering (net-internet is NOT in DE; backend becomes paused)
        _set_active_goal(client, headers, "data_engineering")

        with SessionLocal() as db:
            rows = db.scalars(
                select(UserLearningPathModel).where(UserLearningPathModel.user_id == uid)
            ).all()
            by_domain = {r.domain_slug: r.status for r in rows}
            assert by_domain["backend"] == "paused"
            assert by_domain["data_engineering"] == "active"

        # 1) Starting BOTH depth_probe and spaced_review in paused 'backend' -> 409 DOMAIN_NOT_IN_ACTIVE_GOAL
        for mode in ("depth_probe", "spaced_review"):
            blocked = client.post(
                "/api/v2/assessments/start",
                json={"domain_slug": "backend", "concept_slug": "net-internet", "session_mode": mode},
                headers=headers,
            )
            assert blocked.status_code == 409
            assert blocked.json()["detail"]["error_code"] == "DOMAIN_NOT_IN_ACTIVE_GOAL"

        # 2) Notifications & Hub due_review_items must NOT surface paused 'backend' concept
        de_notifs_empty = client.get("/api/v2/notifications", headers=headers)
        assert de_notifs_empty.status_code == 200
        assert [
            n for n in de_notifs_empty.json()["notifications"] if n["category"] == "spaced_review"
        ] == []

        hub_empty = client.get("/api/v2/domains", headers=headers)
        assert hub_empty.status_code == 200
        assert hub_empty.json()["due_review_items"] == []
        assert hub_empty.json()["unique_needs_review_total"] == 0

        # 3) Shared concept inside active 'data_engineering' IS surfaced under DE and reviewable
        with SessionLocal() as db:
            _seed_completed_concepts(db, uid, ["os-basics"], depth=1.0)
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug="db-relational",
                    depth_level_norm=0.75,
                    depth_label="Deep Understanding",
                    confidence=0.85,
                    stability_s=1.0,
                    playbook_completed_at=datetime.now(UTC) - timedelta(days=5),
                    last_practiced_at=datetime.now(UTC) - timedelta(days=5),
                )
            )
            db.commit()

        de_notifs = client.get("/api/v2/notifications", headers=headers)
        assert de_notifs.status_code == 200
        de_rev = [n for n in de_notifs.json()["notifications"] if n["category"] == "spaced_review"]
        assert len(de_rev) == 1
        assert "/domains/data_engineering/concepts/db-relational/depth-probe?mode=spaced_review" == de_rev[0]["action_url"]

        hub_de = client.get("/api/v2/domains", headers=headers)
        assert hub_de.status_code == 200
        due_items = hub_de.json()["due_review_items"]
        assert len(due_items) == 1
        assert due_items[0]["domain_slug"] == "data_engineering"
        assert due_items[0]["concept_slug"] == "db-relational"

        allowed_review = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "data_engineering", "concept_slug": "db-relational", "session_mode": "spaced_review"},
            headers=headers,
        )
        assert allowed_review.status_code == 201


def test_v9_tier3_rubric_anti_spam_blocks_numeric_gibberish() -> None:
    """D-60 Item 6: submitting '1234567890' or repetitive nonsense returns 422 EXPLANATION_INVALID."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "antispam")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "frontend")
        complete_playbook_passing(client, "frontend", "fe-dom-events", headers=headers)

        # Put learner right at Tier 3 so rubric validation is hit directly
        with SessionLocal() as db:
            comp = db.get(UserNodeCompetencyModel, (uid, "fe-dom-events"))
            assert comp is not None
            comp.depth_level_norm = 0.50
            comp.depth_label = "Applied"
            db.commit()

        start = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert start.status_code == 201
        step = start.json()["step_item"]
        assert step["depth_tier"] == 3

        for bad_text in ["1234567890", "123456789012345678901234567890", "aaa aaa aaa aaa aaa aaa"]:
            res = client.post(
                f"/api/v2/assessments/{start.json()['session_id']}/submit",
                json={
                    "submission_id": str(uuid.uuid4()),
                    "question_id": step["question_id"],
                    "written_explanation": bad_text,
                    "latency_ms": 1500,
                },
                headers=headers,
            )
            assert res.status_code == 422
            assert res.json()["detail"]["error_code"] == "EXPLANATION_INVALID"


def test_v9_rl_12dim_snapshot_and_goal_path_wiring() -> None:
    """D-60 Item 4: _build_domain_obs_snapshot emits full 12-dim vectors & cross-service goal targets populate IS_GOAL_PATH."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "rl12dim")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "backend")

        with SessionLocal() as db:
            catalog = get_content_catalog_port(db)
            comp = UserNodeCompetencyModel(
                user_id=uid,
                concept_slug="net-internet",
                depth_level_norm=0.75,
                depth_label="Applied",
                confidence=0.85,
                stability_s=3.5,
                fail_streak=2,
                hint_usage_rate=0.5,
                avg_latency_ms=12000,
                code_practice_score=0.5,
                playbook_completed_at=datetime.now(UTC),
                last_practiced_at=datetime.now(UTC),
            )
            db.add(comp)
            _seed_completed_concepts(db, uid, ["os-basics"], depth=1.0)
            db.commit()

            snap = _build_domain_obs_snapshot(
                db, uid, "backend", catalog, target_concept_slug="net-internet"
            )
            nodes = snap["nodes"]
            assert len(nodes) > 0
            net_node = next(n for n in nodes if n["concept_slug"] == "net-internet")
            assert len(net_node["features"]) == 14
            assert net_node["is_goal_path"] == 1.0
            assert net_node["fail_streak_norm"] > 0.0
            assert net_node["hint_latency_friction"] > 0.0

        rec_res = client.post(
            "/api/v2/recommendations",
            json={"domain_slug": "backend"},
            headers=headers,
        )
        assert rec_res.status_code == 200
        rec = rec_res.json()
        # Cross-service IS_GOAL_PATH reflected in live recommendation observation & rationale factors
        feat_rows = rec.get("node_features_snapshot", [])
        assert len(feat_rows) >= 12
        assert feat_rows[0][7] == 1.0  # net-internet in sec-authn goal subgraph
        assert feat_rows[4][7] == 0.0  # db-transactions outside sec-authn goal subgraph
        assert feat_rows[11][7] == 0.0  # sec-api outside sec-authn goal subgraph
        assert any("mục tiêu" in f.lower() for f in rec.get("decision_factors", []))


def test_v9_interactive_pr_review_lab_and_secret_strip() -> None:
    """D-60 Item 15: GET code-challenge strips secret keys; POST review-submit grades line+cause+rubric and completes topic."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "prreview")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "backend")
        with SessionLocal() as db:
            _seed_completed_concepts(
                db,
                uid,
                ["net-internet", "os-basics", "web-http", "api-rest", "cache-redis"],
                depth=1.0,
            )
            db.commit()
        complete_playbook_passing(client, "backend", "sec-authn", headers=headers)

        with SessionLocal() as db:
            comp = db.get(UserNodeCompetencyModel, (uid, "sec-authn"))
            assert comp is not None
            comp.depth_level_norm = 0.75
            comp.highest_verified_tier = 5
            comp.depth_label = "Deep"
            db.commit()

        ch_res = client.get("/api/v2/concepts/sec-authn/code-challenge?domain_slug=backend", headers=headers)
        assert ch_res.status_code == 200
        ch = ch_res.json()
        assert ch["lab_type"] == "pr_review"
        cfg = ch["lab_config"]
        assert len(cfg.get("artifact_lines", [])) >= 8
        for secret_key in ("buggy_lines", "correct_causes", "rubric_criteria", "reference_explanation"):
            assert secret_key not in cfg

        # Passing submission for sec-authn (buggy lines [7, 8, 10], causes ["alg_none_bypass", "skip_exp_and_jti"])
        sub = client.post(
            "/api/v2/concepts/sec-authn/engineering-lab/review-submit?domain_slug=backend",
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": ch["challenge_id"],
                "selected_lines": [7, 8, 10],
                "selected_causes": ["alg_none_bypass", "skip_exp_and_jti"],
                "review_explanation": (
                    "Cần khóa cứng algorithms=['RS256'] thay vì đọc alg=none từ header chưa xác thực, "
                    "bật verify_exp=True để chặn token hết hạn và kiểm tra jti trong revoked_jtis blocklist sau logout."
                ),
                "latency_ms": 9500,
            },
            headers=headers,
        )
        assert sub.status_code == 200
        body = sub.json()
        assert body["passed"] is True
        assert body["total_score"] >= 0.75
        assert body["updated_competency"]["depth_level_norm"] == 1.0


def test_v9_single_rolling_ebbinghaus_notification_and_sandbox_telemetry() -> None:
    """D-60 Items 13 & 16: Ebbinghaus reminders coalesce into 1 active row; SQL challenge returns setup_sql & actual/expected."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "notif")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "backend")

        with SessionLocal() as db:
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug="net-internet",
                    depth_level_norm=0.75,
                    depth_label="Deep",
                    confidence=0.8,
                    stability_s=1.0,
                    last_practiced_at=datetime.now(UTC) - timedelta(days=5),
                )
            )
            db.commit()
            _sync_ebbinghaus_coalesced_reminder(db, uid)
            db.commit()

            # Add second overdue node & resync — still 1 unread ebbinghaus_active row!
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug="web-http",
                    depth_level_norm=0.75,
                    depth_label="Deep",
                    confidence=0.8,
                    stability_s=1.0,
                    last_practiced_at=datetime.now(UTC) - timedelta(days=5),
                )
            )
            db.commit()
            _sync_ebbinghaus_coalesced_reminder(db, uid)
            db.commit()

            notifs = db.scalars(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid,
                    UserNotificationModel.dedupe_key == "ebbinghaus_active",
                    UserNotificationModel.is_read.is_(False),
                )
            ).all()
            assert len(notifs) == 1
            assert "2" in notifs[0].title

        # Ensure SQL challenge exposes setup_sql and failed run reports call + expected + actual + memory_kb
        with SessionLocal() as db:
            _seed_completed_concepts(db, uid, ["os-basics"], depth=1.0)
            db.commit()
        complete_playbook_passing(client, "backend", "db-relational", headers=headers)
        with SessionLocal() as db:
            comp = db.get(UserNodeCompetencyModel, (uid, "db-relational"))
            assert comp is not None
            comp.depth_level_norm = 0.75
            db.commit()

        sql_ch = client.get("/api/v2/concepts/db-relational/code-challenge?domain_slug=backend", headers=headers)
        assert sql_ch.status_code == 200
        assert sql_ch.json()["setup_sql"]

        # Submit wrong code to fe-dom-events (code_fix Python/JS) under frontend goal
        _set_active_goal(client, headers, "frontend")
        complete_playbook_passing(client, "frontend", "fe-dom-events", headers=headers)
        with SessionLocal() as db:
            db.execute(
                update(UserNodeCompetencyModel)
                .where(
                    UserNodeCompetencyModel.user_id == uid,
                    UserNodeCompetencyModel.concept_slug == "fe-dom-events",
                )
                .values(depth_level_norm=0.75, highest_verified_tier=5)
            )
            db.commit()

        fe_ch = client.get("/api/v2/concepts/fe-dom-events/code-challenge?domain_slug=frontend", headers=headers).json()
        wrong_run = client.post(
            "/api/v2/concepts/fe-dom-events/code-sandbox/submit?domain_slug=frontend",
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": fe_ch["challenge_id"],
                "language": fe_ch["language"],
                "source_code": fe_ch["buggy_starter_code"],
                "latency_ms": 1000,
            },
            headers=headers,
        )
        assert wrong_run.status_code == 200
        wr_body = wrong_run.json()
        assert wr_body["code_score"] < 1.0
        assert wr_body["memory_kb"] > 0
        failed_pub = [t for t in wr_body["test_results"] if not t["passed"] and not t.get("is_hidden")]
        assert len(failed_pub) > 0
        assert "call" in failed_pub[0]
        assert "expected" in failed_pub[0]
        assert "actual" in failed_pub[0]


def test_v9_depth_probe_resumes_tier_progress_and_hides_uncompleted_playbook_answers() -> None:
    """Exiting after Tier 1 resumes Tier 2; exiting after Tier 3/4 resumes Tier 4; Placement 0.25 does NOT reveal Playbook explanations."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "resume")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "frontend")

        # Simulate Placement initializing depth_level_norm = 0.25 WITHOUT completing Playbook
        with SessionLocal() as db:
            db.add(
                UserNodeCompetencyModel(
                    user_id=uid,
                    concept_slug="fe-dom-events",
                    depth_level_norm=0.25,
                    peak_depth_level_norm=0.25,
                    depth_label="Surface",
                    confidence=0.6,
                    stability_s=3.0,
                    playbook_completed_at=None,
                )
            )
            db.commit()

        pb = client.get("/api/v2/domains/frontend/concepts/fe-dom-events", headers=headers)
        assert pb.status_code == 200
        mcs = (pb.json()["node"].get("diagram_dsl_json") or {}).get("micro_checks") or []
        assert len(mcs) >= 2
        assert "explanation" not in mcs[0]
        assert "correct_key" not in mcs[0]

        # Complete playbook cleanly
        complete_playbook_passing(client, "frontend", "fe-dom-events", headers=headers)

        # Look up ground-truth correct answers from DB for Tier 1 & Tier 2
        from app.db.models import DepthQuestionModel

        with SessionLocal() as db:
            qs = db.scalars(
                select(DepthQuestionModel).where(
                    DepthQuestionModel.concept_slug == "fe-dom-events",
                    DepthQuestionModel.is_active.is_(True),
                )
            ).all()
            by_id = {str(q.id): q for q in qs}

        # 1. Start session at Tier 1 -> pass Tier 1 -> exit (do NOT abandon)
        s1 = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert s1.status_code == 201
        s1_body = s1.json()
        assert s1_body["current_depth_tier"] == 1
        q1_id = s1_body["step_item"]["question_id"]

        sub1 = client.post(
            f"/api/v2/assessments/{s1_body['session_id']}/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": q1_id,
                "selected_option": by_id[q1_id].correct_option_key,
                "latency_ms": 1000,
            },
            headers=headers,
        )
        assert sub1.status_code == 200
        assert sub1.json()["next_depth_tier"] == 2

        # Re-enter Depth Probe -> MUST resume exact session at Tier 2!
        resume2 = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert resume2.status_code == 201
        assert resume2.json()["session_id"] == s1_body["session_id"]
        assert resume2.json()["current_depth_tier"] == 2

        # Pass Tier 2 & Tier 3
        q2_id = resume2.json()["step_item"]["question_id"]
        sub2 = client.post(
            f"/api/v2/assessments/{s1_body['session_id']}/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": q2_id,
                "selected_option": by_id[q2_id].correct_option_key,
                "latency_ms": 1000,
            },
            headers=headers,
        )
        assert sub2.status_code == 200
        assert sub2.json()["next_depth_tier"] == 3

        q3_id = sub2.json()["next_step_item"]["question_id"]
        with SessionLocal() as db:
            from app.db.models import GradingRubricModel

            rub3 = db.scalar(
                select(GradingRubricModel).where(GradingRubricModel.question_id == uuid.UUID(q3_id))
            )
            assert rub3 is not None
            kws = [str(kw) for c in rub3.criteria_json for kw in (c.get("required_keywords") or [])]
            ref3 = f"{rub3.reference_explanation} ({', '.join(kws)})"
        sub3 = client.post(
            f"/api/v2/assessments/{s1_body['session_id']}/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": q3_id,
                "written_explanation": f"Phân tích kỹ thuật đầy đủ: {ref3}. Cần kiểm soát luồng sự kiện và hiệu năng DOM.",
                "latency_ms": 2000,
            },
            headers=headers,
        )
        assert sub3.status_code == 200
        assert sub3.json()["next_depth_tier"] == 4

        # Abandon session while at Tier 4, then restart -> MUST start at Tier 4 (not Tier 3!)
        aban = client.post(
            f"/api/v2/assessments/{s1_body['session_id']}/abandon",
            headers=headers,
        )
        assert aban.status_code == 200

        resume4 = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert resume4.status_code == 201
        assert resume4.json()["current_depth_tier"] == 4


def test_v9_completed_guard_retry_mechanism_zpd_telemetry_and_expert_pr_review() -> None:
    """Follow-up fixes: completed guard + force_restart, 2-attempt Tier 3/spaced_review retry, ZPD telemetry, Expert PR Review CMS."""
    with TestClient(app) as client:
        from app.db.models import AssessmentSessionModel, CodeChallengeModel, GradingRubricModel
        from tests.test_v5_stage2_backoffice_and_crud_rl_safety import _login

        uid_str, headers = _register_learner(client, "followup5")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "frontend")
        complete_playbook_passing(client, "frontend", "fe-dom-events", headers=headers)

        # 1. Put learner at Tier 3 and test 2-attempt retry mechanism (1st miss stays active on SAME question)
        with SessionLocal() as db:
            comp = db.get(UserNodeCompetencyModel, (uid, "fe-dom-events"))
            assert comp is not None
            comp.depth_level_norm = 0.50
            comp.peak_depth_level_norm = 0.50
            comp.stability_s = 4.0
            comp.last_practiced_at = datetime.now(UTC) - timedelta(days=1)
            db.commit()

        dp_start = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert dp_start.status_code == 201
        sid = dp_start.json()["session_id"]
        q3_id = dp_start.json()["step_item"]["question_id"]
        assert dp_start.json()["current_depth_tier"] == 3

        wrong_sub = client.post(
            f"/api/v2/assessments/{sid}/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": q3_id,
                "written_explanation": "Tôi đoán sự kiện chỉ chạy một lần duy nhất rồi dừng lại ngay.",
                "latency_ms": 1500,
            },
            headers=headers,
        )
        assert wrong_sub.status_code == 200
        wrong_body = wrong_sub.json()
        assert wrong_body["step_passed"] is False
        assert wrong_body["session_status"] == "active"
        assert wrong_body["attempts_used_at_tier"] == 1
        assert wrong_body["next_step_item"]["question_id"] == q3_id

        # 2. Spaced Review 1st miss -> keeps session active on same question & preserves stability_s; 2nd submit closes
        with SessionLocal() as db:
            comp_sr = db.get(UserNodeCompetencyModel, (uid, "fe-dom-events"))
            assert comp_sr is not None
            comp_sr.depth_level_norm = 1.0
            comp_sr.peak_depth_level_norm = 1.0
            comp_sr.stability_s = 6.0
            db.commit()

        sr_start = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "spaced_review"},
            headers=headers,
        )
        assert sr_start.status_code == 201
        sr_sid = sr_start.json()["session_id"]
        sr_qid = sr_start.json()["step_item"]["question_id"]

        sr_miss = client.post(
            f"/api/v2/assessments/{sr_sid}/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": sr_qid,
                "written_explanation": "Giải thích chưa đầy đủ nguyên nhân kỹ thuật liên quan sự kiện.",
                "latency_ms": 1000,
            },
            headers=headers,
        )
        assert sr_miss.status_code == 200
        assert sr_miss.json()["session_status"] == "active"
        assert sr_miss.json()["attempts_used_at_tier"] == 1
        assert sr_miss.json()["next_step_item"]["question_id"] == sr_qid
        with SessionLocal() as db:
            comp_mid = db.get(UserNodeCompetencyModel, (uid, "fe-dom-events"))
            assert comp_mid is not None
            assert float(comp_mid.stability_s) == 6.0

            rub_sr = db.scalar(
                select(GradingRubricModel).where(GradingRubricModel.question_id == uuid.UUID(sr_qid))
            )
            assert rub_sr is not None
            ref_sr = str(rub_sr.reference_explanation)

        sr_pass = client.post(
            f"/api/v2/assessments/{sr_sid}/submit",
            json={
                "submission_id": str(uuid.uuid4()),
                "question_id": sr_qid,
                "written_explanation": f"Phân tích chuẩn: {ref_sr}",
                "latency_ms": 1200,
            },
            headers=headers,
        )
        assert sr_pass.status_code == 200
        assert sr_pass.json()["step_passed"] is True
        assert sr_pass.json()["session_status"] == "completed"

        # 3. ZPD feedback updates UserNodeCompetencyModel telemetry
        att_id = sr_pass.json()["attempt_id"]
        zpd_res = client.post(
            f"/api/v2/attempts/{att_id}/zpd-feedback",
            json={"zpd_feedback": "too_hard"},
            headers=headers,
        )
        assert zpd_res.status_code == 200
        with SessionLocal() as db:
            comp_after_zpd = db.get(UserNodeCompetencyModel, (uid, "fe-dom-events"))
            assert comp_after_zpd is not None
            assert float(comp_after_zpd.hint_usage_rate) >= 0.50

        # 4. Completed 5-Depth Probing guard + force_restart=True
        with SessionLocal() as db:
            db.add(
                AssessmentSessionModel(
                    user_id=uid,
                    domain_slug="frontend",
                    concept_slug="fe-dom-events",
                    session_mode="depth_probe",
                    status="completed",
                    current_depth_tier=5,
                    highest_passed_tier=5,
                    steps_completed=5,
                    state_json={},
                )
            )
            db.commit()

        guard_res = client.post(
            "/api/v2/assessments/start",
            json={"domain_slug": "frontend", "concept_slug": "fe-dom-events", "session_mode": "depth_probe"},
            headers=headers,
        )
        assert guard_res.status_code == 201
        assert guard_res.json()["already_completed"] is True
        assert guard_res.json()["step_item"] is None

        restart_res = client.post(
            "/api/v2/assessments/start",
            json={
                "domain_slug": "frontend",
                "concept_slug": "fe-dom-events",
                "session_mode": "depth_probe",
                "force_restart": True,
            },
            headers=headers,
        )
        assert restart_res.status_code == 201
        assert restart_res.json()["already_completed"] is False
        assert restart_res.json()["current_depth_tier"] == 1
        assert restart_res.json()["step_item"] is not None

        # 5. Expert CMS supports lab_type='pr_review' + lab_config dry-run & persistence (restoring seed row)
        expert_headers = _login(client, "expert", "PlumoraDemo#2026", "expert")
        before_list = client.get(
            "/api/v2/expert/concepts/sec-authn/code-challenges",
            headers=expert_headers,
        )
        assert before_list.status_code == 200
        active_orig = next(c for c in before_list.json()["challenges"] if c["is_active"])
        orig_id = uuid.UUID(str(active_orig["id"]))
        assert active_orig["lab_type"] == "pr_review"
        assert len(active_orig["lab_config"]["artifact_lines"]) >= 5

        sample_pr = {
            "title": "JWT PR Review Dry-Run Check",
            "language": "python",
            "lab_type": "pr_review",
            "lab_config": {
                "artifact_filename": "jwt_check.py",
                "pr_summary": "Check alg and exp.",
                "artifact_lines": ["def verify(t):", "    alg = 'none'", "    payload = decode(t, alg)", "    return payload"],
                "buggy_lines": [2],
                "root_cause_options": [
                    {"id": "alg_none", "label": "Hardcoded alg none"},
                    {"id": "other", "label": "Other option"},
                ],
                "correct_causes": ["alg_none"],
                "rubric_criteria": [
                    {
                        "name": "Algorithm validation",
                        "weight": 1.0,
                        "required_keywords": ["alg", "none"],
                    }
                ],
                "reference_explanation": "Cần khóa cứng thuật toán RS256, tuyệt đối không cho phép alg none.",
                "allow_code_sandbox_fallback": False,
            },
            "prompt": "Review JWT verify logic.",
            "buggy_starter_code": "",
            "solution_code": "",
            "test_cases": [],
            "timeout_ms": 2000,
            "memory_limit_mb": 128,
        }
        dr_pr = client.post("/api/v2/expert/code-challenges/dry-run", json=sample_pr, headers=expert_headers)
        assert dr_pr.status_code == 200, dr_pr.text
        assert dr_pr.json()["verified"] is True

        pub_id: uuid.UUID | None = None
        try:
            pub_res = client.post(
                "/api/v2/expert/concepts/sec-authn/code-challenges",
                json=sample_pr,
                headers=expert_headers,
            )
            assert pub_res.status_code == 201, pub_res.text
            pub_id = uuid.UUID(str(pub_res.json()["item_id"]))

            after_list = client.get(
                "/api/v2/expert/concepts/sec-authn/code-challenges",
                headers=expert_headers,
            )
            assert after_list.status_code == 200
            active_new = next(c for c in after_list.json()["challenges"] if c["is_active"])
            assert active_new["lab_type"] == "pr_review"
            assert active_new["lab_config"]["artifact_filename"] == "jwt_check.py"
        finally:
            with SessionLocal() as db:
                if pub_id is not None:
                    row = db.get(CodeChallengeModel, pub_id)
                    if row is not None:
                        db.delete(row)
                        db.flush()
                orig_row = db.get(CodeChallengeModel, orig_id)
                if orig_row is not None:
                    orig_row.is_active = True
                db.commit()


def test_v9_tier5_gate_and_unified_rubric_anti_copy_protection() -> None:
    """Mục 5 & Mục 6: Tier 4 fail-at-5 stays at 0.65 (< 0.75); copy-pasting Socratic hints fails both graders while true reference answers stay protected."""
    from unittest.mock import patch

    from app.modules.assessment.depth_state_machine import map_depth_to_competency
    from app.modules.assessment.rubric_grader import (
        DeterministicRubricGrader,
        LlmRubricGraderAdapter,
        RubricCriterion,
    )
    from app.shared.llm_gateway import LlmGatewayCallResult

    # 1. Passing Tier 4 without passing Tier 5 MUST NOT reach 0.75 or unlock DAG/Lab
    m4 = map_depth_to_competency(
        highest_passed_tier=4,
        passed_code_sandbox=False,
        rubric_score=0.85,
        has_code_challenge=True,
    )
    assert m4.depth_level_norm == 0.65
    assert m4.is_mastered_for_dag is False

    # 2. Copying Socratic hints/criteria verbatim -> 0.0 even on DeterministicRubricGrader
    criteria = [
        RubricCriterion(
            name="Mô tả 3 bước Staging -> Audit -> Atomic Swap",
            weight=0.5,
            required_keywords=["staging", "audit", "swap", "publish"],
            socratic_hint="Dữ liệu được ghi vào đâu trước khi cho người dùng cuối nhìn thấy?",
        ),
        RubricCriterion(
            name="Nêu lợi ích ngăn dữ liệu bẩn rò rỉ sang BI/ML",
            weight=0.5,
            required_keywords=["bẩn", "rò rỉ", "ngăn", "production"],
            socratic_hint="Điều gì xảy ra với Dashboard hoặc mô hình RL nếu ta ghi thẳng?",
        ),
    ]
    ref_exp = "WAP ghi vào nhánh staging, chạy kiểm tra audit tự động rồi mới hoán đổi swap sang production để ngăn dữ liệu bẩn rò rỉ."
    copied_rubric_text = (
        "Mô tả 3 bước Staging -> Audit -> Atomic Swap staging audit "
        "Dữ liệu được ghi vào đâu trước khi cho người dùng cuối nhìn thấy? "
        "Nêu lợi ích ngăn dữ liệu bẩn rò rỉ sang BI/ML"
    )
    det = DeterministicRubricGrader()
    copy_score, _, _, _ = det.grade("Prompt WAP", copied_rubric_text, criteria, ref_exp)
    assert copy_score == 0.0

    # 3. Genuine answer matching CMS reference_explanation is protected against false 0.0 from LLM
    llm = LlmRubricGraderAdapter()
    with patch(
        "app.shared.llm_gateway.SharedLlmGatewayAdapter.call_json",
        return_value=LlmGatewayCallResult(
            ok=True,
            payload={
                "rubric_score": 0.0,
                "tutor_summary": "False strict rejection",
                "criteria_results": [],
            },
            model_name="mock",
            status="llm_ok",
            latency_ms=10,
            tokens_total=50,
            error=None,
        ),
    ):
        protected_score, _, _, _ = llm.grade("Prompt WAP", ref_exp, criteria, ref_exp)
    assert protected_score >= 0.75


def test_v9_g3_remediation_lab_mode_enforcement_and_idempotency() -> None:
    """G3 P1 & P2 fixes: block review-submit on code_fix, block code-sandbox on review-only lab, enforce idempotency conflict."""
    with TestClient(app) as client:
        uid_str, headers = _register_learner(client, "g3lab")
        uid = uuid.UUID(uid_str)
        _set_active_goal(client, headers, "backend")

        with SessionLocal() as db:
            from app.db.models import DomainConceptMapModel

            backend_slugs = list(
                db.scalars(
                    select(DomainConceptMapModel.concept_slug).where(
                        DomainConceptMapModel.domain_slug == "backend"
                    )
                ).all()
            )
            _seed_completed_concepts(db, uid, backend_slugs, depth=0.75)
            db.commit()

        # 1. P1 Fix: code_fix lab (`db-relational`) rejects `/engineering-lab/review-submit` with 409
        sql_ch = client.get("/api/v2/concepts/db-relational/code-challenge?domain_slug=backend", headers=headers)
        assert sql_ch.status_code == 200
        sql_ch_id = sql_ch.json()["challenge_id"]
        bypass_try = client.post(
            "/api/v2/concepts/db-relational/engineering-lab/review-submit?domain_slug=backend",
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": sql_ch_id,
                "selected_lines": [1],
                "selected_causes": ["any"],
                "review_explanation": "Cố tình bỏ qua code sandbox với từ khóa lỗi sửa nguyên nhân kiểm tra đầy đủ.",
                "latency_ms": 1200,
            },
            headers=headers,
        )
        assert bypass_try.status_code == 409
        assert bypass_try.json()["detail"]["error_code"] == "REVIEW_LAB_NOT_SUPPORTED"

        # 2. P2 Fix: review-only lab (`sec-authn`, allow_code_sandbox_fallback=False) rejects `/code-sandbox/submit`
        auth_ch = client.get("/api/v2/concepts/sec-authn/code-challenge?domain_slug=backend", headers=headers)
        assert auth_ch.status_code == 200
        auth_ch_id = auth_ch.json()["challenge_id"]
        fallback_try = client.post(
            "/api/v2/concepts/sec-authn/code-sandbox/submit?domain_slug=backend",
            json={
                "submission_id": str(uuid.uuid4()),
                "challenge_id": auth_ch_id,
                "language": "python",
                "source_code": "def verify_bearer_token(*args, **kwargs): return {}",
                "latency_ms": 1000,
            },
            headers=headers,
        )
        assert fallback_try.status_code == 409
        assert fallback_try.json()["detail"]["error_code"] == "CODE_SANDBOX_FALLBACK_DISABLED"

        # 3. P2 Fix: reusing same submission_id across another review lab triggers 409 SUBMISSION_ID_CONFLICT
        shared_sub_id = str(uuid.uuid4())
        valid_review = client.post(
            "/api/v2/concepts/sec-authn/engineering-lab/review-submit?domain_slug=backend",
            json={
                "submission_id": shared_sub_id,
                "challenge_id": auth_ch_id,
                "selected_lines": [8, 10],
                "selected_causes": ["alg_none", "no_exp_revoked"],
                "review_explanation": "Middleware tin cậy header alg=none từ token chưa xác thực và bỏ qua verify_exp cùng blocklist revoked_jtis khi kiểm tra JWT.",
                "latency_ms": 2000,
            },
            headers=headers,
        )
        assert valid_review.status_code == 200

        sec_api_ch = client.get("/api/v2/concepts/sec-api/code-challenge?domain_slug=backend", headers=headers)
        assert sec_api_ch.status_code == 200
        conflict_review = client.post(
            "/api/v2/concepts/sec-api/engineering-lab/review-submit?domain_slug=backend",
            json={
                "submission_id": shared_sub_id,
                "challenge_id": sec_api_ch.json()["challenge_id"],
                "selected_lines": [2],
                "selected_causes": ["sqli"],
                "review_explanation": "Lặp lại submission_id trên khái niệm khác phải bị từ chối bằng mã lỗi 409.",
                "latency_ms": 1000,
            },
            headers=headers,
        )
        assert conflict_review.status_code == 409
        assert conflict_review.json()["detail"]["error_code"] == "SUBMISSION_ID_CONFLICT"
