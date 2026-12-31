"""Shared 5-pillar content readiness validation helpers for Expert Studio Readiness Gate."""

from __future__ import annotations

from collections import deque
from typing import Any

from app.db.models import CodeChallengeModel


def check_dag_reachability(
    node_slugs: list[str],
    prereq_map: dict[str, list[str]],
) -> list[str]:
    """Verify every active node is reachable from at least one root node (in-degree == 0)."""
    slug_set = set(node_slugs)
    children: dict[str, list[str]] = {s: [] for s in node_slugs}
    roots: list[str] = []
    for slug in node_slugs:
        internal_prereqs = [p for p in prereq_map.get(slug, []) if p in slug_set]
        if not internal_prereqs:
            roots.append(slug)
        for p in internal_prereqs:
            children[p].append(slug)

    visited: set[str] = set(roots)
    q: deque[str] = deque(roots)
    while q:
        cur = q.popleft()
        for nxt in children.get(cur, []):
            if nxt not in visited:
                visited.add(nxt)
                q.append(nxt)

    return [s for s in node_slugs if s not in visited]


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


MIN_PLAYBOOK_CHARS = 300
MIN_PLAYBOOK_WORDS = 60
MIN_PLAYBOOK_HEADINGS = 3


def evaluate_node_playbook_readiness(
    lesson_markdown: str | None,
    diagram_dsl_json: dict[str, Any] | None = None,
) -> tuple[bool, str | None]:
    """Validate Playbook length, section structure and optional Quick Check DSL."""
    stripped = (lesson_markdown or "").strip()
    issues: list[str] = []
    if len(stripped) < MIN_PLAYBOOK_CHARS or len(stripped.split()) < MIN_PLAYBOOK_WORDS:
        issues.append(f"tối thiểu {MIN_PLAYBOOK_CHARS} ký tự & {MIN_PLAYBOOK_WORDS} từ")
    h2_count = sum(1 for ln in stripped.splitlines() if ln.strip().startswith("## "))
    if h2_count < MIN_PLAYBOOK_HEADINGS:
        issues.append(f"ít nhất {MIN_PLAYBOOK_HEADINGS} đề mục ## ({h2_count}/{MIN_PLAYBOOK_HEADINGS})")

    if isinstance(diagram_dsl_json, dict) and isinstance(diagram_dsl_json.get("micro_checks"), list):
        micro_checks = diagram_dsl_json["micro_checks"]
        for idx, item in enumerate(micro_checks, start=1):
            if not isinstance(item, dict):
                issues.append(f"Quick Check #{idx} sai định dạng")
                break
            raw_prompt = item.get("prompt")
            raw_question = item.get("question")
            prompt = (
                (raw_prompt.strip() if isinstance(raw_prompt, str) else "")
                or (raw_question.strip() if isinstance(raw_question, str) else "")
            )
            options = item.get("options")
            correct_key = str(item.get("correct_key") or "").strip().upper()
            option_keys = (
                {str(k).strip().upper() for k in options} if isinstance(options, dict) else set()
            )
            if (
                not prompt
                or not isinstance(options, dict)
                or len(options) < 2
                or not correct_key
                or correct_key not in option_keys
            ):
                issues.append(f"Quick Check #{idx} thiếu câu hỏi/đáp án hợp lệ")
                break

    if issues:
        return False, f"Playbook chưa đạt chuẩn ({', '.join(issues)})"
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
