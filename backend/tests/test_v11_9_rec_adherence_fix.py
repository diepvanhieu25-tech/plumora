"""TDD behavioral tests for Recommendation Adherence tracking fix (AC-V11.9-ADHERENCE-01..04)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select

from app.db.models import RecommendationLogModel, RlExperienceBufferModel
from app.db.session import SessionLocal
from app.modules.assessment.schemas_v2 import V2RecommendationResponse, V2RecommendedAction
from app.modules.recommendation.repository import persist_competency_experience_in_tx
from app.modules.recommendation.services.feature_store import _record_recommendation_log_safe
from app.modules.recommendation.services.rl_diagnostics import get_admin_rl_analytics_v5


def _make_rec_response(domain_slug: str, concept_slug: str, learning_mode: str) -> V2RecommendationResponse:
    return V2RecommendationResponse(
        domain_slug=domain_slug,
        status="active",
        recommended_action=V2RecommendedAction(
            concept_slug=concept_slug,
            title=concept_slug,
            tier=1,
            learning_mode=learning_mode,
            reason_vi="Khuyến nghị kiểm thử.",
        ),
        policy_source="gnn_ppo",
        state_source="redis_cache",
        guardrail_applied=False,
        retention_alert=False,
        checkpoint_sha256="a" * 64,
        behavior_prob=0.82,
        predicted_value_v=0.75,
    )


def _experience_payload(
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    action_mode: str,
    *,
    occurred_at: datetime | None = None,
) -> dict[str, object]:
    payload: dict[str, object] = {
        "user_id": str(user_id),
        "domain_slug": domain_slug,
        "concept_slug": concept_slug,
        "action_mode": action_mode,
        "reward": 1.0,
        "obs_before": {"nodes": [], "node_order": []},
        "obs_after": {"nodes": [], "node_order": []},
        "graph_version": 1,
        "content_version": 1,
        "goal_mastered": False,
        "cohort_type": "standard",
    }
    if occurred_at is not None:
        payload["occurred_at"] = occurred_at.isoformat()
    return payload


def _cleanup_user_rows(user_id: uuid.UUID) -> None:
    with SessionLocal() as db:
        db.execute(delete(RlExperienceBufferModel).where(RlExperienceBufferModel.user_id == user_id))
        db.execute(delete(RecommendationLogModel).where(RecommendationLogModel.user_id == user_id))
        db.commit()


def test_se_adaptive_pending_matches_subcluster_completion() -> None:
    """AC-V11.9-ADHERENCE-01: se_adaptive pending matches backend completion as followed."""
    uid = uuid.uuid4()
    try:
        with SessionLocal() as db:
            rec_id = uuid.uuid4()
            db.add(
                RecommendationLogModel(
                    id=rec_id,
                    user_id=uid,
                    domain_slug="se_adaptive",
                    recommended_concept_slug="net-internet",
                    recommended_mode="Learn_New",
                    state_version=1,
                    graph_version=1,
                    policy_source="gnn_ppo",
                    state_source="redis_cache",
                    guardrail_applied=False,
                    unmasked_valid=True,
                    predicted_value_v=0.7,
                    behavior_prob=0.8,
                    outcome_status="pending",
                    checkpoint_sha256="a" * 64,
                )
            )
            db.commit()

            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "backend", "net-internet", "Learn_New"),
            )
            db.commit()

            row = db.get(RecommendationLogModel, rec_id)
            assert row is not None
            assert row.outcome_status == "followed"
            assert row.resolved_at is not None

            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 1.0
    finally:
        _cleanup_user_rows(uid)


def test_new_recommendation_supersedes_older_pending_preventing_false_override() -> None:
    """AC-V11.9-ADHERENCE-02: Supersede older pending rows on new rec; no false override on next step."""
    uid = uuid.uuid4()
    try:
        with SessionLocal() as db:
            _record_recommendation_log_safe(
                db,
                uid,
                _make_rec_response("frontend", "fe-dom-events", "Deep_Probe"),
                state_version=1,
            )
            _record_recommendation_log_safe(
                db,
                uid,
                _make_rec_response("frontend", "net-internet", "Learn_New"),
                state_version=2,
            )

            rows = list(
                db.scalars(
                    select(RecommendationLogModel)
                    .where(RecommendationLogModel.user_id == uid)
                    .order_by(RecommendationLogModel.state_version.asc())
                ).all()
            )
            assert len(rows) == 2
            assert rows[0].outcome_status == "superseded"
            assert rows[0].resolved_at is not None
            assert rows[1].outcome_status == "pending"

            # Completing the latest active recommendation resolves it to followed
            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "frontend", "net-internet", "Learn_New"),
            )
            db.commit()

            # Continuing sequentially to Deep_Probe without asking for a new recommendation
            # must NOT resurrect the old fe-dom-events log as overridden.
            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "frontend", "net-internet", "Deep_Probe"),
            )
            db.commit()

            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 1.0
    finally:
        _cleanup_user_rows(uid)


def test_genuine_override_still_marked_overridden() -> None:
    """AC-V11.9-ADHERENCE-03: Completing a different concept/mode still counts as overridden."""
    uid = uuid.uuid4()
    try:
        with SessionLocal() as db:
            rec_id = uuid.uuid4()
            db.add(
                RecommendationLogModel(
                    id=rec_id,
                    user_id=uid,
                    domain_slug="backend",
                    recommended_concept_slug="net-internet",
                    recommended_mode="Learn_New",
                    state_version=1,
                    graph_version=1,
                    policy_source="gnn_ppo",
                    state_source="redis_cache",
                    guardrail_applied=False,
                    unmasked_valid=True,
                    predicted_value_v=0.6,
                    behavior_prob=0.75,
                    outcome_status="pending",
                    checkpoint_sha256="a" * 64,
                )
            )
            db.commit()

            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "backend", "os-basics", "Learn_New"),
            )
            db.commit()

            row = db.get(RecommendationLogModel, rec_id)
            assert row is not None
            assert row.outcome_status == "overridden"
            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 0.0
    finally:
        _cleanup_user_rows(uid)


def test_dual_pending_se_adaptive_and_subcluster_resolves_once_without_double_count() -> None:
    """AC-V11.9-ADHERENCE-01..03: Dual pending rows resolve to 1 followed + 1 superseded."""
    uid = uuid.uuid4()
    try:
        now = datetime.now(UTC)
        with SessionLocal() as db:
            se_id = uuid.uuid4()
            be_id = uuid.uuid4()
            db.add_all(
                [
                    RecommendationLogModel(
                        id=se_id,
                        user_id=uid,
                        domain_slug="se_adaptive",
                        recommended_concept_slug="net-internet",
                        recommended_mode="Learn_New",
                        state_version=1,
                        graph_version=1,
                        policy_source="gnn_ppo",
                        state_source="redis_cache",
                        guardrail_applied=False,
                        unmasked_valid=True,
                        predicted_value_v=0.7,
                        behavior_prob=0.8,
                        outcome_status="pending",
                        checkpoint_sha256="a" * 64,
                        created_at=now - timedelta(seconds=10),
                    ),
                    RecommendationLogModel(
                        id=be_id,
                        user_id=uid,
                        domain_slug="backend",
                        recommended_concept_slug="os-basics",
                        recommended_mode="Learn_New",
                        state_version=2,
                        graph_version=1,
                        policy_source="gnn_ppo",
                        state_source="redis_cache",
                        guardrail_applied=False,
                        unmasked_valid=True,
                        predicted_value_v=0.65,
                        behavior_prob=0.7,
                        outcome_status="pending",
                        checkpoint_sha256="a" * 64,
                        created_at=now,
                    ),
                ]
            )
            db.commit()

            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "backend", "net-internet", "Learn_New"),
            )
            db.commit()

            se_row = db.get(RecommendationLogModel, se_id)
            be_row = db.get(RecommendationLogModel, be_id)
            assert se_row is not None and be_row is not None
            assert se_row.outcome_status == "followed"
            assert be_row.outcome_status == "superseded"

            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 1.0
    finally:
        _cleanup_user_rows(uid)


def test_outbox_race_recovers_superseded_followed_rec_and_preserves_next_pending() -> None:
    """AC-V11.9-ADHERENCE-04: Delayed outbox recovers pre-action superseded rec without touching next pending."""
    uid = uuid.uuid4()
    try:
        with SessionLocal() as db:
            # 1. AI serves R1 before learner finishes step
            _record_recommendation_log_safe(
                db,
                uid,
                _make_rec_response("se_adaptive", "api-rest", "Deep_Probe"),
                state_version=1,
            )
            t_completed = datetime.now(UTC)

            # 2. Frontend refetches R2 immediately (before outbox delivers R1's completion)
            _record_recommendation_log_safe(
                db,
                uid,
                _make_rec_response("se_adaptive", "db-nosql", "Learn_New"),
                state_version=2,
            )
            r1 = db.scalars(
                select(RecommendationLogModel).where(
                    RecommendationLogModel.user_id == uid,
                    RecommendationLogModel.recommended_concept_slug == "api-rest",
                )
            ).one()
            r2 = db.scalars(
                select(RecommendationLogModel).where(
                    RecommendationLogModel.user_id == uid,
                    RecommendationLogModel.recommended_concept_slug == "db-nosql",
                )
            ).one()
            assert r1.outcome_status == "superseded"
            assert r2.outcome_status == "pending"

            # 3. Delayed outbox delivers api-rest Deep_Probe completion occurred at t_completed
            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "backend", "api-rest", "Deep_Probe", occurred_at=t_completed),
            )
            db.commit()
            db.refresh(r1)
            db.refresh(r2)

            assert r1.outcome_status == "followed"
            assert r2.outcome_status == "pending"

            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 1.0
    finally:
        _cleanup_user_rows(uid)


def test_outbox_race_honestly_marks_overridden_without_corrupting_next_pending() -> None:
    """AC-V11.9-ADHERENCE-04: Delayed outbox honestly marks pre-action rec overridden & preserves next pending."""
    uid = uuid.uuid4()
    try:
        with SessionLocal() as db:
            _record_recommendation_log_safe(
                db,
                uid,
                _make_rec_response("se_adaptive", "api-rest", "Deep_Probe"),
                state_version=1,
            )
            t_completed = datetime.now(UTC)
            _record_recommendation_log_safe(
                db,
                uid,
                _make_rec_response("se_adaptive", "db-nosql", "Learn_New"),
                state_version=2,
            )

            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(
                    uid, "devops", "docker-containers", "Learn_New", occurred_at=t_completed
                ),
            )
            db.commit()

            r1 = db.scalars(
                select(RecommendationLogModel).where(
                    RecommendationLogModel.user_id == uid,
                    RecommendationLogModel.recommended_concept_slug == "api-rest",
                )
            ).one()
            r2 = db.scalars(
                select(RecommendationLogModel).where(
                    RecommendationLogModel.user_id == uid,
                    RecommendationLogModel.recommended_concept_slug == "db-nosql",
                )
            ).one()
            assert r1.outcome_status == "overridden"
            assert r2.outcome_status == "pending"

            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 0.0
    finally:
        _cleanup_user_rows(uid)


def test_delayed_outbox_drain_does_not_resurrect_dual_pending_superseded_row() -> None:
    """AC-V11.9-ADHERENCE-04: Supersede uses occurred_at so later delayed event never resurrects stale row."""
    uid = uuid.uuid4()
    try:
        with SessionLocal() as db:
            now = datetime.now(UTC)
            r0_id, r1_id = uuid.uuid4(), uuid.uuid4()
            db.add_all(
                [
                    RecommendationLogModel(
                        id=r0_id,
                        user_id=uid,
                        domain_slug="backend",
                        recommended_concept_slug="os-basics",
                        recommended_mode="Learn_New",
                        state_version=1,
                        graph_version=1,
                        policy_source="gnn_ppo",
                        state_source="redis_cache",
                        guardrail_applied=False,
                        unmasked_valid=True,
                        predicted_value_v=0.6,
                        behavior_prob=0.7,
                        outcome_status="pending",
                        checkpoint_sha256="a" * 64,
                        created_at=now - timedelta(seconds=20),
                    ),
                    RecommendationLogModel(
                        id=r1_id,
                        user_id=uid,
                        domain_slug="se_adaptive",
                        recommended_concept_slug="api-rest",
                        recommended_mode="Deep_Probe",
                        state_version=2,
                        graph_version=1,
                        policy_source="gnn_ppo",
                        state_source="redis_cache",
                        guardrail_applied=False,
                        unmasked_valid=True,
                        predicted_value_v=0.75,
                        behavior_prob=0.85,
                        outcome_status="pending",
                        checkpoint_sha256="a" * 64,
                        created_at=now - timedelta(seconds=15),
                    ),
                ]
            )
            db.commit()

            # E1 occurred at now-10s (consumed late at `now`); E2 occurred at now-5s (consumed after E1)
            t1 = now - timedelta(seconds=10)
            t2 = now - timedelta(seconds=5)
            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "backend", "api-rest", "Deep_Probe", occurred_at=t1),
            )
            db.commit()
            persist_competency_experience_in_tx(
                db,
                uuid.uuid4(),
                _experience_payload(uid, "backend", "api-rest", "Code_Practice", occurred_at=t2),
            )
            db.commit()

            r0 = db.get(RecommendationLogModel, r0_id)
            r1 = db.get(RecommendationLogModel, r1_id)
            assert r0 is not None and r1 is not None
            assert r1.outcome_status == "followed"
            assert r0.outcome_status == "superseded"
            assert r0.resolved_at is None

            analytics = get_admin_rl_analytics_v5(db, user_id=uid)
            assert analytics["follow_through_rate"] == 1.0
    finally:
        _cleanup_user_rows(uid)
