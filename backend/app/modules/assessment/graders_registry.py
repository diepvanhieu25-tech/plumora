"""Pluggable TaskGraderStrategy Registry adhering to Open/Closed Principle (OCP)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Protocol

from fastapi import HTTPException, status

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

from app.modules.assessment.depth_state_machine import PASS_THRESHOLD
from app.modules.assessment.rubric_grader import (
    CircuitBreakerRubricService,
    DeterministicRubricGrader,
    LlmRubricGraderAdapter,
    RubricCriterion,
)
from app.shared.contracts.dtos import DepthQuestionDTO


def validate_written_explanation(raw_text: str | None) -> str:
    """Reject numeric-only, gibberish, or repetitive spam submissions (Web Learn v9.0)."""
    cleaned = (raw_text or "").strip()
    if len(cleaned) < 25:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "EXPLANATION_INVALID",
                "message": "Câu trả lời cần ít nhất 25 ký tự và 5 từ kỹ thuật có nghĩa (không chấp nhận chuỗi số hoặc ký tự lặp vô nghĩa).",
            },
        )
    tokens = [tok for tok in cleaned.split() if tok]
    alpha_words = [
        "".join(ch for ch in tok.lower() if ch.isalpha())
        for tok in tokens
        if any(ch.isalpha() for ch in tok)
    ]
    alpha_words = [w for w in alpha_words if w]
    non_ws = [ch for ch in cleaned if not ch.isspace()]
    alpha_chars = sum(1 for ch in non_ws if ch.isalpha())
    alpha_ratio = alpha_chars / max(1, len(non_ws))
    if len(alpha_words) < 5 or len(set(alpha_words)) < 4 or alpha_ratio < 0.45:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "EXPLANATION_INVALID",
                "message": "Câu trả lời cần ít nhất 25 ký tự và 5 từ kỹ thuật có nghĩa (không chấp nhận chuỗi số hoặc ký tự lặp vô nghĩa).",
            },
        )
    return cleaned


@dataclass(frozen=True)
class StepGradeOutput:
    """Normalized grading result across MCQ and open-ended Rubric task strategies."""

    step_score: float
    step_passed: bool
    grader_source: str
    rubric_score: float | None = None
    tutor_summary: str | None = None
    criteria_results: list[dict[str, Any]] | None = None


class TaskGraderStrategy(Protocol):
    """Strategy interface for evaluating a single 5-Depth assessment step."""

    def grade_step(
        self,
        question: DepthQuestionDTO,
        *,
        selected_option: str | None,
        written_explanation: str | None,
        is_first_miss_hint_mode: bool = False,
        db: Session | None = None,
    ) -> StepGradeOutput:
        ...


class McqGraderStrategy:
    """Deterministic single-choice MCQ grader for Tiers 1-2."""

    def grade_step(
        self,
        question: DepthQuestionDTO,
        *,
        selected_option: str | None,
        written_explanation: str | None,
        is_first_miss_hint_mode: bool = False,
        db: Session | None = None,
    ) -> StepGradeOutput:
        _ = (written_explanation, is_first_miss_hint_mode, db)
        if not selected_option:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={"error_code": "ANSWER_REQUIRED", "message": "selected_option is required for MCQ."},
            )
        passed = selected_option.upper() == (question.correct_option_key or "").upper()
        ref_exp = question.rubric.reference_explanation if question.rubric else None
        return StepGradeOutput(
            step_score=1.0 if passed else 0.0,
            step_passed=passed,
            grader_source="deterministic_mcq",
            tutor_summary=None if passed else (ref_exp or None),
        )


class RubricTaskGraderStrategy:
    """Rubric-based open-ended grader for troubleshooting, code_review, constraint_shifting & teach_back."""

    def __init__(self, rubric_service: CircuitBreakerRubricService) -> None:
        self._rubric_service = rubric_service

    def grade_step(
        self,
        question: DepthQuestionDTO,
        *,
        selected_option: str | None,
        written_explanation: str | None,
        is_first_miss_hint_mode: bool = False,
        db: Session | None = None,
    ) -> StepGradeOutput:
        _ = selected_option
        explanation = validate_written_explanation(written_explanation)
        rubric = question.rubric
        criteria = [
            RubricCriterion(
                name=str(c["name"]),
                weight=float(c["weight"]),
                required_keywords=[str(k) for k in c["required_keywords"]],
                socratic_hint=str(c["socratic_hint"]) if c.get("socratic_hint") else None,
            )
            for c in (rubric.criteria_json if rubric else [])
        ]
        ref_exp = rubric.reference_explanation if rubric else ""
        res = self._rubric_service.grade_with_fallback(
            prompt=question.prompt,
            written_explanation=explanation,
            criteria=criteria,
            reference_explanation=ref_exp,
            hide_missing_keywords=is_first_miss_hint_mode,
            db=db,
        )
        return StepGradeOutput(
            step_score=res.rubric_score,
            step_passed=res.rubric_score >= PASS_THRESHOLD,
            grader_source=res.grader_source,
            rubric_score=res.rubric_score,
            tutor_summary=res.tutor_summary,
            criteria_results=res.criteria_results,
        )


class TaskGraderRegistry:
    """Registry mapping task_type -> TaskGraderStrategy."""

    def __init__(self, rubric_service: CircuitBreakerRubricService | None = None) -> None:
        svc = rubric_service or CircuitBreakerRubricService(
            primary=LlmRubricGraderAdapter(),
            fallback=DeterministicRubricGrader(),
            failure_threshold=2,
        )
        mcq = McqGraderStrategy()
        rubric_strategy = RubricTaskGraderStrategy(svc)
        self._strategies: dict[str, TaskGraderStrategy] = {
            "mcq": mcq,
            "troubleshooting": rubric_strategy,
            "code_review": rubric_strategy,
            "constraint_shifting": rubric_strategy,
            "teach_back": rubric_strategy,
        }

    def register(self, task_type: str, strategy: TaskGraderStrategy) -> None:
        self._strategies[task_type] = strategy

    def get(self, task_type: str) -> TaskGraderStrategy:
        return self._strategies.get(task_type, self._strategies["troubleshooting"])
