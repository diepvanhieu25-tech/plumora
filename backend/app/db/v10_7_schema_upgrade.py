"""Shared v10.7 schema upgrade/downgrade helper for Alembic 0005 & migrations registry (D-72 / INV-SEQ-05)."""

from __future__ import annotations

from sqlalchemy import Connection, text

from app.db.base import Base


def apply_v10_7_schema(conn: Connection) -> None:
    """Add placement_cleared & highest_verified_tier to user_node_competency with idempotent backfill."""
    if conn.dialect.name == "sqlite":
        Base.metadata.create_all(bind=conn)
        cols = {
            row[1]
            for row in conn.execute(text("PRAGMA table_info(user_node_competency);")).fetchall()
        }
        if cols:
            if "placement_cleared" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE user_node_competency "
                        "ADD COLUMN placement_cleared BOOLEAN NOT NULL DEFAULT 0;"
                    )
                )
            if "highest_verified_tier" not in cols:
                conn.execute(
                    text(
                        "ALTER TABLE user_node_competency "
                        "ADD COLUMN highest_verified_tier INTEGER NOT NULL DEFAULT 0;"
                    )
                )
            conn.execute(
                text(
                    """
                    UPDATE user_node_competency
                    SET placement_cleared = 1
                    WHERE EXISTS (
                        SELECT 1 FROM attempt_records a
                        WHERE a.user_id = user_node_competency.user_id
                          AND a.concept_slug = user_node_competency.concept_slug
                          AND a.attempt_type = 'placement'
                          AND a.passed = 1
                    );
                    """
                )
            )
            conn.execute(
                text(
                    """
                    UPDATE user_node_competency
                    SET highest_verified_tier = MAX(
                        highest_verified_tier,
                        COALESCE(
                            (
                                SELECT MAX(s.highest_passed_tier)
                                FROM assessment_sessions s
                                WHERE s.user_id = user_node_competency.user_id
                                  AND s.concept_slug = user_node_competency.concept_slug
                                  AND s.session_mode = 'depth_probe'
                            ),
                            CASE WHEN depth_level_norm >= 0.75 THEN 5 ELSE 0 END
                        )
                    );
                    """
                )
            )
        return

    conn.execute(text("CREATE SCHEMA IF NOT EXISTS assess_svc;"))
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "ADD COLUMN IF NOT EXISTS placement_cleared BOOLEAN NOT NULL DEFAULT FALSE;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "ADD COLUMN IF NOT EXISTS highest_verified_tier INTEGER NOT NULL DEFAULT 0;"
        )
    )
    conn.execute(
        text(
            """
            UPDATE assess_svc.user_node_competency AS c
            SET placement_cleared = TRUE
            WHERE EXISTS (
                SELECT 1
                FROM assess_svc.attempt_records AS a
                WHERE a.user_id = c.user_id
                  AND a.concept_slug = c.concept_slug
                  AND a.attempt_type = 'placement'
                  AND a.passed IS TRUE
            );
            """
        )
    )
    conn.execute(
        text(
            """
            UPDATE assess_svc.user_node_competency AS c
            SET highest_verified_tier = GREATEST(
                c.highest_verified_tier,
                COALESCE(
                    (
                        SELECT MAX(s.highest_passed_tier)
                        FROM assess_svc.assessment_sessions AS s
                        WHERE s.user_id = c.user_id
                          AND s.concept_slug = c.concept_slug
                          AND s.session_mode = 'depth_probe'
                    ),
                    CASE WHEN c.depth_level_norm >= 0.75 THEN 5 ELSE 0 END
                )
            );
            """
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


def rollback_v10_7_schema(conn: Connection) -> None:
    """Cleanly downgrade v10.7 sequential mastery guard columns."""
    if conn.dialect.name == "sqlite":
        return
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "DROP COLUMN IF EXISTS highest_verified_tier;"
        )
    )
    conn.execute(
        text(
            "ALTER TABLE assess_svc.user_node_competency "
            "DROP COLUMN IF EXISTS placement_cleared;"
        )
    )
