"""Plumora v11.3 (D-76) Stage 0 RED/GREEN tests: Live Rubric Dry-Run & PR Review vs Incident Triage."""

from __future__ import annotations

import os

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    GradingRubricModel,
    SessionLocal,
)
from app.main import app


def _login_expert(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={
            "username": "expert",
            "password": os.environ.get("PLUMORA_DEV_PW", "PlumoraDemo#2026"),
            "portal": "expert",
        },
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_v11_3_all_active_rubrics_pass_expert_dry_run() -> None:
    """AC-V11.3-01: Every active grading_rubric (including >128-char names) must pass POST /expert/rubric/dry-run with 200."""
    with TestClient(app) as client:
        hdrs = _login_expert(client)
        with SessionLocal() as db:
            rows = db.execute(
                select(DepthQuestionModel, GradingRubricModel)
                .join(GradingRubricModel, GradingRubricModel.question_id == DepthQuestionModel.id)
                .where(DepthQuestionModel.is_active.is_(True))
            ).all()

        assert len(rows) >= 165
        long_checked = 0
        total_checked = 0
        for q, rub in rows:
            crit_list = list(rub.criteria_json or [])
            if any(len(str(c.get("name", ""))) > 128 for c in crit_list):
                long_checked += 1
            total_checked += 1
            res = client.post(
                "/api/v2/expert/rubric/dry-run",
                headers=hdrs,
                json={
                    "prompt": q.prompt,
                    "sample_answer": rub.reference_explanation,
                    "rubric": {
                        "criteria": [
                            {
                                "name": str(c["name"]),
                                "weight": float(c["weight"]),
                                "required_keywords": list(c.get("required_keywords") or []),
                                "socratic_hint": c.get("socratic_hint"),
                            }
                            for c in crit_list
                        ],
                        "reference_explanation": rub.reference_explanation,
                    },
                },
            )
            assert res.status_code == 200, (
                f"Dry-run failed on {q.concept_slug} T{q.depth_tier}: {res.status_code} {res.text}"
            )
            body = res.json()
            assert body["passed"] is True, (
                f"Expected passed=True on {q.concept_slug} T{q.depth_tier} with reference_explanation, got {body}"
            )
            assert float(body["rubric_score"]) >= 0.75, (
                f"Expected rubric_score >= 0.75 on {q.concept_slug} T{q.depth_tier}, got {body['rubric_score']}"
            )
        assert total_checked >= 165
        assert long_checked >= 9, f"Expected >= 9 rubrics with criterion name > 128 chars, found {long_checked}"


def test_v11_3_lab_differentiation_and_clean_titles() -> None:
    """AC-V11.3-03: Zero '[PR Audit]' prefixes on canonical active labs; pr_review & incident_triage have distinct mode metadata."""
    import json
    from pathlib import Path

    dag = json.loads(
        (Path(__file__).resolve().parents[1] / "app" / "seed" / "master_se_dag.json").read_text(
            encoding="utf-8"
        )
    )
    canonical_slugs = {str(c["slug"]) for c in dag.get("canonical_concepts", [])}
    assert len(canonical_slugs) == 33

    with SessionLocal() as db:
        from app.modules.content.seed_v2_loader import seed_phase3_v2_data

        seed_phase3_v2_data(db)
        active_labs = list(
            db.scalars(
                select(CodeChallengeModel).where(
                    CodeChallengeModel.is_active.is_(True),
                    CodeChallengeModel.concept_slug.in_(canonical_slugs),
                )
            ).all()
        )
    assert len(active_labs) == 33
    pr_labs = [c for c in active_labs if c.lab_type == "pr_review"]
    inc_labs = [c for c in active_labs if c.lab_type == "incident_triage"]
    assert len(pr_labs) == 10
    assert len(inc_labs) == 8

    for lab in active_labs:
        assert not lab.title.startswith("[PR Audit]"), (
            f"Legacy prefix '[PR Audit]' still present on {lab.concept_slug}: {lab.title}"
        )

    for lab in pr_labs:
        cfg = dict(lab.lab_config_json or {})
        assert str(cfg.get("pr_branch", "")).strip(), f"Missing pr_branch on {lab.concept_slug}"
        assert str(cfg.get("pr_author", "")).strip(), f"Missing pr_author on {lab.concept_slug}"
        assert str(cfg.get("pr_summary", "")).strip(), f"Missing pr_summary on {lab.concept_slug}"

    for lab in inc_labs:
        cfg = dict(lab.lab_config_json or {})
        assert str(cfg.get("incident_severity", "")).strip() in ("SEV-1", "SEV-2"), (
            f"Missing incident_severity on {lab.concept_slug}"
        )
        assert str(cfg.get("service_name", "")).strip(), f"Missing service_name on {lab.concept_slug}"
        assert str(cfg.get("alert_metric", "")).strip(), f"Missing alert_metric on {lab.concept_slug}"
        assert str(cfg.get("incident_log", "")).strip(), f"Missing incident_log on {lab.concept_slug}"
        steps = cfg.get("mitigation_steps")
        assert isinstance(steps, list) and len(steps) >= 2, f"Missing mitigation_steps on {lab.concept_slug}"


def test_v11_3_zpd_calculation_handles_binary_outcomes_and_pilot_feedback() -> None:
    """Verify ZPD metric excludes placement, groups binary labs/MCQ cleanly, and prioritizes pilot_feedback."""
    import uuid
    from unittest.mock import patch

    from app.modules.recommendation.services.rl_metrics_helpers import _compute_zpd_and_transfer

    uid = str(uuid.uuid4())
    attempts = [
        # Placement must be excluded from ZPD
        {"user_id": uid, "concept_slug": "net-internet", "attempt_type": "placement", "step_score": 1.0, "passed": True, "grader_source": "mcq", "zpd_feedback": None},
        # Single passing Code Lab + failing attempt on same concept -> 1/2 pass rate -> just_right
        {"user_id": uid, "concept_slug": "web-http", "attempt_type": "code_sandbox", "step_score": 1.0, "passed": True, "grader_source": "code_sandbox", "zpd_feedback": None},
        {"user_id": uid, "concept_slug": "web-http", "attempt_type": "code_sandbox", "step_score": 0.2, "passed": False, "grader_source": "code_sandbox", "zpd_feedback": None},
        # Explicit learner ZPD feedback
        {"user_id": uid, "concept_slug": "os-basics", "attempt_type": "depth_probe", "step_score": 1.0, "passed": True, "grader_source": "rubric_llm", "zpd_feedback": "just_right"},
    ]
    with SessionLocal() as db:
        with patch(
            "app.modules.recommendation.services.rl_metrics_helpers.assessment_service_url",
            return_value="http://assessment-grader-service:8003",
        ), patch(
            "app.modules.recommendation.services.rl_metrics_helpers.fetch_zpd_attempts_internal",
            return_value=attempts,
        ):
            zpd_dist, _ = _compute_zpd_and_transfer(db)

    assert zpd_dist["from_pilot_feedback"]["just_right"] == 1
    assert zpd_dist["from_outcomes"]["just_right"] >= 1
    assert zpd_dist["effective_source"] == "pilot_feedback"
    assert zpd_dist["effective_zpd_rate"] == 1.0
