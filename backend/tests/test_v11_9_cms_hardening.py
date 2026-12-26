"""TDD behavioral tests for Plumora v11.9 CMS Hardening (AC-V11.9-CMS-02, -03)."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

from app.db.session import SessionLocal
from app.modules.content.expert_schemas import ExpertCopilotDraftRequest
from app.modules.content.services.ai_copilot import draft_concept_with_copilot
from app.modules.content.services.goal_blueprints import list_expert_goal_blueprints
from app.shared.llm_gateway import LlmGatewayCallResult


def _valid_playbook_md() -> str:
    return (
        "## 1. Mô hình Tư duy & Bài toán Doanh nghiệp\n"
        "Token Bucket giúp kiểm soát lưu lượng đột biến (burst traffic) tại API Gateway để bảo vệ dịch vụ phía sau.\n\n"
        "## 2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc\n"
        "Mỗi request tiêu thụ một token; hệ thống nạp lại token theo tốc độ ổn định và giới hạn dung lượng xô tối đa.\n\n"
        "## 3. Thực hành Production & Bẫy Phổ biến\n"
        "Luôn truyền mốc thời gian từ đồng hồ đơn điệu hoặc tham số rõ ràng khi kiểm thử đơn vị để tránh flakiness.\n\n"
        "## 4. Từ khóa Tự học & Nguồn Chuẩn\n"
        "Token Bucket, Leaky Bucket, Sliding Window Counter, HTTP 429 Retry-After.\n\n"
        "## 5. Câu hỏi Kiểm chứng Nhanh\n"
        "1. Khi nào chọn Token Bucket thay vì Fixed Window?\n"
    )


def _valid_diagram_dsl() -> dict[str, Any]:
    return {
        "title": "Token Bucket Flow",
        "nodes": [
            {"id": "client", "label": "Client", "role": "client"},
            {"id": "gw", "label": "API Gateway", "role": "service"},
        ],
        "edges": [{"from": "client", "to": "gw", "label": "request"}],
        "steps": [{"step": 1, "active_nodes": ["client", "gw"], "caption": "Check token quota"}],
        "failure_scenario": {
            "trigger_label": "Burst overload",
            "failed_node": "gw",
            "impact": "429 spikes",
            "mitigation": "Retry with jitter",
        },
        "micro_checks": [
            {
                "id": "mc-tb-1",
                "prompt": "Token Bucket trả mã nào khi hết quota?",
                "options": {"A": "429", "B": "200", "C": "301", "D": "404"},
                "correct_key": "A",
                "explanation": "429 Too Many Requests là mã chuẩn.",
                "review_section": "1. Mô hình Tư duy & Bài toán Doanh nghiệp",
            },
            {
                "id": "mc-tb-2",
                "prompt": "Tham số nào giới hạn lượng burst tối đa?",
                "options": {"A": "capacity", "B": "timeout", "C": "port", "D": "ttl"},
                "correct_key": "A",
                "explanation": "capacity giới hạn số token tối đa trong xô.",
                "review_section": "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
            },
        ],
    }


def _valid_questions() -> list[dict[str, Any]]:
    return [
        {
            "depth_tier": 1,
            "task_type": "mcq",
            "prompt": "Mục tiêu chính của Token Bucket?",
            "options": {"A": "Giới hạn tốc độ", "B": "Nén ảnh", "C": "Mã hóa TLS", "D": "Index SQL"},
            "correct_option_key": "A",
            "rubric": None,
        },
        {
            "depth_tier": 2,
            "task_type": "mcq",
            "prompt": "Mã HTTP trả về khi vượt hạn mức?",
            "options": {"A": "201", "B": "429", "C": "502", "D": "304"},
            "correct_option_key": "B",
            "rubric": None,
        },
        {
            "depth_tier": 3,
            "task_type": "troubleshooting",
            "prompt": "Khách hàng bị 429 liên tục dù traffic trung bình thấp, bạn xử lý sao?",
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [{"name": "Phân tích burst", "weight": 1.0, "required_keywords": ["burst", "metric"]}],
                "reference_explanation": "Kiểm tra metric burst và tăng capacity hợp lý.",
            },
        },
        {
            "depth_tier": 4,
            "task_type": "constraint_shifting",
            "prompt": "Chuyển từ 1 Gateway sang nhiều Gateway replicas thì cần thay đổi gì?",
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [{"name": "Trạng thái phân tán", "weight": 1.0, "required_keywords": ["redis", "atomic"]}],
                "reference_explanation": "Lưu trạng thái token trên Redis bằng Lua atomic.",
            },
        },
        {
            "depth_tier": 5,
            "task_type": "teach_back",
            "prompt": "Giải thích đánh đổi giữa độ chính xác và độ trễ của Token Bucket phân tán.",
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [{"name": "Trade-off", "weight": 1.0, "required_keywords": ["latency", "consistency"]}],
                "reference_explanation": "Phân tích đánh đổi giữa latency Redis và độ chính xác quota.",
            },
        },
    ]


def _forbidden_time_lab() -> dict[str, Any]:
    return {
        "title": "Token Bucket Rate Limiter",
        "language": "python",
        "lab_type": "code_fix",
        "prompt": "Sửa hàm allow_request dùng time.time().",
        "buggy_starter_code": "import time\ndef allow_request(tokens):\n    return True\n",
        "solution_code": "import time\ndef allow_request(tokens):\n    return tokens > 0 and time.time() > 0\n",
        "test_cases": [
            {"name": "allow_positive", "call": "allow_request(1)", "expected": True, "is_hidden": False},
            {"name": "block_zero", "call": "allow_request(0)", "expected": False, "is_hidden": True},
        ],
    }


def _pure_valid_lab() -> dict[str, Any]:
    return {
        "title": "Token Bucket Rate Limiter",
        "language": "python",
        "lab_type": "code_fix",
        "prompt": "Sửa hàm allow_request(tokens, now_ts, last_ts) thuần xác định không dùng import time.",
        "buggy_starter_code": (
            "def allow_request(tokens, cost):\n"
            "    return True\n"
        ),
        "solution_code": (
            "def allow_request(tokens, cost):\n"
            "    return cost > 0 and tokens >= cost\n"
        ),
        "test_cases": [
            {"name": "allow_enough", "call": "allow_request(5, 2)", "expected": True, "is_hidden": False},
            {"name": "reject_exceed", "call": "allow_request(1, 3)", "expected": False, "is_hidden": True},
        ],
    }


def test_goal_blueprints_subgraph_counts_match_learn_and_exclude_drafts() -> None:
    """AC-V11.9-CMS-02: CMS Goal Blueprint counts match Web Learn exactly (published-only, domain-scoped)."""
    with SessionLocal() as db:
        res = list_expert_goal_blueprints(db)
        counts = {bp["slug"]: bp["goal_subgraph_count"] for bp in res["blueprints"]}
        assert counts["fresher-se-core"] == 33
        assert counts["backend-system-design"] == 12
        assert counts["frontend-architecture"] == 10
        assert counts["devops-cloud-sre"] == 9
        assert counts["data-reliability-engineer"] == 8
        assert counts["quality-devops-sre"] == 8


def test_copilot_prompts_enforce_sandbox_allowlist_and_pure_functions() -> None:
    """AC-V11.9-CMS-03: Copilot prompts explicitly document allowed stdlib modules and forbid time/os/sys."""
    from app.modules.content.services.copilot_prompts import (
        build_full_bundle_prompt,
        build_lab_repair_prompt,
        build_single_pillar_prompt,
    )

    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        title="Token Bucket Rate Limiting",
        tier=3,
        lab_type="code_fix",
        language="python",
    )
    for prompt in (
        build_full_bundle_prompt(req),
        build_single_pillar_prompt("lab", req),
        build_lab_repair_prompt(req),
    ):
        assert "math" in prompt and "collections" in prompt
        assert "time" in prompt and "datetime" in prompt and "os" in prompt
        assert "now_ts" in prompt or "parameter" in prompt.lower()
        assert "buggy_starter_code" in prompt and "solution_code" in prompt


def test_copilot_auto_repairs_lab_with_forbidden_import_and_preserves_llm_pillars() -> None:
    """AC-V11.9-CMS-03: Auto-repair fixes Lab 'import time' once while preserving valid LLM Playbook/Diagram/Questions."""
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        title="Token Bucket Rate Limiting",
        tier=3,
        lab_type="code_fix",
        language="python",
    )
    initial_res = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=100,
        tokens_total=200,
        payload={
            "lesson_markdown": _valid_playbook_md(),
            "diagram_dsl_json": _valid_diagram_dsl(),
            "questions": _valid_questions(),
            "engineering_lab": _forbidden_time_lab(),
        },
    )
    repair_res = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=80,
        tokens_total=120,
        payload={"engineering_lab": _pure_valid_lab()},
    )
    with patch(
        "app.modules.content.services.ai_copilot.SharedLlmGatewayAdapter.call_json",
        side_effect=[initial_res, repair_res],
    ) as mock_call:
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert mock_call.call_count == 2
    assert out["source"] == "llm"
    assert out["lab_validation_error"] is None
    assert out["draft"]["lesson_markdown"] == _valid_playbook_md().strip()
    assert out["draft"]["diagram_dsl_json"] == _valid_diagram_dsl()
    assert len(out["draft"]["questions"]) == 5
    assert "import time" not in out["draft"]["engineering_lab"]["solution_code"]


def test_copilot_preserves_valid_llm_pillars_and_reports_lab_error_when_repair_fails() -> None:
    """AC-V11.9-CMS-03: If Lab repair still violates Sandbox, keep 3 valid LLM pillars and surface lab_validation_error."""
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        title="Token Bucket Rate Limiting",
        tier=3,
        lab_type="code_fix",
        language="python",
    )
    bad_initial = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=100,
        tokens_total=200,
        payload={
            "lesson_markdown": _valid_playbook_md(),
            "diagram_dsl_json": _valid_diagram_dsl(),
            "questions": _valid_questions(),
            "engineering_lab": _forbidden_time_lab(),
        },
    )
    bad_repair = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=80,
        tokens_total=120,
        payload={"engineering_lab": _forbidden_time_lab()},
    )
    with patch(
        "app.modules.content.services.ai_copilot.SharedLlmGatewayAdapter.call_json",
        side_effect=[bad_initial, bad_repair],
    ) as mock_call:
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert mock_call.call_count == 2
    assert out["source"] == "llm"
    assert out["draft"]["lesson_markdown"] == _valid_playbook_md().strip()
    assert out["lab_validation_error"] is not None
    assert "time" in out["lab_validation_error"]


def test_copilot_regenerate_lab_rejects_forbidden_import_after_repair_failure() -> None:
    """AC-V11.9-CMS-03: regenerate_pillar='lab' falls back honestly if Sandbox still rejects after 1 repair."""
    existing = {
        "concept_slug": "token-bucket",
        "title": "Token Bucket Rate Limiting",
        "sdlc_cluster": "backend",
        "tier": 3,
        "lifecycle_status": "draft",
        "lesson_markdown": _valid_playbook_md(),
        "diagram_dsl_json": _valid_diagram_dsl(),
        "questions": _valid_questions(),
        "engineering_lab": _pure_valid_lab(),
    }
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        concept_slug="token-bucket",
        title="Token Bucket Rate Limiting",
        tier=3,
        lab_type="code_fix",
        language="python",
        regenerate_pillar="lab",
        existing_draft=existing,
    )
    bad_lab_res = LlmGatewayCallResult(
        ok=True,
        status="llm_ok",
        model_name="gemini-3.8-flash",
        latency_ms=90,
        tokens_total=100,
        payload={"engineering_lab": _forbidden_time_lab()},
    )
    with patch(
        "app.modules.content.services.ai_copilot.SharedLlmGatewayAdapter.call_json",
        side_effect=[bad_lab_res, bad_lab_res],
    ):
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert out["source"] == "llm"
    assert out["regenerated_pillar"] == "lab"
    assert out["lab_validation_error"] is not None
    assert "time" in out["lab_validation_error"]
    assert "import time" in out["draft"]["engineering_lab"]["solution_code"]
