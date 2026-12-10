# Active Session Memory

- **Project:** Plumora — Adaptive Personalized Learning-Path Recommendation & Management using Graph RL (`GNN-PPO v6.1`).
- **Production Baseline:** **`Plumora v11.0` (`D-73`)** — merged to `main` via PR #6 (`7c814e3`, `2026-12-10`).
- **Active Branch:** `docs/v11-clean-ssot-and-prune-legacy` (pruning legacy plans/archive & rewriting core analysis docs/diagrams to single-source `v11.0` to keep AI agent context concise and accurate).
- **Live Stack & Data State:**
  - `docker compose` (`8/8` healthy containers + `db-migrate-seed` `Exited 0`) running `4` microservices (`:8001`–`:8004`) + API Gateway (`:8000`) + Nginx React 19 SPA (`:3000`) + PostgreSQL 16 (`alembic = 0006_v11_db_hardening_and_parity`) + Redis 7.
  - Seeded curriculum: `33` core SE concepts (`47` domain-concept mappings, `6` Goal Blueprints, `0` placeholder diagrams, `33` Enterprise Playbooks), `275` active `depth_questions` (`110` balanced MCQs + `165` essays), `33` active AI-Era Labs (`15 code_fix` + `10 pr_review` + `8 incident_triage`).
  - Active RL model: `gnn_ppo_v6_1_base` (`Seed 303`, `SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`, `8/8` Hard Exit Gates, `5/5` Sanity Checks PASS; `gnn_ppo_v6_base` preserved for 1-Click Rollback).
  - Dev accounts: `admin`, `expert` (`PlumoraDemo#2026`); learners self-register (`/register` or Google/GitHub OAuth).
- **Latest Verification Evidence:**
  - GitHub Actions PR #6 (`38e75a7`): **4/4 checks PASS** (both `Static Checks & Unit Tests` & `Live Docker Microservices E2E & Edge Security`, incl. clean-DB migration fix in `v11_schema_upgrade.py`).
  - Local `./scripts/ci_check.sh && git diff --check`: **7/7 EXIT 0** (`171` Backend pytest, `26` RL pytest, `23` Vitest files / `100` unit tests, `1/1` live integration, `audit_p3_slice1.cjs` + neg-control, Edge Security) + `audit_v11_live.cjs` Chromium visual audit PASS.
- **Note:** `origin/refactor/v4-final-clean-baseline` (`e1507950`) still exists on remote pending user G4 confirmation to delete.
