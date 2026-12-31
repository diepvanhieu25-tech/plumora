"""Time-Aware Redis Feature Store, Active Model Pointer & Recommendation Audit Logging."""

from __future__ import annotations

import json
import logging
import uuid
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

import redis
from sqlalchemy import select, text, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, settings
from app.db.models import RecommendationLogModel
from app.db.redis_pool import get_redis_client
from app.modules.assessment.schemas_v2 import (
    V2RecommendationResponse,
)
from app.modules.recommendation.repository import RecommendationRepository
from app.shared.contracts.dtos import (
    DomainTopologyDTO,
    UserCompetencySnapshotDTO,
    UserNodeCompetencyDTO,
)
from app.shared.contracts.ports import CompetencyReaderPort
from app.shared.contracts.se_adaptive_catalog import compute_user_cluster_telemetry
from app.shared.ebbinghaus import compute_elapsed_days, compute_retention

logger = logging.getLogger(__name__)
ACTIVE_MODEL_REDIS_KEY = "plumora:model_registry:active"
ACTIVE_MODEL_REDIS_TTL_SECONDS = 300


@lru_cache(maxsize=1)
def _load_concept_cluster_map() -> dict[str, str]:
    """Load canonical concept_slug -> cluster mapping from master_se_dag.json."""
    seed_path = REPO_ROOT / "backend" / "app" / "seed" / "master_se_dag.json"
    if not seed_path.exists():
        return {}
    try:
        raw = json.loads(seed_path.read_text(encoding="utf-8"))
        return {
            str(item["slug"]): str(item.get("cluster") or "core")
            for item in raw.get("canonical_concepts", [])
            if item.get("slug")
        }
    except (OSError, json.JSONDecodeError, KeyError, TypeError):
        return {}


def compute_live_cluster_signals_with_raw_rates(
    db: Session,
    user_id: uuid.UUID,
    topology: DomainTopologyDTO,
) -> tuple[dict[str, float], dict[str, float], dict[str, tuple[int, int]], float]:
    """Compute zero-leakage node-keyed rates, raw cluster rates (with Discovery priors), counts & fatigue."""
    default_rates = {n.concept_slug: 0.5 for n in topology.nodes}
    default_cluster_rates = {
        k: 0.5 for k in ("core", "backend", "frontend", "devops", "data_engineering", "testing_qa")
    }
    default_counts: dict[str, tuple[int, int]] = {k: (0, 0) for k in default_cluster_rates}
    if not hasattr(db, "scalars"):
        return default_rates, default_cluster_rates, default_counts, 0.0
    cluster_map = _load_concept_cluster_map()
    try:
        bind = db.get_bind() if hasattr(db, "get_bind") else None
        if bind is not None and bind.dialect.name == "postgresql":
            has_tbl = bool(
                db.execute(text("SELECT to_regclass('attempt_records') IS NOT NULL")).scalar()
            )
            if not has_tbl:
                return default_rates, default_cluster_rates, default_counts, 0.0
        ctx = db.begin_nested() if hasattr(db, "begin_nested") else None
        if ctx is not None:
            with ctx:
                cluster_rates_map, attempt_counts, fatigue = compute_user_cluster_telemetry(db, user_id)
        else:
            cluster_rates_map, attempt_counts, fatigue = compute_user_cluster_telemetry(db, user_id)
    except Exception:  # noqa: BLE001
        return default_rates, default_cluster_rates, default_counts, 0.0

    node_rates = {
        n.concept_slug: float(
            cluster_rates_map.get(
                cluster_map.get(n.concept_slug, topology.domain_slug),
                cluster_rates_map.get(topology.domain_slug, 0.5),
            )
        )
        for n in topology.nodes
    }
    return node_rates, cluster_rates_map, attempt_counts, round(fatigue, 6)


def compute_live_cluster_and_fatigue_signals(
    db: Session,
    user_id: uuid.UUID,
    topology: DomainTopologyDTO,
) -> tuple[dict[str, float], dict[str, tuple[int, int]], float]:
    """Compute zero-leakage observed cluster_pass_rate map, attempt counts & fatigue signal."""
    node_rates, _raw_map, attempt_counts, fatigue = compute_live_cluster_signals_with_raw_rates(
        db, user_id, topology
    )
    return node_rates, attempt_counts, fatigue


def _raw_comp_redis_key(user_id: uuid.UUID, domain_slug: str) -> str:
    return f"plumora:raw_comp_state:{user_id}:{domain_slug}"


def invalidate_active_model_cache() -> None:
    """Invalidate distributed Redis active model pointer across all workers."""
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        client.delete(ACTIVE_MODEL_REDIS_KEY)
    except (redis.RedisError, OSError) as exc:
        logger.warning("Failed to invalidate Redis active model key: %s", exc)


