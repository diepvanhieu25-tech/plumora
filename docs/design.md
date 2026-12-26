# Tài liệu Thiết kế Hệ thống Plumora (`v11.9`)

Phiên bản hiện hành: **`11.9.0`** — **Hardening Pre-Production, Giám sát LLM (`0008`), GCP Pilot (`Caddy 2.8`), OTP 6 Số Thuần, Plumi Discovery 1 Luồng, `/se-roadmap` 2 Pha & AI Copilot Staging 2 Cột (`D-73`..`D-82`)**.
Kiến trúc tuân thủ **Modular Clean Architecture (`<= 550 LOC/file`)**, **Hexagonal Ports & Adapters**, **3-Phase `SqlAlchemyUnitOfWork`**, **4 Isolated Microservices + API Gateway + PostgreSQL 16 (4 Schema & Role cô lập) + Redis 7 Streams**, và **Zero-Torch RL Kernel (`GNN-PPO v6.1`)**.

---

## 1. Sơ đồ C4 Container (`DIAG-C4-CNT`)

```mermaid
flowchart TB
    User(["Người dùng: Learner / Expert / Admin"]) -->|"HTTP :3000"| Nginx["Nginx Non-Root Edge (:8080 -> :3000)\nStatic React 19 SPA • /index.html no-store + 4 Headers\nChặn /api/v2/internal/* (403)"]
    Nginx -->|"Proxy /api"| GW["API Gateway (:8000)\nSliding-Window Rate Limit + X-Request-ID"]

    subgraph Microservices["4 Bounded Contexts — Hexagonal Ports & Adapters"]
        AuthSvc["1. user-auth-service (:8001)\nArgon2id • Google/GitHub OAuth • JWT jti + Ghost-JWT"]
        ContentSvc["2. content-kg-service (:8002)\n33 Core Concepts (5 Clusters) • Kahn DAG • 2-Space CMS"]
        AssessSvc["3. assessment-grader-service (:8003)\nDiscovery • Placement • 5-Depth SM • Lab Grader • Outbox"]
        RecAiSvc["4. recommendation-ai-service (:8004)\nGNN-PPO v6.1 • Guardrails • Safe Online RL • Registry"]
    end

    GW --> AuthSvc
    GW --> ContentSvc
    GW --> AssessSvc
    GW --> RecAiSvc

    Sandbox["Isolated Sandbox Worker\nPython / JS / SQL · No-Net · Read-Only · RAM<=128MB · <=3000ms"]
    LLM["SharedLlmGatewayAdapter\nGrader 15.0s / Copilot 45.0s + Pre-Gate & 24h Cache\n+ DeterministicRubricGrader Fallback"]
    RLCore["Shared Zero-Torch RL Kernel & Artifacts\nrl/src/plumora_rl/{domain,inference} + gnn_ppo_v6_1_base.zip (SHA-256)"]

    PG[("PostgreSQL 16 — 4 Isolated Schemas (Alembic 0001–0008)\nauth_svc | content_svc | assess_svc | rec_ai_svc")]
    RD[("Redis 7 (Shared RedisConnectionProvider)\nFeature Cache • KG Epoch • Active Model Sync • Ghost-JWT • LLM Circuit Breaker\nStreams: plumora:competency_events & plumora:stream:domain_events")]

    AssessSvc --> Sandbox
    AssessSvc --> LLM
    ContentSvc --> LLM
    AssessSvc --> RLCore
    RecAiSvc --> RLCore

    AuthSvc --> PG
    ContentSvc --> PG
    AssessSvc --> PG
    RecAiSvc --> PG
    AuthSvc <--> RD
    ContentSvc <--> RD
    AssessSvc <--> RD
    RecAiSvc <--> RD
```

---

## 2. Sơ đồ Triển khai Docker Compose (`DIAG-DEPLOY`)

- Thư mục `k8s/` được duy trì ở mức *Experimental Production Blueprint*; môi trường chạy & kiểm chứng thống nhất qua `docker-compose.yml`:

