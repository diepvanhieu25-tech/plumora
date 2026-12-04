# Kịch bản Trình diễn & Bảo vệ Đồ án Plumora (`v5.0+` / `UI v8.0 Botanical Vitality`)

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

1. Mở [http://localhost:3000/](http://localhost:3000/) (`PUB-01`, giao diện `v8.0 Botanical Vitality`): trình bày hành trình kể chuyện *Chồi Cây Non*, nút CTA trực tiếp tới Web Learn và đường cong trí nhớ *Ebbinghaus* tương tác (`Recharts`).
2. Nhấn **Cách hoạt động** (`/how-it-works`, `PUB-02`): chỉ rõ **12 đặc trưng nút**, **Soft Priority Guardrail**, **Ebbinghaus $R(t) = e^{-\Delta t/S}$** và chuỗi tuần tự `Playbook → 5-Depth Probing → Engineering Lab`.
3. Nhấn **Chương trình học** (`/curriculum`, `PUB-03`): chuyển qua các cụm SE (`Backend`, `Frontend`, `DevOps`, `Data Engineering`, `Testing & QA`) hiển thị **33 khái niệm**.
4. Nhấn **Về hệ thống** (`/about`, `PUB-04`): giới thiệu kiến trúc **4 Microservices + API Gateway + 4 PostgreSQL Schemas + Redis 7**.

---

## 2. Hành trình Học viên Cá nhân hóa (`Web Client`, 5 phút)

1. Đăng ký tài khoản mới tại `/register` (hoặc đăng nhập `learner_new` tại `/login`).
2. **Onboarding Discovery, Single Active Goal & Khóa Diagnostic (`/onboarding/discover` & `/domains`):**
   - Khảo sát định hướng và làm Mini-Diagnostic tại `/onboarding/discover`; chọn **1 mục tiêu SE đang hoạt động duy nhất** (`ActiveMissionHero`, có xác nhận an toàn khi đổi qua `GoalChangeModal`).
   - Minh chứng chống làm lại để hack trạng thái: sau khi hoàn thành Diagnostic hoặc Placement, giao diện khóa lại sang chế độ **Hồ sơ năng lực** (`409` nếu gọi API lại).
3. **Bản đồ Lộ trình & Gợi ý `GNN-PPO` (`/domains/backend/roadmap`):**
   - Quan sát đồ thị DAG tương tác (`RoadmapDagCanvas`), nhãn `Thuộc mục tiêu`, nút gợi ý bước tiếp theo kèm lý do sư phạm và **3 bước dự phóng (`planned_next_steps`)**.
   - Bấm **Đánh giá độ vừa sức (`QuickZpdFeedbackBar`)** 1 chạm để ghi nhận tín hiệu ZPD.
4. **Chặng 1 — Playbook 5 phần, Sơ đồ Kiến trúc Động & Server Quick Check (`/concepts/net-internet/playbook`):**
   - Trình bày thanh mục lục 5 phần dính (`sticky TOC`), chạy **`ArchitectureMotionPlayer`** từng bước (kèm chế độ phóng toàn màn hình).
   - Mở `PlaybookQuickCheckPanel` ở cuối bài: học viên phải vượt qua bài kiểm tra nhanh chấm ở server (`>= 80%`, không lộ đáp án trước khi hoàn thành; trả `422 QUICK_CHECK_NOT_PASSED` + cooldown 20s nếu trượt) trước khi nâng `depth = 0.25`.
5. **Chặng 2 — Đào sâu 5 Tầng (`5-Depth Probing`) & Socratic AI Tutor:**
   - Trả lời Tầng 1–2 (MCQ phản hồi tức thì), xem câu hỏi tình huống Tầng 3–5 chấm qua `SharedLlmGatewayAdapter` (hoặc fallback Deterministic Rubric offline) và gợi ý *Socratic AI Tutor* không lộ đáp án ở lần đầu.
   - Minh chứng bất biến **`INV-SEQ-02`**: trước khi đạt `depth >= 0.75`, nút vào **Engineering Lab / Code Sandbox** bị khóa chặt chống nhảy cóc.
6. **Chặng 3 — Engineering Lab / Code Sandbox & An toàn Re-entry:**
   - Sau khi đạt `depth >= 0.75`, mở phòng Lab chạy thử code thực thi trong sandbox cô lập (`<= 3000ms`, giới hạn RAM `128MB`, kiểm tra cả public & hidden test cases) để đạt **`1.00 Mastery`** và xem `TopicCompletionCard` mở khóa bài kế tiếp.
   - Minh chứng **Re-entry Safety**: vào lại bài đã `Mastery 1.00` hiển thị `already_passed` + `last_passed_code` và nút *Làm lại từ đầu (Tự luyện)* mà không làm tụt điểm hay phát trùng reward RL.

---

## 3. Cổng Chuyên gia Nội dung (`Back-Office CMS 5 Tab` & `Cohort`, 3 phút)

1. Mở tab mới tới `/backoffice/login` (giao diện 2 cột `Deep Emerald-Pine`), đăng nhập `expert_demo`. Quan sát Sidebar Expert gọn **2 mục** (`Quản lý Học liệu (CMS)`, `Phân tích Lớp học`) cùng chuông **Alert Center** tự động quét kiểm duyệt trên Topbar.
2. **Quản lý Học liệu (CMS) (`/backoffice/studio/domains` — 5 tab hợp nhất):**
   - **Tab 1 (`Đồ thị & Bài giảng`):** Mở modal tạo Lĩnh vực / Chủ đề (`CreateDomainModal` / `CreateConceptModal`), chọn nút DAG mượt mà không nhấp nháy draft, dùng **AI Authoring Copilot** sinh bản nháp *Human-in-the-Loop*.
   - **Tab 2 (`Sơ đồ Động (DSL)`), Tab 3 (`Câu hỏi 5 Tầng`), Tab 4 (`Bài tập Code Lab`):** Trình diễn chỉnh sửa DSL và **Dry-Run Rubric** / **Dry-Run Dual Sandbox** không ghi DB.
   - **Tab 5 (`Kiểm duyệt & Blueprints`):** Xem bảng `ReadinessMatrixTable` (thiết kế **Floating Row-Card**, cổng `422 DOMAIN_NOT_READY` chặn xuất bản miền chưa đủ 5 trụ cột), **Goal Blueprints**, và chạy **Shadow Topology Check** (20–50 episodes mô phỏng trực tiếp bằng `gnn_ppo_v5_base` đã xác thực SHA-256).
3. **Phân tích Lớp học (`/backoffice/cohort`):**
   - Xem dải insight 3 chỉ số, chuyển đổi **Ma trận Nhiệt 4 bậc** / **Cần ôn & Điểm nghẽn** (*failure hotspots*) và bảng `CohortConceptMatrixTable` dạng Floating Row-Card có thanh tỷ trọng `S·A·D·M` và độ bền trí nhớ $R(t)$.

---

## 4. Cổng Quản trị AI, An toàn RL & Quản trị Hệ thống (`Admin Console`, 4 phút)

1. Đăng xuất `expert_demo`, đăng nhập `admin_demo` tại `/backoffice/login`. Sidebar Admin hiển thị **5 mục** gọn sạch (không còn mục *Hạ tầng / System Health* trong UI; kiểm tra sức khỏe cụm dùng `curl -s http://localhost:3000/api/v1/health` ở Bước 0).
2. **Trung tâm AI Khuyến nghị (`/backoffice/mlops/online-rl` — 3 tab hợp nhất):**
   - **Tab 1 (`Hiệu quả & Kiểm thử`):** Xem 4 KPI cốt lõi, Donut phân bổ chế độ học (`RlModeDonutChart`), Top khái niệm xếp hạng (`#1..#6`) và **Counterfactual Dual Inspector**: nhấn **Chạy 3 Behavioral Sanity Checks** (`3/3 PASS`: *Quên +30 ngày*, *Đổi mục tiêu SE*, *Chặn đẩy Lab khi `depth < 0.75`*) và kéo *What-If Clock* (`+14 ngày`).
   - **Tab 2 (`Cập nhật AI (Online RL)`):** Quan sát **Thanh đo ngưỡng ngang (`Ngưỡng 128`)**, **5 cột capsule chuyên ngành**, thanh tỷ trọng 4 chế độ học và điều kiện lọc đồng nhất `graph_version` + `KL <= 0.02`.
   - **Tab 3 (`Kiểm duyệt & Phiên bản`):** Xem `SafetyGateScorecard` (bảng đối chiếu Floating Row-Card), **Lollipop Độ lệch KL** (zoom tự động theo giá trị thực + nút chuyển **Hiệu quả vs Prod**) đặt cạnh đồng hồ **Cổng Kiểm định An toàn (`SemiGaugeChart`)**, **Learning Curve 3 seeds** (`Critic R² = 0.9572`), **Bảng Đối sánh 4 Cấp** và cơ chế **1-Click Rollback** có xác thực SHA-256 & đồng bộ Redis.
3. **Tài khoản & Phân quyền (`/backoffice/admin/users`):**
   - Trình diễn bảng Floating Row-Card với `<PillSelectMenu />` đổi vai trò / đoàn hệ nhanh và cơ chế chặn tự khóa chính tài khoản admin đang đăng nhập.
4. **Thực nghiệm Người dùng Pilot (`/backoffice/admin/pilot`):**
   - Trình diễn phổ cân bằng **ZPD Tri-Zone Spectrum** (`Quá dễ / Vừa sức (ZPD) / Quá khó`), bảng hồ sơ học viên Pilot có Mastery gradient bar, và xuất **CSV/JSON** đã trung hòa công thức (CWE-1236).
