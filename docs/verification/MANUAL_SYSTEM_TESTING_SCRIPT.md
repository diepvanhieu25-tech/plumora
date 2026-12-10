# Kịch bản Kiểm thử Hệ thống Thủ công (`Plumora v11.0`)

**Mục đích:** Xác minh toàn bộ luồng nghiệp vụ, bất biến tuần tự (`INV-SEQ-01..05`), bảo mật RBAC/Ghost-JWT và MLOps `RL v6.1` trên cụm Docker Compose sống (`http://localhost:3000` & `http://localhost:8000`).

---

## Phần 1 — Hạ tầng, Edge Security & Public Showcase (`PUB-01`..`PUB-04`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-01` | Chạy `docker compose ps` và `curl -s http://localhost:3000/api/v1/health` | `8/8` container `healthy`, `db-migrate-seed` `Exited (0)` (`alembic = 0006_v11_db_hardening_and_parity`); API trả `200 OK`. |
| `QA-02` | Mở `/`, `/how-it-works`, `/curriculum`, `/about` trên Desktop `1440px` & Mobile `390px` | Hiển thị nền editorial xanh, `5` cụm SE (`33` khái niệm), `14-dim` RL, `InteractiveEbbinghausCurve` (`Recharts`), `0` emoji Unicode, `0px` tràn ngang. |
| `QA-03` | Gọi trực tiếp `http://localhost:3000/api/v2/internal/pilot-metrics` | Nginx / Gateway trả `403`, chặn hoàn toàn đường dẫn nội bộ. |

---

## Phần 2 — Web Client Học viên (`Modern Calm` + `INV-SEQ-01..05`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-04` | Đăng ký tài khoản mới tại `/register` (hoặc Google/GitHub OAuth) | Tự đăng nhập (`cohort = pilot`), chuyển qua `/onboarding/discover` -> `/domains`; form sạch không có tài khoản/nút demo. |
| `QA-05` | Chọn mục tiêu (`se_adaptive` hoặc chuyên ngành) và làm `/domains/backend/placement` | Placement cấp tối đa `50%` và bật `placement_cleared` mở bài con; làm xong bị khóa làm lại (`409`), vẫn giữ gợi ý `Deep_Probe`. |
| `QA-06` | Mở `/domains/backend/roadmap` | Hiển thị DAG `12` nút, gợi ý `gnn_ppo_v6_1_base` (`14-dim`), `planned_next_steps` và `QuickZpdFeedbackBar`. |
| `QA-07` | Vào `/concepts/net-internet/playbook`: bấm node SVG Canvas & làm Quick Check | Sơ đồ SVG phản hồi từng bước; `#playbook-sec-5` không render trùng; Quick Check chấm server $\ge 80\%$ mới mở 5-Depth (`depth = 0.25`). |
| `QA-08` | Vào `Engineering Lab` khi chưa đạt `depth >= 0.75 AND Tier 5` | Bị chặn theo `INV-SEQ-05` (banner khóa + nút `Nộp bài` / `Chạy thử` bị disable). |
| `QA-09` | Hoàn thành 5-Depth (thử nhập spam `"12345"` ở tự luận; kiểm tra 3 lượt cộng dồn + Remediation) tới đạt Tầng 5 | Từ chối spam (`422 EXPLANATION_INVALID`); cộng dồn tiêu chí đã đạt giữa 3 lượt ở Tầng 3–5; đạt Tầng 5 mở khóa Lab. |
| `QA-10` | Trên Lab (`15 code_fix` / `10 pr_review` / `8 incident_triage`): bấm `Chạy thử` rồi `Nộp bài` | `Chạy thử` gọi `/code-sandbox/run` không ghi DB/Outbox; `Nộp bài` pass 100% mở `LabOutcomeView` nội tuyến (0 popup modal) lên `1.00 Mastery`; vào lại hiện `ConceptModeBanner` 1 dòng. |
| `QA-11` | Dùng tài khoản `learner` truy cập `/backoffice/studio/domains` | Chuyển tới `Forbidden403Page` (`403 Forbidden`). |

---

## Phần 3 — Back-Office Expert Studio (`expert`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-12` | Đăng nhập `expert` / `PlumoraDemo#2026` tại `/backoffice/login` | Sidebar gọn chỉ gồm `Quản lý Học liệu (CMS)`, `Phân tích Lớp học` và `Thông báo`. |
| `QA-13` | Kiểm tra **2-Space CMS**: *Domain Workspace* (`Bản đồ DAG`, `Kiểm duyệt`, `Khuôn mẫu Mục tiêu`) & *Concept Focus Studio* | Tạo/sửa node mượt; `Readiness Gate` chặn xuất bản miền thiếu trụ cột (`422`); **Shadow Topology Check** chạy mô phỏng dùng `gnn_ppo_v6_1_base`. |
| `QA-14` | Mở **AI Copilot**, **Dry-Run Rubric/Sandbox**, xóa thử node `published` | Copilot trả bản nháp an toàn; xóa cứng node `published` bị chặn `409 PUBLISHED_CONCEPT_DELETE_BLOCKED`; hỗ trợ Deprecate + rewire. |
| `QA-15` | Mở `/backoffice/cohort` và `/backoffice/notifications` | Cohort 30 ngày loại trừ `demo`; cảnh báo lưu DB điều hướng đúng tab khi bấm. |

---

## Phần 4 — Back-Office Admin AI Center & Governance (`admin`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-16` | Đăng nhập `admin` / `PlumoraDemo#2026` tại `/backoffice/login` | Hiện đủ 6 mục điều hướng Admin (AI Center, Users/RBAC, Pilot, CMS, Cohort, Thông báo); không còn `System Health` UI cũ. |
| `QA-17` | Tại `/backoffice/mlops/online-rl` tab 1 (`Hiệu quả & Kiểm thử`), nhấn **Kiểm tra 5 nguyên tắc sư phạm** | Trả **`5/5 Đạt`** trên `gnn_ppo_v6_1_base` (bao gồm `Bảo vệ lộ trình Placement 0.50`). |
| `QA-18` | Kiểm tra tab 2 (`Online RL`) & tab 3 (`Kiểm duyệt & Phiên bản`) | Hiển thị `gnn_ppo_v6_1_base` đang chạy (`6.1.0`, `SHA-256 = c12ba58f4ec1...`), giữ `gnn_ppo_v6_base` cho **1-Click Rollback** và chặn kích hoạt model `BLOCKED`. |
| `QA-19` | Tại `/backoffice/admin/users`, thử khóa/xóa một tài khoản learner đang giữ JWT | User bị chặn ngay tức thì ở request tiếp theo (`401` bởi Redis Ghost-JWT); tự khóa chính `admin` bị chặn (`409`/`422`). |
| `QA-20` | Tại `/backoffice/admin/pilot`, xuất file CSV & JSON; chạy `GET /api/v1/health` | Xuất Pilot trung hòa công thức CWE-1236; health check trả `mode: "microservices"`, `status: "ok"`. |
