"""Expert Studio: CRUD for SE Goal Blueprints & IS_GOAL_PATH subgraph calculation (D-44, D-46)."""

from __future__ import annotations

import uuid
from collections import deque
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.observability import emit_audit_event
from app.db.models import DomainConceptMapModel, DomainModel, SeGoalBlueprintModel
from app.modules.content.expert_schemas import ExpertGoalBlueprintRequest
from app.shared.events.internal_client import (
    bump_kg_cache_epoch,
    count_blueprint_learners_internal,
)

SE_CORE_DOMAINS: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
)


def compute_goal_subgraph_slugs(
    db: Session,
    goal_nodes: list[str],
    primary_domain_slug: str | None = None,
    *,
    path_mode: str = "focused_domain",
) -> list[str]:
    """Compute Learn-aligned published prerequisite closure for a Goal Blueprint (AC-V11.9-CMS-02)."""
    query = select(DomainConceptMapModel).where(
        DomainConceptMapModel.lifecycle_status == "published"
    )
    if path_mode == "se_adaptive":
        rows = db.scalars(
            query.where(DomainConceptMapModel.domain_slug.in_(SE_CORE_DOMAINS))
        ).all()
        return sorted({row.concept_slug for row in rows})

    if primary_domain_slug:
        query = query.where(DomainConceptMapModel.domain_slug == primary_domain_slug)
    rows = db.scalars(query).all()

    prereq_by_slug: dict[str, set[str]] = {}
    for row in rows:
        prereq_by_slug.setdefault(row.concept_slug, set()).update(
            str(p) for p in (row.prerequisites_json or [])
        )
    valid_slugs = set(prereq_by_slug.keys())

    visited: set[str] = set()
    queue: deque[str] = deque()
    for slug in goal_nodes:
        if slug in valid_slugs and slug not in visited:
            visited.add(slug)
            queue.append(slug)

    if not visited:
        return sorted(valid_slugs)

    while queue:
        cur = queue.popleft()
        for prereq in prereq_by_slug.get(cur, set()):
            if prereq in valid_slugs and prereq not in visited:
                visited.add(prereq)
                queue.append(prereq)

    return sorted(visited)


def _serialize_blueprint(db: Session, bp: SeGoalBlueprintModel) -> dict[str, Any]:
    goal_nodes = [str(s) for s in (bp.goal_nodes_json or [])]
    path_mode = str(
        getattr(bp, "path_mode", None)
        or ("se_adaptive" if bp.slug == "fresher-se-core" else "focused_domain")
    )
    subgraph = compute_goal_subgraph_slugs(
        db, goal_nodes, bp.primary_domain_slug, path_mode=path_mode
    )
    return {
        "slug": bp.slug,
        "title": bp.title,
        "description": bp.description,
        "target_role": bp.target_role,
        "primary_domain_slug": bp.primary_domain_slug,
        "path_mode": path_mode,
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


def _validate_blueprint_payload(db: Session, payload: ExpertGoalBlueprintRequest) -> None:
    dom = db.get(DomainModel, payload.primary_domain_slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "INVALID_PRIMARY_DOMAIN",
                "message": f"Lĩnh vực chính '{payload.primary_domain_slug}' không tồn tại.",
            },
        )
    if payload.is_published and not dom.is_published:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "UNPUBLISHED_PRIMARY_DOMAIN",
                "message": (
                    f"Không thể xuất bản Goal Blueprint khi lĩnh vực '{payload.primary_domain_slug}' "
                    "vẫn ở trạng thái Nháp."
                ),
            },
        )
    if (
        payload.is_published
        and payload.path_mode == "se_adaptive"
        and payload.primary_domain_slug not in SE_CORE_DOMAINS
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "INVALID_PRIMARY_DOMAIN",
                "message": (
                    f"Goal Blueprint chế độ se_adaptive phải chọn lĩnh vực chính thuộc SE Core "
                    f"({', '.join(SE_CORE_DOMAINS)})."
                ),
            },
        )

    stmt = select(DomainConceptMapModel.concept_slug).where(
        DomainConceptMapModel.concept_slug.in_(payload.goal_nodes),
    )
    if payload.is_published:
        stmt = stmt.where(DomainConceptMapModel.lifecycle_status == "published")
        if payload.path_mode == "se_adaptive":
            stmt = stmt.where(DomainConceptMapModel.domain_slug.in_(SE_CORE_DOMAINS))
        else:
            stmt = stmt.where(DomainConceptMapModel.domain_slug == payload.primary_domain_slug)
    else:
        stmt = stmt.where(DomainConceptMapModel.lifecycle_status != "archived")

    valid_slugs = set(db.scalars(stmt).all())
    missing = [s for s in payload.goal_nodes if s not in valid_slugs]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": (
                    "INVALID_PUBLISHED_GOAL_NODES" if payload.is_published else "INVALID_GOAL_NODES"
                ),
                "message": (
                    f"goal_nodes chưa xuất bản hoặc không thuộc phạm vi lộ trình: {', '.join(missing)}"
                    if payload.is_published
                    else f"Unknown or archived goal_nodes: {', '.join(missing)}"
                ),
                "missing_nodes": missing,
            },
        )


