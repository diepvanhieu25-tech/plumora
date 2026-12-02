"""Shared v5.1 schema upgrade/downgrade helper for Alembic 0003 & versioned DB migrations (D-50..D-52)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base

V5_1_PG_ADD_COLUMNS: tuple[tuple[str, str, str, str], ...] = (
    ("auth_svc", "users", "email", "VARCHAR(255)"),
    ("auth_svc", "users", "email_verified", "BOOLEAN NOT NULL DEFAULT TRUE"),
    ("auth_svc", "users", "auth_provider", "VARCHAR(32) NOT NULL DEFAULT 'local'"),
    ("auth_svc", "users", "avatar_url", "VARCHAR(512)"),
)


def apply_v5_1_schema(conn: Connection) -> None:
    """Idempotently apply v5.1 auth/onboarding/notification tables & columns."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        for _, table, col, pg_type in V5_1_PG_ADD_COLUMNS:
            existing = {
                row[1] for row in conn.execute(text(f"PRAGMA table_info({table});")).fetchall()
            }
            if existing and col not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {pg_type};"))
        return

    # 1. Extend auth_svc.users
    for schema, table, col, pg_type in V5_1_PG_ADD_COLUMNS:
        conn.execute(
            text(f"ALTER TABLE {schema}.{table} ADD COLUMN IF NOT EXISTS {col} {pg_type};")
        )
    conn.execute(
        text(
            """
            ALTER TABLE auth_svc.users ALTER COLUMN password_hash DROP NOT NULL;
            CREATE UNIQUE INDEX IF NOT EXISTS uq_auth_users_email_lower
                ON auth_svc.users (LOWER(email)) WHERE email IS NOT NULL;
            """
        )
    )

    # 2. auth_svc.user_oauth_identities
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS auth_svc.user_oauth_identities (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES auth_svc.users(id) ON DELETE CASCADE,
                provider VARCHAR(32) NOT NULL,
                provider_user_id VARCHAR(128) NOT NULL,
                email VARCHAR(255),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_oauth_provider_uid UNIQUE (provider, provider_user_id)
            );
            CREATE INDEX IF NOT EXISTS idx_oauth_identities_user
                ON auth_svc.user_oauth_identities (user_id);
            """
        )
    )

    # 3. auth_svc.email_verification_tokens
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS auth_svc.email_verification_tokens (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL REFERENCES auth_svc.users(id) ON DELETE CASCADE,
                token_hash VARCHAR(64) NOT NULL UNIQUE,
                expires_at TIMESTAMPTZ NOT NULL,
                used_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_email_verif_tokens_user
                ON auth_svc.email_verification_tokens (user_id);
            """
        )
    )

    # 4. assess_svc.learner_discovery_profiles
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS assess_svc.learner_discovery_profiles (
                user_id UUID PRIMARY KEY,
                interest_tracks_json JSONB NOT NULL DEFAULT '[]'::jsonb,
                experience_level VARCHAR(32) NOT NULL DEFAULT 'beginner',
                weekly_minutes INTEGER NOT NULL DEFAULT 240,
                cluster_scores_json JSONB NOT NULL DEFAULT '{}'::jsonb,
                recommended_blueprints_json JSONB NOT NULL DEFAULT '[]'::jsonb,
                answered_question_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
                skipped BOOLEAN NOT NULL DEFAULT FALSE,
                completed_at TIMESTAMPTZ,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        )
    )

    # 5. assess_svc.user_notifications
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS assess_svc.user_notifications (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL,
                category VARCHAR(32) NOT NULL,
                severity VARCHAR(16) NOT NULL DEFAULT 'info',
                title VARCHAR(160) NOT NULL,
                body TEXT NOT NULL,
                action_url VARCHAR(256),
                dedupe_key VARCHAR(128),
                is_read BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_user_notifications_user_read
                ON assess_svc.user_notifications (user_id, is_read, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_user_notifications_dedupe
                ON assess_svc.user_notifications (user_id, dedupe_key, created_at DESC);
            """
        )
    )

    # 6. Grant privileges to isolated service roles if they exist
    conn.execute(
        text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auth_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA auth_svc TO auth_svc_user;
                END IF;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'assess_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA assess_svc TO assess_svc_user;
                END IF;
            END $$;
            """
        )
    )


def rollback_v5_1_schema(conn: Connection) -> None:
    """Cleanly downgrade v5.1 tables & columns."""
    if conn.dialect.name == "sqlite":
        for tbl in (
            "user_notifications",
            "learner_discovery_profiles",
            "email_verification_tokens",
            "user_oauth_identities",
        ):
            conn.execute(text(f"DROP TABLE IF EXISTS {tbl};"))
        return

    conn.execute(text("DROP TABLE IF EXISTS assess_svc.user_notifications CASCADE;"))
    conn.execute(text("DROP TABLE IF EXISTS assess_svc.learner_discovery_profiles CASCADE;"))
    conn.execute(text("DROP TABLE IF EXISTS auth_svc.email_verification_tokens CASCADE;"))
    conn.execute(text("DROP TABLE IF EXISTS auth_svc.user_oauth_identities CASCADE;"))
    conn.execute(text("DROP INDEX IF EXISTS auth_svc.uq_auth_users_email_lower;"))
    for schema, table, col, _ in reversed(V5_1_PG_ADD_COLUMNS):
        conn.execute(text(f"ALTER TABLE {schema}.{table} DROP COLUMN IF EXISTS {col};"))
