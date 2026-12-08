"""Idempotent database schema initializer and seed loader for Plumora v4.0."""

from __future__ import annotations

import logging
import os
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.db.migrations import run_database_migrations
from app.db.models import Base, UserModel, engine
from app.modules.auth import DEMO_PASSWORD, hash_password
from app.modules.content.seed_v2_loader import seed_phase3_v2_data

logger = logging.getLogger(__name__)

SEED_USERS: tuple[tuple[str, str, str], ...] = ()

STAFF_SEED_USERS: tuple[tuple[str, str, str, str], ...] = (
    ("expert", "expert_demo", "Chuyên gia Nội dung & KG", "expert"),
    ("admin", "admin_demo", "Quản trị Hệ thống & Online RL", "admin"),
)


def should_seed_demo_accounts(app_settings: Settings | None = None) -> bool:
    """Only seed default staff accounts (admin, expert) outside production unless explicitly enabled."""
    cfg = app_settings if app_settings is not None else settings
    if os.environ.get("SEED_DEMO_ACCOUNTS", "").strip().lower() == "true":
        return True
    return cfg.app_env.strip().lower() != "production"


def init_db_and_seed() -> None:
    """Create PostgreSQL schemas/tables, run migrations 0001..0014, and seed multi-domain curriculum & staff accounts."""
    from sqlalchemy import inspect

    if inspect(engine).has_table("schema_migrations"):
        run_database_migrations(engine)
    else:
        Base.metadata.create_all(bind=engine)
        run_database_migrations(engine)

    with Session(engine) as db:
        if should_seed_demo_accounts():
            demo_hash = hash_password(DEMO_PASSWORD)
            for staff_username, legacy_username, staff_display, staff_role in STAFF_SEED_USERS:
                staff = db.scalar(select(UserModel).where(UserModel.username == staff_username))
                if staff is None:
                    legacy = db.scalar(select(UserModel).where(UserModel.username == legacy_username))
                    if legacy is not None:
                        legacy.username = staff_username
                        legacy.display_name = staff_display
                        legacy.cohort_type = "standard"
                        staff = legacy
                    else:
                        staff = UserModel(
                            id=uuid.uuid4(),
                            username=staff_username,
                            display_name=staff_display,
                            password_hash=demo_hash,
                            role=staff_role,
                            cohort_type="standard",
                            state_version=1,
                        )
                        db.add(staff)
                elif staff.cohort_type == "demo":
                    staff.cohort_type = "standard"

            db.commit()
        else:
            logger.info("Skipping default staff account seeding in production environment.")
        seed_phase3_v2_data(db)


if __name__ == "__main__":
    init_db_and_seed()
