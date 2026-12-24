"""Plumora v11.9 schema: error_summary column on rec_ai_svc.llm_usage_logs (D-82).

Revision ID: 0008_v11_9_llm_observability
Revises: 0007_v11_1_learn_ux_and_snooze
Create Date: 2026-12-24
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v11_9_schema_upgrade import apply_v11_9_schema, rollback_v11_9_schema

revision: str = "0008_v11_9_llm_observability"
down_revision: str | Sequence[str] | None = "0007_v11_1_learn_ux_and_snooze"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v11_9_schema(op.get_bind())


def downgrade() -> None:
    rollback_v11_9_schema(op.get_bind())
