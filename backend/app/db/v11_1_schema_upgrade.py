"""Shared v11.1 schema upgrade/downgrade helper for Alembic 0007 & migrations registry (D-74)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base


def apply_v11_1_schema(conn: Connection) -> None:
    """Add review_snoozed_until to user_node_competency idempotently."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(user_node_competency);")).fetchall()
        }
        if cols and "review_snoozed_until" not in cols:
            conn.execute(
                text(
                    "ALTER TABLE user_node_competency "
                    "ADD COLUMN review_snoozed_until DATETIME;"
                )
            )
        return

    conn.execute(text("CREATE SCHEMA IF NOT EXISTS assess_svc;"))
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "ADD COLUMN IF NOT EXISTS review_snoozed_until TIMESTAMPTZ NULL;"
        )
    )
    conn.execute(
        text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'assess_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA assess_svc TO assess_svc_user;
                END IF;
            END $$;
            """
        )
    )


def rollback_v11_1_schema(conn: Connection) -> None:
    """Cleanly downgrade v11.1 schema additions."""
    if conn.dialect.name == "sqlite":
        return
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "DROP COLUMN IF EXISTS review_snoozed_until;"
        )
    )
