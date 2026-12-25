# Kịch bản Kiểm thử Hệ thống Thủ công (`Plumora v11.9`)

**Mục đích:** Xác minh toàn bộ luồng nghiệp vụ, bất biến tuần tự (`INV-SEQ-01..05`), bảo mật RBAC/Ghost-JWT/OTP 6 số thuần, MLOps `RL v6.1`, Giám sát LLM (`v11.9`), Learn `Vibrant Emerald Bento` (`v11.5`–`v11.9`), `/se-roadmap` 2 Pha, `QuickZpdFeedbackBar` 2 hàng và Back-Office `v11.9` (`D-82`) trên cụm Docker Compose sống (`http://localhost:3000` & `http://localhost:8000`) hoặc GCP Pilot (`https://plumora-pilot.duckdns.org`).

---

## Phần 1 — Hạ tầng, Edge Security & Public Showcase (`PUB-01`..`PUB-04`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-01` | Chạy `docker compose ps` và `curl -s http://localhost:3000/api/v1/health` | `8/8` container `healthy`, `db-migrate-seed` `Exited (0)` (`alembic = 0008_v11_9_llm_observability`); API trả `200 OK`. |
| `QA-02` | Mở `/`, `/how-it-works`, `/curriculum`, `/about` trên Desktop `1440px` & Mobile `390px` | Crisp Emerald nền trắng tinh `#FFFFFF`, Hero/Footer `#14532D`, CTA `#15803D`, `5` cụm SE (`33` khái niệm), `14-dim` RL, `InteractiveEbbinghausCurve` (`Recharts`), `0` emoji Unicode, `0px` tràn ngang. |
| `QA-03` | Gọi trực tiếp `/api/v2/internal/pilot-metrics` (và `/docs` trên môi trường production GCP) | Nginx / Gateway / Caddy trả `403 Forbidden`, chặn hoàn toàn đường dẫn nội bộ và API docs ở biên production. |

---

## Phần 2 — Web Client Học viên (`Vibrant Emerald Bento` + `INV-SEQ-01..05`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-04` | Đăng ký tài khoản mới tại `/register` (Email OTP 6 số thuần hoặc OAuth); thử F5 & đăng nhập chưa xác thực | Email HTML `#14532D` chỉ gửi mã 6 số (không có link kích hoạt tab 2); F5 giữ nguyên màn nhập OTP (`sessionStorage`); đăng nhập khi chưa xác thực nhận `403 EMAIL_NOT_VERIFIED` và tự mở lại màn OTP; sai 5 lần khóa 15 phút (`429 OTP_TOO_MANY_ATTEMPTS`). |
| `QA-05` | Chọn **Onboarding 2 nhánh** (`/onboarding/discover`): (a) chọn thẳng 1/6 blueprint; (b) hỏi đáp **Plumi** thích ứng 4 câu / +5 câu nhanh; kiểm tra Placement `se_adaptive` & `/skip` | Không còn thuật ngữ `"Holland"`/`"RIASEC"`/`"10 câu"`; `beginner` ra Top 3 không radar 0%; `fresher`/`junior+` làm tiếp `Câu 5/9..9/9`; `se_adaptive` chỉ định vị **6 Core Spine** (`<= 50%`, `placement_cleared=true`); nút Bỏ qua từ UI hoặc Plumi gửi `se_adaptive` (`status="skipped"`). |
| `QA-06` | Chọn `SE Toàn diện` từ Onboarding (kiểm tra **không cần F5**), mở `/domains`, `/se-roadmap` và `/domains/backend/roadmap` | Ngay sau khi chọn `SE Toàn diện`, không cần F5: `/domains` hiện Spotlight Card, Hero ghi `· SE Toàn diện` & nút *"Xem bản đồ"* mở `/se-roadmap`; `/se-roadmap` tách Pha 1 (6 Core Spine) & Pha 2 (5-Cluster Switcher), icon Lộ trình trên Rail sáng active; Plumi rộng `520px`, Auto-Peek `6.5s`, `0` thuật ngữ `"ZPD"`. |
| `QA-07` | Vào `/domains/backend/concepts/net-internet/playbook`: bấm node SVG Canvas & làm Quick Check | Sơ đồ SVG phản hồi từng bước; `PlaybookTocCard` hiển thị ScrollSpy 3 trạng thái & tiến độ đọc; mục 5 phản tư không còn `<textarea>`, thanh xanh *"Mức độ nắm vững"*, ẩn `RetentionMeter` khi `< 50%`; Quick Check chấm server $\ge 80\%$ mới mở 5-Depth (`depth = 0.25`). |
| `QA-08` | Vào `Engineering Lab` khi chưa đạt `depth >= 0.75 AND Tier 5` | Bị chặn theo `INV-SEQ-05` (banner khóa + nút `Nộp bài` / `Chạy thử` bị disable rõ chữ trên nền Dark Forest `#0D1B17`). |
| `QA-09` | Hoàn thành 5-Depth (thử bấm `"Quay lại"` lúc đang làm dở; nhập spam `"12345"`; kiểm tra 3 lượt cộng dồn + Remediation + `QuickZpdFeedbackBar`) | Hiện modal xác nhận khi rời giữa chừng; từ chối spam (`422 EXPLANATION_INVALID`); Pre-Gate không bypass LLM khi `det_score >= 0.95`; `QuickZpdFeedbackBar` hiển thị 2 hàng dọc (`grid-cols-3` chữ 1 dòng `34px` trên `1280px` & `390px`, `Bỏ qua` tách góc phải). |
| `QA-10` | Trên Lab (`15 code_fix` / `10 pr_review` / `8 incident_triage`): bấm `Chạy thử`, `Nộp bài`, bấm `"Xem lại bài làm"` từ `LabOutcomeView` | `Chạy thử` gọi `/code-sandbox/run` chỉ đọc; `Nộp bài` mở `LabOutcomeView` footer thống nhất (`Xem lại bài làm` / `Về bản đồ lộ trình`, không còn `"Chọn chuyên ngành khác"`); `PR Review`/`Incident Triage` giữ nguyên `lastSubmittedReview`; `/lab-history` khôi phục lịch sử nộp read-only. |
| `QA-11` | Dùng tài khoản `learner` truy cập `/backoffice/studio/domains` | Chuyển tới `Forbidden403Page` (`403 Forbidden`). |

