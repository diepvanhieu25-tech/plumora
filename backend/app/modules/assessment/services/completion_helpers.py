"""Completion metadata, Code Lab re-entry history & server-side Playbook Quick Check helpers."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from plumora_rl.domain import LearningMode, MultiObjectiveRewardCalculator
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    UserNodeCompetencyModel,
)
from app.modules.assessment.depth_state_machine import (
    advance_depth_state,
    depth_label_for_norm,
    map_depth_to_competency,
)
from app.modules.assessment.graders_registry import StepGradeOutput
from app.modules.assessment.schemas_v2 import (
    DepthStepItem,
    LastPassedReviewOut,
    TutorFeedbackOut,
)
from app.modules.assessment.services.competency_helpers import (
    _build_domain_obs_snapshot,
    _build_step_item,
    _compute_real_retention,
    _select_question_for_tier,
)
from app.shared.contracts.dtos import DepthQuestionDTO
from app.shared.contracts.ports import ContentCatalogPort
from app.shared.ebbinghaus import INITIAL_STABILITY_DAYS, update_stability
from app.shared.events.internal_client import fetch_user_cohorts_map_internal
from app.shared.events.outbox import record_outbox_event_in_tx
from app.shared.playbook_sections import normalize_playbook_review_section


def emit_competency_outbox_event_in_tx(
    db: Session,
    *,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    action_mode: str,
    rl_mode: LearningMode,
    comp: UserNodeCompetencyModel,
    obs_before: dict[str, Any],
    depth_before: float,
    ret_before: float,
    code_before: float,
    step_passed: bool,
    catalog: ContentCatalogPort,
) -> None:
    """Compute multi-objective RL reward and enqueue CompetencyUpdatedEvent in current transaction."""
    obs_after = _build_domain_obs_snapshot(
        db, user_id, domain_slug, catalog, target_concept_slug=concept_slug
    )
    topo = catalog.get_domain_topology(domain_slug)
    goal_mastered = check_domain_or_goal_completed(db, user_id, domain_slug, catalog)
    from app.shared.events.internal_client import auth_service_url

    cohorts = fetch_user_cohorts_map_internal(db)
    cohort_type = cohorts.get(str(user_id)) or ("unverified_cohort" if auth_service_url() else "standard")
    reward_bd = MultiObjectiveRewardCalculator.compute(
        depth_before=depth_before, depth_after=float(comp.depth_level_norm),
        retention_before=ret_before, retention_after=_compute_real_retention(comp),
        code_before=code_before, code_after=float(comp.code_practice_score),
        mode=rl_mode, step_passed=step_passed, goal_mastered=goal_mastered,
        fail_streak_before=int(getattr(comp, "fail_streak", 0) or 0),
    )
    node_order = [str(s) for s in obs_before.get("node_order", [])] if isinstance(obs_before, dict) else []
    adj_snapshot = {"edges": [{"concept": n.concept_slug, "prereqs": list(n.prerequisites)} for n in topo.nodes]} if topo is not None else {}
    has_lab_mask = [bool(n.has_code_challenge) for n in topo.nodes] if topo is not None else []
    record_outbox_event_in_tx(
        db,
        event_type="CompetencyUpdatedEvent",
        stream_name="plumora:competency_events",
        payload={
            "user_id": str(user_id),
            "domain_slug": domain_slug,
            "concept_slug": concept_slug,
            "action_mode": action_mode,
            "action_node_idx": obs_before.get("action_node_idx") if isinstance(obs_before, dict) else None,
            "reward": reward_bd.total_reward,
            "depth_level_norm": round(comp.depth_level_norm, 4),
            "stability_s": round(comp.stability_s, 4),
            "graph_version": int(topo.graph_version) if topo is not None else 1,
            "content_version": int(topo.content_version) if topo is not None else 1,
            "goal_mastered": goal_mastered,
            "cohort_type": cohort_type,
            "node_order": node_order,
            "adj_snapshot": adj_snapshot,
            "has_lab_mask": has_lab_mask,
            "obs_before": obs_before,
            "obs_after": obs_after,
            "occurred_at": datetime.now(UTC).isoformat(),
        },
    )


def compute_unlocked_next_concepts(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    completed_slug: str,
    catalog: ContentCatalogPort,
) -> list[dict[str, str]]:
    """Return direct child concepts in domain_slug that are now eligible (prereqs >= 0.75) and < 0.75."""
    topo = catalog.get_domain_topology(domain_slug)
    if topo is None:
        return []
    comps = db.scalars(
        select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id)
    ).all()
    depth_by_slug = {c.concept_slug: float(c.depth_level_norm) for c in comps}
    cleared_slugs = {
        c.concept_slug
        for c in comps
        if c.depth_level_norm >= 0.75 or bool(getattr(c, "placement_cleared", False))
    }
    unlocked: list[dict[str, str]] = []
    for node in topo.nodes:
        if completed_slug not in node.prerequisites:
            continue
        if depth_by_slug.get(node.concept_slug, 0.0) >= 0.75:
            continue
        if all(p in cleared_slugs for p in node.prerequisites):
            unlocked.append({"slug": node.concept_slug, "title": node.title})
    return unlocked


def check_domain_or_goal_completed(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    catalog: ContentCatalogPort,
) -> bool:
    """Return True if all concepts in learner's target subgraph (or full domain) reached >= 0.75/1.0."""
    from app.modules.assessment.services.notifications import (
        resolve_active_learning_path_for_completion,
    )

    topo = catalog.get_domain_topology(domain_slug)
    if topo is None or not topo.nodes:
        return False
    lp = resolve_active_learning_path_for_completion(db, user_id, domain_slug)
    target_slugs: set[str] | None = None
    if lp is not None and lp.goal_type == "target_concept" and lp.target_concept_slugs_json:
        from app.modules.assessment.services.learning_path import compute_goal_subgraph_slugs

        target_slugs = set(compute_goal_subgraph_slugs(topo, list(lp.target_concept_slugs_json)))

    comps = db.scalars(
        select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id)
    ).all()
    depth_by_slug = {c.concept_slug: float(c.depth_level_norm) for c in comps}
    if lp is not None and (
        getattr(lp, "path_mode", None) == "se_adaptive"
        or lp.goal_blueprint_slug == "fresher-se-core"
    ):
        from app.modules.assessment.services.learning_path import _compute_unified_se_subgraph_slugs

        unified_slugs = _compute_unified_se_subgraph_slugs(catalog, [])
        return bool(unified_slugs) and all(
            depth_by_slug.get(slug, 0.0) >= 1.0 for slug in unified_slugs
        )
    check_nodes = [
        n for n in topo.nodes if target_slugs is None or n.concept_slug in target_slugs
    ]
    return bool(check_nodes) and all(
        depth_by_slug.get(n.concept_slug, 0.0) >= 1.0 for n in check_nodes
    )


