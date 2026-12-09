"""FastAPI router for /api/v2 assessment, placement, playbook & code sandbox (thin router)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.dependencies import CurrentUser, DbSession, require_internal_service
from app.modules.assessment.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    LearnerDiscoveryProfileModel,
    UserLearningPathModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.modules.assessment.repository import AssessmentRepository
from app.modules.assessment.schemas_v2 import (
    AssessmentAbandonResponse,
    AssessmentStartRequest,
    AssessmentStartResponse,
    AssessmentSubmitRequest,
    AssessmentSubmitResponse,
    CodeChallengeOut,
    CodeSandboxRunRequest,
    CodeSandboxRunResponse,
    CodeSandboxSubmitRequest,
    CodeSandboxSubmitResponse,
    EngineeringLabReviewSubmitRequest,
    EngineeringLabReviewSubmitResponse,
    LearningPathUpsertRequest,
    PlacementAnswerRequest,
    PlacementAnswerResponse,
    PlacementStartResponse,
    PlaybookCompleteRequest,
    PlaybookCompleteResponse,
    ZpdFeedbackRequest,
)
from app.modules.assessment.services import (
    abandon_assessment_session,
    complete_concept_playbook,
    get_code_challenge_for_concept,
    start_depth_or_review_session,
    start_placement_session,
    submit_code_sandbox,
    submit_depth_or_review_step,
    submit_engineering_lab_review,
    submit_placement_answer,
)
from app.modules.assessment.services.code_sandbox_run import run_code_sandbox_readonly
from app.modules.assessment.services.learning_path import (
    get_active_learning_path_for_user,
    get_user_learning_path_for_domain,
    upsert_user_learning_path,
)
from app.modules.assessment.services.notifications import (
    list_user_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)
from app.modules.assessment.services.onboarding_discovery import (
    DiscoverySubmitRequest,
    get_discovery_status,
    skip_discovery,
    start_discovery_diagnostic,
    submit_discovery_diagnostic,
)
from app.shared.events.outbox import relay_pending_outbox_events

router = APIRouter(prefix="/api/v2", tags=["assessment_v2"])


class InternalCohortRequest(BaseModel):
    concept_slugs: list[str] = Field(default_factory=list, max_length=200)


def compute_authoritative_state_version(
    db: Session,
    user_id: uuid.UUID,
    rows: list[UserNodeCompetencyModel],
) -> int:
    """Compute strictly monotonic state_version from competency timestamps and attempt count."""
    attempt_cnt = AssessmentRepository(db).count_user_attempts(user_id)
    max_updated_us = max(
        (int(r.updated_at.timestamp() * 1_000_000) for r in rows if r.updated_at is not None),
        default=0,
    )
    return 1 + len(rows) + attempt_cnt + max_updated_us


@router.post(
    "/domains/{domain_slug}/concepts/{slug}/playbook/complete",
    response_model=PlaybookCompleteResponse,
)
def post_playbook_complete(
    domain_slug: str,
    slug: str,
    payload: PlaybookCompleteRequest,
    user: CurrentUser,
    db: DbSession,
) -> PlaybookCompleteResponse:
    """Mark Playbook completed (INV-SEQ-01) and optionally grade Quick Concept Check."""
    return complete_concept_playbook(db, user, domain_slug, slug, payload)


@router.post(
    "/domains/{slug}/placement/start",
    response_model=PlacementStartResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_placement_start(slug: str, user: CurrentUser, db: DbSession) -> PlacementStartResponse:
    """Start an Adaptive Placement session for a domain."""
    return start_placement_session(db, user, slug)


@router.post(
    "/domains/{slug}/placement/{session_id}/answer",
    response_model=PlacementAnswerResponse,
)
def post_placement_answer(
    slug: str,
    session_id: uuid.UUID,
    payload: PlacementAnswerRequest,
    user: CurrentUser,
    db: DbSession,
) -> PlacementAnswerResponse:
    """Submit an Adaptive Placement answer."""
    return submit_placement_answer(db, user, slug, session_id, payload)


@router.post(
    "/assessments/start",
    response_model=AssessmentStartResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_assessment_start(
    payload: AssessmentStartRequest,
    user: CurrentUser,
    db: DbSession,
) -> AssessmentStartResponse:
    """Start a 5-Depth Probing or Spaced Review session."""
    return start_depth_or_review_session(db, user, payload)


@router.post(
    "/assessments/{session_id}/submit",
    response_model=AssessmentSubmitResponse,
)
def post_assessment_submit(
    session_id: uuid.UUID,
    payload: AssessmentSubmitRequest,
    user: CurrentUser,
    db: DbSession,
) -> AssessmentSubmitResponse:
    """Submit a 5-Depth Probing or Spaced Review step."""
    return submit_depth_or_review_step(db, user, session_id, payload)


@router.post(
    "/assessments/{session_id}/abandon",
    response_model=AssessmentAbandonResponse,
)
def post_assessment_abandon(
    session_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> AssessmentAbandonResponse:
    """Abandon an active assessment session (triggers insufficient_evidence if < 2 steps)."""
    return abandon_assessment_session(db, user, session_id)


@router.get("/concepts/{slug}/code-challenge", response_model=CodeChallengeOut)
def get_code_challenge(
    slug: str,
    user: CurrentUser,
    db: DbSession,
    domain_slug: str | None = Query(default=None),
) -> CodeChallengeOut:
    """Get active public Code Sandbox challenge for a concept."""
    return get_code_challenge_for_concept(db, user, slug, domain_slug=domain_slug)


@router.post("/concepts/{slug}/code-sandbox/run", response_model=CodeSandboxRunResponse)
def post_code_sandbox_run(
    slug: str,
    payload: CodeSandboxRunRequest,
    user: CurrentUser,
    db: DbSession,
    domain_slug: str | None = Query(default=None),
) -> CodeSandboxRunResponse:
    """Read-only public test execution without persisting attempts or RL telemetry."""
    return run_code_sandbox_readonly(db, user, slug, payload, domain_slug=domain_slug)


@router.post("/concepts/{slug}/code-sandbox/submit", response_model=CodeSandboxSubmitResponse)
def post_code_sandbox_submit(
    slug: str,
    payload: CodeSandboxSubmitRequest,
    user: CurrentUser,
    db: DbSession,
    domain_slug: str | None = Query(default=None),
) -> CodeSandboxSubmitResponse:
    """Execute user code in Isolated Code Sandbox Worker."""
    return submit_code_sandbox(db, user, slug, payload, domain_slug=domain_slug)


@router.post(
    "/concepts/{slug}/engineering-lab/review-submit",
    response_model=EngineeringLabReviewSubmitResponse,
)
def post_engineering_lab_review_submit(
    slug: str,
    payload: EngineeringLabReviewSubmitRequest,
    user: CurrentUser,
    db: DbSession,
    domain_slug: str | None = Query(default=None),
) -> EngineeringLabReviewSubmitResponse:
    """Grade Interactive PR Review or Incident Triage Engineering Lab (Hướng 1)."""
    return submit_engineering_lab_review(db, user, slug, payload, domain_slug=domain_slug)


@router.get("/learning-paths/active")
def get_active_learning_path(user: CurrentUser, db: DbSession) -> dict[str, Any]:
    """Return the learner's single most recently committed SE goal path across domains."""
    return get_active_learning_path_for_user(db, user.id)


