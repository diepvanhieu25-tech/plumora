# Working in Plumora

Plumora is a graduation project: adaptive personalized learning-path recommendation and management using reinforcement learning. Read [project intent](docs/intent.md) for business context.

## Start and route

- Check `git status --short` and read `.direwolf_memory/ACTIVE_SESSION.md` before work. Preserve user changes.
- Read `docs/README.md`, then only the authoritative sources needed for the task. The original brief is `docs/brief/project-direction.md`; scope and open decisions are mapped in `docs/decisions.md`.
- Installed Direwolf skills have a single local source in `.agents/skills/`: `sdlc-plan`, `sdlc-code`, `sdlc-review`, `sdlc-release`. Read the applicable `SKILL.md`, then only triggered references. Provenance: `.agents/direwolf-source.json`.
- Project-local UI/UX skills in `.agents/skills/`: `unslop` (`heydamir/unslop`, CC BY 4.0) for AI-slop UI audits and 9-pass refinement, and `ui-ux-pro-max` for style, palette, typography, and UX guidance. Read `.agents/skills/unslop/SKILL.md` and `.agents/skills/ui-ux-pro-max/SKILL.md` before UI/UX audits or redesigns.
- Start CLI sessions at the repository root. Do not assume instructions in descendant folders are discovered by Antigravity.
- Questions do not authorize implementation. Documentation/configuration setup is authorized; application behavior awaits approved criteria and design. The brief supplies direction, not complete contracts or gate approval.

## Project boundaries

- **Current Approved Production Baseline:** **`Plumora v11.2` (`D-01`..`D-75`, active development on `fix/v11-2-hardening-backoffice-parity-cleanup` from `main` `3a46f27`)**. Active decisions and acceptance boundaries live in `docs/decisions.md` and `docs/spec.md`.
- Approved stack & scope (`Plumora v11.0`..`v11.2`):
  - **Unified 5-Cluster SE Knowledge Graph (`master_se_dag.json`):** `33` core concepts (`6` Core Spine `is_shared=True` + `47` domain-concept mappings across `backend`, `frontend`, `devops`, `data_engineering`, `testing_qa`), `6` Goal Blueprints (including `fresher-se-core` in `se_adaptive` mode), `heldout_cloud_security_10` (10-node Zero-Shot graph), `33/33` interactive SVG architecture diagrams (`ArchitectureMotionPlayer` + `diagramSvgLayout.ts`), `33/33` Enterprise 5-Block Playbooks, `275` depth items (`110` balanced MCQs `<= 35%` + `165` rubric essays), and `33` isolated Engineering Labs (`15 code_fix` + `10 pr_review` + `8 incident_triage`, `timeout <= 3000ms`, read-only `POST /code-sandbox/run` split from persisted `/submit` + inline `LabOutcomeView`).
  - **Sequential Learning & Auth (`INV-SEQ-01..05`):** Clean learner signup/OAuth (`DEFAULT_LEARNER_COHORT=pilot`) + `admin`/`expert` dev staff accounts (zero demo learner accounts); Onboarding Discovery -> Adaptive Placement (`<= 50%` cap, `placement_cleared` unlocks children while requiring `Deep_Probe`) -> Playbook + Server Quick Check (`>= 80%`) -> 5-Depth Focus Studio (3-attempt cumulative rubric + Remediation, `depth >= 0.75 AND highest_verified_tier >= 5` unlocks Lab & `1.00 Mastery`) -> `SharedLlmGatewayAdapter` (`8.0s` timeout + `DeterministicRubricGrader` fallback) & Socratic AI Tutor -> Ebbinghaus decay $R(t) = e^{-\Delta t/S}$.
  - **Shared Zero-Torch `plumora_rl` Kernel & `GNN-PPO v6.1`:** `14-dim` node features (`CLUSTER_PASS_RATE`, `SESSION_FATIGUE_SIGNAL`, zero leakage), Soft Priority Guardrail + ZPD Fatigue Safety Guardrail + Goal-Retention Seal, Residual-Gating 3-layer Actor + dedicated 3-layer Critic (`rl/artifacts/gnn_ppo_v6_1_base.zip`, `3×350k` steps, Seed `303`, `SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`, **8/8 Hard Gates**, **5/5 Sanity Checks**, `<= 550 LOC/file`) + `gnn_ppo_v6_base.zip` preserved for 1-Click Rollback + `Safe Micro-batch Online RL` (`(graph_version, content_version)`, `KL <= 0.02`, `Safety Evaluation Gate`, persistent `plumora_rl_candidates` volume, centralized SHA-256/path-containment in `app/shared/rl_checkpoint.py`).
  - **Runtime & Dual Portals:** `docker-compose.yml` running **4 isolated FastAPI services + API Gateway + `db-migrate-seed` (`Alembic 0001`–`0007`) + non-root Nginx React 19 SPA**, 4 isolated PostgreSQL schemas/roles (`auth_svc`, `content_svc`, `assess_svc`, `rec_ai_svc`), Redis 7 Streams & Ghost-JWT revocation, Public Showcase (editorial green) + **Modern Calm Light & Dark Slate IDE (`#0F172A`)** Learn (`Plumi` Single-Orchestrator UI, `v11.1` `D-74`) & Back-Office (**2-Space CMS**, DB-backed `/backoffice/notifications`, cross-schema parity & RBAC hardening `D-75`).
