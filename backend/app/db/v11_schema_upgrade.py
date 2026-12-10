"""Shared v11.0 schema hardening & legacy competency normalization helper for Alembic 0006 & migrations registry (D-73)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base


def _apply_v11_sqlite(conn: Connection) -> None:
    Base.metadata.create_all(bind=conn)
    existing_tables = {
        row[0]
        for row in conn.execute(
            text("SELECT name FROM sqlite_master WHERE type='table';")
        ).fetchall()
    }
    if "user_learning_paths" in existing_tables:
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_user_learning_paths_single_active "
                "ON user_learning_paths (user_id) WHERE status = 'active';"
            )
        )
    if "code_challenges" in existing_tables:
        conn.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_code_challenges_single_active "
                "ON code_challenges (concept_slug) WHERE is_active = 1;"
            )
        )
    if "user_node_competency" in existing_tables:
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_user_node_competency_concept_slug "
                "ON user_node_competency (concept_slug);"
            )
        )
        conn.execute(
            text(
                """
                UPDATE user_node_competency
                SET highest_verified_tier = 5
                WHERE depth_level_norm >= 1.0
                  AND code_practice_score >= 1.0
                  AND highest_verified_tier < 5;
                """
            )
        )
    if "outbox_events" in existing_tables:
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_assess_outbox_pending "
                "ON outbox_events (created_at) WHERE published_at IS NULL;"
            )
        )
    if "rl_experience_buffer" in existing_tables:
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS idx_rl_buf_cohort_ver_created "
                "ON rl_experience_buffer (cohort_type, graph_version, content_version, created_at);"
            )
        )


def apply_v11_schema(conn: Connection) -> None:
    """Apply v11.0 constraints, partial unique indexes, performance indexes & legacy normalization."""
    if conn.dialect.name == "sqlite":
        _apply_v11_sqlite(conn)
        return

    conn.execute(text("CREATE SCHEMA IF NOT EXISTS assess_svc;"))
    conn.execute(text("CREATE SCHEMA IF NOT EXISTS content_svc;"))
    conn.execute(text("CREATE SCHEMA IF NOT EXISTS rec_ai_svc;"))

    # 1. Deduplicate active learning paths per user before adding partial unique index
    conn.execute(
        text(
            """
            WITH ranked AS (
                SELECT id, ROW_NUMBER() OVER (
                    PARTITION BY user_id ORDER BY updated_at DESC, created_at DESC, id DESC
                ) AS rn
                FROM assess_svc.user_learning_paths
                WHERE status = 'active'
            )
            UPDATE assess_svc.user_learning_paths AS lp
            SET status = 'paused'
            FROM ranked
            WHERE lp.id = ranked.id AND ranked.rn > 1;
            """
        )
    )
    conn.execute(
        text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_user_learning_paths_single_active "
            "ON assess_svc.user_learning_paths (user_id) WHERE status = 'active';"
        )
    )

    # 2. Deduplicate active code challenges per concept before adding partial unique index
    conn.execute(
        text(
            """
            WITH ranked_ch AS (
                SELECT id, ROW_NUMBER() OVER (
                    PARTITION BY concept_slug ORDER BY version DESC, id DESC
                ) AS rn
                FROM content_svc.code_challenges
                WHERE is_active IS TRUE
            )
            UPDATE content_svc.code_challenges AS ch
            SET is_active = FALSE
            FROM ranked_ch
            WHERE ch.id = ranked_ch.id AND ranked_ch.rn > 1;
            """
        )
    )
    conn.execute(
        text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_code_challenges_single_active "
            "ON content_svc.code_challenges (concept_slug) WHERE is_active IS TRUE;"
        )
    )

    # 3. Competency concept index + CHECK constraint + idempotent legacy normalization
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_user_node_competency_concept_slug "
            "ON assess_svc.user_node_competency (concept_slug);"
        )
    )
    conn.execute(
        text(
            """
            UPDATE assess_svc.user_node_competency
            SET highest_verified_tier = LEAST(5, GREATEST(0, highest_verified_tier))
            WHERE highest_verified_tier < 0 OR highest_verified_tier > 5;
            """
        )
    )
    conn.execute(
        text(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conname = 'ck_comp_highest_verified_tier'
                ) THEN
                    ALTER TABLE assess_svc.user_node_competency
                    ADD CONSTRAINT ck_comp_highest_verified_tier
                    CHECK (highest_verified_tier BETWEEN 0 AND 5);
                END IF;
            END $$;
            """
        )
    )

    # Ensure 1.00 Mastery rows with completed Lab carry highest_verified_tier = 5
    conn.execute(
        text(
            """
            UPDATE assess_svc.user_node_competency
            SET highest_verified_tier = 5
            WHERE depth_level_norm >= 1.0
              AND code_practice_score >= 1.0
              AND highest_verified_tier < 5;
            """
        )
    )
    # Normalize unverified legacy 0.75..0.99 rows (no depth_probe session >= tier 5) back to tier-aligned depth
    conn.execute(
        text(
            """
            WITH verified_probes AS (
                SELECT user_id, concept_slug, COALESCE(MAX(highest_passed_tier), 0) AS max_tier
                FROM assess_svc.assessment_sessions
                WHERE session_mode = 'depth_probe' AND concept_slug IS NOT NULL
                GROUP BY user_id, concept_slug
            )
            UPDATE assess_svc.user_node_competency AS c
            SET highest_verified_tier = COALESCE(vp.max_tier, 0),
                depth_level_norm = CASE
                    WHEN COALESCE(vp.max_tier, 0) >= 4 THEN 0.65
                    WHEN COALESCE(vp.max_tier, 0) = 3 THEN 0.60
                    ELSE 0.50
                END
            FROM (
                SELECT c2.user_id, c2.concept_slug, vp2.max_tier
                FROM assess_svc.user_node_competency AS c2
                LEFT JOIN verified_probes AS vp2
                  ON vp2.user_id = c2.user_id AND vp2.concept_slug = c2.concept_slug
                WHERE c2.depth_level_norm >= 0.75
                  AND c2.depth_level_norm < 1.0
                  AND c2.highest_verified_tier < 5
                  AND COALESCE(vp2.max_tier, 0) < 5
            ) AS vp
            WHERE c.user_id = vp.user_id AND c.concept_slug = vp.concept_slug;
            """
        )
    )

    # 4. Partial Outbox pending indexes + RL experience buffer composite index
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_assess_outbox_pending "
            "ON assess_svc.outbox_events (created_at) WHERE published_at IS NULL;"
        )
    )
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_content_outbox_pending "
            "ON content_svc.outbox_events (created_at) WHERE published_at IS NULL;"
        )
    )
    conn.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_rl_buf_cohort_ver_created "
            "ON rec_ai_svc.rl_experience_buffer (cohort_type, graph_version, content_version, created_at DESC);"
        )
    )

    # 5. Consolidate schema_migrations into auth_svc before dropping public.schema_migrations
    #    so first-boot fresh PostgreSQL runs (where search_path starts as public) keep resolving schema_migrations.
    conn.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS auth_svc.schema_migrations (
                version VARCHAR(64) PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL
            );
            DO $$
            BEGIN
                IF to_regclass('public.schema_migrations') IS NOT NULL THEN
                    INSERT INTO auth_svc.schema_migrations (version, applied_at)
                    SELECT version, applied_at FROM public.schema_migrations
                    ON CONFLICT (version) DO NOTHING;
                    DROP TABLE public.schema_migrations;
                END IF;
            END $$;
            SET search_path TO auth_svc, content_svc, assess_svc, rec_ai_svc, public;
            """
        )
    )

    # 6. Re-grant privileges to isolated service DB roles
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
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA content_svc TO content_svc_user;
                END IF;
                IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rec_ai_svc_user') THEN
                    GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA rec_ai_svc TO rec_ai_svc_user;
                END IF;
            END $$;
            """
        )
    )


def rollback_v11_schema(conn: Connection) -> None:
    """Cleanly downgrade v11.0 indexes & constraints."""
    if conn.dialect.name == "sqlite":
        return
    conn.execute(text("DROP INDEX IF EXISTS rec_ai_svc.idx_rl_buf_cohort_ver_created;"))
    conn.execute(text("DROP INDEX IF EXISTS content_svc.idx_content_outbox_pending;"))
    conn.execute(text("DROP INDEX IF EXISTS assess_svc.idx_assess_outbox_pending;"))
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "DROP CONSTRAINT IF EXISTS ck_comp_highest_verified_tier;"
        )
    )
    conn.execute(text("DROP INDEX IF EXISTS assess_svc.idx_user_node_competency_concept_slug;"))
    conn.execute(text("DROP INDEX IF EXISTS content_svc.uq_code_challenges_single_active;"))
    conn.execute(text("DROP INDEX IF EXISTS assess_svc.uq_user_learning_paths_single_active;"))
