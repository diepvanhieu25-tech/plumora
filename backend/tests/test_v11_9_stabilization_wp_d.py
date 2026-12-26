"""TDD behavioral tests for Plumora v11.9 Stabilization WP-D Backend (AC-V11.9-STAB-D01..D05)."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

from app.modules.content.expert_schemas import (
    ExpertCodeChallengeRequest,
    ExpertCopilotDraftRequest,
)
from app.modules.content.services.ai_copilot import draft_concept_with_copilot
from app.modules.content.services.challenge_and_cohort import _run_dual_sandbox_verification
from app.modules.content.services.copilot_fallback import build_deterministic_draft
from app.modules.content.services.copilot_validator import (
    validate_copilot_single_pillar,
    verify_copilot_lab_sandbox,
)
from services.api_gateway import _resolve_upstream_timeout


def test_d01_gateway_copilot_timeout_is_95s() -> None:
    assert _resolve_upstream_timeout("/api/v2/expert/copilot/draft-concept") == 95.0


def test_d02_copilot_validator_rejects_mismatched_language_on_code_fix() -> None:
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        title="JS Guard",
        tier=2,
        lab_type="code_fix",
        language="javascript",
    )
    py_draft = build_deterministic_draft(req, "js-guard")
    lab = dict(py_draft["engineering_lab"])
    lab["language"] = "python"

    ok, err = validate_copilot_single_pillar(
        {"engineering_lab": lab},
        pillar="lab",
        expected_lab_type="code_fix",
        expected_language="javascript",
    )
    assert ok is None
    assert err is not None and "language" in err.lower()

    v_ok, v_err = verify_copilot_lab_sandbox(
        lab,
        expected_lab_type="code_fix",
        expected_language="javascript",
    )
    assert v_ok is None
    assert v_err is not None and "language" in v_err.lower()


def test_d03_deterministic_fallback_js_and_sql_pass_dual_sandbox() -> None:
    for lang in ("javascript", "sql"):
        req = ExpertCopilotDraftRequest(
            domain_slug="backend",
            sdlc_cluster="backend",
            title=f"Fallback {lang.upper()}",
            tier=2,
            lab_type="code_fix",
            language=lang,
        )
        draft = build_deterministic_draft(req, f"fb-{lang}")
        lab_model = ExpertCodeChallengeRequest.model_validate(draft["engineering_lab"])
        assert lab_model.language == lang
        res = _run_dual_sandbox_verification(lab_model)
        assert res["solution_passed_all_tests"] is True
        assert res["starter_failed_at_least_one"] is True


def test_d04_regen_lab_preserves_llm_lab_and_sets_lab_validation_error() -> None:
    req = ExpertCopilotDraftRequest(
        domain_slug="backend",
        sdlc_cluster="backend",
        title="Rate Limiter",
        tier=2,
        lab_type="code_fix",
        language="python",
        regenerate_pillar="lab",
    )
    broken_lab = {
        "title": "Broken Lab",
        "language": "python",
        "lab_type": "code_fix",
        "prompt": "Fix the rate limiter function.",
        "buggy_starter_code": "def f(x):\n    return x\n",
        "solution_code": "def f(x):\n    return x\n",
        "test_cases": [
            {"name": "t1", "call": "f(1)", "expected": 1, "is_hidden": False},
        ],
    }
    fake_resp = SimpleNamespace(
        ok=True,
        status="llm_ok",
        model_name="gemini-test",
        latency_ms=100,
        error=None,
        payload={"engineering_lab": broken_lab},
    )
    with (
        patch("app.modules.content.services.ai_copilot.SharedLlmGatewayAdapter") as mock_gw,
        patch(
            "app.modules.content.services.ai_copilot.verify_copilot_lab_sandbox",
            return_value=(None, "Starter code passed all tests"),
        ),
        patch(
            "app.modules.content.services.ai_copilot._repair_lab_once",
            return_value=(None, "Repair still failed"),
        ),
    ):
        mock_gw.return_value.call_json.return_value = fake_resp
        out = draft_concept_with_copilot(None, req)  # type: ignore[arg-type]

    assert out["source"] == "llm"
    assert out["lab_validation_error"] == "Repair still failed"
    assert out["draft"]["engineering_lab"]["title"] == "Broken Lab"
