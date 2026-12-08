"""Fitness Function 4: Seed Pedagogical Invariants, Dual Sandbox Verification & Adversarial Grader."""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

from app.modules.assessment.rubric_grader import DeterministicRubricGrader, RubricCriterion
from app.modules.assessment.sandbox_worker import IsolatedSandboxWorkerAdapter

SEED_DIR = Path(__file__).resolve().parents[2] / "app" / "seed"
RAW_LATEX_RE = re.compile(r"\$[^$\n]*(\\[a-zA-Z]+|[_^]\{)[^$\n]*\$")


def test_arch_seed_playbooks_rich_and_clean_markdown() -> None:
    """All 10 frontend and 9 devops concepts must have >= 1,600 chars Playbook markdown and 0 raw LaTeX."""
    for fname, expected_count in (
        ("frontend_10_concepts.json", 10),
        ("devops_9_concepts.json", 9),
    ):
        data = json.loads((SEED_DIR / fname).read_text(encoding="utf-8"))
        concepts = data["concepts"]
        assert len(concepts) == expected_count, f"{fname}: expected {expected_count}, got {len(concepts)}"
        for c in concepts:
            md = str(c.get("lesson_markdown", "")).strip()
            assert len(md) >= 2200, f"{fname}:{c['slug']} lesson_markdown too short ({len(md)} < 2200)"
            for sec in ("## 1.", "## 2.", "## 3.", "## 4.", "## 5."):
                assert sec in md, f"{fname}:{c['slug']} missing section {sec}"
            assert not RAW_LATEX_RE.search(md), f"{fname}:{c['slug']} contains raw LaTeX"


def test_arch_seed_questions_balanced_mcq_and_distinct_rubrics() -> None:
    """220 questions valid, balanced A/B/C/D <= 35% in Tiers 1-2, >= 6 code_review, distinct Tier 3-5 rubrics."""
    raw = json.loads((SEED_DIR / "depth_questions_and_rubrics.json").read_text(encoding="utf-8"))
    items = raw["questions"] if isinstance(raw, dict) else raw
    assert len(items) == 220, f"Expected 220 seeded questions, got {len(items)}"

    tier1_keys: Counter[str] = Counter()
    tier2_keys: Counter[str] = Counter()
    code_review_count = 0
    rubrics_by_concept: dict[str, dict[int, frozenset[str]]] = {}

    for item in items:
        tier = int(item["depth_tier"])
        task_type = str(item["task_type"])
        cslug = str(item["concept_slug"])

        if tier == 1:
            tier1_keys[str(item["correct_option_key"])] += 1
        elif tier == 2:
            tier2_keys[str(item["correct_option_key"])] += 1

        if task_type == "code_review":
            code_review_count += 1

        if tier >= 3:
            rubric = item.get("rubric")
            assert isinstance(rubric, dict), f"Missing rubric on {cslug} tier {tier}"
            criteria = rubric.get("criteria", [])
            assert len(criteria) >= 2
            weight_sum = sum(float(c["weight"]) for c in criteria)
            assert abs(weight_sum - 1.0) < 1e-4, f"{cslug} T{tier} rubric weights sum={weight_sum}"
            kw_set = frozenset(k.lower() for c in criteria for k in c["required_keywords"])
            rubrics_by_concept.setdefault(cslug, {})[tier] = kw_set

    for tier_num, counts in ((1, tier1_keys), (2, tier2_keys)):
        total = sum(counts.values())
        assert total == 44
        for opt, cnt in counts.items():
            assert cnt / total <= 0.35, f"Tier {tier_num} option '{opt}' overrepresented: {cnt}/{total}"

    assert code_review_count >= 6, f"Expected >= 6 code_review questions, got {code_review_count}"

    for cslug, tier_map in rubrics_by_concept.items():
        assert {3, 4, 5}.issubset(tier_map.keys()), f"{cslug} missing tier 3/4/5 rubrics"
        assert tier_map[3] != tier_map[4] or tier_map[4] != tier_map[5], (
            f"{cslug} has identical rubrics across Tiers 3, 4, 5"
        )


