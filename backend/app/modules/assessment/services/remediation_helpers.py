"""Cumulative rubric grading & Targeted Remediation helpers for 5-Depth Probing (v10.7)."""

from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import AssessmentSessionModel, UserNodeCompetencyModel
from app.modules.assessment.depth_state_machine import (
    PASS_THRESHOLD,
    depth_label_for_norm,
    map_depth_to_competency,
)
from app.modules.assessment.graders_registry import StepGradeOutput
from app.shared.contracts.dtos import ConceptBundleDTO, DepthQuestionDTO
from app.shared.contracts.ports import ContentCatalogPort
from app.shared.ebbinghaus import compute_elapsed_days, compute_retention

_HEADING_RE = re.compile(r"^(?:#{2,3})\s+(.+?)\s*$", re.MULTILINE)


def merge_cumulative_rubric_grade(
    q: DepthQuestionDTO,
    grade_out: StepGradeOutput,
    sess_state: dict[str, Any],
) -> tuple[StepGradeOutput, dict[str, dict[str, Any]]]:
    """Preserve highest passed rubric criterion scores across retry attempts in a session.

    When a learner passes criterion C1 (1.0) on Attempt 1 and criterion C2 (1.0) on Attempt 2
    of the same rubric question, cumulative scoring retains best(C1)=1.0 + best(C2)=1.0 so
    partial progress is not discarded.
    """
    existing_map: dict[str, dict[str, Any]] = {
        str(qid): dict(cmap)
        for qid, cmap in (sess_state.get("passed_criteria_by_q") or {}).items()
        if isinstance(cmap, dict)
    }
    if q.task_type == "mcq" or not grade_out.criteria_results:
        return grade_out, existing_map

    q_key = str(q.id)
    prev_for_q: dict[str, Any] = dict(existing_map.get(q_key, {}))
    merged_results: list[dict[str, Any]] = []
    preserved_names: list[str] = []
    total_weight = 0.0
    weighted_sum = 0.0

    for item in grade_out.criteria_results:
        entry = dict(item)
        name = str(entry.get("name", "")).strip()
        weight = float(entry.get("weight", 0.0) or 0.0)
        cur_score = float(entry.get("score", 0.0) or 0.0)
        prev_entry = prev_for_q.get(name)
        prev_score = float(prev_entry.get("score", 0.0) or 0.0) if isinstance(prev_entry, dict) else 0.0

        best_score = max(prev_score, cur_score)
        was_preserved = prev_score > cur_score and prev_score >= 0.5
        if was_preserved:
            entry["score"] = best_score
            entry["preserved_from_prior"] = True
            if best_score >= 1.0:
                entry["missing_keywords"] = []
            preserved_names.append(name)

        prev_for_q[name] = {
            "score": round(best_score, 4),
            "weight": round(weight, 4),
            "preserved_from_prior": was_preserved,
        }
        total_weight += weight
        weighted_sum += weight * float(entry.get("score", best_score) or 0.0)
        merged_results.append(entry)

    updated_map = {**existing_map, q_key: prev_for_q}
    if not preserved_names or total_weight <= 1e-6:
        return (
            StepGradeOutput(
                step_score=grade_out.step_score,
                step_passed=grade_out.step_passed,
                grader_source=grade_out.grader_source,
                rubric_score=grade_out.rubric_score,
                tutor_summary=grade_out.tutor_summary,
                criteria_results=merged_results,
            ),
            updated_map,
        )

    cumulative_score = round(min(1.0, weighted_sum / total_weight), 4)
    final_score = max(float(grade_out.step_score), cumulative_score)
    final_passed = final_score >= PASS_THRESHOLD
    prefix = f"[Bảo lưu tiêu chí đã đạt từ lượt trước: {', '.join(preserved_names)}] "
    summary = f"{prefix}{grade_out.tutor_summary or ''}".strip()
    return (
        StepGradeOutput(
            step_score=final_score,
            step_passed=final_passed,
            grader_source=grade_out.grader_source,
            rubric_score=final_score,
            tutor_summary=summary,
            criteria_results=merged_results,
        ),
        updated_map,
    )


