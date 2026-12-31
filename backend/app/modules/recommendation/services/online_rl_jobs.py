"""Multi-worker-safe async Online RL micro-batch background jobs (D-83)."""

from __future__ import annotations

import logging
import threading
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.db.models import OnlineRlJobModel, SessionLocal
from app.modules.recommendation.admin_schemas import MicroBatchTrainRequest
from app.modules.recommendation.services.backoffice_notif_cache import (
    invalidate_backoffice_notif_sync_throttle,
)
from app.modules.recommendation.services.online_rl import run_micro_batch_online_rl
from app.modules.recommendation.services.online_rl_buffer import (
    get_eligible_online_rl_buffer_stats,
)

logger = logging.getLogger(__name__)

ONLINE_RL_LOCK_KEY = "plumora:lock:online_rl_train"
ONLINE_RL_LOCK_TTL_S = 600
ACTIVE_JOB_STATUSES: tuple[str, ...] = (
    "queued",
    "preparing_batch",
    "ppo_training",
    "evaluating_safety",
)
_RELEASE_LOCK_LUA = """
if redis.call('get', KEYS[1]) == ARGV[1] then
    return redis.call('del', KEYS[1])
end
return 0
"""


def _serialize_job(job: OnlineRlJobModel) -> dict[str, Any]:
    return {
        "id": str(job.id),
        "status": job.status,
        "progress_pct": int(job.progress_pct),
        "stage_detail": job.stage_detail,
        "batch_size": int(job.batch_size),
        "kl_target_max": float(job.kl_target_max),
        "candidate_model_id": str(job.candidate_model_id) if job.candidate_model_id else None,
        "result": job.result_json,
        "error_message": job.error_message,
        "started_at": job.started_at.isoformat(),
        "updated_at": job.updated_at.isoformat(),
        "finished_at": job.finished_at.isoformat() if job.finished_at else None,
    }


def _acquire_train_lock(db: Session, job_id: str) -> bool:
    """Acquire Redis distributed lock; fail closed to PG advisory lock when Redis is unavailable."""
    try:
        from app.db.redis_pool import get_redis_client

        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        return bool(client.set(ONLINE_RL_LOCK_KEY, job_id, nx=True, ex=ONLINE_RL_LOCK_TTL_S))
    except Exception as exc:  # noqa: BLE001
        logger.warning("Redis lock unavailable (%s); checking PostgreSQL advisory lock fallback.", exc)
        bind = db.get_bind() if hasattr(db, "get_bind") else None
        if bind is not None and bind.dialect.name == "postgresql":
            from sqlalchemy import text

            return bool(db.execute(text("SELECT pg_try_advisory_xact_lock(88421009)")).scalar())
        return False


def _is_train_lock_held() -> bool:
    try:
        from app.db.redis_pool import get_redis_client

        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        return bool(client.exists(ONLINE_RL_LOCK_KEY))
    except Exception:  # noqa: BLE001
        return False


def _release_train_lock(job_id: str) -> None:
    try:
        from app.db.redis_pool import get_redis_client

        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        client.eval(_RELEASE_LOCK_LUA, 1, ONLINE_RL_LOCK_KEY, job_id)
    except Exception as exc:  # noqa: BLE001
        logger.debug("Online RL Redis lock release skipped for %s: %s", job_id, exc)


def _reconcile_stale_job_if_needed(db: Session, job: OnlineRlJobModel) -> None:
    if job.status not in ACTIVE_JOB_STATUSES:
        return
    now = datetime.now(UTC)
    started = job.started_at if job.started_at.tzinfo else job.started_at.replace(tzinfo=UTC)
    if (now - started) > timedelta(seconds=ONLINE_RL_LOCK_TTL_S) and not _is_train_lock_held():
        job.status = "failed"
        job.stage_detail = "Tiến trình bị gián đoạn hoặc vượt thời gian chờ tối đa (10 phút)."
        job.error_message = "Job timeout / worker restarted before completion."
        job.updated_at = now
        job.finished_at = now
        db.commit()


