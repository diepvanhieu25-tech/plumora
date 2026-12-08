"""Expert Studio: CRUD for SE Goal Blueprints & IS_GOAL_PATH subgraph calculation (D-44, D-46)."""

from __future__ import annotations

from collections import deque
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import DomainConceptMapModel, SeGoalBlueprintModel
from app.modules.content.expert_schemas import ExpertGoalBlueprintRequest
from app.shared.events.internal_client import bump_kg_cache_epoch


def compute_goal_subgraph_slugs(
    db: Session,
    goal_nodes: list[str],
    primary_domain_slug: str | None = None,
) -> list[str]:
    """Compute minimal prerequisite closure (IS_GOAL_PATH) across the SE knowledge graph."""
    stmt = select(DomainConceptMapModel).where(
        DomainConceptMapModel.lifecycle_status != "archived"
    )
    if primary_domain_slug:
        # Load primary domain nodes plus any cross-domain prerequisite references
        rows = db.scalars(stmt).all()
    else:
        rows = db.scalars(stmt).all()

    prereq_by_slug: dict[str, set[str]] = {}
    for row in rows:
        prereq_by_slug.setdefault(row.concept_slug, set()).update(
            str(p) for p in (row.prerequisites_json or [])
        )

    visited: set[str] = set()
    queue: deque[str] = deque()
    for slug in goal_nodes:
        if slug not in visited:
            visited.add(slug)
            queue.append(slug)

    while queue:
        cur = queue.popleft()
        for prereq in prereq_by_slug.get(cur, set()):
            if prereq not in visited:
                visited.add(prereq)
                queue.append(prereq)

    return sorted(visited)


def _serialize_blueprint(db: Session, bp: SeGoalBlueprintModel) -> dict[str, Any]:
    goal_nodes = [str(s) for s in (bp.goal_nodes_json or [])]
    subgraph = compute_goal_subgraph_slugs(db, goal_nodes, bp.primary_domain_slug)
    return {
        "slug": bp.slug,
        "title": bp.title,
        "description": bp.description,
        "target_role": bp.target_role,
        "primary_domain_slug": bp.primary_domain_slug,
        "path_mode": str(
            getattr(bp, "path_mode", None)
            or ("se_adaptive" if bp.slug == "fresher-se-core" else "focused_domain")
        ),
        "goal_nodes": goal_nodes,
        "goal_subgraph_slugs": subgraph,
        "goal_subgraph_count": len(subgraph),
        "default_weekly_minutes": bp.default_weekly_minutes,
        "is_published": bp.is_published,
        "created_at": bp.created_at.isoformat(),
    }


def list_expert_goal_blueprints(db: Session) -> dict[str, Any]:
    """List all SE Goal Blueprints (draft & published) with computed IS_GOAL_PATH subgraphs."""
    rows = db.scalars(
        select(SeGoalBlueprintModel).order_by(SeGoalBlueprintModel.created_at.asc())
    ).all()
    return {
        "blueprints": [_serialize_blueprint(db, row) for row in rows],
        "total": len(rows),
    }


def create_expert_goal_blueprint(
    db: Session,
    payload: ExpertGoalBlueprintRequest,
) -> dict[str, Any]:
    """Create a new SE Goal Blueprint after verifying goal_nodes exist in the KG."""
    if db.get(SeGoalBlueprintModel, payload.slug) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "BLUEPRINT_EXISTS",
                "message": f"Goal Blueprint '{payload.slug}' already exists.",
            },
        )
    existing_slugs = set(
        db.scalars(
            select(DomainConceptMapModel.concept_slug).where(
                DomainConceptMapModel.concept_slug.in_(payload.goal_nodes),
                DomainConceptMapModel.lifecycle_status != "archived",
            )
        ).all()
    )
    missing = [s for s in payload.goal_nodes if s not in existing_slugs]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "INVALID_GOAL_NODES",
                "message": f"Unknown or archived goal_nodes: {', '.join(missing)}",
                "missing_nodes": missing,
            },
        )

    bp = SeGoalBlueprintModel(
        slug=payload.slug,
        title=payload.title,
        description=payload.description,
        target_role=payload.target_role,
        primary_domain_slug=payload.primary_domain_slug,
        path_mode=payload.path_mode,
        goal_nodes_json=list(dict.fromkeys(payload.goal_nodes)),
        default_weekly_minutes=payload.default_weekly_minutes,
        is_published=payload.is_published,
    )
    db.add(bp)
    db.commit()
    db.refresh(bp)
    bump_kg_cache_epoch([bp.primary_domain_slug])
    return _serialize_blueprint(db, bp)


def update_expert_goal_blueprint(
    db: Session,
    slug: str,
    payload: ExpertGoalBlueprintRequest,
) -> dict[str, Any]:
    """Update an existing SE Goal Blueprint and recompute its IS_GOAL_PATH closure."""
    bp = db.get(SeGoalBlueprintModel, slug)
    if bp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "BLUEPRINT_NOT_FOUND",
                "message": f"Goal Blueprint '{slug}' not found.",
            },
        )
    existing_slugs = set(
        db.scalars(
            select(DomainConceptMapModel.concept_slug).where(
                DomainConceptMapModel.concept_slug.in_(payload.goal_nodes),
                DomainConceptMapModel.lifecycle_status != "archived",
            )
        ).all()
    )
    missing = [s for s in payload.goal_nodes if s not in existing_slugs]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "INVALID_GOAL_NODES",
                "message": f"Unknown or archived goal_nodes: {', '.join(missing)}",
                "missing_nodes": missing,
            },
        )

    bp.title = payload.title
    bp.description = payload.description
    bp.target_role = payload.target_role
    bp.primary_domain_slug = payload.primary_domain_slug
    bp.path_mode = payload.path_mode
    bp.goal_nodes_json = list(dict.fromkeys(payload.goal_nodes))
    bp.default_weekly_minutes = payload.default_weekly_minutes
    bp.is_published = payload.is_published
    db.commit()
    db.refresh(bp)
    bump_kg_cache_epoch([bp.primary_domain_slug])
    return _serialize_blueprint(db, bp)
