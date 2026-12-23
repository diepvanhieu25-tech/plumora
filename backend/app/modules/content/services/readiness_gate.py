"""Expert Studio: Readiness Matrix Gate, Safe Publish, Soft-Deprecate & Shadow Topology Check (D-46)."""

from __future__ import annotations

import uuid
from collections import deque
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.observability import emit_audit_event
from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    GradingRubricModel,
)
from app.modules.content.dag_validator import DagCycleError, validate_dag_acyclic
from app.modules.content.expert_schemas import ExpertDeprecateConceptRequest
from app.modules.content.services.domain_graph import _flush_content_caches_after_commit
from app.modules.content.services.readiness_validators import (
    evaluate_node_diagram_readiness,
    evaluate_node_lab_readiness,
    evaluate_node_playbook_readiness,
)
from app.modules.content.services.shadow_check import run_shadow_topology_check
from app.shared.events.outbox import record_outbox_event_in_tx


def _check_reachability(
    node_slugs: list[str],
    prereq_map: dict[str, list[str]],
) -> list[str]:
    """Verify every active node is reachable from at least one root node (in-degree == 0)."""
    slug_set = set(node_slugs)
    children: dict[str, list[str]] = {s: [] for s in node_slugs}
    roots: list[str] = []
    for slug in node_slugs:
        internal_prereqs = [p for p in prereq_map.get(slug, []) if p in slug_set]
        if not internal_prereqs:
            roots.append(slug)
        for p in internal_prereqs:
            children[p].append(slug)

    visited: set[str] = set(roots)
    q: deque[str] = deque(roots)
    while q:
        cur = q.popleft()
        for nxt in children.get(cur, []):
            if nxt not in visited:
                visited.add(nxt)
                q.append(nxt)

    return [s for s in node_slugs if s not in visited]


