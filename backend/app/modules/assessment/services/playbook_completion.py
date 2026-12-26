"""Playbook Completion Service (INV-SEQ-01): Quick Check grading & Ebbinghaus update."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import UTC, datetime

from fastapi import HTTPException, status
from plumora_rl.domain import LearningMode
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import AttemptRecordModel, UserModel
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.depth_state_machine import depth_label_for_norm
from app.modules.assessment.schemas_v2 import PlaybookCompleteRequest, PlaybookCompleteResponse
from app.modules.assessment.services.competency_helpers import (
    _build_competency_out,
    _build_domain_obs_snapshot,
    _bump_user_state_version_if_accessible,
    _check_concept_eligible,
    _compute_real_retention,
    _get_or_create_competency,
    _invalidate_user_competency_cache,
)
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.contracts.ports import ContentCatalogPort


def complete_concept_playbook_impl(
    db: Session,
    user: UserModel,
    domain_slug: str,
    concept_slug: str,
    payload: PlaybookCompleteRequest,
    catalog_port: ContentCatalogPort | None = None,
    invalidate_cache_fn: Callable[[uuid.UUID], None] | None = None,
) -> PlaybookCompleteResponse:
    """Mark Playbook completed (INV-SEQ-01): elevates 0.0 -> 0.25 (Surface) or 0.50 with Quick Check."""
    from app.modules.assessment.services.learning_path import enforce_active_goal_domain

    enforce_active_goal_domain(db, user.id, domain_slug)
    catalog = catalog_port or get_content_catalog_port(db)
    _check_concept_eligible(db, user.id, domain_slug, concept_slug, catalog)

    sub_id = payload.submission_id
    uow = SqlAlchemyUnitOfWork(db)
    with uow.atomic_user_mutation(user.id):
        if sub_id is not None:
            existing = db.scalars(
                select(AttemptRecordModel).where(
                    AttemptRecordModel.user_id == user.id,
                    AttemptRecordModel.submission_id == sub_id,
                )
            ).first()
            if existing is not None:
                if existing.concept_slug != concept_slug or existing.attempt_type != "playbook_complete":
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail={
                            "error_code": "SUBMISSION_ID_CONFLICT",
                            "message": "submission_id already used for a different concept or attempt.",
                        },
                    )
                cached = dict(existing.response_json)
                cached["idempotent_replay"] = True
                return PlaybookCompleteResponse(**cached)

        obs_before = _build_domain_obs_snapshot(
            db, user.id, domain_slug, catalog, target_concept_slug=concept_slug
        )
        comp = _get_or_create_competency(db, user.id, concept_slug)
        depth_before = float(comp.depth_level_norm)
        ret_before = _compute_real_retention(comp)
        code_before = float(comp.code_practice_score)
        stab_before = float(comp.stability_s)

        from app.modules.assessment.services.completion_helpers import (
            compute_unlocked_next_concepts,
            emit_competency_outbox_event_in_tx,
            evaluate_quick_check_with_guidance,
        )

        already_completed = depth_before >= 0.25 and comp.playbook_completed_at is not None
        already_mastered = depth_before >= 0.75
        target_depth = 0.25
        target_conf = 0.55
        bundle = catalog.get_concept_bundle(concept_slug)
        qc_eval = evaluate_quick_check_with_guidance(
            bundle.node.diagram_dsl_json if bundle else None,
            payload.quick_check_answers,
            reveal_explanations=(already_completed or already_mastered),
        )
        if qc_eval["total"] > 0 and not already_completed and not already_mastered and not qc_eval["passed"]:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "error_code": "QUICK_CHECK_NOT_PASSED",
                    "message": (
                        f"Bạn trả lời đúng {qc_eval['correct']}/{qc_eval['total']} câu Kiểm tra Hiểu nhanh "
                        "(cần đạt >= 80%). Hãy đọc kỹ lại phần gợi ý bên dưới rồi thử lại."
                    ),
                    "correct": qc_eval["correct"],
                    "total": qc_eval["total"],
                    "review_sections": qc_eval["review_sections"],
                    "retry_after_seconds": 20,
                },
            )
        if payload.quick_check_answers:
            q_by_id = {str(q.id): q for q in (bundle.questions if bundle else ())}
            deduped_q: dict[str, str] = {}
            for ans in payload.quick_check_answers:
                qid = str(ans.get("question_id", ""))
                if qid in q_by_id and q_by_id[qid].correct_option_key:
                    deduped_q[qid] = str(ans.get("selected_option", "")).upper()
            q_eval = len(deduped_q)
            q_correct = sum(
                1 for qid, sel in deduped_q.items() if sel == (q_by_id[qid].correct_option_key or "").upper()
            )
            if q_eval > 0 and (q_correct / q_eval) >= 0.80:
                target_depth = 0.50
                target_conf = 0.70

        now = datetime.now(UTC)
        if not already_mastered or qc_eval["total"] == 0 or qc_eval["passed"]:
            comp.playbook_completed_at = comp.playbook_completed_at or now
        if target_depth > comp.depth_level_norm:
            comp.depth_level_norm = target_depth
            comp.peak_depth_level_norm = max(comp.peak_depth_level_norm, target_depth)
            comp.depth_label = depth_label_for_norm(target_depth)
            comp.confidence = max(comp.confidence, target_conf)
            if target_depth >= 0.50:
                comp.last_practiced_at = now
        ret_after = _compute_real_retention(comp)
        comp.effective_mastery = round(float(comp.depth_level_norm) * ret_after, 4)
        comp.updated_at = now
        _bump_user_state_version_if_accessible(db, user.id)
        db.flush()

        # Skip polluting RL buffer when learner re-reads a completed Playbook or self-reviews a mastered concept
        if (not already_completed and not already_mastered) or float(comp.depth_level_norm) > depth_before:
            emit_competency_outbox_event_in_tx(
                db,
                user_id=user.id,
                domain_slug=domain_slug,
                concept_slug=concept_slug,
                action_mode="Learn_New",
                rl_mode=LearningMode.LEARN_NEW,
                comp=comp,
                obs_before=obs_before,
                depth_before=depth_before,
                ret_before=ret_before,
                code_before=code_before,
                step_passed=True,
                catalog=catalog,
            )
        has_qc = qc_eval["total"] > 0
        resp_obj = PlaybookCompleteResponse(
            domain_slug=domain_slug,
            concept_slug=concept_slug,
            playbook_completed=True,
            idempotent_replay=False,
            updated_competency=_build_competency_out(comp, stability_before=stab_before),
            quick_check_explanations=qc_eval["explanations"],
            quick_check_passed=bool(qc_eval["passed"]) if has_qc else None,
            quick_check_correct=int(qc_eval["correct"]) if has_qc else None,
            quick_check_total=int(qc_eval["total"]) if has_qc else None,
            quick_check_correct_keys=dict(qc_eval.get("correct_keys", {})) if has_qc else {},
            unlocked_concepts=compute_unlocked_next_concepts(
                db, user.id, domain_slug, concept_slug, catalog
            ),
        )
        if sub_id is not None:
            db.add(
                AttemptRecordModel(
                    user_id=user.id,
                    submission_id=sub_id,
                    session_id=None,
                    concept_slug=concept_slug,
                    attempt_type="playbook_complete",
                    question_or_challenge_id=uuid.uuid5(uuid.NAMESPACE_DNS, concept_slug),
                    step_score=1.0,
                    passed=True,
                    grader_source="playbook_completion",
                    response_json=resp_obj.model_dump(mode="json"),
                )
            )
    (invalidate_cache_fn or _invalidate_user_competency_cache)(user.id)
    return resp_obj
