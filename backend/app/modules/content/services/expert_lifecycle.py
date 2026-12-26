"""Expert Studio lifecycle operations: domain update/delete draft & engineering lab archive."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.observability import emit_audit_event
from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    GradingRubricModel,
    SeGoalBlueprintModel,
)
from app.modules.content.expert_schemas import ExpertUpdateDomainRequest
from app.modules.content.services.domain_graph import (
    _emit_content_mutation_in_tx,
    _flush_content_caches_after_commit,
)
from app.shared.events.internal_client import bump_kg_cache_epoch


def update_expert_domain(
    db: Session,
    slug: str,
    payload: ExpertUpdateDomainRequest,
    actor_id: uuid.UUID | None = None,
    actor_role: str = "expert",
) -> dict[str, Any]:
    """Update domain title and description cleanly without altering graph topology."""
    dom = db.get(DomainModel, slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{slug}' not found."},
        )
    dom.title = payload.title.strip()
    dom.description = payload.description.strip()
    affected = _emit_content_mutation_in_tx(
        db,
        domain_slug=slug,
        change_summary=f"Updated domain metadata for {slug}",
        structural=False,
    )
    db.commit()
    db.refresh(dom)
    _flush_content_caches_after_commit(db, affected)
    if actor_id is not None:
        emit_audit_event(
            action="expert.update_domain",
            actor_id=str(actor_id),
            role=actor_role,
            resource=f"domain:{slug}",
            outcome="success",
            details={"domain_slug": slug, "title": dom.title},
        )
    return {
        "slug": dom.slug,
        "title": dom.title,
        "description": dom.description,
        "is_published": dom.is_published,
        "lifecycle_status": dom.lifecycle_status,
        "graph_version": dom.graph_version,
        "content_version": dom.content_version,
    }


def delete_expert_draft_domain(
    db: Session,
    slug: str,
    actor_id: uuid.UUID,
    actor_role: str = "expert",
) -> dict[str, Any]:
    """Delete a draft domain and orphan-only concept content; published/referenced domains are blocked."""
    dom = db.get(DomainModel, slug)
    if dom is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{slug}' not found."},
        )
    if dom.is_published or dom.lifecycle_status == "published":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PUBLISHED_DOMAIN_LOCKED",
                "message": "Không thể xóa lĩnh vực đã xuất bản. Hãy giữ hoặc lưu trữ thay vì xóa.",
            },
        )
    ref_bp = db.scalars(
        select(SeGoalBlueprintModel.slug).where(SeGoalBlueprintModel.primary_domain_slug == slug)
    ).first()
    if ref_bp is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "DOMAIN_REFERENCED_BY_BLUEPRINT",
                "message": f"Không thể xóa lĩnh vực đang được Goal Blueprint '{ref_bp}' tham chiếu.",
            },
        )

    domain_concept_slugs = list(
        db.scalars(
            select(DomainConceptMapModel.concept_slug).where(
                DomainConceptMapModel.domain_slug == slug
            )
        ).all()
    )
    if domain_concept_slugs:
        other_refs = set(
            db.scalars(
                select(DomainConceptMapModel.concept_slug).where(
                    DomainConceptMapModel.concept_slug.in_(domain_concept_slugs),
                    DomainConceptMapModel.domain_slug != slug,
                )
            ).all()
        )
        candidate_orphans = {s for s in domain_concept_slugs if s not in other_refs}
        if candidate_orphans:
            for other_bp in db.scalars(select(SeGoalBlueprintModel)).all():
                bp_nodes = {str(x) for x in (other_bp.goal_nodes_json or [])}
                overlap = sorted(candidate_orphans & bp_nodes)
                if overlap:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail={
                            "error_code": "DOMAIN_REFERENCED_BY_BLUEPRINT",
                            "message": (
                                f"Không thể xóa lĩnh vực vì Goal Blueprint '{other_bp.slug}' "
                                f"đang tham chiếu chủ đề ({', '.join(overlap[:3])})."
                            ),
                        },
                    )
    db.execute(delete(DomainConceptMapModel).where(DomainConceptMapModel.domain_slug == slug))
    if domain_concept_slugs:
        still_referenced = set(
            db.scalars(
                select(DomainConceptMapModel.concept_slug).where(
                    DomainConceptMapModel.concept_slug.in_(domain_concept_slugs)
                )
            ).all()
        )
        orphan_slugs = [s for s in domain_concept_slugs if s not in still_referenced]
        if orphan_slugs:
            orphan_q_ids = list(
                db.scalars(
                    select(DepthQuestionModel.id).where(
                        DepthQuestionModel.concept_slug.in_(orphan_slugs)
                    )
                ).all()
            )
            if orphan_q_ids:
                db.execute(
                    delete(GradingRubricModel).where(
                        GradingRubricModel.question_id.in_(orphan_q_ids)
                    )
                )
            db.execute(
                delete(DepthQuestionModel).where(
                    DepthQuestionModel.concept_slug.in_(orphan_slugs)
                )
            )
            db.execute(
                delete(CodeChallengeModel).where(
                    CodeChallengeModel.concept_slug.in_(orphan_slugs)
                )
            )
    db.delete(dom)
    db.commit()
    bump_kg_cache_epoch([slug])
    emit_audit_event(
        action="expert.delete_draft_domain",
        actor_id=str(actor_id),
        role=actor_role,
        resource=f"domain:{slug}",
        outcome="success",
        details={"domain_slug": slug},
    )
    return {"deleted": True, "slug": slug}


def archive_expert_code_challenge(
    db: Session,
    concept_slug: str,
    challenge_id: uuid.UUID,
    actor_id: uuid.UUID,
    actor_role: str = "expert",
) -> dict[str, Any]:
    """Archive an Engineering Lab version while protecting the last active lab on published concepts."""
    ch = db.get(CodeChallengeModel, challenge_id)
    if ch is None or ch.concept_slug != concept_slug:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "LAB_NOT_FOUND", "message": "Không tìm thấy bài Engineering Lab."},
        )
    if ch.is_active:
        has_published_concept = (
            db.scalars(
                select(DomainConceptMapModel.domain_slug).where(
                    DomainConceptMapModel.concept_slug == concept_slug,
                    DomainConceptMapModel.lifecycle_status == "published",
                )
            ).first()
            is not None
        )
        other_active_count = int(
            db.scalar(
                select(func.count())
                .select_from(CodeChallengeModel)
                .where(
                    CodeChallengeModel.concept_slug == concept_slug,
                    CodeChallengeModel.is_active.is_(True),
                    CodeChallengeModel.id != challenge_id,
                )
            )
            or 0
        )
        if has_published_concept and other_active_count == 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "error_code": "LAST_ACTIVE_LAB_LOCKED",
                    "message": "Không thể lưu trữ bài Lab duy nhất đang hoạt động của chủ đề đã xuất bản.",
                },
            )
        ch.is_active = False

    affected = _emit_content_mutation_in_tx(
        db,
        concept_slug=concept_slug,
        change_summary=f"Archived engineering lab {challenge_id} for {concept_slug}",
    )
    db.commit()
    _flush_content_caches_after_commit(db, affected)
    emit_audit_event(
        action="expert.archive_code_challenge",
        actor_id=str(actor_id),
        role=actor_role,
        resource=f"lab:{challenge_id}",
        outcome="success",
        details={"concept_slug": concept_slug, "challenge_id": str(challenge_id)},
    )
    return {
        "archived": True,
        "item_id": str(challenge_id),
        "concept_slug": concept_slug,
    }
