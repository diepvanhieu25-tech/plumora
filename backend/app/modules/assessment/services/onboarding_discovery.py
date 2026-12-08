"""Step 1 Onboarding: Personal SE Competency Discovery & Transparent Goal Blueprint Recommendation (D-51)."""

from __future__ import annotations

import logging
import os
import uuid
from datetime import UTC, datetime
from typing import Any

import httpx
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import (
    LearnerDiscoveryProfileModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.contracts.ports import ContentCatalogPort

logger = logging.getLogger(__name__)

SE_CLUSTERS: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
)

CORE_NODE_SLUGS: frozenset[str] = frozenset(
    {"net-internet", "os-basics", "web-http", "db-relational", "api-rest"}
)


class DiscoveryAnswerIn(BaseModel):
    """Single MCQ answer submitted in Step 1 Discovery."""

    question_id: uuid.UUID
    cluster_slug: str
    concept_slug: str
    selected_option: str = Field(min_length=1, max_length=16)


class DiscoverySubmitRequest(BaseModel):
    """Step 1 Discovery submission payload (Survey + 10-question Multi-Cluster Diagnostic)."""

    interest_tracks: list[str] = Field(default_factory=list, max_length=5)
    experience_level: str = Field(default="beginner", pattern="^(beginner|fresher|junior_plus)$")
    weekly_minutes: int = Field(default=240, ge=60, le=1200)
    answers: list[DiscoveryAnswerIn] = Field(default_factory=list, max_length=20)


