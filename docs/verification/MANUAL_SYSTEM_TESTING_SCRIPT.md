# Kịch bản Kiểm thử Hệ thống Thủ công (`Plumora v5.0`)

**Mục đích:** Xác minh toàn bộ luồng nghiệp vụ, bảo mật RBAC, bất biến sư phạm (`INV-SEQ-01..04`) và độ tin cậy MLOps trên cụm Docker Compose sống (`http://localhost:3000` & `http://localhost:8000`).

---

## Phần 1 — Kiểm tra Hạ tầng & Public Showcase (`PUB-01`..`PUB-04`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-01` | Chạy `docker compose ps` và `curl -s http://localhost:3000/api/v1/health` | `8/8` container `healthy`; API trả `200 OK`, `status: "ok"`. |
| `QA-02` | Mở `/`, `/how-it-works`, `/curriculum`, `/about` trên Desktop `1280px` & Mobile `390px` | Hiển thị đúng 5 cụm SE (33 khái niệm), 12 đặc trưng nút, 4 Microservices; `0` emoji Unicode; `0px` tràn ngang; không lộ mật khẩu demo. |
| `QA-03` | Thử gọi trực tiếp `http://localhost:3000/api/v2/internal/pilot-metrics` | Nginx trả `403` / `404` chặn hoàn toàn đường dẫn nội bộ. |

---

## Phần 2 — Web Client (`Learner`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-04` | Đăng ký mới tại `/register` với username/password hợp lệ | Tự động đăng nhập, chuyển vào `/domains`, không có nút demo trên form. |
| `QA-05` | Chọn mục tiêu SE trong **Cold-Start Goal Wizard** | Lưu thành công Goal Blueprint, hiển thị đường đi mục tiêu (`IS_GOAL_PATH`) và biểu đồ Radar năng lực. |
| `QA-06` | Mở `/domains/backend/roadmap` | Hiển thị DAG 12 nút, khuyến nghị từ `gnn_ppo` (`12-dim`, SHA `54fbd6f0...`), 3 bước dự phóng (`planned_next_steps`) và thanh `QuickZpdFeedbackBar`. |
| `QA-07` | Vào Playbook `/concepts/net-internet/playbook`, chạy `ArchitectureMotionPlayer` + hoàn thành Playbook | Chuyển bước mượt (kể cả chế độ Fullscreen), nhấn **Hoàn thành Playbook** nâng `depth` lên `0.25`. |
| `QA-08` | Thử vào `Engineering Lab / Code Sandbox` khi `depth < 0.75` | Bị chặn theo bất biến `INV-SEQ-02` (UI hiển thị khóa rõ ràng, API trả `403/409`). |
| `QA-09` | Hoàn thành 5-Depth Probing tới `depth >= 0.75` rồi nộp bài `Code Sandbox` pass hết test | Nâng trạng thái lên **`1.00 Mastery`**, mở khóa các khái niệm hậu duệ trên DAG. |
| `QA-10` | Dùng tài khoản `learner` truy cập `/backoffice/studio/domains` hoặc `/api/v2/admin/online-rl/status` | Bị từ chối (`403 Forbidden`) và chuyển hướng an toàn. |

---

## Phần 3 — Back-Office Expert Studio (`expert_demo`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-11` | Đăng nhập `expert_demo` / `PlumoraDemo#2026` tại `/backoffice/login` | Vào Back-Office Console; không thấy menu chỉ dành cho Admin. |
| `QA-12` | Tạo domain `draft` mới và nhấn **Publish** ngay khi chưa đủ học liệu | Bị chặn bởi Readiness Gate (`422 DOMAIN_NOT_READY`) kèm danh sách thiếu sót trong `ReadinessMatrixTable`. |
| `QA-13` | Chạy **Shadow Topology Check** trên `backend` | Trả kết quả mô phỏng 20–50 episodes từ `gnn_ppo_v5_base` đã xác thực SHA-256. |
| `QA-14` | Mở **AI Authoring Copilot**, tạo bản nháp và chạy **Dry-Run Sandbox** | Trả bản nháp có cấu trúc (LLM hoặc fallback deterministic) mà không ghi đè dữ liệu production khi chưa duyệt. |
| `QA-15` | Mở `/backoffice/cohort` | Hiển thị heatmap năng lực, *failure hotspots* và độ bền trí nhớ $R(t)$. |

---

## Phần 4 — Back-Office Admin MLOps & Governance (`admin_demo`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-16` | Đăng nhập `admin_demo` / `PlumoraDemo#2026` tại `/backoffice/login` | Truy cập đầy đủ MLOps, Model Registry, Users/RBAC (`SCR-21`), Pilot Study (`SCR-22`), System Health. |
| `QA-17` | Mở **Model Registry** (`/backoffice/mlops/model-registry`) & **RL Observability** (`/backoffice/mlops/observability`) kiểm tra `gnn_ppo_v5_base` | Hiển thị `Active`, SHA `54fbd6f0...`, biểu đồ **Learning Curve 3 seeds** (`Critic R² = 0.9572`) và **Bảng đối sánh 4 cấp 500 episodes**. |
| `QA-18` | Chạy **3 Behavioral Sanity Checks** trong `Counterfactual Dual Inspector` | Trả **`3/3 PASS`** (`forgetting_monotonicity`, `goal_conditioned_shift`, `frustration_sequential_guard`). |
| `QA-19` | Thử kích hoạt 1 model `BLOCKED` (nếu có) và chạy **1-Click Rollback** | Model `BLOCKED` bị từ chối (`422 SAFETY_GATE_NOT_PASSED`); Rollback chuyển lại checkpoint trước đó kèm xác thực SHA-256. |
| `QA-20` | Mở `SCR-21` (`/backoffice/admin/users`) thử tự khóa chính tài khoản `admin_demo` | Bị chặn bởi self-lock guard (`400/422`). |
| `QA-21` | Mở `SCR-22` (`/backoffice/admin/pilot`) xuất file CSV & JSON | Tải về file hợp lệ, các ô bắt đầu bằng `=`, `+`, `-`, `@` được trung hòa an toàn (CWE-1236). |
| `QA-22` | Mở **System Health** (`/backoffice/infra/system-health`) | 4 Microservices healthy, PostgreSQL 4 schemas connected, Redis connected, `rl_checkpoint_verified: true`, LLM Gateway monitor hiển thị chính xác. |
