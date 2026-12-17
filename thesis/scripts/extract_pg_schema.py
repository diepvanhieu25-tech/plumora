#!/usr/bin/env python3
"""Extract live PostgreSQL 16 schema metadata across Plumora's 4 isolated schemas."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

SCHEMAS = ("auth_svc", "content_svc", "assess_svc", "rec_ai_svc")

SQL_QUERY = """
WITH tbls AS (
    SELECT c.oid, n.nspname AS schema_name, c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname IN ('auth_svc', 'content_svc', 'assess_svc', 'rec_ai_svc')
      AND c.relkind = 'r'
    ORDER BY n.nspname, c.relname
),
cols AS (
    SELECT
        t.schema_name,
        t.table_name,
        a.attnum AS ordinal_position,
        a.attname AS column_name,
        pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
        NOT a.attnotnull AS is_nullable,
        pg_get_expr(ad.adbin, ad.adrelid) AS column_default
    FROM tbls t
    JOIN pg_attribute a ON a.attrelid = t.oid
    LEFT JOIN pg_attrdef ad ON ad.adrelid = t.oid AND ad.adnum = a.attnum
    WHERE a.attnum > 0 AND NOT a.attisdropped
    ORDER BY t.schema_name, t.table_name, a.attnum
),
cons AS (
    SELECT
        t.schema_name,
        t.table_name,
        con.conname AS constraint_name,
        con.contype AS constraint_type,
        pg_get_constraintdef(con.oid, true) AS definition,
        COALESCE(
            (
                SELECT json_agg(a.attname ORDER BY u.ord)
                FROM unnest(con.conkey) WITH ORDINALITY AS u(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = u.attnum
            ),
            '[]'::json
        ) AS columns,
        fn.nspname AS ref_schema,
        fc.relname AS ref_table
    FROM tbls t
    JOIN pg_constraint con ON con.conrelid = t.oid
    LEFT JOIN pg_class fc ON fc.oid = con.confrelid
    LEFT JOIN pg_namespace fn ON fn.oid = fc.relnamespace
    ORDER BY t.schema_name, t.table_name, con.contype, con.conname
),
idxs AS (
    SELECT
        schemaname AS schema_name,
        tablename AS table_name,
        indexname AS index_name,
        indexdef AS index_def
    FROM pg_indexes
    WHERE schemaname IN ('auth_svc', 'content_svc', 'assess_svc', 'rec_ai_svc')
    ORDER BY schemaname, tablename, indexname
)
SELECT json_build_object(
    'schemas', (
        SELECT json_agg(s) FROM (SELECT unnest(ARRAY['auth_svc','content_svc','assess_svc','rec_ai_svc']) AS s) q
    ),
    'tables', (SELECT COALESCE(json_agg(t), '[]'::json) FROM tbls t),
    'columns', (SELECT COALESCE(json_agg(c), '[]'::json) FROM cols c),
    'constraints', (SELECT COALESCE(json_agg(k), '[]'::json) FROM cons k),
    'indexes', (SELECT COALESCE(json_agg(i), '[]'::json) FROM idxs i)
);
"""


def main() -> int:
    out_path = Path(__file__).resolve().parents[1] / "assets" / "pg_schema_snapshot.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    raw_input: str
    if len(sys.argv) > 1 and sys.argv[1] == "--stdin":
        raw_input = sys.stdin.read().strip()
    else:
        proc = subprocess.run(
            [
                "docker",
                "compose",
                "exec",
                "-T",
                "postgres",
                "psql",
                "-U",
                "plumora_app",
                "-d",
                "plumora_dev",
                "-t",
                "-A",
                "-c",
                SQL_QUERY,
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            print(proc.stderr or proc.stdout, file=sys.stderr)
            return proc.returncode
        raw_input = proc.stdout.strip()

    data = json.loads(raw_input)
    # Build structured per-schema -> per-table view for easy diagram & doc generation
    structured: dict[str, dict[str, dict[str, object]]] = {s: {} for s in SCHEMAS}
    for t in data["tables"]:
        structured[t["schema_name"]][t["table_name"]] = {
            "columns": [],
            "constraints": [],
            "indexes": [],
        }
    for c in data["columns"]:
        structured[c["schema_name"]][c["table_name"]]["columns"].append(c)  # type: ignore[union-attr]
    for k in data["constraints"]:
        structured[k["schema_name"]][k["table_name"]]["constraints"].append(k)  # type: ignore[union-attr]
    for ix in data["indexes"]:
        structured[ix["schema_name"]][ix["table_name"]]["indexes"].append(ix)  # type: ignore[union-attr]

    payload = {
        "schema_count": len(SCHEMAS),
        "table_count": len(data["tables"]),
        "by_schema": structured,
        "raw": data,
    }
    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {out_path} ({payload['table_count']} tables across {payload['schema_count']} schemas)")
    for s in SCHEMAS:
        tbls = list(structured[s].keys())
        print(f"  - {s} ({len(tbls)}): {', '.join(tbls)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