@router.get("/domains/{slug}/learning-path")
def get_domain_learning_path(slug: str, user: CurrentUser, db: DbSession) -> dict[str, Any]:
    """Read personal SE learning-path goal configuration & progress for a domain (D-44)."""
    return get_user_learning_path_for_domain(db, user.id, slug)


@router.put("/domains/{slug}/learning-path")
def put_domain_learning_path(
    slug: str,
    payload: LearningPathUpsertRequest,
    user: CurrentUser,
    db: DbSession,
) -> dict[str, Any]:
    """Create or update personal SE learning-path goal & target concepts for a domain (D-44)."""
    return upsert_user_learning_path(
        db,
        user.id,
        slug,
        goal_type=payload.goal_type,
        goal_blueprint_slug=payload.goal_blueprint_slug,
        target_concept_slugs=payload.target_concept_slugs,
        weekly_minutes=payload.weekly_minutes,
    )


@router.post("/attempts/{attempt_id}/zpd-feedback")
def post_attempt_zpd_feedback(
    attempt_id: uuid.UUID,
    payload: ZpdFeedbackRequest,
    user: CurrentUser,
    db: DbSession,
) -> dict[str, Any]:
    """Record 1-click Pilot ZPD micro-feedback (too_easy | just_right | too_hard) on an attempt (D-45)."""
    from fastapi import HTTPException

    from app.modules.assessment.models import AttemptRecordModel, UserNodeCompetencyModel
    from app.modules.assessment.services.competency_helpers import _invalidate_user_competency_cache
    from app.modules.assessment.services.telemetry_helpers import apply_zpd_feedback_telemetry

    attempt = db.get(AttemptRecordModel, attempt_id)
    if attempt is None or attempt.user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "ATTEMPT_NOT_FOUND", "message": "Attempt record not found."},
        )
    attempt.zpd_feedback = payload.zpd_feedback
    comp = db.get(UserNodeCompetencyModel, (user.id, attempt.concept_slug))
    if comp is not None:
        apply_zpd_feedback_telemetry(comp, payload.zpd_feedback)
    db.commit()
    _invalidate_user_competency_cache(user.id)
    return {"attempt_id": str(attempt.id), "zpd_feedback": attempt.zpd_feedback}


