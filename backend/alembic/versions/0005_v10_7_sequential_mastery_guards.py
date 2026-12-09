"""Plumora v10.7 schema: sequential mastery guards (placement_cleared & highest_verified_tier).

Revision ID: 0005_v10_7_sequential_guards
Revises: 0004_v10_backoffice_and_dag
Create Date: 2026-12-09
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v10_7_schema_upgrade import apply_v10_7_schema, rollback_v10_7_schema

revision: str = "0005_v10_7_sequential_guards"
down_revision: str | Sequence[str] | None = "0004_v10_backoffice_and_dag"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v10_7_schema(op.get_bind())


def downgrade() -> None:
    rollback_v10_7_schema(op.get_bind())
