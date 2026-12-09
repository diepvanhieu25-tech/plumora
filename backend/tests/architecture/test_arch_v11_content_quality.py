"""v11.0 (D-73 / SLICE-C3) Permanent CI Architecture Guards for SE Content Quality & Labs."""

from __future__ import annotations

import json
import pathlib
import re
from collections import Counter

from app.modules.assessment.rubric_grader import DeterministicRubricGrader, RubricCriterion
from app.modules.assessment.sandbox_worker import IsolatedSandboxWorkerAdapter

SEED_DIR = pathlib.Path(__file__).resolve().parents[2] / "app" / "seed"
DOMAIN_FILES = (
    "backend_12_concepts.json",
    "frontend_10_concepts.json",
    "devops_9_concepts.json",
    "data_engineering_6_concepts.json",
    "testing_qa_5_concepts.json",
)


def _canonical_slugs() -> set[str]:
    slugs: set[str] = set()
    for fn in DOMAIN_FILES:
        data = json.loads((SEED_DIR / fn).read_text(encoding="utf-8"))
        for c in data["concepts"]:
            slugs.add(c["slug"])
    return slugs


def test_arch_v11_guard1_all_33_architecture_diagrams_are_real_and_complete() -> None:
    """Guard 1: 33/33 concepts have rich domain SVG diagrams without generic placeholders."""
    slugs = _canonical_slugs()
    assert len(slugs) == 33
    raw = json.loads((SEED_DIR / "architecture_diagrams_dsl.json").read_text(encoding="utf-8"))
    diagrams = raw["diagrams"]
    assert slugs <= set(diagrams.keys())

    for slug in sorted(slugs):
        dsl = diagrams[slug]
        nodes = dsl.get("nodes") or []
        edges = dsl.get("edges") or []
        steps = dsl.get("steps") or []
        failure = dsl.get("failure_scenario") or {}
        assert 4 <= len(nodes) <= 6, f"{slug} nodes={len(nodes)}"
        assert len(edges) >= 3, f"{slug} edges={len(edges)}"
        assert len(steps) >= 3, f"{slug} steps={len(steps)}"
        assert failure.get("trigger_label") and failure.get("impact"), f"{slug} missing failure_scenario"
        for node in nodes:
            assert node.get("label") != "Kiểm soát & Giám sát", f"{slug} has generic placeholder node"


def test_arch_v11_guard2_all_33_playbooks_follow_5_block_enterprise_spec() -> None:
    """Guard 2: 33/33 Playbooks strictly satisfy 450-650w, >=2200c, 5 sections, keywords, 0 Bổ sung, shared parity."""
    seen: dict[str, set[str]] = {}
    for fn in DOMAIN_FILES:
        data = json.loads((SEED_DIR / fn).read_text(encoding="utf-8"))
        for c in data["concepts"]:
            seen.setdefault(c["slug"], set()).add(c["lesson_markdown"])

    assert len(seen) == 33
    for slug, variants in sorted(seen.items()):
        assert len(variants) == 1, f"Shared concept {slug} differs across domain files"
        md = next(iter(variants))
        words = len(md.split())
        assert 450 <= words <= 650, f"{slug} words={words} outside 450..650"
        assert len(md) >= 2200, f"{slug} chars={len(md)} < 2200"
        assert "### Bổ sung" not in md, f"{slug} still has ### Bổ sung"
        assert not re.search(r"\$[^$\n]+\$|\\rightarrow|\\Delta", md), f"{slug} has raw LaTeX"
        for sec in ("## 1.", "## 2.", "## 3.", "## 4.", "## 5."):
            assert md.count(sec) == 1, f"{slug} section {sec} count={md.count(sec)}"
        sec4 = md[md.index("## 4.") : md.index("## 5.")]
        kws = re.findall(r"`([^`]+)`", sec4)
        assert 4 <= len(kws) <= 8, f"{slug} sec4 keywords={len(kws)}"
        sec5 = md[md.index("## 5.") :]
        q_lines = [line.strip() for line in sec5.splitlines() if re.match(r"^\d+\.\s+", line.strip())]
        assert len(q_lines) == 2, f"{slug} sec5 reflection count={len(q_lines)}"
        for cb in re.findall(r"```[a-zA-Z]*\n(.*?)```", md, flags=re.DOTALL):
            assert len([line for line in cb.splitlines() if line.strip()]) <= 15, f"{slug} snippet > 15 lines"


