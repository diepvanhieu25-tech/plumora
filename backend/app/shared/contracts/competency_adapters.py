"""Monolith SQL and Microservice HTTP Adapters for CompetencyReaderPort."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import desc, func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.models import (
    AssessmentSessionModel,
    AttemptRecordModel,
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
)
from app.shared.contracts.dtos import UserCompetencySnapshotDTO, UserNodeCompetencyDTO
from app.shared.contracts.se_adaptive_catalog import compute_user_cluster_telemetry
from app.shared.events.internal_client import fetch_user_competencies_payload_internal


class SqlCompetencyReaderAdapter:
    """In-process SQLAlchemy adapter for CompetencyReaderPort (Monolith & assessment-grader-service)."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def get_user_competency_snapshot(self, user_id: uuid.UUID) -> UserCompetencySnapshotDTO:
        rows = self._db.scalars(
            select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id)
        ).all()
        completed_placements = tuple(
            self._db.scalars(
                select(AssessmentSessionModel.domain_slug)
                .distinct()
                .where(
                    AssessmentSessionModel.user_id == user_id,
                    AssessmentSessionModel.session_mode == "placement",
                    AssessmentSessionModel.status.in_(["completed", "skipped"]),
                )
                .limit(100)
            ).all()
        )
        attempt_cnt = int(
            self._db.scalar(
                select(func.count())
                .select_from(AttemptRecordModel)
                .where(AttemptRecordModel.user_id == user_id)
            )
            or 0
        )
        max_updated_us = max(
            (int(r.updated_at.timestamp() * 1_000_000) for r in rows if r.updated_at is not None),
            default=0,
        )
        base_ver = 1 + len(rows) + attempt_cnt + max_updated_us
        bind = self._db.get_bind()
        is_pg = bind is not None and bind.dialect.name == "postgresql"

        has_users_tbl = True
        if is_pg:
            has_users_tbl = bool(
                self._db.execute(text("SELECT to_regclass('users') IS NOT NULL")).scalar()
            )
        if has_users_tbl:
            try:
                with self._db.begin_nested():
                    user_row = self._db.get(UserModel, user_id)
                    state_version = (
                        max(base_ver, int(user_row.state_version))
                        if user_row is not None
                        else base_ver
                    )
            except SQLAlchemyError:
                state_version = base_ver
        else:
            state_version = base_ver

        merged: dict[str, UserNodeCompetencyDTO] = {
            r.concept_slug: UserNodeCompetencyDTO(
                concept_slug=r.concept_slug,
                depth_level_norm=float(r.depth_level_norm),
                peak_depth_level_norm=float(r.peak_depth_level_norm),
                effective_mastery=float(r.effective_mastery),
                uncertainty=float(r.uncertainty),
                fail_streak=int(r.fail_streak),
                hint_usage_rate=float(r.hint_usage_rate),
                avg_latency_ms=int(r.avg_latency_ms),
                depth_label=r.depth_label,
                confidence=float(r.confidence),
                stability_s=float(r.stability_s),
                last_practiced_at=r.last_practiced_at,
                playbook_completed_at=r.playbook_completed_at,
                code_practice_score=float(r.code_practice_score),
                placement_cleared=bool(getattr(r, "placement_cleared", False)),
                highest_verified_tier=int(getattr(r, "highest_verified_tier", 0) or 0),
                review_snoozed_until=getattr(r, "review_snoozed_until", None),
            )
            for r in rows
        }

        active_goal_dom: str | None = None
        active_goal_mode = "focused_domain"
        active_preferred_cluster: str | None = None
        goal_targets: dict[str, tuple[str, ...]] = {}
        try:
            with self._db.begin_nested():
                lp_rows = self._db.scalars(
                    select(UserLearningPathModel)
                    .where(UserLearningPathModel.user_id == user_id)
                    .order_by(desc(UserLearningPathModel.updated_at))
                ).all()
                for lp in lp_rows:
                    if lp.status == "active" and active_goal_dom is None:
                        active_goal_dom = lp.domain_slug
                        active_preferred_cluster = getattr(lp, "preferred_cluster_slug", None)
                        lp_mode = getattr(lp, "path_mode", None)
                        if lp_mode in ("se_adaptive", "focused_domain"):
                            active_goal_mode = str(lp_mode)
                        elif lp.goal_blueprint_slug == "fresher-se-core":
                            active_goal_mode = "se_adaptive"
                    if lp.goal_type == "target_concept" and lp.target_concept_slugs_json:
                        goal_targets[lp.domain_slug] = tuple(str(s) for s in lp.target_concept_slugs_json)
        except SQLAlchemyError:
            pass

        c_rates, c_counts, fatigue = compute_user_cluster_telemetry(self._db, user_id)
        return UserCompetencySnapshotDTO(
            user_id=user_id,
            state_version=state_version,
            completed_placement_domains=completed_placements,
            competencies=tuple(merged.values()),
            active_goal_domain_slug=active_goal_dom,
            active_goal_path_mode=active_goal_mode,
            preferred_cluster_slug=active_preferred_cluster,
            goal_targets_by_domain=goal_targets,
            cluster_pass_rates=c_rates,
            cluster_attempt_counts=c_counts,
            session_fatigue_signal=fatigue,
        )


