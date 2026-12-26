"""Service layer for Multi-Domain Knowledge Graph, Cross-Domain Sync, and Ebbinghaus Retention."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from plumora_rl.domain import EbbinghausMemoryModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import (
    CodeChallengeModel,
    DomainConceptMapModel,
    DomainModel,
    SeGoalBlueprintModel,
)
from app.modules.content.repository import ContentRepository
from app.modules.content.schemas_v2 import (
    ConceptPlaybookDetailResponse,
    DomainListItem,
    DomainRoadmapNode,
    DomainRoadmapResponse,
    DomainsListResponse,
    DomainUserSummary,
    DueReviewItemOut,
    SeGoalBlueprintItem,
    SeGoalBlueprintsResponse,
)
from app.shared.contracts.adapters import get_competency_reader_port
from app.shared.contracts.dtos import UserCompetencySnapshotDTO, UserNodeCompetencyDTO
from app.shared.contracts.ports import CompetencyReaderPort
from app.shared.playbook_sections import normalize_playbook_review_section


def _load_user_snapshot(
    db: Session,
    user_id: uuid.UUID,
    competency_port: CompetencyReaderPort | None = None,
) -> tuple[UserCompetencySnapshotDTO, dict[str, UserNodeCompetencyDTO]]:
    port = competency_port or get_competency_reader_port(db)
    snapshot = port.get_user_competency_snapshot(user_id)
    return snapshot, snapshot.by_slug()


def _sanitize_diagram_dsl_for_learner(
    dsl: dict[str, Any] | None,
    *,
    reveal_answers: bool,
) -> dict[str, Any] | None:
    """Strip micro_check answer keys/explanations before Playbook completion so learners cannot brute-force."""
    if not isinstance(dsl, dict):
        return dsl
    checks = dsl.get("micro_checks")
    if not isinstance(checks, list):
        return dsl
    sanitized_checks: list[dict[str, Any]] = []
    for idx, mc in enumerate(checks, start=1):
        if not isinstance(mc, dict):
            continue
        item = (
            dict(mc)
            if reveal_answers
            else {
                k: v
                for k, v in mc.items()
                if k not in ("correct_key", "correct_option", "explanation")
            }
        )
        if "review_section" in item:
            item["review_section"] = normalize_playbook_review_section(
                item.get("review_section"), idx
            )
        sanitized_checks.append(item)
    return {**dsl, "micro_checks": sanitized_checks}


def _is_competency_snoozed(
    comp: UserNodeCompetencyDTO | None,
    eval_now: datetime,
) -> bool:
    """Return True when learner temporarily snoozed Ebbinghaus review past eval_now."""
    if comp is None or comp.review_snoozed_until is None:
        return False
    snooze_ts = comp.review_snoozed_until
    if snooze_ts.tzinfo is None:
        snooze_ts = snooze_ts.replace(tzinfo=UTC)
    return snooze_ts > eval_now


def _build_roadmap_node(
    n: DomainConceptMapModel,
    comp_map: dict[str, UserNodeCompetencyDTO],
    title_by_slug: dict[str, str],
    challenge_slugs: set[str],
    effective_offset: float,
) -> DomainRoadmapNode:
    c = comp_map.get(n.concept_slug)
    depth_norm = c.depth_level_norm if c is not None else 0.0
    depth_lbl = c.depth_label if c is not None else "Untested / Below Surface"
    confidence = c.confidence if c is not None else 0.0
    stability_s = c.stability_s if c is not None else EbbinghausMemoryModel.INITIAL_STABILITY_DAYS
    code_score = c.code_practice_score if c is not None else 0.0
    last_practiced = c.last_practiced_at if c is not None else None
    playbook_done = (c is not None and c.playbook_completed_at is not None) or depth_norm >= 0.25
    playbook_explicitly_completed = bool(c is not None and c.playbook_completed_at is not None)

    if c is not None and last_practiced is not None and depth_norm >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
        dt = EbbinghausMemoryModel.compute_elapsed_days(last_practiced, effective_offset)
        ret = EbbinghausMemoryModel.compute_retention(dt, stability_s)
    else:
        ret = 1.0

    prereqs = list(n.prerequisites_json or [])
    prereq_titles = [{"slug": p, "title": title_by_slug.get(p, p)} for p in prereqs]
    eligible = all(
        (
            comp_map.get(p) is not None
            and (
                comp_map[p].depth_level_norm >= 0.75
                or bool(getattr(comp_map[p], "placement_cleared", False))
            )
        )
        for p in prereqs
    )
    eval_now = datetime.now(UTC) + timedelta(days=effective_offset)
    review_flag = EbbinghausMemoryModel.is_review_needed(
        depth_norm, ret
    ) and not _is_competency_snoozed(c, eval_now)
    next_due = EbbinghausMemoryModel.compute_next_review_due_at(
        last_practiced, stability_s, depth_norm
    )

    eff_mastery = round(depth_norm * ret, 4)
    return DomainRoadmapNode(
        node_idx=n.node_idx,
        slug=n.concept_slug,
        title=n.title,
        tier=n.tier,
        is_shared=n.is_shared,
        sdlc_cluster=n.sdlc_cluster,
        prerequisites=prereqs,
        prerequisite_titles=prereq_titles,
        lesson_markdown=n.lesson_markdown,
        diagram_dsl_json=_sanitize_diagram_dsl_for_learner(
            n.diagram_dsl_json, reveal_answers=playbook_explicitly_completed
        ),
        depth_level_norm=round(depth_norm, 4),
        effective_mastery=eff_mastery,
        fail_streak=int(c.fail_streak) if c is not None else 0,
        depth_label=depth_lbl,
        confidence=round(confidence, 4),
        stability_s=round(stability_s, 4),
        retention_ebbinghaus=round(ret, 4),
        is_eligible=eligible,
        needs_review=review_flag,
        code_practice_score=round(code_score, 4),
        has_code_challenge=n.concept_slug in challenge_slugs,
        playbook_completed=playbook_done,
        playbook_explicitly_completed=playbook_explicitly_completed,
        last_practiced_at=last_practiced,
        next_review_due_at=next_due,
        highest_verified_tier=int(getattr(c, "highest_verified_tier", 0) or 0) if c is not None else 0,
        placement_cleared=bool(getattr(c, "placement_cleared", False)) if c is not None else False,
    )


def list_domains_for_user(
    db: Session,
    user_id: uuid.UUID,
    competency_port: CompetencyReaderPort | None = None,
) -> DomainsListResponse:
    """List all published domains with cross-domain node counts and user summary (read-only)."""
    domains = ContentRepository(db).list_published_domains(limit=100)
    snapshot, comp_map = _load_user_snapshot(db, user_id, competency_port)
    completed_placements = set(snapshot.completed_placement_domains)

    domain_slugs = [d.slug for d in domains]
    all_nodes = (
        db.scalars(
            select(DomainConceptMapModel)
            .where(
                DomainConceptMapModel.domain_slug.in_(domain_slugs),
                DomainConceptMapModel.lifecycle_status == "published",
            )
            .order_by(DomainConceptMapModel.domain_slug, DomainConceptMapModel.node_idx)
        ).all()
        if domain_slugs
        else []
    )
    nodes_by_domain: dict[str, list[DomainConceptMapModel]] = {slug: [] for slug in domain_slugs}
    for node in all_nodes:
        nodes_by_domain.setdefault(node.domain_slug, []).append(node)

    items: list[DomainListItem] = []
    order_rank = {
        "backend": 0,
        "frontend": 1,
        "devops": 2,
        "data_engineering": 3,
        "testing_qa": 4,
    }
    sorted_domains = sorted(domains, key=lambda d: (order_rank.get(d.slug, 99), d.slug))
    unique_slugs: set[str] = set()
    unique_learned: set[str] = set()
    unique_proficient: set[str] = set()
    unique_mastery: set[str] = set()
    unique_needs_rev: set[str] = set()
    retention_by_slug: dict[str, float] = {}
    due_candidates: dict[str, DueReviewItemOut] = {}
    active_goal_domain = snapshot.active_goal_domain_slug
    active_goal_path_mode = snapshot.active_goal_path_mode
    eval_now = datetime.now(UTC)

    for d in sorted_domains:
        nodes = nodes_by_domain.get(d.slug, [])
        shared_count = sum(1 for n in nodes if n.is_shared)

        surface = 0
        applied = 0
        deep = 0
        mastery = 0
        needs_rev = 0
        for n in nodes:
            unique_slugs.add(n.concept_slug)
            c = comp_map.get(n.concept_slug)
            if c is None or c.depth_level_norm < 0.25:
                continue
            unique_learned.add(n.concept_slug)
            if c.depth_level_norm >= 0.75:
                unique_proficient.add(n.concept_slug)
            if c.depth_level_norm >= 1.0:
                mastery += 1
                unique_mastery.add(n.concept_slug)
            elif c.depth_level_norm >= 0.75:
                deep += 1
            elif c.depth_level_norm >= 0.50:
                applied += 1
            else:
                surface += 1

            if c.last_practiced_at is not None and c.depth_level_norm >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                dt = EbbinghausMemoryModel.compute_elapsed_days(c.last_practiced_at, 0.0)
                ret = EbbinghausMemoryModel.compute_retention(dt, c.stability_s)
                is_in_hub_scope = (
                    active_goal_path_mode == "se_adaptive"
                    or not active_goal_domain
                    or d.slug == active_goal_domain
                )
                if is_in_hub_scope:
                    retention_by_slug[n.concept_slug] = round(ret, 4)
                if EbbinghausMemoryModel.is_review_needed(
                    c.depth_level_norm, ret
                ) and not _is_competency_snoozed(c, eval_now):
                    needs_rev += 1
                    if is_in_hub_scope:
                        unique_needs_rev.add(n.concept_slug)
                        due_candidates[n.concept_slug] = DueReviewItemOut(
                            domain_slug=d.slug,
                            concept_slug=n.concept_slug,
                            title=n.title,
                            retention_ebbinghaus=round(ret, 4),
                        )

        items.append(
            DomainListItem(
                slug=d.slug,
                title=d.title,
                description=d.description,
                total_nodes=len(nodes),
                shared_nodes_count=shared_count,
                graph_version=d.graph_version,
                user_summary=DomainUserSummary(
                    surface_count=surface,
                    applied_count=applied,
                    deep_count=deep,
                    mastery_count=mastery,
                    needs_review_count=needs_rev,
                    placement_completed=d.slug in completed_placements,
                ),
            )
        )

    avg_ret: float | None = None
    if retention_by_slug:
        avg_ret = round(sum(retention_by_slug.values()) / len(retention_by_slug), 4)
    sorted_due = sorted(due_candidates.values(), key=lambda x: x.retention_ebbinghaus)[:3]

    return DomainsListResponse(
        domains=items,
        unique_concepts_total=len(unique_slugs),
        unique_learned_total=len(unique_learned),
        unique_proficient_total=len(unique_proficient),
        unique_mastery_total=len(unique_mastery),
        unique_needs_review_total=len(unique_needs_rev),
        avg_retention_ebbinghaus=avg_ret,
        due_review_items=sorted_due,
    )


def list_se_goal_blueprints(db: Session) -> SeGoalBlueprintsResponse:
    """List published Software Engineer goal blueprints for Cold-Start onboarding (D-44)."""
    rows = db.scalars(
        select(SeGoalBlueprintModel)
        .where(SeGoalBlueprintModel.is_published.is_(True))
        .order_by(SeGoalBlueprintModel.slug)
    ).all()
    return SeGoalBlueprintsResponse(
        blueprints=[
            SeGoalBlueprintItem(
                slug=r.slug,
                title=r.title,
                description=r.description,
                target_role=r.target_role,
                primary_domain_slug=r.primary_domain_slug,
                path_mode=str(
                    getattr(r, "path_mode", None)
                    or ("se_adaptive" if r.slug == "fresher-se-core" else "focused_domain")
                ),
                goal_nodes=list(r.goal_nodes_json or []),
                default_weekly_minutes=r.default_weekly_minutes,
            )
            for r in rows
        ]
    )


def get_domain_roadmap_for_user(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    simulated_time_offset_days: float = 0.0,
    competency_port: CompetencyReaderPort | None = None,
) -> DomainRoadmapResponse:
    """Return full domain DAG roadmap with cross-domain competency & Ebbinghaus retention."""
    repo = ContentRepository(db)
    domain = repo.get_domain(domain_slug)
    if domain is None or not domain.is_published:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "DOMAIN_NOT_FOUND",
                "message": f"Domain '{domain_slug}' does not exist.",
            },
        )

    effective_offset = (
        simulated_time_offset_days
        if settings.app_env.lower() != "production"
        else 0.0
    )

    nodes = repo.list_domain_nodes(domain_slug)
    slugs = [n.concept_slug for n in nodes]
    challenge_slugs = repo.list_active_challenge_slugs(slugs)
    title_by_slug = {n.concept_slug: n.title for n in nodes}
    _, comp_map = _load_user_snapshot(db, user_id, competency_port)

    roadmap_nodes = [
        _build_roadmap_node(n, comp_map, title_by_slug, challenge_slugs, effective_offset)
        for n in nodes
    ]

    return DomainRoadmapResponse(
        domain_slug=domain.slug,
        domain_title=domain.title,
        graph_version=domain.graph_version,
        nodes=roadmap_nodes,
    )


def get_concept_playbook_detail(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    competency_port: CompetencyReaderPort | None = None,
) -> ConceptPlaybookDetailResponse:
    """Return single concept playbook and learner competency state strictly by (domain_slug, concept_slug)."""
    domain = db.get(DomainModel, domain_slug)
    if domain is None or not domain.is_published:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "DOMAIN_NOT_FOUND",
                "message": f"Domain '{domain_slug}' does not exist.",
            },
        )
    node = db.get(DomainConceptMapModel, (domain_slug, concept_slug))
    if node is None or node.lifecycle_status != "published":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "CONCEPT_NOT_FOUND",
                "message": f"Concept '{concept_slug}' does not exist in domain '{domain_slug}'.",
            },
        )

    prereqs = list(node.prerequisites_json or [])
    prereq_rows = (
        db.scalars(
            select(DomainConceptMapModel).where(
                DomainConceptMapModel.domain_slug == domain_slug,
                DomainConceptMapModel.concept_slug.in_(prereqs),
            )
        ).all()
        if prereqs
        else []
    )
    title_by_slug = {r.concept_slug: r.title for r in prereq_rows}
    title_by_slug[node.concept_slug] = node.title

    has_ch = (
        db.scalars(
            select(CodeChallengeModel.id).where(
                CodeChallengeModel.concept_slug == concept_slug,
                CodeChallengeModel.is_active.is_(True),
            )
        ).first()
        is not None
    )
    challenge_slugs = {concept_slug} if has_ch else set()
    _, comp_map = _load_user_snapshot(db, user_id, competency_port)

    node_out = _build_roadmap_node(node, comp_map, title_by_slug, challenge_slugs, 0.0)
    return ConceptPlaybookDetailResponse(
        domain_slug=domain.slug,
        domain_title=domain.title,
        node=node_out,
    )