def _execute_online_rl_job(job_id: uuid.UUID, payload: MicroBatchTrainRequest) -> None:
    lock_token = str(job_id)
    db = SessionLocal()
    try:
        def _progress(stage: str, pct: int, detail: str) -> None:
            row = db.get(OnlineRlJobModel, job_id)
            if row is None:
                return
            row.status = stage
            row.progress_pct = max(0, min(99, int(pct)))
            row.stage_detail = detail[:255]
            row.updated_at = datetime.now(UTC)
            db.commit()

        result = run_micro_batch_online_rl(db, payload, progress_hook=_progress)
        row = db.get(OnlineRlJobModel, job_id)
        if row is not None:
            now = datetime.now(UTC)
            row.status = "completed"
            row.progress_pct = 100
            verdict = result.get("safety_eval", {}).get("gate_verdict", "COMPLETED")
            row.stage_detail = f"Hoàn tất — {result.get('version_tag', '')} ({verdict})."[:255]
            cand_id = result.get("candidate_model_id")
            if cand_id:
                row.candidate_model_id = uuid.UUID(str(cand_id))
            row.result_json = result
            row.updated_at = now
            row.finished_at = now
            db.commit()
        invalidate_backoffice_notif_sync_throttle()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Async Online RL job %s failed: %s", job_id, exc)
        db.rollback()
        row = db.get(OnlineRlJobModel, job_id)
        if row is not None:
            now = datetime.now(UTC)
            detail = (
                exc.detail.get("message", str(exc.detail))
                if isinstance(exc, HTTPException) and isinstance(exc.detail, dict)
                else str(exc)
            )
            row.status = "failed"
            row.stage_detail = "Tinh chỉnh thất bại — xem chi tiết lỗi bên dưới."
            row.error_message = str(detail)[:1000]
            row.updated_at = now
            row.finished_at = now
            db.commit()
    finally:
        _release_train_lock(lock_token)
        db.close()


def _find_active_job_id(db: Session) -> str | None:
    row = db.scalars(
        select(OnlineRlJobModel)
        .where(OnlineRlJobModel.status.in_(ACTIVE_JOB_STATUSES))
        .order_by(desc(OnlineRlJobModel.started_at))
        .limit(1)
    ).first()
    if row is None:
        return None
    _reconcile_stale_job_if_needed(db, row)
    return str(row.id) if row.status in ACTIVE_JOB_STATUSES else None


def start_online_rl_job(
    db: Session,
    payload: MicroBatchTrainRequest,
    *,
    triggered_by_user_id: uuid.UUID | None = None,
    spawn_thread: bool = True,
) -> dict[str, Any]:
    """Queue an async Online RL micro-batch job with lock-first safety & DB state."""
    stats = get_eligible_online_rl_buffer_stats(db)
    elig_cnt = int(stats["eligible_latest_version_count"])
    new_cnt = int(stats["new_samples_since_last_train"])
    if elig_cnt < payload.batch_size:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "INSUFFICIENT_BUFFER_SAMPLES",
                "message": f"Buffer has {elig_cnt} eligible latest-version samples, requires >= {payload.batch_size}.",
            },
        )
    if new_cnt < payload.batch_size:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "INSUFFICIENT_NEW_SAMPLES",
                "message": (
                    f"Chỉ có {new_cnt} mẫu học thật mới kể từ lần tinh chỉnh gần nhất "
                    f"(cần tối thiểu {payload.batch_size} mẫu mới để tránh học lặp lại lô cũ)."
                ),
            },
        )

    job_id = uuid.uuid4()
    if not _acquire_train_lock(db, str(job_id)):
        active_id = _find_active_job_id(db)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "ONLINE_RL_JOB_ALREADY_RUNNING",
                "message": "Đang có một tiến trình tinh chỉnh Online RL khác đang chạy.",
                **({"active_job_id": active_id} if active_id else {}),
            },
        )

    existing_id = _find_active_job_id(db)
    if existing_id is not None:
        _release_train_lock(str(job_id))
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "ONLINE_RL_JOB_ALREADY_RUNNING",
                "message": "Đang có một tiến trình tinh chỉnh Online RL khác đang chạy.",
                "active_job_id": existing_id,
            },
        )

    now = datetime.now(UTC)
    job = OnlineRlJobModel(
        id=job_id,
        status="queued",
        progress_pct=5,
        stage_detail="Đã xếp hàng khởi chạy trên máy chủ...",
        batch_size=payload.batch_size,
        kl_target_max=payload.kl_target_max,
        triggered_by_user_id=triggered_by_user_id,
        started_at=now,
        updated_at=now,
    )
    try:
        db.add(job)
        db.commit()
        db.refresh(job)
    except Exception:
        db.rollback()
        _release_train_lock(str(job_id))
        raise

    if spawn_thread:
        worker = threading.Thread(
            target=_execute_online_rl_job,
            args=(job_id, payload),
            daemon=True,
            name=f"online-rl-job-{job_id.hex[:8]}",
        )
        worker.start()

    return _serialize_job(job)


def get_latest_online_rl_job(db: Session) -> dict[str, Any] | None:
    """Return the most recent Online RL job (auto-reconciling stale >10m orphaned runs)."""
    job = db.scalars(
        select(OnlineRlJobModel).order_by(desc(OnlineRlJobModel.started_at)).limit(1)
    ).first()
    if job is None:
        return None
    _reconcile_stale_job_if_needed(db, job)
    return _serialize_job(job)


def get_online_rl_job_by_id(db: Session, job_id: uuid.UUID) -> dict[str, Any]:
    """Return status of a specific Online RL job by ID."""
    job = db.get(OnlineRlJobModel, job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "ONLINE_RL_JOB_NOT_FOUND", "message": "Không tìm thấy tiến trình Online RL."},
        )
    _reconcile_stale_job_if_needed(db, job)
    return _serialize_job(job)
