"""Completion metadata, Code Lab re-entry history & server-side Playbook Quick Check helpers."""

from __future__ import annotations

import uuid
from typing import Any

from plumora_rl.domain import LearningMode, MultiObjectiveRewardCalculator
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.models import AttemptRecordModel, UserLearningPathModel, UserNodeCompetencyModel
from app.modules.assessment.services.competency_helpers import (
    _build_domain_obs_snapshot,
    _compute_real_retention,
)
from app.shared.contracts.ports import ContentCatalogPort
from app.shared.events.outbox import record_outbox_event_in_tx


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
    reward_bd = MultiObjectiveRewardCalculator.compute(
        depth_before=depth_before,
        depth_after=float(comp.depth_level_norm),
        retention_before=ret_before,
        retention_after=_compute_real_retention(comp),
        code_before=code_before,
        code_after=float(comp.code_practice_score),
        mode=rl_mode,
        step_passed=step_passed,
    )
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
            "obs_before": obs_before,
            "obs_after": obs_after,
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
    unlocked: list[dict[str, str]] = []
    for node in topo.nodes:
        if completed_slug not in node.prerequisites:
            continue
        if depth_by_slug.get(node.concept_slug, 0.0) >= 0.75:
            continue
        if all(depth_by_slug.get(p, 0.0) >= 0.75 for p in node.prerequisites):
            unlocked.append({"slug": node.concept_slug, "title": node.title})
    return unlocked


def check_domain_or_goal_completed(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    catalog: ContentCatalogPort,
) -> bool:
    """Return True if all concepts in learner's target subgraph (or full domain) reached >= 0.75/1.0."""
    topo = catalog.get_domain_topology(domain_slug)
    if topo is None or not topo.nodes:
        return False
    lp = db.scalars(
        select(UserLearningPathModel).where(
            UserLearningPathModel.user_id == user_id,
            UserLearningPathModel.domain_slug == domain_slug,
        )
    ).first()
    target_slugs: set[str] | None = None
    if lp is not None and lp.goal_type == "target_concept" and lp.target_concept_slugs_json:
        from app.modules.assessment.services.learning_path import compute_goal_subgraph_slugs

        target_slugs = set(compute_goal_subgraph_slugs(topo, list(lp.target_concept_slugs_json)))

    comps = db.scalars(
        select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id)
    ).all()
    depth_by_slug = {c.concept_slug: float(c.depth_level_norm) for c in comps}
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
) -> tuple[bool, list[dict[str, str]]]:
    """Compute newly unlocked DAG children, emit Vietnamese notifications, and return completion state."""
    from app.modules.assessment.services.notifications import emit_milestone_notification_if_needed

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
    emit_milestone_notification_if_needed(
        db,
        user_id=user_id,
        domain_slug=domain_slug,
        concept_slug=concept_slug,
        concept_title=concept_title,
        depth_before=depth_before,
        depth_after=depth_after,
        has_lab=has_lab,
        domain_completed=domain_done,
    )
    return concept_completed_now, unlocked


def get_last_passed_code_attempt(
    db: Session,
    user_id: uuid.UUID,
    concept_slug: str,
) -> tuple[bool, str | None, str | None]:
    """Return (already_passed, submitted_code, created_at_iso) for the latest passing Code Sandbox attempt."""
    row = db.scalars(
        select(AttemptRecordModel)
        .where(
            AttemptRecordModel.user_id == user_id,
            AttemptRecordModel.concept_slug == concept_slug,
            AttemptRecordModel.attempt_type == "code_sandbox",
            AttemptRecordModel.passed.is_(True),
        )
        .order_by(desc(AttemptRecordModel.created_at))
        .limit(1)
    ).first()
    if row is None:
        return False, None, None
    payload = row.response_json if isinstance(row.response_json, dict) else {}
    submitted_code = payload.get("submitted_code")
    code_str = str(submitted_code) if isinstance(submitted_code, str) and submitted_code.strip() else None
    return True, code_str, row.created_at.isoformat() if row.created_at else None


def evaluate_quick_check_with_guidance(
    diagram_dsl: dict[str, Any] | None,
    quick_check_answers: list[dict[str, str]],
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

    for idx, mc in enumerate(valid_checks, start=1):
        qid = str(mc["id"])
        expected = str(mc.get("correct_key") or mc.get("correct_option") or "").strip().upper()
        sel = answers_by_id.get(qid, "")
        if sel:
            evaluated_cnt += 1
        if sel == expected:
            correct_cnt += 1
        else:
            sec = str(mc.get("review_section") or f"Mục {min(5, idx)} trong Playbook & Sơ đồ cơ chế").strip()
            if sec and sec not in review_sections:
                review_sections.append(sec)
        exp = str(mc.get("explanation") or "").strip()
        if exp:
            explanations[qid] = exp

    total = len(valid_checks)
    passed = evaluated_cnt == total and (correct_cnt / total) >= 0.80
    return {
        "total": total,
        "evaluated": evaluated_cnt,
        "correct": correct_cnt,
        "passed": passed,
        "review_sections": review_sections,
        "explanations": explanations if passed else {},
    }
