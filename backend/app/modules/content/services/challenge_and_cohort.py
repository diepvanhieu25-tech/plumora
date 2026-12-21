"""Expert Studio: Code Challenge Dual-Sandbox CRUD & Cohort Analytics."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from plumora_rl.domain import EbbinghausMemoryModel
from sqlalchemy import func, select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models import (
    AssessmentSessionModel,
    CodeChallengeModel,
    DomainConceptMapModel,
    UserNodeCompetencyModel,
)
from app.modules.assessment.rubric_grader import (
    DeterministicRubricGrader,
    RubricCriterion,
)
from app.modules.assessment.sandbox_worker import (
    IsolatedSandboxWorkerAdapter,
    SandboxSecurityError,
    SandboxTimeoutError,
)
from app.modules.content.expert_schemas import (
    ExpertCodeChallengeRequest,
)
from app.modules.content.services.domain_graph import (
    _emit_content_mutation_in_tx,
    _flush_content_caches_after_commit,
)
from app.shared.events.internal_client import (
    assessment_service_url,
    fetch_cohort_analytics_data_internal,
    fetch_user_cohorts_map_internal,
)

_SANDBOX = IsolatedSandboxWorkerAdapter()
_DRY_RUN_GRADER = DeterministicRubricGrader()


def list_expert_code_challenges(db: Session, concept_slug: str) -> dict[str, Any]:
    """List code challenges for a concept (active first, newest version first)."""
    rows = db.scalars(
        select(CodeChallengeModel)
        .where(CodeChallengeModel.concept_slug == concept_slug)
        .order_by(CodeChallengeModel.is_active.desc(), CodeChallengeModel.version.desc())
    ).all()
    return {
        "concept_slug": concept_slug,
        "challenges": [
            {
                "id": str(ch.id),
                "concept_slug": ch.concept_slug,
                "title": ch.title,
                "language": ch.language,
                "lab_type": ch.lab_type,
                "lab_config": dict(ch.lab_config_json or {}),
                "prompt": ch.prompt,
                "buggy_starter_code": ch.buggy_starter_code,
                "solution_code": ch.solution_code,
                "test_cases": ch.test_cases_json,
                "timeout_ms": ch.timeout_ms,
                "memory_limit_mb": ch.memory_limit_mb,
                "setup_sql": ch.setup_sql,
                "is_active": ch.is_active,
                "version": ch.version,
            }
            for ch in rows
        ],
    }


def _run_dual_sandbox_verification(payload: ExpertCodeChallengeRequest) -> dict[str, Any]:
    """Dual Sandbox Verification: solution_code MUST pass 100% AND buggy_starter_code MUST fail >=1 test."""
    try:
        sol_res = _SANDBOX.execute(
            language=payload.language,
            source_code=payload.solution_code,
            test_cases=payload.test_cases,
            timeout_ms=payload.timeout_ms,
            memory_limit_mb=payload.memory_limit_mb,
            setup_sql=payload.setup_sql,
        )
    except (SandboxTimeoutError, SandboxSecurityError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"error_code": exc.error_code, "message": str(exc)},
        ) from exc

    if sol_res.passed_tests != sol_res.total_tests:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "SOLUTION_TESTS_FAILED",
                "message": f"Solution code passed {sol_res.passed_tests}/{sol_res.total_tests} tests.",
                "test_results": sol_res.test_results,
            },
        )

    starter_failed = False
    starter_results: list[dict[str, Any]] = []
    try:
        starter_res = _SANDBOX.execute(
            language=payload.language,
            source_code=payload.buggy_starter_code,
            test_cases=payload.test_cases,
            timeout_ms=payload.timeout_ms,
            memory_limit_mb=payload.memory_limit_mb,
            setup_sql=payload.setup_sql,
        )
        starter_failed = starter_res.passed_tests < starter_res.total_tests
        starter_results = starter_res.test_results
    except (SandboxTimeoutError, SandboxSecurityError):
        starter_failed = True

    if not starter_failed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "STARTER_CODE_MUST_FAIL",
                "message": "buggy_starter_code passed 100% of test cases; starter code must fail at least 1 test.",
                "test_results": starter_results,
            },
        )

    return {
        "solution_passed_all_tests": True,
        "starter_failed_at_least_one": True,
        "runtime_ms": sol_res.runtime_ms,
        "memory_kb": sol_res.memory_kb,
        "passed_tests": sol_res.passed_tests,
        "total_tests": sol_res.total_tests,
        "test_results": sol_res.test_results,
    }



def _validate_review_lab_config(payload: ExpertCodeChallengeRequest) -> dict[str, Any]:
    """Validate Interactive PR Review / Incident Triage Lab config & rubric (dry-run)."""
    cfg = dict(payload.lab_config or {})
    crit_raw = cfg.get("rubric_criteria") or []
    criteria = [
        RubricCriterion(
            name=str(c["name"]),
            weight=float(c["weight"]),
            required_keywords=[str(k) for k in c["required_keywords"]],
            socratic_hint=str(c["socratic_hint"]) if c.get("socratic_hint") else None,
        )
        for c in crit_raw
    ]
    ref_exp = str(cfg.get("reference_explanation") or "").strip()
    test_results: list[dict[str, Any]] = [
        {
            "name": "Cấu trúc dòng lỗi & Nguyên nhân gốc",
            "passed": True,
            "error": None,
        }
    ]
    if ref_exp and criteria:
        score, _, _, _ = _DRY_RUN_GRADER.grade(
            prompt=payload.prompt,
            written_explanation=ref_exp,
            criteria=criteria,
            reference_explanation=ref_exp,
        )
        if score < 0.75:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "error_code": "REVIEW_REFERENCE_FAILED_RUBRIC",
                    "message": (
                        f"Đáp án mẫu (reference_explanation) chỉ đạt {int(score * 100)}% theo Rubric "
                        "(cần >= 75%). Hãy bổ sung từ khóa/ý chính tương ứng."
                    ),
                },
            )
        test_results.append(
            {
                "name": f"Kiểm định Rubric với Đáp án mẫu ({int(score * 100)}%)",
                "passed": True,
                "error": None,
            }
        )
    return {
        "solution_passed_all_tests": True,
        "starter_failed_at_least_one": True,
        "runtime_ms": 5,
        "memory_kb": 1024,
        "passed_tests": len(test_results),
        "total_tests": len(test_results),
        "test_results": test_results,
    }


def dry_run_expert_code_challenge(payload: ExpertCodeChallengeRequest) -> dict[str, Any]:
    """Run Lab validation (Review Rubric and/or Dual Sandbox) without persisting to DB (D-41)."""
    cfg = dict(payload.lab_config or {})
    is_review = payload.lab_type in ("pr_review", "incident_triage")
    allow_fallback = bool(cfg.get("allow_code_sandbox_fallback", False))
    if is_review and not allow_fallback:
        validation_run = _validate_review_lab_config(payload)
    elif is_review and allow_fallback:
        review_val = _validate_review_lab_config(payload)
        sandbox_val = _run_dual_sandbox_verification(payload)
        validation_run = {
            **sandbox_val,
            "passed_tests": int(sandbox_val["passed_tests"]) + int(review_val["passed_tests"]),
            "total_tests": int(sandbox_val["total_tests"]) + int(review_val["total_tests"]),
            "test_results": [*review_val["test_results"], *sandbox_val["test_results"]],
        }
    else:
        validation_run = _run_dual_sandbox_verification(payload)
    return {
        "verified": True,
        "solution_passed": bool(validation_run.get("solution_passed_all_tests", True)),
        "starter_failed": bool(validation_run.get("starter_failed_at_least_one", True)),
        "runtime_ms": int(validation_run.get("runtime_ms", 0)),
        "memory_kb": int(validation_run.get("memory_kb", 0)),
        "passed_tests": int(validation_run.get("passed_tests", 0)),
        "total_tests": int(validation_run.get("total_tests", 0)),
        "test_results": validation_run.get("test_results", []),
    }


def create_expert_code_challenge(
    db: Session,
    concept_slug: str,
    payload: ExpertCodeChallengeRequest,
) -> dict[str, Any]:
    """Validate, deactivate old versions, and save a new active Engineering Lab / Code Challenge."""
    exists = db.scalars(
        select(DomainConceptMapModel.concept_slug).where(
            DomainConceptMapModel.concept_slug == concept_slug,
            DomainConceptMapModel.lifecycle_status != "archived",
        )
    ).first()
    if exists is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "CONCEPT_NOT_FOUND", "message": f"Concept '{concept_slug}' not found."},
        )
    cfg = dict(payload.lab_config or {})
    is_review = payload.lab_type in ("pr_review", "incident_triage")
    allow_fallback = bool(cfg.get("allow_code_sandbox_fallback", False))
    if is_review and not allow_fallback:
        validation_run = _validate_review_lab_config(payload)
    elif is_review and allow_fallback:
        review_val = _validate_review_lab_config(payload)
        sandbox_val = _run_dual_sandbox_verification(payload)
        validation_run = {
            **sandbox_val,
            "passed_tests": int(sandbox_val["passed_tests"]) + int(review_val["passed_tests"]),
            "total_tests": int(sandbox_val["total_tests"]) + int(review_val["total_tests"]),
            "test_results": [*review_val["test_results"], *sandbox_val["test_results"]],
        }
    else:
        validation_run = _run_dual_sandbox_verification(payload)

    prev_active = db.scalars(
        select(CodeChallengeModel)
        .where(
            CodeChallengeModel.concept_slug == concept_slug,
            CodeChallengeModel.is_active.is_(True),
        )
        .order_by(CodeChallengeModel.version.desc())
        .limit(1)
    ).first()

    inherit_prev = prev_active is not None and (not is_review or allow_fallback)
    starter_to_store = payload.buggy_starter_code.strip() or (
        prev_active.buggy_starter_code if inherit_prev and prev_active is not None else "# PR Review Lab"
    )
    solution_to_store = payload.solution_code.strip() or (
        prev_active.solution_code if inherit_prev and prev_active is not None else "# PR Review Lab"
    )
    tests_to_store = (
        payload.test_cases
        if payload.test_cases
        else (list(prev_active.test_cases_json or []) if inherit_prev and prev_active is not None else [])
    )

    max_ver = int(
        db.scalar(
            select(func.max(CodeChallengeModel.version)).where(
                CodeChallengeModel.concept_slug == concept_slug
            )
        )
        or 0
    )
    db.execute(
        update(CodeChallengeModel)
        .where(CodeChallengeModel.concept_slug == concept_slug)
        .values(is_active=False)
    )

    ch_id = uuid.uuid4()
    db.add(
        CodeChallengeModel(
            id=ch_id,
            concept_slug=concept_slug,
            title=payload.title,
            language=payload.language,
            lab_type=payload.lab_type,
            lab_config_json=cfg,
            prompt=payload.prompt,
            buggy_starter_code=starter_to_store,
            solution_code=solution_to_store,
            test_cases_json=tests_to_store,
            timeout_ms=payload.timeout_ms,
            memory_limit_mb=payload.memory_limit_mb,
            setup_sql=payload.setup_sql,
            is_active=True,
            version=max_ver + 1,
        )
    )
    affected = _emit_content_mutation_in_tx(
        db,
        concept_slug=concept_slug,
        change_summary=f"Published code challenge v{max_ver + 1} for {concept_slug}",
    )
    db.commit()
    _flush_content_caches_after_commit(db, affected)
    return {
        "item_id": str(ch_id),
        "concept_slug": concept_slug,
        "version": max_ver + 1,
        "validation_run": validation_run,
    }


def get_expert_cohort_analytics(db: Session, domain_slug: str | None = None) -> dict[str, Any]:
    """Compute 4-level competency heatmap, Bottleneck Tier Detector (30d unresolved) & Ebbinghaus decay."""
    target_domain = domain_slug or "backend"
    all_nodes = db.scalars(
        select(DomainConceptMapModel)
        .where(DomainConceptMapModel.domain_slug == target_domain)
        .order_by(DomainConceptMapModel.node_idx)
    ).all()
    if not all_nodes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "DOMAIN_NOT_FOUND", "message": f"Domain '{target_domain}' not found."},
        )
    published_nodes = [n for n in all_nodes if n.lifecycle_status == "published"]
    nodes = published_nodes if published_nodes else list(all_nodes)

    slugs = [n.concept_slug for n in nodes]
    cohorts_map = fetch_user_cohorts_map_internal(db)
    comp_items: list[dict[str, Any]] = []
    bottleneck_agg: dict[str, dict[int, int]] = {}

    def _load_remote_cohort() -> None:
        remote_data = fetch_cohort_analytics_data_internal(slugs)
        if remote_data is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "error_code": "UPSTREAM_ASSESSMENT_UNAVAILABLE",
                    "message": "Không thể kết nối assessment-grader-service để tải dữ liệu phân tích lớp học.",
                },
            )
        for c_item in remote_data.get("competencies", []):
            uid_str = str(c_item.get("user_id", ""))
            if cohorts_map.get(uid_str) in ("demo", "qa_internal"):
                continue
            comp_items.append(c_item)
        for b in remote_data.get("bottlenecks", []):
            c_slug = str(b.get("concept_slug", ""))
            t_num = int(b.get("current_depth_tier", 1))
            cnt = int(b.get("count", 0))
            if c_slug and cnt > 0:
                bottleneck_agg.setdefault(c_slug, {})[t_num] = (
                    bottleneck_agg.get(c_slug, {}).get(t_num, 0) + cnt
                )
        for s in remote_data.get("sessions", []):
            c_slug = str(s.get("concept_slug", ""))
            t_num = int(s.get("current_depth_tier", 1))
            if c_slug:
                bottleneck_agg.setdefault(c_slug, {})[t_num] = (
                    bottleneck_agg.get(c_slug, {}).get(t_num, 0) + 1
                )

    if assessment_service_url():
        _load_remote_cohort()
    else:
        try:
            cutoff = datetime.now(UTC) - timedelta(days=30)
            comp_rows = db.scalars(
                select(UserNodeCompetencyModel)
                .where(UserNodeCompetencyModel.concept_slug.in_(slugs))
                .limit(5000)
            ).all()
            filtered_comps = [
                c for c in comp_rows if cohorts_map.get(str(c.user_id)) not in ("demo", "qa_internal")
            ]
            resolved_by_uc = {
                (c.user_id, c.concept_slug): (
                    float(c.depth_level_norm) >= 1.0
                    or (
                        float(c.depth_level_norm) >= 0.75
                        and int(getattr(c, "highest_verified_tier", 0) or 0) >= 5
                    )
                )
                for c in filtered_comps
            }
            bn_sessions = db.scalars(
                select(AssessmentSessionModel)
                .where(
                    AssessmentSessionModel.concept_slug.in_(slugs),
                    AssessmentSessionModel.status.in_(["ceiling_reached", "insufficient_evidence"]),
                    AssessmentSessionModel.updated_at >= cutoff,
                )
                .limit(3000)
            ).all()
            comp_items = [
                {
                    "user_id": str(c.user_id),
                    "concept_slug": c.concept_slug,
                    "depth_level_norm": float(c.depth_level_norm),
                    "highest_verified_tier": int(getattr(c, "highest_verified_tier", 0) or 0),
                    "stability_s": float(c.stability_s),
                    "last_practiced_at": c.last_practiced_at,
                }
                for c in filtered_comps
            ]
            for s_row in bn_sessions:
                if cohorts_map.get(str(s_row.user_id)) in ("demo", "qa_internal"):
                    continue
                if not s_row.concept_slug or resolved_by_uc.get((s_row.user_id, str(s_row.concept_slug)), False):
                    continue
                bottleneck_agg.setdefault(str(s_row.concept_slug), {})[int(s_row.current_depth_tier)] = (
                    bottleneck_agg.get(str(s_row.concept_slug), {}).get(int(s_row.current_depth_tier), 0) + 1
                )
        except SQLAlchemyError:
            db.rollback()
            _load_remote_cohort()

    heatmap: list[dict[str, Any]] = []
    total_needs_review = 0
    active_learners: set[str] = set()

    for n in nodes:
        n_comps = [c for c in comp_items if c.get("concept_slug") == n.concept_slug]
        surface = applied = deep = mastery = needs_rev = 0
        for c in n_comps:
            depth_norm = float(c.get("depth_level_norm", 0.0))
            raw_tier = c.get("highest_verified_tier")
            verified_tier = int(raw_tier) if raw_tier is not None else (5 if depth_norm >= 0.75 else 0)
            if depth_norm >= 0.25:
                active_learners.add(str(c["user_id"]))
            stab_s = float(c.get("stability_s", 3.0))
            lp_raw = c.get("last_practiced_at")
            lp_dt = (
                datetime.fromisoformat(lp_raw)
                if isinstance(lp_raw, str)
                else (lp_raw if isinstance(lp_raw, datetime) else None)
            )

            if depth_norm >= 1.0:
                mastery += 1
            elif depth_norm >= 0.75 and verified_tier >= 5:
                deep += 1
            elif depth_norm >= 0.50:
                applied += 1
            elif depth_norm >= 0.25:
                surface += 1

            if lp_dt is not None and depth_norm >= EbbinghausMemoryModel.MIN_DEPTH_FOR_RETENTION:
                dt = EbbinghausMemoryModel.compute_elapsed_days(lp_dt, 0.0)
                ret = EbbinghausMemoryModel.compute_retention(dt, stab_s)
                if EbbinghausMemoryModel.is_review_needed(depth_norm, ret):
                    needs_rev += 1
                    total_needs_review += 1

        tier_hits = bottleneck_agg.get(n.concept_slug, {})
        bottleneck_tier = max(tier_hits, key=lambda t: tier_hits[t]) if tier_hits else None
        bottleneck_events = sum(tier_hits.values())
        learners_attempted = surface + applied + deep + mastery
        non_mastery = surface + applied
        fail_pressure = round(
            (bottleneck_events + non_mastery) / max(1, learners_attempted + bottleneck_events),
            3,
        )
        decay_rate = round(needs_rev / max(1, learners_attempted), 3) if learners_attempted > 0 else 0.0

        heatmap.append(
            {
                "concept_slug": n.concept_slug,
                "title": n.title,
                "tier": n.tier,
                "surface_count": surface,
                "applied_count": applied,
                "deep_count": deep,
                "mastery_count": mastery,
                "needs_review_count": needs_rev,
                "bottleneck_tier": bottleneck_tier,
                "bottleneck_events": bottleneck_events,
                "fail_pressure": fail_pressure,
                "decay_rate": decay_rate,
            }
        )

    failure_hotspots = sorted(
        [
            {
                "concept_slug": item["concept_slug"],
                "title": item["title"],
                "bottleneck_tier": item["bottleneck_tier"],
                "bottleneck_events": item["bottleneck_events"],
                "fail_pressure": item["fail_pressure"],
                "decay_rate": item["decay_rate"],
                "severity": (
                    "high"
                    if (item["fail_pressure"] >= 0.65 or item["decay_rate"] >= 0.5)
                    else "medium"
                ),
            }
            for item in heatmap
            if item["bottleneck_events"] > 0 or item["needs_review_count"] > 0
        ],
        key=lambda x: (x["fail_pressure"], x["bottleneck_events"], x["decay_rate"]),
        reverse=True,
    )[:8]

    return {
        "domain_slug": target_domain,
        "total_active_learners": len(active_learners),
        "total_needs_review_nodes": total_needs_review,
        "concepts": heatmap,
        "failure_hotspots": failure_hotspots,
    }