- Never silently add unapproved scope outside `D-75` without explicit G1 approval.
- Do not inherit Plumule code, credentials, test results, approvals or infrastructure without explicit review and authorization.
- Keep RL claims traceable to actual training, checkpoint hashes, evaluation and serving. Simulated outcomes are not proof of real-world learning efficacy. Read `.agents/rules/rl-evidence.md` for RL work.

## Authority and gates

- The user owns business, architecture, UI, merge and production decisions. Continue within approval already granted; do not ask again for routine steps inside that scope.
- G1: before changing source behavior anywhere, require approved AC IDs and design/contracts, with version and approval evidence in `docs/decisions.md`. Any new scope beyond the approved `Plumora v11.2` (`D-75`) baseline requires explicit G1 approval first.
- G2: before business logic, establish a task branch, applicable Day-0 CI, healthy backing services via Docker Compose with named persistent volumes and healthchecks, and observed RED behavioral tests. Record readiness before logic, self-test/handoff afterward. Service-free documentation setup does not require an app or database; do not waive applicable checks.
- G3: independent four-axis review (UI/UX, code quality, security, database) on the exact version in a fresh-context subagent or separate isolated session. Document non-applicability. Self-checks cannot pass G3. Changes invalidate affected evidence.
- G4: production changes require verified G3 plus explicit user authorization. No commit/push/merge/deploy without granted scope.
- Default to sequential work. Only independent review delegates by default; other parallel agent work requires user authorization. Context isolation does not isolate files, ports or data.

## Execution and evidence

- Communicate and write business intent/spec/design/AC in Vietnamese with technical terms in parentheses. Core instructions and engineering references use concise English. Code and commits follow ecosystem conventions and Conventional Commits.
- Inherit the user's model/settings. Never hardcode models, change permissions, enable hooks, install plugins or launch remote agents as a shortcut. Verify command availability for the installed platform; do not use obsolete `/fast` or `/planning` on Antigravity.
- Use task branches (`feat/`, `fix/`, `refactor/`, `chore/`), official scaffolding CLIs after stack approval, and `mkdir -p` for directory setup. Do not invent application scaffolds before G1.
- Never fake the SUT, inject a replacement DOM, weaken tests, use privileged demo bypasses or relabel heuristics as learned policies.
- Keep implementations minimal (KISS/YAGNI): if a requirement takes ~10 lines, write ~10 clear lines; do not invent speculative abstractions, wrapper classes, unused fallbacks, or future-proofing config. Introduce an abstraction only when 2–3 real call sites need it (Rule of Three) or an approved design requires it.
- Write only what the requested feature needs: never add unrequested features, dead dual-mode branches, or unrelated refactors. Before finishing, prune any line whose removal leaves behavior and tests intact.
- Split files by responsibility, not by habit: create a dedicated service/hook/component module for a distinct new use-case or when an existing file approaches ~400–500 lines or high complexity, instead of endlessly appending into a monolith service/page file; conversely, never over-fragment a small 10–20 line helper across multiple files.
- Full-stack runtime (`backend/`, `frontend/`, `rl/`, `docker-compose.yml`) and automated verification suite (`./scripts/ci_check.sh` covering Ruff, ESLint, Mypy, TSC, Pytest, Vitest, Frontend Build, Live Fullstack Integration, and Real Chromium Browser Audits) are active. Local whitespace check: `git diff --check`; include untracked files in content audits. Never report missing checks as passed.
- Use `docs/engineering/WORKFLOW.md` for evidence fields and handoff. Update `.direwolf_memory/ACTIVE_SESSION.md` at milestones and session boundaries; retain links to historical evidence.
- For Plumora Frontend checks, always run one-shot `npm run test:unit` (`vitest run --exclude 'e2e/**'`) for unit tests and `npm run test:integration` when the live backend (`:8000`) is running — never invoke `npm run test` (launches interactive Vitest watch mode and hangs background tasks). Always set `NotificationTimeoutSeconds` on test/build commands and `manage_task(kill)` stalled watch processes immediately.
