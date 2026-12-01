"""Shared v5.0 schema upgrade/downgrade helper for Alembic 0002 & versioned DB migrations (D-48)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base

V5_PG_ADD_COLUMNS: tuple[tuple[str, str, str, str], ...] = (
    ("auth_svc", "users", "cohort_type", "VARCHAR(16) NOT NULL DEFAULT 'standard'"),
    ("auth_svc", "users", "is_active", "BOOLEAN NOT NULL DEFAULT TRUE"),
    ("content_svc", "domains", "lifecycle_status", "VARCHAR(24) NOT NULL DEFAULT 'published'"),
    ("content_svc", "domains", "content_version", "INTEGER NOT NULL DEFAULT 1"),
    ("content_svc", "domain_concept_map", "sdlc_cluster", "VARCHAR(32) NOT NULL DEFAULT 'backend'"),
    ("content_svc", "domain_concept_map", "lifecycle_status", "VARCHAR(24) NOT NULL DEFAULT 'published'"),
    ("content_svc", "domain_concept_map", "diagram_dsl_json", "JSONB"),
    ("content_svc", "domain_concept_map", "implicit_review_weights_json", "JSONB NOT NULL DEFAULT '{}'::jsonb"),
    ("content_svc", "depth_questions", "question_role", "VARCHAR(24) NOT NULL DEFAULT 'depth_probe'"),
    ("content_svc", "code_challenges", "lab_type", "VARCHAR(32) NOT NULL DEFAULT 'pr_audit'"),
    ("content_svc", "code_challenges", "lab_config_json", "JSONB NOT NULL DEFAULT '{}'::jsonb"),
    ("assess_svc", "user_node_competency", "effective_mastery", "DOUBLE PRECISION NOT NULL DEFAULT 0.0"),
    ("assess_svc", "user_node_competency", "uncertainty", "DOUBLE PRECISION NOT NULL DEFAULT 1.0"),
    ("assess_svc", "user_node_competency", "fail_streak", "INTEGER NOT NULL DEFAULT 0"),
    ("assess_svc", "user_node_competency", "hint_usage_rate", "DOUBLE PRECISION NOT NULL DEFAULT 0.0"),
    ("assess_svc", "user_node_competency", "avg_latency_ms", "INTEGER NOT NULL DEFAULT 0"),
    ("assess_svc", "attempt_records", "latency_ms", "INTEGER NOT NULL DEFAULT 0"),
    ("assess_svc", "attempt_records", "hint_count", "INTEGER NOT NULL DEFAULT 0"),
    ("assess_svc", "attempt_records", "runs_to_pass", "INTEGER NOT NULL DEFAULT 0"),
    ("assess_svc", "attempt_records", "content_version", "INTEGER NOT NULL DEFAULT 1"),
    ("assess_svc", "attempt_records", "zpd_feedback", "VARCHAR(24)"),
    ("rec_ai_svc", "recommendation_logs", "graph_version", "INTEGER NOT NULL DEFAULT 1"),
    ("rec_ai_svc", "recommendation_logs", "unmasked_valid", "BOOLEAN NOT NULL DEFAULT TRUE"),
    ("rec_ai_svc", "recommendation_logs", "predicted_value_v", "DOUBLE PRECISION NOT NULL DEFAULT 0.0"),
    ("rec_ai_svc", "recommendation_logs", "behavior_prob", "DOUBLE PRECISION NOT NULL DEFAULT 1.0"),
    ("rec_ai_svc", "recommendation_logs", "outcome_status", "VARCHAR(24) NOT NULL DEFAULT 'pending'"),
    ("rec_ai_svc", "recommendation_logs", "resolved_at", "TIMESTAMPTZ"),
    ("rec_ai_svc", "rl_experience_buffer", "graph_version", "INTEGER NOT NULL DEFAULT 1"),
    ("rec_ai_svc", "rl_experience_buffer", "content_version", "INTEGER NOT NULL DEFAULT 1"),
    ("rec_ai_svc", "rl_experience_buffer", "behavior_prob", "DOUBLE PRECISION NOT NULL DEFAULT 1.0"),
    ("rec_ai_svc", "rl_experience_buffer", "goal_mastered", "BOOLEAN NOT NULL DEFAULT FALSE"),
    ("rec_ai_svc", "rl_experience_buffer", "cohort_type", "VARCHAR(16) NOT NULL DEFAULT 'standard'"),
    ("rec_ai_svc", "rl_experience_buffer", "node_order_json", "JSONB NOT NULL DEFAULT '[]'::jsonb"),
    ("rec_ai_svc", "rl_experience_buffer", "adj_snapshot_json", "JSONB NOT NULL DEFAULT '{}'::jsonb"),
    ("rec_ai_svc", "rl_experience_buffer", "has_lab_mask_json", "JSONB NOT NULL DEFAULT '[]'::jsonb"),
    ("rec_ai_svc", "model_registry", "num_layers", "INTEGER NOT NULL DEFAULT 3"),
    ("rec_ai_svc", "model_registry", "retrain_recommended", "BOOLEAN NOT NULL DEFAULT FALSE"),
    ("rec_ai_svc", "model_registry", "training_history_json", "JSONB NOT NULL DEFAULT '{}'::jsonb"),
    ("rec_ai_svc", "model_registry", "benchmark_4tier_json", "JSONB NOT NULL DEFAULT '{}'::jsonb"),
    ("rec_ai_svc", "model_registry", "sanity_checks_json", "JSONB NOT NULL DEFAULT '{}'::jsonb"),
)


def apply_v5_se_platform_schema(conn: Connection) -> None:
    """Idempotently apply v5.0 tables & columns across 4 PostgreSQL schemas (or SQLite)."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        for _, table, col, pg_type in V5_PG_ADD_COLUMNS:
            existing = {
                row[1] for row in conn.execute(text(f"PRAGMA table_info({table});")).fetchall()
            }
            if existing and col not in existing:
                sqlite_type = (
                    pg_type.replace("JSONB", "TEXT")
                    .replace("::jsonb", "")
                    .replace("DOUBLE PRECISION", "REAL")
                    .replace("TIMESTAMPTZ", "DATETIME")
                )
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {sqlite_type};"))
        return

    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS content_svc.se_goal_blueprints (
                slug VARCHAR(64) PRIMARY KEY,
                title VARCHAR(128) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                target_role VARCHAR(64) NOT NULL DEFAULT 'Software Engineer',
                primary_domain_slug VARCHAR(64) NOT NULL DEFAULT 'backend',
                goal_nodes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
                default_weekly_minutes INTEGER NOT NULL DEFAULT 180,
                is_published BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """
        )
    )
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS assess_svc.user_learning_paths (
                id UUID PRIMARY KEY,
                user_id UUID NOT NULL,
                domain_slug VARCHAR(64) NOT NULL DEFAULT 'backend',
                goal_blueprint_slug VARCHAR(64),
                goal_type VARCHAR(24) NOT NULL DEFAULT 'full_domain',
                target_concept_slugs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
                weekly_minutes INTEGER NOT NULL DEFAULT 180,
                active_graph_version INTEGER NOT NULL DEFAULT 1,
                status VARCHAR(24) NOT NULL DEFAULT 'active',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_user_learning_paths_user_domain UNIQUE (user_id, domain_slug)
            );
            CREATE INDEX IF NOT EXISTS idx_user_learning_paths_user
                ON assess_svc.user_learning_paths (user_id);
            """
        )
    )
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS rec_ai_svc.llm_usage_logs (
                id UUID PRIMARY KEY,
                caller_feature VARCHAR(48) NOT NULL,
                model_name VARCHAR(64) NOT NULL DEFAULT 'deterministic',
                status VARCHAR(24) NOT NULL DEFAULT 'fallback',
                latency_ms INTEGER NOT NULL DEFAULT 0,
                tokens_total INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_llm_usage_logs_feature_created
                ON rec_ai_svc.llm_usage_logs (caller_feature, created_at);
            """
        )
    )
    for dup_tbl in ("se_goal_blueprints", "user_learning_paths", "llm_usage_logs"):
        conn.execute(text(f"DROP TABLE IF EXISTS public.{dup_tbl} CASCADE;"))

    for schema, table, col, pg_type in V5_PG_ADD_COLUMNS:
        conn.execute(
            text(f"ALTER TABLE IF EXISTS {schema}.{table} ADD COLUMN IF NOT EXISTS {col} {pg_type};")
        )

    for schema, login_user, role_name in (
        ("auth_svc", "auth_svc_user", "auth_role"),
        ("content_svc", "content_svc_user", "content_role"),
        ("assess_svc", "assess_svc_user", "assess_role"),
        ("rec_ai_svc", "rec_ai_svc_user", "rec_ai_role"),
    ):
        conn.execute(
            text(
                f"GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA {schema} "
                f"TO {login_user}, {role_name};"
            )
        )


def rollback_v5_se_platform_schema(conn: Connection) -> None:
    """Roll back v5.0 tables & columns back to 0001_v4_baseline."""
    if conn.dialect.name == "sqlite":
        for tbl in ("llm_usage_logs", "user_learning_paths", "se_goal_blueprints"):
            conn.execute(text(f"DROP TABLE IF EXISTS {tbl};"))
        return

    conn.execute(text("DROP TABLE IF EXISTS rec_ai_svc.llm_usage_logs CASCADE;"))
    conn.execute(text("DROP TABLE IF EXISTS assess_svc.user_learning_paths CASCADE;"))
    conn.execute(text("DROP TABLE IF EXISTS content_svc.se_goal_blueprints CASCADE;"))
    for schema, table, col, _ in reversed(V5_PG_ADD_COLUMNS):
        conn.execute(text(f"ALTER TABLE IF EXISTS {schema}.{table} DROP COLUMN IF EXISTS {col};"))
