"""Admin Pilot Study (N=5-10 Real Users): Learner Directory, Cohort Separation & CSV/JSON Export (D-45)."""

from __future__ import annotations

import csv
import io
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models import (
    AttemptRecordModel,
    RecommendationLogModel,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.modules.auth.security import create_internal_service_token


def _fetch_users_safe(db: Session) -> list[dict[str, Any]]:
    """Load user profiles from auth_svc.users directly or via internal HTTP when schema-isolated."""
    try:
        rows = db.scalars(select(UserModel).order_by(UserModel.created_at.desc()).limit(500)).all()
        return [
            {
                "id": str(u.id),
                "username": u.username,
                "display_name": u.display_name,
                "role": u.role,
                "cohort_type": u.cohort_type,
                "is_active": u.is_active,
                "created_at": u.created_at.isoformat(),
            }
            for u in rows
        ]
    except SQLAlchemyError:
        db.rollback()

    auth_url = os.environ.get("AUTH_SERVICE_URL", "").strip()
    url = f"{auth_url.rstrip('/')}/api/v1/auth/internal/users" if auth_url else ""
    if not auth_url or not url.startswith(("http://", "https://")):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error_code": "UPSTREAM_AUTH_UNAVAILABLE",
                "message": "Không thể kết nối user-auth-service để tải danh sách học viên Pilot.",
            },
        )
    req = urllib.request.Request(  # noqa: S310
        url,
        headers={"X-Service-Token": create_internal_service_token("recommendation-ai-service")},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=3.0) as resp:  # noqa: S310
            data = json.loads(resp.read().decode("utf-8"))
            return list(data.get("users", []))
    except (urllib.error.URLError, OSError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error_code": "UPSTREAM_AUTH_UNAVAILABLE",
                "message": "Không thể kết nối user-auth-service để tải danh sách học viên Pilot.",
            },
        ) from exc


def _load_competencies_and_attempts_safe(
    db: Session,
    *,
    user_ids: list[str] | None = None,
) -> tuple[
    dict[str, list[dict[str, Any]]],
    dict[str, list[dict[str, Any]]],
    dict[str, list[str]],
    dict[str, str | None],
]:
    """Best-effort load of learner competencies, attempts & learning paths across schema isolation."""
    comp_by_user: dict[str, list[dict[str, Any]]] = {}
    attempts_by_user: dict[str, list[dict[str, Any]]] = {}
    goals_by_user: dict[str, list[str]] = {}
    active_goal_by_user: dict[str, str | None] = {}
    parsed_uuids: list[uuid.UUID] = []
    for raw_uid in user_ids or []:
        try:
            parsed_uuids.append(uuid.UUID(str(raw_uid)))
        except ValueError:
            continue
    if user_ids and not parsed_uuids:
        return comp_by_user, attempts_by_user, goals_by_user, active_goal_by_user
    try:
        comp_stmt = select(UserNodeCompetencyModel)
        att_stmt = select(AttemptRecordModel).order_by(desc(AttemptRecordModel.created_at))
        path_stmt = select(UserLearningPathModel).order_by(desc(UserLearningPathModel.updated_at))
        if parsed_uuids:
            comp_stmt = comp_stmt.where(UserNodeCompetencyModel.user_id.in_(parsed_uuids))
            att_stmt = att_stmt.where(AttemptRecordModel.user_id.in_(parsed_uuids))
            path_stmt = path_stmt.where(UserLearningPathModel.user_id.in_(parsed_uuids))

        comps = db.scalars(comp_stmt.limit(5000)).all()
        for c in comps:
            comp_by_user.setdefault(str(c.user_id), []).append(
                {
                    "concept_slug": c.concept_slug,
                    "depth_level_norm": float(c.depth_level_norm),
                    "highest_verified_tier": int(getattr(c, "highest_verified_tier", 0) or 0),
                    "code_practice_score": float(c.code_practice_score),
                    "fail_streak": int(c.fail_streak),
                }
            )
        atts = db.scalars(att_stmt.limit(5000)).all()
        for a in atts:
            attempts_by_user.setdefault(str(a.user_id), []).append(
                {
                    "concept_slug": a.concept_slug,
                    "attempt_type": a.attempt_type,
                    "is_correct": bool(a.passed),
                    "zpd_self_report": a.zpd_feedback,
                    "latency_ms": a.latency_ms,
                    "created_at": a.created_at.isoformat(),
                }
            )
        paths = db.scalars(path_stmt.limit(2000)).all()
        for p in paths:
            uid_s = str(p.user_id)
            if not p.goal_blueprint_slug:
                continue
            goals = goals_by_user.setdefault(uid_s, [])
            if p.status == "active" and active_goal_by_user.get(uid_s) is None:
                active_goal_by_user[uid_s] = p.goal_blueprint_slug
                goals.insert(0, p.goal_blueprint_slug)
            else:
                goals.append(p.goal_blueprint_slug)
    except SQLAlchemyError as exc:
        db.rollback()
        assess_url = os.environ.get("ASSESSMENT_SERVICE_URL", "").strip()
        qs = (
            f"?{urllib.parse.urlencode({'user_ids': ','.join(str(u) for u in parsed_uuids)})}"
            if parsed_uuids
            else ""
        )
        url = f"{assess_url.rstrip('/')}/api/v2/internal/pilot-metrics{qs}" if assess_url else ""
        if not assess_url or not url.startswith(("http://", "https://")):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "error_code": "UPSTREAM_ASSESSMENT_UNAVAILABLE",
                    "message": "Không thể kết nối assessment-grader-service để tổng hợp tiến độ học viên Pilot.",
                },
            ) from exc
        req = urllib.request.Request(  # noqa: S310
            url,
            headers={
                "X-Service-Token": create_internal_service_token("recommendation-ai-service")
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=3.0) as resp:  # noqa: S310
                data = json.loads(resp.read().decode("utf-8"))
                return (
                    dict(data.get("comp_by_user", {})),
                    dict(data.get("attempts_by_user", {})),
                    dict(data.get("goals_by_user", {})),
                    dict(data.get("active_goal_by_user", {})),
                )
        except (urllib.error.URLError, OSError, json.JSONDecodeError) as net_exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "error_code": "UPSTREAM_ASSESSMENT_UNAVAILABLE",
                    "message": "Không thể kết nối assessment-grader-service để tổng hợp tiến độ học viên Pilot.",
                },
            ) from net_exc
    return comp_by_user, attempts_by_user, goals_by_user, active_goal_by_user


