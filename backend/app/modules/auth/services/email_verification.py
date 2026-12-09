"""Email verification token lifecycle & resend rate-limiting service (D-50)."""

from __future__ import annotations

import hashlib
import secrets
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, cast

from redis.exceptions import RedisError
from sqlalchemy import CursorResult, select, update
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.db.redis_pool import get_redis_client
from app.modules.auth.models import EmailVerificationTokenModel, UserModel
from app.modules.auth.services.email_sender import mask_email, send_verification_email

_TOKEN_TTL_MINUTES = 30
_RESEND_COOLDOWN_S = 60
_MEM_COOLDOWNS: dict[str, float] = {}


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def check_and_mark_resend_cooldown(email: str) -> tuple[bool, int]:
    """Return (allowed, retry_after_s) enforcing 60s cooldown per email."""
    key = f"plumora:email_verif_cd:{email.strip().lower()}"
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.3)
        ttl = client.ttl(key)
        if isinstance(ttl, int) and ttl > 0:
            return False, ttl
        client.set(key, "1", ex=_RESEND_COOLDOWN_S)
        return True, 0
    except RedisError:
        pass
    now = time.time()
    exp = _MEM_COOLDOWNS.get(key, 0.0)
    if exp > now:
        return False, max(1, int(exp - now))
    _MEM_COOLDOWNS[key] = now + _RESEND_COOLDOWN_S
    return True, 0


def issue_and_send_verification(
    db: Session,
    user: UserModel,
    *,
    app_settings: Settings | None = None,
) -> dict[str, object]:
    """Create a 30-min one-time SHA-256 verification token and send email via EmailSenderPort."""
    if not user.email:
        raise ValueError("User has no email address.")
    cfg = app_settings if app_settings is not None else settings
    raw_token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    db.add(
        EmailVerificationTokenModel(
            id=uuid.uuid4(),
            user_id=user.id,
            token_hash=_hash_token(raw_token),
            expires_at=now + timedelta(minutes=_TOKEN_TTL_MINUTES),
            used_at=None,
            created_at=now,
        )
    )
    db.commit()

    origin = cfg.frontend_origin.rstrip("/")
    verify_url = f"{origin}/verify-email?token={raw_token}"
    delivered, provider = send_verification_email(
        to_email=user.email,
        display_name=user.display_name,
        verify_url=verify_url,
        app_settings=cfg,
    )
    return {
        "delivered": delivered,
        "provider": provider,
        "email_masked": mask_email(user.email),
        "resend_cooldown_s": _RESEND_COOLDOWN_S,
        "expires_in_minutes": _TOKEN_TTL_MINUTES,
    }


def consume_verification_token(db: Session, raw_token: str) -> UserModel | None:
    """Validate one-time SHA-256 token, mark used & set email_verified=True."""
    token_hash = _hash_token(raw_token.strip())
    rec = db.scalar(
        select(EmailVerificationTokenModel).where(
            EmailVerificationTokenModel.token_hash == token_hash
        )
    )
    if rec is None or rec.used_at is not None:
        return None
    now = datetime.now(UTC)
    expires = rec.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires < now:
        return None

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

    user = db.get(UserModel, rec.user_id)
    if user is None:
        db.rollback()
        return None
    user.email_verified = True
    db.commit()
    db.refresh(user)
    return user