def test_arch_all_22_code_challenges_pass_dual_sandbox_verification() -> None:
    """All 22/22 code challenges: solution_code MUST pass 100%, buggy_starter_code MUST fail >= 1 test."""
    raw = json.loads((SEED_DIR / "code_challenges.json").read_text(encoding="utf-8"))
    challenges = raw["challenges"] if isinstance(raw, dict) else raw
    assert len(challenges) == 22, f"Expected 22 code challenges, got {len(challenges)}"
    worker = IsolatedSandboxWorkerAdapter()

    for ch in challenges:
        slug = ch["concept_slug"]
        lang = ch["language"]
        tcs = ch["test_cases"]
        assert len(tcs) >= 2, f"{slug} has fewer than 2 test cases"

        sol_res = worker.execute(
            language=lang,
            source_code=ch["solution_code"],
            test_cases=tcs,
            timeout_ms=int(ch.get("timeout_ms", 3000)),
            memory_limit_mb=int(ch.get("memory_limit_mb", 128)),
        )
        assert sol_res.passed_tests == sol_res.total_tests, (
            f"Solution FAILED for {slug} ({lang}): {sol_res.passed_tests}/{sol_res.total_tests} -> {sol_res.test_results}"
        )

        starter_failed = False
        try:
            bug_res = worker.execute(
                language=lang,
                source_code=ch["buggy_starter_code"],
                test_cases=tcs,
                timeout_ms=int(ch.get("timeout_ms", 3000)),
                memory_limit_mb=int(ch.get("memory_limit_mb", 128)),
            )
            starter_failed = bug_res.passed_tests < bug_res.total_tests
        except Exception:  # noqa: BLE001
            starter_failed = True
        assert starter_failed, f"buggy_starter_code unexpectedly passed 100% for {slug}"


def test_arch_adversarial_grader_blocks_keyword_stuffing_and_negations() -> None:
    """Adversarial test: 4-keyword stuffing & negated wrong answers MUST score < 0.75."""
    grader = DeterministicRubricGrader()
    criteria = [
        RubricCriterion(
            name="Index & Query Plan",
            weight=0.5,
            required_keywords=["index", "b-tree", "seq scan"],
            socratic_hint="Hãy giải thích vì sao truy vấn quét toàn bảng và chỉ mục giúp giảm I/O ra sao.",
        ),
        RubricCriterion(
            name="Transaction Safety",
            weight=0.5,
            required_keywords=["transaction", "lock", "rollback"],
            socratic_hint="Khi có lỗi giữa chừng, cơ chế nào đảm bảo dữ liệu không bị ghi dở dang?",
        ),
    ]

    # 1. Raw 4-keyword stuffing without sentence structure (< 6 words / < 28 chars)
    stuffed_score, _, _, _ = grader.grade(
        prompt="Explain indexing and transactions",
        written_explanation="index lock rollback",
        criteria=criteria,
        reference_explanation="Use B-Tree index and ACID transactions.",
        hide_missing_keywords=True,
    )
    assert stuffed_score < 0.75, f"Keyword stuffing bypassed grader: score={stuffed_score}"

    # 2. Negated wrong answer containing the exact keywords
    negated_score, _, _, _ = grader.grade(
        prompt="Explain indexing and transactions",
        written_explanation="Hệ thống này không cần index và nên bỏ qua transaction, tắt lock hoàn toàn.",
        criteria=criteria,
        reference_explanation="Use B-Tree index and ACID transactions.",
        hide_missing_keywords=True,
    )
    assert negated_score < 0.75, f"Negated wrong answer bypassed grader: score={negated_score}"

    # 3. Genuine Vietnamese explanation using bilingual synonyms passes >= 0.75
    genuine_score, _, _, _ = grader.grade(
        prompt="Explain indexing and transactions",
        written_explanation=(
            "Ta cần tạo chỉ mục b-tree trên cột lọc để tránh quét toàn bảng, đồng thời bọc các lệnh ghi "
            "trong một giao dịch có khóa phù hợp để tự động khôi phục khi xảy ra lỗi."
        ),
        criteria=criteria,
        reference_explanation="Use B-Tree index and ACID transactions.",
        hide_missing_keywords=False,
    )
    assert genuine_score >= 0.75, f"Genuine Vietnamese explanation failed: score={genuine_score}"


