"""Argon2id password hashing, JWT signing/verifying, and Session extraction."""

from __future__ import annotations

import hmac
import logging
import threading
import time
import uuid
from datetime import UTC, datetime, timedelta

import jwt
import redis
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException, Request, Response, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import resolve_jwt_secret, settings
from app.db.models import UserModel
from app.db.redis_pool import get_redis_client

logger = logging.getLogger(__name__)
password_hasher = PasswordHasher()
JWT_SECRET = resolve_jwt_secret(settings)
JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 12

# In-memory fallback blocklist (jti -> exp epoch) and user-level revocation (uid -> (revoked_at, exp)).
_LOCAL_REVOKED_JTIS: dict[str, int] = {}
_LOCAL_REVOKED_USERS: dict[str, tuple[int, int]] = {}


class RevocationStoreUnavailableError(RuntimeError):
    """Raised when downstream strict Ghost-JWT revocation verification cannot reach Redis."""


def _revoked_jti_key(jti: str) -> str:
    return f"plumora:revoked_jti:{jti}"


def _revoked_user_key(user_id: uuid.UUID | str) -> str:
    return f"plumora:revoked_user:{user_id}"


def resolve_signup_cohort(
    pilot_code: str | None = None,
    app_settings: object | None = None,
) -> str:
    """Resolve initial cohort_type from invite code or DEFAULT_LEARNER_COHORT setting (Cách B)."""
    cfg = app_settings if app_settings is not None else settings
    configured_code = str(getattr(cfg, "pilot_invite_code", "") or "").strip()
    supplied_code = (pilot_code or "").strip()
    if configured_code and supplied_code and hmac.compare_digest(configured_code, supplied_code):
        return "pilot"
    default_cohort = str(getattr(cfg, "default_learner_cohort", "standard") or "standard").strip().lower()
    if default_cohort in ("pilot", "standard", "demo", "qa_internal"):
        return default_cohort
    return "standard"


def _open_redis() -> redis.Redis:
    return get_redis_client(
        settings.redis_url,
        decode_responses=True,
        socket_timeout=0.3,
    )


def _prune_local_revoked() -> None:
    now_ts = int(time.time())
    expired = [k for k, exp_ts in _LOCAL_REVOKED_JTIS.items() if exp_ts <= now_ts]
    for k in expired:
        _LOCAL_REVOKED_JTIS.pop(k, None)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return str(password_hasher.hash(plain_password))


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return bool(password_hasher.verify(password_hash, plain_password))
    except (VerifyMismatchError, ValueError):
        return False


def create_access_token(user_id: uuid.UUID, username: str, role: str = "learner") -> str:
    """Issue an HS256 JWT token with unique jti and role claim for microservice verification."""
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "username": username,
        "role": role,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=TOKEN_EXPIRE_HOURS)).timestamp()),
    }
    return str(jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM))


def extract_raw_token(request: Request) -> str | None:
    """Extract raw JWT token from Cookie or Authorization Bearer header."""
    token = (
        request.cookies.get(settings.effective_session_cookie_name)
        or request.cookies.get("plumora_session")
        or request.cookies.get("__Host-plumora_session")
    )
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header.removeprefix("Bearer ").strip()
    return token or None


def extract_all_raw_tokens(request: Request) -> list[str]:
    """Extract all distinct raw JWT tokens present across Cookies and Authorization header."""
    tokens: list[str] = []
    for key in (
        settings.effective_session_cookie_name,
        "plumora_session",
        "__Host-plumora_session",
    ):
        val = request.cookies.get(key)
        if val and val not in tokens:
            tokens.append(val)
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        bearer = auth_header.removeprefix("Bearer ").strip()
        if bearer and bearer not in tokens:
            tokens.append(bearer)
    return tokens


