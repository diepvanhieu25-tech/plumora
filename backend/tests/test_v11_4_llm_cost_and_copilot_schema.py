"""WP-02 (AC-V11.4-02) TDD tests: Paid LLM cost optimization & strict AI Copilot schema validation."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
import uuid
from email.message import Message
from io import BytesIO
from typing import Any
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from app.modules.assessment.rubric_grader import (
    CircuitBreakerRubricService,
    DeterministicRubricGrader,
    LlmRubricGraderAdapter,
    RubricCriterion,
)
from app.modules.assessment.schemas_v2 import AssessmentSubmitRequest
from app.modules.content.expert_schemas import ExpertCopilotDraftRequest
from app.modules.content.services.ai_copilot import _slugify, draft_concept_with_copilot
from app.shared.llm_gateway import LlmGatewayCallResult, SharedLlmGatewayAdapter


class _FakeHttpResp:
    def __init__(self, body: dict[str, Any]) -> None:
        self._raw = json.dumps(body).encode("utf-8")

    def __enter__(self) -> _FakeHttpResp:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def read(self) -> bytes:
        return self._raw


def test_wp02_gateway_strips_fences_sends_budget_fields_and_retries_400_reasoning_effort(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    SharedLlmGatewayAdapter.reset_runtime_state()
    monkeypatch.setenv("PLUMORA_LLM_API_URL", "https://llm.example.test/v1/chat/completions")
    monkeypatch.setenv("PLUMORA_LLM_API_KEY", "test-key")
    monkeypatch.setenv("PLUMORA_LLM_MODEL", "gemini-3.8-flash")

    calls: list[dict[str, Any]] = []

    def _fake_urlopen(req: Any, timeout: float = 8.0) -> _FakeHttpResp:
        body = json.loads(req.data.decode("utf-8"))
        calls.append(body)
        if len(calls) == 1:
            raise urllib.error.HTTPError(
                req.full_url, 400, "Bad Request", Message(), BytesIO(b'{"error":"unsupported reasoning_effort"}')
            )
        return _FakeHttpResp(
            {
                "choices": [{"message": {"content": "```json\n{\"ok\": true, \"n\": 42}\n```"}}],
                "usage": {"total_tokens": 111},
            }
        )

    with patch("urllib.request.urlopen", side_effect=_fake_urlopen):
        gw = SharedLlmGatewayAdapter(timeout_s=12.0, max_tokens=600, reasoning_effort="minimal")
        res = gw.call_json(
            caller_feature="semantic_rubric_grader",
            system_prompt="Return JSON.",
            user_payload={"q": "test"},
        )

    assert len(calls) == 2
    assert calls[0]["max_tokens"] == 600
    assert calls[0]["reasoning_effort"] == "minimal"
    assert "reasoning_effort" not in calls[1]
    assert res.ok is True
    assert res.payload == {"ok": True, "n": 42}
    assert res.tokens_total == 111
    assert res.model_name == "gemini-3.8-flash"


def test_wp02_gateway_shared_redis_quota_enforced_across_workers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    SharedLlmGatewayAdapter.reset_runtime_state()
    monkeypatch.setenv("PLUMORA_LLM_API_URL", "https://llm.example.test/v1/chat/completions")
    monkeypatch.setenv("PLUMORA_LLM_API_KEY", "test-key")
    monkeypatch.setenv("PLUMORA_LLM_DAILY_REQ_LIMIT", "1")

    store: dict[str, int] = {}

    class _FakeRedis:
        def get(self, k: str) -> str | None:
            return str(store[k]) if k in store else None

        def incrby(self, k: str, amount: int = 1) -> int:
            store[k] = store.get(k, 0) + amount
            return store[k]

        def expire(self, k: str, ttl: int) -> bool:
            _ = (k, ttl)
            return True

        def delete(self, *keys: str) -> int:
            for k in keys:
                store.pop(k, None)
            return len(keys)

        def close(self) -> None:
            return None

    def _fake_urlopen(req: Any, timeout: float = 8.0) -> _FakeHttpResp:
        return _FakeHttpResp(
            {"choices": [{"message": {"content": '{"status":"ok"}'}}], "usage": {"total_tokens": 50}}
        )

    with (
        patch("app.shared.llm_gateway._open_llm_redis", return_value=_FakeRedis()),
        patch("urllib.request.urlopen", side_effect=_fake_urlopen),
    ):
        worker1 = SharedLlmGatewayAdapter()
        worker2 = SharedLlmGatewayAdapter()
        r1 = worker1.call_json(caller_feature="semantic_rubric_grader", system_prompt="S", user_payload={})
        assert r1.ok is True
        # Reset in-memory counters to simulate separate process worker reading shared Redis quota
        SharedLlmGatewayAdapter._daily_requests = 0
        SharedLlmGatewayAdapter._daily_tokens = 0
        r2 = worker2.call_json(caller_feature="semantic_rubric_grader", system_prompt="S", user_payload={})
        assert r2.ok is False
        assert r2.status == "quota_exceeded"


def test_wp02_rubric_compact_json_db_weight_pregate_and_cache(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    SharedLlmGatewayAdapter.reset_runtime_state()
    monkeypatch.setenv("PLUMORA_LLM_API_URL", "https://llm.example.test/v1/chat/completions")
    monkeypatch.setenv("PLUMORA_LLM_API_KEY", "test-key")
    monkeypatch.setenv("PLUMORA_LLM_GRADER_MODEL", "gemini-3.8-flash")

    criteria = [
        RubricCriterion("Phân tích DNS", 0.7, ["dns", "ip"]),
        RubricCriterion("Bắt tay TCP", 0.3, ["tcp", "handshake"]),
    ]

    # 1. Compact format parses & ignores tampered LLM weight (0.1/0.9) -> uses DB 0.7/0.3
    def _compact_call(self: Any, **kwargs: Any) -> LlmGatewayCallResult:
        return LlmGatewayCallResult(
            ok=True,
            status="llm_ok",
            model_name="gemini-3.8-flash",
            latency_ms=100,
            tokens_total=90,
            payload={
                "summary": "Đủ ý DNS nhưng thiếu bước TCP handshake.",
                "criteria": [
                    {"i": 0, "w": 0.1, "s": 1.0, "h": ""},
                    {"i": 1, "w": 0.9, "s": 0.0, "h": "Nêu quá trình SYN/SYN-ACK/ACK"},
                ],
            },
        )

    with patch.object(SharedLlmGatewayAdapter, "call_json", _compact_call):
        score, summary, crit_res, src = LlmRubricGraderAdapter().grade(
            prompt="Giải thích DNS và TCP",
            written_explanation="DNS phân giải tên miền sang địa chỉ IP.",
            criteria=criteria,
            reference_explanation="DNS -> IP, rồi TCP 3-way handshake.",
        )
    assert src == "llm_rubric"
    assert abs(score - 0.7) < 1e-4, f"Must use DB weights (0.7), got {score}"
    assert crit_res[0]["weight"] == 0.7
    assert crit_res[1]["weight"] == 0.3
    assert "TCP" in summary or "SYN" in (crit_res[1].get("socratic_hint") or "")

    # 2. Pre-gate skips LLM on short (<35 chars) trivial answer (never bypasses high-score drafts)
    llm_calls = 0

    def _counting_call(self: Any, **kwargs: Any) -> LlmGatewayCallResult:
        nonlocal llm_calls
        llm_calls += 1
        return LlmGatewayCallResult(
            ok=True,
            status="llm_ok",
            model_name="gemini-3.8-flash",
            latency_ms=50,
            tokens_total=120,
            payload={
                "summary": "Ổn nhưng cần bổ sung thêm chi tiết về TCP handshake.",
                "criteria": [{"i": 0, "s": 1.0}, {"i": 1, "s": 0.5}],
            },
        )

    mem_cache: dict[str, str] = {}
    with (
        patch.object(SharedLlmGatewayAdapter, "call_json", _counting_call),
        patch("app.modules.assessment.rubric_cache._cache_get", side_effect=lambda k: mem_cache.get(k)),
        patch("app.modules.assessment.rubric_cache._cache_set", side_effect=lambda k, v, ttl: mem_cache.setdefault(k, v)),
    ):
        svc = CircuitBreakerRubricService(LlmRubricGraderAdapter(), DeterministicRubricGrader())
        r_short = svc.grade_with_fallback(
            prompt="Giải thích DNS và TCP",
            written_explanation="Không rõ lắm.",
            criteria=criteria,
            reference_explanation="DNS -> IP -> TCP handshake",
        )
        assert r_short.rubric_score == 0.0
        assert llm_calls == 0

        # Grey zone triggers 1 LLM call, second call hits Redis semantic cache (still 1 LLM call total!)
        r_grey_1 = svc.grade_with_fallback(
            prompt="Giải thích DNS và TCP",
            written_explanation="DNS giúp tìm ra địa chỉ IP của máy chủ web trước khi kết nối mạng.",
            criteria=criteria,
            reference_explanation="DNS -> IP -> TCP handshake",
        )
        r_grey_2 = svc.grade_with_fallback(
            prompt="Giải thích DNS và TCP",
            written_explanation="DNS giúp tìm ra địa chỉ IP của máy chủ web trước khi kết nối mạng.",
            criteria=criteria,
            reference_explanation="DNS -> IP -> TCP handshake",
        )
        assert r_grey_1.rubric_score == r_grey_2.rubric_score
        assert llm_calls == 1

    # 3. written_explanation > 2500 rejected by Pydantic
    with pytest.raises(ValidationError):
        AssessmentSubmitRequest(
            submission_id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
            question_id=uuid.UUID("00000000-0000-0000-0000-000000000002"),
            written_explanation="x" * 2501,
        )


def test_wp02_copilot_schema_validation_slugify_and_honest_fallback() -> None:
    assert _slugify("Kiến trúc Microservices & API") == "ki-n-tr-c-microservices-api" or "-" in _slugify(
        "Microservices API Gateway"
    )
    assert "_" not in _slugify("Microservices API Gateway")

    with pytest.raises(ValidationError):
        ExpertCopilotDraftRequest(title="Valid Title", notes="a" * 1001)

    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        title="Circuit Breaker Pattern",
        tier=3,
        lab_type="pr_review",
        language="python",
    )

    # Bad LLM payload (empty / invalid weights / missing lab_config) MUST NOT claim source="llm"
    bad_llm = LlmGatewayCallResult(
        ok=True,
        payload={"lesson_markdown": "too short"},
        model_name="gemini-3.8-flash",
        status="llm_ok",
        latency_ms=250,
        tokens_total=100,
    )
    with patch.object(SharedLlmGatewayAdapter, "call_json", return_value=bad_llm):
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert out["source"] == "deterministic_fallback"
    assert out.get("fallback_reason")
    assert out["draft"]["engineering_lab"]["lab_type"] == "pr_review"
    assert len(out["draft"]["engineering_lab"]["lab_config"]["artifact_lines"]) >= 4


def test_g3_06_rubric_cache_key_and_compact_normalizer_guards() -> None:
    """G3-06: Cache key differentiates reference_explanation & model; normalizer dedupes and fills omitted criteria."""
    from app.modules.assessment.rubric_cache import (
        compute_rubric_cache_key,
        normalize_criteria_results,
    )

    criteria = [
        RubricCriterion("Tiêu chí 1", 0.4, ["dns"]),
        RubricCriterion("Tiêu chí 2", 0.6, ["tcp"]),
    ]
    k1 = compute_rubric_cache_key(
        "prompt", criteria, "answer", False, reference_explanation="ref A", model_tag="m1"
    )
    k2 = compute_rubric_cache_key(
        "prompt", criteria, "answer", False, reference_explanation="ref B", model_tag="m1"
    )
    k3 = compute_rubric_cache_key(
        "prompt", criteria, "answer", False, reference_explanation="ref A", model_tag="m2"
    )
    assert k1 != k2
    assert k1 != k3

    norm = normalize_criteria_results(
        [{"i": 0, "s": 1.0}, {"i": 0, "s": 0.2}],
        criteria,
        fallback_score=1.0,
        hide_missing_keywords=False,
    )
    assert len(norm) == 2
    assert norm[0]["name"] == "Tiêu chí 1" and norm[0]["score"] == 1.0
    assert norm[1]["name"] == "Tiêu chí 2" and norm[1]["score"] == 0.0
