"""Shared v12.0 schema upgrade/downgrade helper for Alembic 0009 & migrations registry (D-83)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base


def apply_v12_0_schema(conn: Connection) -> None:
    """Add preferred_cluster_slug on user_learning_paths and create online_rl_jobs idempotently."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(user_learning_paths);")).fetchall()
        }
        if cols and "preferred_cluster_slug" not in cols:
            conn.execute(
                text("ALTER TABLE user_learning_paths ADD COLUMN preferred_cluster_slug VARCHAR(64);")
            )
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS online_rl_jobs (
                    id CHAR(32) PRIMARY KEY,
                    status VARCHAR(24) NOT NULL DEFAULT 'queued',
                    progress_pct INTEGER NOT NULL DEFAULT 0,
                    stage_detail VARCHAR(255) NOT NULL DEFAULT '',
                    batch_size INTEGER NOT NULL DEFAULT 128,
                    kl_target_max REAL NOT NULL DEFAULT 0.02,
                    triggered_by_user_id CHAR(32),
                    candidate_model_id CHAR(32),
                    result_json TEXT,
                    error_message TEXT,
                    started_at DATETIME NOT NULL,
                    updated_at DATETIME NOT NULL,
                    finished_at DATETIME
                );
                """
            )
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_online_rl_jobs_status_started "
                "ON online_rl_jobs (status, started_at DESC);"
            )
        )
        return

    conn.execute(text("CREATE SCHEMA IF NOT EXISTS assess_svc;"))
    conn.execute(text("CREATE SCHEMA IF NOT EXISTS rec_ai_svc;"))
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_learning_paths "
            "ADD COLUMN IF NOT EXISTS preferred_cluster_slug VARCHAR(64) NULL;"
        )
    )
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS rec_ai_svc.online_rl_jobs (
                id UUID PRIMARY KEY,
                status VARCHAR(24) NOT NULL DEFAULT 'queued',
                progress_pct INTEGER NOT NULL DEFAULT 0,
                stage_detail VARCHAR(255) NOT NULL DEFAULT '',
                batch_size INTEGER NOT NULL DEFAULT 128,
                kl_target_max DOUBLE PRECISION NOT NULL DEFAULT 0.02,
                triggered_by_user_id UUID NULL,
                candidate_model_id UUID NULL,
                result_json JSONB NULL,
                error_message TEXT NULL,
                started_at TIMESTAMPTZ NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL,
                finished_at TIMESTAMPTZ NULL
            );
            """
        )
    )
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS ix_online_rl_jobs_status_started "
            "ON rec_ai_svc.online_rl_jobs (status, started_at DESC);"
        )
    )
    conn.execute(
        text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rec_ai_svc_user') THEN
                    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE rec_ai_svc.online_rl_jobs TO rec_ai_svc_user;
                END IF;
            END $$;
            """
        )
    )


def rollback_v12_0_schema(conn: Connection) -> None:
    """Cleanly downgrade v12.0 schema additions."""
    if conn.dialect.name == "sqlite":
        return
    conn.execute(text("DROP TABLE IF EXISTS rec_ai_svc.online_rl_jobs;"))
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_learning_paths "
            "DROP COLUMN IF EXISTS preferred_cluster_slug;"
        )
    )