def publish_active_model_pointer(checkpoint_path: str, checkpoint_sha256: str) -> None:
    """Write active model pointer to Redis for instant cross-worker synchronization."""
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        client.set(
            ACTIVE_MODEL_REDIS_KEY,
            json.dumps(
                {
                    "checkpoint_path": checkpoint_path,
                    "checkpoint_sha256": checkpoint_sha256,
                }
            ),
            ex=ACTIVE_MODEL_REDIS_TTL_SECONDS,
        )
    except (redis.RedisError, OSError) as exc:
        logger.warning("Failed to publish active model pointer to Redis: %s", exc)


def _get_active_model_meta(db: Session) -> tuple[str, str] | None:
    """Resolve active model (checkpoint_path, checkpoint_sha256) from Redis -> fallback PostgreSQL."""
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        raw = client.get(ACTIVE_MODEL_REDIS_KEY)
        if isinstance(raw, str):
            data = json.loads(raw)
            c_path = str(data.get("checkpoint_path", "")).strip()
            c_sha = str(data.get("checkpoint_sha256", "")).strip()
            if c_path and c_sha:
                return c_path, c_sha
    except (redis.RedisError, OSError, ValueError, KeyError) as exc:
        logger.warning("Redis active model read failed, falling back to PostgreSQL: %s", exc)

    active_model = RecommendationRepository(db).get_active_model()
    if active_model is None:
        return None
    publish_active_model_pointer(
        str(active_model.checkpoint_path), str(active_model.checkpoint_sha256)
    )
    return str(active_model.checkpoint_path), str(active_model.checkpoint_sha256)


def _serialize_comp_map_for_cache(
    comp_map: dict[str, UserNodeCompetencyDTO],
    node_slugs: list[str],
) -> dict[str, dict[str, Any]]:
    payload: dict[str, dict[str, Any]] = {}
    for slug in node_slugs:
        c = comp_map.get(slug)
        if c is None:
            continue
        payload[slug] = {
            "concept_slug": c.concept_slug,
            "depth_level_norm": c.depth_level_norm,
            "peak_depth_level_norm": c.peak_depth_level_norm,
            "effective_mastery": c.effective_mastery,
            "uncertainty": c.uncertainty,
            "fail_streak": c.fail_streak,
            "hint_usage_rate": c.hint_usage_rate,
            "avg_latency_ms": c.avg_latency_ms,
            "depth_label": c.depth_label,
            "confidence": c.confidence,
            "stability_s": c.stability_s,
            "last_practiced_at": c.last_practiced_at.isoformat() if c.last_practiced_at else None,
            "playbook_completed_at": (
                c.playbook_completed_at.isoformat() if c.playbook_completed_at else None
            ),
            "code_practice_score": c.code_practice_score,
            "placement_cleared": bool(getattr(c, "placement_cleared", False)),
            "highest_verified_tier": int(getattr(c, "highest_verified_tier", 0) or 0),
            "review_snoozed_until": (
                c.review_snoozed_until.isoformat()
                if c.review_snoozed_until is not None
                else None
            ),
        }
    return payload


def _deserialize_comp_map_from_cache(
    raw_map: dict[str, Any],
    *,
    now: datetime | None = None,
) -> dict[str, UserNodeCompetencyDTO]:
    eval_now = now if now is not None else datetime.now(UTC)
    out: dict[str, UserNodeCompetencyDTO] = {}
    for slug, it in raw_map.items():
        lp_raw = it.get("last_practiced_at")
        pb_raw = it.get("playbook_completed_at")
        sn_raw = it.get("review_snoozed_until")
        depth_norm = float(it["depth_level_norm"])
        stability_s = float(it["stability_s"])
        last_practiced = datetime.fromisoformat(str(lp_raw)) if lp_raw else None
        # Recompute Ebbinghaus R(t) and effective_mastery dynamically from elapsed time on read
        if last_practiced is not None and depth_norm > 0.0:
            delta_days = compute_elapsed_days(last_practiced, now=eval_now)
            ret_now = compute_retention(delta_days, stability_s)
            eff_mastery = round(depth_norm * ret_now, 4)
        else:
            eff_mastery = float(it.get("effective_mastery", depth_norm))
        out[str(slug)] = UserNodeCompetencyDTO(
            concept_slug=str(it["concept_slug"]),
            depth_level_norm=depth_norm,
            peak_depth_level_norm=float(it["peak_depth_level_norm"]),
            effective_mastery=eff_mastery,
            uncertainty=float(it.get("uncertainty", 0.5)),
            fail_streak=int(it.get("fail_streak", 0)),
            hint_usage_rate=float(it.get("hint_usage_rate", 0.0)),
            avg_latency_ms=int(it.get("avg_latency_ms", 0)),
            depth_label=str(it["depth_label"]),
            confidence=float(it["confidence"]),
            stability_s=stability_s,
            last_practiced_at=last_practiced,
            playbook_completed_at=datetime.fromisoformat(str(pb_raw)) if pb_raw else None,
            code_practice_score=float(it.get("code_practice_score", 0.0)),
            placement_cleared=bool(it.get("placement_cleared", False)),
            highest_verified_tier=int(it.get("highest_verified_tier", 0) or 0),
            review_snoozed_until=datetime.fromisoformat(str(sn_raw)) if sn_raw else None,
        )
    return out


