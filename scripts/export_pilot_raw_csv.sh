#!/usr/bin/env bash
set -euo pipefail

# Export raw time-series CSV tables for Plumora Pilot Study thesis analysis.
# Filters learner tables strictly to cohort_type = 'pilot' (llm_usage_logs exported in full).

umask 077
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.prod}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.prod.yml}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT_DIR="${OUT_DIR:-$HOME/plumora_pilot_exports/pilot_raw_${STAMP}}"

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

DB_USER="${DB_USER:-plumora_app}"
DB_NAME="${DB_NAME:-plumora_prod}"
mkdir -p "$OUT_DIR"

psql_csv() {
  local target_file="$1"
  local sql="$2"
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" exec -T postgres \
    psql -U "$DB_USER" -d "$DB_NAME" -v ON_ERROR_STOP=1 -c "\copy (${sql}) TO STDOUT WITH CSV HEADER" \
    > "${OUT_DIR}/${target_file}"
  echo "OK: ${OUT_DIR}/${target_file}"
}

psql_csv "pilot_users.csv" \
  "SELECT id, username, display_name, email, auth_provider, cohort_type, is_active, created_at, last_login_at FROM auth_svc.users WHERE role = 'learner' AND cohort_type = 'pilot' ORDER BY created_at"

psql_csv "attempt_records.csv" \
  "SELECT a.id, a.user_id, a.session_id, a.concept_slug, a.attempt_type, a.step_score, a.passed, a.grader_source, a.latency_ms, a.hint_count, a.runs_to_pass, a.content_version, a.zpd_feedback, a.created_at FROM assess_svc.attempt_records a JOIN auth_svc.users u ON u.id = a.user_id WHERE u.role = 'learner' AND u.cohort_type = 'pilot' ORDER BY a.created_at"

psql_csv "recommendation_logs.csv" \
  "SELECT r.id, r.user_id, r.domain_slug, r.recommended_concept_slug, r.recommended_mode, r.policy_source, r.state_source, r.guardrail_applied, r.unmasked_valid, r.predicted_value_v, r.behavior_prob, r.outcome_status, r.checkpoint_sha256, r.created_at FROM rec_ai_svc.recommendation_logs r JOIN auth_svc.users u ON u.id = r.user_id WHERE u.role = 'learner' AND u.cohort_type = 'pilot' ORDER BY r.created_at"

psql_csv "rl_experience_buffer.csv" \
  "SELECT b.id, b.event_id, b.user_id, b.domain_slug, b.concept_slug, b.action_mode, b.reward, b.graph_version, b.content_version, b.behavior_prob, b.goal_mastered, b.cohort_type, b.created_at FROM rec_ai_svc.rl_experience_buffer b WHERE b.cohort_type = 'pilot' ORDER BY b.created_at"

psql_csv "llm_usage_logs.csv" \
  "SELECT id, caller_feature, model_name, status, latency_ms, tokens_total, error_summary, created_at FROM rec_ai_svc.llm_usage_logs ORDER BY created_at"

echo "DONE: Raw pilot CSV export completed at ${OUT_DIR}"
