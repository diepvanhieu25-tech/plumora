# Kịch bản Kiểm thử Hệ thống Thủ công (`Plumora v11.7`)

**Mục đích:** Xác minh toàn bộ luồng nghiệp vụ, bất biến tuần tự (`INV-SEQ-01..05`), bảo mật RBAC/Ghost-JWT, MLOps `RL v6.1`, Learn `Vibrant Emerald Bento` (`v11.5`–`v11.6`) và Back-Office `v11.7` (`D-80`) trên cụm Docker Compose sống (`http://localhost:3000` & `http://localhost:8000`).

---

## Phần 1 — Hạ tầng, Edge Security & Public Showcase (`PUB-01`..`PUB-04`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-01` | Chạy `docker compose ps` và `curl -s http://localhost:3000/api/v1/health` | `8/8` container `healthy`, `db-migrate-seed` `Exited (0)` (`alembic = 0007_v11_1_learn_ux_and_snooze`); API trả `200 OK`. |
| `QA-02` | Mở `/`, `/how-it-works`, `/curriculum`, `/about` trên Desktop `1440px` & Mobile `390px` | Crisp Emerald nền trắng tinh `#FFFFFF`, Hero/Footer `#14532D`, CTA `#15803D`, `5` cụm SE (`33` khái niệm), `14-dim` RL, `InteractiveEbbinghausCurve` (`Recharts`), `0` emoji Unicode, `0px` tràn ngang. |
| `QA-03` | Gọi trực tiếp `http://localhost:3000/api/v2/internal/pilot-metrics` | Nginx / Gateway trả `403`, chặn hoàn toàn đường dẫn nội bộ. |

---

## Phần 2 — Web Client Học viên (`Vibrant Emerald Bento` + `INV-SEQ-01..05`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-04` | Đăng ký tài khoản mới tại `/register` (hoặc Google/GitHub OAuth) | Tự đăng nhập (`cohort = standard`; gán `pilot` khi dùng `PILOT_INVITE_CODE`), chuyển qua `/onboarding/discover` -> `/domains`; form sạch không có tài khoản/nút demo. |
| `QA-05` | Chọn mục tiêu (`se_adaptive` hoặc chuyên ngành), làm hoặc bấm **Bỏ qua** `/domains/backend/placement` | Placement cấp tối đa `50%` và bật `placement_cleared` mở bài con (`409` khi làm lại, vẫn giữ `Deep_Probe`); bấm **Bỏ qua** gọi `POST /placement/skip` (`status="skipped"`) đồng bộ mọi thiết bị. |
| `QA-06` | Mở `/domains/backend/roadmap` | Hiển thị DAG `12` nút, gợi ý `gnn_ppo_v6_1_base` (`14-dim`), Plumi Auto-Peek (`6.5s` ngoài Focus Mode), Two-Pod Rail căn giữa và `QuickZpdFeedbackBar`; không còn nút `"Tùy chỉnh lộ trình"`. |
| `QA-07` | Vào `/domains/backend/concepts/net-internet/playbook`: bấm node SVG Canvas & làm Quick Check | Sơ đồ SVG phản hồi từng bước; `PlaybookTocCard` hiển thị ScrollSpy 3 trạng thái & tiến độ đọc; `#playbook-sec-5` không render trùng; Quick Check chấm server $\ge 80\%$ mới mở 5-Depth (`depth = 0.25`). |
| `QA-08` | Vào `Engineering Lab` khi chưa đạt `depth >= 0.75 AND Tier 5` | Bị chặn theo `INV-SEQ-05` (banner khóa + nút `Nộp bài` / `Chạy thử` bị disable rõ chữ trên nền Dark Forest `#0D1B17`). |
| `QA-09` | Hoàn thành 5-Depth (thử nhập spam `"12345"` ở tự luận; kiểm tra 3 lượt cộng dồn + Remediation) tới đạt Tầng 5 | Từ chối spam (`422 EXPLANATION_INVALID`); cộng dồn tiêu chí đã đạt giữa 3 lượt ở Tầng 3–5; đạt Tầng 5 mở khóa Lab. |
| `QA-10` | Trên Lab (`15 code_fix` / `10 pr_review` / `8 incident_triage`): bấm `Chạy thử`, `Nộp bài` và mở tab `Lịch sử nộp bài` | `Chạy thử` gọi `/code-sandbox/run` không ghi DB/Outbox; `Nộp bài` pass 100% mở `LabOutcomeView` nội tuyến lên `1.00 Mastery`; `/lab-history` khôi phục lịch sử nộp read-only; vào lại hiện `ConceptModeBanner` 1 dòng. |
| `QA-11` | Dùng tài khoản `learner` truy cập `/backoffice/studio/domains` | Chuyển tới `Forbidden403Page` (`403 Forbidden`). |