def list_admin_learners(
    db: Session,
    *,
    cohort_type: str | None = None,
) -> dict[str, Any]:
    """List learner accounts with cohort_type separation (pilot vs demo vs standard) and progress metrics."""
    users = _fetch_users_safe(db)
    target_users = [
        u
        for u in users
        if u.get("role") == "learner" and (not cohort_type or u.get("cohort_type") == cohort_type)
    ]
    comp_by_user, attempts_by_user, goals_by_user, active_goal_by_user = (
        _load_competencies_and_attempts_safe(
            db,
            user_ids=[str(u["id"]) for u in target_users],
        )
    )

    rec_stmt = select(RecommendationLogModel).order_by(desc(RecommendationLogModel.created_at))
    target_uuids: list[uuid.UUID] = []
    for u in target_users:
        try:
            target_uuids.append(uuid.UUID(str(u["id"])))
        except ValueError:
            continue
    if target_uuids:
        rec_stmt = rec_stmt.where(RecommendationLogModel.user_id.in_(target_uuids))
    rec_rows = db.scalars(rec_stmt.limit(5000)).all()
    rec_by_user: dict[str, list[RecommendationLogModel]] = {}
    for r in rec_rows:
        rec_by_user.setdefault(str(r.user_id), []).append(r)

    learners: list[dict[str, Any]] = []
    for u in target_users:
        uid = str(u["id"])
        comps = comp_by_user.get(uid, [])
        atts = attempts_by_user.get(uid, [])
        recs = rec_by_user.get(uid, [])
        avg_mastery = (
            round(sum(c["depth_level_norm"] for c in comps) / len(comps), 4) if comps else 0.0
        )
        proficient_count = sum(
            1
            for c in comps
            if c["depth_level_norm"] >= 1.0
            or (c["depth_level_norm"] >= 0.75 and int(c.get("highest_verified_tier", 0) or 0) >= 5)
        )
        mastered_count = sum(1 for c in comps if c["depth_level_norm"] >= 1.0)
        zpd_counts = {"just_right": 0, "too_hard": 0, "too_easy": 0}
        for a in atts:
            rep = a.get("zpd_self_report")
            if rep in zpd_counts:
                zpd_counts[rep] += 1

        learners.append(
            {
                "id": uid,
                "username": u["username"],
                "display_name": u["display_name"],
                "cohort_type": u["cohort_type"],
                "is_active": u["is_active"],
                "active_goal_blueprint": active_goal_by_user.get(uid),
                "goal_blueprints": list(dict.fromkeys(goals_by_user.get(uid, []))),
                "concepts_touched": len(comps),
                "concepts_proficient": proficient_count,
                "concepts_mastered": mastered_count,
                "avg_mastery": avg_mastery,
                "attempts_count": len(atts),
                "rl_decisions_count": len(recs),
                "zpd_feedback": zpd_counts,
                "created_at": u["created_at"],
            }
        )

    return {
        "total": len(learners),
        "cohort_filter": cohort_type,
        "learners": learners,
    }


