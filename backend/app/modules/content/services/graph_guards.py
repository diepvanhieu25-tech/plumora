"""Validation guards for Expert Studio DAG topology updates."""

from __future__ import annotations

from fastapi import HTTPException, status

from app.db.models import DomainConceptMapModel, DomainModel
from app.modules.content.expert_schemas import ExpertUpdateGraphRequest


def validate_graph_update_guards(
    dom: DomainModel,
    existing_rows: list[DomainConceptMapModel],
    payload: ExpertUpdateGraphRequest,
) -> None:
    """Reject archived slug collisions, silent edge wipes on published graphs, and hard-deleting published nodes."""
    incoming_slugs = {n.slug for n in payload.nodes}
    archived_slugs = sorted(
        r.concept_slug
        for r in existing_rows
        if r.lifecycle_status == "archived" and r.concept_slug in incoming_slugs
    )
    if archived_slugs:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "ARCHIVED_CONCEPT_IMMUTABLE",
                "message": (
                    f"Không thể ghi đè chủ đề đã lưu trữ ({', '.join(archived_slugs)}). "
                    "Vui lòng tạo slug mới cho phiên bản thay thế."
                ),
                "archived_slugs": archived_slugs,
            },
        )

    had_edges = any(bool(r.prerequisites_json) for r in existing_rows if r.lifecycle_status != "archived")
    if dom.is_published and had_edges and len(payload.edges) == 0 and not payload.allow_clear_edges:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "GRAPH_EDGES_WIPE_BLOCKED",
                "message": (
                    "Không thể xóa trắng toàn bộ cạnh tiên quyết trên chuyên ngành đã xuất bản "
                    "khi chưa xác nhận allow_clear_edges."
                ),
            },
        )

    deleted_published = [
        r.concept_slug
        for r in existing_rows
        if r.lifecycle_status == "published" and r.concept_slug not in incoming_slugs
    ]
    if deleted_published:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PUBLISHED_CONCEPT_DELETE_BLOCKED",
                "message": (
                    f"Không thể xóa trực tiếp chủ đề đã xuất bản ({', '.join(deleted_published)}). "
                    "Hãy dùng quy trình Ngừng kích hoạt & Nối lại cạnh tiên quyết."
                ),
                "blocked_slugs": deleted_published,
            },
        )

    status_by_slug = {r.concept_slug: r.lifecycle_status for r in existing_rows}
    bad_pub_edges = [
        f"{e.concept_slug}->{e.prereq_slug}"
        for e in payload.edges
        if status_by_slug.get(e.concept_slug) == "published"
        and status_by_slug.get(e.prereq_slug, "draft") != "published"
    ]
    if bad_pub_edges:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "PUBLISHED_DEPENDS_ON_DRAFT",
                "message": (
                    "Không thể tạo cạnh tiên quyết từ chủ đề đã xuất bản tới chủ đề Nháp: "
                    f"{', '.join(bad_pub_edges[:5])}."
                ),
                "invalid_edges": bad_pub_edges,
            },
        )


def validate_graph_edges_in_node_set(
    node_slugs: list[str],
    edges: list[tuple[str, str]],
) -> None:
    """Reject prerequisite edges referencing unknown or archived concepts (G3-09)."""
    node_slug_set = set(node_slugs)
    invalid_edges = [
        f"{c}->{p}"
        for c, p in edges
        if c not in node_slug_set or p not in node_slug_set
    ]
    if invalid_edges:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "INVALID_GRAPH_EDGE",
                "message": (
                    "Cạnh tiên quyết trỏ tới chủ đề không tồn tại hoặc đã lưu trữ: "
                    f"{', '.join(invalid_edges[:5])}."
                ),
                "invalid_edges": invalid_edges,
            },
        )
