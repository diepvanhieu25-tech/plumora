"""Shared competency, Ebbinghaus retention, and observation helpers for Assessment services."""


from __future__ import annotations

import json
import logging
import uuid
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

import redis
from fastapi import HTTPException, status
from plumora_rl.domain import (
    EbbinghausMemoryModel,
)
from sqlalchemy import desc, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, settings
from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.redis_pool import get_redis_client
from app.modules.assessment.graders_registry import TaskGraderRegistry
from app.modules.assessment.rubric_grader import (
    CircuitBreakerRubricService,
    DeterministicRubricGrader,
    LlmRubricGraderAdapter,
)
from app.modules.assessment.sandbox_worker import (
    IsolatedSandboxWorkerAdapter,
)
from app.modules.assessment.schemas_v2 import (
    AssessmentStartResponse,
    DepthStepItem,
    UpdatedCompetencyOut,
)
from app.modules.auth.security import _can_query_users_table
from app.shared.contracts.dtos import ConceptNodeDTO, DepthQuestionDTO
from app.shared.contracts.ports import ContentCatalogPort
from app.shared.ebbinghaus import (
    INITIAL_STABILITY_DAYS,
    compute_elapsed_days,
    compute_next_review_due_at,
    compute_retention,
    is_review_needed,
)

_RUBRIC_SERVICE = CircuitBreakerRubricService(
    primary=LlmRubricGraderAdapter(),
    fallback=DeterministicRubricGrader(),
    failure_threshold=2,
)
_GRADER_REGISTRY = TaskGraderRegistry(_RUBRIC_SERVICE)
_SANDBOX_WORKER = IsolatedSandboxWorkerAdapter()


logger = logging.getLogger(__name__)


def _bump_user_state_version_if_accessible(db: Session, user_id: uuid.UUID) -> None:
    """Increment auth_svc.users.state_version in monolith mode; zero-error no-op under schema isolation."""
    if not _can_query_users_table(db):
        return
    try:
        with db.begin_nested():
            user_row = db.get(UserModel, user_id)
            if user_row is not None:
                user_row.state_version += 1
    except SQLAlchemyError:
        pass


def _invalidate_user_competency_cache(user_id: uuid.UUID) -> None:
    """Immediately delete Redis plumora:raw_comp_state:{user_id}:* keys after competency COMMIT (REM-03)."""
    try:
        client = get_redis_client(settings.redis_url, decode_responses=True, socket_timeout=0.2)
        keys = [
            str(k)
            for k in client.scan_iter(match=f"plumora:raw_comp_state:{user_id}:*", count=50)
        ]
        if keys:
            client.delete(*keys)
    except (redis.RedisError, OSError) as exc:
        logger.warning("Failed to invalidate Redis competency cache for user %s: %s", user_id, exc)


def _get_or_create_competency(
    db: Session,
    user_id: uuid.UUID,
    concept_slug: str,
) -> UserNodeCompetencyModel:
    comp = db.get(UserNodeCompetencyModel, (user_id, concept_slug))
    if comp is None:
        comp = UserNodeCompetencyModel(
            user_id=user_id,
            concept_slug=concept_slug,
            depth_level_norm=0.0,
            peak_depth_level_norm=0.0,
            depth_label="Untested / Below Surface",
            confidence=0.0,
            stability_s=INITIAL_STABILITY_DAYS,
            last_practiced_at=None,
            playbook_completed_at=None,
            code_practice_score=0.0,
        )
        db.add(comp)
        db.flush()
    return comp


def _compute_real_retention(comp: UserNodeCompetencyModel) -> float:
    if (
        comp.last_practiced_at is not None
        and comp.depth_level_norm >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION
    ):
        dt = compute_elapsed_days(comp.last_practiced_at, 0.0)
        return compute_retention(dt, comp.stability_s)
    return 1.0


