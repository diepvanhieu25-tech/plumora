"""Event-driven persistent learner notification service with anti-spam deduplication (D-52)."""

from __future__ import annotations

import logging
import re
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import desc, select, update
from sqlalchemy.orm import Session

from app.db.models import (
    UserLearningPathModel,
    UserModel,
    UserNodeCompetencyModel,
    UserNotificationModel,
)
from app.db.uow import SqlAlchemyUnitOfWork
from app.modules.assessment.services.competency_helpers import _compute_real_retention
from app.shared.contracts.adapters import get_content_catalog_port

logger = logging.getLogger(__name__)
_CORE_SPINE_SLUGS: frozenset[str] = frozenset(
    {
        "net-internet",
        "os-basics",
        "web-http",
        "db-relational",
        "docker-containers",
        "api-rest",
    }
)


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
    is_read: bool = False,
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
        is_read=is_read,
        created_at=now,
    )
    db.add(item)
    db.flush()
    return item


def resolve_user_notifications_by_dedupe(
    db: Session,
    user_id: uuid.UUID,
    dedupe_keys: Sequence[str],
) -> int:
    """Mark unread notifications matching any dedupe_key as read when their target action is done."""
    clean_keys = [k[:128] for k in dedupe_keys if k]
    if not clean_keys:
        return 0
    res = db.execute(
        update(UserNotificationModel)
        .where(
            UserNotificationModel.user_id == user_id,
            UserNotificationModel.dedupe_key.in_(clean_keys),
            UserNotificationModel.is_read.is_(False),
        )
        .values(is_read=True)
    )
    return int(getattr(res, "rowcount", 0) or 0)


def _is_review_snoozed(comp: UserNodeCompetencyModel, now: datetime) -> bool:
    snoozed_until = getattr(comp, "review_snoozed_until", None)
    if not isinstance(snoozed_until, datetime):
        return False
    if snoozed_until.tzinfo is None:
        snoozed_until = snoozed_until.replace(tzinfo=UTC)
    return snoozed_until > now


def _parse_leading_count(title: str) -> int | None:
    match = re.match(r"^\s*(\d+)", title)
    return int(match.group(1)) if match else None


def _auto_resolve_completed_action_notifications(db: Session, user_id: uuid.UUID) -> None:
    """Auto-resolve stale unread lab_unlock/remediation alerts if competency already passed them."""
    unread_rows = db.scalars(
        select(UserNotificationModel).where(
            UserNotificationModel.user_id == user_id,
            UserNotificationModel.is_read.is_(False),
            UserNotificationModel.dedupe_key.is_not(None),
        )
    ).all()
    if not unread_rows:
        return
    comps = db.scalars(
        select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id)
    ).all()
    depth_by_slug = {c.concept_slug: float(c.depth_level_norm) for c in comps}
    to_resolve: list[str] = []
    for row in unread_rows:
        dkey = row.dedupe_key or ""
        if dkey.startswith("lab_unlock:"):
            slug = dkey.split(":", 1)[1]
            if depth_by_slug.get(slug, 0.0) >= 1.0:
                to_resolve.append(dkey)
        elif dkey.startswith("remediation:"):
            slug = dkey.split(":", 1)[1]
            if depth_by_slug.get(slug, 0.0) >= 0.75:
                to_resolve.append(dkey)
        elif dkey == "se_phase1_complete":
            active_lp = _get_active_lp(db, user_id)
            if not _is_se_adaptive_path(active_lp) or _has_started_specialization(comps):
                to_resolve.append(dkey)
        elif row.category == "mastery_milestone" or dkey.startswith(("mastery_100:", "domain_complete:")):
            to_resolve.append(dkey)
    if to_resolve:
        resolve_user_notifications_by_dedupe(db, user_id, to_resolve)