def test_arch_playbook_micro_checks_no_length_bias() -> None:
    """Playbook micro_checks must NOT make the longest option disproportionately correct (<= 40%)."""
    raw = json.loads((SEED_DIR / "playbook_micro_checks.json").read_text(encoding="utf-8"))
    by_slug = raw["micro_checks_by_slug"]
    total = 0
    longest_correct = 0
    for qs in by_slug.values():
        for q in qs:
            total += 1
            ck = str(q["correct_key"])
            opts = dict(q["options"])
            lens = {k: len(str(v)) for k, v in opts.items()}
            if lens[ck] == max(lens.values()):
                longest_correct += 1
    assert total >= 70
    assert (longest_correct / total) <= 0.40, (
        f"Length bias detected in playbook_micro_checks.json: {longest_correct}/{total}"
    )


def test_arch_depth_rubric_reference_explanations_pass_grader() -> None:
    """Every Tier 3-5 rubric reference_explanation in seeds must pass DeterministicRubricGrader >= 0.75."""
    grader = DeterministicRubricGrader()
    dq_raw = json.loads((SEED_DIR / "depth_questions_and_rubrics.json").read_text(encoding="utf-8"))
    v5_raw = json.loads((SEED_DIR / "v5_se_questions_and_labs.json").read_text(encoding="utf-8"))
    all_qs = list(dq_raw["questions"]) + list(v5_raw.get("questions", []))
    checked = 0
    failures: list[str] = []
    for q in all_qs:
        rubric = q.get("rubric")
        if int(q.get("depth_tier", 1)) < 3 or not rubric:
            continue
        checked += 1
        criteria = [
            RubricCriterion(
                name=str(c["name"]),
                weight=float(c["weight"]),
                required_keywords=[str(k) for k in c["required_keywords"]],
                socratic_hint=str(c["socratic_hint"]) if c.get("socratic_hint") else None,
            )
            for c in rubric["criteria"]
        ]
        ref = str(rubric["reference_explanation"])
        score, _, _, _ = grader.grade(str(q["prompt"]), ref, criteria, ref)
        if score < 0.75:
            failures.append(f"{q['concept_slug']} T{q['depth_tier']} ({score}): {ref[:80]}")
    assert checked >= 150
    assert not failures, f"Seed reference_explanation failed DeterministicRubricGrader: {failures}"


def _ancestors_of(slug: str, edges_by_node: dict[str, list[str]]) -> set[str]:
    visited: set[str] = set()
    stack = list(edges_by_node.get(slug, []))
    while stack:
        cur = stack.pop()
        if cur not in visited:
            visited.add(cur)
            stack.extend(edges_by_node.get(cur, []))
    return visited


