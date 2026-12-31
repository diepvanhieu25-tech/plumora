"""Ebbinghaus Snooze & Live Cross-Domain Fit Advisor services (D-74 / AC-V11.1-04, AC-V11.1-05)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    LearnerDiscoveryProfileModel,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.repository import AssessmentRepository
from app.modules.assessment.schemas_v2 import (
    FitAdvisorBlueprintOut,
    FitAdvisorResponse,
    SnoozeReviewResponse,
)
from app.modules.assessment.services.competency_helpers import (
    _get_or_create_competency,
    _invalidate_user_competency_cache,
)
from app.modules.assessment.services.onboarding_discovery import _fetch_published_blueprints
from app.shared.contracts.adapters import get_content_catalog_port
from app.shared.contracts.ports import ContentCatalogPort
from app.shared.contracts.se_adaptive_catalog import compute_user_cluster_telemetry

_CORE_SPINE_SLUGS: frozenset[str] = frozenset(
    {
        "net-internet",
        "os-basics",
        "web-http",
        "db-relational",
        "api-rest",
        "docker-containers",
    }
)


def snooze_concept_review(
    db: Session,
    user: UserModel,
    concept_slug: str,
    *,
    hours: int = 24,
) -> SnoozeReviewResponse:
    """Postpone forced Ebbinghaus review override on concept_slug for `hours` (1..72h)."""
    uow = SqlAlchemyUnitOfWork(db)
    with uow.atomic_user_mutation(user.id):
        comp = _get_or_create_competency(db, user.id, concept_slug)
        if comp.depth_level_norm < 0.50:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail={
                    "error_code": "SNOOZE_NOT_APPLICABLE",
                    "message": "Chủ đề chưa đạt ngưỡng ôn tập Ebbinghaus (>= 50%).",
                },
            )
        now = datetime.now(UTC)
        until = now + timedelta(hours=max(1, min(int(hours), 72)))
        comp.review_snoozed_until = until
        comp.updated_at = now
        db.flush()

    _invalidate_user_competency_cache(user.id)
    return SnoozeReviewResponse(
        concept_slug=concept_slug,
        snoozed_until=until.isoformat(),
        hours=hours,
    )


def compute_authoritative_state_version(
    db: Session,
    user_id: uuid.UUID,
    rows: list[UserNodeCompetencyModel],
) -> int:
    """Compute strictly monotonic state_version from competency timestamps and attempt count."""
    attempt_cnt = AssessmentRepository(db).count_user_attempts(user_id)
    max_updated_us = max(
        (int(r.updated_at.timestamp() * 1_000_000) for r in rows if r.updated_at is not None),
        default=0,
    )
    return 1 + len(rows) + attempt_cnt + max_updated_us


def build_internal_competencies_payload(db: Session, user_id: uuid.UUID) -> dict[str, Any]:
    """Assemble internal competency snapshot payload including cluster_pass_rates & session_fatigue."""
    repo = AssessmentRepository(db)
    rows = repo.list_user_competencies(user_id)
    completed_placements = repo.list_completed_placement_domains(user_id)
    state_ver = compute_authoritative_state_version(db, user_id, rows)
    lp_rows = db.scalars(
        select(UserLearningPathModel)
        .where(UserLearningPathModel.user_id == user_id)
        .order_by(desc(UserLearningPathModel.updated_at))
    ).all()
    active_goal_domain: str | None = None
    active_goal_path_mode = "focused_domain"
    active_preferred_cluster: str | None = None
    goal_targets_by_domain: dict[str, list[str]] = {}
    for lp in lp_rows:
        if lp.status == "active" and active_goal_domain is None:
            active_goal_domain = lp.domain_slug
            active_preferred_cluster = getattr(lp, "preferred_cluster_slug", None)
            raw_mode = getattr(lp, "path_mode", None)
            if raw_mode in ("se_adaptive", "focused_domain"):
                active_goal_path_mode = raw_mode
            elif lp.goal_blueprint_slug == "fresher-se-core":
                active_goal_path_mode = "se_adaptive"
        if lp.goal_type == "target_concept" and lp.target_concept_slugs_json:
            goal_targets_by_domain[lp.domain_slug] = [str(s) for s in lp.target_concept_slugs_json]

    c_rates, c_counts, fatigue = compute_user_cluster_telemetry(db, user_id)
    return {
        "user_id": str(user_id),
        "state_version": state_ver,
        "completed_placement_domains": completed_placements,
        "active_goal_domain_slug": active_goal_domain,
        "active_goal_path_mode": active_goal_path_mode,
        "preferred_cluster_slug": active_preferred_cluster,
        "goal_targets_by_domain": goal_targets_by_domain,
        "cluster_pass_rates": c_rates,
        "cluster_attempt_counts": {k: [p, t] for k, (p, t) in c_counts.items()},
        "session_fatigue_signal": fatigue,
        "competencies": [
            {
                "concept_slug": r.concept_slug,
                "depth_level_norm": r.depth_level_norm,
                "peak_depth_level_norm": r.peak_depth_level_norm,
                "effective_mastery": r.effective_mastery,
                "uncertainty": r.uncertainty,
                "fail_streak": r.fail_streak,
                "hint_usage_rate": r.hint_usage_rate,
                "avg_latency_ms": r.avg_latency_ms,
                "depth_label": r.depth_label,
                "confidence": r.confidence,
                "stability_s": r.stability_s,
                "last_practiced_at": r.last_practiced_at.isoformat() if r.last_practiced_at else None,
                "playbook_completed_at": (
                    r.playbook_completed_at.isoformat() if r.playbook_completed_at else None
                ),
                "code_practice_score": r.code_practice_score,
                "placement_cleared": bool(getattr(r, "placement_cleared", False)),
                "highest_verified_tier": int(getattr(r, "highest_verified_tier", 0) or 0),
                "review_snoozed_until": (
                    r.review_snoozed_until.isoformat()
                    if r.review_snoozed_until is not None
                    else None
                ),
            }
            for r in rows
        ],
    }


def get_live_fit_advisor(
    db: Session,
    user: UserModel,
    catalog_port: ContentCatalogPort | None = None,
) -> FitAdvisorResponse:
    """Rank all 6 SE Goal Blueprints from live competency, attempt pass rates, ceilings & ZPD."""
    c_port = catalog_port or get_content_catalog_port(db)
    blueprints = _fetch_published_blueprints(db)
    active_lp = db.scalars(
        select(UserLearningPathModel)
        .where(UserLearningPathModel.user_id == user.id, UserLearningPathModel.status == "active")
        .order_by(desc(UserLearningPathModel.updated_at))
        .limit(1)
    ).first()
    active_dom = active_lp.domain_slug if active_lp else None
    active_bp = active_lp.goal_blueprint_slug if active_lp else None

    comp_rows = db.scalars(
        select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user.id)
    ).all()
    comp_map = {r.concept_slug: r for r in comp_rows}
    shared_mastered = sum(
        1
        for slug in _CORE_SPINE_SLUGS
        if (c := comp_map.get(slug)) is not None and float(c.depth_level_norm) >= 0.75
    )

    c_rates, _, fatigue = compute_user_cluster_telemetry(db, user.id)
    recent_ceilings = int(
        db.scalar(
            select(func.count())
            .select_from(AssessmentSessionModel)
            .where(
                AssessmentSessionModel.user_id == user.id,
                AssessmentSessionModel.status == "ceiling_reached",
                *(
                    [AssessmentSessionModel.domain_slug == active_dom]
                    if active_dom
                    else []
                ),
            )
        )
        or 0
    )
    active_dom_slugs: set[str] = set()
    if active_dom:
        active_topo = c_port.get_domain_topology(active_dom)
        if active_topo is not None:
            active_dom_slugs = {n.concept_slug for n in active_topo.nodes}
    attempt_stmt = select(func.count()).select_from(AttemptRecordModel).where(AttemptRecordModel.user_id == user.id)
    if active_dom_slugs:
        attempt_stmt = attempt_stmt.where(AttemptRecordModel.concept_slug.in_(active_dom_slugs))
    active_attempt_cnt = int(db.scalar(attempt_stmt) or 0)
    disc_profile = db.get(LearnerDiscoveryProfileModel, user.id)
    disc_interests = set(disc_profile.interest_tracks_json or []) if disc_profile else set()
    disc_scores = dict(disc_profile.cluster_scores_json or {}) if disc_profile else {}

    active_rate = float(c_rates.get(active_dom or "core", 0.5))
    should_suggest_pivot = bool(
        active_lp is not None
        and active_bp != "fresher-se-core"
        and (
            recent_ceilings >= 2
            or (active_attempt_cnt >= 6 and active_rate < 0.42 and fatigue >= 0.5)
        )
    )
    pivot_reason_vi: str | None = None
    if should_suggest_pivot:
        pivot_reason_vi = (
            f"Bạn đã chạm trần {recent_ceilings} chủ đề hoặc gặp nhiều trở ngại ở chuyên ngành hiện tại. "
            "Cân nhắc củng cố lộ trình SE Cốt lõi hoặc chuyển sang chuyên ngành phù hợp hơn."
        )

    out_items: list[FitAdvisorBlueprintOut] = []
    any_domain_completed = False
    for bp in blueprints:
        bp_slug = str(bp.get("slug", ""))
        dom_slug = str(bp.get("primary_domain_slug", "backend"))
        p_mode = str(bp.get("path_mode", "focused_domain"))
        title = str(bp.get("title", bp_slug))
        target_role = str(bp.get("target_role", ""))

        if p_mode == "se_adaptive":
            se_topo = c_port.get_domain_topology("se_adaptive")
            dom_nodes = se_topo.nodes if se_topo is not None else ()
        else:
            topo = c_port.get_domain_topology(dom_slug)
            dom_nodes = topo.nodes if topo is not None else ()
        total_cnt = max(1, len(dom_nodes))
        mastered_cnt = sum(
            1
            for n in dom_nodes
            if (c := comp_map.get(n.concept_slug)) is not None
            and float(c.depth_level_norm) >= (1.0 if n.has_code_challenge else 0.75)
        )
        inherited_cnt = sum(
            1
            for n in dom_nodes
            if (c := comp_map.get(n.concept_slug)) is not None
            and float(c.depth_level_norm) >= 0.75
        )
        is_dom_done = len(dom_nodes) > 0 and mastered_cnt >= total_cnt
        if is_dom_done:
            any_domain_completed = True

        cluster_rate = float(c_rates.get("core" if p_mode == "se_adaptive" else dom_slug, 0.5))
        interest_bonus = 0.12 if dom_slug in disc_interests else 0.0
        disc_bonus = 0.15 * float(disc_scores.get(dom_slug, 0.5))
        spine_bonus = 0.18 * (shared_mastered / 6.0)
        inherit_bonus = 0.14 * (inherited_cnt / total_cnt) if p_mode != "se_adaptive" else 0.0
        struggle_penalty = 0.25 if (should_suggest_pivot and dom_slug == active_dom) else 0.0
        done_penalty = 0.30 if is_dom_done else 0.0
        raw_score = (
            0.40 * cluster_rate
            + interest_bonus
            + disc_bonus
            + spine_bonus
            + inherit_bonus
            - struggle_penalty
            - done_penalty
        )
        if p_mode == "se_adaptive" and should_suggest_pivot:
            raw_score += 0.22
        fit_pct = max(15, min(98, round(raw_score * 100)))

        is_act = bool(
            active_bp == bp_slug or (active_bp is None and active_dom == dom_slug and p_mode == "focused_domain")
        )
        if is_dom_done:
            reason_vi = f"Đã hoàn thành 100% ({mastered_cnt}/{total_cnt} chủ đề)."
        elif p_mode == "se_adaptive":
            reason_vi = (
                f"Lộ trình tổng quát củng cố 6 Nền tảng SE cốt lõi (đã đạt {shared_mastered}/6) "
                "trước khi AI định hướng nhánh chuyên sâu."
            )
        elif inherited_cnt > 0:
            reason_vi = (
                f"Kế thừa sẵn {inherited_cnt}/{total_cnt} chủ đề liên thông · "
                f"Độ phù hợp ước tính {fit_pct}%."
            )
        else:
            reason_vi = (
                f"Đã có sẵn {shared_mastered}/6 nền tảng dùng chung · "
                f"Tỷ lệ vượt qua cụm {round(cluster_rate * 100)}%."
            )

        out_items.append(
            FitAdvisorBlueprintOut(
                blueprint_slug=bp_slug,
                domain_slug=dom_slug,
                title=title,
                target_role=target_role,
                path_mode=p_mode,
                fit_score_pct=fit_pct,
                shared_mastered_count=shared_mastered,
                reason_vi=reason_vi,
                is_active=is_act,
                is_recommended_next=False,
                is_completed=is_dom_done,
                mastered_nodes_count=mastered_cnt,
                total_nodes_count=total_cnt,
                inherited_nodes_count=inherited_cnt,
            )
        )

    out_items.sort(key=lambda it: (it.is_active, it.is_completed, -it.fit_score_pct, it.blueprint_slug))
    # Pick top non-active, incomplete blueprint as recommended next / pivot target
    best_next_idx: int | None = None
    for idx, item in enumerate(out_items):
        if item.is_active or item.is_completed:
            continue
        if any_domain_completed and not should_suggest_pivot and item.path_mode == "se_adaptive":
            continue
        if best_next_idx is None or (
            (item.fit_score_pct, item.inherited_nodes_count)
            > (out_items[best_next_idx].fit_score_pct, out_items[best_next_idx].inherited_nodes_count)
        ):
            best_next_idx = idx
    if best_next_idx is None:
        for idx, item in enumerate(out_items):
            if not item.is_active and not item.is_completed:
                best_next_idx = idx
                break
    if best_next_idx is not None:
        picked = out_items[best_next_idx]
        out_items[best_next_idx] = picked.model_copy(update={"is_recommended_next": True})

    out_items.sort(
        key=lambda it: (it.is_completed, -int(it.is_recommended_next), -it.fit_score_pct, it.blueprint_slug)
    )
    return FitAdvisorResponse(
        active_domain_slug=active_dom,
        active_blueprint_slug=active_bp,
        should_suggest_pivot=should_suggest_pivot,
        pivot_reason_vi=pivot_reason_vi,
        blueprints=out_items,
    )