class HttpCompetencyReaderAdapter:
    """Microservice adapter calling assessment-grader-service internal API."""

    def get_user_competency_snapshot(self, user_id: uuid.UUID) -> UserCompetencySnapshotDTO:
        payload = fetch_user_competencies_payload_internal(user_id)
        if payload is None:
            return UserCompetencySnapshotDTO(user_id=user_id, state_version=1)
        comp_dtos = tuple(
            UserNodeCompetencyDTO(
                concept_slug=str(it["concept_slug"]),
                depth_level_norm=float(it["depth_level_norm"]),
                peak_depth_level_norm=float(it["peak_depth_level_norm"]),
                effective_mastery=float(it.get("effective_mastery", it["depth_level_norm"])),
                uncertainty=float(it.get("uncertainty", 0.5)),
                fail_streak=int(it.get("fail_streak", 0)),
                hint_usage_rate=float(it.get("hint_usage_rate", 0.0)),
                avg_latency_ms=int(it.get("avg_latency_ms", 0)),
                depth_label=str(it["depth_label"]),
                confidence=float(it["confidence"]),
                stability_s=float(it["stability_s"]),
                last_practiced_at=(
                    datetime.fromisoformat(str(it["last_practiced_at"]))
                    if it.get("last_practiced_at")
                    else None
                ),
                playbook_completed_at=(
                    datetime.fromisoformat(str(it["playbook_completed_at"]))
                    if it.get("playbook_completed_at")
                    else None
                ),
                code_practice_score=float(it.get("code_practice_score", 0.0)),
                placement_cleared=bool(it.get("placement_cleared", False)),
                highest_verified_tier=int(it.get("highest_verified_tier", 0) or 0),
                review_snoozed_until=(
                    datetime.fromisoformat(str(it["review_snoozed_until"]))
                    if it.get("review_snoozed_until")
                    else None
                ),
            )
            for it in payload.get("competencies", [])
        )
        raw_targets = payload.get("goal_targets_by_domain") or {}
        goal_targets = {
            str(k): tuple(str(s) for s in v)
            for k, v in raw_targets.items()
            if isinstance(v, list)
        }
        raw_rates = payload.get("cluster_pass_rates") or {}
        c_rates = {str(k): float(v) for k, v in raw_rates.items()} if isinstance(raw_rates, dict) else {}
        raw_counts = payload.get("cluster_attempt_counts") or {}
        c_counts: dict[str, tuple[int, int]] = {}
        if isinstance(raw_counts, dict):
            for k, v in raw_counts.items():
                if isinstance(v, (list, tuple)) and len(v) >= 2:
                    c_counts[str(k)] = (int(v[0]), int(v[1]))
        return UserCompetencySnapshotDTO(
            user_id=user_id,
            state_version=int(payload.get("state_version", 1)),
            completed_placement_domains=tuple(str(d) for d in payload.get("completed_placement_domains", [])),
            competencies=comp_dtos,
            active_goal_domain_slug=(
                str(payload["active_goal_domain_slug"])
                if payload.get("active_goal_domain_slug")
                else None
            ),
            active_goal_path_mode=str(payload.get("active_goal_path_mode") or "focused_domain"),
            preferred_cluster_slug=(
                str(payload["preferred_cluster_slug"])
                if payload.get("preferred_cluster_slug")
                else None
            ),
            goal_targets_by_domain=goal_targets,
            cluster_pass_rates=c_rates,
            cluster_attempt_counts=c_counts,
            session_fatigue_signal=float(payload.get("session_fatigue_signal", 0.0)),
        )