def _read_through_state_and_goals_v2(
    user_id: uuid.UUID,
    domain_slug: str,
    topology: DomainTopologyDTO,
    competency_port: CompetencyReaderPort,
) -> tuple[
    dict[str, UserNodeCompetencyDTO],
    list[str] | None,
    str,
    dict[str, float],
    dict[str, tuple[int, int]],
    float,
    str | None,
]:
    """Time-Aware Read-Through Feature Store preserving 14-dim telemetry, attempt counts, goal_targets & SE focus."""
    node_slugs = [n.concept_slug for n in topology.nodes]
    key = _raw_comp_redis_key(user_id, domain_slug)
    redis_client: redis.Redis | None = None

    try:
        redis_client = get_redis_client(decode_responses=True, socket_timeout=0.25)
        raw = redis_client.get(key)
        if isinstance(raw, str):
            data = json.loads(raw)
            comps_dict = data.get("competencies")
            if (
                int(data.get("graph_version", -1)) == topology.graph_version
                and "cluster_attempt_counts" in data
                and "preferred_cluster_slug" in data
                and isinstance(comps_dict, dict)
                and all(
                    isinstance(v, dict) and "highest_verified_tier" in v
                    for v in comps_dict.values()
                )
            ):
                redis_client.incr("plumora:metrics:kg_cache_hits")
                raw_goals = data.get("goal_targets")
                goal_list = [str(s) for s in raw_goals] if isinstance(raw_goals, list) and raw_goals else None
                raw_rates = data.get("cluster_pass_rates") or {}
                c_rates = {str(k): float(v) for k, v in raw_rates.items()} if isinstance(raw_rates, dict) else {}
                raw_counts = data.get("cluster_attempt_counts") or {}
                c_counts: dict[str, tuple[int, int]] = (
                    {
                        str(k): (int(v[0]), int(v[1]))
                        for k, v in raw_counts.items()
                        if isinstance(v, list) and len(v) >= 2
                    }
                    if isinstance(raw_counts, dict)
                    else {}
                )
                fatigue = float(data.get("session_fatigue_signal", 0.0))
                pref_cluster_raw = data.get("preferred_cluster_slug")
                pref_cluster = str(pref_cluster_raw) if isinstance(pref_cluster_raw, str) and pref_cluster_raw else None
                return (
                    _deserialize_comp_map_from_cache(data["competencies"], now=datetime.now(UTC)),
                    goal_list,
                    "redis_cache",
                    c_rates,
                    c_counts,
                    fatigue,
                    pref_cluster,
                )
    except (redis.RedisError, OSError, ValueError, KeyError) as exc:
        redis_client = None
        logger.warning(
            "Redis raw competency cache read unavailable for user %s/%s: %s",
            user_id,
            domain_slug,
            exc,
        )

    snapshot: UserCompetencySnapshotDTO = competency_port.get_user_competency_snapshot(user_id)
    comp_map = snapshot.by_slug()
    raw_goal_tuple = snapshot.goal_targets_by_domain.get(domain_slug)
    goal_list = [str(s) for s in raw_goal_tuple] if raw_goal_tuple else None
    c_rates = dict(getattr(snapshot, "cluster_pass_rates", {}) or {})
    c_counts = dict(getattr(snapshot, "cluster_attempt_counts", {}) or {})
    fatigue = float(getattr(snapshot, "session_fatigue_signal", 0.0) or 0.0)
    pref_raw = getattr(snapshot, "preferred_cluster_slug", None)
    pref_cluster = str(pref_raw) if isinstance(pref_raw, str) and pref_raw else None
    if redis_client is None:
        return comp_map, goal_list, "postgres_fallback", c_rates, c_counts, fatigue, pref_cluster

    try:
        redis_client.incr("plumora:metrics:kg_cache_misses")
        redis_client.set(
            key,
            json.dumps(
                {
                    "schema_version": 4,
                    "state_version": snapshot.state_version,
                    "graph_version": topology.graph_version,
                    "goal_targets": goal_list or [],
                    "cluster_pass_rates": c_rates,
                    "cluster_attempt_counts": {k: [p, t] for k, (p, t) in c_counts.items()},
                    "session_fatigue_signal": fatigue,
                    "preferred_cluster_slug": pref_cluster,
                    "competencies": _serialize_comp_map_for_cache(comp_map, node_slugs),
                }
            ),
            ex=settings.redis_state_ttl_seconds,
        )
        return comp_map, goal_list, "postgres_cache_warm", c_rates, c_counts, fatigue, pref_cluster
    except (redis.RedisError, OSError) as exc:
        logger.warning(
            "Redis raw competency cache warm failed for user %s/%s: %s",
            user_id,
            domain_slug,
            exc,
        )
        return comp_map, goal_list, "postgres_fallback", c_rates, c_counts, fatigue, pref_cluster


