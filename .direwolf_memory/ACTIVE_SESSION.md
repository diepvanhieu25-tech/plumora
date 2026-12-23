# Active Session Memory

- **Project:** Plumora — Adaptive Personalized Learning-Path Recommendation & Management using Graph RL (`GNN-PPO v6.1`).
- **Production Baseline (`main`):** **`Plumora v11.7` (`D-80`, `main` `9008b61`, PR `#15` merged `2026-12-23`)** — 4/4 GitHub Actions CI checks PASS, `./scripts/ci_check.sh` 7/7 EXIT 0 (`232` Backend pytest, `28` RL pytest, `39/39` files / `189/189` Frontend Vitest, Build `4.88s`, live integration `1/1`, Chromium E2E + negative control), Gate 3 Independent 4-Axis Review PASS (Base `0/0/0/5`, Polish `0/0/0/2`, KPI Delta `0/0/0/0`). Historical evidence retained in `docs/decisions.md` & git log.
- **Active Branch:** `chore/v11-7-docs-readme-sync` (cut from `main` `9008b61`) — **Gate 4 authorized (`2026-12-23`), committing & opening PR to `main`**.
- **Active Scope — Docs, Bilingual README & Showcase Sync (`Plumora v11.7` / `D-80`):**
  1. **Recaptured 4 Live Showcase Screenshots (`1440×900`, `docs/assets/showcase/`):**
     - `01-learner-playbook-svg.png`: Vibrant Emerald Learn Playbook + SVG Architecture Canvas + `PlaybookTocCard` ScrollSpy.
     - `02-learner-code-lab-ide.png`: Dark Forest IDE (`#0D1B17`) + Tier-5 prerequisite lock + `Lịch sử nộp bài` tab.
     - `03-backoffice-ai-center.png`: `/backoffice/mlops/observability` with 4 compact Forest/Emerald/Water/Earth KPI cards, Donut chart, Top Concepts & slim Emerald Rail dock.
     - `04-backoffice-cms-dag.png`: `/backoffice/studio/domains/backend` URL-driven 2-Space CMS DAG workspace & static `GraduationCap` header badge.
     - Temporary learner account cleaned up via Admin API (`DELETE /api/v2/admin/users/...` -> `200 OK`).
  2. **Synchronized 12 Markdown Files:** `README.md`, `README.vi.md`, `docs/README.md`, `AGENTS.md`, `docs/intent.md`, `docs/design.md`, `docs/spec.md`, `docs/decisions.md`, `docs/ui-design-system.md`, `docs/defense/DEMO_RUNBOOK.md`, `docs/verification/MANUAL_SYSTEM_TESTING_SCRIPT.md`, `.direwolf_memory/ACTIVE_SESSION.md` (preserving historical `AC-V11`..`AC-V11.6` & `D-73`..`D-79` records).
- **Gate 4 Status:** **AUTHORIZED (`2026-12-23`)** — Zero application code modified; user approved committing, pushing, opening PR, verifying CI, and merging `chore/v11-7-docs-readme-sync` into `main`.
