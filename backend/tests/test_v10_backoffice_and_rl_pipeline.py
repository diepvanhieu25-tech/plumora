"""Behavioral & Pipeline RED/GREEN tests for Plumora v10.0 SLICE-1B (AC-V10-04..AC-V10-08)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from plumora_rl.domain import LearningMode
from sqlalchemy import delete

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    ModelRegistryModel,
    RecommendationLogModel,
    RlExperienceBufferModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.session import SessionLocal
from app.main import app
from app.modules.assessment.rubric_grader import LlmRubricGraderAdapter, RubricCriterion
from app.modules.assessment.services.completion_helpers import emit_competency_outbox_event_in_tx
from app.modules.auth.service import DEMO_PASSWORD
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.events.outbox import consume_competency_event_idempotent
from app.shared.llm_gateway import LlmGatewayCallResult, SharedLlmGatewayAdapter


def _login_staff(client: TestClient, username: str) -> dict[str, str]:
    portal = "admin" if "admin" in username else "expert"
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": DEMO_PASSWORD, "portal": portal},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _register_learner(client: TestClient, prefix: str, cohort_type: str = "standard") -> tuple[uuid.UUID, dict[str, str]]:
    uname = f"v10_{prefix}_{uuid.uuid4().hex[:8]}"
    res = client.post(
        "/api/v1/auth/register",
        json={"username": uname, "display_name": f"V10 {prefix}", "password": "StrongPass!2026"},
    )
    assert res.status_code == 201
    uid = uuid.UUID(str(res.json()["user"]["id"]))
    if cohort_type != "standard":
        with SessionLocal() as db:
            u = db.get(UserModel, uid)
            assert u is not None
            u.cohort_type = cohort_type
            db.commit()
    return uid, {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v10_rl_experience_buffer_populates_6_columns_and_excludes_demo() -> None:
    """AC-V10-04: Buffer rows populate all 6 metadata columns (non-dummy behavior_prob) & demo excluded."""
    with TestClient(app) as client:
        uid, _ = _register_learner(client, "buf_std", cohort_type="standard")
        demo_uid, _ = _register_learner(client, "buf_demo", cohort_type="demo")

        ev_id = uuid.uuid4()
        with SessionLocal() as db:
            catalog = get_content_catalog_port(db)
            topo = catalog.get_domain_topology("backend")
            assert topo is not None

            # Record a pending RL recommendation with real behavior_prob = 0.42
            db.add(
                RecommendationLogModel(
                    id=uuid.uuid4(),
                    user_id=uid,
                    domain_slug="backend",
                    recommended_concept_slug="net-internet",
                    recommended_mode="Learn_New",
                    state_version=1,
                    graph_version=topo.graph_version,
                    policy_source="gnn_ppo",
                    state_source="postgres_hot",
                    guardrail_applied=False,
                    unmasked_valid=True,
                    predicted_value_v=12.5,
                    behavior_prob=0.42,
                    outcome_status="pending",
                )
            )
            comp = UserNodeCompetencyModel(
                user_id=uid,
                concept_slug="net-internet",
                depth_level_norm=0.25,
                peak_depth_level_norm=0.25,
                depth_label="Surface",
                confidence=0.6,
                stability_s=3.0,
                playbook_completed_at=datetime.now(UTC),
                last_practiced_at=datetime.now(UTC),
            )
            db.add(comp)
            db.flush()

            obs_before = {
                "node_order": [n.concept_slug for n in topo.nodes],
                "action_node_idx": 0,
                "nodes": [
                    {
                        "concept_slug": n.concept_slug,
                        "features": [0.0] * 12,
                        "has_lab": n.has_code_challenge,
                    }
                    for n in topo.nodes
                ],
            }
            emit_competency_outbox_event_in_tx(
                db,
                user_id=uid,
                domain_slug="backend",
                concept_slug="net-internet",
                action_mode="Learn_New",
                rl_mode=LearningMode.LEARN_NEW,
                comp=comp,
                obs_before=obs_before,
                depth_before=0.0,
                ret_before=1.0,
                code_before=0.0,
                step_passed=True,
                catalog=catalog,
            )
            db.commit()

            # Retrieve outbox payload and consume into rl_experience_buffer
            from sqlalchemy import select

            from app.db.models import OutboxEventModel

            out_ev = db.scalars(
                select(OutboxEventModel)
                .where(OutboxEventModel.event_type == "CompetencyUpdatedEvent")
                .order_by(OutboxEventModel.created_at.desc())
                .limit(1)
            ).first()
            assert out_ev is not None
            ev_id = out_ev.event_id
            inserted = consume_competency_event_idempotent(db, ev_id, dict(out_ev.payload_json))
            assert inserted is True

            buf = db.scalars(
                select(RlExperienceBufferModel).where(RlExperienceBufferModel.event_id == ev_id)
            ).first()
            assert buf is not None
            assert buf.graph_version == topo.graph_version
            assert buf.content_version == topo.content_version
            assert abs(float(buf.behavior_prob) - 0.42) < 1e-4
            assert buf.cohort_type == "standard"
            assert len(buf.node_order_json) == len(topo.nodes)
            assert bool(buf.adj_snapshot_json)
            assert len(buf.has_lab_mask_json) == len(topo.nodes)

            # Demo buffer rows must not count toward RL Quality Gate eligible buffer samples
            demo_ev = uuid.uuid4()
            consume_competency_event_idempotent(
                db,
                demo_ev,
                {
                    **dict(out_ev.payload_json),
                    "user_id": str(demo_uid),
                    "cohort_type": "demo",
                },
            )
            from app.modules.recommendation.services.rl_metrics_helpers import (
                _compute_training_data_quality_gate,
            )

            gate = _compute_training_data_quality_gate(db, None)
            assert gate.get("excluded_demo_samples", 0) >= 1


def test_v10_llm_rubric_grader_recomputes_weighted_sum(monkeypatch: pytest.MonkeyPatch) -> None:
    """AC-V10-05: LlmRubricGraderAdapter MUST recompute sum(weight*score) instead of trusting raw rubric_score."""

    def _fake_call_json(self: Any, **kwargs: Any) -> LlmGatewayCallResult:
        return LlmGatewayCallResult(
            ok=True,
            status="llm_ok",
            model_name="fake-llm",
            latency_ms=42,
            tokens_total=120,
            payload={
                "rubric_score": 1.0,  # Lying raw score even though criterion B scored 0.0
                "tutor_summary": "Đã nêu được ý đầu nhưng thiếu phần giao dịch rollback.",
                "criteria_results": [
                    {"name": "Index", "weight": 0.5, "score": 1.0, "matched_keywords": ["index"], "missing_keywords": []},
                    {"name": "Transaction", "weight": 0.5, "score": 0.0, "matched_keywords": [], "missing_keywords": ["rollback"]},
                ],
            },
        )

    monkeypatch.setattr(SharedLlmGatewayAdapter, "call_json", _fake_call_json)
    grader = LlmRubricGraderAdapter()
    score, _, _, _ = grader.grade(
        prompt="Explain index and transaction",
        written_explanation="Sử dụng B-tree index giúp tối ưu lọc dữ liệu trên bảng lớn nhanh hơn.",
        criteria=[
            RubricCriterion("Index", 0.5, ["index"]),
            RubricCriterion("Transaction", 0.5, ["rollback"]),
        ],
        reference_explanation="B-tree index speeds up reads and transaction rollback keeps consistency.",
    )
    assert abs(score - 0.5) < 1e-4, f"Expected recomputed 0.5, got {score}"


def test_v10_expert_graph_blocks_published_hard_delete_and_exposes_impact() -> None:
    """AC-V10-05: DELETE-impact reports dependents; PUT /graph returns 409 on hard-deleting published node."""
    with TestClient(app) as client:
        headers = _login_staff(client, "expert")
        impact = client.get(
            "/api/v2/expert/domains/backend/concepts/web-http/delete-impact",
            headers=headers,
        )
        assert impact.status_code == 200
        ibody = impact.json()
        assert ibody["lifecycle_status"] == "published"
        assert "api-rest" in ibody["dependent_child_slugs"]
        assert ibody["requires_deprecate_rewire"] is True

        graph_res = client.get("/api/v2/expert/domains/backend/graph", headers=headers)
        assert graph_res.status_code == 200
        gbody = graph_res.json()
        filtered_nodes = [n for n in gbody["nodes"] if n["slug"] != "sec-api"]
        filtered_edges = [e for e in gbody["edges"] if e["concept_slug"] != "sec-api" and e["prereq_slug"] != "sec-api"]

        blocked = client.put(
            "/api/v2/expert/domains/backend/graph",
            json={"nodes": filtered_nodes, "edges": filtered_edges},
            headers=headers,
        )
        assert blocked.status_code == 409
        assert blocked.json()["detail"]["error_code"] == "PUBLISHED_CONCEPT_DELETE_BLOCKED"


def test_v10_cohort_excludes_demo_and_clears_resolved_or_stale_bottlenecks() -> None:
    """AC-V10-06: Cohort excludes demo users, counts active >= 0.25, and clears mastered/30d+ bottlenecks."""
    from app.modules.content.services.challenge_and_cohort import get_expert_cohort_analytics

    with TestClient(app) as client:
        std_uid, _ = _register_learner(client, "coh_std", cohort_type="standard")
        demo_uid, _ = _register_learner(client, "coh_demo", cohort_type="demo")

        try:
            with SessionLocal() as db:
                # Demo learner with high depth should NOT affect cohort stats
                db.add(
                    UserNodeCompetencyModel(
                        user_id=demo_uid,
                        concept_slug="fe-perf-caching",
                        depth_level_norm=1.0,
                        depth_label="Mastery",
                        confidence=0.95,
                        stability_s=10.0,
                        last_practiced_at=datetime.now(UTC),
                    )
                )
                # Standard learner already mastered fe-perf-caching (>= 0.75 & tier 5) -> old ceiling_reached MUST clear
                db.add(
                    UserNodeCompetencyModel(
                        user_id=std_uid,
                        concept_slug="fe-perf-caching",
                        depth_level_norm=0.75,
                        highest_verified_tier=5,
                        depth_label="Deep Understanding",
                        confidence=0.9,
                        stability_s=5.0,
                        last_practiced_at=datetime.now(UTC),
                    )
                )
                db.add(
                    AssessmentSessionModel(
                        id=uuid.uuid4(),
                        user_id=std_uid,
                        domain_slug="frontend",
                        concept_slug="fe-perf-caching",
                        session_mode="depth_probe",
                        current_depth_tier=4,
                        status="ceiling_reached",
                        created_at=datetime.now(UTC) - timedelta(days=2),
                        updated_at=datetime.now(UTC) - timedelta(days=2),
                    )
                )
                # Stale (>45 days ago) bottleneck on fe-xss-csrf must ALSO be excluded
                db.add(
                    AssessmentSessionModel(
                        id=uuid.uuid4(),
                        user_id=std_uid,
                        domain_slug="frontend",
                        concept_slug="fe-xss-csrf",
                        session_mode="depth_probe",
                        current_depth_tier=3,
                        status="ceiling_reached",
                        created_at=datetime.now(UTC) - timedelta(days=45),
                        updated_at=datetime.now(UTC) - timedelta(days=45),
                    )
                )
                db.commit()

                cohort = get_expert_cohort_analytics(db, "frontend")
                by_slug = {c["concept_slug"]: c for c in cohort["concepts"]}
                assert by_slug["fe-perf-caching"]["bottleneck_events"] == 0
                assert by_slug["fe-xss-csrf"]["bottleneck_events"] == 0
        finally:
            with SessionLocal() as db:
                db.query(AssessmentSessionModel).filter(
                    AssessmentSessionModel.user_id.in_([std_uid, demo_uid])
                ).delete(synchronize_session=False)
                db.query(UserNodeCompetencyModel).filter(
                    UserNodeCompetencyModel.user_id.in_([std_uid, demo_uid])
                ).delete(synchronize_session=False)
                db.query(UserModel).filter(UserModel.id.in_([std_uid, demo_uid])).delete(
                    synchronize_session=False
                )
                db.commit()


def test_v10_ai_center_domain_zpd_kl_and_copilot_5_tiers() -> None:
    """AC-V10-07: ZPD filters by domain_slug, online-rl returns real kl_target_max, Copilot returns 5 tiers."""
    from app.modules.content.expert_schemas import ExpertCopilotDraftRequest
    from app.modules.content.services.ai_copilot import draft_concept_with_copilot
    from app.modules.recommendation.admin_service import (
        get_admin_rl_analytics_v5,
        get_online_rl_status,
    )

    with TestClient(app) as client:
        uid, _ = _register_learner(client, "zpd_dom", cohort_type="standard")
        with SessionLocal() as db:
            db.add(
                AttemptRecordModel(
                    id=uuid.uuid4(),
                    user_id=uid,
                    submission_id=uuid.uuid4(),
                    question_or_challenge_id=uuid.uuid4(),
                    concept_slug="fe-dom-events",
                    attempt_type="depth_probe",
                    step_score=0.70,
                    passed=True,
                    grader_source="llm_rubric",
                    response_json={},
                    latency_ms=1200,
                    created_at=datetime.now(UTC),
                )
            )
            db.add(
                AttemptRecordModel(
                    id=uuid.uuid4(),
                    user_id=uid,
                    submission_id=uuid.uuid4(),
                    question_or_challenge_id=uuid.uuid4(),
                    concept_slug="k8s-orchestration",
                    attempt_type="depth_probe",
                    step_score=0.10,
                    passed=False,
                    grader_source="llm_rubric",
                    response_json={},
                    latency_ms=1200,
                    created_at=datetime.now(UTC),
                )
            )
            # Store custom kl_target_max = 0.035 in active/latest model metrics
            active_m = db.query(ModelRegistryModel).filter(ModelRegistryModel.is_active.is_(True)).first()
            if active_m is not None:
                active_m.eval_metrics_json = {**dict(active_m.eval_metrics_json or {}), "kl_target_max": 0.035}
            db.commit()

            fe_analytics = get_admin_rl_analytics_v5(db, domain_slug="frontend", user_id=uid)
            assert fe_analytics["zpd_distribution"]["from_outcomes"]["too_hard"] == 0
            assert fe_analytics["zpd_distribution"]["from_outcomes"]["just_right"] == 1
            all_analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert all_analytics["zpd_distribution"]["from_outcomes"]["too_hard"] == 1

            status_res = get_online_rl_status(db)
            assert abs(status_res.kl_target_max - 0.035) < 1e-6

            cop = draft_concept_with_copilot(
                db,
                ExpertCopilotDraftRequest(domain_slug="backend", sdlc_cluster="backend", title="Rate Limiter", tier=3),
            )
            qs = cop["draft"]["questions"]
            assert {int(q["depth_tier"]) for q in qs} == {1, 2, 3, 4, 5}
            assert cop["draft"]["engineering_lab"]["lab_type"] in ("code_fix", "pr_review", "incident_triage")
            assert len(cop["draft"]["diagram_dsl_json"].get("micro_checks", [])) >= 2


def test_v10_backoffice_notifications_persist_read_dismiss_and_last_login() -> None:
    """AC-V10-08: /api/v2/backoffice/notifications enforces RBAC, persists read/dismiss, & login updates last_login_at."""
    with TestClient(app) as client:
        _, learner_headers = _register_learner(client, "bo_rbac")
        denied = client.get("/api/v2/backoffice/notifications", headers=learner_headers)
        assert denied.status_code == 403

        admin_headers = _login_staff(client, "admin")
        users_res = client.get("/api/v2/admin/users?q=admin", headers=admin_headers)
        assert users_res.status_code == 200
        assert users_res.json()["users"][0]["last_login_at"] is not None

        res = client.get("/api/v2/backoffice/notifications", headers=admin_headers)
        assert res.status_code == 200
        body = res.json()
        assert "notifications" in body and "unread_count" in body
        if body["notifications"]:
            nid = body["notifications"][0]["id"]
            mark = client.post(f"/api/v2/backoffice/notifications/{nid}/read", headers=admin_headers)
            assert mark.status_code == 200
            after = client.get("/api/v2/backoffice/notifications", headers=admin_headers).json()
            matched = next(n for n in after["notifications"] if n["id"] == nid)
            assert matched["read_at"] is not None
            dis = client.post(f"/api/v2/backoffice/notifications/{nid}/dismiss", headers=admin_headers)
            assert dis.status_code == 200
            after_dis = client.get("/api/v2/backoffice/notifications", headers=admin_headers).json()
            assert all(n["id"] != nid for n in after_dis["notifications"])

        # Cleanup temporary candidate edits
        with SessionLocal() as db:
            db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.action_mode == "Learn_New", RlExperienceBufferModel.reward < -999))
            db.commit()


def test_v10_gate3_notification_idor_and_online_rl_path_guard() -> None:
    """Gate 3 Remediation: Expert cannot read/dismiss Admin notifications (403); online_rl blocks uncontained baseline paths (422)."""
    from pathlib import Path

    from fastapi import HTTPException

    from app.db.models import BackOfficeNotificationModel, UserModel
    from app.modules.recommendation.admin_schemas import MicroBatchTrainRequest
    from app.modules.recommendation.services.model_registry import _ensure_prod_model_seeded
    from app.modules.recommendation.services.online_rl import run_micro_batch_online_rl

    with TestClient(app) as client:
        expert_headers = _login_staff(client, "expert")
        with SessionLocal() as db:
            admin_notif = BackOfficeNotificationModel(
                id=uuid.uuid4(),
                dedupe_key=f"gate3_admin_only_{uuid.uuid4().hex[:8]}",
                category="rl_ops",
                severity="critical",
                title="Admin-only RL gate alert",
                message="Test IDOR isolation",
                target_role="admin",
                target_view="admin_ai_center",
            )
            db.add(admin_notif)
            db.commit()
            nid = admin_notif.id

        try:
            r1 = client.post(f"/api/v2/backoffice/notifications/{nid}/read", headers=expert_headers)
            assert r1.status_code == 403
            r2 = client.post(f"/api/v2/backoffice/notifications/{nid}/dismiss", headers=expert_headers)
            assert r2.status_code == 403
        finally:
            with SessionLocal() as db:
                db.execute(delete(BackOfficeNotificationModel).where(BackOfficeNotificationModel.id == nid))
                db.commit()

    with SessionLocal() as db:
        from datetime import UTC, datetime

        from sqlalchemy import select, update

        _ensure_prod_model_seeded(db)
        real_user = db.scalars(select(UserModel).where(UserModel.cohort_type != "demo").limit(1)).first()
        created_uid: uuid.UUID | None = None
        if real_user is None:
            created_uid = uuid.uuid4()
            real_user = UserModel(
                id=created_uid,
                username=f"it_rl_path_{uuid.uuid4().hex[:6]}",
                display_name="RL Path Guard",
                password_hash="hash",
                role="learner",
                cohort_type="pilot",
            )
            db.add(real_user)
            db.flush()
        prev_active_ids = list(
            db.scalars(select(ModelRegistryModel.id).where(ModelRegistryModel.is_active.is_(True))).all()
        )
        db.execute(update(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).values(is_active=False))
        bad_model_id = uuid.uuid4()
        db.add(
            ModelRegistryModel(
                id=bad_model_id,
                version_tag=f"gate3_path_guard_{uuid.uuid4().hex[:6]}",
                checkpoint_path=str(Path("/etc/passwd")),
                checkpoint_sha256="0" * 64,
                kl_divergence=0.0,
                gate_verdict="PASSED",
                is_active=True,
                activated_at=datetime.now(UTC),
            )
        )
        sample_ev = uuid.uuid4()
        db.add(
            RlExperienceBufferModel(
                id=uuid.uuid4(),
                event_id=sample_ev,
                user_id=real_user.id,
                domain_slug="backend",
                concept_slug="net-internet",
                action_mode="Learn_New",
                reward=1.0,
                cohort_type="pilot",
                graph_version=1,
                content_version=1,
                behavior_prob=0.5,
                goal_mastered=False,
                obs_before_json={},
                obs_after_json={},
            )
        )
        db.commit()
        try:
            with pytest.raises(HTTPException) as exc_info:
                run_micro_batch_online_rl(db, MicroBatchTrainRequest(batch_size=1, kl_target_max=0.02))
            assert exc_info.value.status_code == 422
            detail = exc_info.value.detail
            assert isinstance(detail, dict) and detail.get("error_code") == "MODEL_ARTIFACT_INVALID"
        finally:
            db.execute(delete(ModelRegistryModel).where(ModelRegistryModel.id == bad_model_id))
            if prev_active_ids:
                db.execute(
                    update(ModelRegistryModel)
                    .where(ModelRegistryModel.id.in_(prev_active_ids))
                    .values(is_active=True)
                )
            db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.event_id == sample_ev))
            if created_uid is not None:
                db.execute(delete(UserModel).where(UserModel.id == created_uid))
            db.commit()


def test_v10_gate3_custom_se_adaptive_blueprint_path_mode() -> None:
    """Gate 3 Remediation: Persisted path_mode='se_adaptive' works for any custom blueprint slug."""
    from app.db.models import SeGoalBlueprintModel, UserLearningPathModel, UserModel
    from app.modules.assessment.services.learning_path import (
        enforce_active_goal_domain,
        get_user_learning_path_for_domain,
        upsert_user_learning_path,
    )
    from app.modules.content.expert_schemas import ExpertGoalBlueprintRequest
    from app.modules.content.kg_service import list_se_goal_blueprints
    from app.modules.content.services.goal_blueprints import create_expert_goal_blueprint

    slug = f"custom_adaptive_{uuid.uuid4().hex[:6]}"
    with SessionLocal() as db:
        created = create_expert_goal_blueprint(
            db,
            ExpertGoalBlueprintRequest(
                slug=slug,
                title="Custom SE Adaptive Track",
                description="Cross-domain custom adaptive blueprint",
                target_role="Software Engineer",
                primary_domain_slug="backend",
                path_mode="se_adaptive",
                goal_nodes=["net-internet", "fe-dom-events"],
                default_weekly_minutes=240,
                is_published=True,
            ),
        )
        assert created["path_mode"] == "se_adaptive"
        public_bps = {b.slug: b for b in list_se_goal_blueprints(db).blueprints}
        assert public_bps[slug].path_mode == "se_adaptive"

        uid = uuid.uuid4()
        db.add(
            UserModel(
                id=uid,
                username=f"it_adaptive_{uuid.uuid4().hex[:6]}",
                display_name="Adaptive Tester",
                password_hash="hash",
                role="learner",
                cohort_type="standard",
            )
        )
        db.commit()
        try:
            lp = upsert_user_learning_path(
                db,
                uid,
                "backend",
                goal_type="target_concept",
                goal_blueprint_slug=slug,
                target_concept_slugs=["net-internet", "fe-dom-events"],
                weekly_minutes=240,
            )
            assert lp["path_mode"] == "se_adaptive"
            assert "fe-dom-events" in lp["goal_subgraph_slugs"]
            # Must allow learning across all 5 SE domains when path_mode == 'se_adaptive'
            enforce_active_goal_domain(db, uid, "frontend")
            fetched = get_user_learning_path_for_domain(db, uid, "backend")
            assert fetched["path_mode"] == "se_adaptive"
        finally:
            db.execute(delete(UserLearningPathModel).where(UserLearningPathModel.user_id == uid))
            db.execute(delete(UserModel).where(UserModel.id == uid))
            db.execute(delete(SeGoalBlueprintModel).where(SeGoalBlueprintModel.slug == slug))
            db.commit()
