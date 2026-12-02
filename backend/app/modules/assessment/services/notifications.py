"""Event-driven persistent learner notification service with anti-spam deduplication (D-52)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import desc, select, update
from sqlalchemy.orm import Session

from app.db.models import UserModel, UserNodeCompetencyModel, UserNotificationModel
from app.modules.assessment.services.competency_helpers import _compute_real_retention


def emit_user_notification(
    db: Session,
    *,
    user_id: uuid.UUID,
    category: str,
    severity: str,
    title: str,
    body: str,
    action_url: str | None = None,
    dedupe_key: str | None = None,
    cooldown_hours: int = 24,
) -> UserNotificationModel | None:
    """Create a persistent notification unless an identical dedupe_key was emitted within cooldown."""
    now = datetime.now(UTC)
    if dedupe_key:
        cutoff = now - timedelta(hours=cooldown_hours)
        recent = db.scalar(
            select(UserNotificationModel)
            .where(
                UserNotificationModel.user_id == user_id,
                UserNotificationModel.dedupe_key == dedupe_key,
                UserNotificationModel.created_at >= cutoff,
            )
            .order_by(desc(UserNotificationModel.created_at))
            .limit(1)
        )
        if recent is not None:
            return None

    safe_action_url: str | None = None
    if action_url and action_url.startswith("/") and not action_url.startswith("//"):
        safe_action_url = action_url[:256]

    item = UserNotificationModel(
        id=uuid.uuid4(),
        user_id=user_id,
        category=category,
        severity=severity,
        title=title[:160],
        body=body[:1024],
        action_url=safe_action_url,
        dedupe_key=dedupe_key[:128] if dedupe_key else None,
        is_read=False,
        created_at=now,
    )
    db.add(item)
    db.flush()
    return item


def _sync_ebbinghaus_coalesced_reminder(db: Session, user_id: uuid.UUID) -> None:
    """Coalesce all concepts with R(t) < 60% into at most 1 daily review notification (anti-spam)."""
    rows = db.scalars(
        select(UserNodeCompetencyModel).where(
            UserNodeCompetencyModel.user_id == user_id,
            UserNodeCompetencyModel.depth_level_norm >= 0.5,
        )
    ).all()
    due_slugs = [r.concept_slug for r in rows if _compute_real_retention(r) < 0.60]
    if not due_slugs:
        return
    day_key = datetime.now(UTC).strftime("%Y-%m-%d")
    emit_user_notification(
        db,
        user_id=user_id,
        category="spaced_review",
        severity="warning",
        title=f"{len(due_slugs)} chủ đề đến hạn củng cố trí nhớ",
        body=(
            f"Độ bền ghi nhớ Ebbinghaus đã giảm dưới 60% ở {len(due_slugs)} chủ đề "
            f"(gồm {', '.join(due_slugs[:3])}). Ôn tập nhanh 3 phút để kéo dài chu kỳ nhớ."
        ),
        action_url="/domains",
        dedupe_key=f"ebbinghaus_daily:{day_key}",
        cooldown_hours=24,
    )


def list_user_notifications(
    db: Session,
    user: UserModel,
    *,
    limit: int = 25,
) -> dict[str, Any]:
    """Return latest persistent notifications + unread count for the authenticated learner."""
    _sync_ebbinghaus_coalesced_reminder(db, user.id)
    db.commit()

    items = db.scalars(
        select(UserNotificationModel)
        .where(UserNotificationModel.user_id == user.id)
        .order_by(desc(UserNotificationModel.created_at))
        .limit(max(1, min(limit, 50)))
    ).all()
    unread_count = sum(1 for it in items if not it.is_read)
    return {
        "unread_count": unread_count,
        "total": len(items),
        "notifications": [
            {
                "id": str(it.id),
                "category": it.category,
                "severity": it.severity,
                "title": it.title,
                "body": it.body,
                "action_url": it.action_url,
                "is_read": bool(it.is_read),
                "created_at": it.created_at.isoformat(),
            }
            for it in items
        ],
    }


def mark_notification_read(
    db: Session,
    user: UserModel,
    notification_id: uuid.UUID,
) -> dict[str, Any]:
    """Mark a single notification as read (owner-scoped)."""
    item = db.scalar(
        select(UserNotificationModel).where(
            UserNotificationModel.id == notification_id,
            UserNotificationModel.user_id == user.id,
        )
    )
    if item is not None and not item.is_read:
        item.is_read = True
        db.commit()
    return {"id": str(notification_id), "is_read": True}


def mark_all_notifications_read(db: Session, user: UserModel) -> dict[str, Any]:
    """Mark all unread notifications as read for the current learner."""
    db.execute(
        update(UserNotificationModel)
        .where(
            UserNotificationModel.user_id == user.id,
            UserNotificationModel.is_read.is_(False),
        )
        .values(is_read=True)
    )
    db.commit()
    return {"marked_all_read": True}


def emit_milestone_notification_if_needed(
    db: Session,
    *,
    user_id: uuid.UUID,
    domain_slug: str,
    concept_slug: str,
    depth_before: float,
    depth_after: float,
    has_lab: bool = False,
) -> None:
    """Emit deduplicated milestone notifications when crossing 75% (Lab unlock) or 100% Mastery."""
    if depth_before < 1.0 and depth_after >= 1.0:
        emit_user_notification(
            db,
            user_id=user_id,
            category="mastery_milestone",
            severity="success",
            title=f"Đạt Làm chủ (100% Mastery): {concept_slug}",
            body="Xuất sắc! Bạn đã hoàn thiện cả Kiểm tra Đào sâu 5 tầng và Engineering Lab cho chủ đề này.",
            action_url=f"/domains/{domain_slug}/roadmap",
            dedupe_key=f"mastery_100:{concept_slug}",
            cooldown_hours=720,
        )
    elif depth_before < 0.75 and depth_after >= 0.75 and has_lab:
        emit_user_notification(
            db,
            user_id=user_id,
            category="lab_unlocked",
            severity="info",
            title=f"Đã mở khóa Engineering Lab: {concept_slug}",
            body="Bạn vừa đạt mức Hiểu bản chất (>= 75%). Phòng thực hành lập trình đã sẵn sàng để bạn chinh phục mốc 100% Mastery.",
            action_url=f"/domains/{domain_slug}/concepts/{concept_slug}/code-sandbox",
            dedupe_key=f"lab_unlock:{concept_slug}",
            cooldown_hours=720,
        )
