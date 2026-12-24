"""Google & GitHub OAuth 2.0 + PKCE (S256) authentication service (D-50)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
import uuid
from typing import Any
from urllib.parse import urlencode

import httpx
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.db.redis_pool import get_redis_client
from app.modules.auth.models import UserModel, UserOAuthIdentityModel
from app.modules.auth.repository import UserRepository
from app.modules.auth.security import resolve_signup_cohort

logger = logging.getLogger(__name__)

_OAUTH_STATE_TTL_S = 300
_MEM_OAUTH_STATES: dict[str, tuple[float, dict[str, str]]] = {}

_GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
_GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"  # noqa: S105
_GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"

_GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize"
_GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"  # noqa: S105
_GITHUB_USER_URL = "https://api.github.com/user"
_GITHUB_EMAILS_URL = "https://api.github.com/user/emails"


def get_auth_providers_status(app_settings: Settings | None = None) -> dict[str, bool]:
    """Report which OAuth, email & local signup providers are configured in the environment."""
    cfg = app_settings if app_settings is not None else settings
    return {
        "google_enabled": bool(cfg.oauth_google_client_id.strip() and cfg.oauth_google_client_secret.strip()),
        "github_enabled": bool(cfg.oauth_github_client_id.strip() and cfg.oauth_github_client_secret.strip()),
        "smtp_enabled": bool(
            cfg.smtp_host.strip() and cfg.smtp_user.strip() and cfg.smtp_password.strip()
        ),
        "local_register_enabled": bool(cfg.allow_local_register),
        "require_pilot_invite_code": bool(cfg.require_pilot_invite_code),
    }


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _store_oauth_state(state: str, payload: dict[str, str]) -> None:
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.5)
        client.set(f"plumora:oauth_state:{state}", json.dumps(payload), ex=_OAUTH_STATE_TTL_S)
        return
    except RedisError:
        pass
    now = time.time()
    for k in [k for k, (exp, _) in _MEM_OAUTH_STATES.items() if exp < now]:
        _MEM_OAUTH_STATES.pop(k, None)
    _MEM_OAUTH_STATES[state] = (now + _OAUTH_STATE_TTL_S, payload)


def _consume_oauth_state(state: str) -> dict[str, str] | None:
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.5)
        key = f"plumora:oauth_state:{state}"
        getdel = getattr(client, "getdel", None)
        if callable(getdel):
            raw = getdel(key)
        else:
            raw = client.get(key)
            if raw is not None:
                client.delete(key)
        if raw is not None:
            data = json.loads(str(raw))
            if isinstance(data, dict):
                return {str(k): str(v) for k, v in data.items()}
            return None
    except RedisError:
        pass
    entry = _MEM_OAUTH_STATES.pop(state, None)
    if entry is None:
        return None
    exp, data = entry
    if exp < time.time():
        return None
    return data


def _callback_url(provider: str, cfg: Settings) -> str:
    origin = cfg.frontend_origin.rstrip("/")
    return f"{origin}/api/v1/auth/oauth/{provider}/callback"


def build_oauth_authorize_url(
    provider: str,
    app_settings: Settings | None = None,
    pilot_code: str | None = None,
) -> str:
    """Generate CSRF state + PKCE verifier, persist in Redis, and return provider authorize URL."""
    cfg = app_settings if app_settings is not None else settings
    if provider not in ("google", "github"):
        raise ValueError("Unsupported OAuth provider.")

    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = _pkce_challenge(verifier)
    redirect_uri = _callback_url(provider, cfg)
    resolved_cohort = resolve_signup_cohort(pilot_code, cfg)
    configured_invite = cfg.pilot_invite_code.strip()
    supplied_invite = (pilot_code or "").strip()
    pilot_code_valid = bool(
        configured_invite and supplied_invite and hmac.compare_digest(configured_invite, supplied_invite)
    )

    _store_oauth_state(
        state,
        {
            "provider": provider,
            "code_verifier": verifier,
            "redirect_uri": redirect_uri,
            "cohort_type": resolved_cohort,
            "pilot_code_valid": "1" if pilot_code_valid else "0",
        },
    )

    if provider == "google":
        client_id = cfg.oauth_google_client_id.strip()
        if not client_id or not cfg.oauth_google_client_secret.strip():
            raise RuntimeError("Google OAuth chưa được cấu hình trên máy chủ.")
        params = {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
        return f"{_GOOGLE_AUTH_URL}?{urlencode(params)}"

    client_id = cfg.oauth_github_client_id.strip()
    if not client_id or not cfg.oauth_github_client_secret.strip():
        raise RuntimeError("GitHub OAuth chưa được cấu hình trên máy chủ.")
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": "read:user user:email",
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
    }
    return f"{_GITHUB_AUTH_URL}?{urlencode(params)}"


def exchange_oauth_profile(
    provider: str,
    *,
    code: str,
    state: str,
    app_settings: Settings | None = None,
) -> dict[str, Any]:
    """Validate CSRF state, exchange authorization code with PKCE, and return verified profile."""
    cfg = app_settings if app_settings is not None else settings
    saved = _consume_oauth_state(state)
    if saved is None or saved.get("provider") != provider:
        raise ValueError("Phiên xác thực OAuth đã hết hạn hoặc không hợp lệ. Vui lòng thử lại.")

    verifier = saved["code_verifier"]
    redirect_uri = saved["redirect_uri"]

    with httpx.Client(timeout=12.0) as client:
        if provider == "google":
            tok_resp = client.post(
                _GOOGLE_TOKEN_URL,
                data={
                    "client_id": cfg.oauth_google_client_id.strip(),
                    "client_secret": cfg.oauth_google_client_secret.strip(),
                    "code": code,
                    "code_verifier": verifier,
                    "grant_type": "authorization_code",
                    "redirect_uri": redirect_uri,
                },
            )
            tok_resp.raise_for_status()
            access_token = str(tok_resp.json().get("access_token") or "")
            if not access_token:
                raise ValueError("Không nhận được access token từ Google.")
            ui_resp = client.get(
                _GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            ui_resp.raise_for_status()
            info = ui_resp.json()
            return {
                "provider": "google",
                "provider_user_id": str(info.get("sub") or ""),
                "email": str(info.get("email") or "").strip().lower() or None,
                "email_verified": bool(info.get("email_verified", False)),
                "display_name": str(info.get("name") or info.get("email") or "Plumora Learner").strip()[:64],
                "avatar_url": str(info.get("picture") or "")[:512] or None,
                "cohort_type": str(saved.get("cohort_type") or resolve_signup_cohort(None, cfg)),
                "pilot_code_valid": saved.get("pilot_code_valid") == "1",
            }

        # GitHub
        tok_resp = client.post(
            _GITHUB_TOKEN_URL,
            headers={"Accept": "application/json"},
            data={
                "client_id": cfg.oauth_github_client_id.strip(),
                "client_secret": cfg.oauth_github_client_secret.strip(),
                "code": code,
                "code_verifier": verifier,
                "redirect_uri": redirect_uri,
            },
        )
        tok_resp.raise_for_status()
        access_token = str(tok_resp.json().get("access_token") or "")
        if not access_token:
            raise ValueError("Không nhận được access token từ GitHub.")
        gh_headers = {
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/vnd.github+json",
        }
        user_resp = client.get(_GITHUB_USER_URL, headers=gh_headers)
        user_resp.raise_for_status()
        info = user_resp.json()
        email = str(info.get("email") or "").strip().lower() or None
        email_verified = False
        try:
            emails_resp = client.get(_GITHUB_EMAILS_URL, headers=gh_headers)
            if emails_resp.status_code == 200:
                emails_list = emails_resp.json()
                if isinstance(emails_list, list):
                    primary = next(
                        (e for e in emails_list if e.get("primary") and e.get("verified")),
                        None,
                    ) or next((e for e in emails_list if e.get("verified")), None)
                    if primary and primary.get("email"):
                        email = str(primary["email"]).strip().lower()
                        email_verified = True
        except httpx.HTTPError:
            logger.warning("Failed to fetch GitHub /user/emails; falling back to profile email.")

        return {
            "provider": "github",
            "provider_user_id": str(info.get("id") or ""),
            "email": email,
            "email_verified": email_verified,
            "display_name": str(info.get("name") or info.get("login") or "Plumora Learner").strip()[:64],
            "avatar_url": str(info.get("avatar_url") or "")[:512] or None,
            "cohort_type": str(saved.get("cohort_type") or resolve_signup_cohort(None, cfg)),
            "pilot_code_valid": saved.get("pilot_code_valid") == "1",
        }


def generate_unique_username(db: Session, seed_text: str) -> str:
    """Derive a clean, unique alphanumeric_underscore username (3..32 chars) from email/name."""
    base = re.sub(r"[^a-zA-Z0-9_]", "_", seed_text.split("@", 1)[0].lower()).strip("_")
    base = re.sub(r"_+", "_", base)[:22]
    if len(base) < 3:
        base = f"learner_{base or 'user'}"
    repo = UserRepository(db)
    if repo.get_by_username(base) is None:
        return base
    for _ in range(10):
        cand = f"{base[:24]}_{secrets.token_hex(3)}"
        if repo.get_by_username(cand) is None:
            return cand
    return f"lrn_{uuid.uuid4().hex[:12]}"


def resolve_or_create_oauth_learner(
    db: Session,
    profile: dict[str, Any],
    app_settings: Settings | None = None,
) -> tuple[UserModel, bool]:
    """Resolve existing identity, safely link learner-only verified email, or create new learner.

    Returns (user, is_new_user). Strictly refuses linking to admin/expert accounts (D-50).
    """
    provider = str(profile["provider"])
    provider_uid = str(profile["provider_user_id"])
    email: str | None = profile.get("email")
    email_verified = bool(profile.get("email_verified", False))
    display_name = str(profile.get("display_name") or "Plumora Learner")[:64]
    avatar_url: str | None = profile.get("avatar_url")

    if not provider_uid:
        raise ValueError("Hồ sơ OAuth thiếu định danh người dùng.")

    # 1. Existing OAuth link
    existing_identity = db.scalar(
        select(UserOAuthIdentityModel).where(
            UserOAuthIdentityModel.provider == provider,
            UserOAuthIdentityModel.provider_user_id == provider_uid,
        )
    )
    if existing_identity is not None:
        user = db.get(UserModel, existing_identity.user_id)
        if user is None:
            raise ValueError("Tài khoản liên kết không còn tồn tại.")
        if not user.is_active:
            raise PermissionError("Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.")
        if user.role != "learner":
            raise PermissionError("Tài khoản Quản trị/Chuyên gia không thể đăng nhập qua OAuth.")
        return user, False

    repo = UserRepository(db)

    # 2. Safe learner-only Account Linking by verified email
    if email and email_verified:
        existing_user = repo.get_by_email(email)
        if existing_user is not None:
            if existing_user.role != "learner":
                raise PermissionError(
                    "Email này thuộc tài khoản Quản trị/Chuyên gia — vui lòng đăng nhập tại /backoffice/login."
                )
            if not existing_user.is_active:
                raise PermissionError("Tài khoản này đã bị vô hiệu hóa bởi quản trị viên.")
            existing_user.email_verified = True
            if avatar_url and not existing_user.avatar_url:
                existing_user.avatar_url = avatar_url
            db.add(
                UserOAuthIdentityModel(
                    id=uuid.uuid4(),
                    user_id=existing_user.id,
                    provider=provider,
                    provider_user_id=provider_uid,
                    email=email,
                )
            )
            db.commit()
            db.refresh(existing_user)
            return existing_user, False

    # 3. Brand new learner account
    cfg = app_settings if app_settings is not None else settings
    if cfg.require_pilot_invite_code and not bool(profile.get("pilot_code_valid", False)):
        raise PermissionError("Đợt thử nghiệm yêu cầu mã mời Pilot hợp lệ để tạo tài khoản mới.")

    username = generate_unique_username(db, email or display_name)
    raw_cohort = str(profile.get("cohort_type") or resolve_signup_cohort(None, settings)).strip().lower()
    resolved_cohort = (
        raw_cohort if raw_cohort in ("pilot", "standard", "demo", "qa_internal") else "standard"
    )
    new_user = repo.create(
        username=username,
        display_name=display_name,
        password_hash=None,
        role="learner",
        email=email,
        email_verified=email_verified,
        auth_provider=provider,
        avatar_url=avatar_url,
        cohort_type=resolved_cohort,
    )
    db.flush()
    db.add(
        UserOAuthIdentityModel(
            id=uuid.uuid4(),
            user_id=new_user.id,
            provider=provider,
            provider_user_id=provider_uid,
            email=email,
        )
    )
    db.commit()
    db.refresh(new_user)
    return new_user, True