def get_admin_pilot_summary(db: Session) -> dict[str, Any]:
    """Aggregate clean Pilot Study report strictly separating cohort_type='pilot' from 'demo'."""
    all_learners = list_admin_learners(db)["learners"]
    pilot_learners = [x for x in all_learners if x["cohort_type"] == "pilot"]
    demo_count = sum(1 for x in all_learners if x["cohort_type"] == "demo")
    qa_internal_count = sum(1 for x in all_learners if x["cohort_type"] == "qa_internal")
    standard_count = sum(1 for x in all_learners if x["cohort_type"] == "standard")

    total_zpd = {"just_right": 0, "too_hard": 0, "too_easy": 0}
    for p in pilot_learners:
        for k in total_zpd:
            total_zpd[k] += int(p["zpd_feedback"][k])

    avg_pilot_mastery = (
        round(sum(p["avg_mastery"] for p in pilot_learners) / len(pilot_learners), 4)
        if pilot_learners
        else 0.0
    )
    total_pilot_decisions = sum(int(p["rl_decisions_count"]) for p in pilot_learners)
    total_pilot_attempts = sum(int(p["attempts_count"]) for p in pilot_learners)

    return {
        "pilot_users_count": len(pilot_learners),
        "demo_users_excluded": demo_count,
        "qa_internal_users_excluded": qa_internal_count,
        "standard_users_count": standard_count,
        "avg_pilot_mastery": avg_pilot_mastery,
        "total_pilot_attempts": total_pilot_attempts,
        "total_pilot_rl_decisions": total_pilot_decisions,
        "pilot_zpd_feedback": total_zpd,
        "case_studies": pilot_learners,
    }


def _sanitize_csv_cell(val: Any) -> Any:
    """Neutralize CSV formula injection (CWE-1236) for spreadsheet clients."""
    if isinstance(val, str) and val and val[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{val}"
    return val


def export_admin_pilot_csv(db: Session) -> str:
    """Export real Pilot Study participants (cohort_type='pilot') as UTF-8 CSV for thesis chapter."""
    summary = get_admin_pilot_summary(db)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "user_id",
            "username",
            "display_name",
            "cohort_type",
            "active_goal_blueprint",
            "goal_blueprints",
            "concepts_touched",
            "concepts_proficient",
            "concepts_mastered",
            "avg_mastery",
            "attempts_count",
            "rl_decisions_count",
            "zpd_just_right",
            "zpd_too_hard",
            "zpd_too_easy",
            "created_at",
        ]
    )
    for row in summary["case_studies"]:
        writer.writerow(
            [
                _sanitize_csv_cell(row["id"]),
                _sanitize_csv_cell(row["username"]),
                _sanitize_csv_cell(row["display_name"]),
                _sanitize_csv_cell(row["cohort_type"]),
                _sanitize_csv_cell(row.get("active_goal_blueprint") or ""),
                _sanitize_csv_cell("|".join(row["goal_blueprints"])),
                row["concepts_touched"],
                row.get("concepts_proficient", 0),
                row["concepts_mastered"],
                row["avg_mastery"],
                row["attempts_count"],
                row["rl_decisions_count"],
                row["zpd_feedback"]["just_right"],
                row["zpd_feedback"]["too_hard"],
                row["zpd_feedback"]["too_easy"],
                _sanitize_csv_cell(row["created_at"]),
            ]
        )
    return buf.getvalue()
