"""Idempotent seed loader for Phase 3 multi-domain KG, 5-depth questions, rubrics, and code challenges."""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import (
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    GradingRubricModel,
    SeGoalBlueprintModel,
)
from app.modules.content.dag_validator import validate_dag_acyclic

SEED_DIR = Path(__file__).resolve().parents[2] / "seed"


def _default_diagram_dsl(
    slug: str,
    title: str,
    prerequisites: list[str],
    custom_micro_checks: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Build a clean structured interactive architecture diagram DSL when no custom override exists."""
    prereq_label = prerequisites[0] if prerequisites else "Yêu cầu đầu vào (Client)"
    checks = custom_micro_checks or [
        {
            "id": f"mc-{slug}-1",
            "review_section": "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
            "prompt": f"Trong sơ đồ kiến trúc của «{title}», điều gì xảy ra nếu tắt lớp Kiểm soát & Giám sát khi xảy ra sự cố quá tải?",
            "options": {
                "A": "Lỗi lan truyền dây chuyền làm ảnh hưởng độ tin cậy của toàn bộ nhánh phụ thuộc phía sau",
                "B": "Hệ thống tự động tăng tốc độ xử lý gấp đôi mà không cần tài nguyên",
                "C": "Mọi dữ liệu tự động được nén về 0 byte",
                "D": "Không có bất kỳ ảnh hưởng nào đến SLA của người dùng",
            },
            "correct_key": "A",
            "explanation": "Lớp kiểm soát biên (timeout, fallback, validation) ngăn lỗi cục bộ lan truyền thành sự cố toàn hệ thống.",
        },
        {
            "id": f"mc-{slug}-2",
            "review_section": "3. Thực hành Production & Bẫy Phổ biến",
            "prompt": f"Khi triển khai «{title}» vào hệ thống sản xuất thật, yếu tố nào quyết định khả năng vận hành ổn định lâu dài?",
            "options": {
                "A": "Bỏ qua đo lường độ trễ p95 vì chỉ cần trung bình thấp",
                "B": "Giữ đầy đủ điều kiện tiên quyết, giám sát sai lệch đầu vào và tách biệt điểm nghẽn trước khi lan rộng",
                "C": "Tắt hoàn toàn cơ chế ghi log để tiết kiệm đĩa",
                "D": "Xóa toàn bộ lớp kiểm thử hợp đồng API",
            },
            "correct_key": "B",
            "explanation": "Kiểm soát biên kết hợp quan sát p95 và giới hạn lỗi giúp cô lập sự cố tại đúng thành phần phát sinh.",
        },
    ]
    return {
        "title": f"Luồng Kiến trúc & Cơ chế: {title}",
        "nodes": [
            {"id": "in", "label": prereq_label, "role": "client"},
            {"id": "core", "label": slug, "role": "service"},
            {"id": "guard", "label": "Kiểm soát & Giám sát", "role": "gateway"},
            {"id": "out", "label": "Đầu ra Ổn định (SLA)", "role": "database"},
        ],
        "edges": [
            {"from": "in", "to": "core", "label": "1. Tiếp nhận ngữ cảnh"},
            {"from": "core", "to": "guard", "label": "2. Xử lý & Ràng buộc"},
            {"from": "guard", "to": "out", "label": "3. Xác nhận kết quả"},
        ],
        "steps": [
            {"step": 1, "active_nodes": ["in", "core"], "caption": f"Đầu vào từ {prereq_label} đi vào thành phần {title}."},
            {"step": 2, "active_nodes": ["core", "guard"], "caption": f"Áp dụng cơ chế cốt lõi của {title} kèm kiểm soát giới hạn tải/lỗi."},
            {"step": 3, "active_nodes": ["guard", "out"], "caption": "Đầu ra đạt chuẩn ổn định, sẵn sàng cho các tầng hệ thống kế tiếp."},
        ],
        "failure_scenario": {
            "trigger_label": f"Giả lập sự cố: Quá tải / Cấu hình sai tại {slug}",
            "failed_node": "core",
            "impact": f"Nếu bỏ qua kiểm soát biên tại {title}, lỗi sẽ lan truyền dây chuyền sang các thành phần phụ thuộc phía sau.",
            "mitigation": "Áp dụng kiểm tra điều kiện tiên quyết, timeout/fallback an toàn và giám sát độ trễ p95.",
        },
        "micro_checks": checks,
    }


def _reconcile_canonical_dag_invariants(
    db: Session,
    slug: str,
    nodes_data: list[dict[str, Any]],
    *,
    is_expert_modified: bool = False,
) -> None:
    """Reconcile canonical v6.0 DAG edges/is_shared on existing seeded rows without clobbering custom edits."""
    changed = False
    legacy_fixes = {
        ("testing_qa", "docker-containers"): (["web-http"], []),
        ("data_engineering", "db-relational"): ([], ["os-basics"]),
    }
    for n in nodes_data:
        c_slug = str(n["slug"])
        row = db.get(DomainConceptMapModel, (slug, c_slug))
        if row is None:
            continue
        if bool(n.get("is_shared")) and not row.is_shared:
            row.is_shared = True
            changed = True
        target_prereqs = [str(p) for p in n.get("prerequisites", [])]
        cur_prereqs = list(row.prerequisites_json or [])
        if not is_expert_modified:
            if cur_prereqs != target_prereqs:
                row.prerequisites_json = target_prereqs
                changed = True
            if row.tier != int(n["tier"]):
                row.tier = int(n["tier"])
                changed = True
            if row.is_shared != bool(n.get("is_shared", False)):
                row.is_shared = bool(n.get("is_shared", False))
                changed = True
            continue
        fix = legacy_fixes.get((slug, c_slug))
        if fix and cur_prereqs == fix[0]:
            row.prerequisites_json = target_prereqs
            changed = True
        if (slug, c_slug) == ("data_engineering", "db-relational") and row.tier == 1:
            row.tier = int(n["tier"])
            row.prerequisites_json = target_prereqs
            changed = True
    if changed:
        db.flush()
        from app.shared.events.internal_client import bump_kg_cache_epoch

        bump_kg_cache_epoch([slug])


def _upsert_domain_and_nodes(
    db: Session,
    slug: str,
    title: str,
    description: str,
    nodes_data: list[dict[str, Any]],
    diagrams_by_slug: dict[str, dict[str, Any]],
    micro_checks_by_slug: dict[str, list[dict[str, Any]]] | None = None,
) -> None:
    """Seed domain and concept nodes once without overwriting Expert Studio edits on restart."""
    node_slugs = [str(n["slug"]) for n in nodes_data]
    edges = [
        (str(n["slug"]), str(p))
        for n in nodes_data
        for p in n.get("prerequisites", [])
    ]
    validate_dag_acyclic(node_slugs, edges)

    domain = db.get(DomainModel, slug)
    if domain is None:
        domain = DomainModel(
            slug=slug,
            title=title,
            description=description,
            is_published=True,
            lifecycle_status="published",
            graph_version=1,
            content_version=1,
        )
        db.add(domain)
        db.flush()
    elif domain.graph_version > 1:
        # Expert has published graph updates in Studio -> never overwrite edits, only backfill missing v5 diagram DSL & canonical v6 invariants
        _reconcile_canonical_dag_invariants(db, slug, nodes_data, is_expert_modified=True)
        for n in nodes_data:
            c_slug = str(n["slug"])
            row = db.get(DomainConceptMapModel, (slug, c_slug))
            if row is not None:
                existing_nodes = (row.diagram_dsl_json or {}).get("nodes") or []
                has_generic_placeholder = any(
                    str(node.get("label", "")) == "Kiểm soát & Giám sát"
                    for node in existing_nodes
                    if isinstance(node, dict)
                )
                if row.diagram_dsl_json is None or (c_slug in diagrams_by_slug and has_generic_placeholder):
                    prereqs = list(row.prerequisites_json or [])
                    dsl_obj = dict(
                        diagrams_by_slug.get(c_slug)
                        or _default_diagram_dsl(
                            c_slug,
                            row.title,
                            prereqs,
                            (micro_checks_by_slug or {}).get(c_slug),
                        )
                    )
                    if micro_checks_by_slug and c_slug in micro_checks_by_slug:
                        dsl_obj["micro_checks"] = micro_checks_by_slug[c_slug]
                    row.diagram_dsl_json = dsl_obj
                elif micro_checks_by_slug and c_slug in micro_checks_by_slug:
                    existing_checks = (row.diagram_dsl_json or {}).get("micro_checks") or []
                    target_checks = micro_checks_by_slug[c_slug]
                    if existing_checks != target_checks and isinstance(row.diagram_dsl_json, dict):
                        updated_dsl = dict(row.diagram_dsl_json)
                        updated_dsl["micro_checks"] = target_checks
                        row.diagram_dsl_json = updated_dsl
                seed_md = str(n.get("lesson_markdown", ""))
                existing_md = row.lesson_markdown or ""
                is_legacy_playbook = (
                    "### Bổ sung" in existing_md
                    or "## 5. Bảng Đánh đổi" in existing_md
                    or "## 4. Từ khóa Tự học" not in existing_md
                )
                if seed_md and is_legacy_playbook and existing_md != seed_md:
                    row.lesson_markdown = seed_md
                if bool(n.get("is_shared")) and not row.is_shared:
                    row.is_shared = True
        return

    for n in nodes_data:
        c_slug = str(n["slug"])
        prereqs = [str(p) for p in n.get("prerequisites", [])]
        default_weights = {p: 0.35 for p in prereqs}
        weights = dict(n.get("implicit_review_weights", default_weights))
        custom_checks = (micro_checks_by_slug or {}).get(c_slug)
        dsl = dict(
            diagrams_by_slug.get(c_slug)
            or _default_diagram_dsl(c_slug, str(n["title"]), prereqs, custom_checks)
        )
        if custom_checks:
            dsl["micro_checks"] = custom_checks
        sdlc_cluster = str(n.get("sdlc_cluster", "core" if bool(n.get("is_shared")) else slug))
        row = db.get(DomainConceptMapModel, (slug, c_slug))
        if row is None:
            row = DomainConceptMapModel(
                domain_slug=slug,
                concept_slug=c_slug,
                node_idx=int(n["node_idx"]),
                title=str(n["title"]),
                tier=int(n["tier"]),
                is_shared=bool(n["is_shared"]),
                sdlc_cluster=sdlc_cluster,
                lifecycle_status="published",
                prerequisites_json=prereqs,
                lesson_markdown=str(n.get("lesson_markdown", "")),
                diagram_dsl_json=dsl,
                implicit_review_weights_json=weights,
            )
            db.add(row)
        else:
            existing_nodes = (row.diagram_dsl_json or {}).get("nodes") or []
            has_generic_placeholder = any(
                str(node.get("label", "")) == "Kiểm soát & Giám sát" for node in existing_nodes if isinstance(node, dict)
            )
            if row.diagram_dsl_json is None or (c_slug in diagrams_by_slug and (domain.graph_version == 1 or has_generic_placeholder)):
                row.diagram_dsl_json = dsl
            else:
                existing_checks = (row.diagram_dsl_json or {}).get("micro_checks") or []
                target_checks = (dsl or {}).get("micro_checks") or []
                if target_checks and existing_checks != target_checks:
                    updated_dsl = dict(row.diagram_dsl_json)
                    updated_dsl["micro_checks"] = target_checks
                    row.diagram_dsl_json = updated_dsl
            seed_md = str(n.get("lesson_markdown", ""))
            if seed_md and domain.graph_version == 1 and (row.lesson_markdown or "") != seed_md:
                row.lesson_markdown = seed_md
            if not row.implicit_review_weights_json and weights:
                row.implicit_review_weights_json = weights
            row.is_shared = bool(n["is_shared"])
            row.sdlc_cluster = sdlc_cluster


def seed_phase3_v2_data(db: Session) -> None:
    """Idempotently seed 5-cluster SE KG (33 unique concepts), goal blueprints, diagrams, questions & labs."""
    be_raw = json.loads((SEED_DIR / "backend_12_concepts.json").read_text(encoding="utf-8"))
    fe_raw = json.loads((SEED_DIR / "frontend_10_concepts.json").read_text(encoding="utf-8"))
    do_raw = json.loads((SEED_DIR / "devops_9_concepts.json").read_text(encoding="utf-8"))
    de_raw = json.loads((SEED_DIR / "data_engineering_6_concepts.json").read_text(encoding="utf-8"))
    qa_raw = json.loads((SEED_DIR / "testing_qa_5_concepts.json").read_text(encoding="utf-8"))
    diagrams_raw = json.loads((SEED_DIR / "architecture_diagrams_dsl.json").read_text(encoding="utf-8"))
    diagrams_by_slug: dict[str, dict[str, Any]] = dict(diagrams_raw.get("diagrams", {}))
    mc_path = SEED_DIR / "playbook_micro_checks.json"
    micro_checks_by_slug: dict[str, list[dict[str, Any]]] = (
        dict(json.loads(mc_path.read_text(encoding="utf-8")).get("micro_checks_by_slug", {}))
        if mc_path.exists()
        else {}
    )

    # Map backend 12 concepts using shared flags per D-18 + D-44 (db-relational & docker-containers shared)
    shared_slugs = {
        "net-internet",
        "os-basics",
        "web-http",
        "db-relational",
        "api-rest",
        "cache-redis",
        "sec-authn",
        "sec-api",
        "docker-containers",
    }
    id_to_slug = {int(c["action_id"]): str(c["slug"]) for c in be_raw["concepts"]}
    be_nodes: list[dict[str, Any]] = []
    for c in be_raw["concepts"]:
        c_slug = str(c["slug"])
        be_nodes.append(
            {
                "node_idx": int(c["action_id"]),
                "slug": c_slug,
                "title": str(c["title"]),
                "tier": int(c["tier"]),
                "is_shared": c_slug in shared_slugs,
                "sdlc_cluster": "core" if c_slug in shared_slugs else "backend",
                "prerequisites": [id_to_slug[int(pid)] for pid in c["prerequisites"]],
                "lesson_markdown": str(c["lesson_markdown"]),
            }
        )

    _upsert_domain_and_nodes(
        db,
        slug="backend",
        title="Kỹ thuật Backend & Hệ thống Phân tán",
        description="Lộ trình 12 khái niệm Backend 4 tầng DAG (nền tảng hệ thống dịch vụ & chịu tải).",
        nodes_data=be_nodes,
        diagrams_by_slug=diagrams_by_slug,
        micro_checks_by_slug=micro_checks_by_slug,
    )
    for raw_dom in (fe_raw, do_raw, de_raw, qa_raw):
        for c in raw_dom["concepts"]:
            if str(c["slug"]) in shared_slugs:
                c["is_shared"] = True
        _upsert_domain_and_nodes(
            db,
            slug=str(raw_dom["domain"]["slug"]),
            title=str(raw_dom["domain"]["title"]),
            description=str(raw_dom["domain"]["description"]),
            nodes_data=raw_dom["concepts"],
            diagrams_by_slug=diagrams_by_slug,
            micro_checks_by_slug=micro_checks_by_slug,
        )
    _reconcile_canonical_dag_invariants(db, "backend", be_nodes)
    for raw_dom in (fe_raw, do_raw, de_raw, qa_raw):
        _reconcile_canonical_dag_invariants(db, str(raw_dom["domain"]["slug"]), raw_dom["concepts"])

    # Seed SE Goal Blueprints (D-44, D-61: 6 canonical blueprints incl. se_adaptive + devops)
    bp_raw = json.loads((SEED_DIR / "se_goal_blueprints.json").read_text(encoding="utf-8"))
    for bp in bp_raw.get("blueprints", []):
        bp_slug = str(bp["slug"])
        existing_bp = db.get(SeGoalBlueprintModel, bp_slug)
        if existing_bp is None:
            db.add(
                SeGoalBlueprintModel(
                    slug=bp_slug,
                    title=str(bp["title"]),
                    description=str(bp.get("description", "")),
                    target_role=str(bp.get("target_role", "Software Engineer")),
                    primary_domain_slug=str(bp.get("primary_domain_slug", "backend")),
                    path_mode=str(bp.get("path_mode", "focused_domain")),
                    goal_nodes_json=[str(x) for x in bp.get("goal_nodes", [])],
                    default_weekly_minutes=int(bp.get("default_weekly_minutes", 180)),
                    is_published=bool(bp.get("is_published", True)),
                )
            )
        elif bp_slug == "fresher-se-core" and (
            "k8s-orchestration" not in (existing_bp.goal_nodes_json or [])
            or "Adaptive 33" in (existing_bp.title or "")
            or "AI/RL" in (existing_bp.description or "")
        ):
            existing_bp.title = str(bp["title"])
            existing_bp.description = str(bp.get("description", ""))
            existing_bp.target_role = str(bp.get("target_role", "Software Engineer"))
            existing_bp.path_mode = str(bp.get("path_mode", "se_adaptive"))
            existing_bp.goal_nodes_json = [str(x) for x in bp.get("goal_nodes", [])]
            existing_bp.default_weekly_minutes = int(bp.get("default_weekly_minutes", 240))
    db.flush()

    # Seed depth questions and rubrics strictly once per ID (both v4 220 + v5 55 = 275 questions)
    dq_raw = json.loads(
        (SEED_DIR / "depth_questions_and_rubrics.json").read_text(encoding="utf-8")
    )
    v5_raw = json.loads(
        (SEED_DIR / "v5_se_questions_and_labs.json").read_text(encoding="utf-8")
    )
    all_questions = list(dq_raw["questions"]) + list(v5_raw.get("questions", []))
    for idx, q in enumerate(all_questions):
        q_id = uuid.UUID(str(q["id"]))
        existing_q = db.get(DepthQuestionModel, q_id)
        if existing_q is None:
            role_default = (
                "diagnostic"
                if bool(q.get("is_placement_eligible", False)) and int(q["depth_tier"]) == 2
                else ("transfer_review" if int(q["depth_tier"]) == 3 else "depth_probe")
            )
            existing_q = DepthQuestionModel(
                id=q_id,
                concept_slug=str(q["concept_slug"]),
                depth_tier=int(q["depth_tier"]),
                task_type=str(q["task_type"]),
                question_role=str(q.get("question_role", role_default)),
                prompt=str(q["prompt"]),
                options_json=q.get("options"),
                correct_option_key=q.get("correct_option_key"),
                is_placement_eligible=bool(q.get("is_placement_eligible", False)),
                is_active=bool(q.get("is_active", True)),
                version=int(q.get("version", 1)),
                display_order=int(q.get("display_order", idx)),
            )
            db.add(existing_q)
            db.flush()

        else:
            if bool(existing_q.is_active) and int(existing_q.version) == 1:
                new_prompt = str(q["prompt"])
                new_opts = q.get("options")
                new_key = q.get("correct_option_key")
                new_pl = bool(q.get("is_placement_eligible", False))
                if existing_q.prompt != new_prompt:
                    existing_q.prompt = new_prompt
                if existing_q.options_json != new_opts:
                    existing_q.options_json = new_opts
                if existing_q.correct_option_key != new_key:
                    existing_q.correct_option_key = new_key
                if existing_q.is_placement_eligible != new_pl:
                    existing_q.is_placement_eligible = new_pl

        rubric_data = q.get("rubric")
        if rubric_data is not None:
            existing_r = db.scalars(
                select(GradingRubricModel).where(GradingRubricModel.question_id == q_id)
            ).first()
            if existing_r is None:
                db.add(
                    GradingRubricModel(
                        question_id=q_id,
                        criteria_json=list(rubric_data["criteria"]),
                        reference_explanation=str(rubric_data["reference_explanation"]),
                    )
                )
            elif bool(existing_q.is_active) and int(existing_q.version) == 1:
                new_crit = list(rubric_data["criteria"])
                new_ref = str(rubric_data["reference_explanation"])
                if existing_r.criteria_json != new_crit:
                    existing_r.criteria_json = new_crit
                if existing_r.reference_explanation != new_ref:
                    existing_r.reference_explanation = new_ref

    # Seed Engineering Labs / Code Challenges (22 v4 + 11 v5 = 33 challenges across all 33 concepts)
    cc_raw = json.loads((SEED_DIR / "code_challenges.json").read_text(encoding="utf-8"))
    lab_cfg_path = SEED_DIR / "engineering_lab_configs.json"
    lab_configs_by_slug: dict[str, dict[str, Any]] = (
        dict(json.loads(lab_cfg_path.read_text(encoding="utf-8")).get("labs", {}))
        if lab_cfg_path.exists()
        else {}
    )
    all_challenges = list(cc_raw["challenges"]) + list(v5_raw.get("challenges", []))
    for idx, ch in enumerate(all_challenges):
        ch_id = uuid.UUID(str(ch["id"]))
        c_slug = str(ch["concept_slug"])
        cfg_override = lab_configs_by_slug.get(c_slug)
        resolved_lab_type = str(
            (cfg_override or {}).get("lab_type") or ch.get("lab_type") or "pr_audit"
        )
        resolved_lab_cfg = dict(
            (cfg_override or {}).get("lab_config") or ch.get("lab_config") or {}
        )
        existing_ch = db.get(CodeChallengeModel, ch_id)
        if existing_ch is None:
            db.add(
                CodeChallengeModel(
                    id=ch_id,
                    concept_slug=c_slug,
                    title=str(ch["title"]),
                    language=str(ch["language"]),
                    lab_type=resolved_lab_type,
                    lab_config_json=resolved_lab_cfg,
                    prompt=str(ch["prompt"]),
                    buggy_starter_code=str(ch["buggy_starter_code"]),
                    solution_code=str(ch["solution_code"]),
                    test_cases_json=list(ch["test_cases"]),
                    timeout_ms=int(ch.get("timeout_ms", 3000)),
                    memory_limit_mb=int(ch.get("memory_limit_mb", 128)),
                    setup_sql=ch.get("setup_sql"),
                    is_active=bool(ch.get("is_active", True)),
                    version=int(ch.get("version", 1)),
                    display_order=int(ch.get("display_order", idx)),
                )
            )
        elif bool(existing_ch.is_active) and int(existing_ch.version) == 1:
            new_title = str(ch["title"])
            if existing_ch.title != new_title:
                existing_ch.title = new_title
            if existing_ch.lab_type != resolved_lab_type:
                existing_ch.lab_type = resolved_lab_type
            if existing_ch.lab_config_json != resolved_lab_cfg:
                existing_ch.lab_config_json = resolved_lab_cfg
            new_prompt = str(ch["prompt"])
            new_starter = str(ch["buggy_starter_code"])
            new_sol = str(ch["solution_code"])
            new_tests = list(ch["test_cases"])
            new_sql = ch.get("setup_sql")
            if existing_ch.prompt != new_prompt:
                existing_ch.prompt = new_prompt
            if existing_ch.buggy_starter_code != new_starter:
                existing_ch.buggy_starter_code = new_starter
            if existing_ch.solution_code != new_sol:
                existing_ch.solution_code = new_sol
            if existing_ch.test_cases_json != new_tests:
                existing_ch.test_cases_json = new_tests
            if existing_ch.setup_sql != new_sql:
                existing_ch.setup_sql = new_sql

    # Clean legacy '[PR Audit] ' prefix if an active v2+ challenge inherited it
    for active_ch in db.scalars(
        select(CodeChallengeModel).where(
            CodeChallengeModel.is_active.is_(True),
            CodeChallengeModel.title.like("[PR Audit] %"),
        )
    ).all():
        active_ch.title = active_ch.title.removeprefix("[PR Audit] ").strip()

    db.commit()