def get_domain_readiness(db: Session, domain_slug: str) -> dict[str, Any]:
    """Compute 5-column Readiness Matrix, Kahn DAG cycle check & reachability for a domain."""
    dom = db.get(DomainModel, domain_slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    all_nodes = db.scalars(
        select(DomainConceptMapModel)
        .where(DomainConceptMapModel.domain_slug == domain_slug)
        .order_by(DomainConceptMapModel.node_idx)
    ).all()
    active_nodes = [n for n in all_nodes if n.lifecycle_status != "archived"]
    slugs = [n.concept_slug for n in active_nodes]

    prereq_map = {n.concept_slug: list(n.prerequisites_json or []) for n in active_nodes}
    edges = [
        (n.concept_slug, p)
        for n in active_nodes
        for p in (n.prerequisites_json or [])
        if p in set(slugs)
    ]

    dag_valid = True
    dag_error: str | None = None
    if slugs:
        try:
            validate_dag_acyclic(slugs, edges)
        except DagCycleError as exc:
            dag_valid = False
            dag_error = str(exc)
    unreachable_nodes = _check_reachability(slugs, prereq_map) if (slugs and dag_valid) else []

    questions = (
        db.scalars(
            select(DepthQuestionModel).where(
                DepthQuestionModel.concept_slug.in_(slugs),
                DepthQuestionModel.is_active.is_(True),
            )
        ).all()
        if slugs
        else []
    )
    q_ids = [q.id for q in questions]
    rubric_q_ids = (
        set(
            db.scalars(
                select(GradingRubricModel.question_id).where(
                    GradingRubricModel.question_id.in_(q_ids)
                )
            ).all()
        )
        if q_ids
        else set()
    )
    ch_by_slug = {
        c.concept_slug: c
        for c in (
            db.scalars(
                select(CodeChallengeModel).where(
                    CodeChallengeModel.concept_slug.in_(slugs),
                    CodeChallengeModel.is_active.is_(True),
                )
            ).all()
            if slugs
            else []
        )
    }

    tiers_by_slug: dict[str, set[int]] = {s: set() for s in slugs}
    open_qs_by_slug: dict[str, list[uuid.UUID]] = {s: [] for s in slugs}
    for q in questions:
        tiers_by_slug.setdefault(q.concept_slug, set()).add(q.depth_tier)
        if q.task_type != "mcq":
            open_qs_by_slug.setdefault(q.concept_slug, []).append(q.id)

    matrix: list[dict[str, Any]] = []
    missing_items: list[str] = []
    ready_count = 0

    for n in active_nodes:
        has_playbook, playbook_missing_msg = evaluate_node_playbook_readiness(
            n.lesson_markdown, n.diagram_dsl_json
        )
        has_diagram = evaluate_node_diagram_readiness(n.diagram_dsl_json)
        tiers = tiers_by_slug.get(n.concept_slug, set())
        has_questions = len(tiers) == 5
        open_ids = open_qs_by_slug.get(n.concept_slug, [])
        has_rubrics = len(open_ids) > 0 and all(qid in rubric_q_ids for qid in open_ids)
        has_lab, lab_missing_msg = evaluate_node_lab_readiness(ch_by_slug.get(n.concept_slug))

        # Strict 5-pillar Readiness Gate: all 5 pillars are mandatory before Learn release
        node_missing: list[str] = []
        if not has_playbook and playbook_missing_msg:
            node_missing.append(playbook_missing_msg)
        if not has_diagram:
            node_missing.append("Sơ đồ Kiến trúc Động (DSL)")
        if not has_questions:
            node_missing.append(f"Câu hỏi 5 tầng ({len(tiers)}/5 tầng)")
        if not has_rubrics:
            node_missing.append("Rubric chấm tự luận (Tầng 3–5)")
        if not has_lab and lab_missing_msg:
            node_missing.append(lab_missing_msg)
        is_ready = len(node_missing) == 0
        if is_ready:
            ready_count += 1
        else:
            missing_items.append(f"{n.concept_slug}: {', '.join(node_missing)}")

        matrix.append(
            {
                "concept_slug": n.concept_slug,
                "title": n.title,
                "tier": n.tier,
                "lifecycle_status": n.lifecycle_status,
                "has_playbook": has_playbook,
                "has_diagram_dsl": has_diagram,
                "question_tiers_count": len(tiers),
                "has_questions": has_questions,
                "has_rubrics": has_rubrics,
                "has_engineering_lab": has_lab,
                "is_ready": is_ready,
                "missing": node_missing,
            }
        )

    total_active = len(active_nodes)
    readiness_pct = round((ready_count / total_active) * 100.0, 1) if total_active > 0 else 0.0
    can_publish = (
        total_active > 0
        and ready_count == total_active
        and dag_valid
        and len(unreachable_nodes) == 0
    )

    return {
        "domain_slug": dom.slug,
        "title": dom.title,
        "lifecycle_status": dom.lifecycle_status,
        "is_published": dom.is_published,
        "graph_version": dom.graph_version,
        "content_version": dom.content_version,
        "total_active_nodes": total_active,
        "ready_nodes_count": ready_count,
        "readiness_pct": readiness_pct,
        "dag_valid": dag_valid,
        "dag_error": dag_error,
        "unreachable_nodes": unreachable_nodes,
        "can_publish": can_publish,
        "missing_items": missing_items,
        "matrix": matrix,
    }


def publish_expert_domain(
    db: Session,
    domain_slug: str,
    expert_id: uuid.UUID,
) -> dict[str, Any]:
    """Publish a draft domain ONLY if Readiness Matrix == 100%, DAG is acyclic & reachable."""
    readiness = get_domain_readiness(db, domain_slug)
    if not readiness["can_publish"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "DOMAIN_NOT_READY",
                "message": (
                    f"Domain '{domain_slug}' chưa đạt 100% điều kiện xuất bản "
                    f"({readiness['readiness_pct']}%)."
                ),
                "missing_items": readiness["missing_items"],
                "dag_valid": readiness["dag_valid"],
                "unreachable_nodes": readiness["unreachable_nodes"],
            },
        )

    dom = db.get(DomainModel, domain_slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{domain_slug}' not found."},
        )

    active_rows = db.scalars(
        select(DomainConceptMapModel).where(
            DomainConceptMapModel.domain_slug == domain_slug,
            DomainConceptMapModel.lifecycle_status != "archived",
        )
    ).all()
    for row in active_rows:
        row.lifecycle_status = "published"

    dom.is_published = True
    dom.lifecycle_status = "published"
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
            "action": "publish_domain",
            "actor_id": str(expert_id),
        },
    )
    db.commit()
    _flush_content_caches_after_commit(db, [domain_slug])
    emit_audit_event(
        action="expert.publish_domain",
        actor_id=str(expert_id),
        role="expert",
        resource=f"domain:{domain_slug}",
        outcome="success",
        details={"graph_version": dom.graph_version, "readiness_pct": readiness["readiness_pct"]},
    )
    return {
        "domain_slug": dom.slug,
        "lifecycle_status": dom.lifecycle_status,
        "is_published": dom.is_published,
        "graph_version": dom.graph_version,
        "published_event_id": str(ev_id),
    }


