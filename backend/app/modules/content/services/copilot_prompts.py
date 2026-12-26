"""Prompt builders for AI Authoring Copilot with strict Python Sandbox & Playbook standards."""

from __future__ import annotations

from app.modules.content.expert_schemas import ExpertCopilotDraftRequest

_PYTHON_SANDBOX_RULES = (
    "For Python 'code_fix' labs, write pure deterministic functions ONLY: "
    "allowed imports are strictly limited to {math, collections, itertools, functools, typing, re}. "
    "NEVER import time, datetime, os, sys, random, json, or any network/filesystem module. "
    "Pass timestamps/clocks/state as explicit function parameters (e.g. now_ts: float). "
    "Provide at least 2 test_cases [{name, call, expected, is_hidden}] where solution_code passes 100% "
    "and buggy_starter_code fails at least 1 test case."
)

_PLAYBOOK_HEADINGS_RULES = (
    "Use exactly 5 top-level '## ' headings in Vietnamese matching: "
    "'## 1. Mô hình Tư duy & Bài toán Doanh nghiệp', "
    "'## 2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc', "
    "'## 3. Thực hành Production & Bẫy Phổ biến', "
    "'## 4. Từ khóa Tự học & Nguồn Chuẩn', "
    "'## 5. Câu hỏi Kiểm chứng Nhanh'. Never use '###' for those 5 section titles."
)

_MICRO_CHECKS_RULES = (
    "micro_checks must be an array of 2 MCQs with keys: id, prompt, options (A-D), correct_key, "
    "explanation, and review_section matching one of the numbered headings 1..3 "
    "(e.g. '1. Mô hình Tư duy & Bài toán Doanh nghiệp')."
)


def _lab_schema_hint(payload: ExpertCopilotDraftRequest) -> str:
    if payload.lab_type == "code_fix":
        rules = _PYTHON_SANDBOX_RULES if payload.language == "python" else (
            "Provide at least 2 test_cases [{name, call, expected, is_hidden}] where solution_code passes 100% "
            "and buggy_starter_code fails at least 1 test case."
        )
        return (
            f"engineering_lab (object with title, language='{payload.language}', lab_type='code_fix', prompt, "
            f"buggy_starter_code, solution_code, test_cases). {rules}"
        )
    return (
        f"engineering_lab (object with title, language='{payload.language}', lab_type='{payload.lab_type}', prompt, "
        "lab_config {artifact_lines (>=4 non-empty lines), buggy_lines (1-based ints), "
        "root_cause_options (>=2 {id,label}), correct_causes (subset ids), rubric_criteria (weights sum 1.0), "
        "reference_explanation})."
    )


def build_single_pillar_prompt(pillar: str, payload: ExpertCopilotDraftRequest) -> str:
    """Build a focused single-pillar JSON prompt for targeted regeneration."""
    if pillar == "playbook":
        return (
            "You are a Senior Software Engineering Curriculum Architect. "
            f"Return ONLY valid JSON with key 'lesson_markdown' (string, 350-500 words, production reliability & trade-offs). "
            f"{_PLAYBOOK_HEADINGS_RULES} Never include markdown fences."
        )
    if pillar == "diagram":
        return (
            "You are a Senior Software Engineering Curriculum Architect. "
            "Return ONLY valid JSON with key 'diagram_dsl_json' (object with title, nodes (>=2), edges (>=1), "
            "steps [{step, active_nodes, caption}], failure_scenario {trigger_label, failed_node, impact, mitigation}, "
            f"{_MICRO_CHECKS_RULES}). Never include markdown fences."
        )
    if pillar == "questions":
        return (
            "You are a Senior Software Engineering Curriculum Architect. "
            "Return ONLY valid JSON with key 'questions' (array of 5 objects covering depth_tier 1..5, each with exact keys: "
            "depth_tier, task_type ('mcq' T1-T2; 'troubleshooting' T3; 'constraint_shifting' T4; 'teach_back' T5), "
            "prompt, options ({A,B,C,D} for mcq else null), correct_option_key ('A'|'B'|'C'|'D' for mcq else null), "
            "rubric (null for mcq; for T3-T5 object {criteria: [{name, weight (sum 1.0), required_keywords: [strings]}], reference_explanation})). "
            "Never include markdown fences."
        )
    return (
        "You are a Senior Software Engineering Curriculum Architect. "
        f"Return ONLY valid JSON with key 'engineering_lab'. {_lab_schema_hint(payload)} "
        "Never include markdown fences."
    )


def build_full_bundle_prompt(payload: ExpertCopilotDraftRequest) -> str:
    """Build the full 4-pillar JSON authoring prompt for AI Copilot."""
    return (
        "You are a Senior Software Engineering Curriculum Architect. "
        f"Return ONLY valid JSON with keys: lesson_markdown (string; {_PLAYBOOK_HEADINGS_RULES}), "
        "diagram_dsl_json (object with title, nodes (>=2), edges (>=1), steps [{step, active_nodes, caption}], "
        f"failure_scenario {{trigger_label, failed_node, impact, mitigation}}, {_MICRO_CHECKS_RULES}), "
        "questions (array of 5 objects covering depth_tier 1..5, each with exact keys: "
        "depth_tier (1..5), task_type ('mcq' for T1-T2; 'troubleshooting' T3; 'constraint_shifting' T4; 'teach_back' T5), "
        "prompt (string), options ({A,B,C,D} for mcq else null), correct_option_key ('A'|'B'|'C'|'D' for mcq else null), "
        "rubric (null for mcq; for T3-T5 object {criteria: [{name, weight (sum 1.0), required_keywords: [strings]}], reference_explanation})), "
        f"{_lab_schema_hint(payload)} Keep lesson_markdown concise (350-450 words) and strings compact so full valid JSON fits cleanly. Never include markdown fences."
    )


def build_lab_repair_prompt(payload: ExpertCopilotDraftRequest) -> str:
    """Build a targeted single-shot repair prompt when Sandbox rejects an LLM-generated Lab."""
    return (
        "You are a Senior Software Engineering Curriculum Architect repairing a rejected Engineering Lab. "
        "Given 'broken_lab' and 'sandbox_error', fix the root cause and return ONLY valid JSON with key 'engineering_lab'. "
        f"{_lab_schema_hint(payload)} Never include markdown fences."
    )
