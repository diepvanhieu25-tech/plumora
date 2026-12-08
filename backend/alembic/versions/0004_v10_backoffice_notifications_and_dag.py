"""Plumora v10.0 schema: backoffice_notifications, users.last_login_at & path_mode columns.

Revision ID: 0004_v10_backoffice_and_dag
Revises: 0003_v5_1_platform_schema
Create Date: 2026-12-07
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v10_schema_upgrade import apply_v10_schema, rollback_v10_schema

revision: str = "0004_v10_backoffice_and_dag"
down_revision: str | Sequence[str] | None = "0003_v5_1_platform_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v10_schema(op.get_bind())


def downgrade() -> None:
    rollback_v10_schema(op.get_bind())
