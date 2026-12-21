"""Read-only submission history & last passed code result helpers for Engineering Labs."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.models import AttemptRecordModel
from app.modules.assessment.schemas_v2 import (
    LabHistoryItemOut,
    LabHistoryResponse,
    LastPassedCodeResultOut,
    TutorFeedbackOut,
)


def _sanitize_history_test_results(raw_tests: Any) -> list[dict[str, Any]]:
    if not isinstance(raw_tests, list):
        return []
    out: list[dict[str, Any]] = []
    for item in raw_tests:
        if not isinstance(item, dict):
            continue
        if item.get("is_hidden"):
            out.append(
                {
                    "name": item.get("name"),
                    "passed": bool(item.get("passed")),
                    "is_hidden": True,
                }
            )
        else:
            out.append(dict(item))
    return out


def get_last_passed_code_result(
    db: Session,
    user_id: uuid.UUID,
    concept_slug: str,
) -> LastPassedCodeResultOut | None:
    """Return latest passed code_sandbox test execution summary for read-only Lab restore."""
    row = db.scalars(
        select(AttemptRecordModel)
        .where(
            AttemptRecordModel.user_id == user_id,
            AttemptRecordModel.concept_slug == concept_slug,
            AttemptRecordModel.attempt_type == "code_sandbox",
            AttemptRecordModel.passed.is_(True),
        )
        .order_by(desc(AttemptRecordModel.created_at))
        .limit(1)
    ).first()
    if row is None or not isinstance(row.response_json, dict):
        return None
    p = row.response_json
    return LastPassedCodeResultOut(
        attempt_id=str(row.id),
        passed_tests=int(p.get("passed_tests", 0)),
        total_tests=int(p.get("total_tests", 0)),
        code_score=float(p.get("code_score", row.step_score)),
        runtime_ms=int(p.get("runtime_ms", row.latency_ms or 0)),
        memory_kb=int(p.get("memory_kb", 0)),
        test_results=_sanitize_history_test_results(p.get("test_results")),
    )


def list_concept_lab_history(
    db: Session,
    user_id: uuid.UUID,
    concept_slug: str,
    *,
    limit: int = 20,
) -> LabHistoryResponse:
    """List up to `limit` latest official Lab submissions (passed & failed) for current user."""
    capped = max(1, min(20, int(limit)))
    rows = db.scalars(
        select(AttemptRecordModel)
        .where(
            AttemptRecordModel.user_id == user_id,
            AttemptRecordModel.concept_slug == concept_slug,
            AttemptRecordModel.attempt_type.in_(("code_sandbox", "engineering_lab_review")),
        )
        .order_by(desc(AttemptRecordModel.created_at))
        .limit(capped)
    ).all()

    attempts: list[LabHistoryItemOut] = []
    for row in rows:
        payload = row.response_json if isinstance(row.response_json, dict) else {}
        if row.attempt_type == "code_sandbox":
            raw_code = payload.get("submitted_code")
            attempts.append(
                LabHistoryItemOut(
                    attempt_id=str(row.id),
                    attempt_type="code_sandbox",
                    passed=bool(row.passed),
                    score=float(row.step_score),
                    created_at=row.created_at.isoformat() if row.created_at else "",
                    runtime_ms=int(payload.get("runtime_ms", row.latency_ms or 0)),
                    memory_kb=int(payload.get("memory_kb", 0)),
                    passed_tests=int(payload.get("passed_tests", 0)),
                    total_tests=int(payload.get("total_tests", 0)),
                    submitted_code=str(raw_code) if isinstance(raw_code, str) else None,
                    test_results=_sanitize_history_test_results(payload.get("test_results")),
                )
            )
            continue

        tf_raw = payload.get("tutor_feedback")
        tf_obj = TutorFeedbackOut(**tf_raw) if isinstance(tf_raw, dict) else None
        raw_lines = payload.get("submitted_lines") or []
        raw_causes = payload.get("submitted_causes") or []
        attempts.append(
            LabHistoryItemOut(
                attempt_id=str(row.id),
                attempt_type="engineering_lab_review",
                passed=bool(row.passed),
                score=float(row.step_score),
                created_at=row.created_at.isoformat() if row.created_at else "",
                submitted_lines=[int(x) for x in raw_lines] if isinstance(raw_lines, list) else [],
                submitted_causes=(
                    [str(x) for x in raw_causes] if isinstance(raw_causes, list) else []
                ),
                submitted_explanation=str(payload.get("submitted_explanation", "") or ""),
                line_score=float(payload.get("line_score", 0.0)),
                cause_score=float(payload.get("cause_score", 0.0)),
                rubric_score=float(payload.get("rubric_score", 0.0)),
                tutor_feedback=tf_obj,
                line_feedback=dict(payload.get("line_feedback") or {}),
                cause_feedback=dict(payload.get("cause_feedback") or {}),
            )
        )

    return LabHistoryResponse(concept_slug=concept_slug, attempts=attempts)
