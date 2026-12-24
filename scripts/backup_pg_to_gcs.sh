#!/usr/bin/env bash
set -euo pipefail

# Daily PostgreSQL backup for Plumora GCP Pilot.
# Keeps 14 days locally in BACKUP_DIR and uploads to GCS_BACKUP_BUCKET if configured.

export PATH="/snap/bin:/usr/local/bin:/usr/bin:/bin:${PATH:-}"
umask 077
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.prod}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/plumora_backups}"

read_env_var() {
  local key="$1"
  local file="$2"
  local line val
  [ -f "$file" ] || return 0
  line="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)"
  [ -n "$line" ] || return 0
  val="${line#*=}"
  val="${val%$'\r'}"
  if [[ "$val" == \"*\" && "$val" == *\" && ${#val} -ge 2 ]]; then
    val="${val:1:${#val}-2}"
  elif [[ "$val" == \'*\' && "$val" == *\' && ${#val} -ge 2 ]]; then
    val="${val:1:${#val}-2}"
  fi
  printf '%s' "$val"
}

DB_USER="${DB_USER:-$(read_env_var DB_USER "$ENV_FILE")}"
DB_NAME="${DB_NAME:-$(read_env_var DB_NAME "$ENV_FILE")}"
GCS_BACKUP_BUCKET="${GCS_BACKUP_BUCKET:-$(read_env_var GCS_BACKUP_BUCKET "$ENV_FILE")}"

DB_USER="${DB_USER:-plumora_app}"
DB_NAME="${DB_NAME:-plumora_prod}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/plumora_${DB_NAME}_${STAMP}.sql.gz"
TMP_FILE="${OUT_FILE}.tmp"
trap 'rm -f "$TMP_FILE"' EXIT

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T postgres \
  pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl | gzip -9 > "$TMP_FILE"
mv "$TMP_FILE" "$OUT_FILE"
trap - EXIT

echo "OK: Local backup written to $OUT_FILE"

if [ -n "${GCS_BACKUP_BUCKET:-}" ]; then
  if command -v gcloud >/dev/null 2>&1; then
    gcloud storage cp "$OUT_FILE" "gs://${GCS_BACKUP_BUCKET}/pg_backups/"
    echo "OK: Uploaded to gs://${GCS_BACKUP_BUCKET}/pg_backups/"
  else
    echo "WARNING: GCS_BACKUP_BUCKET is set but 'gcloud' was not found in PATH ($PATH); skipping remote upload." >&2
  fi
fi

# Retain last 14 days locally
find "$BACKUP_DIR" -name "plumora_${DB_NAME}_*.sql.gz" -mtime +14 -delete