@router.get("/internal/users/{user_id}/competencies", dependencies=[Depends(require_internal_service)])
def get_user_competencies_internal(user_id: uuid.UUID, db: DbSession) -> dict[str, Any]:
    """Internal endpoint returning user competencies, monotonic state_version, placements & goal targets."""
    from sqlalchemy import desc, select

    from app.modules.assessment.models import UserLearningPathModel

    repo = AssessmentRepository(db)
    rows = repo.list_user_competencies(user_id)
    completed_placements = repo.list_completed_placement_domains(user_id)
    state_ver = compute_authoritative_state_version(db, user_id, rows)
    lp_rows = db.scalars(
        select(UserLearningPathModel)
        .where(UserLearningPathModel.user_id == user_id)
        .order_by(desc(UserLearningPathModel.updated_at))
    ).all()
    active_goal_domain: str | None = None
    active_goal_path_mode = "focused_domain"
    goal_targets_by_domain: dict[str, list[str]] = {}
    for lp in lp_rows:
        if lp.status == "active" and active_goal_domain is None:
            active_goal_domain = lp.domain_slug
            raw_mode = getattr(lp, "path_mode", None)
            if raw_mode in ("se_adaptive", "focused_domain"):
                active_goal_path_mode = raw_mode
            elif lp.goal_blueprint_slug == "fresher-se-core":
                active_goal_path_mode = "se_adaptive"
        if lp.goal_type == "target_concept" and lp.target_concept_slugs_json:
            goal_targets_by_domain[lp.domain_slug] = [str(s) for s in lp.target_concept_slugs_json]

    return {
        "user_id": str(user_id),
        "state_version": state_ver,
        "completed_placement_domains": completed_placements,
        "active_goal_domain_slug": active_goal_domain,
        "active_goal_path_mode": active_goal_path_mode,
        "goal_targets_by_domain": goal_targets_by_domain,
        "competencies": [
            {
                "concept_slug": r.concept_slug,
                "depth_level_norm": r.depth_level_norm,
                "peak_depth_level_norm": r.peak_depth_level_norm,
                "effective_mastery": r.effective_mastery,
                "uncertainty": r.uncertainty,
                "fail_streak": r.fail_streak,
                "hint_usage_rate": r.hint_usage_rate,
                "avg_latency_ms": r.avg_latency_ms,
                "depth_label": r.depth_label,
                "confidence": r.confidence,
                "stability_s": r.stability_s,
                "last_practiced_at": r.last_practiced_at.isoformat() if r.last_practiced_at else None,
                "playbook_completed_at": (
                    r.playbook_completed_at.isoformat() if r.playbook_completed_at else None
                ),
                "code_practice_score": r.code_practice_score,
                "placement_cleared": bool(getattr(r, "placement_cleared", False)),
                "highest_verified_tier": int(getattr(r, "highest_verified_tier", 0) or 0),
            }
            for r in rows
        ],
    }