def _resolve_concept_meta(
    db: Session,
    concept_slug: str,
    preferred_domain: str | None = None,
) -> tuple[str, str]:
    """Resolve Vietnamese title and domain_slug (preferring active goal domain) via ContentCatalogPort."""
    try:
        catalog = get_content_catalog_port(db)
        if preferred_domain:
            topo = catalog.get_domain_topology(preferred_domain)
            if topo is not None:
                for n in topo.nodes:
                    if n.concept_slug == concept_slug:
                        return n.title, preferred_domain
        bundle = catalog.get_concept_bundle(concept_slug)
        if bundle is not None:
            return bundle.node.title, bundle.node.domain_slug
    except Exception as exc:
        logger.debug("Concept metadata lookup fallback for '%s': %s", concept_slug, exc)
    return concept_slug, preferred_domain or "backend"


def _resolve_domain_title(db: Session, domain_slug: str) -> str:
    """Resolve Vietnamese domain title via ContentCatalogPort."""
    try:
        topo = get_content_catalog_port(db).get_domain_topology(domain_slug)
        if topo is not None and topo.title:
            return topo.title
    except Exception as exc:
        logger.debug("Domain title lookup fallback for '%s': %s", domain_slug, exc)
    return domain_slug


def _sync_ebbinghaus_coalesced_reminder(db: Session, user_id: uuid.UUID) -> str | None:
    """Maintain a single rolling Ebbinghaus review reminder scoped to active goal domain."""
    active_lp = db.scalar(
        select(UserLearningPathModel)
        .where(
            UserLearningPathModel.user_id == user_id,
            UserLearningPathModel.status == "active",
        )
        .order_by(desc(UserLearningPathModel.updated_at))
        .limit(1)
    )
    is_se_adaptive = active_lp is not None and (
        getattr(active_lp, "path_mode", None) == "se_adaptive"
        or active_lp.goal_blueprint_slug == "fresher-se-core"
    )
    pref_domain = None if (active_lp is None or is_se_adaptive) else active_lp.domain_slug

    now = datetime.now(UTC)
    rows = db.scalars(
        select(UserNodeCompetencyModel).where(
            UserNodeCompetencyModel.user_id == user_id,
            UserNodeCompetencyModel.depth_level_norm >= 0.5,
        )
    ).all()
    due_rows = [(r, _compute_real_retention(r)) for r in rows if not _is_review_snoozed(r, now)]
    due_rows = [(r, ret) for r, ret in due_rows if ret < 0.60]

    # Cache single domain topology lookup for both active-domain filtering & Vietnamese titles
    title_by_slug: dict[str, str] = {}
    if pref_domain is not None and due_rows:
        topo = get_content_catalog_port(db).get_domain_topology(pref_domain)
        if topo is not None:
            title_by_slug = {n.concept_slug: n.title for n in topo.nodes}
            due_rows = [(r, ret) for r, ret in due_rows if r.concept_slug in title_by_slug]

    if not due_rows:
        db.execute(
            update(UserNotificationModel)
            .where(
                UserNotificationModel.user_id == user_id,
                UserNotificationModel.category == "spaced_review",
                UserNotificationModel.is_read.is_(False),
            )
            .values(is_read=True)
        )
        return pref_domain

    due_rows.sort(key=lambda item: item[1])
    first_slug = due_rows[0][0].concept_slug
    if pref_domain is not None and first_slug in title_by_slug:
        first_domain = pref_domain
        first_title = title_by_slug[first_slug]
    else:
        first_title, first_domain = _resolve_concept_meta(db, first_slug, preferred_domain=pref_domain)
    preview_titles = [
        title_by_slug[r.concept_slug]
        if (pref_domain is not None and r.concept_slug in title_by_slug)
        else _resolve_concept_meta(db, r.concept_slug, preferred_domain=pref_domain)[0]
        for r, _ in due_rows[:2]
    ]
    title = f"{len(due_rows)} chủ đề đến hạn củng cố trí nhớ"
    body = (
        f"Độ bền ghi nhớ Ebbinghaus đã giảm dưới 60% ở {len(due_rows)} chủ đề "
        f"(ưu tiên: {', '.join(preview_titles)}). Ôn tập nhanh 3 phút để kéo dài chu kỳ nhớ."
    )
    action_url = f"/domains/{first_domain}/concepts/{first_slug}/depth-probe?mode=spaced_review"
    dedupe_key = "ebbinghaus_active"

    # Close out any legacy daily spaced_review rows so there is only 1 active reminder
    db.execute(
        update(UserNotificationModel)
        .where(
            UserNotificationModel.user_id == user_id,
            UserNotificationModel.category == "spaced_review",
            UserNotificationModel.is_read.is_(False),
            UserNotificationModel.dedupe_key != dedupe_key,
        )
        .values(is_read=True)
    )

    existing = db.scalar(
        select(UserNotificationModel)
        .where(
            UserNotificationModel.user_id == user_id,
            UserNotificationModel.dedupe_key == dedupe_key,
        )
        .order_by(desc(UserNotificationModel.created_at))
        .limit(1)
    )
    if existing is not None:
        changed = existing.title != title or existing.action_url != action_url or existing.body != body
        if changed:
            prev_count = _parse_leading_count(existing.title or "")
            should_stay_read = (
                bool(existing.is_read)
                and prev_count is not None
                and len(due_rows) <= prev_count
            )
            existing.title = title[:160]
            existing.body = body[:1024]
            existing.action_url = action_url[:256]
            if not should_stay_read:
                existing.is_read = False
                existing.created_at = datetime.now(UTC)
        return pref_domain

    _ = first_title
    emit_user_notification(
        db,
        user_id=user_id,
        category="spaced_review",
        severity="warning",
        title=title,
        body=body,
        action_url=action_url,
        dedupe_key=dedupe_key,
        cooldown_hours=0,
    )
    return pref_domain


