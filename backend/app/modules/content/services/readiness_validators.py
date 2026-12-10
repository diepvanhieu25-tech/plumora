"""Shared 5-pillar content readiness validation helpers for Expert Studio Readiness Gate."""

from __future__ import annotations

from typing import Any

from app.db.models import CodeChallengeModel


def evaluate_node_lab_readiness(challenge: CodeChallengeModel | None) -> tuple[bool, str | None]:
    """Validate active Engineering Lab structural completeness matching Learn requirements."""
    if challenge is None:
        return False, "Bài tập Engineering Lab"

    lab_type = str(challenge.lab_type or "code_fix")
    cfg: dict[str, Any] = dict(challenge.lab_config_json or {})
    if lab_type in ("pr_review", "incident_triage"):
        lines = cfg.get("artifact_lines")
        buggy = cfg.get("buggy_lines")
        options = cfg.get("root_cause_options")
        causes = cfg.get("correct_causes")
        criteria = cfg.get("rubric_criteria")
        missing_parts: list[str] = []
        if not isinstance(lines, list) or len(lines) < 4:
            missing_parts.append("artifact_lines >= 4")
        if not isinstance(buggy, list) or len(buggy) < 1:
            missing_parts.append("buggy_lines")
        if not isinstance(options, list) or len(options) < 2:
            missing_parts.append("root_cause_options >= 2")
        if not isinstance(causes, list) or len(causes) < 1:
            missing_parts.append("correct_causes")
        if not isinstance(criteria, list) or len(criteria) < 1:
            missing_parts.append("rubric_criteria")
        if missing_parts:
            return False, f"Cấu hình Review/Triage Lab thiếu ({', '.join(missing_parts)})"
        return True, None

    tests = challenge.test_cases_json or []
    if not isinstance(tests, list) or len(tests) < 1:
        return False, "Code Lab thiếu test cases"
    return True, None


def evaluate_node_diagram_readiness(dsl: dict[str, Any] | None) -> bool:
    """Validate interactive diagram DSL contains at least 2 nodes, 1 edge, and 1 step."""
    if not isinstance(dsl, dict):
        return False
    nodes = dsl.get("nodes")
    edges = dsl.get("edges")
    steps = dsl.get("steps")
    return (
        isinstance(nodes, list)
        and len(nodes) >= 2
        and isinstance(edges, list)
        and len(edges) >= 1
        and isinstance(steps, list)
        and len(steps) >= 1
    )
