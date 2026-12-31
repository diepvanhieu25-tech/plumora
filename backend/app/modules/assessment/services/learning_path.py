"""Goal-conditioned personal SE learning-path lifecycle service (D-44)."""

from __future__ import annotations

import uuid
from collections import deque
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.models import UserLearningPathModel, UserModel
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.schemas_v2 import V2RecommendationResponse, V2RecommendedAction
from app.shared.contracts.adapters import get_competency_reader_port, get_content_catalog_port
from app.shared.contracts.dtos import DomainTopologyDTO

SE_CORE_DOMAINS: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
)

CORE_SPINE_SLUGS: tuple[str, ...] = (
    "net-internet",
    "os-basics",
    "web-http",
    "db-relational",
    "docker-containers",
    "api-rest",
)


def _resolve_blueprint_path_mode(db: Session, goal_blueprint_slug: str | None) -> str:
    """Resolve persisted blueprint path_mode ('se_adaptive' vs 'focused_domain') without cross-context leakage."""
    if not goal_blueprint_slug:
        return "focused_domain"
    from app.modules.assessment.services.onboarding_discovery import _fetch_published_blueprints

    for bp in _fetch_published_blueprints(db):
        if str(bp.get("slug", "")) == goal_blueprint_slug:
            mode = str(bp.get("path_mode", "")).strip()
            if mode in ("se_adaptive", "focused_domain"):
                return mode
    return "se_adaptive" if goal_blueprint_slug == "fresher-se-core" else "focused_domain"


def _is_se_adaptive_row(row: UserLearningPathModel | None, resolved_mode: str | None = None) -> bool:
    if resolved_mode in ("se_adaptive", "focused_domain"):
        return resolved_mode == "se_adaptive"
    if row is None:
        return False
    row_mode = getattr(row, "path_mode", None)
    if row_mode in ("se_adaptive", "focused_domain"):
        return bool(row_mode == "se_adaptive")
    return row.goal_blueprint_slug == "fresher-se-core"


def _compute_unified_se_subgraph_slugs(
    c_port: Any,
    target_slugs: list[str],
) -> list[str]:
    """Compute deduplicated cross-domain ancestor closure across the unified 33-node SE DAG."""
    prereqs_by_slug: dict[str, set[str]] = {}
    ordered_slugs: list[str] = []
    seen_order: set[str] = set()
    for dom in SE_CORE_DOMAINS:
        topo = c_port.get_domain_topology(dom)
        if topo is None:
            continue
        for node in sorted(topo.nodes, key=lambda x: x.node_idx):
            if node.concept_slug not in seen_order:
                seen_order.add(node.concept_slug)
                ordered_slugs.append(node.concept_slug)
            prereqs_by_slug.setdefault(node.concept_slug, set()).update(node.prerequisites)

    valid_targets = [s for s in target_slugs if s in seen_order]
    if not valid_targets:
        return ordered_slugs

    visited: set[str] = set(valid_targets)
    queue: deque[str] = deque(valid_targets)
    while queue:
        curr = queue.popleft()
        for prereq in prereqs_by_slug.get(curr, set()):
            if prereq in seen_order and prereq not in visited:
                visited.add(prereq)
                queue.append(prereq)
    return [s for s in ordered_slugs if s in visited]


def compute_goal_subgraph_slugs(
    topology: DomainTopologyDTO,
    target_slugs: list[str],
) -> list[str]:
    """Compute ordered ancestor closure (subgraph) leading to target_slugs inside topology."""
    node_by_slug = {n.concept_slug: n for n in topology.nodes}
    valid_targets = [s for s in target_slugs if s in node_by_slug]
    if not valid_targets:
        return [n.concept_slug for n in sorted(topology.nodes, key=lambda x: x.node_idx)]

    visited: set[str] = set(valid_targets)
    queue: deque[str] = deque(valid_targets)
    while queue:
        curr = queue.popleft()
        for prereq in node_by_slug[curr].prerequisites:
            if prereq in node_by_slug and prereq not in visited:
                visited.add(prereq)
                queue.append(prereq)

    return [
        n.concept_slug
        for n in sorted(topology.nodes, key=lambda x: x.node_idx)
        if n.concept_slug in visited
    ]