def _build_competency_out(
    comp: UserNodeCompetencyModel,
    *,
    stability_before: float | None = None,
) -> UpdatedCompetencyOut:
    ret_now = _compute_real_retention(comp)
    next_due = compute_next_review_due_at(
        comp.last_practiced_at, comp.stability_s, comp.depth_level_norm
    )
    return UpdatedCompetencyOut(
        depth_level_norm=round(comp.depth_level_norm, 4),
        effective_mastery=round(comp.depth_level_norm * ret_now, 4),
        depth_label=comp.depth_label,
        confidence=round(comp.confidence, 4),
        stability_s=round(comp.stability_s, 4),
        stability_s_before=round(stability_before, 4) if stability_before is not None else None,
        stability_s_after=round(comp.stability_s, 4),
        retention_ebbinghaus=round(ret_now, 4),
        next_review_due_at=next_due,
        highest_verified_tier=int(getattr(comp, "highest_verified_tier", 0) or 0),
        placement_cleared=bool(getattr(comp, "placement_cleared", False)),
    )


def _check_concept_eligible(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str | None,
    concept_slug: str,
    catalog: ContentCatalogPort,
) -> ConceptNodeDTO:
    node: ConceptNodeDTO | None = None
    if domain_slug:
        topo = catalog.get_domain_topology(domain_slug)
        if topo is not None:
            node = next((n for n in topo.nodes if n.concept_slug == concept_slug), None)
    if node is None:
        bundle = catalog.get_concept_bundle(concept_slug)
        if bundle is not None:
            node = bundle.node
    if node is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "CONCEPT_NOT_FOUND", "message": f"Concept '{concept_slug}' not found."},
        )

    if node.prerequisites:
        prereq_rows = db.scalars(
            select(UserNodeCompetencyModel).where(
                UserNodeCompetencyModel.user_id == user_id,
                UserNodeCompetencyModel.concept_slug.in_(node.prerequisites),
            )
        ).all()
        prereq_map = {r.concept_slug: r for r in prereq_rows}
        for prereq_slug in node.prerequisites:
            comp = prereq_map.get(prereq_slug)
            cleared = bool(getattr(comp, "placement_cleared", False)) if comp is not None else False
            if comp is None or (comp.depth_level_norm < 0.75 and not cleared):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "error_code": "CONCEPT_LOCKED",
                        "message": f"Prerequisite '{prereq_slug}' must reach Deep Understanding (>= 0.75) or pass Placement first.",
                    },
                )
    return node


@lru_cache(maxsize=1)
def _load_cluster_by_slug() -> dict[str, str]:
    p = REPO_ROOT / "backend" / "app" / "seed" / "master_se_dag.json"
    if not p.exists():
        return {}
    raw = json.loads(p.read_text(encoding="utf-8"))
    return {str(c["slug"]): str(c.get("cluster") or "core") for c in raw.get("canonical_concepts", [])}