def _extract_playbook_sections(lesson_markdown: str | None, weak_terms: list[str]) -> list[str]:
    headings = [m.group(1).strip() for m in _HEADING_RE.finditer(lesson_markdown or "") if m.group(1).strip()]
    if not headings:
        return ["Cơ chế cốt lõi trong Playbook", "Ví dụ thực tế & lỗi thường gặp"]
    lowered_terms = [t.lower() for t in weak_terms if len(t) >= 3]
    matched: list[str] = []
    for h in headings:
        h_low = h.lower()
        if any(term in h_low for term in lowered_terms):
            matched.append(h)
    return (matched or headings)[:3]


def build_remediation_plan(
    db: Session,
    *,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    failed_tier: int,
    highest_passed_tier: int,
    bundle: ConceptBundleDTO | None,
    grade_out: StepGradeOutput,
    catalog: ContentCatalogPort,
) -> dict[str, Any]:
    """Build actionable targeted remediation when 5-Depth Probing stops at ceiling_reached."""
    node = bundle.node if bundle is not None else None
    concept_title = node.title if node is not None else concept_slug

    weak_criteria: list[dict[str, Any]] = []
    weak_terms: list[str] = []
    for cr in grade_out.criteria_results or []:
        score = float(cr.get("score", 0.0) or 0.0)
        if score < 1.0:
            name = str(cr.get("name", "")).strip()
            hint = str(cr.get("socratic_hint", "")).strip()
            missing_kw = [str(k) for k in (cr.get("missing_keywords") or [])]
            weak_criteria.append(
                {
                    "name": name,
                    "score": round(score, 2),
                    "socratic_hint": hint or None,
                    "missing_keywords": missing_kw[:4],
                }
            )
            if name:
                weak_terms.extend(re.findall(r"[\w]{3,}", name))
            weak_terms.extend(missing_kw)

    sections = _extract_playbook_sections(node.lesson_markdown if node is not None else None, weak_terms)

    weak_prereqs: list[dict[str, Any]] = []
    prereqs = list(node.prerequisites) if node is not None else []
    if prereqs:
        topo = catalog.get_domain_topology(domain_slug)
        title_map = {n.concept_slug: n.title for n in topo.nodes} if topo is not None else {}
        prereq_rows = db.scalars(
            select(UserNodeCompetencyModel).where(
                UserNodeCompetencyModel.user_id == user_id,
                UserNodeCompetencyModel.concept_slug.in_(prereqs),
            )
        ).all()
        comp_by_slug = {r.concept_slug: r for r in prereq_rows}
        now = datetime.now(UTC)
        for p_slug in prereqs:
            pc = comp_by_slug.get(p_slug)
            p_depth = float(pc.depth_level_norm) if pc is not None else 0.0
            p_ret = (
                compute_retention(compute_elapsed_days(pc.last_practiced_at, 0.0, now), pc.stability_s)
                if pc is not None and pc.last_practiced_at is not None and p_depth >= 0.25
                else 1.0
            )
            if p_depth < 0.75 or p_ret < 0.70:
                weak_prereqs.append(
                    {
                        "concept_slug": p_slug,
                        "title": title_map.get(p_slug, p_slug),
                        "depth_level_norm": round(p_depth, 4),
                        "retention_ebbinghaus": round(p_ret, 4),
                        "playbook_href": f"/domains/{domain_slug}/concepts/{p_slug}/playbook",
                    }
                )

    repeat_count = int(
        db.scalar(
            select(func.count(AssessmentSessionModel.id)).where(
                AssessmentSessionModel.user_id == user_id,
                AssessmentSessionModel.concept_slug == concept_slug,
                AssessmentSessionModel.session_mode == "depth_probe",
                AssessmentSessionModel.status == "ceiling_reached",
            )
        )
        or 0
    )

    if repeat_count >= 2:
        from app.modules.assessment.services.notifications import emit_user_notification

        emit_user_notification(
            db,
            user_id=user_id,
            category="remediation",
            severity="warning",
            title=f"Cần ôn lại nền tảng cho {concept_title}",
            body=(
                f"Bạn đã dừng {repeat_count} lượt ở Tầng {failed_tier} ({concept_title}). "
                f"Hãy xem lại mục {', '.join(sections[:2])} trong Playbook trước khi thử lại."
            ),
            action_url=f"/domains/{domain_slug}/concepts/{concept_slug}/playbook",
            dedupe_key=f"remediation:{concept_slug}",
            cooldown_hours=12,
        )

    resume_tier = min(5, max(1, highest_passed_tier + 1)) if highest_passed_tier > 0 else 1
    return {
        "reason_vi": (
            f"Bạn chưa vượt qua Tầng {failed_tier} sau 3 lần thử. "
            f"Hệ thống đã lưu tiến độ tới Tầng {highest_passed_tier} để bạn ôn tập trọng tâm trước khi quay lại."
        ),
        "failed_tier": failed_tier,
        "highest_passed_tier": highest_passed_tier,
        "weak_criteria": weak_criteria,
        "recommended_playbook_sections": sections,
        "weak_prerequisites": weak_prereqs,
        "repeat_ceiling_count": repeat_count,
        "primary_cta": {
            "label": "Ôn lại Playbook",
            "href": f"/domains/{domain_slug}/concepts/{concept_slug}/playbook",
        },
        "secondary_cta": {
            "label": f"Làm lại từ Tầng {resume_tier}",
            "next_tier": resume_tier,
        },
    }


