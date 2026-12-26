"""TDD behavioral tests for Milestone Celebrations, Phase 1 Unlock & Pilot Active Goal (AC-V11.9-MILESTONE-01, -05)."""

from __future__ import annotations

import csv
import io
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.models import (
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.db.session import SessionLocal
from app.modules.assessment.schemas_v2 import (
    AssessmentSubmitResponse,
    CodeSandboxSubmitResponse,
    EngineeringLabReviewSubmitResponse,
    V2RecommendationResponse,
)
from app.modules.assessment.services.completion_helpers import (
    check_domain_or_goal_completed,
    finalize_learning_milestone,
)
from app.modules.assessment.services.notifications import (
    _auto_resolve_completed_action_notifications,
    emit_milestone_notification_if_needed,
)
from app.modules.recommendation.services.pilot_study import (
    export_admin_pilot_csv,
    get_admin_pilot_summary,
)
from app.shared.contracts.adapters import get_content_catalog_port

CORE_SPINE = (
    "net-internet",
    "os-basics",
    "web-http",
    "db-relational",
    "docker-containers",
    "api-rest",
)


def _create_learner(db: Session, *, cohort: str = "standard") -> UserModel:
    uid = uuid.uuid4()
    user = UserModel(
        id=uid,
        username=f"ms_{uid.hex[:10]}",
        email=f"ms_{uid.hex[:10]}@example.test",
        display_name="Milestone Test Learner",
        password_hash="not-used-in-test",
        role="learner",
        cohort_type=cohort,
        is_active=True,
        email_verified=True,
    )
    db.add(user)
    db.flush()
    return user


def _cleanup_user(uid: uuid.UUID) -> None:
    with SessionLocal() as db:
        db.execute(delete(UserNotificationModel).where(UserNotificationModel.user_id == uid))
        db.execute(delete(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == uid))
        db.execute(delete(UserLearningPathModel).where(UserLearningPathModel.user_id == uid))
        user = db.get(UserModel, uid)
        if user is not None:
            db.delete(user)
        db.commit()


def _upsert_comp(db: Session, uid: uuid.UUID, slug: str, depth: float, tier: int = 5) -> None:
    now = datetime.now(UTC)
    existing = db.get(UserNodeCompetencyModel, (uid, slug))
    if existing is None:
        existing = UserNodeCompetencyModel(
            user_id=uid,
            concept_slug=slug,
            depth_level_norm=depth,
            peak_depth_level_norm=depth,
            depth_label="Proficient" if depth >= 0.75 else "Surface",
            confidence=0.85,
            stability_s=5.0,
            last_practiced_at=now,
            playbook_completed_at=now,
            code_practice_score=1.0 if depth >= 1.0 else 0.0,
            highest_verified_tier=tier if depth >= 0.75 else 1,
        )
        db.add(existing)
    else:
        existing.depth_level_norm = depth
        existing.peak_depth_level_norm = max(existing.peak_depth_level_norm, depth)
        existing.highest_verified_tier = max(existing.highest_verified_tier, tier if depth >= 0.75 else 1)
    db.flush()


def test_se_phase1_complete_notification_and_dedupe() -> None:
    """AC-V11.9-MILESTONE-01: emits unread phase_unlock once when 6/6 Core Spine reach >= 0.75."""
    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="backend",
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            for slug in CORE_SPINE[:5]:
                _upsert_comp(db, uid, slug, 0.75)
            _upsert_comp(db, uid, CORE_SPINE[5], 0.50, tier=2)
            db.commit()

            catalog = get_content_catalog_port(db)
            # 5/6 done -> no notification yet
            res5 = finalize_learning_milestone(
                db,
                user_id=uid,
                domain_slug="backend",
                concept_slug=CORE_SPINE[4],
                concept_title="Docker Containers",
                depth_before=0.50,
                depth_after=0.75,
                has_lab=True,
                catalog=catalog,
            )
            assert len(res5) == 4
            assert res5[3] is False
            notif_before = db.scalars(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid,
                    UserNotificationModel.dedupe_key == "se_phase1_complete",
                )
            ).all()
            assert len(notif_before) == 0

            # 6th Core Spine reaches 0.75 -> emits unread phase_unlock
            _upsert_comp(db, uid, CORE_SPINE[5], 0.75)
            res6 = finalize_learning_milestone(
                db,
                user_id=uid,
                domain_slug="backend",
                concept_slug=CORE_SPINE[5],
                concept_title="RESTful API",
                depth_before=0.50,
                depth_after=0.75,
                has_lab=True,
                catalog=catalog,
            )
            assert res6[3] is True
            db.commit()

            # Re-running does not duplicate notification
            finalize_learning_milestone(
                db,
                user_id=uid,
                domain_slug="backend",
                concept_slug=CORE_SPINE[5],
                concept_title="RESTful API",
                depth_before=0.50,
                depth_after=0.75,
                has_lab=True,
                catalog=catalog,
            )
            db.commit()

            notifs = db.scalars(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid,
                    UserNotificationModel.dedupe_key == "se_phase1_complete",
                )
            ).all()
            assert len(notifs) == 1
            assert notifs[0].category == "phase_unlock"
            assert notifs[0].is_read is False
            assert notifs[0].action_url == "/se-roadmap"
    finally:
        if uid is not None:
            _cleanup_user(uid)


