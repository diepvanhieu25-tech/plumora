"""Plumora v12.0 schema: SE preferred_cluster_slug & rec_ai_svc.online_rl_jobs (D-83).

Revision ID: 0009_v12_0_se_focus_rl_jobs
Revises: 0008_v11_9_llm_observability
Create Date: 2026-12-31
"""

from __future__ import annotations

from collections.abc import Sequence

import app.db.models  # noqa: F401
from alembic import op
from app.db.v12_0_schema_upgrade import apply_v12_0_schema, rollback_v12_0_schema

revision: str = "0009_v12_0_se_focus_rl_jobs"
down_revision: str | Sequence[str] | None = "0008_v11_9_llm_observability"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    apply_v12_0_schema(op.get_bind())


def downgrade() -> None:
    rollback_v12_0_schema(op.get_bind())
