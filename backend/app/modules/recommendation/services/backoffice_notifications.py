"""DB-backed Back-Office Notifications Service & API Router (AC-V10-08, D-62)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import (
    BackOfficeNotificationModel,
    DbSession,
    ModelRegistryModel,
    UserModel,
)
from app.modules.auth.rbac import require_roles
from app.modules.recommendation.models import LlmUsageLogModel
from app.modules.recommendation.services.backoffice_notif_cache import (
    fetch_cms_readiness_gaps_cached,
    invalidate_backoffice_notif_sync_throttle,
    should_run_notif_sync,
)
from app.shared.events.internal_client import fetch_cms_readiness_gaps_internal
from app.shared.llm_gateway import SharedLlmGatewayAdapter

__all__ = ["invalidate_backoffice_notif_sync_throttle", "router", "sync_and_list_backoffice_notifications"]

BackOfficeStaff = Annotated[UserModel, Depends(require_roles("admin", "expert"))]
router = APIRouter(prefix="/api/v2/backoffice/notifications", tags=["backoffice_notifications"])


def _infer_cms_target_tab(missing_items: list[str]) -> str:
    joined = " ".join(missing_items).lower()
    if "playbook" in joined or "bài giảng" in joined:
        return "playbook"
    if "câu hỏi" in joined or "rubric" in joined or "tier" in joined:
        return "questions"
    if "lab" in joined or "code" in joined:
        return "code"
    if "sơ đồ" in joined or "diagram" in joined:
        return "diagram"
    return "graph"


def _serialize_notif(n: BackOfficeNotificationModel) -> dict[str, Any]:
    return {
        "id": str(n.id),
        "dedupe_key": n.dedupe_key,
        "category": n.category,
        "severity": n.severity,
        "title": n.title,
        "message": n.message,
        "target_role": n.target_role,
        "target_view": n.target_view,
        "target_tab": n.target_tab,
        "domain_slug": n.domain_slug,
        "concept_slug": n.concept_slug,
        "action_url": n.action_url,
        "read_at": n.read_at.isoformat() if n.read_at else None,
        "dismissed_at": n.dismissed_at.isoformat() if n.dismissed_at else None,
        "resolved_at": n.resolved_at.isoformat() if n.resolved_at else None,
        "created_at": n.created_at.isoformat(),
        "updated_at": n.updated_at.isoformat(),
    }


def _format_retrain_message(active_model: ModelRegistryModel) -> str:
    metrics = active_model.eval_metrics_json if isinstance(active_model.eval_metrics_json, dict) else {}
    reason = metrics.get("retrain_reason") if isinstance(metrics.get("retrain_reason"), dict) else None
    if reason:
        dom = reason.get("domain_slug") or "nhiều chuyên ngành"
        val_rate = reason.get("unmasked_validity_rate")
        comp_rate = reason.get("completion_rate")
        detail = (
            f"chuyên ngành '{dom}'"
            + (f" · hợp lệ thô {round(float(val_rate) * 100, 1)}%" if val_rate is not None else "")
            + (f" · hoàn thành {round(float(comp_rate) * 100, 1)}%" if comp_rate is not None else "")
        )
        return f"Mô hình {active_model.version_tag} đang bị gắn cờ cần kiểm định/tinh chỉnh lại ({detail})."
    return (
        f"Mô hình {active_model.version_tag} đang đánh dấu cần tinh chỉnh "
        "(chỉ số Shadow Check trước đây chưa đạt chuẩn hoặc có thay đổi DAG)."
    )


def _aware_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _build_llm_alert_candidates(db: Session) -> list[dict[str, Any]]:
    """Emit proactive Admin alerts for LLM circuit open, quota >= 85%, or unresolved recent errors."""
    out: list[dict[str, Any]] = []
    rt = SharedLlmGatewayAdapter.get_runtime_health()
    recent_rows = list(
        db.scalars(
            select(LlmUsageLogModel)
            .where(LlmUsageLogModel.created_at >= datetime.now(UTC) - timedelta(hours=1))
            .order_by(desc(LlmUsageLogModel.created_at))
            .limit(20)
        ).all()
    )
    latest_err = next((r for r in recent_rows if r.status != "llm_ok"), None)
    latest_ok = next((r for r in recent_rows if r.status == "llm_ok"), None)

    if rt.get("circuit_open"):
        rem = int(rt.get("circuit_cooldown_remaining_s") or 0)
        err_tail = f" · Lỗi gần nhất: {latest_err.error_summary}" if (latest_err and latest_err.error_summary) else ""
        out.append(
            {
                "dedupe_key": "llm:circuit_open",
                "category": "llm_ops",
                "severity": "critical",
                "title": "LLM Circuit Breaker đang mở (Tạm ngắt gọi AI)",
                "message": f"Hệ thống tạm ngắt gọi LLM trong ~{rem}s để tránh nghẽn{err_tail}. Mở tab Giám sát LLM để kiểm tra và đặt lại.",
                "target_role": "admin",
                "target_view": "admin_ai_center",
                "target_tab": "llm",
                "domain_slug": None,
                "concept_slug": None,
                "action_url": "/backoffice/mlops/llm",
            }
        )
    elif latest_err is not None and (
        latest_ok is None or _aware_utc(latest_err.created_at) > _aware_utc(latest_ok.created_at)
    ):
        newer_err_count = sum(
            1
            for r in recent_rows
            if r.status != "llm_ok"
            and (latest_ok is None or _aware_utc(r.created_at) > _aware_utc(latest_ok.created_at))
        )
        detail = latest_err.error_summary or latest_err.status
        out.append(
            {
                "dedupe_key": "llm:recent_errors",
                "category": "llm_ops",
                "severity": "warning",
                "title": f"Phát hiện {newer_err_count} lỗi gọi LLM gần đây",
                "message": f"Tính năng '{latest_err.caller_feature}' vừa gặp '{latest_err.status}': {detail}. Hệ thống sẽ tự đóng cảnh báo khi lượt gọi/Ping kế tiếp thành công.",
                "target_role": "admin",
                "target_view": "admin_ai_center",
                "target_tab": "llm",
                "domain_slug": None,
                "concept_slug": None,
                "action_url": "/backoffice/mlops/llm",
            }
        )

    req_limit = int(rt.get("daily_request_limit") or 0)
    tok_limit = int(rt.get("daily_token_limit") or 0)
    req_ratio = (int(rt.get("daily_requests_used") or 0) / req_limit) if req_limit > 0 else 0.0
    tok_ratio = (int(rt.get("daily_tokens_used") or 0) / tok_limit) if tok_limit > 0 else 0.0
    max_ratio = max(req_ratio, tok_ratio)
    if max_ratio >= 0.85:
        out.append(
            {
                "dedupe_key": "llm:quota_warning",
                "category": "llm_ops",
                "severity": "critical" if max_ratio >= 1.0 else "warning",
                "title": "Quota LLM trong ngày sắp chạm trần" if max_ratio < 1.0 else "Đã chạm trần Quota LLM trong ngày",
                "message": (
                    f"Request: {rt.get('daily_requests_used', 0)}/{req_limit} · "
                    f"Token: {rt.get('daily_tokens_used', 0)}/{tok_limit}. "
                    "Kiểm tra chi phí và hạn mức tại tab Giám sát LLM."
                ),
                "target_role": "admin",
                "target_view": "admin_ai_center",
                "target_tab": "llm",
                "domain_slug": None,
                "concept_slug": None,
                "action_url": "/backoffice/mlops/llm",
            }
        )
    return out


def _build_live_alert_candidates(
    db: Session,
    *,
    use_cms_cache: bool = False,
) -> tuple[list[dict[str, Any]], bool]:
    """Collect active system/CMS/RL/LLM alerts with deterministic dedupe_key & CMS sync health."""
    candidates: list[dict[str, Any]] = _build_llm_alert_candidates(db)

    # 1. Active RL alerts
    active_model = db.scalars(
        select(ModelRegistryModel).where(ModelRegistryModel.is_active.is_(True)).limit(1)
    ).first()
    if active_model is not None and bool(active_model.retrain_recommended):
        candidates.append(
            {
                "dedupe_key": "rl:retrain_recommended",
                "category": "rl_ops",
                "severity": "warning",
                "title": "Đề xuất tinh chỉnh / huấn luyện lại mô hình RL",
                "message": _format_retrain_message(active_model),
                "target_role": "admin",
                "target_view": "admin_ai_center",
                "target_tab": "training",
                "domain_slug": None,
                "concept_slug": None,
                "action_url": "/backoffice/mlops/online-rl",
            }
        )

    cutoff_7d = datetime.now(UTC) - timedelta(days=7)
    blocked_cand = db.scalars(
        select(ModelRegistryModel)
        .where(
            ModelRegistryModel.gate_verdict == "BLOCKED",
            ModelRegistryModel.created_at >= cutoff_7d,
        )
        .order_by(desc(ModelRegistryModel.created_at))
        .limit(1)
    ).first()
    if blocked_cand is not None:
        candidates.append(
            {
                "dedupe_key": f"rl:blocked:{blocked_cand.version_tag}",
                "category": "rl_ops",
                "severity": "critical",
                "title": f"Ứng viên {blocked_cand.version_tag} bị Safety Gate chặn (BLOCKED)",
                "message": "Mô hình ứng viên không vượt qua Cổng Kiểm định An toàn (KL hoặc độ chính xác chưa đạt).",
                "target_role": "admin",
                "target_view": "admin_ai_center",
                "target_tab": "registry",
                "domain_slug": None,
                "concept_slug": None,
                "action_url": "/backoffice/mlops/model-registry",
            }
        )

    from app.modules.recommendation.services.online_rl_buffer import (
        get_eligible_online_rl_buffer_stats,
    )

    buf_stats = get_eligible_online_rl_buffer_stats(db)
    if bool(buf_stats["ready_for_pilot_batch"]) and not (active_model and active_model.retrain_recommended):
        new_cnt = int(buf_stats["new_samples_since_last_train"])
        elig_cnt = int(buf_stats["eligible_latest_version_count"])
        marker = str(buf_stats["last_online_train_marker"])
        batch_hint = (
            "Đủ ngưỡng chạy lô Tiêu chuẩn (128 mẫu) hoặc Pilot (16 mẫu)."
            if bool(buf_stats["ready_for_standard_batch"])
            else "Sẵn sàng chạy lô Pilot (16 mẫu) hoặc chờ tích lũy thêm tới 128 mẫu."
        )
        candidates.append(
            {
                "dedupe_key": f"rl:online_ready:{marker}",
                "category": "rl_ops",
                "severity": "info",
                "title": "Bộ đệm Online RL đã có mẫu học thật sẵn sàng tinh chỉnh",
                "message": (
                    f"Ghi nhận {new_cnt} lượt học thật mới (tổng {elig_cnt} mẫu đồng nhất phiên bản đồ thị mới nhất) "
                    f"từ Playbook/5-Depth/Lab kể từ lần tinh chỉnh gần nhất. {batch_hint}"
                ),
                "target_role": "admin",
                "target_view": "admin_ai_center",
                "target_tab": "training",
                "domain_slug": None,
                "concept_slug": None,
                "action_url": "/backoffice/mlops/online-rl",
            }
        )

    # 2. CMS readiness gaps (bounded to 12 actionable concepts; guard None on upstream error)
    cms_gaps = fetch_cms_readiness_gaps_cached(
        db, fetcher=fetch_cms_readiness_gaps_internal, use_cache=use_cms_cache
    )
    cms_sync_ok = cms_gaps is not None
    for gap in (cms_gaps or [])[:12]:
        d_slug = str(gap["domain_slug"])
        c_slug = str(gap["concept_slug"])
        missing = [str(m) for m in gap["missing_items"]]
        tab = _infer_cms_target_tab(missing)
        is_draft = str(gap.get("lifecycle_status", "draft")) != "published"
        action_step = "lab" if tab == "code" else tab
        action_url = (
            f"/backoffice/studio/domains/{d_slug}/concepts/{c_slug}/{action_step}"
            if tab in ("playbook", "diagram", "questions", "code")
            else f"/backoffice/studio/domains/{d_slug}"
        )
        candidates.append(
            {
                "dedupe_key": f"cms:gap:{d_slug}:{c_slug}",
                "category": "cms_readiness",
                "severity": "info" if is_draft else "warning",
                "title": f"[{d_slug}] Chủ đề '{gap['title']}' chưa đủ 5 trụ cột",
                "message": (
                    f"Bản nháp đang biên soạn — còn thiếu: {', '.join(missing)}."
                    if is_draft
                    else f"Còn thiếu: {', '.join(missing)}. Bấm để mở đúng tab biên soạn."
                ),
                "target_role": "all",
                "target_view": "expert_domains",
                "target_tab": tab,
                "domain_slug": d_slug,
                "concept_slug": c_slug,
                "action_url": action_url,
            }
        )
    return candidates, cms_sync_ok


def _sync_backoffice_notifications_to_db(db: Session, *, use_cms_cache: bool = False) -> None:
    """Upsert and auto-resolve server-derived Back-Office alerts."""
    now = datetime.now(UTC)
    candidates, cms_sync_ok = _build_live_alert_candidates(db, use_cms_cache=use_cms_cache)
    active_keys = {c["dedupe_key"] for c in candidates}

    existing_rows = db.scalars(
        select(BackOfficeNotificationModel).where(BackOfficeNotificationModel.dedupe_key.is_not(None))
    ).all()
    by_key = {str(r.dedupe_key): r for r in existing_rows if r.dedupe_key}

    for key, row in by_key.items():
        if not cms_sync_ok and (key.startswith("cms:") or row.category == "cms_readiness"):
            continue
        if key not in active_keys and row.resolved_at is None:
            row.resolved_at = now
            row.updated_at = now

    for cand in candidates:
        key = str(cand["dedupe_key"])
        existing_row = by_key.get(key)
        if existing_row is None:
            db.add(
                BackOfficeNotificationModel(
                    id=uuid.uuid4(),
                    dedupe_key=key,
                    category=str(cand["category"]),
                    severity=str(cand["severity"]),
                    title=str(cand["title"])[:200],
                    message=str(cand["message"]),
                    target_role=str(cand["target_role"]),
                    target_view=str(cand["target_view"]),
                    target_tab=cand.get("target_tab"),
                    domain_slug=cand.get("domain_slug"),
                    concept_slug=cand.get("concept_slug"),
                    action_url=cand.get("action_url"),
                    created_at=now,
                    updated_at=now,
                )
            )
        else:
            existing_row.title = str(cand["title"])[:200]
            existing_row.message = str(cand["message"])
            existing_row.severity = str(cand["severity"])
            existing_row.target_tab = cand.get("target_tab")
            existing_row.action_url = cand.get("action_url")
            if existing_row.resolved_at is not None:
                existing_row.resolved_at = None
                existing_row.dismissed_at = None
                existing_row.read_at = None
            existing_row.updated_at = now
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


def sync_and_list_backoffice_notifications(
    db: Session,
    *,
    role: str,
    category: str | None = None,
    unread_only: bool = False,
    force_sync: bool = True,
    use_cms_cache: bool = False,
) -> dict[str, Any]:
    """Synchronize server-derived alert states (throttled on HTTP GETs) and list active notices."""
    if should_run_notif_sync(db, force_sync=force_sync):
        _sync_backoffice_notifications_to_db(db, use_cms_cache=use_cms_cache)

    allowed_roles = ("all", "admin", "expert") if role == "admin" else ("all", "expert")
    stmt = (
        select(BackOfficeNotificationModel)
        .where(
            BackOfficeNotificationModel.target_role.in_(allowed_roles),
            BackOfficeNotificationModel.dismissed_at.is_(None),
            BackOfficeNotificationModel.resolved_at.is_(None),
        )
        .order_by(desc(BackOfficeNotificationModel.created_at))
        .limit(100)
    )
    rows = db.scalars(stmt).all()
    unread_count = int(
        db.scalar(
            select(func.count())
            .select_from(BackOfficeNotificationModel)
            .where(
                BackOfficeNotificationModel.target_role.in_(allowed_roles),
                BackOfficeNotificationModel.dismissed_at.is_(None),
                BackOfficeNotificationModel.resolved_at.is_(None),
                BackOfficeNotificationModel.read_at.is_(None),
                BackOfficeNotificationModel.severity.in_(("critical", "warning")),
            )
        )
        or 0
    )
    filtered = [
        r
        for r in rows
        if (not category or category == "all" or r.category == category)
        and (not unread_only or r.read_at is None)
    ]
    return {
        "notifications": [_serialize_notif(r) for r in filtered],
        "unread_count": unread_count,
        "total": len(filtered),
    }


@router.get("")
def get_backoffice_notifications(
    user: BackOfficeStaff,
    db: DbSession,
    category: str | None = Query(default=None),
    unread_only: bool = Query(default=False),
) -> dict[str, Any]:
    """List synced persistent Back-Office notifications scoped by role (Admin/Expert)."""
    return sync_and_list_backoffice_notifications(
        db,
        role=user.role,
        category=category,
        unread_only=unread_only,
        force_sync=False,
        use_cms_cache=True,
    )


def _assert_notification_role_access(row: BackOfficeNotificationModel, role: str) -> None:
    allowed_roles = ("all", "admin", "expert") if role == "admin" else ("all", "expert")
    if row.target_role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Bạn không có quyền thao tác trên thông báo này.",
            },
        )


@router.post("/{notification_id}/read")
def post_mark_notification_read(
    notification_id: uuid.UUID,
    user: BackOfficeStaff,
    db: DbSession,
) -> dict[str, Any]:
    """Mark one Back-Office notification as read (persists across reload)."""
    row = db.get(BackOfficeNotificationModel, notification_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "NOTIFICATION_NOT_FOUND", "message": "Notification not found."},
        )
    _assert_notification_role_access(row, user.role)
    if row.read_at is None:
        now = datetime.now(UTC)
        row.read_at = now
        row.updated_at = now
        db.commit()
    return _serialize_notif(row)


@router.post("/read-all")
def post_mark_all_notifications_read(
    user: BackOfficeStaff,
    db: DbSession,
) -> dict[str, Any]:
    """Mark all visible Back-Office notifications as read for current role."""
    now = datetime.now(UTC)
    allowed_roles = ("all", "admin", "expert") if user.role == "admin" else ("all", "expert")
    rows = db.scalars(
        select(BackOfficeNotificationModel).where(
            BackOfficeNotificationModel.target_role.in_(allowed_roles),
            BackOfficeNotificationModel.read_at.is_(None),
            BackOfficeNotificationModel.dismissed_at.is_(None),
            BackOfficeNotificationModel.resolved_at.is_(None),
        )
    ).all()
    for r in rows:
        r.read_at = now
        r.updated_at = now
    db.commit()
    return {"marked_count": len(rows)}


@router.post("/{notification_id}/dismiss")
def post_dismiss_notification(
    notification_id: uuid.UUID,
    user: BackOfficeStaff,
    db: DbSession,
) -> dict[str, Any]:
    """Dismiss a Back-Office notification cleanly in DB."""
    row = db.get(BackOfficeNotificationModel, notification_id)
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "NOTIFICATION_NOT_FOUND", "message": "Notification not found."},
        )
    _assert_notification_role_access(row, user.role)
    now = datetime.now(UTC)
    row.dismissed_at = now
    row.read_at = row.read_at or now
    row.updated_at = now
    db.commit()
    return _serialize_notif(row)