def test_arch_master_se_dag_ssot_and_zero_cross_domain_contradictions() -> None:
    """AC-V10-01/02: master_se_dag.json is 33-node acyclic SSoT with 0 cross-domain edge/flag contradictions."""
    master_path = SEED_DIR / "master_se_dag.json"
    assert master_path.exists(), "Missing backend/app/seed/master_se_dag.json"
    master = json.loads(master_path.read_text(encoding="utf-8"))
    assert master.get("dag_schema_version") == "v6.0"

    canonical = list(master["canonical_concepts"])
    assert len(canonical) == 33, f"Expected 33 canonical concepts, got {len(canonical)}"
    core_spine = [c for c in canonical if c.get("is_core_spine")]
    assert len(core_spine) == 6, f"Expected 6 Core Spine nodes, got {len(core_spine)}"
    assert {c["slug"] for c in core_spine} == {
        "net-internet",
        "os-basics",
        "web-http",
        "db-relational",
        "docker-containers",
        "api-rest",
    }
    assert all(bool(c.get("is_shared")) for c in core_spine)

    canon_edges = {str(c["slug"]): [str(p) for p in c["prerequisites"]] for c in canonical}
    from app.modules.content.dag_validator import validate_dag_acyclic

    validate_dag_acyclic(
        list(canon_edges.keys()),
        [(u, p) for u, ps in canon_edges.items() for p in ps],
    )

    # Zero-Shot held-out graph must be completely disjoint from all 33 training concepts
    heldout = master["heldout_graphs"]["heldout_cloud_security_10"]
    heldout_nodes = list(heldout["nodes"])
    assert len(heldout_nodes) == 10
    heldout_slugs = {str(n["slug"]) for n in heldout_nodes}
    assert heldout_slugs.isdisjoint(canon_edges.keys()), "Zero-Shot heldout graph overlaps training nodes"
    validate_dag_acyclic(
        list(heldout_slugs),
        [(str(n["slug"]), str(p)) for n in heldout_nodes for p in n["prerequisites"]],
    )

    # Cross-domain seed files must have 0 edge or is_shared contradictions vs master_se_dag.json
    domain_files = (
        ("backend", "backend_12_concepts.json"),
        ("frontend", "frontend_10_concepts.json"),
        ("devops", "devops_9_concepts.json"),
        ("data_engineering", "data_engineering_6_concepts.json"),
        ("testing_qa", "testing_qa_5_concepts.json"),
    )
    canon_by_slug = {str(c["slug"]): c for c in canonical}
    for dom_slug, fname in domain_files:
        raw = json.loads((SEED_DIR / fname).read_text(encoding="utf-8"))
        concepts = list(raw["concepts"])
        id_to_slug = {int(c["action_id"]): str(c["slug"]) for c in concepts if "action_id" in c}
        dom_slugs = {str(c["slug"]) for c in concepts}
        dom_edges = {
            str(c["slug"]): [id_to_slug[x] if isinstance(x, int) else str(x) for x in c.get("prerequisites", [])]
            for c in concepts
        }
        for c in concepts:
            s = str(c["slug"])
            assert s in canon_by_slug, f"{dom_slug}:{s} missing from master_se_dag.json"
            assert bool(c.get("is_shared", False)) == bool(canon_by_slug[s]["is_shared"]), (
                f"{dom_slug}:{s} is_shared contradicts canonical"
            )
            prereqs = dom_edges[s]
            canon_anc = _ancestors_of(s, canon_edges)
            for p in prereqs:
                assert p in canon_anc, (
                    f"{dom_slug}: edge {p}->{s} is NOT a valid ancestor in master_se_dag.json"
                )
            for p in canon_edges[s]:
                if p in dom_slugs:
                    dom_anc = _ancestors_of(s, dom_edges)
                    assert p in prereqs or p in dom_anc, (
                        f"{dom_slug}: missing canonical prerequisite {p}->{s}"
                    )


def test_arch_se_goal_blueprints_and_se_adaptive_support() -> None:
    """AC-V10-03: 6 Goal Blueprints cover se_adaptive + all 5 specializations without [backend] mislabel."""
    bp_raw = json.loads((SEED_DIR / "se_goal_blueprints.json").read_text(encoding="utf-8"))
    bps = {str(b["slug"]): b for b in bp_raw["blueprints"]}
    assert len(bps) == 6
    se_core = bps["fresher-se-core"]
    assert se_core.get("path_mode") == "se_adaptive"
    assert {"backend", "frontend", "devops", "data_engineering", "testing_qa"}.issubset(
        {str(b["primary_domain_slug"]) for b in bps.values()}
    )