def _build_domain_obs_snapshot(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str | None,
    catalog: ContentCatalogPort,
    nodes: tuple[ConceptNodeDTO, ...] | None = None,
    *,
    target_concept_slug: str | None = None,
) -> dict[str, Any]:
    """Build 14-dim domain observation snapshot (before/after) matching plumora_rl.NodeFeatureIdx."""
    if not domain_slug:
        return {"domain_slug": "", "node_order": [], "action_node_idx": None, "nodes": []}
    topo_resolved = catalog.get_domain_topology(domain_slug) if nodes is None else None
    if nodes is None:
        domain_nodes = topo_resolved.nodes if topo_resolved is not None else ()
    else:
        domain_nodes = nodes
    if not domain_nodes:
        return {"domain_slug": domain_slug, "node_order": [], "action_node_idx": None, "nodes": []}

    goal_subgraph: set[str] | None = None
    try:
        lp = db.scalars(
            select(UserLearningPathModel).where(
                UserLearningPathModel.user_id == user_id,
                UserLearningPathModel.domain_slug == domain_slug,
            )
        ).first()
        if lp is not None and lp.goal_type == "target_concept" and lp.target_concept_slugs_json:
            from app.modules.assessment.services.learning_path import compute_goal_subgraph_slugs
            from app.shared.contracts.dtos import DomainTopologyDTO

            topo_for_goal = topo_resolved or DomainTopologyDTO(
                domain_slug=domain_slug,
                title=domain_slug,
                nodes=tuple(domain_nodes),
            )
            goal_subgraph = set(
                compute_goal_subgraph_slugs(topo_for_goal, [str(s) for s in lp.target_concept_slugs_json])
            )
    except SQLAlchemyError:
        goal_subgraph = None

    slugs = [n.concept_slug for n in domain_nodes]
    comp_rows = db.scalars(
        select(UserNodeCompetencyModel).where(
            UserNodeCompetencyModel.user_id == user_id,
            UserNodeCompetencyModel.concept_slug.in_(slugs),
        )
    ).all()
    comp_map = {r.concept_slug: r for r in comp_rows}
    cluster_map = _load_cluster_by_slug()
    att_rows = db.scalars(
        select(AttemptRecordModel)
        .where(AttemptRecordModel.user_id == user_id)
        .order_by(desc(AttemptRecordModel.created_at))
        .limit(120)
    ).all()
    fatigue_sig = round(min(1.0, sum(1 for r in att_rows[:4] if not bool(r.passed)) / 4.0), 4) if att_rows else 0.0
    c_counts: dict[str, tuple[int, int]] = {}
    all_p, all_t = 0, 0
    for r in att_rows:
        p_inc = 1 if bool(r.passed) else 0
        all_p += p_inc
        all_t += 1
        ck = cluster_map.get(str(r.concept_slug), domain_slug)
        prev_p, prev_t = c_counts.get(ck, (0, 0))
        c_counts[ck] = (prev_p + p_inc, prev_t + 1)

    node_entries: list[dict[str, Any]] = []
    action_node_idx: int | None = None
    for idx, n in enumerate(domain_nodes):
        if target_concept_slug and n.concept_slug == target_concept_slug:
            action_node_idx = idx
        c = comp_map.get(n.concept_slug)
        depth = float(c.depth_level_norm) if c else 0.0
        conf = float(c.confidence) if c else 0.0
        ret = _compute_real_retention(c) if c is not None else 1.0
        needs_rev = 1.0 if (c is not None and is_review_needed(depth, ret)) else 0.0
        elig = (
            1.0
            if all(
                (
                    comp_map.get(p) is not None
                    and (
                        comp_map[p].depth_level_norm >= 0.75
                        or bool(getattr(comp_map[p], "placement_cleared", False))
                    )
                )
                for p in n.prerequisites
            )
            else 0.0
        )
        code_sc = float(c.code_practice_score) if c else 0.0
        is_goal = 1.0 if (goal_subgraph is None or n.concept_slug in goal_subgraph) else 0.0
        is_shared = 1.0 if n.is_shared else 0.0
        fail_streak_norm = round(min(1.0, float(c.fail_streak) / 3.0), 4) if c else 0.0
        hint_rate = float(c.hint_usage_rate) if c else 0.0
        avg_lat = float(c.avg_latency_ms) if c else 0.0
        friction = round(min(1.0, 0.6 * hint_rate + 0.4 * min(1.0, avg_lat / 60000.0)), 4) if c else 0.0
        has_lab = 1.0 if n.has_code_challenge else 0.0
        ck = cluster_map.get(n.concept_slug, domain_slug)
        c_p, c_t = (all_p, all_t) if ck == "core" else c_counts.get(ck, (0, 0))
        cluster_pass = round((c_p + 1.0) / (c_t + 2.0), 4)
        feats = [
            round(depth, 4),
            round(conf, 4),
            round(ret, 4),
            elig,
            needs_rev,
            round(float(n.tier) / 4.0, 4),
            round(code_sc, 4),
            is_goal,
            is_shared,
            fail_streak_norm,
            friction,
            has_lab,
            cluster_pass,
            fatigue_sig,
        ]
        node_entries.append(
            {
                "concept_slug": n.concept_slug,
                "node_idx": idx,
                "mastery": round(depth, 4),
                "confidence": round(conf, 4),
                "retention": round(ret, 4),
                "eligible": elig,
                "needs_review": needs_rev > 0.5,
                "tier_norm": round(float(n.tier) / 4.0, 4),
                "code_score": round(code_sc, 4),
                "is_goal_path": is_goal,
                "is_shared": bool(n.is_shared),
                "fail_streak_norm": fail_streak_norm,
                "hint_latency_friction": friction,
                "has_lab": bool(n.has_code_challenge),
                "cluster_pass_rate": cluster_pass,
                "session_fatigue_signal": fatigue_sig,
                "features": feats,
            }
        )
    return {
        "domain_slug": domain_slug,
        "node_order": slugs,
        "action_node_idx": action_node_idx,
        "nodes": node_entries,
    }


