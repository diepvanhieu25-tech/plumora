"""WP-4 (AC-V11.8-14) tests: AI Authoring Copilot single-pillar regeneration & schema guards."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from app.modules.content.expert_schemas import ExpertCopilotDraftRequest
from app.modules.content.services.ai_copilot import draft_concept_with_copilot
from app.shared.llm_gateway import LlmGatewayCallResult


def _existing_draft_fixture() -> dict[str, Any]:
    return {
        "concept_slug": "rate-limiting",
        "title": "Rate Limiting",
        "sdlc_cluster": "backend",
        "tier": 3,
        "lifecycle_status": "published",  # MUST be forced back to draft by service
        "lesson_markdown": "## 1. Playbook goc\n" + ("Noi dung goc duoc giu nguyen. " * 6),
        "diagram_dsl_json": {
            "title": "Custom Diagram",
            "nodes": [{"id": "a", "label": "Client"}, {"id": "b", "label": "Limiter"}],
            "edges": [{"from": "a", "to": "b", "label": "req"}],
            "steps": [{"step": 1, "active_nodes": ["a", "b"], "caption": "Check quota"}],
            "micro_checks": [
                {
                    "id": "mc-keep-1",
                    "prompt": "Keep 1?",
                    "options": {"A": "Yes", "B": "No"},
                    "correct_key": "A",
                    "explanation": "Keep.",
                },
                {
                    "id": "mc-keep-2",
                    "prompt": "Keep 2?",
                    "options": {"A": "Yes", "B": "No"},
                    "correct_key": "B",
                    "explanation": "Keep.",
                },
            ],
        },
        "questions": [
            {
                "depth_tier": 1,
                "task_type": "mcq",
                "prompt": "Custom Q1 kept",
                "options": {"A": "1", "B": "2"},
                "correct_option_key": "A",
            }
        ],
        "engineering_lab": {
            "title": "Custom Lab Kept",
            "language": "python",
            "lab_type": "code_fix",
            "prompt": "Keep this lab prompt intact",
            "buggy_starter_code": "def f(): return 0",
            "solution_code": "def f(): return 1",
            "test_cases": [{"name": "t1", "call": "f()", "expected": 1, "is_hidden": False}],
        },
    }


def _valid_questions_payload() -> list[dict[str, Any]]:
    return [
        {
            "depth_tier": 1,
            "task_type": "mcq",
            "prompt": "Regen T1 MCQ prompt?",
            "options": {"A": "a", "B": "b"},
            "correct_option_key": "A",
        },
        {
            "depth_tier": 2,
            "task_type": "mcq",
            "prompt": "Regen T2 MCQ prompt?",
            "options": {"A": "a", "B": "b"},
            "correct_option_key": "B",
        },
        {
            "depth_tier": 3,
            "task_type": "troubleshooting",
            "prompt": "Regen T3 troubleshooting scenario?",
            "rubric": {
                "criteria": [{"name": "Root cause", "weight": 1.0, "required_keywords": ["limit"]}],
                "reference_explanation": "Enforce token bucket.",
            },
        },
        {
            "depth_tier": 4,
            "task_type": "constraint_shifting",
            "prompt": "Regen T4 constraint shifting scenario?",
            "rubric": {
                "criteria": [{"name": "Tradeoff", "weight": 1.0, "required_keywords": ["redis"]}],
                "reference_explanation": "Move counters to Redis.",
            },
        },
        {
            "depth_tier": 5,
            "task_type": "teach_back",
            "prompt": "Regen T5 teach-back explanation?",
            "rubric": {
                "criteria": [{"name": "Clarity", "weight": 1.0, "required_keywords": ["burst"]}],
                "reference_explanation": "Explain burst vs steady rate.",
            },
        },
    ]


def test_wp4_regenerate_pillar_schema_guards() -> None:
    with pytest.raises(ValidationError):
        ExpertCopilotDraftRequest(title="Valid Title", regenerate_pillar="unknown")

    with pytest.raises(ValidationError):
        ExpertCopilotDraftRequest(
            title="Valid Title",
            regenerate_pillar="playbook",
            pillar_instruction="x" * 601,
        )

    with pytest.raises(ValidationError):
        ExpertCopilotDraftRequest(
            title="Valid Title",
            regenerate_pillar="playbook",
            existing_draft={"lesson_markdown": "x" * 270_000},
        )


@pytest.mark.parametrize(
    ("pillar", "target_key", "llm_payload"),
    [
        (
            "playbook",
            "lesson_markdown",
            {
                "lesson_markdown": (
                    "## 1. Token Bucket\n"
                    "Token bucket kiem soat luu luong truy cap he thong phan tan an toan truoc burst traffic dot bien.\n\n"
                    "## 2. Co che Refill & Burst\n"
                    "Moi request tieu thu mot token; he thong bo sung token deu dan theo toc do cau hinh de tranh qua tai backend.\n\n"
                    "## 3. Trade-offs & Su co Production\n"
                    "Can dong bo bo dem tren Redis hoac chap nhan gioi han cuc bo voi fallback va circuit breaker ro rang.\n"
                )
            },
        ),
        (
            "diagram",
            "diagram_dsl_json",
            {
                "diagram_dsl_json": {
                    "title": "Regenerated Diagram",
                    "nodes": [{"id": "n1", "label": "Edge"}, {"id": "n2", "label": "Redis"}],
                    "edges": [{"from": "n1", "to": "n2", "label": "INCR"}],
                    "steps": [{"step": 1, "active_nodes": ["n1", "n2"], "caption": "Sliding window"}],
                    "micro_checks": [
                        {
                            "id": "mc-r1",
                            "prompt": "Regen MC1?",
                            "options": {"A": "1", "B": "2"},
                            "correct_key": "A",
                            "explanation": "ok",
                        },
                        {
                            "id": "mc-r2",
                            "prompt": "Regen MC2?",
                            "options": {"A": "1", "B": "2"},
                            "correct_key": "B",
                            "explanation": "ok",
                        },
                    ],
                }
            },
        ),
        ("questions", "questions", {"questions": _valid_questions_payload()}),
        (
            "lab",
            "engineering_lab",
            {
                "engineering_lab": {
                    "title": "Regenerated Code Fix Lab",
                    "language": "python",
                    "lab_type": "code_fix",
                    "prompt": "Fix token bucket refill logic.",
                    "buggy_starter_code": "def allow(n): return True",
                    "solution_code": "def allow(n): return n <= 5",
                    "test_cases": [
                        {"name": "c1", "call": "allow(3)", "expected": True, "is_hidden": False},
                        {"name": "c2", "call": "allow(6)", "expected": False, "is_hidden": True},
                    ],
                }
            },
        ),
    ],
)
def test_wp4_regenerate_single_pillar_updates_only_target_and_preserves_others(
    pillar: str,
    target_key: str,
    llm_payload: dict[str, Any],
) -> None:
    existing = _existing_draft_fixture()
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        concept_slug="rate-limiting",
        title="Rate Limiting",
        tier=3,
        lab_type="code_fix",
        language="python",
        regenerate_pillar=pillar,
        existing_draft=existing,
        pillar_instruction="Emphasize burst protection",
    )
    ok_res = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=120,
        tokens_total=200,
        payload=llm_payload,
    )
    with patch("app.modules.content.services.ai_copilot.SharedLlmGatewayAdapter.call_json", return_value=ok_res):
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert out["source"] == "llm"
    assert out["regenerated_pillar"] == pillar
    assert out["fallback_reason"] is None
    assert out["draft"]["lifecycle_status"] == "draft"
    if pillar == "playbook":
        assert out["draft"][target_key] == llm_payload[target_key].strip()
    elif pillar == "diagram":
        assert out["draft"][target_key] == llm_payload[target_key]
    elif pillar == "questions":
        assert len(out["draft"][target_key]) == 5
        assert [q["prompt"] for q in out["draft"][target_key]] == [
            q["prompt"] for q in llm_payload[target_key]
        ]
    elif pillar == "lab":
        assert out["draft"][target_key]["title"] == llm_payload[target_key]["title"]
        assert out["draft"][target_key]["prompt"] == llm_payload[target_key]["prompt"]
        assert out["draft"][target_key]["lab_type"] == llm_payload[target_key]["lab_type"]

    for other_key in ("lesson_markdown", "diagram_dsl_json", "questions", "engineering_lab"):
        if other_key != target_key:
            assert out["draft"][other_key] == existing[other_key]


def test_wp4_regenerate_single_pillar_invalid_llm_falls_back_honestly_and_preserves_other_pillars() -> None:
    existing = _existing_draft_fixture()
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        concept_slug="rate-limiting",
        title="Rate Limiting",
        tier=3,
        lab_type="code_fix",
        language="python",
        regenerate_pillar="playbook",
        existing_draft=existing,
    )
    bad_res = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=90,
        tokens_total=40,
        payload={"lesson_markdown": "too short"},
    )
    with patch("app.modules.content.services.ai_copilot.SharedLlmGatewayAdapter.call_json", return_value=bad_res):
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert out["source"] == "deterministic_fallback"
    assert out["regenerated_pillar"] == "playbook"
    assert out["fallback_reason"]
    assert out["draft"]["lifecycle_status"] == "draft"
    assert out["draft"]["lesson_markdown"] != existing["lesson_markdown"]
    assert out["draft"]["diagram_dsl_json"] == existing["diagram_dsl_json"]
    assert out["draft"]["questions"] == existing["questions"]
    assert out["draft"]["engineering_lab"] == existing["engineering_lab"]
