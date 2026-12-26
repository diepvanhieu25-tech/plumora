<p align="center">
  <img src="docs/assets/plumora-banner.png" alt="Plumora — Nền tảng Quản lý và Khuyến nghị Lộ trình Học Cá nhân hóa" width="100%" />
</p>

# Plumora

**Hệ thống Quản lý và Khuyến nghị Lộ trình Học Cá nhân hóa Đa lĩnh vực bằng Học Tăng cường Đồ thị (`GNN-PPO v6.1`)**<br/>
*Adaptive Personalized Learning Path Platform — Inspired by the Plumule*

<p align="left">
  <a href="README.md">English</a> | <strong>Tiếng Việt</strong>
</p>

[![CI](https://img.shields.io/badge/CI-7%2F7%20Gates%20Passing-15803D?style=flat-square&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
[![RL Engine](https://img.shields.io/badge/RL-GNN--PPO%20v6.1%20(14--dim)-0F766E?style=flat-square)](docs/defense/RL_EXPERIMENTAL_REPORT.md)
[![Python](https://img.shields.io/badge/Python-3.12-3B82F6?style=flat-square&logo=python&logoColor=white)](backend/pyproject.toml)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](frontend/package.json)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20(4%20Schemas)-4169E1?style=flat-square&logo=postgresql&logoColor=white)](docker-compose.yml)
[![Redis](https://img.shields.io/badge/Redis-7%20Streams-DC382D?style=flat-square&logo=redis&logoColor=white)](docker-compose.yml)

---

**Điều hướng nhanh:** [Điểm nhấn v11.9](#điểm-nhấn-hệ-thống) · [Giao diện Thực tế](#trải-nghiệm-giao-diện-thực-tế) · [Luồng Nghiệp vụ](#luồng-nghiệp-vụ-tuần-tự-thực-tế) · [Kiến trúc Hệ thống](#kiến-trúc-hệ-thống-system-design) · [Kết quả RL v6.1](#kết-quả-đánh-giá-mô-hình-gnn-ppo-v61-trong-mô-phỏng) · [Khởi chạy Docker](#khởi-chạy-bằng-docker-compose) · [Kiểm thử & Tài liệu](#kiểm-tra-chất-lượng-tự-động--tài-liệu)

---

## Điểm nhấn Hệ thống

Tên gọi **Plumora** bắt nguồn từ *Plumule* (chồi cây non) — biểu tượng của lộ trình học tập vững chắc từ gốc đến ngọn. Hệ thống mô hình hóa năng lực Kỹ sư Phần mềm trên **Đồ thị Có hướng Không chu trình (DAG)** có khóa tiên quyết chặt chẽ (`INV-SEQ-01..05`), kết hợp chính sách `GNN-PPO v6.1` không phụ thuộc PyTorch và phòng Lab thực hành cô lập.

| Trụ cột | Năng lực Thực tế của `Plumora v11.9` |
| :--- | :--- |
| **Đồ thị Tri thức SE 5 Cụm** | Quản lý **33 khái niệm lõi** trải rộng trên **5 cụm chuyên ngành** (`backend`, `frontend`, `devops`, `data_engineering`, `testing_qa`) với **47 ánh xạ chủ đề–cụm** (4 tầng DAG), **6 Goal Blueprints** (gồm lộ trình tổng hợp `fresher-se-core` chế độ `se_adaptive`), và đồ thị giữ ngoài **10 nút** (`heldout_cloud_security_10`) để kiểm chứng *Zero-Shot Transfer*. |
| **Học liệu Thời đại AI & Phòng Lab Cô lập** | **33 Playbook Doanh nghiệp 5 khối** (kèm từ khóa tự học, nguồn tham khảo chính thống & **TOC ScrollSpy**), **33 sơ đồ kiến trúc SVG tương tác** (`ArchitectureMotionPlayer`), **275 câu hỏi đào sâu** (**110 trắc nghiệm cân bằng** `<= 35%` mỗi phương án + **165 tự luận chấm rubric**), và **33 Engineering Labs** (**15 `code_fix` + 10 `pr_review` + 8 `incident_triage`**) bằng Python/JS/SQL (`128MB` RAM, `<= 3000ms`), tách biệt **`Chạy thử`** chỉ đọc (`/code-sandbox/run`) với **`Nộp bài`**, lịch sử nộp bài (`/lab-history`) & `LabOutcomeView` nội tuyến. |
| **Động cơ Thích ứng `GNN-PPO v6.1` & Rào chắn Sư phạm** | Dùng chung lõi toán học Zero-Torch `plumora_rl` (`rl/src/plumora_rl/`) với **14 đặc trưng/nút**, chuẩn hóa đồ thị $\tilde{\mathbf{A}} = \mathbf{D}^{-1}\mathbf{A}$, **suy giảm trí nhớ *Ebbinghaus*** $R(t) = e^{-\Delta t/S}$, **ZPD Fatigue Safety Guardrail**, checkpoint `gnn_ppo_v6_1_base.zip` huấn luyện `3 seeds × 350,000` bước (**8/8 Hard Exit Gates**, **5/5 Sanity Checks Đạt**), đồng thời bảo toàn `gnn_ppo_v6_base.zip` để **1-Click Rollback**. |
| **Kiến trúc Microservices & Giao diện Hiện đại** | Monorepo mô-đun triển khai thành **4 Microservices FastAPI cô lập + API Gateway + `db-migrate-seed` (Alembic `0001`–`0008`) + Frontend React 19 Nginx non-root** (cùng bản **GCP Pilot** `docker-compose.prod.yml` tích hợp `caddy:2.8-alpine` auto-HTTPS, `9/9` container, Redis `128mb noeviction`), **4 Schema & 4 Role PostgreSQL 16 riêng biệt**, **Redis 7 Streams** kèm *Ghost-JWT Revocation* & **Redis-synced LLM Circuit Breaker**, **xác thực email thuần mã OTP 6 số** (HMAC-SHA256 muối `rec_id`, khóa Redis Lua 5 lần/15p, gửi lại đồng nhất chống dò tài khoản, tự mở khi login `403`) & Google/GitHub OAuth, **Public Showcase** Crisp Emerald (`#FFFFFF` + `#14532D`), **Learn Vibrant Emerald `#15803D` Bento** (**Onboarding 2 nhánh / Plumi 1 luồng**, **`/se-roadmap` 2 Pha** kèm chuyển tiếp Pha 1→2, **SE Hub Spotlight**, đồng bộ tức thì `se_adaptive` không cần F5, tự ôn Playbook tùy chọn, Two-Pod Rail căn giữa, **Plumi `520px`** Auto-Peek, **`QuickZpdFeedbackBar` 2 hàng**, `placement/skip`, **Dark Forest IDE `#0D1B17`**, footer Hoàn thành thống nhất), và **Back-Office `v11.9`** (lazy-load `BackOfficeAppShell` + `manualChunks`, `index-*.js` `908 kB`, URL-driven 2-Space CMS kèm **AI Copilot Staging 2 cột + Dual Sandbox Verification + `regenerate_pillar`** & Playbook Readiness Gate, **AI Center 4 tab** có **`Giám sát LLM` (`/llm`)**, **20** thẻ KPI **Forest/Emerald/Water/Earth**, Chuông duy nhất cảnh báo `llm_ops` & Đăng xuất xác nhận 1 bước ở chân Rail, badge tĩnh icon theo vai trò, `InfoTooltip` nhấn để mở, `BackOfficeFormModal` 3 tầng). |

---

## Trải nghiệm Giao diện Thực tế

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/01-learner-playbook-svg.png">
        <img src="docs/assets/showcase/01-learner-playbook-svg.png" alt="Sơ đồ Kiến trúc SVG Tương tác và Playbook Doanh nghiệp" width="100%" />
      </a>
      <p align="center"><sub><strong>Sơ đồ Kiến trúc SVG Tương tác, Playbook Doanh nghiệp &amp; TOC ScrollSpy</strong> — Nút SVG bấm chọn kèm mô phỏng luồng dữ liệu, mục lục sticky tiến độ đọc, 5 khối nội dung chuẩn và Quick Check chấm tại server.</sub></p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/02-learner-code-lab-ide.png">
        <img src="docs/assets/showcase/02-learner-code-lab-ide.png" alt="Không gian Engineering Lab Split-Pane IDE" width="100%" />
      </a>
      <p align="center"><sub><strong>Split-Pane Engineering Lab IDE (<code>INV-SEQ-05</code>)</strong> — Trình soạn thảo Dark Forest IDE (<code>#0D1B17</code>) khóa theo viewport, tách nút <code>Chạy thử</code> / <code>Nộp bài</code>, tab lịch sử nộp bài và cổng khóa Tầng 5.</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/03-backoffice-ai-center.png">
        <img src="docs/assets/showcase/03-backoffice-ai-center.png" alt="Trung tâm AI Khuyến nghị Back-Office v11.7" width="100%" />
      </a>
      <p align="center"><sub><strong>Trung tâm AI Khuyến nghị (<code>/observability</code>)</strong> — 4 thẻ KPI gọn chuẩn Forest/Emerald/Water/Earth, giám sát trực tiếp <code>gnn_ppo_v6_1_base</code>, biểu đồ Donut phân bổ chế độ học, Top Chủ đề &amp; thanh Rail tinh gọn.</sub></p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/assets/showcase/04-backoffice-cms-dag.png">
        <img src="docs/assets/showcase/04-backoffice-cms-dag.png" alt="Studio Quản lý Học liệu 2 Không gian Back-Office" width="100%" />
      </a>
      <p align="center"><sub><strong>Studio Học liệu 2 Không gian (<code>/backoffice/studio/domains/backend</code>)</strong> — Quản lý DAG 4 tầng đồng bộ URL, toolbar 1 hàng kèm <code>InfoTooltip</code>, đồng bộ chủ đề dùng chung đa cụm &amp; Concept Focus Studio.</sub></p>
    </td>
  </tr>
</table>

---

## Luồng Nghiệp vụ Tuần tự Thực tế

### 1. Hành trình Học viên & Bất biến Tuần tự (`INV-SEQ-01..05`)

- **Định vị không cho phép nhảy cóc hiểu sâu:** Kết quả *Adaptive Placement* bị giới hạn tối đa **`<= 50%`** (`placement_cleared = True` mở khóa nút con trên DAG nhưng vẫn giữ bắt buộc bước `Deep_Probe`).
- **Cổng Mở khóa Lab & Mastery `100%`:** Để mở khóa nộp bài Engineering Lab và thăng lên `1.00 Mastery`, học viên bắt buộc đạt **`depth_level_norm >= 0.75` VÀ `highest_verified_tier >= 5`**.
- **Đào sâu 5 Tầng 3 Lượt Cộng dồn & Can thiệp Sư phạm:** Cộng dồn các tiêu chí đã đạt giữa tối đa 3 lượt ở Tầng 3–5, mở gợi ý Socratic 3 cấp và xuất thẻ *Remediation* chỉ rõ mục Playbook/bài tiên quyết yếu khi chạm trần tầng.

```mermaid
flowchart TD
    Start(["Public Showcase / /login / /register (OTP 6 số) / OAuth"]) --> Discover["Bước 1: Onboarding 2 Nhánh (/onboarding/discover)\nChọn thẳng 1/6 Blueprint hoặc Plumi 4 câu (+5 câu nhanh)"]
    Discover --> Hub["Trung tâm Chuyên ngành (/domains) — SE Spotlight & Modal tuần tự"]

    Hub -->|"Định vị Core Spine (trần <= 50%) hoặc Skip"| Place["Định vị Đầu vào (/domains/:domain/placement)"]
    Place -->|"placement_cleared mở nút con; vẫn phải làm Deep_Probe"| Roadmap

    Hub -->|"Bắt đầu từ Tầng 1"| Roadmap["/se-roadmap (2 Pha) hoặc /domains/:domain/roadmap\nGNN-PPO v6.1 + Plumi 520px"]
    Roadmap -->|"Chặng 1: Learn_New"| Playbook["Playbook 5 Khối + Sơ đồ SVG + Quick Check Server"]
    Playbook -->|"INV-SEQ-01 (>= 80%): Surface 25%"| DepthProbe

    Roadmap -->|"Chặng 2: Deep_Probe"| DepthProbe["5-Depth Focus Studio (3 Lượt Cộng dồn Rubric + AI Tutor)"]
    DepthProbe -->|"Depth >= 75% VÀ Đạt Tầng 5"| CodeSandbox

    Roadmap -->|"Chặng 3: Code_Practice"| CodeSandbox["Split-Pane Engineering Lab (15 code_fix / 10 pr_review / 8 incident_triage)"]
    CodeSandbox -->|"Chạy thử chỉ đọc -> Nộp bài (100%) -> LabOutcomeView nội tuyến"| Roadmap

    Roadmap -->|"Chặng 4: Quên sâu R < 45% hoặc Ôn chủ động 45–85%"| Review["Trạm Ôn tập Ebbinghaus 1 Bước"]
    Review -->|"Khôi phục R = 100% & Tăng Độ bền S"| Roadmap
```

### 2. Vận hành Back-Office (`Expert` & `Admin`)

```mermaid
flowchart LR
    Login(["/backoffice/login (Phân quyền RBAC chặt chẽ)"]) --> CMS
    Login --> Cohort
    Login --> AICenter
    Login --> Gov
    Login --> Notif

    subgraph CMS["Studio Học liệu 2 Không gian — Expert & Admin"]
        S1["Domain Workspace (/backoffice/studio/domains/:domain)\nBản đồ DAG • Kiểm duyệt Readiness • Khuôn mẫu Mục tiêu"] --> S2["Concept Focus Studio (URL-Driven)\nPlaybook • SVG DSL • Đề 5 Tầng • Code Lab • AI Copilot"]
    end

    subgraph Cohort["Phân tích Lớp học (Cohort) — Expert & Admin"]
        C1["/backoffice/cohort\nBiểu đồ 4 bậc Việt hóa • Bảng ưu tiên cải thiện"]
    end

    subgraph AICenter["Trung tâm AI Khuyến nghị — Admin Only"]
        M1["/backoffice/mlops/observability (mặc định)\nHiệu quả AI • Online RL (/online-rl) • Registry + 5/5 (/model-registry) • Giám sát LLM (/llm)"]
    end

    subgraph Gov["Tài khoản, RBAC & Pilot Study — Admin Only"]
        G1["/backoffice/admin/users • /backoffice/admin/pilot\nGhost-JWT Revocation • Xuất dữ liệu Pilot (CSV/JSON)"]
    end

    subgraph Notif["Trung tâm Thông báo (Chuông trên Rail) — Expert & Admin"]
        N1["Popover Chuông Rail & /backoffice/notifications\nCảnh báo lưu DB & Deep-link theo tab"]
    end
```

---

## Kiến trúc Hệ thống (System Design)

Chi tiết thiết kế tại [docs/design.md](docs/design.md). Hệ thống triển khai theo **Hexagonal Ports & Adapters** (`ContentCatalogPort`, `CompetencyReaderPort`), **3-Phase `SqlAlchemyUnitOfWork`** (tách Sandbox/LLM I/O khỏi transaction lock DB), **Shared `RedisConnectionProvider`** và **Shared Zero-Torch RL Kernel**:

```mermaid
flowchart TB
    User(["Người dùng: Học viên / Chuyên gia / Quản trị"]) -->|"HTTP :3000"| Nginx["Nginx Non-Root Edge + CSP + Chặn /api/v2/internal/"]

    subgraph Frontend_SPA["React 19 + TypeScript + Vite 6 + Tailwind v4 @theme"]
        PUB["Public Showcase: /, /how-it-works, /curriculum, /about"]
        WC["Web Client (Vibrant Emerald Bento): /login, /register, /domains/*"]
        BO["Back-Office (Slim Brand Rail): /backoffice/*"]
    end

    Nginx -->|"Static SPA + Proxy /api"| GW["API Gateway :8000 (Rate Limit + X-Request-ID)"]

    subgraph Services_Layer["4 Bounded Contexts — Hexagonal Ports & Adapters"]
        S1["user-auth-service :8001\nArgon2id • OAuth • JWT jti + Ghost-JWT Redis Revocation"]
        S2["content-kg-service :8002\n33 Concepts / 5 SE Clusters • Kahn DAG • CMS 2 Không gian"]
        S3["assessment-grader-service :8003\nPlacement • 5-Depth SM • Sandbox Cô lập (Run/Submit)"]
        S4["recommendation-ai-service :8004\nShared plumora_rl Kernel • Online RL • Rollback Registry"]
    end

    GW --> S1
    GW --> S2
    GW --> S3
    GW --> S4

    subgraph Data_and_Event_Bus["Lưu trữ Cô lập, Redis Streams & RL Artifacts"]
        PG[("PostgreSQL 16 (Alembic 0001–0008)\n4 Schema & 4 DB Role Cô lập\nauth_svc • content_svc • assess_svc • rec_ai_svc")]
        RD[("Redis 7\nFeature Cache • KG Epoch • Active Model Sync\nGhost-JWT • Streams (competency_events & domain_events)")]
        RLCore["Zero-Torch RL Kernel & Signed Checkpoints\nrl/src/plumora_rl/domain + gnn_ppo_v6_1_base.zip"]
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

- **PostgreSQL 16 (4 Schema & Role cô lập):** `auth_svc`, `content_svc` (kèm `outbox_events`), `assess_svc` (`outbox_events` & `consumed_events`), `rec_ai_svc` (`consumed_events`), kiểm chứng cô lập bằng `pg_catalog` và nâng cấp schema qua `Alembic` `0001`–`0008` (`0008_v11_9_llm_observability`).
- **Redis 7 Event Bus & Cache Bảo mật:** Xóa cache đặc trưng tức thì (`plumora:raw_comp_state:*`), đồng bộ epoch KG đa worker, đồng bộ con trỏ Active Model, thu hồi `jti` và Ghost-JWT theo `user_id` (`plumora:revoked_user:{id}`), cùng 2 luồng `Redis Streams` phục hồi lỗi qua `XAUTOCLAIM`.
- **Toàn vẹn Artifact RL:** Tập trung kiểm tra SHA-256 và path containment tại [backend/app/shared/rl_checkpoint.py](backend/app/shared/rl_checkpoint.py), gắn volume bền vững `plumora_rl_candidates` và Safe Micro-batch Online RL (`KL <= 0.02`, **1-Click Rollback**).

---

## Kết quả Đánh giá Mô hình `GNN-PPO v6.1` (Trong Mô phỏng)

Checkpoint [rl/artifacts/gnn_ppo_v6_1_base.zip](rl/artifacts/gnn_ppo_v6_1_base.zip) (`selected_seed = 303`, `SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`, **14 đặc trưng/nút**) được huấn luyện bằng **CleanRL Maskable PPO** (`3 seeds × 350,000` bước qua seeds `101, 202, 303`, chọn mô hình trên `val_seed = 999` của tập train và không rò rỉ tập Zero-Shot), vượt qua **8/8 Hard Exit Gates**, **5/5 Sanity Checks Sư phạm** và khớp số học PyTorch↔NumPy (`<= 7.63e-6 <= 1e-5`). Đánh giá trên **500 episodes mỗi kịch bản** (`eval_seed = 2026`):

| Chính sách (500 episodes / kịch bản) | Kịch bản A: SE Adaptive (`33` bài) Hoàn thành / Reward / Bỏ học | Kịch bản B: 5 Cụm Chuyên biệt Hoàn thành / Reward / Bỏ học | Kịch bản C: Zero-Shot (`heldout_cloud_security_10`) Hoàn thành / Reward / Bỏ học | Vi phạm Mask |
| :--- | :---: | :---: | :---: | :---: |
| `heuristic_b3` (Strong Pedagogical) | `47.4%` / `73.06` / `50.4%` | `60.6%` / `41.78` / `36.4%` | `63.2%` / `42.21` / `34.8%` | `0.00%` |
| `dqn_mlp_masked` | `0.0%` / `-9.59` / `0.0%` | `89.2%` / `54.81` / `0.4%` | `96.4%` / `53.15` / `0.6%` | `0.00%` |
| `ppo_mlp_masked` | `0.0%` / `-2.93` / `0.0%` | `82.6%` / `50.79` / `0.0%` | `84.8%` / `43.51` / `0.0%` | `0.00%` |
| `gnn_ppo_unmasked` (3-layer GNN) | `93.6%` / `122.73` / `0.0%` | `96.8%` / `64.86` / `0.0%` | `99.0%` / `64.04` / `0.4%` | `0.00%` |
| **`gnn_ppo_masked` (`v6.1`, Seed `303`)** | **`97.0%` / `123.06` / `0.0%`** | **`97.0%` / `65.00` / `0.0%`** | **`99.6%` / `64.45` / `0.0%`** | **`0.00%`** |

- **Độ ổn định 3 Seeds:** Chỉ số Critic Explained Variance $R^2$ trên 3 seeds `[101, 202, 303]` lần lượt đạt **`[0.9582, 0.9654, 0.9738]`** với `0` lỗi NaN/Inf và không kích hoạt dừng sớm.

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig1_4way_reward_and_completion.svg" alt="So sánh Tỷ lệ Hoàn thành và Reward 4 Chính sách" width="100%" />
      <p align="center"><sub><strong>Hình 1</strong> — Đối sánh 4 nhóm chính sách trên miền đã biết &amp; Zero-Shot.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig5_training_learning_curve_3seeds.svg" alt="Đường cong Huấn luyện GNN-PPO 3 Seeds" width="100%" />
      <p align="center"><sub><strong>Hình 5</strong> — Đường cong huấn luyện GNN-PPO trên 3 seeds (<code>3 × 350k</code> steps).</sub></p>
    </td>
  </tr>
</table>

<details>
<summary><strong>Biểu đồ Bổ sung (Tỷ lệ Vi phạm Unmasked &amp; Độ trễ Gateway 20-VU)</strong></summary>

<br/>

<table width="100%">
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig2_unmasked_violation_rate.svg" alt="Tỷ lệ Hành động Sai khi Gỡ Mask" width="100%" />
      <p align="center"><sub><strong>Hình 2</strong> — Tỷ lệ chọn hành động không hợp lệ khi không có Action Mask.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/charts/fig4_microservices_20vu_latency.svg" alt="Độ trễ Cụm Microservices dưới Tải 20-VU" width="100%" />
      <p align="center"><sub><strong>Hình 4</strong> — Độ trễ cụm 4 Microservices sống dưới tải 20-VU.</sub></p>
    </td>
  </tr>
</table>

</details>

> **Lưu ý Phạm vi Khoa học:** Toàn bộ kết quả trên được đo trong môi trường mô phỏng sinh viên đa cụm SE ([rl/src/plumora_rl/multidomain_sim.py](rl/src/plumora_rl/multidomain_sim.py)) và khớp trực tiếp với `rl/artifacts/evaluation_v6_1_report.json` cùng `rl/artifacts/training_history_v6_1.json`. Kết quả mô phỏng không thay thế kiểm chứng thực nghiệm hiệu quả học tập trên người học thật. Xem chi tiết tại [RL_EXPERIMENTAL_REPORT.md](docs/defense/RL_EXPERIMENTAL_REPORT.md).

---

## Khởi chạy Bằng Docker Compose

**Yêu cầu:** Đã cài đặt **Docker** và **Docker Compose**.

```bash
# Khởi dựng toàn bộ cụm 4 Microservices + API Gateway + db-migrate-seed + PostgreSQL 16 + Redis 7 + Frontend Nginx
docker compose up -d --build

# Kiểm tra trạng thái container (toàn bộ 8 dịch vụ runtime hiển thị Up / healthy)
docker compose ps
```

- **Trang chủ Public & Cổng Học viên (`Web Client`):** [http://localhost:3000](http://localhost:3000) (`/login` hoặc `/register`)
- **Cổng Vận hành (`Back-Office Console`):** [http://localhost:3000/backoffice/login](http://localhost:3000/backoffice/login)
- **Tài liệu API Swagger:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Kiểm tra Health Check:** `curl -s http://localhost:3000/api/v1/health`

<details>
<summary><strong>Cấu trúc Thư mục, Biến Môi trường (.env) &amp; Tài khoản Seeded Môi trường Dev</strong></summary>

### Cấu trúc Monorepo
```text
plumora/
├── backend/       # Clean Architecture, Alembic (0001-0008), 4 microservices & seeder dữ liệu v11
├── frontend/      # React 19 + TypeScript + Vite 6 + Tailwind v4 SPA (Public, Learn, Back-Office)
├── rl/            # Zero-Torch plumora_rl kernel, GNN-PPO v6.1, 8 Hard Gates & artifacts
├── scripts/       # Script chạy CI 7 cổng, kiểm thử Chromium E2E & tạo biểu đồ SVG luận văn
├── k8s/           # Manifest Kubernetes ở mức Experimental Production Blueprint
└── docs/          # Intent, Spec, Design, UI System, Decisions (D-01..D-82), Báo cáo RL & Runbook
```

### Cấu hình Biến Môi trường (Chấm tự luận LLM & OAuth)
Sao chép `.env.example` sang `.env` khi cần tùy chỉnh cục bộ:
- **Chấm tự luận LLM ngoài & Copilot (Tùy chọn):** Điền `PLUMORA_LLM_API_KEY` (tương thích OpenAI, mặc định `gemini-3.8-flash` qua `SharedLlmGatewayAdapter`, kèm Deterministic Pre-Gate, cache Redis 24h, timeout Grader `15.0s` / Copilot `45.0s` và quota Redis dùng chung). Nếu bỏ trống key, hệ thống tự động dùng `DeterministicRubricGrader` offline.
- **Checkpoint RL mặc định:** `RL_CHECKPOINT_PATH=rl/artifacts/gnn_ppo_v6_1_base.zip` và `RL_MANIFEST_PATH=rl/artifacts/manifest_v6_1.json`.
- **Phân nhóm Cohort:** Mặc định `DEFAULT_LEARNER_COHORT=standard` (hỗ trợ `PILOT_INVITE_CODE` cho nhóm `pilot` và cô lập `qa_internal` đối với đăng ký Email & Google/GitHub OAuth).

### Tài khoản Seeded cho Môi trường Dev
Các tài khoản demo học viên và nút điền nhanh demo đã được gỡ bỏ hoàn toàn; học viên tự đăng ký qua `/register` hoặc OAuth. Chỉ giữ 2 tài khoản nội bộ trong môi trường dev với mật khẩu `PlumoraDemo#2026`:

| Vai trò | Cổng truy cập | Tên đăng nhập | Mục đích |
| :--- | :--- | :--- | :--- |
| **Chuyên gia** | `/backoffice/login` | `expert` | Studio 2 Không gian (DAG, Sơ đồ SVG DSL, Playbook, Đề 5 Tầng, Code Lab) & Cohort Analytics |
| **Quản trị** | `/backoffice/login` | `admin` | Trung tâm AI (`v6.1`, Sanity Checks, Online RL, Rollback), Tài khoản/RBAC, Pilot Study & CMS |

</details>

---

## Kiểm tra Chất lượng Tự động & Tài liệu

```bash
# Chạy toàn bộ 7 cổng CI trực tiếp trên cụm Docker 4 Microservices + API Gateway đang chạy
./scripts/ci_check.sh
```

- **Bộ kiểm thử tự động hiện có (`Plumora v11.9` — `main` `c780157`, PR `#18`–`#22`):**
  - **Kiểm tra Tĩnh & Bảo mật:** `ruff` (`0` lỗi), `eslint` (`0` lỗi/cảnh báo), `npm audit` (`0` lỗ hổng), `mypy` (`215` file Backend + `26` file RL sạch lỗi), `tsc --noEmit` (`0` lỗi).
  - **Bộ Test Chức năng & Kiến trúc:** **`300` Backend pytest** (`69` tệp: kiến trúc clean layer, giới hạn `<= 550` LOC/file, cô lập 4 schema, guard bảo mật, OTP, pre-gate, readiness, copilot, LLM observability & ổn định hóa `v11.0`–`v11.9`, RL parity, Safe Online RL), **`30` RL pytest** (`7` tệp: parity PyTorch↔NumPy `<= 1e-5`, zero-Torch check, masked PPO gradient parity, 5 sanity checks), **`267` Frontend Vitest unit tests** (`52` tệp) + **`1` Live Fullstack Integration test**, **Real Chromium E2E (`audit_p3_slice1.cjs` + Negative-Control probe + audit trực quan `1280px`/`390px`)**, Edge Security (`403`/`400`/`404`) và xác thực Kubernetes YAML.

<details>
<summary><strong>Danh mục Tài liệu Dự án Đầy đủ (docs/)</strong></summary>

| Tài liệu | Phạm vi & Vai trò |
| :--- | :--- |
| [docs/README.md](docs/README.md) | Bản đồ tài liệu chuẩn hệ thống (`v11.9`) |
| [docs/intent.md](docs/intent.md) | Mục tiêu sản phẩm, ranh giới kiến trúc & KPI (`v11.9`) |
| [docs/spec.md](docs/spec.md) | Tiêu chí hành vi, bất biến tuần tự & hợp đồng `AC-V11`–`AC-V11.9` |
| [docs/design.md](docs/design.md) | Kiến trúc Hexagonal, ERD 4 Schema (Alembic `0001`–`0008`), GCP Pilot & Redis Streams |
| [docs/ui-design-system.md](docs/ui-design-system.md) | Hệ thống token giao diện (`v11.9.0`), Vibrant Emerald Bento, Dark Forest IDE & Back-Office KPI |
| [docs/decisions.md](docs/decisions.md) | Bảng quyết định đang hiệu lực (`Plumora v11.9`, `D-01`–`D-82`) & phê duyệt Gate |
| [docs/research/RL_PLAN.md](docs/research/RL_PLAN.md) | Thiết kế `MultiDomainStudentSimulatorEnv` 14 chiều, `GNN-PPO v6.1` & Online RL |
| [docs/defense/RL_EXPERIMENTAL_REPORT.md](docs/defense/RL_EXPERIMENTAL_REPORT.md) | Báo cáo thực nghiệm 3 seeds, 8 Hard Gates, ablation & Zero-Shot |
| [docs/defense/DEMO_RUNBOOK.md](docs/defense/DEMO_RUNBOOK.md) | Kịch bản trình diễn & bảo vệ đồ án (GCP Pilot + Docker local dự phòng) |
| [docs/engineering/PRODUCTION_RUNBOOK_GCP.md](docs/engineering/PRODUCTION_RUNBOOK_GCP.md) | Thông số thực tế GCP Pilot, lịch `STOP/START`, cập nhật code & xử lý sự cố |
| [docs/verification/MANUAL_SYSTEM_TESTING_SCRIPT.md](docs/verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Kịch bản kiểm thử thủ công theo vai trò |

</details>
