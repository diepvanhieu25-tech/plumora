"""FastAPI router for /api/v2/admin/* (SCR-18..SCR-22, PL3-ROLE-01, INV-ONLINE-RL-01, D-45, D-47)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import JSONResponse

from app.db.models import DbSession, UserModel
from app.modules.auth.rbac import require_roles
from app.modules.recommendation.admin_schemas import (
    MicroBatchTrainRequest,
    ModelActionRequest,
    OnlineRlStatusResponse,
    PolicyInspectRequest,
    PolicySanityCheckRequest,
)
from app.modules.recommendation.admin_service import (
    activate_candidate_model,
    cleanup_blocked_models,
    delete_candidate_model,
    export_admin_pilot_csv,
    get_admin_llm_monitor,
    get_admin_pilot_summary,
    get_admin_rl_analytics_v5,
    get_online_rl_buffer_summary,
    get_online_rl_status,
    get_streams_dlq_entries,
    get_system_health_status,
    inspect_policy_for_admin,
    list_admin_learners,
    ping_admin_llm_gateway,
    rollback_active_model,
    run_micro_batch_online_rl,
    run_policy_sanity_checks,
    trigger_manual_outbox_relay,
)

AdminUser = Annotated[UserModel, Depends(require_roles("admin"))]
router = APIRouter(prefix="/api/v2/admin", tags=["admin_v2"])


@router.get("/rl-analytics")
def get_admin_rl_analytics_route(
    _user: AdminUser,
    db: DbSession,
    domain_slug: Annotated[str | None, Query()] = None,
    user_id: Annotated[uuid.UUID | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> dict[str, Any]:
    """Get 4-layer scientific RL Observability metrics & recent decisions (admin only)."""
    return get_admin_rl_analytics_v5(db, domain_slug=domain_slug, user_id=user_id, limit=limit)


@router.post("/policy-inspector/sanity-checks")
def post_admin_policy_sanity_checks(
    _user: AdminUser,
    db: DbSession,
    payload: PolicySanityCheckRequest | None = None,
) -> dict[str, Any]:
    """Run 3 Pedagogical Monotonicity Sanity Checks on selected RL checkpoint (D-47)."""
    req = payload or PolicySanityCheckRequest()
    return run_policy_sanity_checks(
        db,
        checkpoint_model_id=req.checkpoint_model_id,
        domain_slug=req.domain_slug,
    )


@router.get("/llm-monitor")
def get_admin_llm_monitor_route(_user: AdminUser, db: DbSession) -> dict[str, Any]:
    """Monitor Shared LLM Gateway fallback rate, p95 latency, circuit breaker & daily quota."""
    return get_admin_llm_monitor(db)


@router.post("/llm-monitor/ping")
def post_admin_llm_monitor_ping(_user: AdminUser, db: DbSession) -> dict[str, Any]:
    """Test LLM Gateway API Key connectivity without exposing secrets."""
    return ping_admin_llm_gateway(db)


@router.get("/learners")
def get_admin_learners_route(
    _user: AdminUser,
    db: DbSession,
    cohort_type: str | None = Query(default=None),
) -> dict[str, Any]:
    """List learner accounts separated by cohort_type (pilot vs standard vs demo)."""
    return list_admin_learners(db, cohort_type=cohort_type)


@router.get("/pilot/summary")
def get_admin_pilot_summary_route(_user: AdminUser, db: DbSession) -> dict[str, Any]:
    """Return clean Real-User Pilot Study summary strictly excluding demo accounts."""
    return get_admin_pilot_summary(db)


@router.get("/pilot/export")
def get_admin_pilot_export_route(
    _user: AdminUser,
    db: DbSession,
    format: str = Query(default="csv", pattern="^(csv|json)$"),
) -> Response:
    """Export Real-User Pilot Study data as CSV or JSON for thesis evaluation."""
    if format == "json":
        return JSONResponse(content=get_admin_pilot_summary(db))
    csv_text = export_admin_pilot_csv(db)
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="plumora_pilot_study.csv"'},
    )


@router.get("/online-rl/status", response_model=OnlineRlStatusResponse)
def get_admin_online_rl_status(_user: AdminUser, db: DbSession) -> OnlineRlStatusResponse:
    """Get Online RL buffer & model registry status (admin only)."""
    return get_online_rl_status(db)


@router.get("/online-rl/buffer-summary")
def get_admin_online_rl_buffer_summary(
    _user: AdminUser,
    db: DbSession,
    recent_limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """Get Experience Buffer distribution (domains, modes, rewards) and latest transitions."""
    return get_online_rl_buffer_summary(db, recent_limit=recent_limit)


@router.post("/online-rl/policy-inspect")
def post_admin_policy_inspect(
    user: AdminUser,
    payload: PolicyInspectRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Inspect N x 8 features, raw & guarded action probabilities, with Admin What-If clock."""
    return inspect_policy_for_admin(db, payload, default_user_id=user.id)


@router.post("/online-rl/micro-batch")
def post_admin_micro_batch(
    _user: AdminUser,
    payload: MicroBatchTrainRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Run Safe Micro-batch Online RL & Safety Evaluation Gate (admin only)."""
    return run_micro_batch_online_rl(db, payload)


@router.post("/models/{model_id}/activate")
def post_admin_activate_model(
    model_id: uuid.UUID,
    user: AdminUser,
    payload: ModelActionRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Activate a PASSED candidate model (422 if BLOCKED)."""
    return activate_candidate_model(
        db, model_id, reason=payload.reason, actor_id=str(user.id)
    )


@router.post("/models/rollback")
def post_admin_rollback_model(
    user: AdminUser,
    payload: ModelActionRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Execute 1-Click Rollback (< 2000ms) to previous PASSED checkpoint."""
    return rollback_active_model(db, reason=payload.reason, actor_id=str(user.id))


@router.post("/models/cleanup-blocked")
def post_admin_cleanup_blocked_models(
    user: AdminUser,
    db: DbSession,
) -> dict[str, Any]:
    """Delete all non-active BLOCKED candidate models and resolve their alerts (D-66)."""
    return cleanup_blocked_models(db, actor_id=str(user.id))


@router.delete("/models/{model_id}")
def delete_admin_candidate_model(
    model_id: uuid.UUID,
    user: AdminUser,
    db: DbSession,
) -> dict[str, Any]:
    """Delete a non-active, non-base candidate model and candidate artifact (D-66)."""
    return delete_candidate_model(db, model_id, actor_id=str(user.id))


@router.post("/outbox/relay")
def post_admin_outbox_relay(_user: AdminUser, db: DbSession) -> dict[str, Any]:
    """Trigger immediate outbox relay and Redis Streams consumption."""
    return trigger_manual_outbox_relay(db)


@router.get("/streams/dlq")
def get_admin_streams_dlq(
    _user: AdminUser,
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    """Inspect Redis Streams Dead-Letter Queue entries."""
    return get_streams_dlq_entries(limit=limit)


@router.get("/system-health")
def get_admin_system_health(_user: AdminUser, db: DbSession) -> dict[str, Any]:
    """Get 4 Microservices, 4-Schema isolation, Outbox & Redis Streams health (admin only)."""
    return get_system_health_status(db)