---

## Phần 3 — Back-Office Expert Studio (`expert`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-12` | Đăng nhập `expert` / `PlumoraDemo#2026` tại `/backoffice/login` | Thanh Rail chỉ còn **2 mục điều hướng** (`CMS`, `Phân tích Lớp học`), **1 chuông duy nhất & nút Đăng xuất xác nhận 1 bước** ở chân Rail; Header hiển thị badge tĩnh icon `GraduationCap` + tên. |
| `QA-13` | Kiểm tra **2-Space CMS URL-Driven** (`/backoffice/studio/domains/backend`): *Domain Workspace* & *Concept Focus Studio* | F5 giữ đúng domain/chủ đề/bước biên soạn; `"+ Thêm chủ đề"` lưu thẳng `draft`; `"Thêm câu kiểm nhanh"` tự khởi tạo khung DSL chuẩn; `DiagramDslVisualForm` chọn Node bằng dropdown/chip; `Readiness Gate` chặn xuất bản miền thiếu trụ cột (`422`). |
| `QA-14` | Mở **AI Copilot Staging 4-tab**, **Dry-Run Rubric/Sandbox**, xóa thử node `published` | Copilot không ghi đè live `published`; Dry-Run không bắn Toast thừa; xóa cứng node `published` bị chặn `409 PUBLISHED_CONCEPT_DELETE_BLOCKED`; hỗ trợ Deprecate + rewire. |
| `QA-15` | Mở `/backoffice/cohort` và popover Chuông Rail (`/backoffice/notifications`) | Cohort gọn **2 khối** (Biểu đồ 4 bậc Việt hóa + Bảng chi tiết có lọc `"Ưu tiên cải thiện"`); 4 thẻ KPI `154px` mô tả 1 dòng; chấm đỏ chỉ đếm `critical`/`warning` chưa đọc. |

---

## Phần 4 — Back-Office Admin AI Center & Governance (`admin`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-16` | Đăng nhập `admin` / `PlumoraDemo#2026` tại `/backoffice/login` | Mặc định vào **`/backoffice/mlops/observability`**; Rail có **5 mục** + Chuông + Đăng xuất 1 bước (không còn `bo-nav-notifications` hay `System Health` UI cũ); Header hiển thị badge tĩnh icon `ShieldCheck`. |
| `QA-17` | Kiểm tra tab 1 **`Hiệu quả AI`** (`/observability`) & tab 2 **`Cập nhật AI (Online RL)`** (`/online-rl`) | Đổi tab đồng bộ URL; **4 thẻ KPI** hệ màu Forest/Emerald/Water/Earth (`154px`, mô tả 1 dòng); tâm Donut hiện tổng số lượt (hover xem `%`); thanh Online RL `0 → Ngưỡng lô`; **không còn** form What-If A/B thủ công. |
| `QA-18` | Chuyển tab 3 **`Kiểm duyệt & Phiên bản`** (`/model-registry`), nhấn **Kiểm tra 5 nguyên tắc sư phạm** | `PedagogicalSanityCard` trả **`5/5 Đạt`** trên `gnn_ppo_v6_1_base` (`6.1.0`, `SHA-256 = c12ba58f4ec1...`), giữ `gnn_ppo_v6_base` cho **1-Click Rollback** và chặn kích hoạt model `BLOCKED`. |
| `QA-19` | Tại `/backoffice/admin/users`, tạo thử Staff qua `BackOfficeFormModal` và khóa/xóa/hạ quyền 1 tài khoản đang giữ JWT | Modal có ẩn/hiện mật khẩu; user bị chặn ngay tức thì (`401` bởi Redis Ghost-JWT); tự khóa chính `admin` bị chặn (`409`/`422`). |
| `QA-20` | Tại `/backoffice/admin/pilot`, xuất file CSV & JSON; bấm Đăng xuất trên Rail | Xuất Pilot trung hòa công thức CWE-1236 (không bắn Toast thừa); Đăng xuất mở modal xác nhận 1 bước (`confirm-logout-btn`) rồi quay về `/backoffice/login`. |
