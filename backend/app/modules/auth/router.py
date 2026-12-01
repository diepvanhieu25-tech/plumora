"""FastAPI HTTP endpoints for user authentication (PL-AUTH-01, D-11, PL3-ROLE-01)."""

from __future__ import annotations

import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from app.core.config import settings
from app.core.observability import emit_audit_event
from app.dependencies import require_internal_service
from app.dependencies.db import DbSession
from app.modules.auth.models import UserModel
from app.modules.auth.rbac import require_roles
from app.modules.auth.repository import UserRepository
from app.modules.auth.schemas import LoginRequest, RegisterRequest, serialize_user
from app.modules.auth.security import (
    create_access_token,
    extract_all_raw_tokens,
    extract_current_user,
    hash_password,
    revoke_token,
    set_auth_cookie,
    verify_password,
)
from app.modules.auth.services import (
    AdminPatchUserRequest,
    list_admin_users,
    patch_admin_user,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
admin_users_router = APIRouter(prefix="/api/v2/admin/users", tags=["admin_users"])
AdminUser = Annotated[UserModel, Depends(require_roles("admin"))]


@router.post("/register")
def register_user(
    payload: RegisterRequest,
    db: DbSession,
) -> JSONResponse:
    """Register a new learner account strictly inside auth_svc.users (PL-AUTH-01, Decision A1)."""
    repo = UserRepository(db)
    if repo.get_by_username(payload.username) is not None:
        return JSONResponse(
            status_code=409,
            content={
                "error_code": "USERNAME_TAKEN",
                "message": "Tên đăng nhập này đã tồn tại trong hệ thống.",
                "details": {"username": payload.username},
            },
        )

    user = repo.create(
        username=payload.username,
        display_name=payload.display_name,
        password_hash=hash_password(payload.password),
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return JSONResponse(
            status_code=409,
            content={
                "error_code": "USERNAME_TAKEN",
                "message": "Tên đăng nhập này đã tồn tại trong hệ thống.",
                "details": {"username": payload.username},
            },
        )

    db.refresh(user)
    token = create_access_token(user.id, user.username, role=user.role)
    res = JSONResponse(
        status_code=201,
        content={"user": serialize_user(user), "access_token": token},
    )
    set_auth_cookie(res, token)
    return res


@router.post("/login")
def login_user(
    payload: LoginRequest,
    db: DbSession,
) -> JSONResponse:
    """Authenticate an account using Argon2id and issue HttpOnly session cookie."""
    user = UserRepository(db).get_by_username(payload.username)
    if user is None or not verify_password(payload.password, user.password_hash):
        emit_audit_event(
            action="auth.login",
            actor_id=str(user.id) if user else None,
            role=getattr(user, "role", None) if user else None,
            resource="/api/v1/auth/login",
            outcome="failed",
            details={"username": payload.username, "portal": payload.portal},
        )
        return JSONResponse(
            status_code=401,
            content={
                "error_code": "INVALID_CREDENTIALS",
                "message": "Tên đăng nhập hoặc mật khẩu không chính xác.",
                "details": {},
            },
        )

    if not getattr(user, "is_active", True):
        emit_audit_event(
            action="auth.login",
            actor_id=str(user.id),
            role=getattr(user, "role", None),
            resource="/api/v1/auth/login",
            outcome="denied",
            details={"reason": "account_disabled"},
        )
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "ACCOUNT_DISABLED",
                "message": "Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.",
                "details": {},
            },
        )

    user_role = getattr(user, "role", "learner")
    if payload.portal == "admin" and user_role != "admin":
        emit_audit_event(
            action="auth.login",
            actor_id=str(user.id),
            role=user_role,
            resource="/api/v1/auth/login",
            outcome="denied",
            details={"portal": payload.portal},
        )
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Tài khoản không có quyền truy cập Cổng Quản trị (Admin).",
                "details": {"role": user_role, "portal": payload.portal},
            },
        )
    if payload.portal == "expert" and user_role not in ("expert", "admin"):
        emit_audit_event(
            action="auth.login",
            actor_id=str(user.id),
            role=user_role,
            resource="/api/v1/auth/login",
            outcome="denied",
            details={"portal": payload.portal},
        )
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Tài khoản không có quyền truy cập Cổng Chuyên gia (Expert).",
                "details": {"role": user_role, "portal": payload.portal},
            },
        )
    if payload.portal == "learner" and user_role != "learner":
        emit_audit_event(
            action="auth.login",
            actor_id=str(user.id),
            role=user_role,
            resource="/api/v1/auth/login",
            outcome="denied",
            details={"portal": payload.portal},
        )
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Tài khoản Quản trị/Chuyên gia vui lòng đăng nhập tại cổng riêng (/backoffice/login).",
                "details": {"role": user_role, "portal": payload.portal},
            },
        )

    token = create_access_token(user.id, user.username, role=user.role)
    emit_audit_event(
        action="auth.login",
        actor_id=str(user.id),
        role=user_role,
        resource="/api/v1/auth/login",
        outcome="success",
        details={"portal": payload.portal},
    )
    res = JSONResponse(
        status_code=200,
        content={"user": serialize_user(user), "access_token": token},
    )
    set_auth_cookie(res, token)
    return res


@router.post("/logout")
def logout_user(
    request: Request,
    db: DbSession,
) -> JSONResponse:
    """Revoke the JWT token (Redis JTI blocklist + local fallback) and clear session cookies."""
    user = extract_current_user(request, db)
    if user is None:
        return JSONResponse(
            status_code=401,
            content={
                "error_code": "AUTH_REQUIRED",
                "message": "Vui lòng đăng nhập để thực hiện thao tác này.",
                "details": {},
            },
        )
    for token in extract_all_raw_tokens(request):
        revoke_token(token)
    res = JSONResponse(status_code=200, content={"logged_out": True})
    res.delete_cookie(
        key=settings.effective_session_cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite="lax",
    )
    res.delete_cookie(key="plumora_session", path="/", httponly=True, samesite="lax")
    res.delete_cookie(
        key="__Host-plumora_session",
        path="/",
        secure=True,
        httponly=True,
        samesite="lax",
    )
    return res


@router.get("/me")
def get_me(
    request: Request,
    db: DbSession,
) -> JSONResponse:
    """Return the authenticated user profile or 401 AUTH_REQUIRED."""
    user = extract_current_user(request, db)
    if user is None:
        return JSONResponse(
            status_code=401,
            content={
                "error_code": "AUTH_REQUIRED",
                "message": "Phiên làm việc chưa xác thực hoặc đã hết hạn.",
                "details": {},
            },
        )
    return JSONResponse(status_code=200, content=serialize_user(user))


@router.get("/internal/users", dependencies=[Depends(require_internal_service)])
def get_internal_users(db: DbSession) -> dict[str, Any]:
    """Internal read-only user directory for Pilot Study aggregation across microservices."""
    return list_admin_users(db)


@admin_users_router.get("")
def get_admin_users(
    _admin: AdminUser,
    db: DbSession,
    role: str | None = Query(default=None),
    cohort_type: str | None = Query(default=None),
) -> dict[str, Any]:
    """List accounts in auth_svc.users (admin only)."""
    return list_admin_users(db, role=role, cohort_type=cohort_type)


@admin_users_router.patch("/{user_id}")
def update_admin_user(
    user_id: uuid.UUID,
    admin: AdminUser,
    payload: AdminPatchUserRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Update a user's role, cohort_type, or is_active flag with audit logging (admin only)."""
    return patch_admin_user(db, target_user_id=user_id, actor_id=admin.id, payload=payload)