def get_user_learning_path_for_domain(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
) -> dict[str, Any]:
    """Read or return default personal learning-path goal configuration for (user_id, domain_slug)."""
    c_port = get_content_catalog_port(db)
    u_port = get_competency_reader_port(db)
    topology = c_port.get_domain_topology(domain_slug)
    if topology is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    row = db.scalars(
        select(UserLearningPathModel).where(
            UserLearningPathModel.user_id == user_id,
            UserLearningPathModel.domain_slug == domain_slug,
        )
    ).first()
    comp_map = u_port.get_user_competency_snapshot(user_id).by_slug()

    goal_type = row.goal_type if row is not None else "full_domain"
    goal_bp = row.goal_blueprint_slug if row is not None else None
    resolved_mode = (
        getattr(row, "path_mode", None)
        if row is not None and getattr(row, "path_mode", None) in ("se_adaptive", "focused_domain")
        else _resolve_blueprint_path_mode(db, goal_bp)
    )
    is_se_adaptive = _is_se_adaptive_row(row, resolved_mode)
    target_slugs = list(row.target_concept_slugs_json or []) if row is not None else []
    weekly_minutes = int(row.weekly_minutes) if row is not None else 180
    subgraph = (
        _compute_unified_se_subgraph_slugs(c_port, [])
        if is_se_adaptive
        else compute_goal_subgraph_slugs(topology, target_slugs)
    )

    se_topo = c_port.get_domain_topology("se_adaptive") if is_se_adaptive else None
    lab_nodes = se_topo.nodes if se_topo is not None else topology.nodes
    has_lab_by_slug = {n.concept_slug: bool(n.has_code_challenge) for n in lab_nodes}

    mastered_cnt = sum(
        1
        for slug in subgraph
        if (c := comp_map.get(slug)) is not None
        and c.depth_level_norm >= (1.0 if has_lab_by_slug.get(slug, True) else 0.75)
    )
    deep_or_more_cnt = sum(
        1
        for slug in subgraph
        if (c := comp_map.get(slug)) is not None and c.depth_level_norm >= 0.75
    )
    total_weight = sum(
        min(1.0, max(0.0, float(c.depth_level_norm)) / (1.0 if has_lab_by_slug.get(slug, True) else 0.75))
        for slug in subgraph
        if (c := comp_map.get(slug)) is not None
    )
    if not subgraph:
        progress_pct = 0.0
    elif mastered_cnt == len(subgraph):
        progress_pct = 100.0
    else:
        progress_pct = min(99.9, round((total_weight / len(subgraph)) * 100.0, 1))
    path_status = "completed" if (subgraph and mastered_cnt == len(subgraph)) else "active"

    se_phase: str | None = None
    phase_nodes_total: int | None = None
    phase_nodes_deep_or_more: int | None = None
    phase_nodes_mastered: int | None = None
    phase_progress_pct: float | None = None
    if is_se_adaptive:
        core_slugs = [s for s in CORE_SPINE_SLUGS if s in subgraph]
        phase_nodes_total = len(core_slugs)
        phase_nodes_deep_or_more = sum(
            1
            for s in core_slugs
            if (c := comp_map.get(s)) is not None and c.depth_level_norm >= 0.75
        )
        phase_nodes_mastered = sum(
            1
            for s in core_slugs
            if (c := comp_map.get(s)) is not None and c.depth_level_norm >= 1.0
        )
        se_phase = (
            "specialization"
            if (core_slugs and phase_nodes_deep_or_more >= len(core_slugs))
            else "core_spine"
        )
        core_weight = sum(
            min(1.0, max(0.0, float(c.depth_level_norm)) / 0.75)
            for s in core_slugs
            if (c := comp_map.get(s)) is not None
        )
        if not core_slugs:
            phase_progress_pct = 0.0
        elif phase_nodes_deep_or_more >= len(core_slugs):
            phase_progress_pct = 100.0
        else:
            phase_progress_pct = min(99.9, round((core_weight / len(core_slugs)) * 100.0, 1))

    return {
        "domain_slug": domain_slug,
        "goal_blueprint_slug": goal_bp,
        "preferred_cluster_slug": getattr(row, "preferred_cluster_slug", None) if row is not None else None,
        "path_mode": "se_adaptive" if is_se_adaptive else "focused_domain",
        "goal_type": goal_type,
        "target_concept_slugs": target_slugs,
        "goal_subgraph_slugs": subgraph,
        "weekly_minutes": weekly_minutes,
        "active_graph_version": row.active_graph_version if row is not None else topology.graph_version,
        "status": path_status,
        "goal_nodes_total": len(subgraph),
        "goal_nodes_deep_or_more": deep_or_more_cnt,
        "goal_nodes_mastered": mastered_cnt,
        "progress_pct": progress_pct,
        "se_phase": se_phase,
        "phase_nodes_total": phase_nodes_total,
        "phase_nodes_deep_or_more": phase_nodes_deep_or_more,
        "phase_nodes_mastered": phase_nodes_mastered,
        "phase_progress_pct": phase_progress_pct,
    }