def finalize_learning_milestone(
    db: Session,
    *,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    concept_title: str,
    depth_before: float,
    depth_after: float,
    has_lab: bool,
    catalog: ContentCatalogPort,
) -> tuple[bool, list[dict[str, str]], bool, bool]:
    """Compute newly unlocked DAG children, emit Vietnamese notifications, and return completion state."""
    from app.modules.assessment.services.notifications import (
        check_se_phase1_completed,
        emit_milestone_notification_if_needed,
    )

    concept_completed_now = (depth_before < 1.0 and depth_after >= 1.0) or (
        not has_lab and depth_before < 0.75 and depth_after >= 0.75
    )
    unlocked = (
        compute_unlocked_next_concepts(db, user_id, domain_slug, concept_slug, catalog)
        if depth_after >= 0.75
        else []
    )
    domain_done = (
        check_domain_or_goal_completed(db, user_id, domain_slug, catalog)
        if concept_completed_now
        else False
    )
    se_phase1_done = check_se_phase1_completed(
        db, user_id=user_id, concept_slug=concept_slug, depth_before=depth_before, depth_after=depth_after
    )
    emit_milestone_notification_if_needed(
        db, user_id=user_id, domain_slug=domain_slug, concept_slug=concept_slug,
        concept_title=concept_title, depth_before=depth_before, depth_after=depth_after,
        has_lab=has_lab, domain_completed=domain_done, se_phase1_completed=se_phase1_done,
    )
    return concept_completed_now, unlocked, domain_done, se_phase1_done


