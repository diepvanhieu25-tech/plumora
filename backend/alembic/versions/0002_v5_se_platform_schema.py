"""Plumora v5.0 SE platform schema: goal blueprints, learning paths, LLM logs & 12-dim RL metadata.

Revision ID: 0002_v5_se_platform_schema
Revises: 0001_v4_baseline
Create Date: 2026-11-28
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v5_schema_upgrade import (
    apply_v5_se_platform_schema,
    rollback_v5_se_platform_schema,
)

revision: str = "0002_v5_se_platform_schema"
down_revision: str | Sequence[str] | None = "0001_v4_baseline"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Apply v5.0 schema additions across all 4 isolated PostgreSQL schemas (or SQLite)."""
    apply_v5_se_platform_schema(op.get_bind())


def downgrade() -> None:
    """Roll back v5.0 tables and columns cleanly back to 0001_v4_baseline."""
    rollback_v5_se_platform_schema(op.get_bind())