def upsert_user_learning_path(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str,
    *,
    goal_type: str = "full_domain",
    goal_blueprint_slug: str | None = None,
    target_concept_slugs: list[str] | None = None,
    weekly_minutes: int = 180,
) -> dict[str, Any]:
    """Create or update a learner's personal SE goal & target concept subgraph for a domain."""
    c_port = get_content_catalog_port(db)
    topology = c_port.get_domain_topology(domain_slug)
    if topology is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    resolved_mode = _resolve_blueprint_path_mode(db, goal_blueprint_slug)
    is_adaptive = resolved_mode == "se_adaptive"
    valid_node_slugs = {n.concept_slug for n in topology.nodes}
    if is_adaptive:
        for dom in SE_CORE_DOMAINS:
            other_topo = c_port.get_domain_topology(dom)
            if other_topo is not None:
                valid_node_slugs.update(n.concept_slug for n in other_topo.nodes)
    resolved_targets = list(target_concept_slugs or [])
    if goal_type == "target_concept":
        resolved_targets = [s for s in resolved_targets if s in valid_node_slugs]
        if not resolved_targets:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "error_code": "INVALID_TARGET_CONCEPTS",
                    "message": "At least one valid target concept slug in this domain is required.",
                },
            )
    else:
        goal_type = "full_domain"
        resolved_targets = []

    now = datetime.now(UTC)
    from app.modules.assessment.services.notifications import _sync_ebbinghaus_coalesced_reminder

    with SqlAlchemyUnitOfWork(db).atomic_user_mutation(user_id):
        existing_paths = db.scalars(
            select(UserLearningPathModel).where(UserLearningPathModel.user_id == user_id)
        ).all()
        row: UserLearningPathModel | None = None
        for p in existing_paths:
            if p.domain_slug == domain_slug:
                row = p
            elif p.status == "active":
                p.status = "paused"
                p.updated_at = now
        # Flush paused rows before activating row to satisfy uq_user_learning_paths_single_active
        db.flush()

        if row is None:
            row = UserLearningPathModel(
                user_id=user_id,
                domain_slug=domain_slug,
                goal_blueprint_slug=goal_blueprint_slug,
                path_mode=resolved_mode,
                goal_type=goal_type,
                target_concept_slugs_json=resolved_targets,
                weekly_minutes=max(30, min(1200, int(weekly_minutes))),
                active_graph_version=topology.graph_version,
                status="active",
                created_at=now,
                updated_at=now,
            )
            db.add(row)
        else:
            row.goal_blueprint_slug = goal_blueprint_slug
            row.path_mode = resolved_mode
            row.goal_type = goal_type
            row.target_concept_slugs_json = resolved_targets
            row.weekly_minutes = max(30, min(1200, int(weekly_minutes)))
            row.active_graph_version = topology.graph_version
            row.status = "active"
            row.updated_at = now
        _sync_ebbinghaus_coalesced_reminder(db, user_id)
    from app.modules.assessment.services.competency_helpers import _invalidate_user_competency_cache

    _invalidate_user_competency_cache(user_id)
    return get_user_learning_path_for_domain(db, user_id, domain_slug)