def _read_through_state_and_goals(
    user_id: uuid.UUID,
    domain_slug: str,
    topology: DomainTopologyDTO,
    competency_port: CompetencyReaderPort,
) -> tuple[dict[str, UserNodeCompetencyDTO], list[str] | None, str]:
    """Backward-compatible 3-tuple wrapper."""
    comp_map, goal_list, state_source, _, _, _, _ = _read_through_state_and_goals_v2(
        user_id, domain_slug, topology, competency_port
    )
    return comp_map, goal_list, state_source


def _read_through_raw_competencies(
    user_id: uuid.UUID,
    domain_slug: str,
    topology: DomainTopologyDTO,
    competency_port: CompetencyReaderPort,
) -> tuple[dict[str, UserNodeCompetencyDTO], str]:
    """Backward-compatible wrapper returning (comp_map, state_source)."""
    comp_map, _, state_source = _read_through_state_and_goals(
        user_id, domain_slug, topology, competency_port
    )
    return comp_map, state_source



def _record_recommendation_log_safe(
    db: Session,
    user_id: uuid.UUID,
    resp: V2RecommendationResponse,
    *,
    state_version: int = 1,
    graph_version: int = 1,
    predicted_value_v: float = 0.0,
    unmasked_valid: bool = True,
    behavior_prob: float = 1.0,
) -> None:
    """Persist v2/v5 audit row into rec_ai_svc.recommendation_logs with F5 deduplication."""
    if not hasattr(db, "add") or not hasattr(db, "commit"):
        return
    try:
        bind = db.get_bind()
        if bind is not None and bind.dialect.name == "postgresql":
            has_tbl = bool(
                db.execute(text("SELECT to_regclass('recommendation_logs') IS NOT NULL")).scalar()
            )
            if not has_tbl:
                return
        act = resp.recommended_action
        slug_val = act.concept_slug if act is not None else None
        mode_val = act.learning_mode if act is not None else None
        existing = db.scalars(
            select(RecommendationLogModel)
            .where(
                RecommendationLogModel.user_id == user_id,
                RecommendationLogModel.domain_slug == resp.domain_slug,
                RecommendationLogModel.state_version == state_version,
                RecommendationLogModel.outcome_status == "pending",
            )
            .order_by(RecommendationLogModel.created_at.desc())
            .limit(1)
        ).first()
        if (
            existing is not None
            and existing.recommended_concept_slug == slug_val
            and existing.recommended_mode == mode_val
        ):
            return
        # AC-V11.9-ADHERENCE-02: Supersede older pending recommendations for the same (user, domain)
        # so subsequent sequential learning steps never resurrect stale pending logs as false overrides.
        db.execute(
            update(RecommendationLogModel)
            .where(
                RecommendationLogModel.user_id == user_id,
                RecommendationLogModel.domain_slug == resp.domain_slug,
                RecommendationLogModel.outcome_status == "pending",
            )
            .values(outcome_status="superseded", resolved_at=datetime.now(UTC))
        )
        db.add(
            RecommendationLogModel(
                id=uuid.uuid4(),
                user_id=user_id,
                domain_slug=resp.domain_slug,
                recommended_concept_slug=slug_val,
                recommended_mode=mode_val,
                state_version=state_version,
                graph_version=graph_version,
                policy_source=resp.policy_source,
                state_source=resp.state_source,
                guardrail_applied=resp.guardrail_applied,
                unmasked_valid=unmasked_valid,
                predicted_value_v=round(float(predicted_value_v), 4),
                behavior_prob=round(max(1e-6, min(1.0, float(behavior_prob))), 6),
                outcome_status="pending",
                checkpoint_sha256=resp.checkpoint_sha256 or None,
            )
        )
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        logger.warning("Failed to record v2 recommendation log for user %s: %s", user_id, exc)


