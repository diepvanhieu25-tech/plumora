"""Unified 33-node SE Adaptive Knowledge Graph catalog assembly (D-74 / AC-V11.1-02)."""

from __future__ import annotations

import json
import uuid
from functools import lru_cache
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT
from app.db.models import (
    AttemptRecordModel,
    CodeChallengeModel,
    DepthQuestionModel,
    DomainConceptMapModel,
    DomainModel,
    GradingRubricModel,
)
from app.shared.contracts.dtos import (
    ConceptNodeDTO,
    DepthQuestionDTO,
    DomainTopologyDTO,
    GradingRubricDTO,
)

SE_CORE_DOMAIN_ORDER: tuple[str, ...] = (
    "backend",
    "frontend",
    "devops",
    "data_engineering",
    "testing_qa",
)


@lru_cache(maxsize=1)
def _canonical_order_and_owners() -> tuple[dict[str, int], dict[str, str]]:
    """Load canonical node_idx & primary cluster/domain from master_se_dag.json."""
    seed_path = REPO_ROOT / "backend" / "app" / "seed" / "master_se_dag.json"
    if not seed_path.exists():
        return {}, {}
    try:
        raw = json.loads(seed_path.read_text(encoding="utf-8"))
        order: dict[str, int] = {}
        owners: dict[str, str] = {}
        for idx, item in enumerate(raw.get("canonical_concepts", [])):
            slug = str(item.get("slug") or "")
            if not slug:
                continue
            order[slug] = int(item.get("node_idx", idx))
            cluster = str(item.get("cluster") or "backend")
            owners[slug] = "backend" if cluster == "core" else cluster
        return order, owners
    except (OSError, json.JSONDecodeError, TypeError, ValueError):
        return {}, {}


def _dedup_ordered_nodes(rows: list[DomainConceptMapModel]) -> list[DomainConceptMapModel]:
    """Deduplicate shared Core Spine rows while preferring primary owning domain."""
    order_map, owner_map = _canonical_order_and_owners()
    chosen: dict[str, DomainConceptMapModel] = {}
    for row in rows:
        slug = row.concept_slug
        if slug not in chosen:
            chosen[slug] = row
            continue
        preferred = owner_map.get(slug, "backend")
        if row.domain_slug == preferred and chosen[slug].domain_slug != preferred:
            chosen[slug] = row
    return sorted(
        chosen.values(),
        key=lambda n: (order_map.get(n.concept_slug, 999), n.domain_slug, n.node_idx),
    )


