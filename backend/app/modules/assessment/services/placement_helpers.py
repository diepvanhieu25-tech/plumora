"""Helpers for resuming active Adaptive Placement sessions."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import AssessmentSessionModel, UserNodeCompetencyModel
from app.modules.assessment.placement_engine import MAX_PLACEMENT_QUESTIONS
from app.modules.assessment.schemas_v2 import PlacementQuestionItem, PlacementStartResponse
from app.shared.contracts.dtos import DomainTopologyDTO


def has_domain_placement_progress(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    topo_slugs: set[str],
    core_spine_slugs: frozenset[str],
) -> bool:
    """Return True if learner started domain_slug directly (ignoring Core Spine inherited from another track)."""
    if not topo_slugs:
        return False
    if domain_slug == "se_adaptive":
        return (
            db.scalars(
                select(UserNodeCompetencyModel.concept_slug)
                .where(
                    UserNodeCompetencyModel.user_id == user_id,
                    UserNodeCompetencyModel.concept_slug.in_(topo_slugs),
                    UserNodeCompetencyModel.depth_level_norm >= 0.25,
                )
                .limit(1)
            ).first()
            is not None
        )
    non_spine = [s for s in topo_slugs if s not in core_spine_slugs]
    if (
        non_spine
        and db.scalars(
            select(UserNodeCompetencyModel.concept_slug)
            .where(
                UserNodeCompetencyModel.user_id == user_id,
                UserNodeCompetencyModel.concept_slug.in_(non_spine),
                UserNodeCompetencyModel.depth_level_norm >= 0.25,
            )
            .limit(1)
        ).first()
        is not None
    ):
        return True
    spine_in_domain = [s for s in topo_slugs if s in core_spine_slugs]
    if (
        not spine_in_domain
        or db.scalars(
            select(UserNodeCompetencyModel.concept_slug)
            .where(
                UserNodeCompetencyModel.user_id == user_id,
                UserNodeCompetencyModel.concept_slug.in_(spine_in_domain),
                UserNodeCompetencyModel.depth_level_norm >= 0.25,
            )
            .limit(1)
        ).first()
        is None
    ):
        return False
    other_placement = db.scalars(
        select(AssessmentSessionModel.id)
        .where(
            AssessmentSessionModel.user_id == user_id,
            AssessmentSessionModel.session_mode == "placement",
            AssessmentSessionModel.domain_slug != domain_slug,
            AssessmentSessionModel.status.in_(["completed", "skipped"]),
        )
        .limit(1)
    ).first()
    other_node_prog = db.scalars(
        select(UserNodeCompetencyModel.concept_slug)
        .where(
            UserNodeCompetencyModel.user_id == user_id,
            UserNodeCompetencyModel.concept_slug.notin_(topo_slugs),
            UserNodeCompetencyModel.depth_level_norm >= 0.25,
        )
        .limit(1)
    ).first()
    return other_placement is None and other_node_prog is None


def try_resume_active_placement(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    topo: DomainTopologyDTO,
) -> PlacementStartResponse | None:
    """Return active placement session state on F5 reload if its current question is still active."""
    active_session = db.scalars(
        select(AssessmentSessionModel)
        .where(
            AssessmentSessionModel.user_id == user_id,
            AssessmentSessionModel.domain_slug == domain_slug,
            AssessmentSessionModel.session_mode == "placement",
            AssessmentSessionModel.status == "active",
        )
        .order_by(AssessmentSessionModel.updated_at.desc())
        .limit(1)
    ).first()
    if active_session is None:
        return None
    curr_qid = str((active_session.state_json or {}).get("current_question_id") or "")
    curr_q = next(
        (cand for cand in topo.questions if cand.is_active and str(cand.id) == curr_qid),
        None,
    )
    if curr_q is None:
        return None
    curr_node = next((n for n in topo.nodes if n.concept_slug == curr_q.concept_slug), None)
    if curr_node is None:
        return None
    return PlacementStartResponse(
        session_id=active_session.id,
        domain_slug=domain_slug,
        max_questions=MAX_PLACEMENT_QUESTIONS,
        current_question=PlacementQuestionItem(
            question_id=curr_q.id,
            concept_slug=curr_q.concept_slug,
            concept_title=curr_node.title,
            tier=curr_node.tier,
            prompt=curr_q.prompt,
            options=curr_q.options_json or {},
        ),
        steps_completed=int(active_session.steps_completed or 0),
        resumed=True,
    )
