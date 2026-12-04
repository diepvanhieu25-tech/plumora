<p align="center">
  <img src="docs/assets/plumora-banner.jpg" alt="Plumora — Adaptive Personalized Learning Path Platform" width="100%" />
</p>

# Plumora

**Hệ thống Quản lý và Khuyến nghị Lộ trình Học Cá nhân hóa Đa lĩnh vực bằng Học Tăng cường Đồ thị (`GNN-PPO`)**<br/>
*Adaptive Personalized Learning Path Platform — Inspired by the Plumule*

[![CI](https://img.shields.io/badge/CI-7%2F7%20Gates%20Passing-15803D?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.12-3B82F6?style=flat-square&logo=python&logoColor=white)](backend/pyproject.toml)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](frontend/package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](docker-compose.yml)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white)](docker-compose.yml)

---

## 1. Giới thiệu & Năng lực Hiện tại của Hệ thống

Tên gọi **Plumora** bắt nguồn từ *Plumule* (chồi cây non) — biểu tượng của hành trình học tập thích ứng, vững chắc từ gốc đến ngọn. Hệ thống hiện tại bao gồm:

- **Đồ thị Tri thức Kỹ sư Phần mềm 5 Cụm (`Unified SE Knowledge Graph v5.0`):** Quản lý **33 khái niệm lõi** trải rộng trên **5 cụm chuyên ngành** (`backend`, `frontend`, `devops`, `data_engineering`, `testing_qa`) theo Đồ thị Có hướng Không chu trình (**DAG** 4 tầng) kèm **5 Goal Blueprints** cá nhân hóa lộ trình (`IS_GOAL_PATH`) và đồ thị giữ ngoài (`heldout_data_eng_graph` 10 nút) phục vụ kiểm chứng *Zero-Shot Transfer*.
- **Bộ Học liệu & Đánh giá Chuyên sâu (`v5.0`):**
  - **Bài giảng Lý thuyết 5 Phần (`Playbook`) + `ArchitectureMotionPlayer`:** Đầy đủ mô hình tư duy, sơ đồ kiến trúc động tương tác từng bước (DSL), ví dụ mã nguồn/cấu hình thực chiến, lỗi thường gặp và thẻ phản tư cuối bài.
  - **Ngân hàng Câu hỏi Đào sâu 5 Tầng (`5-Depth Probing`):** Tầng 1–2 trắc nghiệm phản hồi tức thì; Tầng 3–5 tự luận tình huống (`troubleshooting`, `code_review`, `constraint_shifting`, `teach_back`) chấm qua `SharedLlmGatewayAdapter` với fallback `DeterministicRubricGrader` offline và *Socratic AI Tutor* không lộ đáp án ở lần thử đầu.
  - **Phòng Lab Thực hành Cô lập (`Engineering Lab / Code Sandbox`):** Hỗ trợ `Python`, `JavaScript` và `SQL` (chỉ đọc), giới hạn RAM `128MB`, timeout `<= 3000ms`, khóa chặt theo `INV-SEQ-02` (`depth >= 0.75`) để chống nhảy cóc lý thuyết.
- **Động cơ Thích ứng `GNN-PPO v5.0` (12-dim, Zero-Leakage) & Đường cong Trí nhớ *Ebbinghaus*:**
  - Dùng chung lõi Toán/RL không phụ thuộc PyTorch (`rl/src/plumora_rl/domain/` và `inference/`): `GraphObservationBuilder` (12 đặc trưng/nút + chuẩn hóa bậc hàng $\tilde{\mathbf{A}} = \mathbf{D}^{-1}\mathbf{A}$), **Soft Priority Guardrail** (ép cứng ôn tập khi `depth >= 0.50 & R(t) < 0.45`, mở vùng ôn chủ động `0.45 <= R(t) < 0.85` cho `GNN-PPO`), `EbbinghausMemoryModel` ($R(t) = e^{-\Delta t/S}$), `MultiObjectiveRewardCalculator` v5.0 và `NumpyGnnPredictor` có *Residual Gating*.
  - Hỗ trợ *Cold-Start Goal Wizard*, *Cross-SDLC Diagnostic*, *Path Replan Diff*, *Quick ZPD Feedback (1-click)* và giải thích khuyến nghị sư phạm động.
- **Public Showcase + Tách biệt Rạch ròi 2 Cổng Ứng dụng (`Web Client` vs `Back-Office Console`, Giao diện `v8.0 Botanical Vitality`):**
  - **Public Showcase (`/`, `/how-it-works`, `/curriculum`, `/about`):** Trang kể chuyện theo phương pháp học trực quan kèm đường cong *Ebbinghaus* tương tác (`InteractiveEbbinghausCurve` dùng `Recharts`), chương trình học 5 cụm và tổng quan 4 Microservices.
  - **Web Client (`/login`, `/register`, `/domains/*`):** Không gian học tập nền *Water-Mist* (`#EEF5FC`), 0 emoji, 0 nút demo; khóa `Diagnostic` & `Placement` sau khi hoàn thành (`Hồ sơ năng lực`), giữ 1 mục tiêu đang học duy nhất (`ActiveMissionHero`) và chấm `Quick Concept Check` ở server (`INV-SEQ-01`).
  - **Back-Office Console (`/backoffice/login`, `/backoffice/*`):** Bàn điều khiển cho `expert` & `admin` với trang đăng nhập 2 cột `Deep Emerald-Pine` (`#143C29`), thanh điều hướng gọn **5 mục Admin / 2 mục Expert** cùng **Alert Center** và tự động đồng bộ nền (`useAutoRefresh`): **Trung tâm AI Khuyến nghị** (3 tab: *Hiệu quả & Kiểm thử*, *Cập nhật AI (Online RL)*, *Kiểm duyệt & Phiên bản*), **Quản lý Học liệu (CMS)** (5 tab: *Đồ thị & Bài giảng*, *Sơ đồ Động (DSL)*, *Câu hỏi 5 Tầng*, *Bài tập Code Lab*, *Kiểm duyệt & Blueprints* kèm modal tạo mới & `AI Authoring Copilot`), **Phân tích Lớp học (Cohort)**, **Tài khoản & Phân quyền** (`SCR-21`), và **Thực nghiệm Người dùng (Pilot)** (`SCR-22`). (Đã gỡ trang UI `System Health`; `/api/v1/health` và `/api/v2/admin/system-health` vẫn phục vụ giám sát Docker/API/CLI).

---

## 2. Luồng Nghiệp vụ Tuần tự Thực tế

### 2.1. Web Client — Hành trình Học viên Tuần tự (`INV-SEQ-01..04`)

```mermaid
flowchart TD
    Start(["Web Client: /login hoặc /register"]) --> Hub["Trung tâm Chuyên ngành (/domains)"]

    Hub -->|"Đo trình độ đầu vào"| Place["Định vị Đầu vào (/domains/:domain/placement)"]
    Place -->|"Thăng cấp tiên quyết 75% mở khóa Tầng 2"| Roadmap

    Hub -->|"Bắt đầu từ Tầng 1"| Roadmap["Bản đồ Lộ trình và Gợi ý AI (/domains/:domain/roadmap)"]
    Roadmap -->|"Chặng 1: Learn_New"| Playbook["Playbook 5 Phần (/concepts/:slug/playbook)"]
    Playbook -->|"Hoàn thành Playbook -> Surface 25% / Applied 50%"| DepthProbe

    Roadmap -->|"Chặng 2: Deep_Probe"| DepthProbe["Đào sâu 5 Tầng + Socratic AI + Ngăn kéo Playbook"]
    DepthProbe -->|"Đạt Tầng 3-4 >= 75%: Mở khóa bài kế tiếp trên DAG"| CodeSandbox

    Roadmap -->|"Chặng 3: Code_Practice"| CodeSandbox["Thực hành Code Sandbox (Python / JS / SQL)"]
    CodeSandbox -->|"Deep >= 75% và Code 100% -> Mastery 100%"| Roadmap

    Roadmap -->|"Chặng 4: Quên sâu R < 45% (hoặc ôn chủ động 45–85%)"| Review["Trạm Ôn tập Ebbinghaus 1 Bước"]
    Review -->|"Khôi phục R = 100% và Tăng độ bền S"| Roadmap
```

### 2.2. Back-Office Console — Vận hành Học liệu, Đoàn hệ & MLOps

```mermaid
flowchart LR
    Login(["Back-Office: /backoffice/login"]) --> CMS
    Login --> Cohort
    Login --> AICenter
    Login --> Gov

    subgraph CMS["Quản lý Học liệu (CMS — 5 tab) — Expert & Admin"]
        S1["/backoffice/studio/domains\nDAG • DSL • Đề 5 Tầng • Code Lab • Readiness"]
    end

    subgraph Cohort["Phân tích Lớp học (Cohort) — Expert & Admin"]
        C1["/backoffice/cohort\nHeatmap 4 bậc • Điểm nghẽn • Ebbinghaus"]
    end

    subgraph AICenter["Trung tâm AI Khuyến nghị (3 tab) — Admin Only"]
        M1["/backoffice/mlops/online-rl\nHiệu quả & What-If • Online RL • Kiểm duyệt & Rollback"]
    end

    subgraph Gov["Quản trị & Thực nghiệm — Admin Only"]
        G1["/backoffice/admin/users • /backoffice/admin/pilot\nPhân quyền RBAC • ZPD Tri-Zone & Xuất Pilot CSV/JSON"]
    end
```

---

## 3. Kiến trúc Hệ thống (System Design)

Chi tiết thiết kế xem thêm tại [docs/design.md](docs/design.md). Kiến trúc triển khai hiện tại áp dụng **Hexagonal Ports & Adapters** (`ContentCatalogPort`, `CompetencyReaderPort`), **3-Phase `SqlAlchemyUnitOfWork`** (tách Sandbox/LLM I/O ra khỏi DB lock), **Shared `RedisConnectionProvider`** và **Shared Zero-Torch RL Kernel**:

```mermaid
flowchart TB
    User(["Người dùng: Học viên / Giảng viên / Quản trị"]) -->|"HTTP :3000"| Nginx["Nginx Edge + CSP + Chặn /api/v2/internal/"]

    subgraph Frontend_SPA["React 19 + TypeScript + Tailwind v4 @theme"]
        WC["Web Client: LearnerAppShell\n/login • /register • /domains/*"]
        BO["Back-Office: BackOfficeAppShell\n/backoffice/login • /mlops/* • /studio/* • /cohort • /admin/*"]
    end

    Nginx -->|"Static SPA + Proxy /api"| GW["API Gateway :8000"]

    subgraph Services_Layer["4 Bounded Contexts — Hexagonal Ports & Adapters"]
        S1["user-auth-service :8001\nArgon2id + JWT jti + RBAC"]
        S2["content-kg-service :8002\n33 Concepts / 5 SE Clusters + Kahn DAG + Full CRUD"]
        S3["assessment-grader-service :8003\nPlacement + 5-Depth SM + TaskGraderRegistry + Sandbox"]
        S4["recommendation-ai-service :8004\nShared plumora_rl Kernel + Guardrail + Online RL"]
    end

    GW --> S1
    GW --> S2
    GW --> S3
    GW --> S4

    subgraph Data_and_Event_Bus["Persistence, Shared Redis Pool & Event Streams"]
        PG[("PostgreSQL 16 — 4 Isolated Schemas\nauth_svc • content_svc + outbox\nassess_svc + outbox/consumed • rec_ai_svc + consumed")]
        RD[("Redis 7\nKG & Feature Cache • Active Model Sync • JTI\nStreams: competency_events & domain_events")]
        RLCore["Shared RL Kernel & Checkpoints\nrl/src/plumora_rl/domain + gnn_ppo_v5_base.zip"]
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

- **PostgreSQL 16 (4 Schema cô lập):** `auth_svc`, `content_svc` (có `outbox_events` riêng), `assess_svc` (có `outbox_events` & `consumed_events` riêng), `rec_ai_svc` (có `consumed_events` riêng); kiểm tra cô lập thực tế qua `pg_catalog`, quét Outbox bằng `FOR UPDATE SKIP LOCKED` chống phát trùng đa worker.
- **Redis 7:** Kết nối tập trung qua `RedisConnectionProvider`, hỗ trợ Time-Aware Feature Cache (`plumora:raw_comp_state:*` xóa tức thời khi cập nhật năng lực), đồng bộ epoch cache đa worker (`plumora:kg:epoch`), đồng bộ con trỏ Active Model (`plumora:model_registry:active`), thu hồi JWT (`jti`) và 2 luồng `Redis Streams` (`plumora:competency_events`, `plumora:stream:domain_events` với `consumer_name = {hostname}-{pid}`).
- **Kiến trúc Modular Monorepo triển khai cô lập 4 Runtime Services (`v5.0`):** Mã nguồn Backend tổ chức theo Clean Architecture (`alembic/` `0001`–`0002`, `app/core/`, `app/shared/`, `app/db/`, `app/middleware/`, `app/dependencies/`, `app/modules/{auth,content,assessment,recommendation}` kiểm soát tự động bằng 17 Architecture Fitness Tests), đóng gói thống nhất cho Local/CI và triển khai cô lập ở tầng Runtime thành **4 dịch vụ độc lập + API Gateway (`:8000`, `X-Request-ID`, Redis Sliding-Window Rate Limit) + `db-migrate-seed` (`alembic upgrade head`) + non-root Nginx Frontend (`:3000`) + PostgreSQL 16 (4 Schema & 4 DB Role cô lập) + Redis 7** kèm persistent volume `plumora_rl_candidates`. (`backend/app/main.py` chỉ giữ làm in-process harness cho `pytest`; thư mục `k8s/` là *Experimental Production Blueprint* đồng bộ `v5.0`).

---

## 4. Khởi chạy Bằng Docker Compose

Yêu cầu: đã cài **Docker** và **Docker Compose**.

```bash
# Khởi dựng thống nhất cụm 4 Microservices + API Gateway + PostgreSQL + Redis + Frontend
docker compose up -d --build

# Kiểm tra trạng thái container (toàn bộ dịch vụ hiển thị Up / healthy)
docker compose ps
```

- **Web Client (Học viên):** [http://localhost:3000/login](http://localhost:3000/login) (hoặc đăng ký mới tại `/register`)
- **Back-Office Console (Giảng viên & Admin):** [http://localhost:3000/backoffice/login](http://localhost:3000/backoffice/login)
- **Tài liệu API Swagger:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Health Check:**
  ```bash
  curl -s http://localhost:3000/api/v1/health
  ```
- **Chấm tự luận LLM ngoài (Tùy chọn):** Sao chép `.env.example` sang `.env` và điền `PLUMORA_LLM_API_KEY` (hỗ trợ chuẩn OpenAI-compatible như Google AI Studio `gemini-3.8-flash`, timeout mặc định `PLUMORA_LLM_TIMEOUT_S=8.0`); nếu để trống key, `CircuitBreakerRubricService` tự động dùng `DeterministicRubricGrader` offline.

---

## 5. Tài khoản Seeded cho Môi trường Dev / Kiểm thử

Giao diện đăng nhập đã loại bỏ toàn bộ nút điền nhanh demo. Để kiểm thử cục bộ trên dữ liệu seed sẵn trong PostgreSQL, có thể đăng nhập thủ công với mật khẩu dev chung `PlumoraDemo#2026`:

| Vai trò | Cổng truy cập | Tên đăng nhập | Mục đích |
| :--- | :--- | :--- | :--- |
| **Học viên** | `/login` | `learner_new` | Học viên mới (`0/12` Backend) |
| **Học viên** | `/login` | `learner_foundation` | Đã hoàn thành nền tảng (`4/12` Backend) |
| **Học viên** | `/login` | `learner_api_stage` | Học viên nâng cao (`7/12` Backend) |
| **Chuyên gia** | `/backoffice/login` | `expert_demo` | Content Studio (DAG, Playbook, 5-Depth CRUD, Code Sandbox) & Cohort Analytics |
| **Quản trị** | `/backoffice/login` | `admin_demo` | Toàn quyền Trung tâm AI Khuyến nghị, Quản lý Học liệu (CMS), Phân tích Lớp học, Tài khoản/RBAC & Pilot Study |

---

## 6. Kết quả Đánh giá Mô hình `GNN-PPO v5.0` (Trong Mô phỏng — Zero-Leakage)

Checkpoint cơ sở `rl/artifacts/gnn_ppo_v5_base.zip` (`selected_seed = 202`, `SHA-256 = 54fbd6f087106c5586be08f626ad759122e0a03b0c76e2a934270a56370b8377`, **12 đặc trưng/nút**) được huấn luyện bằng **CleanRL Maskable PPO** (`120,000` steps/seed trên 3 seeds `101, 202, 303`), chọn checkpoint thuần túy trên `TRAIN_DOMAINS` (`val_seed = 999`, tuyệt đối không rò rỉ tập Zero-Shot), và đánh giá trên **500 episodes** (`eval_seed = 2026`, `dt = 0.25d`, `Critic Explained Variance R² = 0.9572`):

| Chính sách (500 episodes) | In-Domain Mean (Median) | In-Domain Invalid | Zero-Shot Mean (Median) | Zero-Shot Invalid |
| :--- | :---: | :---: | :---: | :---: |
| `heuristic_b3` (Strong Pedagogical) | `61.11` (`63.53`) | `2.25%` | `62.49` (`63.82`) | `2.91%` |
| `dqn_mlp_masked` | `37.23` (`33.35`) | `0.00%` | `31.79` (`30.91`) | `0.00%` |
| `ppo_mlp_masked` | `32.98` (`30.47`) | `0.00%` | `31.15` (`30.65`) | `0.00%` |
| `gnn_ppo_unmasked` (3-layer GNN) | **`64.96`** (`70.64`) | **`0.39%`** (`0%` prereq) | **`70.04`** (`69.92`) | **`0.57%`** (`0%` prereq) |
| **`gnn_ppo_masked` (3-layer GNN, v5.0)** | **`65.25`** (**`70.45`**) | **`0.00%`** | **`71.06`** (**`75.68`**) | **`0.00%`** |

> Kết quả trên được đo trong bộ mô phỏng đa cụm SE (`rl/src/plumora_rl/multidomain_sim.py`), không đồng nhất với hiệu quả học tập trên người thật. Chi tiết xem tại [RL_EXPERIMENTAL_REPORT.md](docs/defense/RL_EXPERIMENTAL_REPORT.md).

---

## 7. Kiểm tra Chất lượng Tự động & Tài liệu

```bash
# Chạy toàn bộ 7 cổng CI trực tiếp trên cụm Docker 4 Microservices + API Gateway sống
./scripts/ci_check.sh
```

- **Bộ kiểm thử hiện có:** `17` RL tests (parity PyTorch $\leftrightarrow$ NumPy `<= 1e-5`, zero-Torch import & `unmasked invalid < 5%`), `133` Backend tests (gồm `17` Architectural Fitness Functions, `<= 550` LOC/file, Alembic `0001`–`0002`, 4-schema isolation & Safe Online RL), `57` Frontend Vitest unit tests (`15` files) + `1` Live Fullstack Integration test (`58` tổng), Ruff SAST (`S`) + `npm audit`, cùng Real Chromium E2E trên cụm 4 Runtime Services sống.
- **Tài liệu dự án:** [Intent](docs/intent.md) | [Spec](docs/spec.md) | [Design](docs/design.md) | [UI Design System](docs/ui-design-system.md) | [Decisions](docs/decisions.md) | [Back-Office Overhaul Plan](docs/BACKOFFICE_OVERHAUL_PLAN.md) | [Learner Flow Overhaul Plan](docs/LEARNER_FLOW_OVERHAUL_PLAN.md) | [RL Plan](docs/research/RL_PLAN.md) | [RL Experimental Report](docs/defense/RL_EXPERIMENTAL_REPORT.md) | [Demo Runbook](docs/defense/DEMO_RUNBOOK.md) | [Manual Testing Script](docs/verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | [Archive v1](docs/archive/v1/)
