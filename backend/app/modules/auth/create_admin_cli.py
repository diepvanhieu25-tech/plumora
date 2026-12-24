"""CLI to safely create or rotate a production Admin account without demo passwords (D-82)."""

from __future__ import annotations

import argparse
import os
import sys
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import SessionLocal, UserModel
from app.modules.auth.security import hash_password, revoke_user_tokens
from app.modules.auth.service import DEMO_PASSWORD

MIN_PASSWORD_LEN = 12


def upsert_admin_user(
    db: Session,
    *,
    username: str,
    password: str,
    email: str | None = None,
    display_name: str = "Quản trị Hệ thống Plumora",
) -> UserModel:
    """Create or update an admin account using Argon2id hashing and strong password checks."""
    clean_username = username.strip()
    if not clean_username:
        raise ValueError("Username must not be empty.")
    if len(password) < MIN_PASSWORD_LEN:
        raise ValueError(f"Admin password must be at least {MIN_PASSWORD_LEN} characters long.")
    if password == DEMO_PASSWORD:
        raise ValueError("Default demo password is forbidden for production admin accounts.")

    pw_hash = hash_password(password)
    clean_email = email.strip().lower() if email and email.strip() else None

    user = db.scalar(select(UserModel).where(UserModel.username == clean_username))
    if user is None and clean_email is not None:
        user = db.scalar(select(UserModel).where(UserModel.email == clean_email))
    is_existing = user is not None

    if user is None:
        user = UserModel(
            id=uuid.uuid4(),
            username=clean_username,
            display_name=display_name.strip()[:64] or "Quản trị Hệ thống Plumora",
            email=clean_email,
            email_verified=True,
            auth_provider="local",
            password_hash=pw_hash,
            role="admin",
            cohort_type="standard",
            is_active=True,
            state_version=1,
        )
        db.add(user)
    else:
        if clean_email is not None:
            conflict = db.scalar(select(UserModel).where(UserModel.email == clean_email))
            if conflict is not None and conflict.id != user.id:
                raise ValueError(f"Email '{clean_email}' is already assigned to another user.")
        user.username = clean_username
        user.display_name = display_name.strip()[:64] or user.display_name
        if clean_email is not None:
            user.email = clean_email
        user.email_verified = True
        user.password_hash = pw_hash
        user.role = "admin"
        user.is_active = True

    db.commit()
    db.refresh(user)
    if is_existing:
        revoke_user_tokens(user.id)
    return user


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create or update a production Plumora Admin user.")
    parser.add_argument("--username", required=True, help="Admin username (e.g. plumora_admin)")
    parser.add_argument(
        "--password-env",
        required=True,
        help="Name of environment variable holding the strong admin password (never pass raw password on argv).",
    )
    parser.add_argument("--email", default=None, help="Optional admin email address")
    parser.add_argument("--display-name", default="Quản trị Hệ thống Plumora", help="Display name")
    args = parser.parse_args(argv)

    raw_pw = os.environ.get(args.password_env, "")
    if not raw_pw:
        print(f"ERROR: Environment variable '{args.password_env}' is empty or unset.", file=sys.stderr)
        return 1

    with SessionLocal() as db:
        user = upsert_admin_user(
            db,
            username=args.username,
            password=raw_pw,
            email=args.email,
            display_name=args.display_name,
        )
    print(f"OK: Admin account ready (username={user.username}, role={user.role}, id={user.id}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
