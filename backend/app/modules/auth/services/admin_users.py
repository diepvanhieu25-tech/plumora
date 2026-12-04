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

ALLOWED_ROLES = frozenset({"learner", "expert", "admin"})
ALLOWED_COHORTS = frozenset({"pilot", "standard", "demo"})


class AdminPatchUserRequest(BaseModel):
    """Patch user role, cohort_type, or is_active status (admin only)."""

    role: str | None = Field(default=None, pattern="^(learner|expert|admin)$")
    cohort_type: str | None = Field(default=None, pattern="^(pilot|standard|demo)$")
    is_active: bool | None = None
    reason: str = Field(default="Admin RBAC update", min_length=1, max_length=255)


def serialize_admin_user(user: UserModel) -> dict[str, Any]:
    """Serialize user profile without ever exposing password_hash."""
    return {
        "id": str(user.id),
        "username": user.username,
        "display_name": user.display_name,
        "role": user.role,
        "cohort_type": user.cohort_type,
        "is_active": user.is_active,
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
        search_expr = func.lower(UserModel.username).contains(q_clean) | func.lower(
            UserModel.display_name
        ).contains(q_clean)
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
