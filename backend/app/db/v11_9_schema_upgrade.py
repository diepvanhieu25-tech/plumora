"""Shared v11.9 schema upgrade/downgrade helper for Alembic 0008 & migrations registry (D-82)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base


def apply_v11_9_schema(conn: Connection) -> None:
    """Add error_summary VARCHAR(240) NULL to llm_usage_logs idempotently."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(llm_usage_logs);")).fetchall()
        }
        if cols and "error_summary" not in cols:
            conn.execute(
                text("ALTER TABLE llm_usage_logs ADD COLUMN error_summary VARCHAR(240);")
            )
        return

    conn.execute(text("CREATE SCHEMA IF NOT EXISTS rec_ai_svc;"))
    conn.execute(
        text(
            "ALTER TABLE rec_ai_svc.llm_usage_logs "
            "ADD COLUMN IF NOT EXISTS error_summary VARCHAR(240) NULL;"
        )
    )
    conn.execute(
        text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rec_ai_svc_user') THEN
                    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA rec_ai_svc TO rec_ai_svc_user;
                END IF;
            END $$;
            """
        )
    )


def rollback_v11_9_schema(conn: Connection) -> None:
    """Cleanly downgrade v11.9 schema additions."""
    if conn.dialect.name == "sqlite":
        return
    conn.execute(
        text(
            "ALTER TABLE rec_ai_svc.llm_usage_logs "
            "DROP COLUMN IF EXISTS error_summary;"
        )
    )