```mermaid
flowchart TB
    subgraph HostDocker["Docker Compose Unified Stack (docker-compose.yml)"]
        subgraph EdgeNet["Cửa ngõ Công khai"]
            FE["plumora-frontend (Nginx Non-Root SPA)\nHost :3000 -> Container :8080"]
            GW["plumora-api-gateway (FastAPI Proxy)\nHost :8000"]
        end

        subgraph InitJob["Khởi tạo Schema & Seed Idempotent"]
            Seed["plumora-db-migrate-seed (restart: no)\nalembic upgrade head (0001–0008) + init_db_and_seed()"]
        end

        subgraph SvcNet["4 Runtime Services (service_completed_successfully -> healthy)"]
            S1["plumora-user-auth-service (:8001)"]
            S2["plumora-content-kg-service (:8002)"]
            S3["plumora-assessment-grader-service (:8003)"]
            S4["plumora-recommendation-ai-service (:8004)"]
        end

        subgraph Volumes["Lưu trữ Bền vững (3 Named Volumes)"]
            PG[("plumora-postgres (PG 16 Alpine, 127.0.0.1:5432)\nVolume: plumora_pgdata")]
            RD[("plumora-redis (Redis 7 Alpine, 127.0.0.1:6379)\nVolume: plumora_redisdata")]
            RLVol[("Online RL Candidates Store\nVolume: plumora_rl_candidates (/app/rl/artifacts/candidates)")]
        end

        FE --> GW
        GW --> S1
        GW --> S2
        GW --> S3
        GW --> S4
        Seed --> PG
        S1 --> PG
        S2 --> PG
        S3 --> PG
        S4 --> PG
        S1 <--> RD
        S2 <--> RD
        S3 <--> RD
        S4 <--> RD
        S4 --- RLVol
    end
```