def create_expert_goal_blueprint(
    db: Session,
    payload: ExpertGoalBlueprintRequest,
) -> dict[str, Any]:
    """Create a new SE Goal Blueprint after verifying domain and goal_nodes integrity."""
    if db.get(SeGoalBlueprintModel, payload.slug) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "BLUEPRINT_EXISTS",
                "message": f"Goal Blueprint '{payload.slug}' already exists.",
            },
        )
    _validate_blueprint_payload(db, payload)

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
    bump_kg_cache_epoch(
        [bp.primary_domain_slug, "se_adaptive"]
        if bp.path_mode == "se_adaptive"
        else [bp.primary_domain_slug]
    )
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
    _validate_blueprint_payload(db, payload)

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
    bump_kg_cache_epoch(
        [bp.primary_domain_slug, "se_adaptive"]
        if bp.path_mode == "se_adaptive"
        else [bp.primary_domain_slug]
    )
    return _serialize_blueprint(db, bp)


def delete_expert_goal_blueprint(
    db: Session,
    slug: str,
    actor_id: uuid.UUID | None = None,
    actor_role: str = "expert",
) -> dict[str, Any]:
    """Delete an unreferenced draft SE Goal Blueprint cleanly with audit logging."""
    bp = db.get(SeGoalBlueprintModel, slug)
    if bp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "BLUEPRINT_NOT_FOUND",
                "message": f"Goal Blueprint '{slug}' not found.",
            },
        )
    if bp.is_published:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PUBLISHED_BLUEPRINT_LOCKED",
                "message": (
                    "Không thể xóa Goal Blueprint đang xuất bản. "
                    "Hãy chuyển về trạng thái Nháp trước khi xóa."
                ),
            },
        )
    active_learners = count_blueprint_learners_internal(slug, db=db)
    if active_learners is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error_code": "ASSESSMENT_SERVICE_UNAVAILABLE",
                "message": (
                    "Không thể kiểm tra học viên đang dùng Goal Blueprint "
                    "vì dịch vụ Assessment tạm gián đoạn."
                ),
            },
        )
    if active_learners > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "BLUEPRINT_IN_USE_BY_LEARNERS",
                "message": (
                    f"Không thể xóa Goal Blueprint '{slug}' vì đang có "
                    f"{active_learners} học viên theo học lộ trình này."
                ),
            },
        )
    primary_domain = bp.primary_domain_slug
    db.delete(bp)
    db.commit()
    bump_kg_cache_epoch([primary_domain])
    if actor_id is not None:
        emit_audit_event(
            action="expert.delete_goal_blueprint",
            actor_id=str(actor_id),
            role=actor_role,
            resource=f"blueprint:{slug}",
            outcome="success",
            details={"slug": slug, "primary_domain_slug": primary_domain},
        )
    return {"deleted": True, "slug": slug}
