"""Read-only Code Sandbox execution service (dry-run public tests without DB/RL telemetry side effects)."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import UserModel, UserNodeCompetencyModel
from app.modules.assessment.sandbox_worker import (
    SandboxSecurityError,
    SandboxTimeoutError,
)
from app.modules.assessment.schemas_v2 import (
    CodeSandboxRunRequest,
    CodeSandboxRunResponse,
)
from app.modules.assessment.services.competency_helpers import (
    _SANDBOX_WORKER,
    _check_concept_eligible,
)
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.contracts.ports import ContentCatalogPort


def run_code_sandbox_readonly(
    db: Session,
    user: UserModel,
    concept_slug: str,
    payload: CodeSandboxRunRequest,
    domain_slug: str | None = None,
    catalog_port: ContentCatalogPort | None = None,
) -> CodeSandboxRunResponse:
    """Execute learner code against public test cases ONLY without writing attempts, fail_streak, or RL buffer."""
    from app.modules.assessment.services.learning_path import enforce_active_goal_domain

    catalog = catalog_port or get_content_catalog_port(db)
    node = _check_concept_eligible(db, user.id, domain_slug, concept_slug, catalog)
    enforce_active_goal_domain(db, user.id, domain_slug or node.domain_slug)

    comp = db.get(UserNodeCompetencyModel, (user.id, concept_slug))
    playbook_done = comp is not None and (
        comp.playbook_completed_at is not None or comp.depth_level_norm >= 0.25
    )
    if not playbook_done:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PLAYBOOK_NOT_COMPLETED",
                "message": "Complete the concept Playbook lesson before running Engineering Lab tests.",
            },
        )
    if (
        comp is None
        or comp.depth_level_norm < 0.75
        or int(getattr(comp, "highest_verified_tier", 0) or 0) < 5
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "SEQUENTIAL_PREREQUISITE_REQUIRED",
                "message": "Bạn cần hoàn thành Kiểm tra Đào sâu 5 tầng (đạt Tầng 5 và >= 75%) trước khi chạy kiểm thử Engineering Lab.",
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

    if payload.language.strip().lower() != str(ch.language).strip().lower():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "LANGUAGE_MISMATCH",
                "message": f"Bài thực hành yêu cầu ngôn ngữ '{ch.language}', không chấp nhận '{payload.language}'.",
            },
        )

    public_tests = [tc for tc in ch.test_cases_json if not tc.get("is_hidden", False)]
    if not public_tests:
        return CodeSandboxRunResponse(
            challenge_id=ch.id,
            language=ch.language,
            passed_tests=0,
            total_tests=0,
            all_public_passed=False,
            runtime_ms=0,
            memory_kb=0,
            test_results=[],
        )

    try:
        exec_res = _SANDBOX_WORKER.execute(
            language=ch.language,
            source_code=payload.source_code,
            test_cases=public_tests,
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

    return CodeSandboxRunResponse(
        challenge_id=ch.id,
        language=ch.language,
        passed_tests=exec_res.passed_tests,
        total_tests=exec_res.total_tests,
        all_public_passed=exec_res.passed_tests == exec_res.total_tests and exec_res.total_tests > 0,
        runtime_ms=exec_res.runtime_ms,
        memory_kb=exec_res.memory_kb,
        test_results=exec_res.test_results,
    )
