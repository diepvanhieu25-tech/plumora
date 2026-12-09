"""Data access repository for the Auth bounded context (schema: auth_svc)."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.auth.models import UserModel


class UserRepository:
    """SQLAlchemy repository for auth_svc.users."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, user_id: uuid.UUID) -> UserModel | None:
        return self.db.get(UserModel, user_id)

    def get_by_username(self, username: str) -> UserModel | None:
        return self.db.scalar(select(UserModel).where(UserModel.username == username))

    def get_by_email(self, email: str) -> UserModel | None:
        norm = email.strip().lower()
        return self.db.scalar(
            select(UserModel).where(func.lower(UserModel.email) == norm)
        )

    def get_by_identifier(self, identifier: str) -> UserModel | None:
        cleaned = identifier.strip()
        if "@" in cleaned:
            by_email = self.get_by_email(cleaned)
            if by_email is not None:
                return by_email
        return self.get_by_username(cleaned)

    def create(
        self,
        *,
        username: str,
        display_name: str,
        password_hash: str | None,
        role: str = "learner",
        email: str | None = None,
        email_verified: bool = True,
        auth_provider: str = "local",
        avatar_url: str | None = None,
        cohort_type: str = "standard",
    ) -> UserModel:
        user = UserModel(
            id=uuid.uuid4(),
            username=username,
            email=email.strip().lower() if email else None,
            email_verified=email_verified,
            auth_provider=auth_provider,
            avatar_url=avatar_url,
            display_name=display_name,
            password_hash=password_hash,
            role=role,
            cohort_type=cohort_type,
            state_version=1,
        )
        self.db.add(user)
        return user
