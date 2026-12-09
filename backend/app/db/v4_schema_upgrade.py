"""Extracted v3/v4 schema migration steps (0010 & 0011) keeping migrations.py <= 550 LOC."""

from __future__ import annotations

from sqlalchemy import Connection, text


def apply_0010_v3_outbox_columns(conn: Connection) -> None:
    """Add per-schema outbox/consumed tables, drop cross-schema user FKs, and add v3 content/playbook columns."""
    if conn.dialect.name == "sqlite":
        existing_tables = {
            row[0]
            for row in conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table';")
            ).fetchall()
        }
        if "user_node_competency" in existing_tables:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(user_node_competency);")).fetchall()
            }
            if "playbook_completed_at" not in cols:
                conn.execute(
                    text("ALTER TABLE user_node_competency ADD COLUMN playbook_completed_at DATETIME;")
                )
        if "depth_questions" in existing_tables:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(depth_questions);")).fetchall()
            }
            if "is_active" not in cols:
                conn.execute(
                    text("ALTER TABLE depth_questions ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1;")
                )
            if "version" not in cols:
                conn.execute(
                    text("ALTER TABLE depth_questions ADD COLUMN version INTEGER NOT NULL DEFAULT 1;")
                )
            if "display_order" not in cols:
                conn.execute(
                    text("ALTER TABLE depth_questions ADD COLUMN display_order INTEGER NOT NULL DEFAULT 0;")
                )
        if "code_challenges" in existing_tables:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(code_challenges);")).fetchall()
            }
            if "setup_sql" not in cols:
                conn.execute(text("ALTER TABLE code_challenges ADD COLUMN setup_sql TEXT;"))
            if "is_active" not in cols:
                conn.execute(
                    text("ALTER TABLE code_challenges ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT 1;")
                )
            if "version" not in cols:
                conn.execute(
                    text("ALTER TABLE code_challenges ADD COLUMN version INTEGER NOT NULL DEFAULT 1;")
                )
            if "display_order" not in cols:
                conn.execute(
                    text("ALTER TABLE code_challenges ADD COLUMN display_order INTEGER NOT NULL DEFAULT 0;")
                )
        return

    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS content_svc.outbox_events (
                id UUID PRIMARY KEY,
                event_id UUID UNIQUE NOT NULL,
                event_type VARCHAR(64) NOT NULL,
                stream_name VARCHAR(64) NOT NULL,
                payload_json JSONB NOT NULL,
                published_at TIMESTAMPTZ NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        )
    )
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_content_outbox_unpublished_created "
            "ON content_svc.outbox_events (published_at, created_at);"
        )
    )
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS assess_svc.consumed_events (
                event_id UUID PRIMARY KEY,
                consumer_group VARCHAR(64) NOT NULL,
                consumed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        )
    )
    conn.execute(
        text(
            "GRANT SELECT, INSERT, UPDATE, DELETE ON content_svc.outbox_events "
            "TO content_svc_user, content_role;"
        )
    )
    conn.execute(
        text(
            "GRANT SELECT, INSERT, UPDATE, DELETE ON assess_svc.consumed_events "
            "TO assess_svc_user, assess_role;"
        )
    )

    for schema_name, tbl_name in (
        ("assess_svc", "user_concept_mastery"),
        ("assess_svc", "quiz_attempts"),
        ("assess_svc", "user_node_competency"),
        ("assess_svc", "assessment_sessions"),
        ("assess_svc", "attempt_records"),
        ("rec_ai_svc", "recommendation_logs"),
    ):
        fk_names = list(
            conn.execute(
                text(
                    """
                    SELECT tc.constraint_name
                    FROM information_schema.table_constraints tc
                    JOIN information_schema.referential_constraints rc
                      ON tc.constraint_name = rc.constraint_name
                     AND tc.constraint_schema = rc.constraint_schema
                    JOIN information_schema.table_constraints pk
                      ON rc.unique_constraint_name = pk.constraint_name
                     AND rc.unique_constraint_schema = pk.constraint_schema
                    WHERE tc.constraint_type = 'FOREIGN KEY'
                      AND tc.table_schema = :schema
                      AND tc.table_name = :tbl
                      AND pk.table_name = 'users'
                    """
                ),
                {"schema": schema_name, "tbl": tbl_name},
            ).scalars()
        )
        for fk_name in fk_names:
            conn.execute(
                text(f'ALTER TABLE {schema_name}.{tbl_name} DROP CONSTRAINT IF EXISTS "{fk_name}";')
            )

    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "ADD COLUMN IF NOT EXISTS playbook_completed_at TIMESTAMPTZ;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.depth_questions "
            "ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.depth_questions "
            "ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.depth_questions "
            "ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.code_challenges "
            "ADD COLUMN IF NOT EXISTS setup_sql TEXT;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.code_challenges "
            "ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.code_challenges "
            "ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE content_svc.code_challenges "
            "ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0;"
        )
    )


def apply_0011_v4_drop_legacy(conn: Connection) -> None:
    """Drop retired MVP v1 tables and upgrade recommendation_logs to v2 multi-domain schema (D-31)."""
    legacy_tables = (
        "quiz_attempts",
        "user_concept_mastery",
        "quiz_questions",
        "concept_prerequisites",
        "concepts",
    )
    if conn.dialect.name == "sqlite":
        for tbl in legacy_tables:
            conn.execute(text(f"DROP TABLE IF EXISTS {tbl};"))
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(recommendation_logs);")).fetchall()
        }
        if cols:
            if "domain_slug" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE recommendation_logs "
                        "ADD COLUMN domain_slug VARCHAR(64) NOT NULL DEFAULT 'backend';"
                    )
                )
            if "recommended_concept_slug" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE recommendation_logs "
                        "ADD COLUMN recommended_concept_slug VARCHAR(64);"
                    )
                )
            if "recommended_mode" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE recommendation_logs ADD COLUMN recommended_mode VARCHAR(32);"
                    )
                )
        return

    for schema_name in ("assess_svc", "content_svc", "public"):
        for tbl in legacy_tables:
            conn.execute(text(f"DROP TABLE IF EXISTS {schema_name}.{tbl} CASCADE;"))

    conn.execute(
        text(
            "ALTER TABLE IF EXISTS rec_ai_svc.recommendation_logs "
            "ADD COLUMN IF NOT EXISTS domain_slug VARCHAR(64) NOT NULL DEFAULT 'backend';"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE IF EXISTS rec_ai_svc.recommendation_logs "
            "ADD COLUMN IF NOT EXISTS recommended_concept_slug VARCHAR(64);"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE IF EXISTS rec_ai_svc.recommendation_logs "
            "ADD COLUMN IF NOT EXISTS recommended_mode VARCHAR(32);"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE IF EXISTS rec_ai_svc.recommendation_logs "
            "ALTER COLUMN state_version SET DEFAULT 1;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE IF EXISTS rec_ai_svc.recommendation_logs "
            "DROP COLUMN IF EXISTS recommended_action_id;"
        )
    )
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_rec_logs_domain_created "
            "ON rec_ai_svc.recommendation_logs (domain_slug, created_at);"
        )
    )
    conn.execute(
        text(
            "GRANT SELECT, INSERT, UPDATE, DELETE ON rec_ai_svc.recommendation_logs "
            "TO rec_ai_svc_user, rec_ai_role;"
        )
    )