def list_user_notifications(
    db: Session,
    user: UserModel,
    *,
    limit: int = 25,
) -> dict[str, Any]:
    """Return latest persistent notifications + unread count for the authenticated learner."""
    with SqlAlchemyUnitOfWork(db).atomic_user_mutation(user.id):
        _auto_resolve_completed_action_notifications(db, user.id)
        pref_domain = _sync_ebbinghaus_coalesced_reminder(db, user.id)

    active_prefix = f"/domains/{pref_domain}/" if pref_domain is not None else None

    raw_items = db.scalars(
        select(UserNotificationModel)
        .where(UserNotificationModel.user_id == user.id)
        .order_by(desc(UserNotificationModel.created_at))
        .limit(50)
    ).all()
    filtered_items = [
        it
        for it in raw_items
        if not (
            active_prefix is not None
            and it.category in ("spaced_review", "lab_unlocked", "remediation")
            and it.action_url
            and it.action_url.startswith("/domains/")
            and not it.action_url.startswith(active_prefix)
        )
    ]
    filtered_items.sort(
        key=lambda it: (bool(it.is_read), -(it.created_at.timestamp() if it.created_at else 0.0))
    )
    items = filtered_items[: max(1, min(limit, 50))]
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
    concept_title: str | None = None,
    domain_completed: bool = False,
    se_phase1_completed: bool = False,
) -> None:
    """Emit deduplicated Vietnamese milestone notifications (Lab unlock, 100% Mastery, 100% Path)."""
    display_name = concept_title or concept_slug
    if depth_after >= 1.0:
        resolve_user_notifications_by_dedupe(
            db,
            user_id,
            [f"lab_unlock:{concept_slug}", f"remediation:{concept_slug}"],
        )
    elif depth_after >= 0.75:
        resolve_user_notifications_by_dedupe(db, user_id, [f"remediation:{concept_slug}"])

    if depth_before < 1.0 and depth_after >= 1.0:
        emit_user_notification(
            db,
            user_id=user_id,
            category="mastery_milestone",
            severity="success",
            title=f"Đạt Làm chủ (100% Mastery): {display_name}",
            body="Xuất sắc! Bạn đã hoàn thiện cả Kiểm tra Đào sâu 5 tầng và Engineering Lab cho chủ đề này.",
            action_url=f"/domains/{domain_slug}/roadmap",
            dedupe_key=f"mastery_100:{concept_slug}",
            cooldown_hours=720,
            is_read=True,
        )
    elif depth_before < 0.75 and depth_after >= 0.75 and has_lab:
        emit_user_notification(
            db,
            user_id=user_id,
            category="lab_unlocked",
            severity="info",
            title=f"Đã mở khóa Engineering Lab: {display_name}",
            body="Bạn vừa đạt mức Hiểu bản chất (>= 75%). Phòng thực hành lập trình đã sẵn sàng để bạn chinh phục mốc 100% Mastery.",
            action_url=f"/domains/{domain_slug}/concepts/{concept_slug}/code-sandbox",
            dedupe_key=f"lab_unlock:{concept_slug}",
            cooldown_hours=720,
        )

    if se_phase1_completed:
        emit_user_notification(
            db,
            user_id=user_id,
            category="phase_unlock",
            severity="success",
            title="Hoàn thành Pha 1 (6/6 Core Spine) · Mở khóa Pha 2",
            body="Chúc mừng bạn đã vững toàn bộ 6 nền tảng cốt lõi! Hãy chọn 1 trong 5 chuyên ngành chuyên sâu hoặc để AI Plumi tiếp tục dẫn đường.",
            action_url="/se-roadmap",
            dedupe_key="se_phase1_complete",
            cooldown_hours=720,
            is_read=False,
        )

    if domain_completed:
        is_se_goal = _is_se_adaptive_path(_get_active_lp(db, user_id))
        domain_title = "Kỹ sư Phần mềm Toàn diện" if is_se_goal else _resolve_domain_title(db, domain_slug)
        emit_user_notification(
            db,
            user_id=user_id,
            category="mastery_milestone",
            severity="success",
            title=f"Hoàn thành 100% lộ trình: {domain_title}",
            body="Bạn đã làm chủ toàn bộ chủ đề trong mục tiêu này. Hãy duy trì ôn tập định kỳ Ebbinghaus hoặc chọn mục tiêu SE tiếp theo.",
            action_url="/se-roadmap" if is_se_goal else f"/domains/{domain_slug}/roadmap",
            dedupe_key="domain_complete:se_adaptive" if is_se_goal else f"domain_complete:{domain_slug}",
            cooldown_hours=720,
            is_read=True,
        )