def set_se_focus_cluster(
    db: Session,
    user_id: uuid.UUID,
    cluster_slug: str | None,
) -> dict[str, Any]:
    """Persist sticky Phase 2 focus cluster inside active se_adaptive path without leaving SE Toàn diện."""
    normalized = cluster_slug.strip().lower() if isinstance(cluster_slug, str) and cluster_slug.strip() else None
    if normalized is not None and normalized not in SE_CORE_DOMAINS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "INVALID_CLUSTER_SLUG",
                "message": f"Nhánh '{normalized}' không thuộc 5 chuyên ngành của SE Toàn diện.",
            },
        )
    now = datetime.now(UTC)
    with SqlAlchemyUnitOfWork(db).atomic_user_mutation(user_id):
        active_row = db.scalars(
            select(UserLearningPathModel)
            .where(
                UserLearningPathModel.user_id == user_id,
                UserLearningPathModel.status == "active",
            )
            .order_by(desc(UserLearningPathModel.updated_at))
            .limit(1)
        ).first()
        if active_row is None or not _is_se_adaptive_row(active_row):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "error_code": "SE_ADAPTIVE_NOT_ACTIVE",
                    "message": "Bạn cần đang học lộ trình SE Toàn diện để chọn nhánh ưu tiên Pha 2.",
                },
            )
        active_row.preferred_cluster_slug = normalized
        active_row.updated_at = now
        active_domain = active_row.domain_slug
        if normalized is not None:
            from app.modules.assessment.services.notifications import (
                resolve_user_notifications_by_dedupe,
            )

            resolve_user_notifications_by_dedupe(db, user_id, ("se_phase1_complete",))
    from app.modules.assessment.services.competency_helpers import _invalidate_user_competency_cache

    _invalidate_user_competency_cache(user_id)
    return get_user_learning_path_for_domain(db, user_id, active_domain)


def enforce_active_goal_domain(
    db: Session,
    user_id: uuid.UUID,
    domain_slug: str | None,
) -> None:
    """Enforce single committed active goal: block starting new learning in unrelated domains (D-60)."""
    if not domain_slug:
        return
    active_row = db.scalars(
        select(UserLearningPathModel)
        .where(
            UserLearningPathModel.user_id == user_id,
            UserLearningPathModel.status == "active",
        )
        .order_by(desc(UserLearningPathModel.updated_at))
        .limit(1)
    ).first()
    if active_row is None:
        return
    if _is_se_adaptive_row(active_row) and domain_slug in SE_CORE_DOMAINS:
        return
    if active_row.domain_slug != domain_slug:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "DOMAIN_NOT_IN_ACTIVE_GOAL",
                "message": (
                    "Chuyên ngành này không thuộc mục tiêu đang học. "
                    "Hãy đổi mục tiêu chính trước khi bắt đầu để tránh học lan man."
                ),
                "active_domain_slug": active_row.domain_slug,
            },
        )


def _is_se_placement_completed(db: Session, user_id: uuid.UUID) -> bool:
    """True when learner completed/skipped se_adaptive placement or started any Core Spine node."""
    from app.db.models import AssessmentSessionModel, UserNodeCompetencyModel

    core_slugs = CORE_SPINE_SLUGS
    sess = db.scalars(
        select(AssessmentSessionModel.id)
        .where(
            AssessmentSessionModel.user_id == user_id,
            AssessmentSessionModel.domain_slug == "se_adaptive",
            AssessmentSessionModel.session_mode == "placement",
            AssessmentSessionModel.status.in_(["completed", "skipped"]),
        )
        .limit(1)
    ).first()
    if sess is not None:
        return True
    prog = db.scalars(
        select(UserNodeCompetencyModel.concept_slug)
        .where(
            UserNodeCompetencyModel.user_id == user_id,
            UserNodeCompetencyModel.concept_slug.in_(core_slugs),
            UserNodeCompetencyModel.depth_level_norm >= 0.25,
        )
        .limit(1)
    ).first()
    return prog is not None