def get_last_passed_code_attempt(
    db: Session,
    user_id: uuid.UUID,
    concept_slug: str,
) -> tuple[bool, str | None, str | None, LastPassedReviewOut | None]:
    """Return (already_passed, submitted_code, created_at_iso, last_passed_review) for latest passing Lab."""
    row = db.scalars(
        select(AttemptRecordModel)
        .where(
            AttemptRecordModel.user_id == user_id,
            AttemptRecordModel.concept_slug == concept_slug,
            AttemptRecordModel.attempt_type.in_(("code_sandbox", "engineering_lab_review")),
            AttemptRecordModel.passed.is_(True),
        )
        .order_by(desc(AttemptRecordModel.created_at))
        .limit(1)
    ).first()
    if row is None:
        return False, None, None, None
    payload = row.response_json if isinstance(row.response_json, dict) else {}
    submitted_code = payload.get("submitted_code")
    code_str = str(submitted_code) if isinstance(submitted_code, str) and submitted_code.strip() else None
    last_review: LastPassedReviewOut | None = None
    if row.attempt_type == "engineering_lab_review" and (
        "submitted_lines" in payload
        or "submitted_causes" in payload
        or "submitted_explanation" in payload
    ):
        tf_raw = payload.get("tutor_feedback")
        tf_obj = TutorFeedbackOut(**tf_raw) if isinstance(tf_raw, dict) else None
        last_review = LastPassedReviewOut(
            selected_lines=[int(x) for x in payload.get("submitted_lines", [])],
            selected_causes=[str(x) for x in payload.get("submitted_causes", [])],
            review_explanation=str(payload.get("submitted_explanation", "")),
            overall_score=float(payload.get("total_score", row.step_score)),
            line_score=float(payload.get("line_score", 0.0)),
            cause_score=float(payload.get("cause_score", 0.0)),
            rubric_score=float(payload.get("rubric_score", 0.0)),
            tutor_feedback=tf_obj,
            line_feedback=dict(payload.get("line_feedback") or {}),
            cause_feedback=dict(payload.get("cause_feedback") or {}),
        )
    return True, code_str, row.created_at.isoformat() if row.created_at else None, last_review


_SECRET_LAB_CONFIG_KEYS = frozenset(
    {"buggy_lines", "correct_causes", "rubric_criteria", "reference_explanation"}
)


def sanitize_lab_config_for_learner(cfg: dict[str, Any] | None) -> dict[str, Any]:
    """Strip secret grading keys (buggy_lines, correct_causes, rubric_criteria) before sending to learner."""
    if not isinstance(cfg, dict):
        return {}
    return {k: v for k, v in cfg.items() if k not in _SECRET_LAB_CONFIG_KEYS}


