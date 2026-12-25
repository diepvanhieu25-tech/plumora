# Kịch bản Trình diễn & Bảo vệ Đồ án Plumora (`v11.9` — `D-82`)

**Thời lượng mục tiêu:** `12–15 phút` | **Môi trường chính (Live GCP Pilot):** [https://plumora-pilot.duckdns.org](https://plumora-pilot.duckdns.org) (`9/9` container trên `e2-medium`, Caddy `2.8` auto-HTTPS) | **Phương án dự phòng Offline/Local:** Docker Compose (`8/8` container `healthy`) tại [http://localhost:3000](http://localhost:3000).

---

## 0. Chuẩn bị Trước Giờ Demo / Bảo vệ (2 phút)

### 0.1. Kịch bản chính — Bản GCP Production Live (`https://plumora-pilot.duckdns.org`)
- Vào GCP Console (`plumora-prod`) → **Compute Engine → VM instances** → đảm bảo máy `plumora-pilot` đang **`Running`** (nếu đang `Stopped`, bấm **START** trước giờ demo **15–30 phút** để cron `@reboot` đồng bộ DuckDNS và 9 container tự lên `healthy`).
- Kiểm tra nhanh bảo mật biên & kết nối AI:
  - Mở `https://plumora-pilot.duckdns.org/docs` → xác nhận trả **`403 Forbidden`** (đã khóa OpenAPI/Swagger tại môi trường production).
  - Đăng nhập Quản trị tại `https://plumora-pilot.duckdns.org/backoffice/login` bằng tài khoản **`plumora_admin`** (mật khẩu riêng `>= 12` ký tự) → mở **`/backoffice/mlops/llm`** → bấm **Kiểm tra kết nối (Ping)** → xác nhận **`Ping OK`** (`gemini-3.8-flash`).
- **Tài khoản trình diễn trên Production:**
  - **Học viên (`Web Client`):** Đăng nhập bằng **Google OAuth**, **GitHub OAuth**, hoặc đăng ký Email nhận **mã OTP 6 số** tại `/register`.
  - **Quản trị (`Back-Office`):** `plumora_admin` tại `/backoffice/login`.

### 0.2. Phương án dự phòng 0% rủi ro — Docker Local (`http://localhost:3000`)
Dùng khi Wi-Fi phòng hội đồng chập chờn hoặc mất kết nối Internet:
```bash
docker compose up -d --build --remove-orphans
docker compose ps
curl -s http://localhost:3000/api/v1/health
```
- Xác nhận `8/8` dịch vụ runtime `healthy` và `db-migrate-seed` `Exited (0)` (`alembic = 0008_v11_9_llm_observability`).
- Tài khoản nội bộ local: `expert` / `PlumoraDemo#2026` và `admin` / `PlumoraDemo#2026` tại `http://localhost:3000/backoffice/login`.

---

## 1. Public Showcase — Tổng quan (`PUB-01`..`PUB-04`, 2 phút)

1. Mở trang chủ `/` (Crisp Emerald nền trắng tinh `#FFFFFF`, Hero/Footer tối `#14532D`, CTA `#15803D`): giới thiệu bản sắc *Plumora*, nút CTA trực tiếp tới Web Learn và đường cong *Ebbinghaus* tương tác (`Recharts`).
2. Mở `/how-it-works`, `/curriculum`, `/about`: trình bày mô hình **14 đặc trưng/nút**, **ZPD Fatigue + Ebbinghaus Guardrail**, chuỗi tuần tự `Playbook → 5-Depth → Engineering Lab`, **33 khái niệm SE (5 cụm)** và kiến trúc **4 Microservices + 4 PostgreSQL Schemas + Redis 7**.

---

## 2. Hành trình Học viên Cá nhân hóa (`Vibrant Emerald #15803D Bento`, 5 phút)

1. **Đăng ký & Xác thực 3 cổng (`/login`, `/register`):** Minh họa nút **Google OAuth**, **GitHub OAuth**, và **đăng ký Email OTP 6 số thuần** (1 tab duy nhất, giữ trạng thái qua F5 bằng `sessionStorage`, tự mở lại màn OTP khi đăng nhập gặp `403 EMAIL_NOT_VERIFIED`, khóa Redis Lua 5 lần sai / 15 phút) → tự động vào **Bước 1 Onboarding 2 nhánh** (`/onboarding/discover`).
2. **Onboarding 2 Nhánh & Đồng bộ tức thì `SE Toàn diện`:** Chọn thẳng 1/6 lộ trình (`SE Toàn diện` hoặc 1 chuyên ngành) hoặc hội thoại thích ứng cùng **Plumi** (**4 câu đơn** cho người mới ra thẳng Top 3 không radar 0%; `fresher`/`junior_plus` nối tiếp **5 câu MCQ nhanh** `Câu 5/9..9/9`). Khi chọn **`SE Toàn diện`**, toàn bộ Hub (`/domains` Spotlight Card), Hero (`· SE Toàn diện`), Rail trái và **Plumi** đồng bộ **ngay lập tức không cần F5**.
3. **Adaptive Placement (`INV-SEQ-05` `<= 50%` cap) hoặc Bỏ qua bền vững (`placement/skip`):** Định vị `se_adaptive` giới hạn đúng **6 nút Core Spine** (tối đa `50%`, bật `placement_cleared` mở bài con nhưng vẫn giữ `Deep_Probe`); bấm Bỏ qua từ UI hoặc Plumi gọi `POST /api/v2/domains/se_adaptive/placement/skip`.
4. **Trang `/se-roadmap` 2 Pha & Plumi `520px` Auto-Peek:** Trình diễn Pha 1 (6 Core Spine) → Pha 2 (5-Cluster Switcher); chỉ ra linh vật **Plumi** (popover rộng `520px`, vòng beacon + bong bóng tự hé mở `6.5s`, nút `'dismiss'` ở Focus/Discovery, hoãn ôn tập 24h `snooze-review`, chuyển lộ trình `Fit Advisor`).
5. **Chặng 1 — Playbook Doanh nghiệp, TOC ScrollSpy & Interactive SVG Canvas (`/domains/backend/concepts/net-internet/playbook`):**
   - Bấm các node trên **SVG Canvas** (`ArchitectureMotionPlayer`), chạy từng bước hoặc *Mô phỏng sự cố*.
   - Chỉ ra **`PlaybookTocCard`** sticky có thanh tiến trình đọc & ScrollSpy 3 trạng thái, mục 5 phản tư không `<textarea>`, thanh xanh *"Mức độ nắm vững"*, ẩn `RetentionMeter` khi `< 50%`, và vượt **Server Quick Check (`>= 80%`)** để mở Đào sâu 5 tầng.
6. **Chặng 2 — 5-Depth Focus Studio (`INV-SEQ-05`):**
   - Làm Tầng 1–2 MCQ (1 cột tập trung), Connected Linear Stepper, sau đó lên Tầng 3–5 Tự luận **Split-Pane `5/7`** với 1 bảng tiêu chí Rubric cộng dồn (`3` lượt + Socratic AI Tutor; **Pre-Gate không bypass LLM khi `det_score >= 0.95`**, timeout Grader `15.0s`, modal nhắc khi bấm `"Quay lại"` giữa chừng; thẻ *Remediation* khi chạm trần; cảnh báo `rubric-fallback-notice` nếu LLM tạm rơi về chấm cục bộ).
   - Trình diễn thanh **`QuickZpdFeedbackBar` 2 hàng dọc** gọn gàng trên cả Desktop (`1280px`) & Mobile (`390px`).
7. **Chặng 3 — Split-Pane Dark Forest IDE (`#0D1B17`, `/code-sandbox`):**
   - Chứng minh khóa Lab trước khi đạt **`depth >= 0.75 AND highest_verified_tier >= 5`**.
   - Bấm **`Chạy thử` (`POST /code-sandbox/run` — chỉ đọc)** không đổi điểm/DB, sau đó **`Nộp bài` (`/submit`)** → mở kết quả nội tuyến **`LabOutcomeView`** (`Xem lại bài làm` / `Về bản đồ lộ trình`, giữ nguyên `lastSubmittedReview` cho `PR Review` & `Incident Triage`) đạt `1.00 Mastery` và xem lại ở tab **`Lịch sử nộp bài`** (`/lab-history`).

---

## 3. Cổng Chuyên gia Nội dung (`2-Space CMS` & `Cohort`, 2–3 phút)

*(Trình diễn nhanh trên Docker local hoặc bằng tài khoản `expert`)*
1. Thanh **Slim Brand Rail** gồm **2 mục chính** (`Quản lý Học liệu CMS` & `Phân tích Lớp học`), **1 Chuông thông báo duy nhất & Đăng xuất xác nhận 1 bước** ở chân Rail; Header hiển thị badge tĩnh icon `GraduationCap` + tên.
2. **2-Space CMS URL-Driven (`/backoffice/studio/domains/backend`):**
   - *Domain Workspace:* `Bản đồ DAG`, `InfoTooltip` click-to-open, `Kiểm duyệt` (`Readiness Gate` `422` kiểm Playbook `>= 300` ký tự / `>= 60` từ / `>= 3` `##`), `Cài đặt ngành` (có `"Xóa nháp"`), `Lộ trình mục tiêu` (`se_adaptive` vs `focused_domain`), `"+ Thêm chủ đề"`.
   - *Concept Focus Studio:* Mở **AI Authoring Copilot Staging Modal 2 cột** (sửa inline 4 trụ cột, sinh lại từng trụ cột qua `regenerate_pillar`, timeout `45.0s`, Dry-Run tại chỗ và lưu nháp 1-click không ghi đè bài `published`).
3. **Phân tích Lớp học (`/backoffice/cohort`):** **2 khối tinh gọn** (Biểu đồ 4 bậc Việt hóa `Cơ bản · Áp dụng · Hiểu sâu · Làm chủ` + bảng chi tiết có lọc `"Ưu tiên cải thiện"`).

---

## 4. Cổng Quản trị AI, Giám sát LLM & Hệ thống (`Admin`, 3 phút)

1. Đăng nhập `plumora_admin` (GCP live) hoặc `admin` (local) tại `/backoffice/login` — mặc định mở `/backoffice/mlops/observability`, Header hiển thị badge tĩnh icon `ShieldCheck`.
2. **Trung tâm AI Khuyến nghị (`/backoffice/mlops/*` — URL-driven 4 tab):**
   - **Tab 1 — `Hiệu quả AI` (`/observability`):** **4 thẻ KPI gọn (`154px`)** hệ màu **Forest/Emerald/Water/Earth**, Donut tâm hiển thị tổng số lượt gợi ý (hover xem `%`), và Top Chủ đề tiếng Việt.
   - **Tab 2 — `Cập nhật AI (Online RL)` (`/online-rl`):** Thanh tiến độ ngưỡng lô (`0 → Ngưỡng lô`), lọc `(graph_version, content_version)`, loại bỏ `demo`/`qa_internal` và `KL <= 0.02`.
   - **Tab 3 — `Kiểm duyệt & Phiên bản` (`/model-registry`):** Nhấn **Kiểm tra 5 nguyên tắc sư phạm** (`PedagogicalSanityCard`) → **`5/5 Đạt`** trên `gnn_ppo_v6_1_base` (`Critic R² = [0.9582, 0.9654, 0.9738]`, `97.0%` / `99.6%` Zero-Shot); giữ `gnn_ppo_v6_base` cho **1-Click Rollback**.
   - **Tab 4 — `Giám sát LLM` (`/llm`):** Điểm nhấn **`v11.9`**: hiển thị trạng thái kết nối API, **Circuit Breaker đồng bộ Redis** (kèm nút **Đặt lại mạch** không xóa quota ngày), hạn mức ngày (`150 req / 100,000 tokens`), phân rã theo 4 tính năng (`semantic_rubric_grader`, `engineering_lab_review`, `expert_copilot`, `admin_llm_ping`), cảnh báo chủ động `llm_ops` trên Chuông Rail & badge `'!'`, và bấm trực tiếp nút **Kiểm tra kết nối (Ping)** → trả **`Ping OK`** kèm độ trễ & số token.
3. **Tài khoản RBAC (`/backoffice/admin/users`) & Pilot Study (`/backoffice/admin/pilot`):** Tạo Staff, `Ghost-JWT Revocation` khi khóa/xóa/hạ quyền tức thì, và xuất CSV/JSON Pilot thực tế (chống CWE-1236) phục vụ tổng hợp báo cáo khóa luận.