def close_active_depth_sessions(
    db: Session,
    active_sessions: list[AssessmentSessionModel],
) -> bool:
    """Close active depth sessions cleanly (marking practice retakes as practice_ended); return paused practice flag."""
    has_paused_practice = any(
        int(s.steps_completed) > 0 and bool((s.state_json or {}).get("is_practice_retake"))
        for s in active_sessions
    )
    if active_sessions:
        now = datetime.now(UTC)
        for s in active_sessions:
            s_state = dict(s.state_json or {})
            if s_state.get("is_practice_retake"):
                s.status = "practice_ended"
            else:
                s.status = "abandoned" if s.steps_completed == 0 else "ceiling_reached"
            s.updated_at = now
        db.commit()
    return has_paused_practice


def apply_abandon_session_transition(
    db: Session,
    *,
    session: AssessmentSessionModel,
    comp: UserNodeCompetencyModel,
    concept_slug: str,
    catalog: ContentCatalogPort,
) -> None:
    """Transition an abandoned depth/review session (never marking practice retakes as ceiling_reached)."""
    is_retake = bool((session.state_json or {}).get("is_practice_retake")) or (
        session.session_mode == "depth_probe"
        and float(comp.depth_level_norm) >= 0.75
        and int(getattr(comp, "highest_verified_tier", 0) or 0) >= 5
    )
    if is_retake:
        session.status = "practice_ended"
        return
    bundle = catalog.get_concept_bundle(concept_slug)
    has_code = bundle is not None and bundle.code_challenge is not None
    mapped = map_depth_to_competency(
        highest_passed_tier=session.highest_passed_tier,
        passed_code_sandbox=comp.code_practice_score >= 1.0,
        rubric_score=None,
        abandoned=True,
        steps_completed=session.steps_completed,
        existing_depth=comp.depth_level_norm,
        has_code_challenge=has_code,
    )
    if mapped.depth_label == "insufficient_evidence":
        session.status = "insufficient_evidence"
        return
    session.status = "ceiling_reached"
    new_depth = max(comp.peak_depth_level_norm, mapped.depth_level_norm)
    comp.depth_level_norm = new_depth
    comp.peak_depth_level_norm = new_depth
    comp.depth_label = depth_label_for_norm(new_depth)
    comp.confidence = max(comp.confidence, mapped.confidence)
    comp.updated_at = datetime.now(UTC)