def revoke_token(token: str) -> None:
    """Revoke a JWT token by storing its jti in Redis (with TTL) and local fallback."""
    try:
        decoded = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return
    jti = decoded.get("jti")
    if not jti:
        return
    jti_str = str(jti)
    now_ts = int(time.time())
    exp_ts = int(decoded.get("exp", now_ts + TOKEN_EXPIRE_HOURS * 3600))
    ttl = max(1, exp_ts - now_ts)

    _prune_local_revoked()
    _LOCAL_REVOKED_JTIS[jti_str] = exp_ts

    client = _open_redis()
    try:
        client.set(_revoked_jti_key(jti_str), "1", ex=ttl)
    except (redis.RedisError, OSError) as exc:
        logger.warning("Redis JTI revocation write failed (using local fallback): %s", exc)
    finally:
        client.close()


def is_jti_revoked(jti: str, *, strict: bool = False) -> bool:
    """Check whether a JWT jti has been revoked via logout."""
    now_ts = int(time.time())
    local_exp = _LOCAL_REVOKED_JTIS.get(jti)
    if local_exp is not None:
        if local_exp > now_ts:
            return True
        _LOCAL_REVOKED_JTIS.pop(jti, None)

    client = _open_redis()
    try:
        return bool(client.exists(_revoked_jti_key(jti)))
    except (redis.RedisError, OSError) as exc:
        if strict:
            raise RevocationStoreUnavailableError("Redis unavailable during JTI revocation check.") from exc
        return False
    finally:
        client.close()


def revoke_user_tokens(user_id: uuid.UUID | str) -> None:
    """Revoke all existing JWTs for user_id up to current timestamp across microservices."""
    uid = str(user_id)
    now_ts = int(time.time())
    ttl = TOKEN_EXPIRE_HOURS * 3600
    _LOCAL_REVOKED_USERS[uid] = (now_ts, now_ts + ttl)
    client = _open_redis()
    try:
        client.set(_revoked_user_key(uid), str(now_ts), ex=ttl)
    except (redis.RedisError, OSError) as exc:
        logger.warning("Redis user-level JWT revocation write failed (using local fallback): %s", exc)
    finally:
        client.close()


def clear_user_token_revocation(user_id: uuid.UUID | str) -> None:
    """Clear user-level revocation when an admin re-activates an account."""
    uid = str(user_id)
    _LOCAL_REVOKED_USERS.pop(uid, None)
    client = _open_redis()
    try:
        client.delete(_revoked_user_key(uid))
    except (redis.RedisError, OSError):
        pass
    finally:
        client.close()


def is_user_revoked(user_id: uuid.UUID | str, token_iat: object, *, strict: bool = False) -> bool:
    """Return True if user_id was deleted/deactivated at or after token issue time (iat)."""
    uid = str(user_id)
    now_ts = int(time.time())
    iat_ts = int(token_iat) if isinstance(token_iat, (int, float)) else 0

    local_entry = _LOCAL_REVOKED_USERS.get(uid)
    if local_entry is not None:
        revoked_at, exp_ts = local_entry
        if exp_ts > now_ts:
            if iat_ts <= revoked_at:
                return True
        else:
            _LOCAL_REVOKED_USERS.pop(uid, None)

    client = _open_redis()
    try:
        raw = client.get(_revoked_user_key(uid))
        if raw is not None and iat_ts <= int(str(raw)):
            return True
    except (redis.RedisError, OSError, ValueError) as exc:
        if strict:
            raise RevocationStoreUnavailableError("Redis unavailable during user revocation check.") from exc
        return False
    finally:
        client.close()
    return False


def set_auth_cookie(response: Response, token: str) -> None:
    """Set secure HttpOnly session cookie."""
    response.set_cookie(
        key=settings.effective_session_cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
        max_age=TOKEN_EXPIRE_HOURS * 3600,
        path="/",
    )


def create_internal_service_token(service_name: str = "plumora-internal") -> str:
    """Issue a short-lived HS256 JWT exclusively for service-to-service internal calls (R3-01)."""
    now = datetime.now(UTC)
    payload = {
        "sub": service_name,
        "svc": service_name,
        "typ": "internal_service",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
    }
    return str(jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM))


