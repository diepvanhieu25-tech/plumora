# Kịch bản Kiểm thử Hệ thống Thủ công (`Plumora v5.0+` / `UI v8.0`)

**Mục đích:** Xác minh toàn bộ luồng nghiệp vụ, bảo mật RBAC, bất biến sư phạm (`INV-SEQ-01..04`) và độ tin cậy MLOps trên cụm Docker Compose sống (`http://localhost:3000` & `http://localhost:8000`).

---

## Phần 1 — Kiểm tra Hạ tầng & Public Showcase (`PUB-01`..`PUB-04`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-01` | Chạy `docker compose ps` và `curl -s http://localhost:3000/api/v1/health` | `8/8` container `healthy`; API trả `200 OK`, `status: "ok"`. |
| `QA-02` | Mở `/`, `/how-it-works`, `/curriculum`, `/about` trên Desktop `1440px` & Mobile `390px` | Hiển thị đúng phong cách `v8.0 Botanical Vitality`, 5 cụm SE (33 khái niệm), 12 đặc trưng nút, `InteractiveEbbinghausCurve` (`Recharts`), 4 Microservices; `0` emoji Unicode; `0px` tràn ngang; không lộ mật khẩu demo; `/about` không chứa thẻ Cổng truy cập theo vai trò. |
| `QA-03` | Thử gọi trực tiếp `http://localhost:3000/api/v2/internal/pilot-metrics` | Nginx trả `403` / `404` chặn hoàn toàn đường dẫn nội bộ. |

---

## Phần 2 — Web Client (`Learner`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-04` | Đăng ký mới tại `/register` với username/password hợp lệ | Tự động đăng nhập (hoặc luồng xác thực Email nếu bật SMTP), chuyển vào `/onboarding/discover` -> `/domains`, không có nút demo trên form. |
| `QA-05` | Chọn 1 mục tiêu SE trong **Onboarding Discovery** và hoàn thành **Placement** | Lưu 1 Active Goal (`ActiveMissionHero` + `GoalChangeModal` xác nhận đổi mục tiêu), hiển thị `IS_GOAL_PATH` & Radar năng lực; sau khi hoàn tất, Diagnostic chuyển sang chế độ **Hồ sơ năng lực** và Placement bị khóa làm lại (`409`). |
| `QA-06` | Mở `/domains/backend/roadmap` | Hiển thị DAG 12 nút, khuyến nghị từ `gnn_ppo` (`12-dim`, SHA `54fbd6f0...`), 3 bước dự phóng (`planned_next_steps`), badge `Thuộc mục tiêu` và thanh `QuickZpdFeedbackBar`. |
| `QA-07` | Vào Playbook `/concepts/net-internet/playbook`, chạy `ArchitectureMotionPlayer` + làm `PlaybookQuickCheckPanel` | Chuyển bước mượt (kể cả Fullscreen), bài kiểm tra nhanh chấm ở server không lộ đáp án trước hoàn thành; đạt `>= 80%` mới nâng `depth` lên `0.25`. |
| `QA-08` | Thử vào `Engineering Lab / Code Sandbox` khi `depth < 0.75` | Bị chặn theo bất biến `INV-SEQ-02` (UI hiển thị khóa rõ ràng, API trả `403/409`). |
| `QA-09` | Hoàn thành 5-Depth Probing tới `depth >= 0.75`, nộp bài `Code Sandbox` pass hết test, sau đó mở lại bài đã đạt | Nâng trạng thái lên **`1.00 Mastery`** kèm `TopicCompletionCard`; khi mở lại hiển thị `already_passed` + `last_passed_code` và cho tự luyện mà không làm giảm `Mastery` hoặc tạo RL event trùng. |
| `QA-10` | Dùng tài khoản `learner` truy cập `/backoffice/studio/domains` hoặc `/api/v2/admin/online-rl/status` | Bị từ chối (`403 Forbidden` — `Forbidden403Page`) và chuyển hướng an toàn. |

---

