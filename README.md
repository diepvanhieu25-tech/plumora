<p align="center">
  <img src="docs/assets/plumora-banner.png" alt="Plumora — Adaptive Personalized Learning Path Platform" width="100%" />
</p>

# Plumora

**Adaptive Personalized Learning-Path Management & Recommendation Platform Powered by Graph Reinforcement Learning (`GNN-PPO v6.1`)**

<p align="left">
  <strong>English</strong> | <a href="README.vi.md">Tiếng Việt</a>
</p>

[![CI](https://img.shields.io/badge/CI-7%2F7%20Gates%20Passing-15803D?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![RL Engine](https://img.shields.io/badge/RL-GNN--PPO%20v6.1%20(14--dim)-0F766E?style=flat-square)](docs/defense/RL_EXPERIMENTAL_REPORT.md)
[![Python](https://img.shields.io/badge/Python-3.12-3B82F6?style=flat-square&logo=python&logoColor=white)](backend/pyproject.toml)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](frontend/package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20(4%20Schemas)-4169E1?style=flat-square&logo=postgresql&logoColor=white)](docker-compose.yml)
[![Redis](https://img.shields.io/badge/Redis-7%20Streams-DC382D?style=flat-square&logo=redis&logoColor=white)](docker-compose.yml)

---

**Quick Navigation:** [Highlights](#highlights) · [Product Showcase](#product-showcase) · [Sequential Workflows](#sequential-learning--back-office-workflows) · [System Architecture](#system-architecture) · [RL Benchmarks](#gnn-ppo-v61-experimental-results-simulation) · [Quick Start](#quick-start-docker-compose) · [Verification & Docs](#automated-verification--documentation)

---

## Highlights

Plumora (*inspired by the Plumule*) models Software Engineering mastery as a gated prerequisite **Directed Acyclic Graph (DAG)** rather than an unstructured playlist, pairing strict sequential mastery invariants (`INV-SEQ-01..05`) with a Zero-Torch Graph PPO policy and isolated code/review engineering labs.

| Pillar | What Plumora v11.9 Delivers |
| :--- | :--- |
| **Unified 5-Cluster SE Knowledge Graph** | **33 core SE concepts** across `backend`, `frontend`, `devops`, `data_engineering`, and `testing_qa` (**47 domain-concept mappings**, 4 DAG tiers), **6 Goal Blueprints** (including cross-cluster `fresher-se-core` in `se_adaptive` mode), and a held-out **10-node Cloud Security graph** (`heldout_cloud_security_10`) for Zero-Shot transfer evaluation. |
| **AI-Era Curriculum & Isolated Labs** | **33 Enterprise 5-Block Playbooks** (with keywords, primary engineering references, and sticky **TOC ScrollSpy**), **33 interactive SVG architecture diagrams** (`ArchitectureMotionPlayer`), **275 depth items** (**110 balanced MCQs** `<= 35%` per option + **165 rubric-graded essays**), and **33 isolated Engineering Labs** (**15 `code_fix` + 10 `pr_review` + 8 `incident_triage`**) in Python/JS/SQL (`128MB` RAM, `<= 3000ms`), separating read-only **`Run`** (`/code-sandbox/run`) from persisted **`Submit`**, submission history (`/lab-history`), and inline `LabOutcomeView`. |
| **Graph RL (`GNN-PPO v6.1`) & Safety Guards** | Shared Zero-Torch `plumora_rl` kernel (`rl/src/plumora_rl/`) with **14-dim node features**, row-normalized graph propagation $\tilde{\mathbf{A}} = \mathbf{D}^{-1}\mathbf{A}$, **Ebbinghaus memory decay** $R(t) = e^{-\Delta t/S}$, **ZPD Fatigue Safety Guardrail**, `gnn_ppo_v6_1_base.zip` trained across `3 seeds × 350k` steps (**8/8 Hard Exit Gates**, **5/5 Sanity Checks PASS**), plus `gnn_ppo_v6_base.zip` preserved for 1-Click Rollback. |
| **Production Microservices & Dual Portals** | Modular monorepo deployed as **4 isolated FastAPI services + API Gateway + `db-migrate-seed` (Alembic `0001`–`0008`) + non-root Nginx React 19 SPA** (plus **GCP Pilot** `docker-compose.prod.yml` with `caddy:2.8-alpine` auto-HTTPS, `9/9` containers, Redis `128mb noeviction`), backed by **4 isolated PostgreSQL 16 schemas/roles**, **Redis 7 Streams** with Ghost-JWT revocation & **Redis-synced LLM Circuit Breaker**, **pure 6-digit OTP email verification** (salted HMAC-SHA256, Redis Lua 5-attempt/15m lockout, uniform anti-enumeration resend, `403` auto-open) + Google/GitHub OAuth, Crisp Emerald **Public Showcase** (`#FFFFFF` + `#14532D`), **Vibrant Emerald `#15803D` Bento Learn** (**2-Track Plumi Discovery**, **`/se-roadmap` 2-Phase** with Phase 1→2 transition prompt, **SE Hub Spotlight**, immediate `se_adaptive` sync without F5, optional Playbook self-review, Two-Pod Centered Rail, **Plumi `520px`** Auto-Peek, 2-row **`QuickZpdFeedbackBar`**, `placement/skip`, **Dark Forest IDE `#0D1B17`**, unified completion footers), and **Back-Office `v11.9`** (lazy-loaded `BackOfficeAppShell` + `manualChunks`, `index-*.js` `908 kB`, URL-driven 2-Space CMS with **2-column AI Copilot Staging + Dual Sandbox Verification + `regenerate_pillar`** & Playbook Readiness Gate, **4-tab AI Center** with **`Giám sát LLM` (`/llm`)**, **20** compact **Forest/Emerald/Water/Earth** KPI cards, Rail single Bell with `llm_ops` alerts + 1-step confirmed Logout, static Role-Icon Header, Click `InfoTooltip`, unified 3-tier `BackOfficeFormModal`). |

---

## Product Showcase

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/01-learner-playbook-svg.png">
        <img src="docs/assets/showcase/01-learner-playbook-svg.png" alt="Interactive SVG Architecture Canvas and Enterprise Playbook" width="100%" />
      </a>
      <p align="center"><sub><strong>Interactive SVG Architecture Canvas, Enterprise Playbook &amp; TOC ScrollSpy</strong> — Clickable nodes, animated data flow, sticky reading progress, 5-block curriculum, and server-graded Quick Concept Check.</sub></p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/02-learner-code-lab-ide.png">
        <img src="docs/assets/showcase/02-learner-code-lab-ide.png" alt="Split-Pane Engineering Lab IDE" width="100%" />
      </a>
      <p align="center"><sub><strong>Split-Pane Engineering Lab IDE (<code>INV-SEQ-05</code>)</strong> — Viewport-locked Dark Forest IDE (<code>#0D1B17</code>), dual <code>Run</code> vs <code>Submit</code> workflow, submission history tab, and Tier-5 prerequisite lock banner.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/03-backoffice-ai-center.png">
        <img src="docs/assets/showcase/03-backoffice-ai-center.png" alt="Back-Office AI Recommendation Center Overview" width="100%" />
      </a>
      <p align="center"><sub><strong>Back-Office AI Recommendation Center (<code>/observability</code>)</strong> — Compact Forest/Emerald/Water/Earth KPI cards, live <code>gnn_ppo_v6_1_base</code> telemetry, Donut mode distribution, Top Concepts, and slim Emerald Rail dock.</sub></p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/04-backoffice-cms-dag.png">
        <img src="docs/assets/showcase/04-backoffice-cms-dag.png" alt="Back-Office 2-Space Content Studio DAG Workspace" width="100%" />
      </a>
      <p align="center"><sub><strong>2-Space Expert Content Studio (<code>/backoffice/studio/domains/backend</code>)</strong> — URL-driven 4-tier DAG editor, 1-row toolbar with click <code>InfoTooltip</code>, cross-domain shared concept parity, and Concept Focus Studio.</sub></p>
    </td>
  </tr>
</table>

---

## Sequential Learning & Back-Office Workflows

### 1. Learner Journey & Mastery Invariants (`INV-SEQ-01..05`)

- **Placement never bypasses deep understanding:** Adaptive Placement caps competency at `<= 50%` (`placement_cleared = True` unlocks child DAG concepts while keeping `Deep_Probe` required).
- **Lab & 100% Mastery Gate:** Unlocking Engineering Lab submission and achieving `1.00 Mastery` strictly requires **`depth_level_norm >= 0.75` AND `highest_verified_tier >= 5`**.
- **3-Attempt Cumulative Rubric & Remediation:** 5-Depth Probing preserves passed criteria across up to 3 attempts at Tiers 3–5, offers 3 Socratic hint levels, and generates targeted Playbook/prerequisite remediation when reaching a tier ceiling.

```mermaid
flowchart TD
    Start(["Public Showcase / /login / /register (6-Digit OTP) / OAuth"]) --> Discover["Step 1: 2-Track Onboarding (/onboarding/discover)\nDirect Blueprint Pick or Adaptive Plumi 4 (+5 Quick MCQs)"]
    Discover --> Hub["Multi-Domain Hub (/domains) — SE Spotlight & Sequential Goal Modal"]

    Hub -->|"Core Spine Placement (<= 50% cap) or Skip"| Place["Adaptive Placement (/domains/:domain/placement)"]
    Place -->|"placement_cleared unlocks child nodes; Deep_Probe required"| Roadmap

    Hub -->|"Start from Tier 1"| Roadmap["/se-roadmap (2-Phase) or /domains/:domain/roadmap\nGNN-PPO v6.1 + Plumi 520px"]
    Roadmap -->|"Stage 1: Learn_New"| Playbook["Enterprise Playbook + Interactive SVG Canvas + Server Quick Check"]
    Playbook -->|"INV-SEQ-01 (>= 80%): Surface 25%"| DepthProbe

    Roadmap -->|"Stage 2: Deep_Probe"| DepthProbe["5-Depth Focus Studio (3-Attempt Cumulative Rubric + AI Tutor)"]
    DepthProbe -->|"Depth >= 75% AND Tier 5 Verified"| CodeSandbox

    Roadmap -->|"Stage 3: Code_Practice"| CodeSandbox["Split-Pane Engineering Lab (15 code_fix / 10 pr_review / 8 incident_triage)"]
    CodeSandbox -->|"Read-only Run -> Server Submit (100%) -> Inline LabOutcomeView"| Roadmap

    Roadmap -->|"Stage 4: Forgetting R < 45% or Active Review 45–85%"| Review["1-Step Ebbinghaus Spaced Review"]
    Review -->|"Restores R = 100% & Increases Stability S"| Roadmap
```

### 2. Back-Office Operations (`Expert` & `Admin`)

```mermaid
flowchart LR
    Login(["/backoffice/login (Strict RBAC)"]) --> CMS
    Login --> Cohort
    Login --> AICenter
    Login --> Gov
    Login --> Notif

    subgraph CMS["2-Space Content Studio — Expert & Admin"]
        S1["Domain Workspace (/backoffice/studio/domains/:domain)\nDAG Map • Readiness Governance • Goal Blueprints"] --> S2["Concept Focus Studio (URL-Driven)\nPlaybook • SVG DSL • 5-Depth Items • Lab Config • AI Copilot"]
    end

    subgraph Cohort["Cohort Analytics — Expert & Admin"]
        C1["/backoffice/cohort\n4-Tier Competency Chart • Priority Concept Table"]
    end

    subgraph AICenter["AI Recommendation Center — Admin Only"]
        M1["/backoffice/mlops/observability (default)\nOverview • Safe Online RL (/online-rl) • Registry + 5/5 (/model-registry) • LLM Monitor (/llm)"]
    end

    subgraph Gov["Users, RBAC & Pilot Study — Admin Only"]
        G1["/backoffice/admin/users • /backoffice/admin/pilot\nGhost-JWT Revocation • Pilot Cohort Export (CSV/JSON)"]
    end

    subgraph Notif["Alert Center (Rail Bell) — Expert & Admin"]
        N1["Rail Bell Popover & /backoffice/notifications\nDB-backed Alerts & Deep Links"]
    end
```

---

## System Architecture

Details are documented in [docs/design.md](docs/design.md). The backend enforces **Hexagonal Ports & Adapters** (`ContentCatalogPort`, `CompetencyReaderPort`), **3-Phase `SqlAlchemyUnitOfWork`** (keeping sandbox/LLM I/O outside database locks), **Shared `RedisConnectionProvider`**, and a **Shared Zero-Torch RL Kernel**:

```mermaid
flowchart TB
    User(["Learner / Expert / Admin"]) -->|"HTTP :3000"| Nginx["Non-Root Nginx Edge + CSP + Blocks /api/v2/internal/"]

    subgraph Frontend_SPA["React 19 + TypeScript + Vite 6 + Tailwind v4 @theme"]
        PUB["Public Showcase: /, /how-it-works, /curriculum, /about"]
        WC["Web Client (Vibrant Emerald Bento): /login, /register, /domains/*"]
        BO["Back-Office (Slim Brand Rail): /backoffice/*"]
    end

    Nginx -->|"Static SPA + Proxy /api"| GW["API Gateway :8000 (Rate Limit + X-Request-ID)"]

    subgraph Services_Layer["4 Bounded Contexts — Hexagonal Ports & Adapters"]
        S1["user-auth-service :8001\nArgon2id • OAuth • JWT jti + Ghost-JWT Redis Revocation"]
        S2["content-kg-service :8002\n33 Concepts / 5 SE Clusters • Kahn DAG • 2-Space CMS"]
        S3["assessment-grader-service :8003\nPlacement • 5-Depth SM • Isolated Sandbox (Run/Submit)"]
        S4["recommendation-ai-service :8004\nShared plumora_rl Kernel • Online RL • Rollback Registry"]
    end

    GW --> S1
    GW --> S2
    GW --> S3
    GW --> S4

    subgraph Data_and_Event_Bus["Isolated Persistence, Redis Streams & RL Artifacts"]
        PG[("PostgreSQL 16 (Alembic 0001–0008)\n4 Isolated Schemas & DB Roles\nauth_svc • content_svc • assess_svc • rec_ai_svc")]
        RD[("Redis 7\nFeature Cache • KG Epoch • Active Model Sync\nGhost-JWT • Streams (competency_events & domain_events)")]
        RLCore["Zero-Torch RL Kernel + Signed Checkpoints\nrl/src/plumora_rl/domain + gnn_ppo_v6_1_base.zip"]
    end

    S1 --> PG
    S2 --> PG
    S3 --> PG
    S4 --> PG
    S1 <--> RD
    S2 <--> RD
    S3 <--> RD
    S4 <--> RD
    S3 --> RLCore
    S4 --> RLCore
```

- **PostgreSQL 16 (4 Isolated Schemas & Roles):** `auth_svc`, `content_svc` (+ `outbox_events`), `assess_svc` (+ `outbox_events` & `consumed_events`), `rec_ai_svc` (+ `consumed_events`), verified at schema-role level with `Alembic` revisions `0001`–`0008` (`0008_v11_9_llm_observability`).
- **Redis 7 Event Bus & Security Cache:** Instant feature cache invalidation (`plumora:raw_comp_state:*`), worker KG epoch sync, active model pointer sync, JWT `jti` + user-level Ghost-JWT revocation (`plumora:revoked_user:{id}`), and transactional Redis Streams with `XAUTOCLAIM` recovery.
- **RL Artifact Integrity:** Centralized SHA-256 verification and path-containment inside [backend/app/shared/rl_checkpoint.py](backend/app/shared/rl_checkpoint.py), paired with a persistent `plumora_rl_candidates` volume and Safe Micro-batch Online RL (`KL <= 0.02` guard & 1-Click Rollback).

---

## `GNN-PPO v6.1` Experimental Results (Simulation)

Checkpoint [rl/artifacts/gnn_ppo_v6_1_base.zip](rl/artifacts/gnn_ppo_v6_1_base.zip) (`selected_seed = 303`, `SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`, **14-dim node features**) was trained with **CleanRL Maskable PPO** (`3 seeds × 350,000` steps across seeds `101, 202, 303`, `val_seed = 999` on training domains only without Zero-Shot leakage), passing **8/8 Hard Exit Gates**, **5/5 Pedagogical Sanity Checks**, and PyTorch↔NumPy numerical parity (`<= 7.63e-6 <= 1e-5`). Evaluation runs **500 episodes per scenario** (`eval_seed = 2026`):

| Policy (500 episodes / scenario) | Scenario A: SE Adaptive (`33` concepts) Comp / Mean Rew / Drop | Scenario B: 5 Focused Domains Comp / Mean Rew / Drop | Scenario C: Zero-Shot (`heldout_cloud_security_10`) Comp / Mean Rew / Drop | Masked Violation |
| :--- | :---: | :---: | :---: | :---: |
| `heuristic_b3` (Strong Pedagogical) | `47.4%` / `73.06` / `50.4%` | `60.6%` / `41.78` / `36.4%` | `63.2%` / `42.21` / `34.8%` | `0.00%` |
| `dqn_mlp_masked` | `0.0%` / `-9.59` / `0.0%` | `89.2%` / `54.81` / `0.4%` | `96.4%` / `53.15` / `0.6%` | `0.00%` |
| `ppo_mlp_masked` | `0.0%` / `-2.93` / `0.0%` | `82.6%` / `50.79` / `0.0%` | `84.8%` / `43.51` / `0.0%` | `0.00%` |
| `gnn_ppo_unmasked` (3-layer GNN) | `93.6%` / `122.73` / `0.0%` | `96.8%` / `64.86` / `0.0%` | `99.0%` / `64.04` / `0.4%` | `0.00%` |
| **`gnn_ppo_masked` (`v6.1`, Seed `303`)** | **`97.0%` / `123.06` / `0.0%`** | **`97.0%` / `65.00` / `0.0%`** | **`99.6%` / `64.45` / `0.0%`** | **`0.00%`** |

- **3-Seed Training Stability:** Final Critic Explained Variance $R^2$ across seeds `[101, 202, 303]`: **`[0.9582, 0.9654, 0.9738]`** with `0` NaN/Inf events and `0` early stops.

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig1_4way_reward_and_completion.svg" alt="4-Way Completion and Reward Comparison" width="100%" />
      <p align="center"><sub><strong>Figure 1</strong> — 4-way policy benchmark across known &amp; Zero-Shot domains.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig5_training_learning_curve_3seeds.svg" alt="3-Seed GNN-PPO Training Learning Curve" width="100%" />
      <p align="center"><sub><strong>Figure 5</strong> — 3-seed GNN-PPO training curve (<code>3 × 350k</code> steps).</sub></p>
    </td>
  </tr>
</table>

<details>
<summary><strong>Additional Thesis Charts (Safety Masking &amp; 20-VU Gateway Latency)</strong></summary>

<br/>

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig2_unmasked_violation_rate.svg" alt="Unmasked Action Violation Rate" width="100%" />
      <p align="center"><sub><strong>Figure 2</strong> — Unmasked invalid-action rate vs strict action masking.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig4_microservices_20vu_latency.svg" alt="Microservices 20-VU Latency Benchmark" width="100%" />
      <p align="center"><sub><strong>Figure 4</strong> — Live 4-Microservice Stack 20-VU latency profile.</sub></p>
    </td>
  </tr>
</table>

</details>

> **Scientific Scope Note:** Metrics above were measured in Plumora's multi-cluster Software Engineering student simulator ([rl/src/plumora_rl/multidomain_sim.py](rl/src/plumora_rl/multidomain_sim.py)), verified against `rl/artifacts/evaluation_v6_1_report.json` and `rl/artifacts/training_history_v6_1.json`. Simulated outcomes are not empirical proof of real-world human learning gains. See [RL_EXPERIMENTAL_REPORT.md](docs/defense/RL_EXPERIMENTAL_REPORT.md).

---

## Quick Start (Docker Compose)

**Prerequisites:** Docker & Docker Compose.

```bash
# Start 4 Microservices + API Gateway + db-migrate-seed + PostgreSQL 16 + Redis 7 + Nginx Frontend
docker compose up -d --build

# Verify all 8 runtime services report Up (healthy)
docker compose ps
```

- **Public Showcase & Learner Web Client:** [http://localhost:3000](http://localhost:3000) (`/login` or `/register`)
- **Back-Office Console (`expert` & `admin`):** [http://localhost:3000/backoffice/login](http://localhost:3000/backoffice/login)
- **API Gateway Swagger Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Gateway Health Check:** `curl -s http://localhost:3000/api/v1/health`

<details>
<summary><strong>Repository Structure, Environment Variables (.env) &amp; Dev Staff Accounts</strong></summary>

### Repository Layout
```text
plumora/
├── backend/       # Clean Architecture monorepo, Alembic (0001-0008), 4 microservices & seeders
├── frontend/      # React 19 + TypeScript + Vite 6 + Tailwind v4 SPA (Public, Learn, Back-Office)
├── rl/            # Zero-Torch plumora_rl kernel, GNN-PPO v6.1 trainer, 8 Hard Gates & artifacts
├── scripts/       # 7-gate CI runner, Chromium E2E audits & thesis SVG chart generator
├── k8s/           # Experimental production Kubernetes manifests
└── docs/          # Intent, Spec, Design, UI System, Decisions (D-01..D-82), RL Reports & Runbooks
```

### Environment Configuration (Optional External LLM & OAuth)
Copy `.env.example` to `.env` to customize local settings:
- **External Rubric Grader & Copilot (Optional):** Set `PLUMORA_LLM_API_KEY` (OpenAI-compatible endpoint, default `gemini-3.8-flash` via `SharedLlmGatewayAdapter`, with Deterministic Pre-Gate, 24h Redis caching, Grader `15.0s` / Copilot `45.0s` timeouts, and shared Redis daily quota). Leave blank to use the deterministic offline `DeterministicRubricGrader` fallback automatically.
- **RL Checkpoint Selection:** Defaults to `RL_CHECKPOINT_PATH=rl/artifacts/gnn_ppo_v6_1_base.zip` and `RL_MANIFEST_PATH=rl/artifacts/manifest_v6_1.json`.
- **Cohort Assignment:** Defaults to `DEFAULT_LEARNER_COHORT=standard` (supports optional `PILOT_INVITE_CODE` for `pilot` signups and `qa_internal` isolation for email & Google/GitHub OAuth registrations).

### Seeded Development Staff Accounts
Demo learner quick-fill buttons and demo learner accounts have been permanently removed; learners register via `/register` or OAuth. Internal Back-Office accounts are seeded with local dev password `PlumoraDemo#2026`:

| Role | Portal | Username | Purpose |
| :--- | :--- | :--- | :--- |
| **Expert** | `/backoffice/login` | `expert` | 2-Space CMS (DAG, SVG DSL, Playbook, 5-Depth CRUD, Lab Studio) & Cohort Analytics |
| **Admin** | `/backoffice/login` | `admin` | AI Recommendation Center (`v6.1`, Sanity Checks, Online RL, Rollback), RBAC, Pilot Study & CMS |

</details>

---

## Automated Verification & Documentation

```bash
# Run the complete 7-gate CI verification suite against the live 4-Microservice Docker stack
./scripts/ci_check.sh
```

- **Verified Test & Quality Suite (Plumora `v11.9` — `main` `c780157`, PR `#18`–`#22`):**
  - **Static & Security Gates:** `ruff` (`0` issues), `eslint` (`0` warnings/errors), `npm audit` (`0` vulnerabilities), `mypy` (`215` backend + `26` RL source files clean), `tsc --noEmit` (`0` errors).
  - **Automated Suites:** **`300` Backend pytest** (`69` files: architecture boundaries, `<= 550` LOC/file, 4-schema isolation, `v11.0`–`v11.9` security/OTP/pre-gate/readiness/copilot/LLM-observability/stabilization guards, RL parity, Safe Online RL), **`30` RL pytest** (`7` files: PyTorch↔NumPy parity `<= 1e-5`, Zero-Torch check, masked PPO gradient parity, 5 sanity checks), **`267` Frontend Vitest unit tests** (`52` files) + **`1` Live Fullstack Integration test**, **Real Chromium E2E (`audit_p3_slice1.cjs` + Negative-Control probe + live `1280px`/`390px` visual audits)**, and Edge Security (`403`/`400`/`404` checks) + Kubernetes YAML validation.

<details>
<summary><strong>Full Project Documentation Index (docs/)</strong></summary>

| Document | Scope & Authority |
| :--- | :--- |
| [docs/README.md](docs/README.md) | Authoritative documentation map (`v11.9`) |
| [docs/intent.md](docs/intent.md) | Product intent, scope boundaries & quantitative KPIs (`v11.9`) |
| [docs/spec.md](docs/spec.md) | Behavioral specs, `INV-SEQ` invariants & `AC-V11`–`AC-V11.9` contracts |
| [docs/design.md](docs/design.md) | Hexagonal architecture, 4-schema ERD (Alembic `0001`–`0008`), GCP Pilot & Redis Streams |
| [docs/ui-design-system.md](docs/ui-design-system.md) | Visual tokens (`v11.9.0`), Vibrant Emerald Bento, Dark Forest IDE & Back-Office KPI |
| [docs/decisions.md](docs/decisions.md) | Active decisions baseline (`Plumora v11.9`, `D-01`–`D-82`) & Gate approvals |
| [docs/research/RL_PLAN.md](docs/research/RL_PLAN.md) | 14-dim `MultiDomainStudentSimulatorEnv`, Maskable `GNN-PPO v6.1` & Online RL spec |
| [docs/defense/RL_EXPERIMENTAL_REPORT.md](docs/defense/RL_EXPERIMENTAL_REPORT.md) | Training history, 8 Hard Exit Gates, ablations & Zero-Shot evaluation |
| [docs/defense/DEMO_RUNBOOK.md](docs/defense/DEMO_RUNBOOK.md) | Defense demonstration & GCP Pilot live walkthrough runbook |
| [docs/engineering/PRODUCTION_RUNBOOK_GCP.md](docs/engineering/PRODUCTION_RUNBOOK_GCP.md) | Live GCP Pilot specs, STOP/START schedule, updates & troubleshooting |
| [docs/verification/MANUAL_SYSTEM_TESTING_SCRIPT.md](docs/verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Role-based manual verification script |

</details>
