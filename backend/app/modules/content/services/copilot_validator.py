"""Strict Pydantic & curriculum schema validation for AI Authoring Copilot LLM output (WP-02, WP-4)."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from pydantic import ValidationError

from app.modules.content.expert_schemas import (
    ExpertCodeChallengeRequest,
    ExpertCreateQuestionRequest,
)
from app.modules.content.services.readiness_validators import (
    evaluate_node_diagram_readiness,
    evaluate_node_playbook_readiness,
)


def _validate_micro_checks(raw_checks: Any) -> str | None:
    if not isinstance(raw_checks, list) or len(raw_checks) < 2:
        return "diagram_dsl_json.micro_checks requires at least 2 valid MCQs"
    for idx, mc in enumerate(raw_checks):
        if not isinstance(mc, dict):
            return f"micro_checks[{idx}] must be an object"
        opts = mc.get("options")
        correct = str(mc.get("correct_key") or "").upper()
        if not isinstance(opts, dict) or len(opts) < 2 or correct not in {str(k).upper() for k in opts}:
            return f"micro_checks[{idx}] has invalid options or correct_key"
        if not str(mc.get("prompt") or "").strip():
            return f"micro_checks[{idx}] is missing prompt"
    return None


def _validate_playbook(parsed: dict[str, Any]) -> tuple[str | None, str | None]:
    lesson_md = parsed.get("lesson_markdown")
    if not isinstance(lesson_md, str):
        return None, "lesson_markdown is missing or not a string"
    cleaned = lesson_md.strip()
    ok, reason = evaluate_node_playbook_readiness(cleaned)
    if not ok:
        return None, reason or "lesson_markdown failed Playbook readiness"
    return cleaned, None


def _validate_diagram(parsed: dict[str, Any]) -> tuple[dict[str, Any] | None, str | None]:
    diagram = parsed.get("diagram_dsl_json")
    if not isinstance(diagram, dict) or not evaluate_node_diagram_readiness(diagram):
        return None, "diagram_dsl_json failed structural readiness (>=2 nodes, >=1 edge, >=1 step)"
    mc_err = _validate_micro_checks(diagram.get("micro_checks"))
    if mc_err:
        return None, mc_err
    return diagram, None


def _validate_questions(parsed: dict[str, Any]) -> tuple[list[dict[str, Any]] | None, str | None]:
    raw_qs = parsed.get("questions")
    if not isinstance(raw_qs, list) or len(raw_qs) < 5:
        return None, "questions must contain 5 items covering depth tiers 1..5"

    seen_tiers: set[int] = set()
    validated_qs: list[dict[str, Any]] = []
    for idx, q in enumerate(raw_qs[:5]):
        if not isinstance(q, dict):
            return None, f"questions[{idx}] must be an object"
        try:
            q_model = ExpertCreateQuestionRequest.model_validate(q)
        except ValidationError as exc:
            return None, f"questions[{idx}] failed schema validation: {exc.errors()[0].get('msg', 'invalid')}"
        seen_tiers.add(q_model.depth_tier)
        if q_model.rubric is not None:
            w_sum = sum(c.weight for c in q_model.rubric.criteria)
            if abs(w_sum - 1.0) > 1e-4:
                return None, f"questions[{idx}] rubric weights sum to {w_sum:.3f} (expected 1.0)"
        validated_qs.append(q_model.model_dump(exclude_none=True))

    if seen_tiers != {1, 2, 3, 4, 5}:
        return None, f"questions must cover tiers 1..5 (got {sorted(seen_tiers)})"
    return validated_qs, None


def _validate_lab(
    parsed: dict[str, Any],
    *,
    expected_lab_type: str,
    expected_language: str | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    raw_lab = parsed.get("engineering_lab")
    if not isinstance(raw_lab, dict):
        return None, "engineering_lab is missing or not an object"
    try:
        lab_model = ExpertCodeChallengeRequest.model_validate(raw_lab)
    except ValidationError as exc:
        return None, f"engineering_lab failed schema validation: {exc.errors()[0].get('msg', 'invalid')}"
    if lab_model.lab_type != expected_lab_type:
        return None, f"engineering_lab.lab_type '{lab_model.lab_type}' != requested '{expected_lab_type}'"
    if (
        expected_lab_type == "code_fix"
        and expected_language
        and lab_model.language.strip().lower() != expected_language.strip().lower()
    ):
        return None, f"engineering_lab.language '{lab_model.language}' != requested '{expected_language}'"
    return lab_model.model_dump(), None


def verify_copilot_lab_sandbox(
    raw_lab: dict[str, Any],
    *,
    expected_lab_type: str,
    expected_language: str | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    """Validate an LLM-generated Lab via schema + real Dual Sandbox / Review config verification."""
    from app.modules.content.services.challenge_and_cohort import (
        _run_dual_sandbox_verification,
        _validate_review_lab_config,
    )

    if not isinstance(raw_lab, dict):
        return None, "engineering_lab is missing or not an object"
    try:
        lab_model = ExpertCodeChallengeRequest.model_validate(raw_lab)
    except ValidationError as exc:
        return None, f"engineering_lab failed schema validation: {exc.errors()[0].get('msg', 'invalid')}"
    if lab_model.lab_type != expected_lab_type:
        return None, f"engineering_lab.lab_type '{lab_model.lab_type}' != requested '{expected_lab_type}'"
    if (
        expected_lab_type == "code_fix"
        and expected_language
        and lab_model.language.strip().lower() != expected_language.strip().lower()
    ):
        return None, f"engineering_lab.language '{lab_model.language}' != requested '{expected_language}'"

    try:
        if lab_model.lab_type == "code_fix":
            _run_dual_sandbox_verification(lab_model)
        else:
            _validate_review_lab_config(lab_model)
            cfg = dict(lab_model.lab_config or {})
            if bool(cfg.get("allow_code_sandbox_fallback", False)):
                _run_dual_sandbox_verification(lab_model)
    except HTTPException as exc:
        detail = exc.detail
        if isinstance(detail, dict):
            return None, str(detail.get("message") or detail)
        return None, str(detail)

    return lab_model.model_dump(), None


def validate_copilot_single_pillar(
    parsed: dict[str, Any],
    *,
    pillar: str,
    expected_lab_type: str,
    expected_language: str | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    """Validate a single regenerated Copilot pillar before marking source='llm'."""
    if not isinstance(parsed, dict) or not parsed:
        return None, "LLM returned empty JSON object"
    if pillar == "playbook":
        lesson_md, err = _validate_playbook(parsed)
        return ({"lesson_markdown": lesson_md}, None) if lesson_md is not None else (None, err)
    if pillar == "diagram":
        diagram, err = _validate_diagram(parsed)
        return ({"diagram_dsl_json": diagram}, None) if diagram is not None else (None, err)
    if pillar == "questions":
        questions, err = _validate_questions(parsed)
        return ({"questions": questions}, None) if questions is not None else (None, err)
    if pillar == "lab":
        lab, err = _validate_lab(
            parsed,
            expected_lab_type=expected_lab_type,
            expected_language=expected_language,
        )
        return ({"engineering_lab": lab}, None) if lab is not None else (None, err)
    return None, f"Unsupported pillar '{pillar}'"


def validate_copilot_llm_bundle(
    parsed: dict[str, Any],
    *,
    expected_lab_type: str,
    expected_language: str | None = None,
) -> tuple[dict[str, Any] | None, str | None]:
    """Validate LLM-generated concept bundle strictly before marking source='llm'."""
    if not isinstance(parsed, dict) or not parsed:
        return None, "LLM returned empty JSON object"

    lesson_md, err = _validate_playbook(parsed)
    if err or lesson_md is None:
        return None, err

    diagram, err = _validate_diagram(parsed)
    if err or diagram is None:
        return None, err

    validated_qs, err = _validate_questions(parsed)
    if err or validated_qs is None:
        return None, err

    lab, err = _validate_lab(
        parsed,
        expected_lab_type=expected_lab_type,
        expected_language=expected_language,
    )
    if err or lab is None:
        return None, err

    return (
        {
            "lesson_markdown": lesson_md,
            "diagram_dsl_json": diagram,
            "questions": validated_qs,
            "engineering_lab": lab,
        },
        None,
    )
