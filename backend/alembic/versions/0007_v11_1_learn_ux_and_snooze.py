"""Plumora v11.1 schema: Ebbinghaus review_snoozed_until column on user_node_competency (D-74).

Revision ID: 0007_v11_1_learn_ux_and_snooze
Revises: 0006_v11_db_hardening_and_parity
Create Date: 2026-12-14
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v11_1_schema_upgrade import apply_v11_1_schema, rollback_v11_1_schema

revision: str = "0007_v11_1_learn_ux_and_snooze"
down_revision: str | Sequence[str] | None = "0006_v11_db_hardening_and_parity"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v11_1_schema(op.get_bind())


def downgrade() -> None:
    rollback_v11_1_schema(op.get_bind())