def _build_step_item(q: DepthQuestionDTO) -> DepthStepItem:
    rubric_summary: list[dict[str, Any]] | None = None
    if q.rubric is not None:
        rubric_summary = [
            {"name": c["name"], "weight": c["weight"]} for c in q.rubric.criteria_json
        ]
    return DepthStepItem(
        question_id=q.id,
        depth_tier=q.depth_tier,
        task_type=q.task_type,
        prompt=q.prompt,
        options=q.options_json,
        rubric_summary=rubric_summary,
    )


def _select_question_for_tier(
    questions: tuple[DepthQuestionDTO, ...],
    target_tier: int,
    seen_ids: set[str],
) -> DepthQuestionDTO | None:
    """Select an active question for target_tier, rotating away from seen_ids on retry/review."""
    tier_qs = [q for q in questions if q.is_active and q.depth_tier == target_tier]
    if not tier_qs:
        return None
    unseen = [q for q in tier_qs if str(q.id) not in seen_ids]
    return unseen[0] if unseen else tier_qs[0]


def _resume_session_response(
    db: Session,
    *,
    sess: AssessmentSessionModel,
    concept_slug: str,
    session_mode: str,
    concept_qs: tuple[DepthQuestionDTO, ...],
) -> AssessmentStartResponse | None:
    sess_state = dict(sess.state_json or {})
    cur_qid = sess_state.get("current_question_id")
    cur_q = next(
        (cand for cand in concept_qs if cand.is_active and str(cand.id) == str(cur_qid)),
        None,
    )
    if cur_q is None:
        seen_in_sess = {str(s) for s in sess_state.get("seen_question_ids", [])}
        cur_q = _select_question_for_tier(concept_qs, sess.current_depth_tier, seen_in_sess)
        if cur_q is not None:
            seen_in_sess.add(str(cur_q.id))
            sess.state_json = {
                **sess_state,
                "current_question_id": str(cur_q.id),
                "seen_question_ids": sorted(seen_in_sess),
            }
            db.commit()
    if cur_q is None:
        return None
    prior_map = sess_state.get("passed_criteria_by_q") or {}
    prior_for_q = prior_map.get(str(cur_q.id)) if isinstance(prior_map, dict) else None
    return AssessmentStartResponse(
        session_id=sess.id,
        concept_slug=concept_slug,
        session_mode=session_mode,
        current_depth_tier=sess.current_depth_tier,
        step_item=_build_step_item(cur_q),
        session_status=sess.status,
        already_completed=False,
        attempts_used_at_tier=int(sess.consecutive_fails_at_tier),
        max_attempts_at_tier=3,
        steps_completed_in_session=int(sess.steps_completed),
        prior_criteria_status=prior_for_q if isinstance(prior_for_q, dict) else None,
    )