---

## Phần 3 — Back-Office Expert Studio (`expert`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-12` | Đăng nhập `expert` / `PlumoraDemo#2026` tại `/backoffice/login` | Thanh Rail chỉ còn **2 mục điều hướng** (`CMS`, `Phân tích Lớp học`), **1 chuông duy nhất & nút Đăng xuất xác nhận 1 bước** ở chân Rail; Header hiển thị badge tĩnh icon `GraduationCap` + tên. |
| `QA-13` | Kiểm tra **2-Space CMS URL-Driven** (`/backoffice/studio/domains/backend`): *Domain Workspace* & *Concept Focus Studio* | F5 giữ đúng domain/chủ đề/bước biên soạn; không có badge `"Có thay đổi chưa lưu"` trùng trên Header; có nút `"Cài đặt ngành"` & `"Xóa nháp"` cho domain `draft`; `"+ Thêm chủ đề"` lưu thẳng `draft`; `"Thêm câu kiểm nhanh"` tự khởi tạo khung DSL chuẩn; `Readiness Gate` kiểm tra cả Playbook (`>= 300` ký tự, `>= 60` từ, `>= 3` `##`). |
| `QA-14` | Mở **AI Copilot Staging Modal 2 cột**, thử sửa inline 4 trụ cột & `regenerate_pillar`, **Dry-Run Rubric/Sandbox**, xóa thử node `published` | Copilot sửa inline & sinh lại từng trụ cột (`playbook`/`diagram`/`questions`/`lab`), Dry-Run tại chỗ, lưu nháp 1-click và không ghi đè live `published`; xóa cứng node `published` bị chặn `409 PUBLISHED_CONCEPT_DELETE_BLOCKED`. |
| `QA-15` | Mở `/backoffice/cohort` và popover Chuông Rail (`/backoffice/notifications`) | Cohort gọn **2 khối** (Biểu đồ 4 bậc Việt hóa + Bảng chi tiết có lọc `"Ưu tiên cải thiện"`); 4 thẻ KPI `154px` mô tả 1 dòng; chấm đỏ chỉ đếm `critical`/`warning` chưa đọc. |

---

## Phần 4 — Back-Office Admin AI Center & Governance (`admin`)

| ID | Bước thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- |
| `QA-16` | Đăng nhập `admin` / `PlumoraDemo#2026` tại `/backoffice/login` | Mặc định vào **`/backoffice/mlops/observability`**; Rail có **5 mục** + Chuông + Đăng xuất 1 bước (không còn `bo-nav-notifications` hay `System Health` UI cũ); Header hiển thị badge tĩnh icon `ShieldCheck`. |
| `QA-17` | Kiểm tra tab 1 **`Hiệu quả AI`** (`/observability`) & tab 2 **`Cập nhật AI (Online RL)`** (`/online-rl`) | Đổi tab đồng bộ URL; **4 thẻ KPI** hệ màu Forest/Emerald/Water/Earth (`154px`, mô tả 1 dòng); tâm Donut hiện tổng số lượt (hover xem `%`); thanh Online RL `0 → Ngưỡng lô`; **không còn** form What-If A/B thủ công. |
| `QA-18` | Chuyển tab 3 **`Kiểm duyệt & Phiên bản`** (`/model-registry`), nhấn **Kiểm tra 5 nguyên tắc sư phạm**; sau đó mở tab 4 **`Giám sát LLM`** (`/llm`) | Tab 3: `PedagogicalSanityCard` trả **`5/5 Đạt`** trên `gnn_ppo_v6_1_base` (`6.1.0`, `SHA-256 = c12ba58f4ec1...`), giữ `gnn_ppo_v6_base` cho **1-Click Rollback**. Tab 4: hiển thị **4 thẻ KPI** (nâng tổng **20** thẻ KPI Back-Office), trạng thái Circuit Breaker Redis, quota ngày, phân rã 4 tính năng, nút **Đặt lại mạch** & **Kiểm tra kết nối (Ping)** trả `Ping OK` kèm độ trễ/token. |
| `QA-19` | Tại `/backoffice/admin/users`, tạo thử Staff qua `BackOfficeFormModal` và khóa/xóa/hạ quyền 1 tài khoản đang giữ JWT | Modal có ẩn/hiện mật khẩu; user bị chặn ngay tức thì (`401` bởi Redis Ghost-JWT); tự khóa chính `admin` bị chặn (`409`/`422`). |
| `QA-20` | Tại `/backoffice/admin/pilot`, xuất file CSV & JSON; bấm Đăng xuất trên Rail | Xuất Pilot trung hòa công thức CWE-1236 (không bắn Toast thừa); Đăng xuất mở modal xác nhận 1 bước (`confirm-logout-btn`) rồi quay về `/backoffice/login`. |