def apply_lab_completion_in_tx(
    db: Session,
    *,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    concept_title: str,
    concept_node: Any,
    comp: UserNodeCompetencyModel,
    lab_score: float,
    passed_lab: bool,
    latency_ms: int,
    catalog: ContentCatalogPort,
) -> tuple[bool, list[dict[str, str]], float, float, bool, bool]:
    """Shared atomic mastery, stability, telemetry, implicit DAG review & notification helper for Labs."""
    from datetime import UTC, datetime

    from app.modules.assessment.depth_state_machine import depth_label_for_norm
    from app.modules.assessment.services.telemetry_helpers import (
        apply_implicit_dag_review,
        update_node_behavioral_telemetry,
    )
    from app.shared.ebbinghaus import INITIAL_STABILITY_DAYS, update_stability

    depth_before = float(comp.depth_level_norm)
    code_before = float(comp.code_practice_score)
    was_already_mastered = depth_before >= 1.0 and code_before >= 1.0
    now = datetime.now(UTC)

    comp.code_practice_score = max(comp.code_practice_score, lab_score)
    if passed_lab:
        verified_t5 = int(getattr(comp, "highest_verified_tier", 0) or 0) >= 5
        new_depth = 1.00 if (comp.depth_level_norm >= 0.75 and verified_t5) else comp.depth_level_norm
        new_depth = max(comp.peak_depth_level_norm, new_depth)
        comp.depth_level_norm = new_depth
        comp.peak_depth_level_norm = new_depth
        comp.depth_label = depth_label_for_norm(new_depth)
        comp.confidence = max(comp.confidence, 0.95 if new_depth >= 1.0 else 0.75)
        if not was_already_mastered:
            comp.stability_s = (
                update_stability(comp.stability_s, lab_score, passed=True)
                if comp.last_practiced_at
                else max(INITIAL_STABILITY_DAYS, 4.5)
            )
        comp.last_practiced_at = now

    if not was_already_mastered:
        update_node_behavioral_telemetry(
            comp,
            passed=passed_lab,
            retention=_compute_real_retention(comp),
            latency_ms=latency_ms,
            hint_count=0,
            now=now,
        )
    unlocked: list[dict[str, str]] = []
    concept_completed_now = False
    domain_done = False
    se_phase1_done = False
    if passed_lab:
        if was_already_mastered:
            unlocked = compute_unlocked_next_concepts(db, user_id, domain_slug, concept_slug, catalog)
        else:
            apply_implicit_dag_review(db, user_id, concept_node, now=now)
            concept_completed_now, unlocked, domain_done, se_phase1_done = finalize_learning_milestone(
                db,
                user_id=user_id,
                domain_slug=domain_slug,
                concept_slug=concept_slug,
                concept_title=concept_title,
                depth_before=depth_before,
                depth_after=float(comp.depth_level_norm),
                has_lab=True,
                catalog=catalog,
            )
    comp.updated_at = now
    return concept_completed_now, unlocked, depth_before, code_before, domain_done, se_phase1_done


def evaluate_quick_check_with_guidance(
    diagram_dsl: dict[str, Any] | None,
    quick_check_answers: list[dict[str, str]],
    *,
    reveal_explanations: bool = False,
) -> dict[str, Any]:
    """Grade unique Playbook quick-check answers -> counts, review_sections (no answer leak), and explanations."""
    checks = (diagram_dsl or {}).get("micro_checks") or []
    valid_checks = [
        mc
        for mc in checks
        if isinstance(mc, dict) and mc.get("id") and (mc.get("correct_key") or mc.get("correct_option"))
    ]
    if not valid_checks:
        return {
            "total": 0,
            "evaluated": 0,
            "correct": 0,
            "passed": True,
            "review_sections": [],
            "explanations": {},
            "correct_keys": {},
        }

    answers_by_id = {
        str(ans.get("question_id", "")): str(ans.get("selected_option", "")).strip().upper()
        for ans in quick_check_answers
        if isinstance(ans, dict) and ans.get("question_id")
    }
    correct_cnt = 0
    evaluated_cnt = 0
    review_sections: list[str] = []
    explanations: dict[str, str] = {}
    correct_keys: dict[str, str] = {}

    for idx, mc in enumerate(valid_checks, start=1):
        qid = str(mc["id"])
        expected = str(mc.get("correct_key") or mc.get("correct_option") or "").strip().upper()
        correct_keys[qid] = expected
        sel = answers_by_id.get(qid, "")
        if sel:
            evaluated_cnt += 1
        if sel == expected:
            correct_cnt += 1
        else:
            sec = normalize_playbook_review_section(mc.get("review_section"), idx)
            if sec and sec not in review_sections:
                review_sections.append(sec)
        exp = str(mc.get("explanation") or "").strip()
        if exp:
            explanations[qid] = exp

    total = len(valid_checks)
    passed = evaluated_cnt == total and (correct_cnt / total) >= 0.80
    reveal = passed or reveal_explanations
    return {
        "total": total,
        "evaluated": evaluated_cnt,
        "correct": correct_cnt,
        "passed": passed,
        "review_sections": review_sections,
        "explanations": explanations if reveal else {},
        "correct_keys": correct_keys if reveal else {},
    }