def test_se_phase1_notification_auto_resolves_on_switch_or_spec_start() -> None:
    """AC-V11.9-MILESTONE-01: auto-resolves se_phase1_complete when switching goal or starting Phase 2."""
    uid1: uuid.UUID | None = None
    uid2: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            # Case 1: learner switched active goal away from se_adaptive
            u1 = _create_learner(db)
            uid1 = u1.id
            db.add(
                UserLearningPathModel(
                    user_id=uid1,
                    domain_slug="backend",
                    goal_blueprint_slug="backend-microservices",
                    path_mode="focused_domain",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            db.add(
                UserNotificationModel(
                    id=uuid.uuid4(),
                    user_id=uid1,
                    category="phase_unlock",
                    severity="success",
                    title="Hoàn thành Pha 1",
                    body="Mở khóa Pha 2",
                    action_url="/se-roadmap",
                    dedupe_key="se_phase1_complete",
                    is_read=False,
                )
            )
            db.flush()
            _auto_resolve_completed_action_notifications(db, uid1)
            db.commit()

            n1 = db.scalar(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid1,
                    UserNotificationModel.dedupe_key == "se_phase1_complete",
                )
            )
            assert n1 is not None and n1.is_read is True

            # Case 2: learner stayed on se_adaptive and reached depth >= 0.25 on a non-Core-Spine node
            u2 = _create_learner(db)
            uid2 = u2.id
            db.add(
                UserLearningPathModel(
                    user_id=uid2,
                    domain_slug="backend",
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            _upsert_comp(db, uid2, "fe-dom-events", 0.25, tier=1)
            db.add(
                UserNotificationModel(
                    id=uuid.uuid4(),
                    user_id=uid2,
                    category="phase_unlock",
                    severity="success",
                    title="Hoàn thành Pha 1",
                    body="Mở khóa Pha 2",
                    action_url="/se-roadmap",
                    dedupe_key="se_phase1_complete",
                    is_read=False,
                )
            )
            db.flush()
            _auto_resolve_completed_action_notifications(db, uid2)
            db.commit()

            n2 = db.scalar(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid2,
                    UserNotificationModel.dedupe_key == "se_phase1_complete",
                )
            )
            assert n2 is not None and n2.is_read is True
    finally:
        if uid1 is not None:
            _cleanup_user(uid1)
        if uid2 is not None:
            _cleanup_user(uid2)


def test_response_schemas_and_cross_cluster_se_domain_completed() -> None:
    """AC-V11.9-MILESTONE-03: schemas expose flags defaulting False and cross-cluster completion resolves active se_adaptive."""
    assert "domain_completed" in AssessmentSubmitResponse.model_fields
    assert "se_phase1_completed" in AssessmentSubmitResponse.model_fields
    assert "domain_completed" in CodeSandboxSubmitResponse.model_fields
    assert "se_phase1_completed" in CodeSandboxSubmitResponse.model_fields
    assert "domain_completed" in EngineeringLabReviewSubmitResponse.model_fields
    assert "se_phase1_completed" in EngineeringLabReviewSubmitResponse.model_fields

    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            # Active se_adaptive path stored on domain_slug='backend'
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="backend",
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            catalog = get_content_catalog_port(db)
            # Master all frontend nodes only (not full 33-node SE graph)
            fe_topo = catalog.get_domain_topology("frontend")
            assert fe_topo is not None
            for node in fe_topo.nodes:
                _upsert_comp(db, uid, node.concept_slug, 1.0)
            db.commit()

            # Should check active se_adaptive unified graph (False), NOT just frontend domain (True)
            assert check_domain_or_goal_completed(db, uid, "frontend", catalog) is False

            # 100% se_adaptive notification uses /se-roadmap and canonical title
            emit_milestone_notification_if_needed(
                db,
                user_id=uid,
                domain_slug="testing_qa",
                concept_slug="qa-e2e-cypress",
                concept_title="E2E Testing",
                depth_before=0.75,
                depth_after=1.0,
                has_lab=True,
                domain_completed=True,
            )
            db.commit()
            se_done_notif = db.scalar(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid,
                    UserNotificationModel.dedupe_key == "domain_complete:se_adaptive",
                )
            )
            assert se_done_notif is not None
            assert se_done_notif.action_url == "/se-roadmap"
            assert "Kỹ sư Phần mềm Toàn diện" in se_done_notif.title

            # Recommendation response exposes se_phase1_transition_pending defaulting False
            assert "se_phase1_transition_pending" in V2RecommendationResponse.model_fields
            assert V2RecommendationResponse.model_fields["se_phase1_transition_pending"].default is False
    finally:
        if uid is not None:
            _cleanup_user(uid)


def test_se_phase1_skipped_for_returning_learner_who_started_spec() -> None:
    """Gate 3 fix: returning learner with prior Phase 2 progress does not get stale se_phase1_complete."""
    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db)
            uid = user.id
            db.add(
                UserLearningPathModel(
                    user_id=uid,
                    domain_slug="backend",
                    goal_blueprint_slug="fresher-se-core",
                    path_mode="se_adaptive",
                    goal_type="full_domain",
                    target_concept_slugs_json=[],
                    weekly_minutes=240,
                    active_graph_version=1,
                    status="active",
                )
            )
            for slug in CORE_SPINE:
                _upsert_comp(db, uid, slug, 0.75)
            _upsert_comp(db, uid, "fe-dom-events", 0.25, tier=1)
            db.commit()

            catalog = get_content_catalog_port(db)
            res = finalize_learning_milestone(
                db,
                user_id=uid,
                domain_slug="backend",
                concept_slug=CORE_SPINE[5],
                concept_title="RESTful API",
                depth_before=0.50,
                depth_after=0.75,
                has_lab=True,
                catalog=catalog,
            )
            assert res[3] is False
            notif = db.scalar(
                select(UserNotificationModel).where(
                    UserNotificationModel.user_id == uid,
                    UserNotificationModel.dedupe_key == "se_phase1_complete",
                )
            )
            assert notif is None
    finally:
        if uid is not None:
            _cleanup_user(uid)