def resume_active_or_resolve_start_tier(
    db: Session,
    *,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    session_mode: str,
    concept_qs: tuple[DepthQuestionDTO, ...],
    comp: UserNodeCompetencyModel | None,
    force_restart: bool = False,
) -> tuple[AssessmentStartResponse | None, int]:
    """Resume active session, guard completed 5-Depth re-entry, or resolve start tier."""
    active_sessions = db.scalars(
        select(AssessmentSessionModel)
        .where(
            AssessmentSessionModel.user_id == user_id,
            AssessmentSessionModel.domain_slug == domain_slug,
            AssessmentSessionModel.concept_slug == concept_slug,
            AssessmentSessionModel.session_mode == session_mode,
            AssessmentSessionModel.status == "active",
        )
        .order_by(AssessmentSessionModel.updated_at.desc())
    ).all()

    if session_mode == "depth_probe":
        if force_restart:
            if active_sessions:
                for s in active_sessions:
                    s.status = "abandoned" if s.steps_completed == 0 else "ceiling_reached"
                    s.updated_at = datetime.now(UTC)
                db.commit()
            return None, 1

        completed_tier5 = db.scalars(
            select(AssessmentSessionModel)
            .where(
                AssessmentSessionModel.user_id == user_id,
                AssessmentSessionModel.concept_slug == concept_slug,
                AssessmentSessionModel.session_mode == "depth_probe",
                AssessmentSessionModel.status == "completed",
                AssessmentSessionModel.highest_passed_tier >= 5,
            )
            .order_by(AssessmentSessionModel.updated_at.desc())
            .limit(1)
        ).first()
        active_sess = active_sessions[0] if active_sessions else None
        if completed_tier5 is not None and (
            active_sess is None
            or active_sess.steps_completed == 0
            or completed_tier5.updated_at >= active_sess.updated_at
        ):
            if active_sessions:
                for s in active_sessions:
                    s.status = "abandoned" if s.steps_completed == 0 else "ceiling_reached"
                    s.updated_at = datetime.now(UTC)
                db.commit()
            return (
                AssessmentStartResponse(
                    session_id=completed_tier5.id,
                    concept_slug=concept_slug,
                    session_mode=session_mode,
                    current_depth_tier=5,
                    step_item=None,
                    session_status="completed",
                    already_completed=True,
                    attempts_used_at_tier=0,
                    max_attempts_at_tier=3,
                    updated_competency=_build_competency_out(comp) if comp is not None else None,
                ),
                5,
            )
        if active_sess is not None:
            resumed = _resume_session_response(
                db,
                sess=active_sess,
                concept_slug=concept_slug,
                session_mode=session_mode,
                concept_qs=concept_qs,
            )
            if resumed is not None:
                return resumed, active_sess.current_depth_tier

    if session_mode == "spaced_review":
        retry_sess = next((s for s in active_sessions if int(s.consecutive_fails_at_tier) == 1), None)
        if retry_sess is not None:
            resumed_sr = _resume_session_response(
                db,
                sess=retry_sess,
                concept_slug=concept_slug,
                session_mode=session_mode,
                concept_qs=concept_qs,
            )
            if resumed_sr is not None:
                return resumed_sr, retry_sess.current_depth_tier
        return None, 3

    max_passed = db.scalar(
        select(func.max(AssessmentSessionModel.highest_passed_tier)).where(
            AssessmentSessionModel.user_id == user_id,
            AssessmentSessionModel.concept_slug == concept_slug,
            AssessmentSessionModel.session_mode == "depth_probe",
        )
    )
    verified_max = max(
        int(max_passed or 0),
        int(getattr(comp, "highest_verified_tier", 0) or 0) if comp is not None else 0,
    )
    if 1 <= verified_max <= 4:
        return None, min(5, verified_max + 1)
    if comp is not None and comp.depth_level_norm >= 1.0 and verified_max >= 5:
        return None, 3
    if comp is not None and comp.depth_level_norm >= 0.50:
        return None, 3
    return None, 1


