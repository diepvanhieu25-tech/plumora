"""Plumora v5.1 schema: email verification, OAuth identities, discovery profiles & notifications.

Revision ID: 0003_v5_1_platform_schema
Revises: 0002_v5_se_platform_schema
Create Date: 2026-12-02
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v5_1_schema_upgrade import apply_v5_1_schema, rollback_v5_1_schema

revision: str = "0003_v5_1_platform_schema"
down_revision: str | Sequence[str] | None = "0002_v5_se_platform_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v5_1_schema(op.get_bind())


def downgrade() -> None:
    rollback_v5_1_schema(op.get_bind())