def test_arch_v11_guard3_33_ai_era_labs_15_10_8_no_spoilers_and_sandbox_parity() -> None:
    """Guard 3: Labs split 15 code_fix (>=5 tests + sandbox pass) / 10 pr_review / 8 incident_triage (0 spoilers, rubric>=0.75)."""
    cfgs = json.loads((SEED_DIR / "engineering_lab_configs.json").read_text(encoding="utf-8"))["labs"]
    cc = json.loads((SEED_DIR / "code_challenges.json").read_text(encoding="utf-8"))["challenges"]
    v5 = json.loads((SEED_DIR / "v5_se_questions_and_labs.json").read_text(encoding="utf-8"))["challenges"]
    slugs = _canonical_slugs()
    assert set(cfgs.keys()) == slugs

    counts = Counter(entry["lab_type"] for entry in cfgs.values())
    assert dict(counts) == {"code_fix": 15, "pr_review": 10, "incident_triage": 8}, counts

    by_slug = {ch["concept_slug"]: ch for ch in cc + v5}
    assert set(by_slug.keys()) == slugs

    adapter = IsolatedSandboxWorkerAdapter()
    for slug, ch in sorted(by_slug.items()):
        if cfgs[slug]["lab_type"] == "code_fix":
            assert len(ch["test_cases"]) >= 5, f"{slug} code_fix only has {len(ch['test_cases'])} tests"
            bad = adapter.execute(ch["language"], ch["buggy_starter_code"], ch["test_cases"])
            assert bad.passed_tests < bad.total_tests, f"{slug} starter passed unexpectedly"
            good = adapter.execute(ch["language"], ch["solution_code"], ch["test_cases"])
            assert good.passed_tests == good.total_tests and good.total_tests > 0, f"{slug} solution failed"

    grader = DeterministicRubricGrader()
    spoiler_re = re.compile(r"(#|//|--|/\*)\s*(bug|lỗi|sai|fix|sửa|todo|cố ý|vấn đề|nguy hiểm|thiếu)", re.I)
    for slug, entry in sorted(cfgs.items()):
        if entry["lab_type"] == "code_fix":
            continue
        lc = entry["lab_config"]
        lines = lc["artifact_lines"]
        assert all(not spoiler_re.search(line) for line in lines), f"{slug} has spoiler comment"
        assert all(1 <= bl <= len(lines) for bl in lc["buggy_lines"]), f"{slug} out-of-range buggy_lines"
        crit_objs = [
            RubricCriterion(
                name=c["name"],
                weight=float(c.get("weight", 1.0)),
                required_keywords=list(c.get("required_keywords", [])),
                socratic_hint=str(c.get("socratic_hint", "")),
            )
            for c in lc["rubric_criteria"]
        ]
        score, _, _, _ = grader.grade(
            lc.get("pr_summary") or lc.get("incident_log", ""),
            lc["reference_explanation"],
            crit_objs,
            "",
        )
        assert score >= 0.75, f"{slug} rubric score={score} < 0.75"


def test_arch_v11_guard4_110_mcqs_balanced_without_longest_option_bias() -> None:
    """Guard 4: 110 MCQs (DQ + V5) balance A/B/C/D <= 35% globally, Tier 1, Tier 2 and <= 40% longest bias."""
    dq = json.loads((SEED_DIR / "depth_questions_and_rubrics.json").read_text(encoding="utf-8"))["questions"]
    v5 = json.loads((SEED_DIR / "v5_se_questions_and_labs.json").read_text(encoding="utf-8"))["questions"]
    mcqs = [q for q in dq + v5 if q.get("options")]
    assert len(mcqs) == 110

    for label, subset in (
        ("global", mcqs),
        ("tier_1", [q for q in mcqs if int(q["depth_tier"]) == 1]),
        ("tier_2", [q for q in mcqs if int(q["depth_tier"]) == 2]),
    ):
        cnt = Counter(q["correct_option_key"] for q in subset)
        for opt in ("A", "B", "C", "D"):
            ratio = cnt[opt] / len(subset)
            assert ratio <= 0.35, f"{label} option {opt} ratio={ratio:.3f} > 0.35"

    longest_hits = sum(
        1 for q in mcqs
        if q["correct_option_key"] == max(q["options"], key=lambda k: len(str(q["options"][k])))
    )
    assert longest_hits / len(mcqs) <= 0.40, f"Longest option bias {longest_hits}/110 > 40%"


def test_arch_v11_guard5_playbook_micro_checks_cover_all_33_concepts() -> None:
    """Guard 5: Every one of 33 concepts has >= 2 playbook micro-checks."""
    slugs = _canonical_slugs()
    raw = json.loads((SEED_DIR / "playbook_micro_checks.json").read_text(encoding="utf-8"))
    checks = raw["micro_checks_by_slug"]
    assert slugs <= set(checks.keys())
    for slug in sorted(slugs):
        assert len(checks[slug]) >= 2, f"{slug} micro-checks < 2"