## Phần 3 — Back-Office Expert Studio (`expert_demo`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-11` | Đăng nhập `expert_demo` / `PlumoraDemo#2026` tại `/backoffice/login` | Giao diện 2 cột `Deep Emerald-Pine` đăng nhập thành công; Sidebar Expert chỉ hiện 2 mục (`Quản lý Học liệu (CMS)` và `Phân tích Lớp học`) cùng chuông Alert Center; ẩn menu Admin. |
| `QA-12` | Trong **Quản lý Học liệu (CMS)** (`/backoffice/studio/domains`, 5 tab), mở modal tạo domain `draft` mới và nhấn **Publish** ở tab *Kiểm duyệt & Blueprints* | Modal `CreateDomainModal` hoạt động sạch sẽ; khi thiếu học liệu bị chặn bởi Readiness Gate (`422 DOMAIN_NOT_READY`) kèm danh sách thiếu sót trong `ReadinessMatrixTable` (dạng Floating Row-Card). |
| `QA-13` | Chạy **Shadow Topology Check** trên `backend` ở tab *Kiểm duyệt & Blueprints* | Trả kết quả mô phỏng 20–50 episodes từ `gnn_ppo_v5_base` đã xác thực SHA-256. |
| `QA-14` | Mở **AI Authoring Copilot**, tạo bản nháp và chạy **Dry-Run Rubric / Dual Sandbox** trên các tab *Câu hỏi 5 Tầng* & *Bài tập Code Lab* | Trả bản nháp có cấu trúc (LLM hoặc fallback deterministic) mà không ghi đè dữ liệu production khi chưa duyệt; đổi node DAG không gây nhấp nháy chọn lại. |
| `QA-15` | Mở `/backoffice/cohort` | Hiển thị `CohortCompetencyChart` (chuyển đổi Ma trận nhiệt 4 bậc / Cần ôn & Điểm nghẽn), *failure hotspots* và `CohortConceptMatrixTable` (Floating Row-Card). |

---

## Phần 4 — Back-Office Admin AI Center & Governance (`admin_demo`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-16` | Đăng nhập `admin_demo` / `PlumoraDemo#2026` tại `/backoffice/login` | Truy cập đầy đủ 5 mục Sidebar (`Trung tâm AI Khuyến nghị`, `Tài khoản & Phân quyền`, `Thực nghiệm Người dùng (Pilot)`, `Quản lý Học liệu (CMS)`, `Phân tích Lớp học`) và Alert Center; xác nhận không còn mục `bo-nav-health` trên giao diện. |
| `QA-17` | Mở **Trung tâm AI Khuyến nghị** (`/backoffice/mlops/online-rl`) và chuyển lần lượt 3 tab (*Hiệu quả & Kiểm thử*, *Cập nhật AI (Online RL)*, *Kiểm duyệt & Phiên bản*) | Tab 1 hiển thị 4 KPI + Donut + Top khái niệm; Tab 2 hiển thị Thanh đo ngưỡng mẫu (`Ngưỡng 128`) + 5 cột chuyên ngành; Tab 3 hiển thị `gnn_ppo_v5_base` Active, `SafetyGateScorecard` Floating Row-Card, Lollipop KL zoom tự động + `SemiGaugeChart`, **Learning Curve 3 seeds** (`Critic R² = 0.9572`) và **Bảng đối sánh 4 cấp**. |
| `QA-18` | Chạy **3 Behavioral Sanity Checks** trong `Counterfactual Dual Inspector` (Tab 1) | Trả **`3/3 PASS`** (`forgetting_monotonicity`, `goal_conditioned_shift`, `frustration_sequential_guard`). |
| `QA-19` | Thử kích hoạt 1 model `BLOCKED` (nếu có) và chạy **1-Click Rollback** (Tab 3) | Model `BLOCKED` bị từ chối (`422 SAFETY_GATE_NOT_PASSED` hiển thị ngay trong modal); Rollback chuyển lại checkpoint trước đó kèm xác thực SHA-256. |
| `QA-20` | Mở `/backoffice/admin/users`, dùng `<PillSelectMenu />` lọc/đổi vai trò và thử tự khóa chính `admin_demo` | Dropdown pill hoạt động không bị cắt, bảng Floating Row-Card sắp xếp mượt; tự khóa chính `admin_demo` bị chặn bởi self-lock guard (`400/422`). |
| `QA-21` | Mở `/backoffice/admin/pilot`, kiểm tra phổ **ZPD Tri-Zone Spectrum** và xuất file CSV & JSON | Hiển thị đúng phổ cân bằng ZPD + bảng Floating Row-Card; file CSV/JSON xuất về có các ô bắt đầu bằng `=`, `+`, `-`, `@` được trung hòa an toàn (CWE-1236). |
| `QA-22` | Kiểm tra hạ tầng qua CLI/API (`docker compose ps` & `GET /api/v1/health` + gọi `GET /api/v2/admin/system-health` bằng cookie `admin_demo`) | 4 Microservices + API Gateway + Postgres (4 schemas) + Redis `healthy`, `rl_checkpoint_verified: true`; route UI cũ `/backoffice/infra/system-health` không xuất hiện trên Sidebar. |