def _fetch_published_blueprints(db: Session) -> list[dict[str, Any]]:
    """Fetch published SeGoalBlueprints via internal HTTP in microservice mode or DB in monolith/test mode."""
    content_url = os.environ.get("CONTENT_SERVICE_URL", "").strip()
    if content_url:
        from app.modules.auth.security import create_internal_service_token

        try:
            resp = httpx.get(
                f"{content_url.rstrip('/')}/api/v2/internal/goal-blueprints",
                headers={"X-Service-Token": create_internal_service_token("assessment-grader-service")},
                timeout=5.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                bps = data.get("blueprints", [])
                return [dict(b) for b in bps] if isinstance(bps, list) else []
            logger.warning("Internal goal-blueprints call returned HTTP %s", resp.status_code)
        except httpx.HTTPError as exc:
            logger.warning("Internal goal-blueprints call failed: %s", exc)
        return []

    from app.db.models import SeGoalBlueprintModel

    rows = db.scalars(
        select(SeGoalBlueprintModel).where(SeGoalBlueprintModel.is_published.is_(True))
    ).all()
    return [
        {
            "slug": r.slug,
            "title": r.title,
            "description": r.description,
            "target_role": r.target_role,
            "primary_domain_slug": r.primary_domain_slug,
            "path_mode": str(
                getattr(r, "path_mode", None)
                or ("se_adaptive" if r.slug == "fresher-se-core" else "focused_domain")
            ),
            "goal_nodes": list(r.goal_nodes_json or []),
            "default_weekly_minutes": int(r.default_weekly_minutes or 180),
        }
        for r in rows
    ]


def _collect_ancestor_subgraph(
    goal_nodes: list[str],
    prereqs_by_slug: dict[str, list[str]],
) -> set[str]:
    visited: set[str] = set()
    stack = list(goal_nodes)
    while stack:
        cur = stack.pop()
        if cur in visited:
            continue
        visited.add(cur)
        for p in prereqs_by_slug.get(cur, []):
            if p not in visited:
                stack.append(p)
    return visited


def get_discovery_status(db: Session, user: UserModel) -> dict[str, Any]:
    """Check whether a learner should be auto-directed to Step 1 Discovery on first login (D-51)."""
    prof = db.get(LearnerDiscoveryProfileModel, user.id)
    touched_count = (
        db.scalar(
            select(func.count())
            .select_from(UserNodeCompetencyModel)
            .where(UserNodeCompetencyModel.user_id == user.id)
        )
        or 0
    )
    if prof is not None:
        return {
            "completed": prof.completed_at is not None,
            "completed_at": prof.completed_at.isoformat() if prof.completed_at else None,
            "skipped": bool(prof.skipped),
            "should_prompt_discovery": False,
            "profile": {
                "interest_tracks": list(prof.interest_tracks_json or []),
                "experience_level": prof.experience_level,
                "weekly_minutes": prof.weekly_minutes,
                "cluster_scores": dict(prof.cluster_scores_json or {}),
                "recommended_blueprints": list(prof.recommended_blueprints_json or []),
                "answered_count": len(prof.answered_question_ids_json or []),
            },
        }
    return {
        "completed": False,
        "skipped": False,
        "should_prompt_discovery": touched_count == 0,
        "profile": None,
    }


def start_discovery_diagnostic(
    db: Session,
    catalog_port: ContentCatalogPort | None = None,
) -> dict[str, Any]:
    """Select 2 representative Tier 1-2 MCQs from each of the 5 SE clusters (= 10 questions)."""
    catalog = catalog_port or get_content_catalog_port(db)
    questions_out: list[dict[str, Any]] = []
    seen_qids: set[str] = set()

    for cluster in SE_CLUSTERS:
        topo = catalog.get_domain_topology(cluster)
        if topo is None or not topo.nodes:
            continue
        # Prefer Tier 1-2 MCQs, spread across distinct concepts in the cluster
        by_concept: dict[str, list[Any]] = {}
        for q in topo.questions:
            if not q.is_active or q.task_type != "mcq" or q.depth_tier not in (1, 2):
                continue
            if not q.options_json:
                continue
            by_concept.setdefault(q.concept_slug, []).append(q)

        picked = 0
        # Sort nodes by tier ascending so foundational concepts appear first
        ordered_nodes = sorted(topo.nodes, key=lambda n: (n.tier, n.concept_slug))
        title_map = {n.concept_slug: n.title for n in topo.nodes}
        for node in ordered_nodes:
            if picked >= 2:
                break
            cands = by_concept.get(node.concept_slug, [])
            if not cands:
                continue
            q = sorted(
                cands,
                key=lambda x: (0 if x.question_role == "diagnostic" else 1, x.depth_tier, x.display_order),
            )[0]
            qid_str = str(q.id)
            if qid_str in seen_qids:
                continue
            seen_qids.add(qid_str)
            opts = dict(q.options_json or {})
            opts.setdefault("UNSURE", "Tôi chưa chắc chắn (chưa học phần này)")
            questions_out.append(
                {
                    "question_id": qid_str,
                    "cluster_slug": cluster,
                    "concept_slug": node.concept_slug,
                    "concept_title": title_map.get(node.concept_slug, node.concept_slug),
                    "depth_tier": q.depth_tier,
                    "prompt": q.prompt,
                    "options": opts,
                }
            )
            picked += 1

    return {
        "total_questions": len(questions_out),
        "clusters": list(SE_CLUSTERS),
        "questions": questions_out,
    }


def submit_discovery_diagnostic(
    db: Session,
    user: UserModel,
    payload: DiscoverySubmitRequest,
    catalog_port: ContentCatalogPort | None = None,
) -> dict[str, Any]:
    """Grade 10-question discovery, compute FitScore(b) on real DAG blueprints, and persist profile."""
    existing_prof = db.get(LearnerDiscoveryProfileModel, user.id)
    if existing_prof is not None and existing_prof.completed_at is not None:
        from fastapi import HTTPException, status

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "DISCOVERY_ALREADY_COMPLETED",
                "message": "Bạn đã hoàn thành chẩn đoán năng lực đầu vào. Xem lại hồ sơ năng lực của bạn.",
            },
        )
    catalog = catalog_port or get_content_catalog_port(db)

    # Load topologies once for grading + DAG ancestor traversal
    prereqs_by_slug: dict[str, list[str]] = {}
    cluster_by_slug: dict[str, str] = {}
    correct_by_qid: dict[str, str] = {}
    for cluster in SE_CLUSTERS:
        topo = catalog.get_domain_topology(cluster)
        if topo is None:
            continue
        for node in topo.nodes:
            prereqs_by_slug[node.concept_slug] = list(node.prerequisites)
            cluster_by_slug.setdefault(node.concept_slug, cluster)
        for q in topo.questions:
            if q.correct_option_key:
                correct_by_qid[str(q.id)] = q.correct_option_key

    # Grade per cluster & core readiness
    cluster_totals: dict[str, list[float]] = {c: [] for c in SE_CLUSTERS}
    core_hits: list[float] = []
    answered_ids: list[str] = []

    for ans in payload.answers:
        qid_str = str(ans.question_id)
        answered_ids.append(qid_str)
        correct_key = correct_by_qid.get(qid_str)
        is_right = (
            ans.selected_option.upper() != "UNSURE"
            and correct_key is not None
            and ans.selected_option.strip().upper() == correct_key.strip().upper()
        )
        score = 1.0 if is_right else 0.0
        if ans.cluster_slug in cluster_totals:
            cluster_totals[ans.cluster_slug].append(score)
        if ans.concept_slug in CORE_NODE_SLUGS or ans.cluster_slug == "backend":
            core_hits.append(score)

    cluster_scores: dict[str, float] = {
        c: round(sum(vals) / len(vals), 3) if vals else 0.0
        for c, vals in cluster_totals.items()
    }
    core_readiness = round(sum(core_hits) / len(core_hits), 3) if core_hits else cluster_scores.get("backend", 0.0)

    # Score every published SeGoalBlueprint transparently
    blueprints = _fetch_published_blueprints(db)
    interests = set(payload.interest_tracks)
    recommendations: list[dict[str, Any]] = []

    for bp in blueprints:
        slug = str(bp["slug"])
        primary_domain = str(bp.get("primary_domain_slug") or "backend")
        goal_nodes = list(bp.get("goal_nodes") or [])
        default_weekly = max(60, int(bp.get("default_weekly_minutes") or 180))
        subgraph = _collect_ancestor_subgraph(goal_nodes, prereqs_by_slug)
        total_nodes = max(len(subgraph), len(goal_nodes), 3)

        # 1. Interest alignment (40%)
        if slug == "fresher-se-core":
            s_interest = 1.0 if ("unsure_core" in interests or not interests or core_readiness < 0.5) else 0.55
        elif primary_domain in interests:
            s_interest = 1.0
        elif slug == "quality-devops-sre" and "testing_qa" in interests:
            s_interest = 1.0
        elif slug == "backend-system-design" and "backend" in interests:
            s_interest = 1.0
        else:
            s_interest = 0.35

        # 2. Zone of Proximal Development (35%) + Pedagogical Guardrail
        domain_score = cluster_scores.get(primary_domain, 0.0)
        guardrail_note: str | None = None
        if slug == "fresher-se-core":
            s_zpd = 1.0 if core_readiness <= 0.5 else (0.70 if core_readiness < 0.85 else 0.35)
        else:
            # Ideal ZPD around 0.45..0.65
            s_zpd = max(0.25, 1.0 - abs(domain_score - 0.55))
            if core_readiness < 0.5:
                s_zpd *= 0.65
                guardrail_note = (
                    "Nền tảng mạng/HTTP/DB cốt lõi còn hổng (< 50%) — khuyến nghị củng cố trục SDLC Core Spine trước hoặc song song."
                )

        # 3. DAG prerequisite readiness (15%)
        if subgraph:
            prereq_scores = [cluster_scores.get(cluster_by_slug.get(n, primary_domain), 0.0) for n in subgraph]
            s_prereq = sum(prereq_scores) / len(prereq_scores)
        else:
            s_prereq = domain_score

        # 4. Time feasibility (10%)
        s_time = min(1.0, payload.weekly_minutes / float(default_weekly))

        fit_score = round(
            100.0 * (0.40 * s_interest + 0.35 * s_zpd + 0.15 * s_prereq + 0.10 * s_time),
            1,
        )
        # Estimate weeks assuming ~65 minutes per remaining concept
        remaining_ratio = max(0.35, 1.0 - 0.5 * domain_score)
        est_weeks = max(2, round((total_nodes * remaining_ratio * 65.0) / max(60, payload.weekly_minutes)))

        reasons: list[str] = []
        if s_interest >= 0.9:
            reasons.append("Khớp trực tiếp với định hướng nghề nghiệp bạn chọn")
        if slug == "fresher-se-core" and core_readiness < 0.5:
            reasons.append("Xây chắc trục nền tảng SDLC dùng chung cho toàn bộ các mảng SE")
        elif domain_score >= 0.5:
            reasons.append(f"Bạn đã có nền tảng ban đầu ({int(domain_score * 100)}%), phù hợp để tăng tốc")
        else:
            reasons.append("Lộ trình có cấu trúc từng tầng rõ ràng từ cơ bản đến thực hành Lab")

        recommendations.append(
            {
                "slug": slug,
                "title": bp["title"],
                "description": bp.get("description", ""),
                "primary_domain_slug": primary_domain,
                "path_mode": str(bp.get("path_mode") or ("se_adaptive" if slug == "fresher-se-core" else "focused_domain")),
                "goal_nodes": goal_nodes,
                "subgraph_size": total_nodes,
                "estimated_weeks": est_weeks,
                "fit_score": fit_score,
                "score_breakdown": {
                    "interest": round(s_interest * 100, 1),
                    "zpd": round(s_zpd * 100, 1),
                    "prereq_readiness": round(s_prereq * 100, 1),
                    "time_fit": round(s_time * 100, 1),
                },
                "reasons": reasons,
                "guardrail_note": guardrail_note,
            }
        )

    recommendations.sort(key=lambda r: (-float(r["fit_score"]), str(r["slug"])))
    top3 = recommendations[:3]

    now = datetime.now(UTC)
    existing = db.get(LearnerDiscoveryProfileModel, user.id)
    if existing is None:
        existing = LearnerDiscoveryProfileModel(
            user_id=user.id,
            interest_tracks_json=list(payload.interest_tracks),
            experience_level=payload.experience_level,
            weekly_minutes=payload.weekly_minutes,
            cluster_scores_json=cluster_scores,
            recommended_blueprints_json=top3,
            answered_question_ids_json=answered_ids,
            skipped=False,
            completed_at=now,
            updated_at=now,
        )
        db.add(existing)
    else:
        existing.interest_tracks_json = list(payload.interest_tracks)
        existing.experience_level = payload.experience_level
        existing.weekly_minutes = payload.weekly_minutes
        existing.cluster_scores_json = cluster_scores
        existing.recommended_blueprints_json = top3
        existing.answered_question_ids_json = answered_ids
        existing.skipped = False
        existing.completed_at = now
        existing.updated_at = now
    db.commit()

    return {
        "cluster_scores": cluster_scores,
        "core_readiness": core_readiness,
        "answered_count": len(answered_ids),
        "recommended_blueprints": top3,
        "all_blueprints_ranked": recommendations,
    }


def skip_discovery(db: Session, user: UserModel) -> dict[str, bool]:
    """Record that the learner chose 'Bỏ qua, tự chọn chuyên ngành' on first login (D-51)."""
    now = datetime.now(UTC)
    existing = db.get(LearnerDiscoveryProfileModel, user.id)
    if existing is None:
        db.add(
            LearnerDiscoveryProfileModel(
                user_id=user.id,
                skipped=True,
                updated_at=now,
            )
        )
    else:
        existing.skipped = True
        existing.updated_at = now
    db.commit()
    return {"skipped": True}