def _get_active_lp(db: Session, user_id: uuid.UUID) -> UserLearningPathModel | None:
    return db.scalar(
        select(UserLearningPathModel)
        .where(UserLearningPathModel.user_id == user_id, UserLearningPathModel.status == "active")
        .order_by(desc(UserLearningPathModel.updated_at)).limit(1)
    )


def _has_started_specialization(comps: Sequence[UserNodeCompetencyModel]) -> bool:
    return any(
        c.concept_slug not in _CORE_SPINE_SLUGS
        and (float(c.depth_level_norm) >= 0.25 or c.playbook_completed_at is not None)
        for c in comps
    )


def _is_se_adaptive_path(lp: UserLearningPathModel | None) -> bool:
    return lp is not None and (
        getattr(lp, "path_mode", None) == "se_adaptive" or lp.goal_blueprint_slug == "fresher-se-core"
    )


def resolve_active_learning_path_for_completion(
    db: Session, user_id: uuid.UUID, domain_slug: str
) -> UserLearningPathModel | None:
    """Prefer active se_adaptive path even when completing a node under a sub-cluster domain."""
    active_lp = _get_active_lp(db, user_id)
    if _is_se_adaptive_path(active_lp):
        return active_lp
    return db.scalar(
        select(UserLearningPathModel).where(
            UserLearningPathModel.user_id == user_id, UserLearningPathModel.domain_slug == domain_slug
        )
    )


def check_se_phase1_completed(
    db: Session, user_id: uuid.UUID, concept_slug: str, depth_before: float, depth_after: float
) -> bool:
    """Return True iff completing concept_slug just finished 6/6 Core Spine (before Phase 2 starts)."""
    if concept_slug not in _CORE_SPINE_SLUGS or depth_before >= 0.75 or depth_after < 0.75:
        return False
    if not _is_se_adaptive_path(_get_active_lp(db, user_id)):
        return False
    comps = db.scalars(
        select(UserNodeCompetencyModel).where(UserNodeCompetencyModel.user_id == user_id)
    ).all()
    if _has_started_specialization(comps):
        return False
    depth_by_slug = {c.concept_slug: float(c.depth_level_norm) for c in comps}
    return all(depth_by_slug.get(slug, 0.0) >= 0.75 for slug in _CORE_SPINE_SLUGS)