def deprecate_expert_concept(
    db: Session,
    domain_slug: str,
    concept_slug: str,
    expert_id: uuid.UUID,
    payload: ExpertDeprecateConceptRequest,
) -> dict[str, Any]:
    """Soft-delete a concept (Published -> Archived) with mandatory Edge Re-wiring (D-46)."""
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
    target = next((n for n in nodes if n.concept_slug == concept_slug), None)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "CONCEPT_NOT_FOUND",
                "message": f"Concept '{concept_slug}' not found in domain '{domain_slug}'.",
            },
        )

    active_children = [
        n
        for n in nodes
        if n.concept_slug != concept_slug
        and n.lifecycle_status != "archived"
        and concept_slug in (n.prerequisites_json or [])
    ]
    missing_rewire = [
        c.concept_slug for c in active_children if c.concept_slug not in payload.rewire_edges
    ]
    if missing_rewire:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "EDGE_REWIRING_REQUIRED",
                "message": (
                    f"Không thể lưu trữ '{concept_slug}' vì còn {len(missing_rewire)} nút con phụ thuộc. "
                    "Bắt buộc nối lại cạnh tiên quyết (rewire_edges) trước khi lưu."
                ),
                "dependent_children": missing_rewire,
            },
        )

    # Validate resulting DAG has no cycle and no references to archived concept
    remaining_slugs = [
        n.concept_slug
        for n in nodes
        if n.concept_slug != concept_slug and n.lifecycle_status != "archived"
    ]
    remaining_set = set(remaining_slugs)
    new_prereqs_by_child: dict[str, list[str]] = {}
    for c in active_children:
        replacement = [
            p for p in payload.rewire_edges[c.concept_slug] if p != concept_slug and p in remaining_set
        ]
        kept = [p for p in (c.prerequisites_json or []) if p != concept_slug]
        merged = list(dict.fromkeys([*kept, *replacement]))
        new_prereqs_by_child[c.concept_slug] = merged

    new_edges: list[tuple[str, str]] = []
    for n in nodes:
        if n.concept_slug == concept_slug or n.lifecycle_status == "archived":
            continue
        prereqs = new_prereqs_by_child.get(n.concept_slug, list(n.prerequisites_json or []))
        for p in prereqs:
            if p in remaining_set:
                new_edges.append((n.concept_slug, p))
    try:
        validate_dag_acyclic(remaining_slugs, new_edges)
    except DagCycleError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": exc.error_code,
                "message": f"Edge re-wiring creates a DAG cycle: {exc}",
                "cycle_path": exc.cycle_path,
            },
        ) from exc

    for c in active_children:
        c.prerequisites_json = new_prereqs_by_child[c.concept_slug]
    target.lifecycle_status = "archived"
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
            "action": "deprecate_concept",
            "concept_slug": concept_slug,
            "rewired_children": [c.concept_slug for c in active_children],
            "reason": payload.reason,
        },
    )
    db.commit()
    _flush_content_caches_after_commit(db, [domain_slug])
    emit_audit_event(
        action="expert.deprecate_concept",
        actor_id=str(expert_id),
        role="expert",
        resource=f"domain:{domain_slug}/concept:{concept_slug}",
        outcome="success",
        details={
            "graph_version": dom.graph_version,
            "rewired_children": [c.concept_slug for c in active_children],
        },
    )
    return {
        "domain_slug": domain_slug,
        "concept_slug": concept_slug,
        "lifecycle_status": "archived",
        "graph_version": dom.graph_version,
        "rewired_children": new_prereqs_by_child,
        "published_event_id": str(ev_id),
    }


