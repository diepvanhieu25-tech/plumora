"""Unit tests for Plumora v11.8 WP-1 core fixes (AC-V11.8-02, AC-V11.8-03)."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

import pytest

from app.modules.assessment.rubric_cache import should_use_deterministic_pregate
from app.modules.assessment.rubric_grader import (
    CircuitBreakerRubricService,
    DeterministicRubricGrader,
    LlmRubricGraderAdapter,
    RubricCriterion,
)
from app.modules.content.services.readiness_validators import evaluate_node_playbook_readiness
from app.shared.llm_gateway import LlmGatewayCallResult, SharedLlmGatewayAdapter


def test_wp1_pregate_never_bypasses_high_score_answer_and_uses_cache(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """AC-V11.8-02: High-keyword answers MUST still be graded semantically by LLM; exact duplicates hit cache."""
    SharedLlmGatewayAdapter.reset_runtime_state()
    monkeypatch.setenv("PLUMORA_LLM_API_URL", "https://llm.example.test/v1/chat/completions")
    monkeypatch.setenv("PLUMORA_LLM_API_KEY", "test-key")
    monkeypatch.setenv("PLUMORA_LLM_GRADER_MODEL", "gemini-3.8-flash")

    criteria = [
        RubricCriterion("DNS resolution", 0.5, ["dns", "ip"]),
        RubricCriterion("TCP handshake", 0.5, ["tcp", "handshake"]),
    ]
    keyword_rich_answer = (
        "dns ip tcp handshake dns ip tcp handshake dns ip tcp handshake "
        "dns ip tcp handshake"
    )
    det = DeterministicRubricGrader().grade(
        prompt="Giải thích quá trình kết nối mạng",
        written_explanation=keyword_rich_answer,
        criteria=criteria,
        reference_explanation="DNS phân giải tên miền sang IP rồi bắt tay TCP 3 bước.",
    )
    assert det[0] >= 0.95
    assert should_use_deterministic_pregate(keyword_rich_answer, det[0], det[2]) is False
    assert should_use_deterministic_pregate("ngắn quá", 0.0, []) is True
    assert should_use_deterministic_pregate("một hai ba bốn năm sáu bảy", 0.0, []) is True

    llm_calls = 0

    def _counting_llm(self: Any, **kwargs: Any) -> LlmGatewayCallResult:
        nonlocal llm_calls
        llm_calls += 1
        return LlmGatewayCallResult(
            ok=True,
            status="llm_ok",
            model_name="gemini-3.8-flash",
            latency_ms=42,
            tokens_total=80,
            payload={
                "summary": "Bài làm chỉ liệt kê từ khóa, chưa giải thích cơ chế thật.",
                "criteria": [{"i": 0, "s": 0.0}, {"i": 1, "s": 0.0}],
            },
        )

    mem_cache: dict[str, str] = {}
    with (
        patch.object(SharedLlmGatewayAdapter, "call_json", _counting_llm),
        patch("app.modules.assessment.rubric_cache._cache_get", side_effect=lambda k: mem_cache.get(k)),
        patch(
            "app.modules.assessment.rubric_cache._cache_set",
            side_effect=lambda k, v, ttl: mem_cache.setdefault(k, v),
        ),
    ):
        svc = CircuitBreakerRubricService(LlmRubricGraderAdapter(), DeterministicRubricGrader())
        r1 = svc.grade_with_fallback(
            prompt="Giải thích quá trình kết nối mạng",
            written_explanation=keyword_rich_answer,
            criteria=criteria,
            reference_explanation="DNS phân giải tên miền sang IP rồi bắt tay TCP 3 bước.",
        )
        r2 = svc.grade_with_fallback(
            prompt="Giải thích quá trình kết nối mạng",
            written_explanation=keyword_rich_answer,
            criteria=criteria,
            reference_explanation="DNS phân giải tên miền sang IP rồi bắt tay TCP 3 bước.",
        )

    assert llm_calls == 1
    assert r1.grader_source == "llm_rubric"
    assert r1.rubric_score == 0.0
    assert r2.rubric_score == 0.0


def test_wp1_playbook_readiness_enforces_length_headings_and_micro_checks() -> None:
    """AC-V11.8-03: Playbook readiness rejects trivial 50-char text, missing headings, or broken micro_checks."""
    ok_short, msg_short = evaluate_node_playbook_readiness("Chỉ gõ 50 ký tự linh tinh để thử qua cổng readiness.")
    assert ok_short is False
    assert msg_short is not None and msg_short.startswith("Playbook")

    long_no_headings = "Hệ thống phân tán yêu cầu đảm bảo tính sẵn sàng và nhất quán. " * 10
    ok_no_h2, msg_no_h2 = evaluate_node_playbook_readiness(long_no_headings)
    assert ok_no_h2 is False
    assert msg_no_h2 is not None and "##" in msg_no_h2

    valid_md = (
        "## 1. Tổng quan\n"
        + ("Nguyên lý cơ bản giúp kỹ sư hiểu rõ ranh giới hệ thống và tài nguyên. " * 3)
        + "\n\n## 2. Cơ chế hoạt động\n"
        + ("Dữ liệu đi qua các tầng kiểm tra trạng thái, giới hạn tốc độ và lưu trữ bền vững. " * 3)
        + "\n\n## 3. Đánh đổi thực tế\n"
        + ("Cần cân bằng giữa độ trễ, thông lượng và chi phí vận hành trong môi trường thật. " * 3)
    )
    ok_valid, msg_valid = evaluate_node_playbook_readiness(valid_md)
    assert ok_valid is True
    assert msg_valid is None

    bad_mc_dsl = {
        "micro_checks": [
            {"prompt": "Câu hỏi thiếu đáp án đúng", "options": {"A": "1", "B": "2"}, "correct_key": "Z"}
        ]
    }
    ok_bad_mc, msg_bad_mc = evaluate_node_playbook_readiness(valid_md, bad_mc_dsl)
    assert ok_bad_mc is False
    assert msg_bad_mc is not None and "Quick Check" in msg_bad_mc

    good_mc_dsl = {
        "micro_checks": [
            {"prompt": "Câu hỏi hợp lệ?", "options": {"A": "Đúng", "B": "Sai"}, "correct_key": "A"}
        ]
    }
    ok_good_mc, msg_good_mc = evaluate_node_playbook_readiness(valid_md, good_mc_dsl)
    assert ok_good_mc is True
    assert msg_good_mc is None

    legacy_question_mc_dsl = {
        "micro_checks": [
            {
                "prompt": "   ",
                "question": "Câu hỏi legacy chỉ có key question?",
                "options": {"A": "Đúng", "B": "Sai"},
                "correct_key": "A",
            }
        ]
    }
    ok_legacy_mc, msg_legacy_mc = evaluate_node_playbook_readiness(valid_md, legacy_question_mc_dsl)
    assert ok_legacy_mc is True
    assert msg_legacy_mc is None

    non_string_prompt_mc_dsl = {
        "micro_checks": [
            {"prompt": 123, "options": {"A": "Đúng", "B": "Sai"}, "correct_key": "A"}
        ]
    }
    ok_non_str_mc, _ = evaluate_node_playbook_readiness(valid_md, non_string_prompt_mc_dsl)
    assert ok_non_str_mc is False
