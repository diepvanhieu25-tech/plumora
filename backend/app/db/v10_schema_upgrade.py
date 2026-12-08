"""Shared v10.0 schema upgrade/downgrade helper for Alembic 0004 & migrations registry (D-61..D-63)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base

_ALLOWED_TABLES: frozenset[tuple[str, str]] = frozenset(
    {
        ("content_svc", "se_goal_blueprints"),
        ("assess_svc", "user_learning_paths"),
        ("rec_ai_svc", "backoffice_notifications"),
    }
)


def _pg_move_or_ensure_table_in_schema(conn: Connection, target_schema: str, table_name: str) -> None:
    """Move any Base.metadata.create_all shadow table in public/auth_svc into target_schema or drop duplicate."""
    if (target_schema, table_name) not in _ALLOWED_TABLES:
        raise ValueError(f"Unsupported schema/table target: {target_schema}.{table_name}")
    for stray_schema in ("public", "auth_svc"):
        if stray_schema == target_schema:
            continue
        sql = f"""
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.tables
                    WHERE table_schema = '{stray_schema}' AND table_name = '{table_name}'
                ) THEN
                    IF NOT EXISTS (
                        SELECT 1 FROM information_schema.tables
                        WHERE table_schema = '{target_schema}' AND table_name = '{table_name}'
                    ) THEN
                        EXECUTE 'ALTER TABLE {stray_schema}.{table_name} SET SCHEMA {target_schema}';
                    ELSE
                        EXECUTE 'DROP TABLE IF EXISTS {stray_schema}.{table_name} CASCADE';
                    END IF;
                END IF;
            END $$;
        """  # noqa: S608
        conn.execute(text(sql))


def apply_v10_schema(conn: Connection) -> None:
    """Idempotently apply v10.0 backoffice_notifications table, users.last_login_at & path_mode columns."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        for tbl, col, ddl_type in (
            ("users", "last_login_at", "DATETIME"),
            ("se_goal_blueprints", "path_mode", "VARCHAR(32) NOT NULL DEFAULT 'focused_domain'"),
            ("user_learning_paths", "path_mode", "VARCHAR(32) NOT NULL DEFAULT 'focused_domain'"),
        ):
            cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({tbl});")).fetchall()}
            if cols and col not in cols:
                conn.execute(text(f"ALTER TABLE {tbl} ADD COLUMN {col} {ddl_type};"))
        conn.execute(
            text("UPDATE se_goal_blueprints SET path_mode = 'se_adaptive' WHERE slug = 'fresher-se-core';")
        )
        return

    for schema_name in ("auth_svc", "content_svc", "assess_svc", "rec_ai_svc"):
        conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {schema_name};"))

    # 1. auth_svc.users.last_login_at
    conn.execute(
        text("ALTER TABLE auth_svc.users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;")
    )

    # 2. content_svc.se_goal_blueprints.path_mode & assess_svc.user_learning_paths.path_mode
    _pg_move_or_ensure_table_in_schema(conn, "content_svc", "se_goal_blueprints")
    _pg_move_or_ensure_table_in_schema(conn, "assess_svc", "user_learning_paths")
    conn.execute(
        text(
            "ALTER TABLE content_svc.se_goal_blueprints "
            "ADD COLUMN IF NOT EXISTS path_mode VARCHAR(32) NOT NULL DEFAULT 'focused_domain';"
        )
    )
    conn.execute(
        text(
            "UPDATE content_svc.se_goal_blueprints "
            "SET path_mode = 'se_adaptive' WHERE slug = 'fresher-se-core';"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_learning_paths "
            "ADD COLUMN IF NOT EXISTS path_mode VARCHAR(32) NOT NULL DEFAULT 'focused_domain';"
        )
    )
    conn.execute(
        text(
            "UPDATE assess_svc.user_learning_paths "
            "SET path_mode = 'se_adaptive' WHERE goal_blueprint_slug = 'fresher-se-core';"
        )
    )

    # 3. rec_ai_svc.backoffice_notifications
    _pg_move_or_ensure_table_in_schema(conn, "rec_ai_svc", "backoffice_notifications")
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS rec_ai_svc.backoffice_notifications (
                id UUID PRIMARY KEY,
                dedupe_key VARCHAR(160) UNIQUE,
                category VARCHAR(32) NOT NULL,
                severity VARCHAR(16) NOT NULL DEFAULT 'warning',
                title VARCHAR(200) NOT NULL,
                message TEXT NOT NULL,
                target_role VARCHAR(16) NOT NULL DEFAULT 'all',
                target_view VARCHAR(48) NOT NULL,
                target_tab VARCHAR(32),
                domain_slug VARCHAR(64),
                concept_slug VARCHAR(64),
                action_url VARCHAR(256),
                read_at TIMESTAMPTZ,
                dismissed_at TIMESTAMPTZ,
                resolved_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_bo_notif_role_created
                ON rec_ai_svc.backoffice_notifications (target_role, created_at DESC);
            """
        )
    )

    # 4. Ensure isolated microservice DB roles retain table privileges on newly added tables
    conn.execute(
        text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rec_ai_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA rec_ai_svc TO rec_ai_svc_user;
                END IF;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA auth_svc TO auth_svc_user;
                END IF;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA content_svc TO content_svc_user;
                END IF;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'assess_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA assess_svc TO assess_svc_user;
                END IF;
            END $$;
            """
        )
    )


def rollback_v10_schema(conn: Connection) -> None:
    """Cleanly downgrade v10.0 schema extensions."""
    if conn.dialect.name == "sqlite":
        conn.execute(text("DROP TABLE IF EXISTS backoffice_notifications;"))
        return

    conn.execute(text("DROP TABLE IF EXISTS rec_ai_svc.backoffice_notifications CASCADE;"))
    conn.execute(text("ALTER TABLE assess_svc.user_learning_paths DROP COLUMN IF EXISTS path_mode;"))
    conn.execute(text("ALTER TABLE content_svc.se_goal_blueprints DROP COLUMN IF EXISTS path_mode;"))
    conn.execute(text("ALTER TABLE auth_svc.users DROP COLUMN IF EXISTS last_login_at;"))
