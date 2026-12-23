"""Email verification token + 6-digit OTP lifecycle & rate-limiting service (D-50, D-81)."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, cast

from redis.exceptions import RedisError
from sqlalchemy import CursorResult, func, select, update
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.db.redis_pool import get_redis_client
from app.modules.auth.models import EmailVerificationTokenModel, UserModel
from app.modules.auth.security import JWT_SECRET
from app.modules.auth.services.email_sender import mask_email, send_verification_email

_TOKEN_TTL_MINUTES = 30
_RESEND_COOLDOWN_S = 60
_OTP_MAX_FAILS = 5
_OTP_FAIL_WINDOW_S = 900
_MEM_COOLDOWNS: dict[str, float] = {}
_MEM_OTP_FAILS: dict[str, tuple[int, float]] = {}

_RESERVE_OTP_ATTEMPT_LUA = """
local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
if cur >= tonumber(ARGV[1]) then
  return {0, cur}
end
local nextv = redis.call('INCR', KEYS[1])
if redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
return {1, nextv}
"""

_RECORD_OTP_FAILURE_LUA = """
local nextv = redis.call('INCR', KEYS[1])
if redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return nextv
"""


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _hash_otp(user_id: uuid.UUID, rec_id: uuid.UUID, otp_code: str) -> str:
    """Compute per-row salted HMAC-SHA256 (64 hex chars) keyed by JWT_SECRET."""
    msg = f"otp:{user_id}:{rec_id}:{otp_code.strip()}".encode("utf-8")
    return hmac.new(JWT_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def _otp_fail_key(email: str) -> str:
    return f"plumora:email_otp_fail:{email.strip().lower()}"


def _prune_mem_dict(store: dict[str, Any], now: float) -> None:
    expired_keys = [
        k for k, v in store.items()
        if (v[1] if isinstance(v, tuple) else v) <= now
    ]
    for k in expired_keys:
        store.pop(k, None)


def is_otp_locked(email: str) -> bool:
    """Return True when the email has reached max consecutive invalid OTP attempts."""
    key = _otp_fail_key(email)
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        raw = client.get(key)
        return int(raw) >= _OTP_MAX_FAILS if isinstance(raw, (str, int)) else False
    except (RedisError, ValueError):
        pass
    entry = _MEM_OTP_FAILS.get(key)
    if entry is None:
        return False
    count, expires_at = entry
    if expires_at <= time.time():
        _MEM_OTP_FAILS.pop(key, None)
        return False
    return count >= _OTP_MAX_FAILS


def _reserve_otp_attempt(email: str) -> bool:
    """Atomically reserve one OTP verification slot before checking the hash (no TOCTOU)."""
    key = _otp_fail_key(email)
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        res = cast(
            list[Any],
            client.eval(_RESERVE_OTP_ATTEMPT_LUA, 1, key, _OTP_MAX_FAILS, _OTP_FAIL_WINDOW_S),
        )
        return int(res[0]) == 1
    except (RedisError, ValueError, TypeError, IndexError):
        pass
    now = time.time()
    _prune_mem_dict(_MEM_OTP_FAILS, now)
    prev_count, prev_exp = _MEM_OTP_FAILS.get(key, (0, 0.0))
    if prev_exp <= now:
        _MEM_OTP_FAILS[key] = (1, now + _OTP_FAIL_WINDOW_S)
        return True
    if prev_count >= _OTP_MAX_FAILS:
        return False
    _MEM_OTP_FAILS[key] = (prev_count + 1, prev_exp)
    return True


def record_otp_failure(email: str) -> int:
    """Increment consecutive invalid OTP attempts atomically and return updated count."""
    key = _otp_fail_key(email)
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        count = int(cast(Any, client.eval(_RECORD_OTP_FAILURE_LUA, 1, key, _OTP_FAIL_WINDOW_S)))
        return count
    except (RedisError, ValueError, TypeError):
        pass
    now = time.time()
    _prune_mem_dict(_MEM_OTP_FAILS, now)
    prev_count, prev_exp = _MEM_OTP_FAILS.get(key, (0, 0.0))
    if prev_exp <= now:
        next_count = 1
        next_exp = now + _OTP_FAIL_WINDOW_S
    else:
        next_count = prev_count + 1
        next_exp = prev_exp
    _MEM_OTP_FAILS[key] = (next_count, next_exp)
    return next_count


def clear_otp_failures(email: str) -> None:
    """Reset invalid OTP counter after successful verification or fresh resend."""
    key = _otp_fail_key(email)
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        client.delete(key)
    except RedisError:
        pass
    _MEM_OTP_FAILS.pop(key, None)


def check_and_mark_resend_cooldown(email: str) -> tuple[bool, int]:
    """Return (allowed, retry_after_s) enforcing atomic 60s cooldown per email."""
    key = f"plumora:email_verif_cd:{email.strip().lower()}"
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        acquired = client.set(key, "1", ex=_RESEND_COOLDOWN_S, nx=True)
        if acquired:
            return True, 0
        ttl = client.ttl(key)
        return False, ttl if isinstance(ttl, int) and ttl > 0 else _RESEND_COOLDOWN_S
    except RedisError:
        pass
    now = time.time()
    _prune_mem_dict(_MEM_COOLDOWNS, now)
    exp = _MEM_COOLDOWNS.get(key, 0.0)
    if exp > now:
        return False, max(1, int(exp - now))
    _MEM_COOLDOWNS[key] = now + _RESEND_COOLDOWN_S
    return True, 0


def _invalidate_unused_for_user(db: Session, user_id: uuid.UUID, now: datetime) -> None:
    db.execute(
        update(EmailVerificationTokenModel)
        .where(
            EmailVerificationTokenModel.user_id == user_id,
            EmailVerificationTokenModel.used_at.is_(None),
        )
        .values(used_at=now)
    )


def issue_and_send_verification(
    db: Session,
    user: UserModel,
    *,
    app_settings: Settings | None = None,
) -> dict[str, object]:
    """Create a 30-min one-time 6-digit OTP and send via EmailSenderPort (no backup link)."""
    if not user.email:
        raise ValueError("User has no email address.")
    cfg = app_settings if app_settings is not None else settings
    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    now = datetime.now(UTC)
    expires_at = now + timedelta(minutes=_TOKEN_TTL_MINUTES)
    otp_rec_id = uuid.uuid4()

    _invalidate_unused_for_user(db, user.id, now)
    db.add(
        EmailVerificationTokenModel(
            id=otp_rec_id,
            user_id=user.id,
            token_hash=_hash_otp(user.id, otp_rec_id, otp_code),
            expires_at=expires_at,
            used_at=None,
            created_at=now,
        )
    )
    db.commit()
    clear_otp_failures(user.email)

    delivered, provider = send_verification_email(
        to_email=user.email,
        display_name=user.display_name,
        verify_url=None,
        otp_code=otp_code,
        app_settings=cfg,
    )
    return {
        "delivered": delivered,
        "provider": provider,
        "email_masked": mask_email(user.email),
        "resend_cooldown_s": _RESEND_COOLDOWN_S,
        "expires_in_minutes": _TOKEN_TTL_MINUTES,
        "otp_length": 6,
    }


def _consume_record_atomically(db: Session, rec: EmailVerificationTokenModel) -> UserModel | None:
    now = datetime.now(UTC)
    expires = rec.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires < now:
        return None

    user = db.get(UserModel, rec.user_id)
    if user is None or not user.is_active:
        return user

    res = cast(
        CursorResult[Any],
        db.execute(
            update(EmailVerificationTokenModel)
            .where(
                EmailVerificationTokenModel.id == rec.id,
                EmailVerificationTokenModel.used_at.is_(None),
            )
            .values(used_at=now)
        ),
    )
    if res.rowcount != 1:
        db.rollback()
        return None

    # Invalidate sibling OTP/backup-link rows so either method works exactly once.
    _invalidate_unused_for_user(db, rec.user_id, now)

    user.email_verified = True
    db.commit()
    db.refresh(user)
    if user.email:
        clear_otp_failures(user.email)
    return user


def consume_verification_token(db: Session, raw_token: str) -> UserModel | None:
    """Validate one-time SHA-256 backup link token, invalidate sibling OTP, and verify user."""
    token_hash = _hash_token(raw_token.strip())
    rec = db.scalar(
        select(EmailVerificationTokenModel).where(
            EmailVerificationTokenModel.token_hash == token_hash
        )
    )
    if rec is None or rec.used_at is not None:
        return None
    return _consume_record_atomically(db, rec)


def consume_verification_otp(
    db: Session,
    email: str,
    otp_code: str,
) -> tuple[UserModel | None, str | None]:
    """Validate 6-digit OTP via atomic slot reservation + per-row HMAC compare_digest."""
    norm_email = email.strip().lower()
    if not _reserve_otp_attempt(norm_email):
        return None, "OTP_TOO_MANY_ATTEMPTS"

    user_row = db.scalar(select(UserModel).where(func.lower(UserModel.email) == norm_email))
    if user_row is None:
        return None, "OTP_INVALID_OR_EXPIRED"

    now = datetime.now(UTC)
    active_rows = db.scalars(
        select(EmailVerificationTokenModel).where(
            EmailVerificationTokenModel.user_id == user_row.id,
            EmailVerificationTokenModel.used_at.is_(None),
        )
    ).all()

    matched: EmailVerificationTokenModel | None = None
    for row in active_rows:
        expires = row.expires_at if row.expires_at.tzinfo is not None else row.expires_at.replace(tzinfo=UTC)
        if expires < now:
            continue
        expected = _hash_otp(user_row.id, row.id, otp_code)
        if hmac.compare_digest(row.token_hash, expected):
            matched = row
            break

    if matched is None:
        return None, "OTP_INVALID_OR_EXPIRED"

    verified_user = _consume_record_atomically(db, matched)
    if verified_user is None:
        return None, "OTP_INVALID_OR_EXPIRED"
    return verified_user, None