def resolve_step_transition(
    *,
    session: AssessmentSessionModel,
    comp: UserNodeCompetencyModel,
    q: DepthQuestionDTO,
    concept_qs: tuple[DepthQuestionDTO, ...],
    grade_out: StepGradeOutput,
    has_code: bool,
    sess_state: dict[str, Any],
    seen_ids: set[str],
    now: datetime,
) -> tuple[int | None, DepthStepItem | None]:
    """Apply 2-attempt retry transition for spaced_review & 5-Depth Probing."""
    if session.session_mode == "spaced_review":
        if grade_out.step_passed or int(session.consecutive_fails_at_tier) >= 1:
            session.status = "completed"
            session.consecutive_fails_at_tier = (
                0 if grade_out.step_passed else int(session.consecutive_fails_at_tier) + 1
            )
            comp.stability_s = update_stability(
                comp.stability_s, grade_out.step_score, passed=grade_out.step_passed
            )
            if grade_out.step_passed:
                comp.last_practiced_at = now
            comp.updated_at = now
            session.state_json = {
                **sess_state,
                "current_question_id": None,
                "seen_question_ids": sorted(seen_ids),
            }
            return None, None
        session.status = "active"
        session.consecutive_fails_at_tier = 1
        session.state_json = {
            **sess_state,
            "current_question_id": str(q.id),
            "seen_question_ids": sorted(seen_ids),
        }
        return session.current_depth_tier, _build_step_item(q)

    trans = advance_depth_state(
        current_tier=session.current_depth_tier,
        consecutive_fails=session.consecutive_fails_at_tier,
        highest_passed_tier=session.highest_passed_tier,
        step_score=grade_out.step_score,
    )
    session.status = trans.next_status
    session.consecutive_fails_at_tier = trans.consecutive_fails_at_tier
    session.highest_passed_tier = trans.highest_passed_tier
    comp.highest_verified_tier = max(
        int(getattr(comp, "highest_verified_tier", 0) or 0),
        int(session.highest_passed_tier),
    )
    next_tier_val = trans.next_depth_tier
    next_step_item: DepthStepItem | None = None
    if trans.next_depth_tier is not None:
        is_same_tier_retry = (
            trans.next_depth_tier == session.current_depth_tier and q.task_type != "mcq"
        )
        session.current_depth_tier = trans.next_depth_tier
        nxt_q = (
            q
            if is_same_tier_retry
            else _select_question_for_tier(concept_qs, trans.next_depth_tier, seen_ids)
        )
        if nxt_q is not None:
            next_step_item = _build_step_item(nxt_q)
            seen_ids.add(str(nxt_q.id))
        else:
            session.status = "completed"
            next_tier_val = None
    session.state_json = {
        **sess_state,
        "current_question_id": str(next_step_item.question_id) if next_step_item else None,
        "seen_question_ids": sorted(seen_ids),
    }

    if bool(sess_state.get("is_practice_retake")):
        if session.status == "ceiling_reached":
            session.status = "practice_ended"
            session.state_json = {**session.state_json, "current_question_id": None}
            next_tier_val = None
            next_step_item = None
        if grade_out.step_passed:
            comp.last_practiced_at = now
        comp.updated_at = now
        return next_tier_val, next_step_item

    mapped = map_depth_to_competency(
        highest_passed_tier=session.highest_passed_tier,
        passed_code_sandbox=comp.code_practice_score >= 1.0,
        rubric_score=grade_out.rubric_score,
        abandoned=False,
        steps_completed=session.steps_completed,
        existing_depth=comp.depth_level_norm,
        has_code_challenge=has_code,
    )
    if session.status in ("ceiling_reached", "completed") or mapped.depth_level_norm > comp.depth_level_norm:
        new_depth = max(comp.peak_depth_level_norm, mapped.depth_level_norm)
        comp.depth_level_norm = new_depth
        comp.peak_depth_level_norm = new_depth
        comp.depth_label = depth_label_for_norm(new_depth)
        comp.confidence = max(comp.confidence, mapped.confidence)
        if new_depth >= 0.50:
            comp.stability_s = (
                update_stability(comp.stability_s, grade_out.step_score, passed=grade_out.step_passed)
                if comp.last_practiced_at
                else INITIAL_STABILITY_DAYS
            )
            if grade_out.step_passed:
                comp.last_practiced_at = now
        comp.updated_at = now
    return next_tier_val, next_step_item
