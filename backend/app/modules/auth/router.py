"""FastAPI HTTP endpoints for user authentication (PL-AUTH-01, D-11, PL3-ROLE-01, D-50)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.exc import IntegrityError

from app.core.config import settings
from app.core.observability import emit_audit_event
from app.dependencies import require_internal_service
from app.dependencies.db import DbSession
from app.modules.auth.models import UserModel
from app.modules.auth.rbac import require_roles
from app.modules.auth.repository import UserRepository
from app.modules.auth.schemas import (
    LoginRequest,
    RegisterRequest,
    ResendVerificationRequest,
    VerifyEmailRequest,
    serialize_user,
)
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
    AdminCreateStaffRequest,
    AdminPatchUserRequest,
    create_admin_staff_user,
    delete_admin_user,
    list_admin_users,
    patch_admin_user,
)
from app.modules.auth.services.email_sender import mask_email
from app.modules.auth.services.email_verification import (
    check_and_mark_resend_cooldown,
    consume_verification_otp,
    consume_verification_token,
    issue_and_send_verification,
)
from app.modules.auth.services.oauth_service import (
    build_oauth_authorize_url,
    exchange_oauth_profile,
    generate_unique_username,
    get_auth_providers_status,
    resolve_or_create_oauth_learner,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
admin_users_router = APIRouter(prefix="/api/v2/admin/users", tags=["admin_users"])
AdminUser = Annotated[UserModel, Depends(require_roles("admin"))]


@router.get("/providers")
@router.get("/oauth/providers")
def get_providers() -> dict[str, bool]:
    """Report active OAuth & SMTP providers configured on the server (D-50, D-77)."""
    return get_auth_providers_status()


@router.get("/session-status")
def get_session_status(request: Request, db: DbSession) -> JSONResponse:
    """Return 200 {authenticated: bool, user?} to avoid noisy browser 401 console errors on public pages."""
    user = extract_current_user(request, db)
    if user is None:
        return JSONResponse(status_code=200, content={"authenticated": False, "user": None})
    return JSONResponse(
        status_code=200,
        content={"authenticated": True, "user": serialize_user(user)},
    )


@router.post("/register")
def register_user(
    payload: RegisterRequest,
    db: DbSession,
) -> JSONResponse:
    """Register a learner via email (with Gmail SMTP verification) or legacy username (D-11, D-50, D-82)."""
    if not settings.allow_local_register:
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "LOCAL_REGISTER_DISABLED",
                "message": "Đăng ký trực tiếp bằng mật khẩu đang tạm khóa trong đợt thử nghiệm. Vui lòng đăng nhập bằng Google.",
                "details": {},
            },
        )
    configured_invite = settings.pilot_invite_code.strip()
    if settings.require_pilot_invite_code:
        import hmac

        supplied = (payload.pilot_code or "").strip()
        if not configured_invite or not supplied or not hmac.compare_digest(configured_invite, supplied):
            return JSONResponse(
                status_code=403,
                content={
                    "error_code": "PILOT_INVITE_REQUIRED",
                    "message": "Đợt thử nghiệm yêu cầu mã mời Pilot hợp lệ để tạo tài khoản mới.",
                    "details": {},
                },
            )

    repo = UserRepository(db)
    email = payload.email
    if email is None and settings.app_env.strip().lower() == "production":
        return JSONResponse(status_code=422, content={"error_code": "EMAIL_REQUIRED_IN_PRODUCTION", "message": "Môi trường production bắt buộc nhập địa chỉ email để xác thực OTP 6 số.", "details": {}})
    if email is not None and repo.get_by_email(email) is not None:
        return JSONResponse(
            status_code=409,
            content={
                "error_code": "EMAIL_ALREADY_EXISTS",
                "message": "Địa chỉ email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.",
                "details": {"email": email},
            },
        )

    username = payload.username or generate_unique_username(db, email or payload.display_name)
    if repo.get_by_username(username) is not None:
        return JSONResponse(
            status_code=409,
            content={
                "error_code": "USERNAME_TAKEN",
                "message": "Tên đăng nhập này đã tồn tại trong hệ thống.",
                "details": {"username": username},
            },
        )

    requires_verification = email is not None
    from app.modules.auth.security import resolve_signup_cohort

    user = repo.create(
        username=username,
        display_name=payload.display_name,
        password_hash=hash_password(payload.password),
        email=email,
        email_verified=not requires_verification,
        auth_provider="local",
        cohort_type=resolve_signup_cohort(payload.pilot_code, settings),
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return JSONResponse(
            status_code=409,
            content={
                "error_code": "EMAIL_ALREADY_EXISTS" if email else "USERNAME_TAKEN",
                "message": "Email hoặc tên đăng nhập này đã tồn tại trong hệ thống.",
                "details": {},
            },
        )

    db.refresh(user)
    if requires_verification:
        delivery = issue_and_send_verification(db, user)
        emit_audit_event(
            action="auth.register_email",
            actor_id=str(user.id),
            role=user.role,
            resource="/api/v1/auth/register",
            outcome="verification_sent" if delivery["delivered"] else "delivery_failed",
            details={"provider": delivery["provider"]},
        )
        return JSONResponse(
            status_code=201,
            content={
                "status": "verification_required",
                "verification_required": True,
                "email_masked": delivery["email_masked"],
                "resend_cooldown_s": delivery["resend_cooldown_s"],
                "delivered": delivery["delivered"],
                "delivery_provider": delivery["provider"],
                "user": serialize_user(user),
            },
        )

    token = create_access_token(user.id, user.username, role=user.role)
    res = JSONResponse(
        status_code=201,
        content={
            "status": "authenticated",
            "verification_required": False,
            "user": serialize_user(user),
            "access_token": token,
        },
    )
    set_auth_cookie(res, token)
    return res


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: DbSession) -> JSONResponse:
    """Verify one-time 6-digit OTP or backup URL token, activate account, and issue HttpOnly session."""
    if payload.otp_code and payload.email:
        user, err_code = consume_verification_otp(db, payload.email, payload.otp_code)
        if err_code == "OTP_TOO_MANY_ATTEMPTS":
            return JSONResponse(
                status_code=429,
                content={
                    "error_code": "OTP_TOO_MANY_ATTEMPTS",
                    "message": "Bạn đã nhập sai mã quá 5 lần. Vui lòng bấm Gửi lại email xác thực để nhận mã mới.",
                    "details": {},
                },
            )
        if user is None:
            return JSONResponse(
                status_code=400,
                content={
                    "error_code": "OTP_INVALID_OR_EXPIRED",
                    "message": "Mã xác thực 6 số không đúng hoặc đã hết hạn (quá 30 phút).",
                    "details": {},
                },
            )
    else:
        user = consume_verification_token(db, payload.token or "")
        if user is None:
            return JSONResponse(
                status_code=400,
                content={
                    "error_code": "TOKEN_EXPIRED_OR_INVALID",
                    "message": "Liên kết xác thực không hợp lệ hoặc đã hết hạn (quá 30 phút). Vui lòng yêu cầu gửi lại email mới.",
                    "details": {},
                },
            )
    if not user.is_active:
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "ACCOUNT_DISABLED",
                "message": "Tài khoản này đã bị vô hiệu hóa.",
                "details": {},
            },
        )
    token = create_access_token(user.id, user.username, role=user.role)
    emit_audit_event(
        action="auth.verify_email",
        actor_id=str(user.id),
        role=user.role,
        resource="/api/v1/auth/verify-email",
        outcome="success",
    )
    res = JSONResponse(
        status_code=200,
        content={
            "verified": True,
            "user": serialize_user(user),
            "access_token": token,
            "next_path": "/onboarding/discover",
        },
    )
    set_auth_cookie(res, token)
    return res


@router.post("/resend-verification")
def resend_verification(payload: ResendVerificationRequest, db: DbSession) -> JSONResponse:
    """Resend email verification link with 60s cooldown rate limiting (D-50)."""
    allowed, retry_after = check_and_mark_resend_cooldown(payload.email)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "error_code": "RESEND_COOLDOWN",
                "message": f"Vui lòng đợi {retry_after} giây trước khi gửi lại email xác thực.",
                "details": {"retry_after_s": retry_after},
            },
        )
    user = UserRepository(db).get_by_email(payload.email)
    uniform_provider = "smtp" if getattr(settings, "smtp_host", "") else "console_fallback"
    uniform_body = {
        "sent": True,
        "resend_cooldown_s": 60,
        "delivery_provider": uniform_provider,
        "message": "Nếu địa chỉ email tồn tại và chưa xác thực, chúng tôi đã gửi lại mã xác thực 6 số mới.",
    }
    if user is None or user.email_verified:
        return JSONResponse(status_code=200, content=uniform_body)
    issue_and_send_verification(db, user)
    return JSONResponse(status_code=200, content=uniform_body)


@router.get("/oauth/{provider}/start")
def oauth_start(
    provider: str,
    pilot_code: str | None = Query(default=None, max_length=64),
) -> Any:
    """Start Google or GitHub OAuth 2.0 + PKCE authorization redirect (D-50)."""
    try:
        url = build_oauth_authorize_url(provider, pilot_code=pilot_code)
    except (ValueError, RuntimeError) as exc:
        origin = settings.frontend_origin.rstrip("/")
        return RedirectResponse(
            url=f"{origin}/login?oauth_error={quote(str(exc))}",
            status_code=302,
        )
    return RedirectResponse(url=url, status_code=302)


@router.get("/oauth/{provider}/callback")
def oauth_callback(
    provider: str,
    db: DbSession,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
) -> RedirectResponse:
    """Handle Google/GitHub OAuth callback, link/create learner, issue cookie & redirect (D-50)."""
    origin = settings.frontend_origin.rstrip("/")
    if error or not code or not state:
        msg = "Bạn đã hủy đăng nhập hoặc nhà cung cấp OAuth từ chối cấp quyền."
        return RedirectResponse(url=f"{origin}/login?oauth_error={quote(msg)}", status_code=302)

    try:
        profile = exchange_oauth_profile(provider, code=code, state=state)
        user, is_new = resolve_or_create_oauth_learner(db, profile)
    except (ValueError, PermissionError) as exc:
        return RedirectResponse(url=f"{origin}/login?oauth_error={quote(str(exc))}", status_code=302)
    except Exception:
        msg = "Không thể hoàn tất xác thực với nhà cung cấp OAuth. Vui lòng thử lại."
        return RedirectResponse(url=f"{origin}/login?oauth_error={quote(msg)}", status_code=302)

    token = create_access_token(user.id, user.username, role=user.role)
    user.last_login_at = datetime.now(UTC)
    db.commit()
    emit_audit_event(
        action="auth.oauth_login",
        actor_id=str(user.id),
        role=user.role,
        resource=f"/api/v1/auth/oauth/{provider}/callback",
        outcome="success",
        details={"provider": provider, "is_new_user": is_new},
    )
    target = f"{origin}/onboarding/discover" if is_new else f"{origin}/domains"
    res = RedirectResponse(url=target, status_code=302)
    set_auth_cookie(res, token)
    return res


@router.post("/login")
def login_user(
    payload: LoginRequest,
    db: DbSession,
) -> JSONResponse:
    """Authenticate via email or username using Argon2id and issue HttpOnly session cookie."""
    user = UserRepository(db).get_by_identifier(payload.username)
    if user is None or not user.password_hash or not verify_password(payload.password, user.password_hash):
        emit_audit_event(
            action="auth.login",
            actor_id=str(user.id) if user else None,
            role=getattr(user, "role", None) if user else None,
            resource="/api/v1/auth/login",
            outcome="failed",
            details={"identifier": payload.username, "portal": payload.portal},
        )
        return JSONResponse(
            status_code=401,
            content={
                "error_code": "INVALID_CREDENTIALS",
                "message": "Email/tên đăng nhập hoặc mật khẩu không chính xác.",
                "details": {},
            },
        )

    if not getattr(user, "is_active", True):
        return JSONResponse(status_code=403, content={"error_code": "ACCOUNT_DISABLED", "message": "Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.", "details": {}})

    if user.email and not getattr(user, "email_verified", True):
        provider = "smtp" if getattr(settings, "smtp_host", "") else "console_fallback"
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "EMAIL_NOT_VERIFIED",
                "message": "Tài khoản chưa được xác thực email. Vui lòng nhập mã xác thực 6 số đã gửi tới hộp thư hoặc yêu cầu gửi lại mã mới.",
                "details": {"email": user.email, "email_masked": mask_email(user.email), "delivery_provider": provider},
            },
        )

    user_role = getattr(user, "role", "learner")
    if payload.portal == "admin" and user_role != "admin":
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Tài khoản không có quyền truy cập Cổng Quản trị (Admin).",
                "details": {"role": user_role, "portal": payload.portal},
            },
        )
    if payload.portal == "expert" and user_role not in ("expert", "admin"):
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Tài khoản không có quyền truy cập Cổng Chuyên gia (Expert).",
                "details": {"role": user_role, "portal": payload.portal},
            },
        )
    if payload.portal == "learner" and user_role != "learner":
        return JSONResponse(
            status_code=403,
            content={
                "error_code": "FORBIDDEN_ROLE",
                "message": "Tài khoản Quản trị/Chuyên gia vui lòng đăng nhập tại cổng riêng (/backoffice/login).",
                "details": {"role": user_role, "portal": payload.portal},
            },
        )

    token = create_access_token(user.id, user.username, role=user.role)
    user.last_login_at = datetime.now(UTC)
    db.commit()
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
def logout_user(request: Request, db: DbSession) -> JSONResponse:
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
def get_me(request: Request, db: DbSession) -> JSONResponse:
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
    q: str | None = Query(default=None),
) -> dict[str, Any]:
    """List accounts in auth_svc.users (admin only)."""
    return list_admin_users(db, role=role, cohort_type=cohort_type, q=q)


@admin_users_router.post("", status_code=201)
def create_admin_user(
    admin: AdminUser,
    payload: AdminCreateStaffRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Create a staff (expert or admin) account cleanly with audit logging (admin only)."""
    return create_admin_staff_user(db, actor_id=admin.id, payload=payload)


@admin_users_router.patch("/{user_id}")
def update_admin_user(
    user_id: uuid.UUID,
    admin: AdminUser,
    payload: AdminPatchUserRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Update a user's role, cohort_type, or is_active flag with audit logging (admin only)."""
    return patch_admin_user(db, target_user_id=user_id, actor_id=admin.id, payload=payload)


@admin_users_router.delete("/{user_id}")
def remove_admin_user(
    user_id: uuid.UUID,
    admin: AdminUser,
    db: DbSession,
) -> dict[str, Any]:
    """Delete any non-admin user account (excluding self) cleanly (admin only)."""
    return delete_admin_user(db, target_user_id=user_id, actor_id=admin.id)