def test_pilot_study_separates_active_goal_from_paused_history() -> None:
    """AC-V11.9-MILESTONE-05: Pilot summary and CSV return active_goal_blueprint with active first."""
    uid: uuid.UUID | None = None
    try:
        with SessionLocal() as db:
            user = _create_learner(db, cohort="pilot")
            uid = user.id
            now = datetime.now(UTC)
            db.add_all(
                [
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="backend",
                        goal_blueprint_slug="fresher-se-core",
                        path_mode="se_adaptive",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        weekly_minutes=240,
                        active_graph_version=1,
                        status="paused",
                        created_at=now - timedelta(days=3),
                        updated_at=now - timedelta(days=2),
                    ),
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="frontend",
                        goal_blueprint_slug="frontend-architecture",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        weekly_minutes=240,
                        active_graph_version=1,
                        status="paused",
                        created_at=now - timedelta(days=2),
                        updated_at=now - timedelta(days=1),
                    ),
                    UserLearningPathModel(
                        user_id=uid,
                        domain_slug="devops",
                        goal_blueprint_slug="quality-devops-sre",
                        path_mode="focused_domain",
                        goal_type="full_domain",
                        target_concept_slugs_json=[],
                        weekly_minutes=240,
                        active_graph_version=1,
                        status="active",
                        created_at=now - timedelta(days=1),
                        updated_at=now,
                    ),
                ]
            )
            db.commit()

            summary = get_admin_pilot_summary(db)
            matched = [c for c in summary["case_studies"] if c["id"] == str(uid)]
            assert len(matched) == 1
            case = matched[0]
            assert case["active_goal_blueprint"] == "quality-devops-sre"
            assert case["goal_blueprints"][0] == "quality-devops-sre"
            assert set(case["goal_blueprints"]) == {
                "quality-devops-sre",
                "fresher-se-core",
                "frontend-architecture",
            }

            csv_text = export_admin_pilot_csv(db)
            rows = list(csv.DictReader(io.StringIO(csv_text)))
            csv_row = next(r for r in rows if r["user_id"] == str(uid))
            assert csv_row["active_goal_blueprint"] == "quality-devops-sre"
    finally:
        if uid is not None:
            _cleanup_user(uid)
