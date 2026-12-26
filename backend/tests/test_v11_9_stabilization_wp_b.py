"""TDD behavioral tests for Plumora v11.9 Stabilization WP-B (AC-V11.9-STAB-B02..B08)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from sqlalchemy import delete, select

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    CodeChallengeModel,
    DomainConceptMapModel,
    DomainModel,
    LearnerDiscoveryProfileModel,
    ModelRegistryModel,
    RecommendationLogModel,
    RlExperienceBufferModel,
    SeGoalBlueprintModel,
    UserModel,
)
from app.db.session import SessionLocal
from app.modules.assessment.repository import AssessmentRepository
from app.modules.assessment.schemas_v2 import PlaybookCompleteRequest
from app.modules.assessment.services.code_sandbox import complete_concept_playbook
from app.modules.content.services.expert_lifecycle import delete_expert_draft_domain
from app.modules.recommendation.admin_schemas import MicroBatchTrainRequest
from app.modules.recommendation.repository import persist_competency_experience_in_tx
from app.modules.recommendation.services.model_cleanup import (
    cleanup_blocked_models,
    delete_candidate_model,
)
from app.modules.recommendation.services.online_rl import run_micro_batch_online_rl
from app.modules.recommendation.services.rl_diagnostics import get_admin_rl_analytics_v5
from app.modules.recommendation.services.rl_metrics_helpers import (
    _compute_training_data_quality_gate,
    _compute_zpd_and_transfer,
)
from app.modules.recommendation.services.se_adaptive_helper import (
    has_completed_any_se_specialization_cluster,
)
from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO
from app.shared.contracts.se_adaptive_catalog import compute_user_cluster_telemetry


def _mk_user(db: Any, cohort: str = "standard") -> UserModel:
    uid = uuid.uuid4()
    u = UserModel(
        id=uid, username=f"stab_wpb_{uid.hex[:8]}", display_name="WPB",
        password_hash="x", email=f"wpb_{uid.hex[:8]}@example.test",
        email_verified=True, auth_provider="local", role="learner", cohort_type=cohort,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return u


def test_b02_online_rl_post_filter_and_content_version_grouping() -> None:
    """AC-V11.9-STAB-B02: Post-filter sample count < batch_size returns 409; grouping includes content_version."""
    dom = f"stab-orl-{uuid.uuid4().hex[:6]}"
    with SessionLocal() as db:
        try:
            for i in range(16):
                db.add(RlExperienceBufferModel(
                    id=uuid.uuid4(), event_id=uuid.uuid4(), user_id=uuid.uuid4(),
                    domain_slug=dom, concept_slug="c1", action_mode="Learn_New",
                    reward=1.0, graph_version=1, content_version=1, behavior_prob=0.5,
                    cohort_type="standard", node_order_json=["c1"], adj_snapshot_json={},
                    has_lab_mask_json=[True], obs_before_json={"node_order": ["c1"], "nodes": []},
                    obs_after_json={"node_order": ["c1"], "nodes": []},
                ))
            db.add(RlExperienceBufferModel(
                id=uuid.uuid4(), event_id=uuid.uuid4(), user_id=uuid.uuid4(),
                domain_slug=dom, concept_slug="c1", action_mode="Learn_New",
                reward=1.0, graph_version=1, content_version=2, behavior_prob=0.5,
                cohort_type="standard", node_order_json=["c1"], adj_snapshot_json={},
                has_lab_mask_json=[True], obs_before_json={"node_order": ["c1"], "nodes": []},
                obs_after_json={"node_order": ["c1"], "nodes": []},
            ))
            db.commit()

            gate = _compute_training_data_quality_gate(db, None)
            assert f"{dom}@v1.c1" in gate["by_graph_version"]
            assert gate["by_graph_version"][f"{dom}@v1.c1"] == 16
            assert gate["by_graph_version"][f"{dom}@v1.c2"] == 1

            with pytest.raises(HTTPException) as exc:
                run_micro_batch_online_rl(
                    db, MicroBatchTrainRequest(batch_size=16, kl_target_max=0.02)
                )
            assert exc.value.status_code == 409
            assert isinstance(exc.value.detail, dict)
            assert exc.value.detail["error_code"] == "INSUFFICIENT_BUFFER_SAMPLES"
        finally:
            db.rollback()
            db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.domain_slug == dom))
            db.commit()


def test_b03_telemetry_resets_fatigue_on_spaced_review_and_uses_discovery_prior() -> None:
    """AC-V11.9-STAB-B03: Passed spaced_review resets fatigue; cold-start cluster reads discovery prior."""
    with SessionLocal() as db:
        u = _mk_user(db)
        try:
            now = datetime.now(UTC)
            db.add(LearnerDiscoveryProfileModel(
                user_id=u.id,
                interest_tracks_json=["devops"],
                experience_level="fresher",
                weekly_minutes=240,
                cluster_scores_json={"devops": 0.85, "frontend": 0.2},
                recommended_blueprints_json=[],
                completed_at=now,
            ))
            for idx in range(3):
                db.add(AttemptRecordModel(
                    id=uuid.uuid4(), user_id=u.id, submission_id=uuid.uuid4(),
                    question_or_challenge_id=uuid.uuid4(),
                    concept_slug="api-rest", attempt_type="depth_probe", grader_source="rubric",
                    step_score=0.2, passed=False, response_json={}, created_at=now - timedelta(minutes=10 - idx),
                ))
            db.add(AttemptRecordModel(
                id=uuid.uuid4(), user_id=u.id, submission_id=uuid.uuid4(),
                question_or_challenge_id=uuid.uuid4(),
                concept_slug="api-rest", attempt_type="spaced_review", grader_source="rubric",
                step_score=0.95, passed=True, response_json={}, created_at=now - timedelta(minutes=1),
            ))
            db.commit()

            rates, counts, fatigue = compute_user_cluster_telemetry(db, u.id)
            assert fatigue == 0.0
            assert counts["devops"] == (0, 0)
            assert rates["devops"] == pytest.approx(0.85, abs=1e-4)
            assert rates["frontend"] == pytest.approx(0.20, abs=1e-4)
        finally:
            db.rollback()
            db.execute(delete(AttemptRecordModel).where(AttemptRecordModel.user_id == u.id))
            db.execute(delete(LearnerDiscoveryProfileModel).where(LearnerDiscoveryProfileModel.user_id == u.id))
            db.execute(delete(UserModel).where(UserModel.id == u.id))
            db.commit()


def test_b04_completed_spec_cluster_clears_phase1_transition_flag() -> None:
    """AC-V11.9-STAB-B04: Completing 100% of one Phase 2 cluster prevents re-triggering Phase 1 transition."""
    nodes = [
        ConceptNodeDTO(
            domain_slug="backend", concept_slug="net-internet", node_idx=0, title="Net",
            tier=1, is_shared=True, sdlc_cluster="core", prerequisites=(),
            lesson_markdown="", diagram_dsl_json=None, implicit_review_weights_json={},
            has_code_challenge=True, question_tiers_available=(1, 2, 3, 4, 5),
        ),
        ConceptNodeDTO(
            domain_slug="backend", concept_slug="be-node-nolab", node_idx=1, title="BE",
            tier=2, is_shared=False, sdlc_cluster="backend", prerequisites=(),
            lesson_markdown="", diagram_dsl_json=None, implicit_review_weights_json={},
            has_code_challenge=False, question_tiers_available=(1, 2, 3, 4, 5),
        ),
    ]
    comp_map = {
        "net-internet": UserNodeCompetencyDTO(
            concept_slug="net-internet", depth_level_norm=1.0, peak_depth_level_norm=1.0,
            effective_mastery=1.0, uncertainty=0.1, fail_streak=0, hint_usage_rate=0.0,
            avg_latency_ms=100, depth_label="Mastered", confidence=0.95, stability_s=4.0,
            last_practiced_at=datetime.now(UTC), playbook_completed_at=datetime.now(UTC),
            code_practice_score=1.0, highest_verified_tier=5,
        ),
        "be-node-nolab": UserNodeCompetencyDTO(
            concept_slug="be-node-nolab", depth_level_norm=0.75, peak_depth_level_norm=0.75,
            effective_mastery=0.75, uncertainty=0.1, fail_streak=0, hint_usage_rate=0.0,
            avg_latency_ms=100, depth_label="Deep", confidence=0.9, stability_s=4.0,
            last_practiced_at=datetime.now(UTC), playbook_completed_at=datetime.now(UTC),
            code_practice_score=0.0, highest_verified_tier=5,
        ),
    }
    assert has_completed_any_se_specialization_cluster(nodes, comp_map) is True


def test_b05_admin_rl_zpd_and_cohort_exclude_qa_internal_and_demo() -> None:
    """AC-V11.9-STAB-B05: Admin RL Analytics, ZPD & Cohort bottlenecks exclude demo and qa_internal."""
    with SessionLocal() as db:
        u_qa = _mk_user(db, cohort="qa_internal")
        u_std = _mk_user(db, cohort="standard")
        cohorts = {str(u_qa.id): "qa_internal", str(u_std.id): "standard"}
        try:
            rec_qa = uuid.uuid4()
            rec_std = uuid.uuid4()
            db.add(RecommendationLogModel(
                id=rec_qa, user_id=u_qa.id, domain_slug="backend",
                recommended_concept_slug="net-internet", recommended_mode="Learn_New",
                state_version=1, graph_version=1, policy_source="gnn_ppo",
                state_source="postgres_fallback", guardrail_applied=False,
                outcome_status="followed",
            ))
            db.add(RecommendationLogModel(
                id=rec_std, user_id=u_std.id, domain_slug="backend",
                recommended_concept_slug="net-internet", recommended_mode="Learn_New",
                state_version=1, graph_version=1, policy_source="gnn_ppo",
                state_source="postgres_fallback", guardrail_applied=False,
                outcome_status="pending",
            ))
            db.add(AttemptRecordModel(
                id=uuid.uuid4(), user_id=u_qa.id, submission_id=uuid.uuid4(),
                question_or_challenge_id=uuid.uuid4(),
                concept_slug="net-internet", attempt_type="depth_probe", grader_source="rubric",
                step_score=0.1, passed=False, zpd_feedback="too_hard", response_json={},
            ))
            db.commit()

            with patch("app.modules.recommendation.services.rl_diagnostics.fetch_user_cohorts_map_internal", return_value=cohorts), \
                 patch("app.modules.recommendation.services.rl_metrics_helpers.fetch_user_cohorts_map_internal", return_value=cohorts):
                analytics = get_admin_rl_analytics_v5(db, domain_slug="backend")
                zpd, _ = _compute_zpd_and_transfer(db, domain_slug="backend")
            log_ids = {str(r["id"]) for r in analytics["recent_decisions"]}
            assert str(rec_qa) not in log_ids
            assert str(rec_std) in log_ids
            assert zpd["from_pilot_feedback"]["too_hard"] == 0

            # Cohort bottlenecks skips qa_internal on real session row (isolated slug + positive control)
            b_slug = f"qa-bneck-{uuid.uuid4().hex[:6]}"
            db.add(AssessmentSessionModel(
                id=uuid.uuid4(),
                user_id=u_qa.id,
                domain_slug="backend",
                concept_slug=b_slug,
                session_mode="depth_probe",
                current_depth_tier=4,
                status="ceiling_reached",
                state_json={},
            ))
            db.commit()
            repo = AssessmentRepository(db)
            with patch("app.shared.events.internal_client.fetch_user_cohorts_map_internal", return_value=cohorts):
                assert repo.aggregate_cohort_bottlenecks([b_slug]) == []
            with patch("app.shared.events.internal_client.fetch_user_cohorts_map_internal", return_value={str(u_qa.id): "standard"}):
                assert repo.aggregate_cohort_bottlenecks([b_slug]) == [(b_slug, 4, 1)]
        finally:
            db.rollback()
            db.execute(delete(AssessmentSessionModel).where(AssessmentSessionModel.user_id.in_([u_qa.id, u_std.id])))
            db.execute(delete(AttemptRecordModel).where(AttemptRecordModel.user_id.in_([u_qa.id, u_std.id])))
            db.execute(delete(RecommendationLogModel).where(RecommendationLogModel.user_id.in_([u_qa.id, u_std.id])))
            db.execute(delete(UserModel).where(UserModel.id.in_([u_qa.id, u_std.id])))
            db.commit()


def test_b06_out_of_order_adherence_never_double_counts_superseded() -> None:
    """AC-V11.9-STAB-B06: Superseded rows closed by an earlier event have resolved_at=None so out-of-order events cannot resurrect them."""
    uid = uuid.uuid4()
    t0 = datetime.now(UTC) - timedelta(seconds=30)
    try:
        with SessionLocal() as db:
            r1 = uuid.uuid4()
            r2 = uuid.uuid4()
            db.add(RecommendationLogModel(
                id=r1, user_id=uid, domain_slug="backend", recommended_concept_slug="c1",
                recommended_mode="Learn_New", state_version=1, graph_version=1,
                policy_source="gnn_ppo", state_source="redis_cache", guardrail_applied=False,
                outcome_status="pending", created_at=t0,
            ))
            db.add(RecommendationLogModel(
                id=r2, user_id=uid, domain_slug="backend", recommended_concept_slug="c2",
                recommended_mode="Deep_Probe", state_version=1, graph_version=1,
                policy_source="gnn_ppo", state_source="redis_cache", guardrail_applied=False,
                outcome_status="pending", created_at=t0 + timedelta(seconds=1),
            ))
            db.commit()

            # Event 1 arrives matching c2 at t0+5s -> marks r1 superseded with resolved_at=None
            persist_competency_experience_in_tx(db, uuid.uuid4(), {
                "user_id": str(uid), "domain_slug": "backend", "concept_slug": "c2",
                "action_mode": "Deep_Probe", "reward": 1.0,
                "obs_before": {"nodes": [], "node_order": []}, "obs_after": {"nodes": [], "node_order": []},
                "graph_version": 1, "content_version": 1, "occurred_at": (t0 + timedelta(seconds=5)).isoformat(),
            })
            db.commit()

            row_r1 = db.get(RecommendationLogModel, r1)
            assert row_r1 is not None and row_r1.outcome_status == "superseded"
            assert row_r1.resolved_at is None

            # Out-of-order Event 2 at t0+3s must NOT resurrect r1
            persist_competency_experience_in_tx(db, uuid.uuid4(), {
                "user_id": str(uid), "domain_slug": "backend", "concept_slug": "c1",
                "action_mode": "Learn_New", "reward": 1.0,
                "obs_before": {"nodes": [], "node_order": []}, "obs_after": {"nodes": [], "node_order": []},
                "graph_version": 1, "content_version": 1, "occurred_at": (t0 + timedelta(seconds=3)).isoformat(),
            })
            db.commit()
            db.refresh(row_r1)
            assert row_r1.outcome_status == "superseded"
    finally:
        with SessionLocal() as db:
            db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.user_id == uid))
            db.execute(delete(RecommendationLogModel).where(RecommendationLogModel.user_id == uid))
            db.commit()


def test_b07_b08_protect_v6_base_playbook_replay_conflict_and_blueprint_node_guard() -> None:
    """AC-V11.9-STAB-B07/B08: Protect gnn_ppo_v6_base, block mismatched playbook submission_id, block draft domain delete referenced by blueprint goal_nodes."""
    with SessionLocal() as db:
        m_id = uuid.uuid4()
        dom = f"stab-del-{uuid.uuid4().hex[:6]}"
        slug = f"{dom}-only"
        bp_slug = f"bp-ref-{dom}"
        u = _mk_user(db)
        sub_id = uuid.uuid4()
        try:
            db.add(ModelRegistryModel(
                id=m_id, version_tag="gnn_ppo_v6_base", checkpoint_path="rl/artifacts/gnn_ppo_v6_base.zip",
                checkpoint_sha256="9" * 64, gate_verdict="BLOCKED", is_active=False,
            ))
            db.add(DomainModel(slug=dom, title="Del Draft", description="", is_published=False, lifecycle_status="draft"))
            db.flush()
            db.add(DomainConceptMapModel(
                domain_slug=dom, concept_slug=slug, node_idx=0, title="Only", tier=1,
                is_shared=False, sdlc_cluster="backend", lifecycle_status="draft",
                prerequisites_json=[], lesson_markdown="",
            ))
            db.add(SeGoalBlueprintModel(
                slug=bp_slug, title="Ref BP", description="", target_role="BE",
                primary_domain_slug="backend", path_mode="focused_domain",
                goal_nodes_json=[slug], default_weekly_minutes=180, is_published=False,
            ))
            db.add(AttemptRecordModel(
                id=uuid.uuid4(), user_id=u.id, submission_id=sub_id, concept_slug="other-concept",
                question_or_challenge_id=uuid.uuid4(),
                attempt_type="code_sandbox", grader_source="sandbox", step_score=1.0, passed=True,
                response_json={},
            ))
            db.commit()

            # B07: cannot delete gnn_ppo_v6_base directly or via cleanup_blocked_models
            with pytest.raises(HTTPException) as exc_del:
                delete_candidate_model(db, m_id)
            assert exc_del.value.status_code == 409
            assert isinstance(exc_del.value.detail, dict)
            assert exc_del.value.detail["error_code"] == "CANNOT_DELETE_BASE_MODEL"

            cleanup_res = cleanup_blocked_models(db)
            assert "gnn_ppo_v6_base" not in cleanup_res["deleted_versions"]

            # B08: delete_expert_draft_domain blocks when orphan node referenced in another blueprint's goal_nodes_json
            with pytest.raises(HTTPException) as exc_dom:
                delete_expert_draft_domain(db, dom, uuid.uuid4())
            assert exc_dom.value.status_code == 409
            assert isinstance(exc_dom.value.detail, dict)
            assert exc_dom.value.detail["error_code"] == "DOMAIN_REFERENCED_BY_BLUEPRINT"

            # B08: complete_concept_playbook blocks mismatched submission_id with 409
            with pytest.raises(HTTPException) as exc_pb:
                complete_concept_playbook(
                    db, u, "backend", "net-internet",
                    PlaybookCompleteRequest(submission_id=sub_id, quick_check_answers=[]),
                )
            assert exc_pb.value.status_code == 409
            assert isinstance(exc_pb.value.detail, dict)
            assert exc_pb.value.detail["error_code"] == "SUBMISSION_ID_CONFLICT"
        finally:
            db.rollback()
            db.execute(delete(AttemptRecordModel).where(AttemptRecordModel.user_id == u.id))
            db.execute(delete(SeGoalBlueprintModel).where(SeGoalBlueprintModel.slug == bp_slug))
            db.execute(delete(CodeChallengeModel).where(CodeChallengeModel.concept_slug == slug))
            db.execute(delete(DomainConceptMapModel).where(DomainConceptMapModel.domain_slug == dom))
            db.execute(delete(DomainModel).where(DomainModel.slug == dom))
            db.execute(delete(ModelRegistryModel).where(ModelRegistryModel.id == m_id))
            db.execute(delete(UserModel).where(UserModel.id == u.id))
            db.commit()
            _ = select(ModelRegistryModel)