def build_se_adaptive_topology_from_sql(db: Session) -> DomainTopologyDTO | None:
    """Assemble deduplicated 33-node SE Knowledge Graph directly from published content_svc tables."""
    domains = list(
        db.scalars(
            select(DomainModel).where(
                DomainModel.slug.in_(SE_CORE_DOMAIN_ORDER),
                DomainModel.is_published.is_(True),
            )
        ).all()
    )
    if not domains:
        return None
    published_slugs = [d.slug for d in domains]
    db_rows = list(
        db.scalars(
            select(DomainConceptMapModel)
            .where(
                DomainConceptMapModel.domain_slug.in_(published_slugs),
                DomainConceptMapModel.lifecycle_status == "published",
            )
            .order_by(DomainConceptMapModel.domain_slug, DomainConceptMapModel.node_idx)
        ).all()
    )
    ordered = _dedup_ordered_nodes(db_rows)
    if not ordered:
        return None
    slugs = [n.concept_slug for n in ordered]
    db_qs = list(
        db.scalars(
            select(DepthQuestionModel)
            .where(DepthQuestionModel.concept_slug.in_(slugs))
            .order_by(DepthQuestionModel.depth_tier, DepthQuestionModel.display_order)
        ).all()
    )
    q_ids = [q.id for q in db_qs]
    rubric_by_q: dict[uuid.UUID, GradingRubricModel] = {
        r.question_id: r
        for r in (
            db.scalars(select(GradingRubricModel).where(GradingRubricModel.question_id.in_(q_ids))).all()
            if q_ids
            else []
        )
    }
    ch_slugs = set(
        db.scalars(
            select(CodeChallengeModel.concept_slug).where(
                CodeChallengeModel.concept_slug.in_(slugs),
                CodeChallengeModel.is_active.is_(True),
            )
        ).all()
    )
    tiers_by_slug: dict[str, set[int]] = {}
    q_dtos: list[DepthQuestionDTO] = []
    for q in db_qs:
        if q.is_active:
            tiers_by_slug.setdefault(q.concept_slug, set()).add(q.depth_tier)
        rub = rubric_by_q.get(q.id)
        q_dtos.append(
            DepthQuestionDTO(
                id=q.id,
                concept_slug=q.concept_slug,
                depth_tier=q.depth_tier,
                task_type=q.task_type,
                question_role=q.question_role,
                prompt=q.prompt,
                options_json=q.options_json,
                correct_option_key=q.correct_option_key,
                is_placement_eligible=q.is_placement_eligible,
                is_active=q.is_active,
                version=q.version,
                display_order=q.display_order,
                rubric=(
                    GradingRubricDTO(
                        question_id=q.id,
                        criteria_json=list(rub.criteria_json),
                        reference_explanation=rub.reference_explanation,
                    )
                    if rub is not None
                    else None
                ),
            )
        )
    node_dtos = tuple(
        ConceptNodeDTO(
            domain_slug=n.domain_slug,
            concept_slug=n.concept_slug,
            node_idx=idx,
            title=n.title,
            tier=n.tier,
            is_shared=n.is_shared,
            sdlc_cluster=n.sdlc_cluster,
            prerequisites=tuple(str(p) for p in (n.prerequisites_json or [])),
            lesson_markdown=n.lesson_markdown,
            diagram_dsl_json=n.diagram_dsl_json,
            implicit_review_weights_json=dict(n.implicit_review_weights_json or {}),
            has_code_challenge=n.concept_slug in ch_slugs,
            question_tiers_available=tuple(sorted(tiers_by_slug.get(n.concept_slug, set()))),
        )
        for idx, n in enumerate(ordered)
    )
    return DomainTopologyDTO(
        domain_slug="se_adaptive",
        title="Software Engineering Adaptive Core",
        description="Unified 5-cluster SE Knowledge Graph",
        graph_version=sum(int(d.graph_version) for d in domains),
        content_version=sum(int(d.content_version) for d in domains),
        nodes=node_dtos,
        questions=tuple(q_dtos),
    )


def build_se_adaptive_bundle_from_sql(db: Session) -> dict[str, Any] | None:
    """Serialize unified 33-node SE topology as internal bundle JSON for CachedHttpContentCatalogAdapter."""
    topo = build_se_adaptive_topology_from_sql(db)
    if topo is None:
        return None
    return {
        "domain": {
            "slug": topo.domain_slug,
            "title": topo.title,
            "description": topo.description,
            "graph_version": topo.graph_version,
            "content_version": topo.content_version,
        },
        "nodes": [
            {
                "domain_slug": n.domain_slug,
                "concept_slug": n.concept_slug,
                "node_idx": n.node_idx,
                "title": n.title,
                "tier": n.tier,
                "is_shared": n.is_shared,
                "sdlc_cluster": n.sdlc_cluster,
                "prerequisites_json": list(n.prerequisites),
                "diagram_dsl_json": n.diagram_dsl_json,
                "implicit_review_weights_json": dict(n.implicit_review_weights_json),
                "has_code_challenge": n.has_code_challenge,
            }
            for n in topo.nodes
        ],
        "questions": [
            {
                "id": str(q.id),
                "concept_slug": q.concept_slug,
                "depth_tier": q.depth_tier,
                "task_type": q.task_type,
                "question_role": q.question_role,
                "prompt": q.prompt,
                "options_json": q.options_json,
                "correct_option_key": q.correct_option_key,
                "is_placement_eligible": q.is_placement_eligible,
                "is_active": q.is_active,
                "version": q.version,
                "display_order": q.display_order,
                "rubric": (
                    {
                        "criteria_json": q.rubric.criteria_json,
                        "reference_explanation": q.rubric.reference_explanation,
                    }
                    if q.rubric is not None
                    else None
                ),
            }
            for q in topo.questions
        ],
    }


