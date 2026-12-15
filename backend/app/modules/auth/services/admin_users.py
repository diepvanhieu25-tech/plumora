"""Admin Users & RBAC management inside auth_svc bounded context (D-45)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.observability import emit_audit_event
from app.modules.auth.models import UserModel
from app.modules.auth.security import clear_user_token_revocation, revoke_user_tokens
from app.shared.events.internal_client import (
    invalidate_cohorts_cache,
    purge_user_cross_schema_data_internal,
    sync_user_cohort_internal,
)

ALLOWED_ROLES = frozenset({"learner", "expert", "admin"})
ALLOWED_COHORTS = frozenset({"pilot", "standard", "demo"})


class AdminPatchUserRequest(BaseModel):
    """Patch user role, cohort_type, or is_active status (admin only)."""

    role: str | None = Field(default=None, pattern="^(learner|expert|admin)$")
    cohort_type: str | None = Field(default=None, pattern="^(pilot|standard|demo)$")
    is_active: bool | None = None
    reason: str = Field(default="Admin RBAC update", min_length=1, max_length=255)


def serialize_admin_user(user: UserModel) -> dict[str, Any]:
    """Serialize user profile with verification provenance without ever exposing password_hash."""
    return {
        "id": str(user.id),
        "username": user.username,
        "email": getattr(user, "email", None),
        "email_verified": bool(getattr(user, "email_verified", True)),
        "auth_provider": getattr(user, "auth_provider", "local"),
        "display_name": user.display_name,
        "role": user.role,
        "cohort_type": user.cohort_type,
        "is_active": user.is_active,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at is not None else None,
        "created_at": user.created_at.isoformat(),
    }


def list_admin_users(
    db: Session,
    *,
    role: str | None = None,
    cohort_type: str | None = None,
    q: str | None = None,
) -> dict[str, Any]:
    """List users in auth_svc.users with optional role/cohort/search filters and accurate total."""
    stmt = select(UserModel)
    count_stmt = select(func.count()).select_from(UserModel)
    if role:
        stmt = stmt.where(UserModel.role == role)
        count_stmt = count_stmt.where(UserModel.role == role)
    if cohort_type:
        stmt = stmt.where(UserModel.cohort_type == cohort_type)
        count_stmt = count_stmt.where(UserModel.cohort_type == cohort_type)
    q_clean = q.strip().lower() if q else ""
    if q_clean:
        search_expr = (
            func.lower(UserModel.username).contains(q_clean)
            | func.lower(UserModel.display_name).contains(q_clean)
            | func.lower(func.coalesce(UserModel.email, "")).contains(q_clean)
        )
        stmt = stmt.where(search_expr)
        count_stmt = count_stmt.where(search_expr)

    total = int(db.scalar(count_stmt) or 0)
    rows = db.scalars(stmt.order_by(UserModel.created_at.desc()).limit(500)).all()
    return {
        "total": total,
        "users": [serialize_admin_user(u) for u in rows],
    }


def patch_admin_user(
    db: Session,
    *,
    target_user_id: uuid.UUID,
    actor_id: uuid.UUID,
    payload: AdminPatchUserRequest,
) -> dict[str, Any]:
    """Update a user's role, cohort_type, or is_active with audit logging and self-lock guard."""
    target = db.get(UserModel, target_user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "USER_NOT_FOUND", "message": "User not found."},
        )

    if target.id == actor_id and payload.is_active is False:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "SELF_DEACTIVATION_FORBIDDEN",
                "message": "Admin không thể tự khóa tài khoản của chính mình.",
            },
        )
    if target.id == actor_id and payload.role is not None and payload.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "SELF_DEMOTION_FORBIDDEN",
                "message": "Admin không thể tự hạ quyền quản trị của chính mình.",
            },
        )

    changes: dict[str, Any] = {}
    if payload.role is not None and payload.role in ALLOWED_ROLES and payload.role != target.role:
        changes["role"] = {"from": target.role, "to": payload.role}
        target.role = payload.role
    if (
        payload.cohort_type is not None
        and payload.cohort_type in ALLOWED_COHORTS
        and payload.cohort_type != target.cohort_type
    ):
        changes["cohort_type"] = {"from": target.cohort_type, "to": payload.cohort_type}
        target.cohort_type = payload.cohort_type
    if payload.is_active is not None and payload.is_active != target.is_active:
        changes["is_active"] = {"from": target.is_active, "to": payload.is_active}
        target.is_active = payload.is_active

    db.commit()
    db.refresh(target)
    if "role" in changes:
        revoke_user_tokens(target.id)
    if "is_active" in changes:
        if target.is_active:
            if "role" not in changes:
                clear_user_token_revocation(target.id)
        else:
            revoke_user_tokens(target.id)
    if "cohort_type" in changes:
        invalidate_cohorts_cache()
        sync_user_cohort_internal(target.id, target.cohort_type, db=db)
    emit_audit_event(
        action="admin.patch_user",
        actor_id=str(actor_id),
        role="admin",
        resource=f"user:{target.id}",
        outcome="success",
        details={"changes": changes, "reason": payload.reason},
    )
    return {
        "user": serialize_admin_user(target),
        "changes": changes,
    }


def delete_admin_user(
    db: Session,
    *,
    target_user_id: uuid.UUID,
    actor_id: uuid.UUID,
) -> dict[str, Any]:
    """Delete any non-admin learner or expert account cleanly with audit logging (D-66/D-68)."""
    target = db.get(UserModel, target_user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error_code": "USER_NOT_FOUND", "message": "User not found."},
        )
    if target.id == actor_id:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "error_code": "SELF_DELETE_FORBIDDEN",
                "message": "Admin không thể tự xóa tài khoản của chính mình.",
            },
        )
    if target.role == "admin":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error_code": "PROTECTED_ACCOUNT",
                "message": "Không thể xóa tài khoản Quản trị viên.",
            },
        )

    username = target.username
    try:
        purged_counts = purge_user_cross_schema_data_internal(target_user_id, db=db)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={
                "error_code": "USER_PURGE_FAILED",
                "message": "Không thể dọn sạch dữ liệu liên service của người dùng; chưa xóa tài khoản.",
            },
        ) from exc

    db.delete(target)
    db.commit()
    invalidate_cohorts_cache()
    revoke_user_tokens(target_user_id)
    emit_audit_event(
        action="admin.delete_user",
        actor_id=str(actor_id),
        role="admin",
        resource=f"user:{target_user_id}",
        outcome="success",
        details={"username": username, "purged_counts": purged_counts},
    )
    return {
        "deleted_user_id": str(target_user_id),
        "username": username,
    }
