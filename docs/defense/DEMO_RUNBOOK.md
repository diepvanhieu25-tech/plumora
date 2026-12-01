# Kịch bản Trình diễn & Bảo vệ Đồ án Plumora (`v5.0`)

**Thời lượng mục tiêu:** `12–15 phút` | **Môi trường:** Cụm Docker Compose sống (`8/8` container `healthy`) tại [http://localhost:3000](http://localhost:3000).

---

## 0. Chuẩn bị Trước Giờ Bảo vệ (2 phút)

```bash
docker compose up -d --build --remove-orphans --wait
docker compose ps
curl -s http://localhost:3000/api/v1/health
```

- Xác nhận `8/8` container `healthy` (`frontend`, `api-gateway`, `user-auth-service`, `content-kg-service`, `assessment-grader-service`, `recommendation-ai-service`, `postgres`, `redis`).
- Tài khoản mẫu dev (mật khẩu chung `PlumoraDemo#2026`, nhập thủ công — không có nút demo trên UI):
  - **Học viên mới:** `learner_new` (hoặc đăng ký tài khoản mới trực tiếp tại `/register`)
  - **Giảng viên / Chuyên gia:** `expert_demo` (cổng `/backoffice/login`)
  - **Quản trị viên:** `admin_demo` (cổng `/backoffice/login`)

---

## 1. Public Showcase — Giới thiệu Tổng quan (`PUB-01`..`PUB-04`, 2 phút)

1. Mở [http://localhost:3000/](http://localhost:3000/) (`PUB-01`): giới thiệu kiến trúc học thích ứng **Plumora v5.0** và đồ thị tương tác mini `GNN-PPO`.
2. Nhấn **Cách hoạt động** (`/how-it-works`, `PUB-02`): chỉ rõ **12 đặc trưng nút**, **Soft Priority Guardrail**, **Ebbinghaus $R(t) = e^{-\Delta t/S}$** và chuỗi tuần tự `Playbook → 5-Depth Probing → Engineering Lab`.
3. Nhấn **Chương trình học** (`/curriculum`, `PUB-03`): chuyển qua các cụm SE (`Backend`, `Frontend`, `DevOps`, `Data Engineering`, `Testing & QA`) hiển thị **33 khái niệm**.
4. Nhấn **Về hệ thống** (`/about`, `PUB-04`): giới thiệu kiến trúc **4 Microservices + API Gateway + 4 PostgreSQL Schemas + Redis 7**.

---

## 2. Hành trình Học viên Cá nhân hóa (`Web Client`, 5 phút)

1. Đăng ký tài khoản mới tại `/register` (hoặc đăng nhập `learner_new` tại `/login`).
2. **Cold-Start Goal Wizard & Diagnostic (`/domains`):**
   - Chọn mục tiêu Kỹ sư Phần mềm (ví dụ: *Backend API Engineer*) để hệ thống đánh dấu tập đích `IS_GOAL_PATH` và hiển thị biểu đồ **SE Competency Radar**.
3. **Bản đồ Lộ trình & Gợi ý `GNN-PPO` (`/domains/backend/roadmap`):**
   - Quan sát đồ thị DAG tương tác (`RoadmapDagCanvas`), nút gợi ý bước tiếp theo kèm lý do sư phạm và **3 bước dự phóng (`planned_next_steps`)**.
   - Bấm **Đánh giá độ vừa sức (`QuickZpdFeedbackBar`)** 1 chạm để ghi nhận tín hiệu ZPD.
4. **Chặng 1 — Playbook 5 phần & Sơ đồ Kiến trúc Động (`/concepts/net-internet/playbook`):**
   - Trình bày thanh mục lục 5 phần dính (`sticky TOC`), chạy **`ArchitectureMotionPlayer`** từng bước (kèm chế độ phóng toàn màn hình), mở thẻ phản tư cuối bài và nhấn **Hoàn thành Playbook** (`depth = 0.25`).
5. **Chặng 2 — Đào sâu 5 Tầng (`5-Depth Probing`) & Socratic AI Tutor:**
   - Trả lời Tầng 1–2 (MCQ phản hồi tức thì), xem câu hỏi tình huống Tầng 3–5 chấm qua `SharedLlmGatewayAdapter` (hoặc fallback Deterministic Rubric offline) và gợi ý *Socratic AI Tutor* không lộ đáp án ở lần đầu.
   - Minh chứng bất biến **`INV-SEQ-02`**: trước khi đạt `depth >= 0.75`, nút vào **Engineering Lab / Code Sandbox** bị khóa chặt chống nhảy cóc.
6. **Chặng 3 — Engineering Lab / Code Sandbox Cô lập:**
   - Sau khi đạt `depth >= 0.75`, mở phòng Lab chạy thử code thực thi trong sandbox cô lập (`<= 3000ms`, giới hạn RAM `128MB`, kiểm tra cả public & hidden test cases) để đạt **`1.00 Mastery`**.

---

## 3. Cổng Chuyên gia Nội dung (`Back-Office Expert Studio`, 3 phút)

1. Mở tab mới tới `/backoffice/login`, đăng nhập `expert_demo`.
2. **Đồ thị & Quản trị Sẵn sàng (`/backoffice/studio/domains`):**
   - Xem **Readiness Matrix** kiểm soát trạng thái `draft / published` (cổng `422 DOMAIN_NOT_READY` chặn xuất bản miền chưa đủ học liệu).
   - Mở **Goal Blueprints**, **Diagram DSL Editor** (chỉnh sửa sơ đồ kiến trúc động), **AI Authoring Copilot** (sinh bản nháp có kiểm duyệt *Human-in-the-Loop*), và chạy **Shadow Topology Check** (20–50 episodes mô phỏng trực tiếp bằng `gnn_ppo_v5_base` đã xác thực SHA-256).
3. **Ngân hàng 5 Tầng & Code Sandbox (`/backoffice/studio/questions`, `/backoffice/studio/code-challenges`):**
   - Trình diễn **Dry-Run Rubric** & **Dry-Run Dual Sandbox** không ghi DB.
4. **Cohort Analytics (`/backoffice/cohort`):**
   - Xem heatmap điểm nghẽn (*failure hotspots*) và tỷ lệ lưu giữ trí nhớ $R(t)$ theo lớp học viên.

---

## 4. Cổng Quản trị MLOps, An toàn RL & Pilot Study (`Admin Console`, 4 phút)

1. Đăng xuất `expert_demo`, đăng nhập `admin_demo` tại `/backoffice/login`.
2. **Giám sát RL & Model Registry (`/backoffice/mlops/observability` & `/backoffice/mlops/model-registry`):**
   - Hiển thị mô hình đang hoạt động **`gnn_ppo_v5_base`** (`SHA-256: 54fbd6f0...`, `selected_seed = 202`).
   - Trình bày **Biểu đồ Learning Curve 3 seeds** (`training_history.json`) với **`Critic R² = 0.9572`** và **Bảng Đối sánh 4 Cấp (500 episodes)** (`In-Domain: 65.25`, `Zero-Shot: 71.06`, `0.00%` vi phạm).
3. **Counterfactual Dual Inspector & 3 Behavioral Sanity Checks:**
   - Nhấn **Chạy 3 Behavioral Sanity Checks**: chứng minh trực tiếp **3/3 PASS** (*Quên +30 ngày: `0.0 -> 0.9657`*, *Đổi mục tiêu SE: `L1 = 1.0106`*, *Chặn đẩy Lab khi `depth < 0.75`: `p_illegal = 0.0`*).
   - Kéo thanh thời gian *What-If Clock* (`+14 ngày`) thấy phân phối xác suất dịch chuyển sang `Spaced_Review`.
4. **Safe Micro-batch Online RL & 1-Click Rollback:**
   - Xem **Training Data Quality Gate** (tách `graph_version`, `behavior_prob > 0`, `KL <= 0.02`) và cơ chế **1-Click Rollback** có xác thực SHA-256 & đồng bộ Redis tức thời (`~26ms`).
5. **Users/RBAC (`SCR-21`), Pilot Study (`SCR-22`) & System Health:**
   - Mở `/backoffice/admin/users` (quản lý vai trò + chống tự khóa admin), `/backoffice/admin/pilot` (thống kê thí điểm & xuất CSV/JSON trung hòa công thức CWE-1236) và `/backoffice/infra/system-health` (kiểm tra 4 Microservices, 4 PostgreSQL schemas, Outbox Relay & LLM Gateway Monitor).