@router.post("/internal/analytics/cohort", dependencies=[Depends(require_internal_service)])
def post_cohort_analytics_internal(
    payload: InternalCohortRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Internal endpoint providing bounded competency & SQL-aggregated bottleneck stats for Cohort Analytics."""
    slugs = [s.strip() for s in payload.concept_slugs if s.strip()]
    if not slugs:
        return {"competencies": [], "sessions": [], "bottlenecks": []}
    repo = AssessmentRepository(db)
    comp_rows = repo.list_cohort_competencies(slugs)
    bn_rows = repo.aggregate_cohort_bottlenecks(slugs)
    return {
        "competencies": [
            {
                "user_id": str(c.user_id),
                "concept_slug": c.concept_slug,
                "depth_level_norm": float(c.depth_level_norm),
                "highest_verified_tier": int(getattr(c, "highest_verified_tier", 0) or 0),
                "stability_s": float(c.stability_s),
                "last_practiced_at": c.last_practiced_at.isoformat() if c.last_practiced_at else None,
            }
            for c in comp_rows
        ],
        "bottlenecks": [
            {"concept_slug": c_slug, "current_depth_tier": tier_num, "count": cnt}
            for c_slug, tier_num, cnt in bn_rows
        ],
    }


@router.get("/internal/pilot-metrics", dependencies=[Depends(require_internal_service)])
def get_pilot_metrics_internal(
    db: DbSession,
    user_ids: str | None = Query(default=None),
) -> dict[str, Any]:
    """Internal read-only Pilot Study metrics from assess_svc for recommendation-ai-service."""
    from sqlalchemy import desc, select

    from app.modules.assessment.models import (
        AttemptRecordModel,
        UserLearningPathModel,
        UserNodeCompetencyModel,
    )

    parsed_ids: list[uuid.UUID] = []
    if user_ids:
        for raw_uid in user_ids.split(","):
            cleaned = raw_uid.strip()
            if not cleaned:
                continue
            try:
                parsed_ids.append(uuid.UUID(cleaned))
            except ValueError:
                continue

    comp_stmt = select(UserNodeCompetencyModel)
    att_stmt = select(AttemptRecordModel).order_by(desc(AttemptRecordModel.created_at))
    path_stmt = select(UserLearningPathModel)
    if parsed_ids:
        comp_stmt = comp_stmt.where(UserNodeCompetencyModel.user_id.in_(parsed_ids))
        att_stmt = att_stmt.where(AttemptRecordModel.user_id.in_(parsed_ids))
        path_stmt = path_stmt.where(UserLearningPathModel.user_id.in_(parsed_ids))

    comp_by_user: dict[str, list[dict[str, Any]]] = {}
    for c in db.scalars(comp_stmt.limit(5000)).all():
        comp_by_user.setdefault(str(c.user_id), []).append(
            {
                "concept_slug": c.concept_slug,
                "depth_level_norm": float(c.depth_level_norm),
                "highest_verified_tier": int(getattr(c, "highest_verified_tier", 0) or 0),
                "code_practice_score": float(c.code_practice_score),
                "fail_streak": int(c.fail_streak),
            }
        )
    attempts_by_user: dict[str, list[dict[str, Any]]] = {}
    for a in db.scalars(att_stmt.limit(5000)).all():
        attempts_by_user.setdefault(str(a.user_id), []).append(
            {
                "concept_slug": a.concept_slug,
                "attempt_type": a.attempt_type,
                "is_correct": bool(a.passed),
                "zpd_self_report": a.zpd_feedback,
                "latency_ms": a.latency_ms,
                "created_at": a.created_at.isoformat(),
            }
        )
    goals_by_user: dict[str, list[str]] = {}
    for p in db.scalars(path_stmt.limit(2000)).all():
        if p.goal_blueprint_slug:
            goals_by_user.setdefault(str(p.user_id), []).append(p.goal_blueprint_slug)
    return {
        "comp_by_user": comp_by_user,
        "attempts_by_user": attempts_by_user,
        "goals_by_user": goals_by_user,
    }


@router.get("/internal/outbox/pending-count", dependencies=[Depends(require_internal_service)])
def get_outbox_pending_count_internal(db: DbSession) -> dict[str, Any]:
    """Internal endpoint returning pending outbox event count & breakdown by event_type."""
    cnt, by_type = AssessmentRepository(db).count_pending_outbox()
    return {"pending_count": cnt, "by_event_type": by_type}


@router.post("/internal/outbox/relay", dependencies=[Depends(require_internal_service)])
def post_outbox_relay_internal(db: DbSession) -> dict[str, int]:
    """Internal endpoint triggering immediate outbox relay on assess_svc."""
    return {"relayed": relay_pending_outbox_events(db)}


@router.post("/internal/users/{user_id}/purge", dependencies=[Depends(require_internal_service)])
def post_purge_assessment_user_internal(user_id: uuid.UUID, db: DbSession) -> dict[str, Any]:
    """Internal endpoint purging all assess_svc records belonging to a deleted user (D-66 P1)."""
    counts: dict[str, int] = {}
    with db.begin_nested():
        assess_tables: tuple[tuple[str, Any], ...] = (
            ("attempt_records", AttemptRecordModel),
            ("assessment_sessions", AssessmentSessionModel),
            ("user_node_competency", UserNodeCompetencyModel),
            ("user_learning_paths", UserLearningPathModel),
            ("learner_discovery_profiles", LearnerDiscoveryProfileModel),
            ("user_notifications", UserNotificationModel),
        )
        for name, tbl in assess_tables:
            res = db.execute(delete(tbl).where(tbl.user_id == user_id))
            counts[name] = int(getattr(res, "rowcount", 0) or 0)
    db.commit()
    return {"purged": True, "counts": counts}


@router.get("/onboarding/discover/status")
def get_onboarding_discovery_status(user: CurrentUser, db: DbSession) -> dict[str, Any]:
    """Check whether learner should be prompted for Step 1 Onboarding Discovery (D-51)."""
    return get_discovery_status(db, user)


@router.post("/onboarding/discover/start")
def post_onboarding_discovery_start(user: CurrentUser, db: DbSession) -> dict[str, Any]:
    """Start Step 1 multi-cluster 10-question SE competency discovery diagnostic (D-51)."""
    del user
    return start_discovery_diagnostic(db)


@router.post("/onboarding/discover/submit")
def post_onboarding_discovery_submit(
    payload: DiscoverySubmitRequest,
    user: CurrentUser,
    db: DbSession,
) -> dict[str, Any]:
    """Submit Step 1 Discovery survey + answers and receive Top 3 transparent Goal Blueprints (D-51)."""
    return submit_discovery_diagnostic(db, user, payload)


@router.post("/onboarding/discover/skip")
def post_onboarding_discovery_skip(user: CurrentUser, db: DbSession) -> dict[str, bool]:
    """Skip Step 1 Onboarding Discovery and go straight to domain hub (D-51)."""
    return skip_discovery(db, user)


@router.get("/notifications")
def get_notifications(
    user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=25, ge=1, le=50),
) -> dict[str, Any]:
    """List persistent event-driven notifications for the current learner (D-52)."""
    return list_user_notifications(db, user, limit=limit)


@router.patch("/notifications/{notification_id}/read")
def patch_notification_read(
    notification_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> dict[str, Any]:
    """Mark a single learner notification as read (D-52)."""
    return mark_notification_read(db, user, notification_id)


@router.post("/notifications/read-all")
def post_notifications_read_all(user: CurrentUser, db: DbSession) -> dict[str, Any]:
    """Mark all learner notifications as read (D-52)."""
    return mark_all_notifications_read(db, user)
