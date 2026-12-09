"""Plumora v11.0 DB hardening, partial unique indexes, performance indexes & legacy normalization.

Revision ID: 0006_v11_db_hardening_and_parity
Revises: 0005_v10_7_sequential_guards
Create Date: 2026-12-09
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v11_schema_upgrade import apply_v11_schema, rollback_v11_schema

revision: str = "0006_v11_db_hardening_and_parity"
down_revision: str | Sequence[str] | None = "0005_v10_7_sequential_guards"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v11_schema(op.get_bind())


def downgrade() -> None:
    rollback_v11_schema(op.get_bind())
