"""Plumora v11.2 (D-75) Stage 0 RED/GREEN verification tests for hardening, Back-Office parity & cleanup."""

from __future__ import annotations

import os
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.db.models import (
    AttemptRecordModel,
    DomainModel,
    RlExperienceBufferModel,
    SessionLocal,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.main import app
from app.modules.auth.security import (
    create_access_token,
    create_internal_service_token,
    hash_password,
)
from app.modules.recommendation.admin_schemas import PolicyInspectRequest
from app.modules.recommendation.admin_service import (
    get_online_rl_buffer_summary,
    get_online_rl_status,
    inspect_policy_for_admin,
)
from app.modules.recommendation.service_v2 import recommend_gnn_ppo_v2
from app.modules.recommendation.services.backoffice_notifications import (
    _infer_cms_target_tab,
    sync_and_list_backoffice_notifications,
)
from app.modules.recommendation.services.rl_diagnostics import get_admin_rl_analytics_v5
from app.modules.recommendation.services.rl_metrics_helpers import _compute_zpd_and_transfer
from app.shared.events.internal_client import fetch_cms_readiness_gaps_internal


def _login_admin(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "admin", "password": os.environ.get("PLUMORA_DEV_PW", "PlumoraDemo#2026"), "portal": "admin"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_user(role: str = "expert", prefix: str = "v11_2_u") -> tuple[uuid.UUID, str]:
    uname = f"{prefix}_{uuid.uuid4().hex[:8]}"
    with SessionLocal() as db:
        u = UserModel(
            id=uuid.uuid4(),
            username=uname,
            display_name=uname,
            password_hash=hash_password("StrongPassword!123"),
            role=role,
            cohort_type="standard",
            is_active=True,
            state_version=1,
        )
        db.add(u)
        db.commit()
        return u.id, uname


def test_v11_2_role_downgrade_revokes_existing_jwt_immediately() -> None:
    """AC-V11.2-01 (P0): Changing user role via PATCH /api/v2/admin/users/{id} must immediately revoke active JWTs."""
    with TestClient(app) as admin_client, TestClient(app) as expert_client:
        admin_hdrs = _login_admin(admin_client)
        uid, uname = _create_user(role="expert", prefix="demote")
        old_token = create_access_token(uid, uname, role="expert")
        old_hdrs = {"Authorization": f"Bearer {old_token}"}
        try:
            # Verify old token works on /api/v2/expert/domains before demotion
            pre = expert_client.get("/api/v2/expert/domains", headers=old_hdrs)
            assert pre.status_code == 200

            patch_res = admin_client.patch(
                f"/api/v2/admin/users/{uid}",
                headers=admin_hdrs,
                json={"role": "learner", "reason": "Test privilege downgrade"},
            )
            assert patch_res.status_code == 200, patch_res.text

            # Old expert JWT must be revoked immediately (401, never 200)
            post = expert_client.get("/api/v2/expert/domains", headers=old_hdrs)
            assert post.status_code == 401
        finally:
            admin_client.delete(f"/api/v2/admin/users/{uid}", headers=admin_hdrs)


def test_v11_2_cms_readiness_summary_and_backoffice_notifications_emit_gaps() -> None:
    """AC-V11.2-02 (P0): readiness-summary and local fallback must read matrix/is_ready/missing and emit cms_readiness."""
    draft_slug = f"draft_gap_{uuid.uuid4().hex[:6]}"
    with TestClient(app) as client:
        admin_hdrs = _login_admin(client)
        svc_hdrs = {"X-Service-Token": create_internal_service_token("recommendation-ai-service")}
        try:
            cr = client.post(
                "/api/v2/expert/domains",
                headers=admin_hdrs,
                json={"slug": draft_slug, "title": "Draft Gap Domain", "description": "Test readiness summary gaps"},
            )
            assert cr.status_code == 201, cr.text
            up = client.put(
                f"/api/v2/expert/domains/{draft_slug}/graph",
                headers=admin_hdrs,
                json={
                    "nodes": [
                        {
                            "slug": f"{draft_slug}-n1",
                            "title": "Draft Concept One",
                            "tier": 1,
                            "is_shared": False,
                            "lesson_markdown": "Too short",
                        }
                    ],
                    "edges": [],
                },
            )
            assert up.status_code == 200, up.text

            summary = client.get("/api/v2/internal/readiness-summary", headers=svc_hdrs)
            assert summary.status_code == 200
            gaps = summary.json()["gaps"]
            assert any(g["domain_slug"] == draft_slug and "Playbook" in ", ".join(g["missing_items"]) for g in gaps)

            with SessionLocal() as db:
                local_gaps = fetch_cms_readiness_gaps_internal(db)
                assert local_gaps is not None
                assert any(g["domain_slug"] == draft_slug for g in local_gaps)
                listed = sync_and_list_backoffice_notifications(db, role="admin")
                cms_items = [n for n in listed["notifications"] if n["domain_slug"] == draft_slug]
                assert cms_items, f"Expected cms_readiness notification for {draft_slug}, got {listed['notifications']}"
                assert cms_items[0]["target_tab"] == "playbook"
                assert cms_items[0]["action_url"].startswith(f"/backoffice/studio/domains/{draft_slug}")
            assert _infer_cms_target_tab(["Playbook (< 40 ký tự)"]) == "playbook"
        finally:
            with SessionLocal() as db:
                dom = db.get(DomainModel, draft_slug)
                if dom is not None:
                    db.delete(dom)
                    db.commit()


def test_v11_2_zpd_metrics_use_internal_http_fallback_when_isolated_schema() -> None:
    """AC-V11.2-03 (P0): _compute_zpd_and_transfer must fetch via internal HTTP when assess_svc SQL is isolated."""
    with TestClient(app) as client:
        svc_hdrs = {"X-Service-Token": create_internal_service_token("recommendation-ai-service")}
        uid, _ = _create_user(role="learner", prefix="zpd_http")
        with SessionLocal() as db:
            db.add(
                AttemptRecordModel(
                    user_id=uid,
                    submission_id=uuid.uuid4(),
                    session_id=None,
                    concept_slug="net-internet",
                    attempt_type="depth_probe",
                    question_or_challenge_id=uuid.uuid4(),
                    step_score=0.75,
                    passed=True,
                    zpd_feedback="just_right",
                    grader_source="rubric_deterministic",
                    response_json={},
                )
            )
            db.commit()

        api_res = client.post(
            "/api/v2/internal/analytics/zpd-attempts",
            headers=svc_hdrs,
            json={"concept_slugs": ["net-internet"], "user_id": str(uid), "limit": 50},
        )
        assert api_res.status_code == 200, api_res.text
        attempts = api_res.json()["attempts"]
        assert len(attempts) >= 1 and attempts[0]["zpd_feedback"] == "just_right"

        with SessionLocal() as db:
            with patch(
                "app.modules.recommendation.services.rl_metrics_helpers.assessment_service_url",
                return_value="http://assessment-grader-service:8003",
            ), patch(
                "app.modules.recommendation.services.rl_metrics_helpers.fetch_zpd_attempts_internal",
                return_value=attempts,
            ) as mock_fetch:
                zpd_dist, delayed_acc = _compute_zpd_and_transfer(db, domain_slug="backend", user_id=uid)
                assert mock_fetch.called
                assert zpd_dist["from_outcomes"]["total"] >= 1
                assert zpd_dist["from_outcomes"]["just_right"] >= 1
                assert delayed_acc == 1.0

            # Also verify SQLAlchemyError on attempt_records triggers rollback + HTTP fallback cleanly
            orig_scalars = db.scalars

            def _raise_sqla_on_attempts(stmt: Any, *args: Any, **kwargs: Any) -> Any:
                if "attempt_records" in str(stmt):
                    raise SQLAlchemyError("permission denied for relation attempt_records")
                return orig_scalars(stmt, *args, **kwargs)

            with patch.object(db, "scalars", side_effect=_raise_sqla_on_attempts), patch(
                "app.modules.recommendation.services.rl_metrics_helpers.fetch_zpd_attempts_internal",
                return_value=attempts,
            ):
                zpd_fb, delayed_fb = _compute_zpd_and_transfer(db, domain_slug="backend", user_id=uid)
                assert zpd_fb["from_outcomes"]["total"] >= 1
                assert delayed_fb == 1.0


def test_v11_2_policy_inspector_matches_plumi_snooze_and_se_adaptive() -> None:
    """AC-V11.2-05 (P1): Back-Office Policy Inspector must match recommend_gnn_ppo_v2 (snooze mask + goal targets)."""
    uid, _ = _create_user(role="learner", prefix="inspect_parity")
    now = datetime.now(UTC)
    with SessionLocal() as db:
        db.add(
            UserLearningPathModel(
                user_id=uid,
                domain_slug="backend",
                goal_blueprint_slug="backend-system-design",
                path_mode="focused_domain",
                goal_type="target_concept",
                target_concept_slugs_json=["web-http"],
                status="active",
            )
        )
        # net-internet is decayed & due for review, BUT snoozed +24h; os-basics is incomplete
        db.add(
            UserNodeCompetencyModel(
                user_id=uid,
                concept_slug="net-internet",
                depth_level_norm=0.75,
                peak_depth_level_norm=0.75,
                effective_mastery=0.20,
                confidence=0.80,
                stability_s=3.0,
                last_practiced_at=now - timedelta(days=20),
                playbook_completed_at=now - timedelta(days=20),
                highest_verified_tier=5,
                review_snoozed_until=now + timedelta(hours=24),
            )
        )
        db.commit()

        rec = recommend_gnn_ppo_v2(db, uid, "backend")
        inspected = inspect_policy_for_admin(
            db,
            PolicyInspectRequest(domain_slug="backend", user_id=uid, simulated_time_offset_days=0.0),
            default_user_id=uid,
        )
        assert rec.recommended_action is not None
        assert inspected["selected_action"]["concept_slug"] == rec.recommended_action.concept_slug
        assert inspected["selected_action"]["learning_mode"] == rec.recommended_action.learning_mode


def test_v11_2_buffer_summary_and_internal_domains_contract() -> None:
    """AC-V11.2-06 (P1): buffer-summary must include non_demo_samples/excluded_demo_samples/avg_behavior_prob & internal domains."""
    with TestClient(app) as client:
        svc_hdrs = {"X-Service-Token": create_internal_service_token("recommendation-ai-service")}
        dom_res = client.get("/api/v2/internal/domains", headers=svc_hdrs)
        assert dom_res.status_code == 200
        assert "backend" in dom_res.json()["domains"]

        uid, _ = _create_user(role="learner", prefix="buf_dto")
        with SessionLocal() as db:
            db.add(
                RlExperienceBufferModel(
                    event_id=uuid.uuid4(),
                    user_id=uid,
                    domain_slug="backend",
                    concept_slug="net-internet",
                    action_mode="Learn_New",
                    reward=1.5,
                    behavior_prob=0.82,
                    cohort_type="pilot",
                    obs_before_json={},
                    obs_after_json={},
                )
            )
            db.add(
                RlExperienceBufferModel(
                    event_id=uuid.uuid4(),
                    user_id=uid,
                    domain_slug="backend",
                    concept_slug="net-internet",
                    action_mode="Learn_New",
                    reward=0.5,
                    behavior_prob=0.1,
                    cohort_type="demo",
                    obs_before_json={},
                    obs_after_json={},
                )
            )
            db.commit()
            summary = get_online_rl_buffer_summary(db)
            assert "non_demo_samples" in summary
            assert "excluded_demo_samples" in summary
            assert "avg_behavior_prob" in summary
            assert summary["excluded_demo_samples"] >= 1
            assert summary["non_demo_samples"] == summary["total_transitions"]
            assert isinstance(summary["avg_behavior_prob"], float)


def test_v11_2_registry_fallback_domain_guards_and_removed_admin_routes() -> None:
    """AC-V11.2-07 & AC-V11.2-09: Fix empty JSON fallback, enforce active goal on code-challenge, remove 5 dead Admin APIs."""
    with TestClient(app) as client:
        admin_hdrs = _login_admin(client)
        # 1. Removed 5 Admin System routes must return 404
        for method, path in (
            ("GET", "/api/v2/admin/llm-monitor"),
            ("POST", "/api/v2/admin/llm-monitor/ping"),
            ("POST", "/api/v2/admin/outbox/relay"),
            ("GET", "/api/v2/admin/streams/dlq"),
            ("GET", "/api/v2/admin/system-health"),
        ):
            r = client.request(method, path, headers=admin_hdrs)
            assert r.status_code == 404, f"Expected 404 for removed route {method} {path}, got {r.status_code}"

        # 2. model_registry falls back when first candidate artifact returns {}
        with SessionLocal() as db:
            with patch(
                "app.modules.recommendation.services.model_registry._load_json_artifact",
                side_effect=[{}, {"eval_seed": 99, "episodes": 10, "checkpoint_sha256": "abc", "selected_seed": 99}],
            ):
                status_res = get_online_rl_status(db)
                assert status_res.benchmark_report is not None
                assert status_res.benchmark_report.get("eval_seed") == 99

            # available_domains should prefer internal domains lookup
            analytics = get_admin_rl_analytics_v5(db)
            assert "backend" in analytics["available_domains"]

        # 3. get_code_challenge_for_concept enforces active goal domain (409)
        uname = f"goal_guard_{uuid.uuid4().hex[:8]}"
        reg = client.post(
            "/api/v1/auth/register",
            json={"username": uname, "display_name": "Goal Guard", "password": "StrongPassword!123"},
        )
        assert reg.status_code in (200, 201)
        lrn_hdrs = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        put_lp = client.put(
            "/api/v2/domains/backend/learning-path",
            headers=lrn_hdrs,
            json={"goal_type": "full_domain", "goal_blueprint_slug": "backend-system-design", "weekly_minutes": 180},
        )
        assert put_lp.status_code == 200
        # Frontend root concept queried while backend is active must return 409 DOMAIN_GOAL_LOCKED
        cc = client.get("/api/v2/concepts/fe-dom-events/code-challenge?domain_slug=frontend", headers=lrn_hdrs)
        assert cc.status_code == 409, cc.text
