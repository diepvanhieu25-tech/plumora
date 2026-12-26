"""Expert Studio: Domain catalog, DAG graph topology editor & Playbook patching."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.observability import emit_audit_event
from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    SeGoalBlueprintModel,
    UserNodeCompetencyModel,
)
from app.modules.assessment.rubric_grader import (
    DeterministicRubricGrader,
)
from app.modules.assessment.sandbox_worker import (
    IsolatedSandboxWorkerAdapter,
)
from app.modules.content.dag_validator import DagCycleError, validate_dag_acyclic
from app.modules.content.expert_schemas import (
    ExpertCreateDomainRequest,
    ExpertGraphUpdateResponse,
    ExpertUpdateGraphRequest,
)
from app.modules.content.services.graph_guards import (
    validate_graph_edges_in_node_set,
    validate_graph_update_guards,
)
from app.shared.events.internal_client import (
    bump_kg_cache_epoch,
    fetch_cohort_analytics_data_internal,
)
from app.shared.events.outbox import record_outbox_event_in_tx, relay_pending_outbox_events

_SANDBOX = IsolatedSandboxWorkerAdapter()
_DRY_RUN_GRADER = DeterministicRubricGrader()


def _emit_content_mutation_in_tx(
    db: Session,
    *,
    concept_slug: str | None = None,
    domain_slug: str | None = None,
    change_summary: str,
    structural: bool = False,
) -> list[str]:
    """Increment content_version (or graph_version if structural) and record Outbox event."""
    affected: list[str] = []
    if domain_slug:
        affected.append(domain_slug)
    if concept_slug:
        mapped_domains = db.scalars(
            select(DomainConceptMapModel.domain_slug).where(
                DomainConceptMapModel.concept_slug == concept_slug
            )
        ).all()
        for d_slug in mapped_domains:
            if d_slug not in affected:
                affected.append(str(d_slug))

    for d_slug in affected:
        dom = db.get(DomainModel, d_slug)
        if dom is not None:
            if structural:
                dom.graph_version += 1
            else:
                dom.content_version += 1
            ev_id = uuid.uuid4()
            record_outbox_event_in_tx(
                db,
                event_id=ev_id,
                event_type="GraphTopologyUpdatedEvent" if structural else "DomainGraphUpdatedEvent",
                stream_name="plumora:stream:domain_events",
                payload={
                    "event_id": str(ev_id),
                    "occurred_at": datetime.now(UTC).isoformat(),
                    "domain_slug": d_slug,
                    "graph_version": dom.graph_version,
                    "content_version": dom.content_version,
                    "structural": structural,
                    "change_summary": change_summary,
                },
            )
    return affected


def _flush_content_caches_after_commit(db: Session, affected_domains: list[str]) -> None:
    """Invalidate Redis plumora:kg:* + cross-worker _BUNDLE_CACHE epoch and relay outbox."""
    bump_kg_cache_epoch(affected_domains if affected_domains else None)
    relay_pending_outbox_events(db)


def list_expert_domains(db: Session) -> dict[str, Any]:
    """List all domains (both draft and published) for Expert Studio management."""
    domains = db.scalars(select(DomainModel).order_by(DomainModel.created_at.asc())).all()
    nodes = db.scalars(select(DomainConceptMapModel)).all()
    counts: dict[str, int] = {}
    for n in nodes:
        if n.lifecycle_status != "archived":
            counts[n.domain_slug] = counts.get(n.domain_slug, 0) + 1
    return {
        "domains": [
            {
                "slug": d.slug,
                "title": d.title,
                "description": d.description,
                "is_published": d.is_published,
                "lifecycle_status": d.lifecycle_status,
                "graph_version": d.graph_version,
                "content_version": d.content_version,
                "node_count": counts.get(d.slug, 0),
            }
            for d in domains
        ]
    }


def create_expert_domain(db: Session, payload: ExpertCreateDomainRequest) -> dict[str, Any]:
    """Create a new domain in Knowledge Graph (defaults to lifecycle_status='draft', is_published=False per D-46)."""
    if db.get(DomainModel, payload.slug) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error_code": "DOMAIN_EXISTS", "message": f"Domain '{payload.slug}' already exists."},
        )
    dom = DomainModel(
        slug=payload.slug,
        title=payload.title,
        description=payload.description,
        is_published=False,
        lifecycle_status="draft",
        graph_version=1,
        content_version=1,
    )
    db.add(dom)
    db.commit()
    bump_kg_cache_epoch([dom.slug])
    return {
        "slug": dom.slug,
        "title": dom.title,
        "is_published": dom.is_published,
        "lifecycle_status": dom.lifecycle_status,
        "graph_version": dom.graph_version,
        "content_version": dom.content_version,
    }


def get_expert_domain_graph(db: Session, domain_slug: str) -> dict[str, Any]:
    """Return full domain graph with lesson_markdown, question_counts_by_tier, and has_code_challenge."""
    dom = db.get(DomainModel, domain_slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )
    nodes = db.scalars(
        select(DomainConceptMapModel)
        .where(DomainConceptMapModel.domain_slug == domain_slug)
        .order_by(DomainConceptMapModel.node_idx)
    ).all()
    active_nodes = [n for n in nodes if n.lifecycle_status != "archived"]
    archived_rows = [n for n in nodes if n.lifecycle_status == "archived"]
    slugs = [n.concept_slug for n in active_nodes]
    qs = (
        db.scalars(
            select(DepthQuestionModel).where(
                DepthQuestionModel.concept_slug.in_(slugs),
                DepthQuestionModel.is_active.is_(True),
            )
        ).all()
        if slugs
        else []
    )
    counts_by_slug: dict[str, dict[str, int]] = {
        s: {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0} for s in slugs
    }
    for q in qs:
        tier_key = str(q.depth_tier)
        if q.concept_slug in counts_by_slug and tier_key in counts_by_slug[q.concept_slug]:
            counts_by_slug[q.concept_slug][tier_key] += 1

    ch_slugs = (
        set(
            db.scalars(
                select(CodeChallengeModel.concept_slug).where(
                    CodeChallengeModel.concept_slug.in_(slugs),
                    CodeChallengeModel.is_active.is_(True),
                )
            ).all()
        )
        if slugs
        else set()
    )

    edges: list[dict[str, str]] = []
    node_items: list[dict[str, Any]] = []
    for n in active_nodes:
        prereqs = list(n.prerequisites_json or [])
        for p in prereqs:
            edges.append({"concept_slug": n.concept_slug, "prereq_slug": p})
        node_items.append(
            {
                "node_idx": n.node_idx,
                "slug": n.concept_slug,
                "title": n.title,
                "tier": n.tier,
                "is_shared": n.is_shared,
                "sdlc_cluster": n.sdlc_cluster,
                "lifecycle_status": n.lifecycle_status,
                "prerequisites": prereqs,
                "lesson_markdown": n.lesson_markdown,
                "diagram_dsl_json": n.diagram_dsl_json,
                "implicit_review_weights_json": dict(n.implicit_review_weights_json or {}),
                "question_counts_by_tier": counts_by_slug.get(n.concept_slug, {}),
                "has_code_challenge": n.concept_slug in ch_slugs,
            }
        )

    return {
        "domain_slug": dom.slug,
        "title": dom.title,
        "description": dom.description,
        "is_published": dom.is_published,
        "lifecycle_status": dom.lifecycle_status,
        "graph_version": dom.graph_version,
        "content_version": dom.content_version,
        "nodes": node_items,
        "edges": edges,
        "archived_nodes": [
            {"node_idx": n.node_idx, "slug": n.concept_slug, "title": n.title, "tier": n.tier}
            for n in archived_rows
        ],
    }


def update_expert_domain_graph(
    db: Session,
    domain_slug: str,
    expert_id: uuid.UUID,
    payload: ExpertUpdateGraphRequest,
) -> ExpertGraphUpdateResponse:
    """Validate DAG acyclicity, preserve stable node_idx for existing nodes, and emit DomainGraphUpdatedEvent."""
    dom = db.get(DomainModel, domain_slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    node_slugs = [n.slug for n in payload.nodes]
    edges = [(e.concept_slug, e.prereq_slug) for e in payload.edges]
    validate_graph_edges_in_node_set(node_slugs, edges)
    try:
        validate_dag_acyclic(node_slugs, edges)
    except DagCycleError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": exc.error_code,
                "message": str(exc),
                "cycle_path": exc.cycle_path,
            },
        ) from exc

    prereq_map: dict[str, list[str]] = {n.slug: [] for n in payload.nodes}
    for e in payload.edges:
        if e.concept_slug in prereq_map and e.prereq_slug not in prereq_map[e.concept_slug]:
            prereq_map[e.concept_slug].append(e.prereq_slug)

    existing_rows = list(
        db.scalars(
            select(DomainConceptMapModel).where(DomainConceptMapModel.domain_slug == domain_slug)
        ).all()
    )
    validate_graph_update_guards(dom, existing_rows, payload)
    existing_lessons = {r.concept_slug: r.lesson_markdown for r in existing_rows}
    existing_diagrams = {r.concept_slug: r.diagram_dsl_json for r in existing_rows}
    existing_weights = {r.concept_slug: dict(r.implicit_review_weights_json or {}) for r in existing_rows}
    existing_clusters = {r.concept_slug: r.sdlc_cluster for r in existing_rows}
    existing_status = {r.concept_slug: r.lifecycle_status for r in existing_rows}
    existing_idx_map = {r.concept_slug: r.node_idx for r in existing_rows}
    used_indices: set[int] = {
        r.node_idx for r in existing_rows if r.lifecycle_status == "archived"
    }
    next_new_idx = (max((r.node_idx for r in existing_rows), default=-1) + 1)

    db.execute(
        delete(DomainConceptMapModel).where(
            DomainConceptMapModel.domain_slug == domain_slug,
            DomainConceptMapModel.lifecycle_status != "archived",
        )
    )
    for n in payload.nodes:
        if n.slug in existing_idx_map and existing_idx_map[n.slug] not in used_indices:
            stable_idx = existing_idx_map[n.slug]
        else:
            while next_new_idx in used_indices:
                next_new_idx += 1
            stable_idx = next_new_idx
            next_new_idx += 1
        used_indices.add(stable_idx)

        lesson_md = (
            n.lesson_markdown
            if n.lesson_markdown is not None and n.lesson_markdown.strip()
            else existing_lessons.get(n.slug, f"## {n.title}")
        )
        diagram_dsl = (
            n.diagram_dsl_json
            if n.diagram_dsl_json is not None
            else existing_diagrams.get(n.slug)
        )
        weights = (
            n.implicit_review_weights_json
            if n.implicit_review_weights_json is not None
            else existing_weights.get(n.slug, {})
        )
        db.add(
            DomainConceptMapModel(
                domain_slug=domain_slug,
                concept_slug=n.slug,
                node_idx=stable_idx,
                title=n.title,
                tier=n.tier,
                is_shared=n.is_shared,
                sdlc_cluster=n.sdlc_cluster or existing_clusters.get(n.slug, domain_slug),
                lifecycle_status=existing_status.get(n.slug, "draft"),
                prerequisites_json=prereq_map[n.slug],
                lesson_markdown=lesson_md,
                diagram_dsl_json=diagram_dsl,
                implicit_review_weights_json=weights,
            )
        )

    synced_domains: list[str] = [domain_slug]
    for n in payload.nodes:
        if n.is_shared:
            sibling_domains = db.scalars(
                select(DomainConceptMapModel.domain_slug).where(
                    DomainConceptMapModel.concept_slug == n.slug,
                    DomainConceptMapModel.domain_slug != domain_slug,
                )
            ).all()
            if sibling_domains:
                sync_vals: dict[str, Any] = {"title": n.title}
                if n.lesson_markdown is not None and n.lesson_markdown.strip():
                    sync_vals["lesson_markdown"] = n.lesson_markdown
                if n.diagram_dsl_json is not None:
                    sync_vals["diagram_dsl_json"] = n.diagram_dsl_json
                db.execute(
                    update(DomainConceptMapModel)
                    .where(
                        DomainConceptMapModel.concept_slug == n.slug,
                        DomainConceptMapModel.domain_slug != domain_slug,
                    )
                    .values(**sync_vals)
                )
                for sd in sibling_domains:
                    if sd not in synced_domains:
                        synced_domains.append(str(sd))

    dom.graph_version += 1
    ev_id = uuid.uuid4()
    record_outbox_event_in_tx(
        db,
        event_id=ev_id,
        event_type="GraphTopologyUpdatedEvent",
        stream_name="plumora:stream:domain_events",
        payload={
            "event_id": str(ev_id),
            "occurred_at": datetime.now(UTC).isoformat(),
            "domain_slug": domain_slug,
            "graph_version": dom.graph_version,
            "updated_by_expert_id": str(expert_id),
            "change_summary": f"Updated {len(payload.nodes)} nodes and {len(payload.edges)} edges",
        },
    )
    db.commit()
    _flush_content_caches_after_commit(db, synced_domains)
    emit_audit_event(
        action="expert.update_domain_graph",
        actor_id=str(expert_id),
        role="expert",
        resource=f"domain:{domain_slug}",
        outcome="success",
        details={"graph_version": dom.graph_version, "nodes": len(payload.nodes), "edges": len(payload.edges)},
    )

    return ExpertGraphUpdateResponse(
        domain_slug=domain_slug,
        graph_version=dom.graph_version,
        dag_valid=True,
        total_nodes=len(payload.nodes),
        shared_nodes_count=sum(1 for n in payload.nodes if n.is_shared),
        published_event_id=ev_id,
    )



def patch_expert_concept_playbook(
    db: Session,
    concept_slug: str,
    lesson_markdown: str,
) -> dict[str, Any]:
    """Update lesson_markdown for a single concept across all domains sharing it (D-41)."""
    rows = db.scalars(
        select(DomainConceptMapModel).where(DomainConceptMapModel.concept_slug == concept_slug)
    ).all()
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "CONCEPT_NOT_FOUND",
                "message": f"Concept '{concept_slug}' not found.",
            },
        )
    cleaned = lesson_markdown.strip()
    for r in rows:
        r.lesson_markdown = cleaned
    affected = _emit_content_mutation_in_tx(
        db,
        concept_slug=concept_slug,
        change_summary=f"Updated Playbook markdown for {concept_slug}",
    )
    db.commit()
    _flush_content_caches_after_commit(db, affected)
    return {
        "concept_slug": concept_slug,
        "updated_domains_count": len(rows),
        "affected_domains": sorted({r.domain_slug for r in rows}),
        "markdown_length": len(cleaned),
    }


def patch_expert_concept_diagram(
    db: Session,
    concept_slug: str,
    diagram_dsl_json: dict[str, Any],
) -> dict[str, Any]:
    """Patch interactive Architecture Motion Diagram DSL JSON across all domains sharing the concept."""
    rows = db.scalars(
        select(DomainConceptMapModel).where(DomainConceptMapModel.concept_slug == concept_slug)
    ).all()
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "CONCEPT_NOT_FOUND",
                "message": f"Concept '{concept_slug}' not found.",
            },
        )
    for r in rows:
        r.diagram_dsl_json = diagram_dsl_json
    affected = _emit_content_mutation_in_tx(
        db,
        concept_slug=concept_slug,
        change_summary=f"Updated Architecture Diagram DSL for {concept_slug}",
        structural=False,
    )
    db.commit()
    _flush_content_caches_after_commit(db, affected)
    return {
        "concept_slug": concept_slug,
        "updated_domains_count": len(rows),
        "affected_domains": sorted({r.domain_slug for r in rows}),
        "nodes_count": len(diagram_dsl_json.get("nodes", [])) if isinstance(diagram_dsl_json, dict) else 0,
    }


def get_concept_delete_impact(
    db: Session,
    domain_slug: str,
    concept_slug: str,
) -> dict[str, Any]:
    """Inspect downstream dependents, blueprints & active learner impact before deleting/archiving."""
    nodes = db.scalars(
        select(DomainConceptMapModel).where(DomainConceptMapModel.domain_slug == domain_slug)
    ).all()
    target = next((n for n in nodes if n.concept_slug == concept_slug), None)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "CONCEPT_NOT_FOUND",
                "message": f"Concept '{concept_slug}' not found in domain '{domain_slug}'.",
            },
        )
    dependent_children = sorted(
        n.concept_slug
        for n in nodes
        if n.concept_slug != concept_slug
        and n.lifecycle_status != "archived"
        and concept_slug in (n.prerequisites_json or [])
    )
    bps = db.scalars(select(SeGoalBlueprintModel)).all()
    ref_blueprints = sorted(
        bp.slug for bp in bps if concept_slug in (bp.goal_nodes_json or [])
    )
    active_learners = 0
    try:
        with db.begin_nested():
            active_learners = int(
                db.scalar(
                    select(func.count(func.distinct(UserNodeCompetencyModel.user_id)))
                    .where(
                        UserNodeCompetencyModel.concept_slug == concept_slug,
                        UserNodeCompetencyModel.depth_level_norm >= 0.25,
                    )
                )
                or 0
            )
    except SQLAlchemyError:
        remote = fetch_cohort_analytics_data_internal([concept_slug])
        if remote and isinstance(remote.get("competencies"), list):
            active_learners = len(
                {
                    str(c.get("user_id"))
                    for c in remote["competencies"]
                    if float(c.get("depth_level_norm", 0.0)) >= 0.25 and c.get("user_id")
                }
            )
    return {
        "domain_slug": domain_slug,
        "concept_slug": concept_slug,
        "title": target.title,
        "lifecycle_status": target.lifecycle_status,
        "dependent_child_slugs": dependent_children,
        "referencing_blueprint_slugs": ref_blueprints,
        "active_learner_count": active_learners,
        "requires_deprecate_rewire": target.lifecycle_status == "published",
    }


