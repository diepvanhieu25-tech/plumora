"""Playbook Completion, 3-Phase UoW Isolated Code Sandbox & Rule-Guarded Fallback."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from plumora_rl.domain import LearningMode
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import (
    AttemptRecordModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.depth_state_machine import (
    depth_label_for_norm,
)
from app.modules.assessment.sandbox_worker import (
    SandboxSecurityError,
    SandboxTimeoutError,
)
from app.modules.assessment.schemas_v2 import (
    CodeChallengeOut,
    CodeSandboxSubmitRequest,
    CodeSandboxSubmitResponse,
    PlaybookCompleteRequest,
    PlaybookCompleteResponse,
)
from app.modules.assessment.services.competency_helpers import (
    _SANDBOX_WORKER,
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

logger = logging.getLogger(__name__)


def complete_concept_playbook(
    db: Session,
    user: UserModel,
    domain_slug: str,
    concept_slug: str,
    payload: PlaybookCompleteRequest,
    catalog_port: ContentCatalogPort | None = None,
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

        # Evaluate Quick Concept Check answers against Diagram Micro-Checks & Tier 1-2 MCQs (D-53 Anti-Skip Gate)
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
        resp_obj = PlaybookCompleteResponse(
            domain_slug=domain_slug,
            concept_slug=concept_slug,
            playbook_completed=True,
            idempotent_replay=False,
            updated_competency=_build_competency_out(comp, stability_before=stab_before),
            quick_check_explanations=qc_eval["explanations"],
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
    _invalidate_user_competency_cache(user.id)
    return resp_obj



def get_code_challenge_for_concept(
    db: Session,
    user: UserModel,
    concept_slug: str,
    domain_slug: str | None = None,
    catalog_port: ContentCatalogPort | None = None,
) -> CodeChallengeOut:
    """Fetch active public Code Sandbox challenge for a concept after verifying DAG & active goal eligibility."""
    from app.modules.assessment.services.learning_path import enforce_active_goal_domain

    catalog = catalog_port or get_content_catalog_port(db)
    node = _check_concept_eligible(db, user.id, domain_slug, concept_slug, catalog)
    enforce_active_goal_domain(db, user.id, domain_slug or node.domain_slug)
    bundle = catalog.get_concept_bundle(concept_slug)
    ch = bundle.code_challenge if bundle is not None else None
    if ch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error_code": "CODE_CHALLENGE_NOT_FOUND",
                "message": f"No code challenge configured for '{concept_slug}'.",
            },
        )
    public_cases = [
        {"name": tc["name"], "call": tc["call"], "expected": tc["expected"]}
        for tc in ch.test_cases_json
        if not tc.get("is_hidden", False)
    ]
    from app.modules.assessment.services.completion_helpers import (
        get_last_passed_code_attempt,
        sanitize_lab_config_for_learner,
    )
    from app.modules.assessment.services.lab_history import get_last_passed_code_result

    already_passed_db, last_code, passed_at, last_review = get_last_passed_code_attempt(
        db, user.id, concept_slug
    )
    last_code_result = get_last_passed_code_result(db, user.id, concept_slug) if already_passed_db else None
    comp = db.get(UserNodeCompetencyModel, (user.id, concept_slug))
    current_depth = float(comp.depth_level_norm) if comp is not None else 0.0
    verified_tier = int(getattr(comp, "highest_verified_tier", 0) or 0) if comp is not None else 0
    is_locked = current_depth < 0.75 or verified_tier < 5
    lock_reason = (
        "Bạn cần hoàn thành Kiểm tra Đào sâu 5 tầng (đạt Tầng 5 và >= 75%) trước khi mở khóa Engineering Lab."
        if is_locked
        else None
    )
    resolved_setup_sql = ch.setup_sql or next(
        (
            str(tc["setup_sql"])
            for tc in ch.test_cases_json
            if isinstance(tc, dict) and tc.get("setup_sql")
        ),
        None,
    )
    return CodeChallengeOut(
        challenge_id=ch.id,
        concept_slug=ch.concept_slug,
        title=ch.title,
        language=ch.language,
        lab_type=ch.lab_type,
        lab_config=sanitize_lab_config_for_learner(ch.lab_config_json),
        prompt=ch.prompt,
        buggy_starter_code=ch.buggy_starter_code,
        public_test_cases=public_cases,
        timeout_ms=ch.timeout_ms,
        memory_limit_mb=ch.memory_limit_mb,
        setup_sql=resolved_setup_sql,
        is_locked=is_locked,
        current_depth_norm=current_depth,
        highest_verified_tier=verified_tier,
        required_depth_norm=0.75,
        lock_reason=lock_reason,
        already_passed=already_passed_db or (comp is not None and comp.code_practice_score >= 1.0),
        last_passed_code=last_code,
        last_passed_result=last_code_result,
        last_passed_review=last_review,
        passed_at=passed_at,
    )


def submit_code_sandbox(
    db: Session,
    user: UserModel,
    concept_slug: str,
    payload: CodeSandboxSubmitRequest,
    domain_slug: str | None = None,
    catalog_port: ContentCatalogPort | None = None,
) -> CodeSandboxSubmitResponse:
    """3-Phase UoW Code Sandbox execution enforcing INV-SEQ-01, INV-SEQ-02 & INV-SANDBOX-01."""
    catalog = catalog_port or get_content_catalog_port(db)

    # Phase 1: Fast idempotency & eligibility read (no DB lock)
    existing_fast = db.scalars(
        select(AttemptRecordModel).where(
            AttemptRecordModel.user_id == user.id,
            AttemptRecordModel.submission_id == payload.submission_id,
        )
    ).first()
    if existing_fast is not None:
        if (
            existing_fast.concept_slug != concept_slug
            or existing_fast.question_or_challenge_id != payload.challenge_id
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"error_code": "SUBMISSION_ID_CONFLICT", "message": "submission_id already used."},
            )
        cached = dict(existing_fast.response_json)
        cached.pop("submitted_code", None)
        cached["idempotent_replay"] = True
        return CodeSandboxSubmitResponse(**cached)

    node = _check_concept_eligible(db, user.id, domain_slug, concept_slug, catalog)
    from app.modules.assessment.services.learning_path import enforce_active_goal_domain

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
    if (
        comp_preview is None
        or comp_preview.depth_level_norm < 0.75
        or int(getattr(comp_preview, "highest_verified_tier", 0) or 0) < 5
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "SEQUENTIAL_PREREQUISITE_REQUIRED",
                "message": "Bạn cần hoàn thành Kiểm tra Đào sâu 5 tầng (đạt Tầng 5 và >= 75%) trước khi nộp bài Engineering Lab.",
            },
        )

    bundle = catalog.get_concept_bundle(concept_slug)
    ch = bundle.code_challenge if bundle is not None else None
    if ch is None or ch.id != payload.challenge_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "CODE_CHALLENGE_NOT_FOUND", "message": "Challenge not found."},
        )
    ch_cfg = dict(ch.lab_config_json or {})
    if ch.lab_type in ("pr_review", "incident_triage") and not bool(
        ch_cfg.get("allow_code_sandbox_fallback", False)
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "CODE_SANDBOX_FALLBACK_DISABLED",
                "message": "Chủ đề này được cấu hình chỉ chấm bằng PR Review / Incident Triage Lab.",
            },
        )

    # Phase 2: Execute isolated sandbox worker OUTSIDE any DB lock
    try:
        exec_res = _SANDBOX_WORKER.execute(
            language=payload.language,
            source_code=payload.source_code,
            test_cases=ch.test_cases_json,
            timeout_ms=ch.timeout_ms,
            memory_limit_mb=ch.memory_limit_mb,
            setup_sql=ch.setup_sql,
        )
    except SandboxTimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_408_REQUEST_TIMEOUT,
            detail={"error_code": exc.error_code, "message": str(exc)},
        ) from exc
    except SandboxSecurityError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"error_code": exc.error_code, "message": str(exc)},
        ) from exc

    # Phase 3: Atomic commit under per-user advisory lock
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
                if (
                    existing.concept_slug != concept_slug
                    or existing.question_or_challenge_id != payload.challenge_id
                ):
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail={"error_code": "SUBMISSION_ID_CONFLICT", "message": "submission_id already used."},
                    )
                cached = dict(existing.response_json)
                cached.pop("submitted_code", None)
                cached["idempotent_replay"] = True
                return CodeSandboxSubmitResponse(**cached)

            obs_before = _build_domain_obs_snapshot(
                db, user.id, node.domain_slug, catalog, target_concept_slug=concept_slug
            )
            comp = _get_or_create_competency(db, user.id, concept_slug)
            ret_before = _compute_real_retention(comp)
            stab_before = float(comp.stability_s)
            passed_lab = exec_res.code_score >= 1.0
            from app.modules.assessment.services.completion_helpers import (
                apply_lab_completion_in_tx,
                emit_competency_outbox_event_in_tx,
            )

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
                lab_score=exec_res.code_score,
                passed_lab=passed_lab,
                latency_ms=payload.latency_ms,
                catalog=catalog,
            )
            _bump_user_state_version_if_accessible(db, user.id)
            db.flush()

            hidden_names = {
                str(tc["name"]) for tc in ch.test_cases_json if tc.get("is_hidden", False)
            }
            sanitized_results = [
                (
                    {
                        "name": r.get("name"),
                        "passed": bool(r.get("passed")),
                        "is_hidden": True,
                        **({"error": "Hidden test execution failed"} if "error" in r else {}),
                    }
                    if r.get("is_hidden") or r.get("name") in hidden_names
                    else r
                )
                for r in exec_res.test_results
            ]

            attempt_id = uuid.uuid4()
            resp_obj = CodeSandboxSubmitResponse(
                attempt_id=attempt_id,
                idempotent_replay=False,
                passed_tests=exec_res.passed_tests,
                total_tests=exec_res.total_tests,
                code_score=exec_res.code_score,
                runtime_ms=exec_res.runtime_ms,
                memory_kb=exec_res.memory_kb,
                test_results=sanitized_results,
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
                    step_passed=exec_res.code_score >= 1.0,
                    catalog=catalog,
                )
            stored_payload = resp_obj.model_dump(mode="json")
            stored_payload["submitted_code"] = payload.source_code
            db.add(
                AttemptRecordModel(
                    id=attempt_id,
                    user_id=user.id,
                    submission_id=payload.submission_id,
                    session_id=None,
                    concept_slug=concept_slug,
                    attempt_type="code_sandbox",
                    question_or_challenge_id=ch.id,
                    step_score=exec_res.code_score,
                    passed=exec_res.code_score >= 1.0,
                    grader_source="isolated_sandbox",
                    latency_ms=payload.latency_ms or exec_res.runtime_ms,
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
        if replayed.concept_slug != concept_slug or replayed.question_or_challenge_id != payload.challenge_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={"error_code": "SUBMISSION_ID_CONFLICT", "message": "submission_id already used."},
            ) from exc
        cached = dict(replayed.response_json)
        cached.pop("submitted_code", None)
        cached["idempotent_replay"] = True
        return CodeSandboxSubmitResponse(**cached)