def _apply_concept_lifecycle_status(
    db: Session,
    dom: DomainModel,
    node: DomainConceptMapModel,
    *,
    target_status: str,
    action: str,
    expert_id: uuid.UUID,
) -> dict[str, Any]:
    node.lifecycle_status = target_status
    dom.graph_version += 1
    ev_id = uuid.uuid4()
    record_outbox_event_in_tx(
        db,
        event_id=ev_id,
        event_type="GraphTopologyUpdatedEvent",
        stream_name="plumora:stream:domain_events",
        payload={"event_id": str(ev_id), "occurred_at": datetime.now(UTC).isoformat(), "domain_slug": dom.slug, "graph_version": dom.graph_version, "action": action, "concept_slug": node.concept_slug},
    )
    db.commit()
    _flush_content_caches_after_commit(db, [dom.slug])
    emit_audit_event(action=f"expert.{action}", actor_id=str(expert_id), role="expert", resource=f"domain:{dom.slug}/concept:{node.concept_slug}", outcome="success", details={"graph_version": dom.graph_version})
    return {"domain_slug": dom.slug, "concept_slug": node.concept_slug, "lifecycle_status": target_status, "graph_version": dom.graph_version}


def publish_expert_concept(
    db: Session,
    domain_slug: str,
    concept_slug: str,
    expert_id: uuid.UUID,
) -> dict[str, Any]:
    """Promote a Draft concept to Published ONLY if all 5 pillars and published prereqs pass."""
    readiness = get_domain_readiness(db, domain_slug)
    row = next((r for r in readiness["matrix"] if r["concept_slug"] == concept_slug), None)
    node = db.get(DomainConceptMapModel, (domain_slug, concept_slug))
    dom = db.get(DomainModel, domain_slug)
    if row is None or node is None or dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "CONCEPT_NOT_FOUND", "message": f"Concept '{concept_slug}' not found in '{domain_slug}'."},
        )

    prereqs = [str(p) for p in (node.prerequisites_json or [])]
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
    unpublished_prereqs = [r.concept_slug for r in prereq_rows if r.lifecycle_status != "published"]

    if not readiness["dag_valid"] or not row["is_ready"] or unpublished_prereqs:
        missing = list(row["missing"])
        if unpublished_prereqs:
            missing.append(f"Tiên quyết chưa xuất bản: {', '.join(unpublished_prereqs)}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "CONCEPT_NOT_READY",
                "message": f"Khái niệm '{concept_slug}' chưa đủ 5 trụ cột để xuất bản lên Learn: {'; '.join(missing)}.",
                "missing": missing,
                "unpublished_prereqs": unpublished_prereqs,
            },
        )

    return _apply_concept_lifecycle_status(
        db, dom, node, target_status="published", action="publish_concept", expert_id=expert_id
    )


def unpublish_expert_concept(
    db: Session,
    domain_slug: str,
    concept_slug: str,
    expert_id: uuid.UUID,
) -> dict[str, Any]:
    """Revert a Published concept back to Draft (hidden from Learn) if no Published child depends on it."""
    dom = db.get(DomainModel, domain_slug)
    node = db.get(DomainConceptMapModel, (domain_slug, concept_slug))
    if dom is None or node is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "CONCEPT_NOT_FOUND", "message": f"Concept '{concept_slug}' not found in '{domain_slug}'."},
        )
    published_nodes = db.scalars(
        select(DomainConceptMapModel).where(
            DomainConceptMapModel.domain_slug == domain_slug,
            DomainConceptMapModel.lifecycle_status == "published",
        )
    ).all()
    dependents = [
        n.concept_slug
        for n in published_nodes
        if n.concept_slug != concept_slug and concept_slug in (n.prerequisites_json or [])
    ]
    if dependents:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "HAS_PUBLISHED_DEPENDENTS",
                "message": f"Không thể ẩn '{concept_slug}' vì có chủ đề đang xuất bản phụ thuộc vào nó: {', '.join(dependents)}.",
                "dependent_children": dependents,
            },
        )
    return _apply_concept_lifecycle_status(
        db, dom, node, target_status="draft", action="unpublish_concept", expert_id=expert_id
    )


__all__ = [
    "deprecate_expert_concept",
    "get_domain_readiness",
    "publish_expert_concept",
    "publish_expert_domain",
    "run_shadow_topology_check",
    "unpublish_expert_concept",
]
