# Active Session Memory

- **Project:** Plumora — Adaptive Personalized Learning-Path Recommendation & Management using Graph RL (`GNN-PPO v6.1`).
- **Production Baseline (`main`):** **`Plumora v11.1` (`D-74`, `3a46f27`)** — merged to `main` (`2026-12-15`).
- **Active Development Branch:** `fix/v11-2-hardening-backoffice-parity-cleanup` (cut from `main` `3a46f27` — **`Plumora v11.2` / `D-75`, `AC-V11.2-01`..`AC-V11.2-10` — Hardening, Back-Office Parity & Code Cleanup**; Gate 1, Gate 2 & Gate 3 **`PASS (0 P0, 0 P1, 0 P2)`**, pending user **Gate 4** authorization to commit/merge/push).
  - **10 P0/P1 Fixes Implemented:**
    1. `admin_users.py`: immediate `revoke_user_tokens(target.id)` on role change (preserving revocation even when `is_active` becomes `True` in the same request) + `invalidate_cohorts_cache()` on cohort writes/deletes.
    2. `internal_client.py` + `content/router_v2.py` + `backoffice_notifications.py` + `useBackOfficeAlerts.ts`: fixed `matrix`/`is_ready`/`missing` keys in `readiness-summary`, mapped `"playbook"` gaps -> `cmsSubTab: 'playbook'` & `/backoffice/...` action URLs.
    3. `rl_metrics_helpers.py` + `assessment/router_v2.py`: added `POST /api/v2/internal/analytics/zpd-attempts` + HTTP primary/fallback for isolated `assess_svc`.
    4. `docker-compose.yml` + `k8s/microservices.yaml`: supplied `AUTH_SERVICE_URL=http://user-auth-service:8001` to `content-kg-service`.
    5. `online_rl_inspect.py`: synced Policy Inspector with `recommend_gnn_ppo_v2()` (`se_adaptive`, `goal_targets`, `cluster_pass_rates`, `session_fatigue_signal`, `build_snooze_masked_observation(..., now=eval_now)`).
    6. `online_rl_inspect.py` + `AiTrainingBufferPanel.tsx`: returned & rendered `non_demo_samples`, `excluded_demo_samples`, `avg_behavior_prob`.
    7. `model_registry.py` (`if loaded:` + self-healing if zero active models exist), `code_sandbox.py` (`enforce_active_goal_domain` in `get_code_challenge_for_concept`), `fit_advisor.py` (scoped attempts to active domain slugs), `rl_diagnostics.py`/`online_rl_eval.py` (`GET /api/v2/internal/domains`).
    8. `internal_client.py`: 30s TTL HTTP cache for `fetch_user_cohorts_map_internal`; `llm_gateway.py`: synced default model fallback to `"gemini-3.8-flash"`.
    9. Frontend Back-Office parity: `App.tsx` portal-aware F5 bootstrap text (`Đang khôi phục phiên Back-Office...`), `AiOverviewTab.tsx` & `CounterfactualDualInspector.tsx` readable `SE Toàn diện (Adaptive)` via `getDomainDisplayName(d)`.
  - **Group A Cleanup:** Removed 5 dead Admin System routes + `system_health.py`, dead `assessment/service_v2.py`, `rlUiHelpers.ts` (inlined private helper into `plumiScenarios.ts`), 2 stray local candidate `.zip` files, unused FE exports/routes, simplified `seed_loader.py` & `goal_blueprints.py`, synced docs (`AGENTS.md`, `docs/*`, `README*.md`).
- **Live Stack & Data State:**
  - `docker compose` (`8/8` healthy containers + `db-migrate-seed` `Exited 0`) running `4` isolated FastAPI microservices (`:8001`–`:8004`, with `AUTH_SERVICE_URL=http://user-auth-service:8001` verified on `content-kg-service`) + API Gateway (`:8000`) + Nginx React 19 SPA (`:3000`) + PostgreSQL 16 (`alembic = 0007_v11_1_learn_ux_and_snooze`) + Redis 7.
  - Seeded curriculum: `33` core SE concepts (`47` domain-concept mappings, `6` Goal Blueprints incl. 33-node unified `se_adaptive`, `0` placeholder diagrams, `33` Enterprise Playbooks), `275` active `depth_questions`, `33` active Engineering Labs (`15 code_fix` + `10 pr_review` + `8 incident_triage`).
  - Active RL model: `gnn_ppo_v6_1_base` (`Seed 303`, `SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`, `8/8` Hard Exit Gates, `5/5` Sanity Checks PASS; `gnn_ppo_v6_base` preserved for 1-Click Rollback).
- **Latest Verification Evidence (`Plumora v11.2` on `fix/v11-2-hardening-backoffice-parity-cleanup`):**
  - `./scripts/ci_check.sh` (`7/7` gates PASS + `git diff --check` clean): Backend Ruff `0` / Mypy `178` files `0` / Pytest **193/193 PASS**, RL Ruff `0` / Mypy `24` files `0` / Pytest **26/26 PASS**, Frontend ESLint `0` / `tsc --noEmit` `0` / Vitest **28/28 files (126/126 tests) PASS**, Vite `tsc -b && vite build` EXIT `0`, Live Docker Integration `live_fullstack_journey.spec.ts` **1/1 PASS**, `audit_p3_slice1.cjs` + Negative Control **PASS**, Gateway/Nginx Edge Security **PASS**.
  - `node scripts/audit_v11_1_learn_e2e.cjs`: **25/25 assertions PASS** on live Docker Chromium Desktop (`1280×800`) & Mobile (`390×844`) with `0` console errors and `0` HTTP `5xx`.
  - Live HTTP Back-Office Microservices Smoke (`http://localhost:8000`): 5 removed Admin System endpoints -> `404`, `buffer-summary` (`non_demo_samples=12`, `excluded_demo_samples=0`), `rl-analytics` (`6` domains from `content-kg-service` + `zpd_distribution`), `policy-inspect` (`backend` & `se_adaptive` `200`), `backoffice/notifications` (`200`), live role-change JWT revocation (`401`).
  - Gate 3 Independent 4-Axis Review (`01ad38bc-55ca-4a26-adc4-fc1eb46552d1`): **`PASS` (`0 P0, 0 P1, 0 P2`)**.
- **Historical Evidence Retained:** PR #6 (`38e75a7`) GitHub Actions 4/4 PASS & `v11.1` `3a46f27` merged to `main`.
- **Note:** Do not commit/push/merge without explicit Gate 4 user authorization. `origin/refactor/v4-final-clean-baseline` (`e1507950`) still exists on remote pending user confirmation to delete.