def get_active_learning_path_for_user(db: Session, user_id: uuid.UUID) -> dict[str, Any]:
    """Return the learner's single committed active SE goal path across all domains."""
    row = db.scalars(
        select(UserLearningPathModel)
        .where(
            UserLearningPathModel.user_id == user_id,
            UserLearningPathModel.status == "active",
        )
        .order_by(desc(UserLearningPathModel.updated_at))
        .limit(1)
    ).first()
    if row is None:
        row = db.scalars(
            select(UserLearningPathModel)
            .where(UserLearningPathModel.user_id == user_id)
            .order_by(desc(UserLearningPathModel.updated_at))
            .limit(1)
        ).first()
    se_placed = _is_se_placement_completed(db, user_id)
    if row is None:
        return {"has_active_goal": False, "active_path": None, "se_placement_completed": se_placed}
    try:
        enriched = get_user_learning_path_for_domain(db, user_id, row.domain_slug)
    except HTTPException:
        return {"has_active_goal": False, "active_path": None, "se_placement_completed": se_placed}
    return {"has_active_goal": True, "active_path": enriched, "se_placement_completed": se_placed}


def recommend_v2_next_step(
    db: Session,
    user: UserModel,
    domain_slug: str,
) -> V2RecommendationResponse:
    """Rule-guarded fallback recommendation respecting INV-SEQ-01, INV-SEQ-02 & Ebbinghaus review."""
    from app.modules.content.kg_service import get_domain_roadmap_for_user

    roadmap = get_domain_roadmap_for_user(db, user.id, domain_slug, 0.0)
    review_nodes = sorted(
        [n for n in roadmap.nodes if n.needs_review],
        key=lambda n: n.retention_ebbinghaus,
    )
    if review_nodes:
        target = review_nodes[0]
        return V2RecommendationResponse(
            domain_slug=domain_slug,
            status="active",
            recommended_action=V2RecommendedAction(
                concept_slug=target.slug,
                title=target.title,
                tier=target.tier,
                learning_mode="Spaced_Review",
                reason_vi=f"Độ nhớ Ebbinghaus giảm còn {int(target.retention_ebbinghaus * 100)}% (< 60%), cần ôn tập ngay.",
            ),
            policy_source="fallback_rule",
            state_source="postgres_fallback",
            guardrail_applied=True,
            retention_alert=True,
            checkpoint_sha256="",
        )

    eligible_incomplete = [n for n in roadmap.nodes if n.is_eligible and n.depth_level_norm < 1.0]
    if not eligible_incomplete:
        return V2RecommendationResponse(
            domain_slug=domain_slug,
            status="completed",
            recommended_action=None,
            policy_source="fallback_rule",
            state_source="postgres_fallback",
            guardrail_applied=True,
            retention_alert=False,
            checkpoint_sha256="",
        )

    target = min(eligible_incomplete, key=lambda n: (n.tier, n.depth_level_norm, n.node_idx))
    if target.depth_level_norm >= 0.75 and target.has_code_challenge and target.code_practice_score < 1.0:
        mode = "Code_Practice"
        reason = "Đã hiểu bản chất (75%), hãy thực hành Engineering Lab để đạt Làm chủ (100%)."
    elif target.depth_level_norm >= 0.25 or target.playbook_completed:
        mode = "Deep_Probe"
        reason = "Đã hoàn thành lý thuyết nền tảng, hãy đào sâu 5 tầng để nâng mức hiểu và mở khóa nhánh tiếp theo."
    else:
        mode = "Learn_New"
        reason = "Khái niệm đã mở khóa theo đồ thị tiên quyết DAG, hãy đọc bài giảng Playbook trước."

    return V2RecommendationResponse(
        domain_slug=domain_slug,
        status="active",
        recommended_action=V2RecommendedAction(
            concept_slug=target.slug,
            title=target.title,
            tier=target.tier,
            learning_mode=mode,
            reason_vi=reason,
        ),
        policy_source="fallback_rule",
        state_source="postgres_fallback",
        guardrail_applied=True,
        retention_alert=False,
        checkpoint_sha256="",
    )
