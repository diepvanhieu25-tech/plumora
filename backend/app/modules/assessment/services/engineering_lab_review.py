"""Interactive PR Code Review & Incident Triage Engineering Lab grading service (D-60 Hướng 1)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import HTTPException, status
from plumora_rl.domain import LearningMode
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import AttemptRecordModel, UserModel, UserNodeCompetencyModel
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.graders_registry import validate_written_explanation
from app.modules.assessment.rubric_grader import RubricCriterion
from app.modules.assessment.schemas_v2 import (
    EngineeringLabReviewSubmitRequest,
    EngineeringLabReviewSubmitResponse,
    TutorFeedbackOut,
)
from app.modules.assessment.services.competency_helpers import (
    _RUBRIC_SERVICE,
    _build_competency_out,
    _build_domain_obs_snapshot,
    _bump_user_state_version_if_accessible,
    _check_concept_eligible,
    _compute_real_retention,
    _get_or_create_competency,
    _invalidate_user_competency_cache,
)
from app.modules.assessment.services.completion_helpers import (
    apply_lab_completion_in_tx,
    emit_competency_outbox_event_in_tx,
)
from app.modules.assessment.services.learning_path import enforce_active_goal_domain
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.contracts.ports import ContentCatalogPort


def _assert_replay_matches(
    record: AttemptRecordModel,
    concept_slug: str,
    challenge_id: uuid.UUID,
) -> None:
    if record.concept_slug != concept_slug or record.question_or_challenge_id != challenge_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error_code": "SUBMISSION_ID_CONFLICT", "message": "submission_id already used."},
        )


def _f1_score_sets(selected: set[Any], expected: set[Any]) -> float:
    if not expected:
        return 1.0
    if not selected:
        return 0.0
    hits = len(selected & expected)
    if hits == 0:
        return 0.0
    precision = hits / len(selected)
    recall = hits / len(expected)
    return round(2 * precision * recall / (precision + recall), 4)


def submit_engineering_lab_review(
    db: Session,
    user: UserModel,
    concept_slug: str,
    payload: EngineeringLabReviewSubmitRequest,
    domain_slug: str | None = None,
    catalog_port: ContentCatalogPort | None = None,
) -> EngineeringLabReviewSubmitResponse:
    """Grade Interactive PR Code Review / Incident Triage Lab using 3-Phase UoW."""
    catalog = catalog_port or get_content_catalog_port(db)

    existing_fast = db.scalars(
        select(AttemptRecordModel).where(
            AttemptRecordModel.user_id == user.id,
            AttemptRecordModel.submission_id == payload.submission_id,
        )
    ).first()
    if existing_fast is not None:
        _assert_replay_matches(existing_fast, concept_slug, payload.challenge_id)
        cached = dict(existing_fast.response_json)
        cached["idempotent_replay"] = True
        return EngineeringLabReviewSubmitResponse(**cached)

    node = _check_concept_eligible(db, user.id, domain_slug, concept_slug, catalog)
    enforce_active_goal_domain(db, user.id, domain_slug or node.domain_slug)

    comp_preview = db.get(UserNodeCompetencyModel, (user.id, concept_slug))
    playbook_done = comp_preview is not None and (
        comp_preview.playbook_completed_at is not None or comp_preview.depth_level_norm >= 0.25
    )
    if not playbook_done:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PLAYBOOK_NOT_COMPLETED",
                "message": "Complete the concept Playbook lesson before submitting Engineering Lab solutions.",
            },
        )
    if comp_preview is None or comp_preview.depth_level_norm < 0.75 or int(getattr(comp_preview, "highest_verified_tier", 0) or 0) < 5:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "SEQUENTIAL_PREREQUISITE_REQUIRED",
                "message": "Bạn cần hoàn thành Kiểm tra Đào sâu 5 tầng (đạt Tầng 5 và >= 75%) trước khi nộp bài Engineering Lab.",
            },
        )

    explanation = validate_written_explanation(payload.review_explanation)
    bundle = catalog.get_concept_bundle(concept_slug)
    ch = bundle.code_challenge if bundle is not None else None
    if ch is None or ch.id != payload.challenge_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "CODE_CHALLENGE_NOT_FOUND", "message": "Challenge not found."},
        )

    cfg = dict(ch.lab_config_json or {})
    if ch.lab_type not in ("pr_review", "incident_triage") or not cfg.get("buggy_lines"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "REVIEW_LAB_NOT_SUPPORTED",
                "message": "Chủ đề này sử dụng Engineering Code/SQL Sandbox, không hỗ trợ nộp bài dạng PR Review.",
            },
        )
    expected_lines = {int(x) for x in (cfg.get("buggy_lines") or [])}
    selected_lines = {int(x) for x in payload.selected_lines}
    line_score = _f1_score_sets(selected_lines, expected_lines)

    expected_causes = {str(x) for x in (cfg.get("correct_causes") or [])}
    selected_causes = {str(x) for x in payload.selected_causes}
    cause_score = _f1_score_sets(selected_causes, expected_causes)

    raw_criteria = cfg.get("rubric_criteria") or []
    criteria = [
        RubricCriterion(
            name=str(c["name"]),
            weight=float(c["weight"]),
            required_keywords=[str(k) for k in c.get("required_keywords", [])],
            socratic_hint=str(c["socratic_hint"]) if c.get("socratic_hint") else None,
        )
        for c in raw_criteria
        if isinstance(c, dict)
    ]
    if not criteria:
        criteria = [
            RubricCriterion(
                name="Phân tích nguyên nhân gốc & hướng xử lý",
                weight=1.0,
                required_keywords=["lỗi", "sửa", "nguyên nhân", "kiểm tra"],
            )
        ]
    ref_exp = str(cfg.get("reference_explanation") or ch.prompt)

    # Phase 2: Grade outside DB lock (with Socratic hints when first miss)
    grade_res = _RUBRIC_SERVICE.grade_with_fallback(
        prompt=ch.prompt,
        written_explanation=explanation,
        criteria=criteria,
        reference_explanation=ref_exp,
        hide_missing_keywords=False,
        db=db,
        caller_feature="engineering_lab_review",
    )
    total_score = round(
        0.35 * line_score + 0.25 * cause_score + 0.40 * grade_res.rubric_score, 4
    )
    passed_lab = total_score >= 0.75

    line_feedback = {
        "matched": sorted(selected_lines & expected_lines),
        "missed": sorted(expected_lines - selected_lines) if passed_lab else [],
        "extra": sorted(selected_lines - expected_lines),
    }
    cause_feedback = {
        "matched": sorted(selected_causes & expected_causes),
        "missed": sorted(expected_causes - selected_causes) if passed_lab else [],
        "extra": sorted(selected_causes - expected_causes),
    }
    tutor_fb = TutorFeedbackOut(
        summary=grade_res.tutor_summary,
        criteria_results=grade_res.criteria_results,
    )

    uow = SqlAlchemyUnitOfWork(db)
    try:
        with uow.atomic_user_mutation(user.id):
            existing = db.scalars(
                select(AttemptRecordModel).where(
                    AttemptRecordModel.user_id == user.id,
                    AttemptRecordModel.submission_id == payload.submission_id,
                )
            ).first()
            if existing is not None:
                _assert_replay_matches(existing, concept_slug, payload.challenge_id)
                cached = dict(existing.response_json)
                cached["idempotent_replay"] = True
                return EngineeringLabReviewSubmitResponse(**cached)

            obs_before = _build_domain_obs_snapshot(
                db, user.id, node.domain_slug, catalog, target_concept_slug=concept_slug
            )
            comp = _get_or_create_competency(db, user.id, concept_slug)
            ret_before = _compute_real_retention(comp)
            stab_before = float(comp.stability_s)
            was_already_mastered = float(comp.depth_level_norm) >= 1.0 and float(comp.code_practice_score) >= 1.0

            (
                concept_completed_now,
                unlocked,
                depth_before,
                code_before,
                domain_done,
                se_phase1_done,
            ) = apply_lab_completion_in_tx(
                db,
                user_id=user.id,
                domain_slug=node.domain_slug,
                concept_slug=concept_slug,
                concept_title=node.title,
                concept_node=bundle.node if bundle else None,
                comp=comp,
                lab_score=1.0 if passed_lab else total_score,
                passed_lab=passed_lab,
                latency_ms=payload.latency_ms,
                catalog=catalog,
            )
            _bump_user_state_version_if_accessible(db, user.id)
            db.flush()

            attempt_id = uuid.uuid4()
            resp_obj = EngineeringLabReviewSubmitResponse(
                attempt_id=attempt_id,
                idempotent_replay=False,
                passed=passed_lab,
                total_score=total_score,
                line_score=line_score,
                cause_score=cause_score,
                rubric_score=grade_res.rubric_score,
                grader_source=grade_res.grader_source,
                line_feedback=line_feedback,
                cause_feedback=cause_feedback,
                tutor_feedback=tutor_fb,
                updated_competency=_build_competency_out(comp, stability_before=stab_before),
                unlocked_concepts=unlocked,
                concept_completed_now=concept_completed_now,
                domain_completed=domain_done,
                se_phase1_completed=se_phase1_done,
            )

            if not was_already_mastered:
                emit_competency_outbox_event_in_tx(
                    db,
                    user_id=user.id,
                    domain_slug=node.domain_slug,
                    concept_slug=concept_slug,
                    action_mode="Code_Practice",
                    rl_mode=LearningMode.CODE_PRACTICE,
                    comp=comp,
                    obs_before=obs_before,
                    depth_before=depth_before,
                    ret_before=ret_before,
                    code_before=code_before,
                    step_passed=passed_lab,
                    catalog=catalog,
                )

            stored_payload = resp_obj.model_dump(mode="json")
            stored_payload["submitted_lines"] = [int(x) for x in payload.selected_lines]
            stored_payload["submitted_causes"] = [str(x) for x in payload.selected_causes]
            stored_payload["submitted_explanation"] = payload.review_explanation
            db.add(
                AttemptRecordModel(
                    id=attempt_id,
                    user_id=user.id,
                    submission_id=payload.submission_id,
                    session_id=None,
                    concept_slug=concept_slug,
                    attempt_type="engineering_lab_review",
                    question_or_challenge_id=ch.id,
                    step_score=total_score,
                    passed=passed_lab,
                    grader_source=grade_res.grader_source,
                    latency_ms=payload.latency_ms,
                    runs_to_pass=1,
                    response_json=stored_payload,
                )
            )
        _invalidate_user_competency_cache(user.id)
        return resp_obj
    except IntegrityError as exc:
        replayed = db.scalars(
            select(AttemptRecordModel).where(
                AttemptRecordModel.user_id == user.id,
                AttemptRecordModel.submission_id == payload.submission_id,
            )
        ).first()
        if replayed is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"error_code": "SUBMISSION_CONFLICT", "message": "Concurrent submission conflict."},
            ) from exc
        _assert_replay_matches(replayed, concept_slug, payload.challenge_id)
        cached = dict(replayed.response_json)
        cached["idempotent_replay"] = True
        return EngineeringLabReviewSubmitResponse(**cached)