def require_internal_service(request: Request) -> str:
    """FastAPI dependency rejecting anonymous and user tokens on /api/v2/internal/* routes."""
    from fastapi import HTTPException, status

    svc_token = request.headers.get("X-Service-Token", "").strip()
    if not svc_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error_code": "INTERNAL_AUTH_REQUIRED",
                "message": "Internal service authentication is required.",
            },
        )
    try:
        decoded = jwt.decode(svc_token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error_code": "INTERNAL_SERVICE_FORBIDDEN",
                "message": "Invalid internal service token.",
            },
        ) from exc
    if decoded.get("typ") != "internal_service" or not decoded.get("svc"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error_code": "INTERNAL_SERVICE_FORBIDDEN",
                "message": "Caller is not an authorized internal service.",
            },
        )
    return str(decoded["svc"])


_USERS_TABLE_LOCK = threading.Lock()
_USERS_TABLE_ACCESSIBLE_CACHE: dict[str, bool] = {}


def _can_query_users_table(db: Session) -> bool:
    """Check once per DB bind whether the 'users' relation is accessible without triggering SQL errors."""
    bind = db.get_bind()
    cache_key = str(getattr(bind, "url", id(bind))) if bind is not None else "default"
    cached = _USERS_TABLE_ACCESSIBLE_CACHE.get(cache_key)
    if cached is not None:
        return cached

    with _USERS_TABLE_LOCK:
        cached = _USERS_TABLE_ACCESSIBLE_CACHE.get(cache_key)
        if cached is not None:
            return cached
        is_pg = bind is not None and bind.dialect.name == "postgresql"
        if is_pg:
            try:
                accessible = bool(
                    db.execute(text("SELECT to_regclass('users') IS NOT NULL")).scalar()
                )
            except SQLAlchemyError:
                db.rollback()
                accessible = False
        else:
            accessible = True
        _USERS_TABLE_ACCESSIBLE_CACHE[cache_key] = accessible
        return accessible


def extract_current_user(request: Request, db: Session) -> UserModel | None:
    """Extract and verify authenticated UserModel from Cookie or Authorization Bearer header."""
    token = extract_raw_token(request)
    if not token:
        return None
    can_query_users = _can_query_users_table(db)
    req_scope = getattr(request, "scope", None)
    req_method = str(req_scope.get("method", "GET")) if isinstance(req_scope, dict) else str(getattr(request, "method", "GET"))
    try:
        decoded = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        strict = (not can_query_users) and (
            str(decoded.get("role", "learner")) in ("admin", "expert")
            or req_method not in ("GET", "HEAD", "OPTIONS")
        )
        jti = decoded.get("jti")
        if jti and is_jti_revoked(str(jti), strict=strict):
            return None
        user_id = uuid.UUID(str(decoded["sub"]))
        if is_user_revoked(user_id, decoded.get("iat"), strict=strict):
            return None
    except RevocationStoreUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error_code": "AUTH_REVOCATION_UNAVAILABLE",
                "message": "Token revocation store is temporarily unavailable.",
            },
        ) from exc
    except (jwt.PyJWTError, ValueError, KeyError):
        return None
    if can_query_users:
        try:
            user = db.get(UserModel, user_id)
            if user is None or not getattr(user, "is_active", True):
                return None
            return user
        except SQLAlchemyError:
            db.rollback()
            bind = db.get_bind()
            cache_key = str(getattr(bind, "url", id(bind))) if bind is not None else "default"
            _USERS_TABLE_ACCESSIBLE_CACHE[cache_key] = False
    return UserModel(
        id=user_id,
        username=str(decoded.get("username", "")),
        display_name=str(decoded.get("username", "")),
        password_hash="",
        role=str(decoded.get("role", "learner")),
        state_version=1,
    )