_CORE_SPINE_SET: frozenset[str] = frozenset(
    {
        "net-internet",
        "os-basics",
        "web-http",
        "db-relational",
        "docker-containers",
        "api-rest",
    }
)


def compute_user_cluster_telemetry(
    db: Session,
    user_id: uuid.UUID,
) -> tuple[dict[str, float], dict[str, tuple[int, int]], float]:
    """Compute Laplace cluster_pass_rates, raw (passed, total) attempt counts & fatigue signal."""
    default_clusters = {
        "core": 0.5,
        "backend": 0.5,
        "frontend": 0.5,
        "devops": 0.5,
        "data_engineering": 0.5,
        "testing_qa": 0.5,
    }
    default_counts: dict[str, tuple[int, int]] = {k: (0, 0) for k in default_clusters}
    discovery_priors: dict[str, float] = {}
    try:
        from app.modules.assessment.models import LearnerDiscoveryProfileModel

        prof = db.get(LearnerDiscoveryProfileModel, user_id)
        if prof is not None and prof.completed_at is not None and isinstance(prof.cluster_scores_json, dict):
            for k, v in prof.cluster_scores_json.items():
                if isinstance(v, (int, float)):
                    discovery_priors[str(k)] = round(max(0.15, min(0.90, float(v))), 6)
    except Exception:  # noqa: BLE001
        discovery_priors = {}

    rows = db.scalars(
        select(AttemptRecordModel)
        .where(AttemptRecordModel.user_id == user_id)
        .order_by(desc(AttemptRecordModel.created_at))
        .limit(120)
    ).all()
    if not rows:
        for c_key, prior in discovery_priors.items():
            if c_key in default_clusters:
                default_clusters[c_key] = prior
        return default_clusters, default_counts, 0.0

    # Parity with multidomain_sim.py: passed spaced_review clears fatigue from earlier failures
    fails_last4 = 0
    for r in rows[:4]:
        if str(getattr(r, "attempt_type", "")) == "spaced_review" and bool(r.passed):
            break
        if not bool(r.passed):
            fails_last4 += 1
    fatigue = round(min(1.0, max(0.0, float(fails_last4) / 4.0)), 6)
    _, owner_map = _canonical_order_and_owners()
    counts: dict[str, tuple[int, int]] = {}
    core_pass = 0
    core_total = 0
    all_pass = 0
    all_total = 0
    for r in rows:
        slug = str(r.concept_slug)
        p_inc = 1 if bool(r.passed) else 0
        all_total += 1
        all_pass += p_inc
        if slug in _CORE_SPINE_SET:
            core_total += 1
            core_pass += p_inc
        else:
            c_key = owner_map.get(slug, "backend")
            prev_p, prev_t = counts.get(c_key, (0, 0))
            counts[c_key] = (prev_p + p_inc, prev_t + 1)

    rates: dict[str, float] = {
        "core": round(float((all_pass + 1.0) / (all_total + 2.0)), 6)
    }
    attempt_counts: dict[str, tuple[int, int]] = {"core": (core_pass, core_total)}
    for c_key in ("backend", "frontend", "devops", "data_engineering", "testing_qa"):
        p_cnt, t_cnt = counts.get(c_key, (0, 0))
        if t_cnt == 0 and c_key in discovery_priors:
            rates[c_key] = discovery_priors[c_key]
        else:
            rates[c_key] = round(float((p_cnt + 1.0) / (t_cnt + 2.0)), 6)
        attempt_counts[c_key] = (p_cnt, t_cnt)
    return rates, attempt_counts, fatigue


def compute_user_cluster_and_fatigue(
    db: Session,
    user_id: uuid.UUID,
) -> tuple[dict[str, float], float]:
    """Compute Laplace-smoothed cluster_pass_rates & last-4-attempt session_fatigue_signal in assess_svc."""
    rates, _, fatigue = compute_user_cluster_telemetry(db, user_id)
    return rates, fatigue