- **Triển khai Production GCP Pilot (`docker-compose.prod.yml` + `deploy/Caddyfile`):** Bổ sung **`caddy:2.8-alpine`** (`:80/:443` Auto-HTTPS Let's Encrypt qua DuckDNS `https://plumora-pilot.duckdns.org`, chặn `/api/v2/internal*`, `/docs`, `/redoc`, `/openapi.json`), chạy **`9` container thường trực** (`--workers 1`, shared image `plumora-backend:v11.9`, PostgreSQL `shared_buffers=128MB, max_connections=60`, Redis `128mb noeviction AOF`) trên VM `e2-medium` (4 GB RAM + `2 GB` Swap). Chi tiết vận hành tại [PRODUCTION_RUNBOOK_GCP.md](engineering/PRODUCTION_RUNBOOK_GCP.md).

---

## 3. Mô hình Dữ liệu 4 Schema Cô lập (`DIAG-ERD` — Alembic `0001`–`0008`)

Ánh xạ trực tiếp với 4 Schema PostgreSQL thực tế trên `plumora_dev`:

```mermaid
erDiagram
    AUTH_SVC__USERS ||--o{ AUTH_SVC__USER_OAUTH_IDENTITIES : "OAuth Google/GitHub"
    AUTH_SVC__USERS ||--o{ AUTH_SVC__EMAIL_VERIFICATION_TOKENS : "xác thực email"

    CONTENT_SVC__DOMAINS ||--o{ CONTENT_SVC__DOMAIN_CONCEPT_MAP : "chứa nút DAG (47)"
    CONTENT_SVC__DOMAINS ||--o{ CONTENT_SVC__SE_GOAL_BLUEPRINTS : "mục tiêu chuẩn (6)"
    CONTENT_SVC__DOMAIN_CONCEPT_MAP ||--o{ CONTENT_SVC__DEPTH_QUESTIONS : "concept_slug (275)"
    CONTENT_SVC__DEPTH_QUESTIONS ||--o| CONTENT_SVC__GRADING_RUBRICS : "tiêu chí chấm"
    CONTENT_SVC__DOMAIN_CONCEPT_MAP ||--o{ CONTENT_SVC__CODE_CHALLENGES : "1 active/concept (33)"

    ASSESS_SVC__ASSESSMENT_SESSIONS ||--o{ ASSESS_SVC__ATTEMPT_RECORDS : "lịch sử từng lượt"
    REC_AI_SVC__MODEL_REGISTRY ||--o{ REC_AI_SVC__ONLINE_EVAL_RUNS : "kiểm định Safety Gate"

    AUTH_SVC__USERS {
        uuid id PK
        varchar username UK
        varchar display_name
        varchar role "learner | expert | admin"
        varchar cohort_type "standard | pilot | qa_internal"
        boolean is_active
        varchar email
        boolean email_verified
        varchar auth_provider
        timestamptz last_login_at
    }
    AUTH_SVC__SCHEMA_MIGRATIONS {
        varchar version PK "SSoT (đã hợp nhất từ public)"
        timestamptz applied_at
    }
    CONTENT_SVC__DOMAINS {
        varchar slug PK
        varchar title
        boolean is_published
        int graph_version
        int content_version
        varchar lifecycle_status
    }
    CONTENT_SVC__DOMAIN_CONCEPT_MAP {
        varchar domain_slug PK
        varchar concept_slug PK
        int node_idx
        int tier
        boolean is_shared
        jsonb prerequisites_json
        text lesson_markdown
        varchar sdlc_cluster
        jsonb diagram_dsl_json
        jsonb implicit_review_weights_json
    }
    CONTENT_SVC__SE_GOAL_BLUEPRINTS {
        varchar slug PK
        varchar primary_domain_slug FK
        varchar path_mode "se_adaptive | focused_domain"
        jsonb goal_nodes_json
    }
    CONTENT_SVC__CODE_CHALLENGES {
        uuid id PK
        varchar concept_slug "uq_code_challenges_single_active WHERE is_active"
        varchar language "python | javascript | sql"
        varchar lab_type "code_fix | pr_review | incident_triage"
        jsonb lab_config_json
        jsonb test_cases_json
        boolean is_active
        int version
    }
    ASSESS_SVC__USER_LEARNING_PATHS {
        uuid id PK
        uuid user_id "uq_user_learning_paths_single_active WHERE status=active"
        varchar domain_slug
        varchar goal_blueprint_slug
        varchar path_mode
        varchar status "active | paused"
    }
    ASSESS_SVC__USER_NODE_COMPETENCY {
        uuid user_id PK
        varchar concept_slug PK
        float depth_level_norm "0.00..1.00 (CK >=5 -> >=0.75)"
        float peak_depth_level_norm
        float confidence
        float stability_s
        float code_practice_score
        boolean placement_cleared
        int highest_verified_tier "CK 0..5"
        timestamptz playbook_completed_at
        timestamptz review_snoozed_until
    }
    ASSESS_SVC__ATTEMPT_RECORDS {
        uuid id PK
        uuid user_id
        uuid submission_id UK "Idempotency key"
        uuid session_id FK
        varchar concept_slug
        float step_score
        boolean passed
        varchar grader_source
        int content_version
        varchar zpd_feedback
    }
    REC_AI_SVC__RL_EXPERIENCE_BUFFER {
        uuid id PK
        uuid event_id UK
        uuid user_id
        varchar concept_slug
        varchar action_mode
        float reward
        jsonb obs_before_json "14-dim per node"
        jsonb obs_after_json "14-dim per node"
        int graph_version
        int content_version
        varchar cohort_type
    }
    REC_AI_SVC__MODEL_REGISTRY {
        uuid id PK
        varchar version_tag UK
        varchar checkpoint_path
        varchar checkpoint_sha256
        float kl_divergence
        varchar gate_verdict "PASSED | BLOCKED"
        boolean is_active "uq_model_registry_single_active"
        jsonb benchmark_4tier_json
        jsonb sanity_checks_json
    }
```

- **Các bảng hạ tầng bổ trợ (đầy đủ `31` bảng trong `4` schema cô lập = `31` bảng toàn CSDL):**
  - `auth_svc` (`6` bảng): `users`, `user_oauth_identities`, `email_verification_tokens`, `alembic_version` *(theo `search_path` đặt `auth_svc` đầu tiên bởi `migrations.py`; lưu ý `backend/alembic/env.py` chưa ghim `version_table_schema` nên DB trống chạy `alembic` trước `migrations.py` sẽ đặt tạm ở `public`)*, `schema_migrations`, `service_marker`
  - `content_svc` (`8` bảng): `domains`, `domain_concept_map`, `se_goal_blueprints`, `depth_questions`, `grading_rubrics`, `code_challenges`, `outbox_events` (`idx_content_outbox_pending`), `service_marker`
  - `assess_svc` (`9` bảng): `learner_discovery_profiles`, `assessment_sessions`, `user_learning_paths`, `user_node_competency`, `attempt_records`, `user_notifications`, `outbox_events` (`idx_assess_outbox_pending`), `consumed_events`, `service_marker`
  - `rec_ai_svc` (`8` bảng): `backoffice_notifications`, `recommendation_logs`, `rl_experience_buffer`, `model_registry`, `llm_usage_logs` (bổ sung **`error_summary VARCHAR(240) NULL`** từ Alembic `0008`), `online_eval_runs`, `consumed_events`, `service_marker`
  - *Ghi chú timeout LLM Gateway:* Hai tác vụ chính dùng override riêng (`PLUMORA_LLM_GRADER_TIMEOUT_S=15.0`, `PLUMORA_LLM_COPILOT_TIMEOUT_S=45.0`); giá trị fallback chung `PLUMORA_LLM_TIMEOUT_S` (dùng cho tác vụ không override như `admin_llm_ping`) mặc định là `8.0s` ở local (`docker-compose.yml`) và `15.0s` ở prod (`docker-compose.prod.yml`).

---

## 4. Máy Trạng thái Tuần tự Học tập (`DIAG-SM-ASSESS` — `INV-SEQ-01..05`)

```mermaid
stateDiagram-v2
    [*] --> Locked : Tiền quyết < 0.75 và chưa placement_cleared
    Locked --> PlaybookReady : Hoàn thành tiên quyết (>= 0.75) hoặc placement_cleared
    Locked --> AppliedPlacement : Adaptive Placement đạt >= 0.75 (trần <= 0.50, bật placement_cleared)
    AppliedPlacement --> DepthProbing : Bắt buộc Deep_Probe (không được mở Lab sớm)

    PlaybookReady --> Surface25 : Playbook + Quick Check Server >= 80% (INV-SEQ-01)
    Surface25 --> DepthProbing : Bắt đầu Đào sâu 5 Tầng

    state DepthProbing {
        [*] --> Tier1_2_MCQ : Tầng 1–2 (Trắc nghiệm)
        Tier1_2_MCQ --> Tier3_5_Rubric : Đạt >= 0.75
        Tier3_5_Rubric --> CumulativeRetry : Chưa đạt (< 0.75, tối đa 3 lượt/tầng, cộng dồn tiêu chí)
        CumulativeRetry --> Tier3_5_Rubric : Gợi ý Socratic 3 cấp
        CumulativeRetry --> CeilingRemediation : Trượt đủ 3 lượt -> ceiling_reached + Remediation Card
        Tier3_5_Rubric --> Tier5Verified : Đạt Tầng 5 (>= 0.75)
    }

    DepthProbing --> LabUnlocked : depth_level_norm >= 0.75 AND highest_verified_tier >= 5
    LabUnlocked --> Mastery100 : Code Sandbox Submit (100% test) hoặc PR/Incident Review >= 0.75
    Mastery100 --> SpacedReview : R(t) < 0.85 (ép cứng khi R(t) < 0.45)
    SpacedReview --> Mastery100 : Ôn tập đạt >= 0.75 -> R=1.0, tăng S
```

---

## 5. Sơ đồ Tuần tự 3-Phase UoW, Sandbox Run/Submit & Outbox (`DIAG-SEQ-ASSESS`)

```mermaid
sequenceDiagram
    autonumber
    actor L as Learner (React 19)
    participant AS as assessment-grader-service
    participant SB as Isolated Sandbox / LLM
    participant PG as PostgreSQL (assess_svc)
    participant RD as Redis (Cache + Streams)
    participant AI as recommendation-ai-service

    alt Chạy thử Sandbox chỉ đọc (POST /code-sandbox/run)
        L->>AS: Gửi mã nguồn tạm (code-sandbox/run)
        AS->>SB: Thực thi cô lập (<= 3000ms, <= 128MB, no-net)
        SB-->>AS: Trả stdout + test_results
        AS-->>L: 200 OK (0 ghi DB, 0 Outbox, 0 thay đổi Mastery)
    else Nộp bài chính thức (Assess / Code Submit / Review Submit)
        L->>AS: POST submit kèm submission_id (UUID)
        Note over AS,PG: Phase 1 — Validate Lock + Idempotency (Fast Read TX)
        AS->>PG: Kiểm tra INV-DAG-01 / INV-SEQ-05 / submission_id
        alt Trùng submission_id hợp lệ
            PG-->>AS: Trả bản ghi cũ (409 nếu sai session_id)
            AS-->>L: 200 OK (idempotent_replay = true)
        else Hợp lệ mới
            Note over AS,SB: Phase 2 — Thực thi Sandbox/LLM ngoài DB Lock
            AS->>SB: Chấm code cô lập hoặc SharedLlmGatewayAdapter (+Fallback)
            SB-->>AS: Điểm tiêu chí / Test results
            Note over AS,PG: Phase 3 — ACID Write TX + Outbox
            AS->>PG: Ghi attempt_records, user_node_competency & outbox_events (cùng TX)
            AS->>RD: Xóa tức thời cache plumora:raw_comp_state:{user_id}:*
            AS-->>L: 200 OK (LabOutcomeView / Summary + Remediation)
            AS->>RD: OutboxRelay (SKIP LOCKED) -> XADD plumora:competency_events
            RD->>AI: Consumer Group rec_ai_cg (XAUTOCLAIM) -> ghi rl_experience_buffer (14-dim)
        end
    end
```

---

## 6. Sơ đồ Ranh giới Bảo mật & Cô lập (`DIAG-SEC`)

```mermaid
flowchart LR
    Client["Trình duyệt (Untrusted Input)\nWeb Client & Back-Office"] --> Edge["Nginx (:3000) + API Gateway (:8000)\n• Chặn /api/v2/internal/* -> 403\n• Chặn path traversal -> 400\n• Rate limit + Security Headers"]

    Edge --> AuthGuard["Auth, OTP & RBAC Middleware\n• HttpOnly Cookie / JWT HS256 (jti)\n• OTP 6 số: HMAC-SHA256 muối rec_id + Redis Lua 5 lần/15p\n• Ghost-JWT check: plumora:revoked_user:{id}\n• Portal RBAC nghiêm ngặt (403)"]

    AuthGuard --> Services["4 Microservices + Internal Secret\n• X-Service-Token cho /api/v2/internal/*\n• Anti-spoiler DTO lọc lời giải trước nộp\n• CWE-1236 neutralization khi xuất CSV"]

    Services --> DataIso["PostgreSQL 4 Role Cô lập\nauth_svc_user | content_svc_user\nassess_svc_user | rec_ai_svc_user"]
    Services --> SandboxIso["Sandbox Isolation\nnetwork_mode: none · read_only · 128MB · <=3s"]
    Services --> CkptSec["RL Artifact Integrity (rl_checkpoint.py)\nPath Containment + SHA-256 Verify\nChặn kích hoạt model BLOCKED (422)"]
```

---

## 7. Sơ đồ Đường ống RL `GNN-PPO v6.1` & Online RL (`DIAG-RL-PIPELINE`)

```mermaid
flowchart TB
    SSoT["Master SE DAG (master_se_dag.json)\n33 Core Concepts (5 Clusters) + dag_sha256\n+ heldout_cloud_security_10 (Zero-Shot)"] --> Sim["MultiDomainStudentSimulatorEnv v6.1\n14-dim Zero-Leakage Obs · placement_cleared\nhas_code_challenge · 0.60/0.65 Probing · Ebbinghaus"]

    Sim --> Train["CleanRL Maskable GNN-PPO Trainer\n3-Layer Residual Actor + Dedicated 3-Layer Critic\n3 seeds [101, 202, 303] x 350,000 steps (val_seed=999)"]

    Train --> Gates["8 Hard Exit Gates & Parity (<= 1e-5)\n• Critic R² [0.9582..0.9738]\n• Scenario A 97.0% | B 97.0% | C Zero-Shot 99.6%\n• 5/5 Pedagogical Sanity Checks PASS"]

    Gates --> BaseCkpt["Signed Production Base\ngnn_ppo_v6_1_base.zip (Seed 303)\nSHA-256 c12ba58f4ec1..."]

    BaseCkpt --> Runtime["recommendation-ai-service (Zero-Torch NumpyGnnPredictor)\nZPD Fatigue Guardrail + Soft Ebbinghaus Guardrail"]

    Buffer[("rl_experience_buffer\nLọc demo=exclude · (graph_version, content_version)")] --> OnlineTune["Safe Micro-batch PPO Update\nKL <= 0.02 + IS cap <= 5.0"]
    OnlineTune --> EvalGate{"Safety Evaluation Gate\n(200 kịch bản)"}
    EvalGate -- "PASSED" --> AdminAct["Admin Activate Candidate"]
    BaseCkpt -. "1-Click Rollback (< 2s)" .-> Runtime
```

---

## 8. Hợp đồng API Trọng yếu & Sự kiện `Redis Streams` (`v11.9`)

| Nhóm / Endpoint chính | Vai trò | Hành vi / Hợp đồng |
| :--- | :--- | :--- |
| `GET /api/v1/auth/providers`, `POST /api/v1/auth/{register,login,logout,verify-email,resend-verification}`, Google/GitHub OAuth | Công khai / Đã login | `providers` trả thêm `local_register_enabled`, `require_pilot_invite_code`; cờ production `ALLOW_LOCAL_REGISTER` / `REQUIRE_PILOT_INVITE_CODE` & cấm placeholder `CHANGE_ME_*` (`create_admin_cli.py` cho Admin prod); đăng ký Email gửi **OTP 6 số thuần** (HMAC-SHA256 muối `rec_id`, khóa Redis Lua 5 lần/15p `429 OTP_TOO_MANY_ATTEMPTS`, cooldown `SET NX` 60s); `403 EMAIL_NOT_VERIFIED` trả `details.{email, email_masked, delivery_provider}` (`"smtp"` / `"console_fallback"`); `resend-verification` trả JSON đồng nhất chống dò tài khoản (không lộ `email_masked`); JWT/Cookie + `Ghost-JWT` (fail-closed `503` cho quyền cao & mutation khi Redis lỗi). |
| `GET /api/v2/domains`, `GET /api/v2/domains/{slug}/roadmap` | `learner+` | Trả trạng thái DAG + Ebbinghaus $R(t)$ động + `placement_cleared` + `highest_verified_tier` (phục vụ cả `/se-roadmap` 2 Pha). |
| `GET /api/v2/learning-paths/fit-advisor` | `learner` | Xếp hạng 6 Goal Blueprints từ dữ liệu học thực tế, kích hoạt `should_suggest_pivot` khi chạm trần/trượt cụm liên tiếp. |
| `POST /api/v2/onboarding/discover/*`, `POST /api/v2/domains/{slug}/placement/*` | `learner` | Hỏi đáp thích ứng **4 câu / +5 câu MCQ nhanh** (`beginner` `answers: []`, chấm & chống trùng `question_id` phía server); Placement hỗ trợ **`se_adaptive` (6 Core Spine, `<= 50%` cap)** và `POST /placement/skip` bền vững (`AssessmentSessionModel.status="skipped"`). |
| `POST /api/v2/concepts/{slug}/playbook/complete` | `learner` | Chấm Quick Check server $\ge 80\%$ (`422` + cooldown 20s nếu trượt), mở khóa 5-Depth. |
| `POST /api/v2/concepts/{slug}/snooze-review` | `learner` | Hoãn nhắc ôn Ebbinghaus `24h` (`review_snoozed_until`, Alembic `0007`), trả `alternative_action` cạnh `Spaced_Review`. |
| `POST /api/v2/assessments/{start, {id}/submit}` | `learner` | Đào sâu 5 tầng (3 lượt cộng dồn + Remediation) & `spaced_review`; chống spam `EXPLANATION_INVALID`; Pre-Gate không bypass LLM khi `det_score >= 0.95` + Redis cache 24h (Grader `15.0s`). |
| `POST /api/v2/concepts/{slug}/code-sandbox/run`<br>`GET /api/v2/concepts/{slug}/lab-history` | `learner` | `/run` **chỉ đọc** (`0` ghi DB, `0` Outbox), bị khóa khi `< Tier 5 / 75%`; `/lab-history` trả lịch sử nộp bài & khôi phục read-only (gồm `last_passed_review`). |
| `POST /api/v2/concepts/{slug}/code-sandbox/submit`<br>`POST /api/v2/concepts/{slug}/engineering-lab/review-submit` | `learner` | Chấm chính thức (Code hoặc PR Review/Incident Triage), ACID UoW + Outbox + lên `1.00 Mastery`. |
| `POST /api/v2/recommendations` | `learner` | Suy luận Zero-Torch `GNN-PPO v6.1` + `ZPD Fatigue` + `Ebbinghaus Guardrail`, đọc feature cache Redis. |
| `POST/PUT /api/v2/expert/*` (`domains`, `nodes`, `edges`, `questions`, `code-challenges`, `copilot/draft-concept`, `shadow-check`, `delete-impact`, `rubric/dry-run`) | `expert`, `admin` | Quản lý 2-Space CMS (URL-driven), Kahn DAG check (`422`), `Readiness Gate` (gồm Playbook `>= 300` ký tự / `>= 60` từ / `>= 3` `##` + `micro_checks`), **`copilot/draft-concept`** hỗ trợ `regenerate_pillar` (`playbook \| diagram \| questions \| lab`, timeout `45.0s`), chặn xóa `published` (`409`), lưu thẳng `draft`. |
| `GET/POST/DELETE /api/v2/admin/*` (`online-rl/status`, `micro-batch`, `policy-inspector/sanity-checks`, `llm-observability`, `llm-observability/{reset-circuit,ping}`, `models/*`, `users/*`, `pilot/*`) | `admin` | Theo dõi `v6.1` tại `/observability`, Safe Online RL tại `/online-rl` (lọc `qa_internal`, Gateway timeout `90s`), Registry + `5/5` Sanity Checks (`PedagogicalSanityCard`) & `1-Click Rollback` tại `/model-registry`, **Giám sát LLM tại `/llm`** (Redis Circuit Breaker, Reset giữ quota ngày, Ping live `gemini-3.8-flash`), quản lý Staff/Users + Ghost-JWT tức thì khi đổi `role`. |
| `GET/POST /api/v2/backoffice/notifications` | `expert`, `admin` | Cảnh báo vận hành lưu bền vững tại `rec_ai_svc.backoffice_notifications` (SQL `func.count()` chỉ đếm `critical`/`warning` chưa đọc; `read-all` lọc `resolved_at.is_(None)`). |

- **Sự kiện Redis Streams:** `plumora:competency_events` mang payload 14 đặc trưng (`graph_obs_before`, `graph_obs_after`, `graph_version`, `content_version`, `behavior_prob`, `goal_mastered`, `cohort_type`) được tiêu thụ idempotent qua `rec_ai_svc.consumed_events`; `plumora:stream:domain_events` đồng bộ `plumora:kg:epoch` giữa các worker khi Expert xuất bản.
