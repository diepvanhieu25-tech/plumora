# Kịch bản Trình diễn & Bảo vệ Đồ án Plumora (`v11.7` — `D-80`)

**Thời lượng mục tiêu:** `12–15 phút` | **Môi trường:** Cụm Docker Compose sống (`8/8` container `healthy`) tại [http://localhost:3000](http://localhost:3000).

---

## 0. Chuẩn bị Trước Giờ Bảo vệ (1 phút)

```bash
docker compose up -d --build --remove-orphans
docker compose ps
curl -s http://localhost:3000/api/v1/health
```

- Xác nhận `8/8` dịch vụ runtime `healthy` và `db-migrate-seed` `Exited (0)` (`alembic = 0007_v11_1_learn_ux_and_snooze`).
- **Tài khoản trình diễn (nhập thủ công — đã gỡ sạch nút/tài khoản demo học viên):**
  - **Học viên (`Web Client`):** Đăng ký mới nhanh tại `/register` (hoặc Google/GitHub OAuth tại `/login`).
  - **Chuyên gia (`Back-Office`):** `expert` / `PlumoraDemo#2026` tại `/backoffice/login`.
  - **Quản trị (`Back-Office`):** `admin` / `PlumoraDemo#2026` tại `/backoffice/login`.

---

## 1. Public Showcase — Tổng quan (`PUB-01`..`PUB-04`, 2 phút)

1. Mở [http://localhost:3000/](http://localhost:3000/) (`PUB-01`, Crisp Emerald nền trắng tinh `#FFFFFF`, Hero/Footer tối `#14532D`, CTA `#15803D`): giới thiệu bản sắc *Plumule*, nút CTA trực tiếp tới Web Learn và đường cong *Ebbinghaus* tương tác (`Recharts`).
2. Mở `/how-it-works`, `/curriculum`, `/about`: trình bày mô hình **14 đặc trưng/nút**, **ZPD Fatigue + Ebbinghaus Guardrail**, chuỗi tuần tự `Playbook → 5-Depth → Engineering Lab`, **33 khái niệm SE (5 cụm)** và kiến trúc **4 Microservices + 4 PostgreSQL Schemas + Redis 7**.

---

## 2. Hành trình Học viên Cá nhân hóa (`Vibrant Emerald #15803D Bento`, 5 phút)

1. Đăng ký học viên mới tại `/register` -> tự động vào **Bước 1 Onboarding Discovery** (`/onboarding/discover`): làm hoặc bỏ qua để chọn **1 Active Goal** (`fresher-se-core` chế độ `se_adaptive` hoặc 1 chuyên ngành) tại `/domains` (lưới `3+2` thẻ 3D, thẻ đang chọn đảo nền `#14532D`, thanh **Two-Pod Floating Rail** căn giữa dọc).
2. **Adaptive Placement (`INV-SEQ-05` <= 50% cap) hoặc Bỏ qua bền vững (`placement/skip`):** Làm `/domains/backend/placement` (thử chọn đáp án đúng và `"Chưa chắc chắn"`). Cho thấy Placement cấp tối đa `50%` và bật `placement_cleared` mở bài con nhưng vẫn giữ `Deep_Probe` (hoặc bấm Bỏ qua để lưu `status="skipped"` đồng bộ mọi thiết bị).
3. **Bản đồ Lộ trình & Plumi Auto-Peek (`/domains/backend/roadmap`):** Chỉ ra linh vật **Plumi** điều phối duy nhất (vòng beacon + bong bóng tự hé mở `6.5s`, lý do sư phạm, hoãn ôn tập 24h `snooze-review`, chuyển lộ trình `Fit Advisor`) cùng `QuickZpdFeedbackBar`.
4. **Chặng 1 — Playbook Doanh nghiệp, TOC ScrollSpy & Interactive SVG Canvas (`/domains/backend/concepts/net-internet/playbook`):**
   - Bấm các node trên **SVG Canvas** (`ArchitectureMotionPlayer`), chạy từng bước hoặc bấm *Mô phỏng sự cố*.
   - Cho thấy **`PlaybookTocCard`** sticky có thanh tiến trình đọc & ScrollSpy 3 trạng thái, nội dung 5 khối (từ khóa + 2 nguồn chuẩn ở Mục 4, thẻ phản tư duy nhất ở `#playbook-sec-5`) và vượt **Server Quick Check (`>= 80%`)** để mở khóa Đào sâu 5 tầng.
5. **Chặng 2 — 5-Depth Focus Studio (`INV-SEQ-05`):**
   - Làm Tầng 1–2 MCQ (giao diện 1 cột tập trung), sau đó lên Tầng 3–5 Tự luận **Split-Pane `5/7`** với 1 bảng tiêu chí Rubric cộng dồn duy nhất (`3` lượt cộng dồn + Socratic AI Tutor; minh họa thẻ *Remediation* khi chạm trần).
   - Chứng minh khóa Lab trước khi đạt **`depth >= 0.75 AND highest_verified_tier >= 5`**.
6. **Chặng 3 — Split-Pane Dark Forest IDE (`#0D1B17`, `/domains/backend/concepts/net-internet/code-sandbox`):**
   - Thử nút **`Chạy thử` (`POST /code-sandbox/run` — chỉ đọc)** không đổi điểm/DB, sau đó **`Nộp bài` (`/submit`)** -> chuyển sang màn hình kết quả nội tuyến **`LabOutcomeView`** đạt `1.00 Mastery` và xem lại ở tab **`Lịch sử nộp bài`** (`/lab-history`). Trình diễn **3 cấp Card Hoàn thành** (Bài tập / Chủ đề / Lĩnh vực 100%).

---

## 3. Cổng Chuyên gia Nội dung (`2-Space CMS` & `Cohort`, 3 phút)

1. Đăng nhập `expert` / `PlumoraDemo#2026` tại `/backoffice/login`. Thanh **Slim Brand Rail** chỉ còn **2 mục chính** (`Quản lý Học liệu CMS` & `Phân tích Lớp học`), cùng **Chuông thông báo duy nhất & Đăng xuất xác nhận 1 bước** ở chân Rail; Header góc phải hiển thị badge tĩnh icon `GraduationCap` + tên chuyên gia.
2. **2-Space CMS URL-Driven (`/backoffice/studio/domains/backend`):**
   - **Không gian 1 (*Domain Workspace*):** Xem `Bản đồ DAG`, `InfoTooltip` nhấn để mở hướng dẫn, nhấn `Kiểm duyệt` (`Readiness Gate` `422`), `Lộ trình mục tiêu` (`se_adaptive` vs `focused_domain`), và nút `"+ Thêm chủ đề"` lưu thẳng `draft` lên server.
   - **Không gian 2 (*Concept Focus Studio*):** Mở một chủ đề, dùng **AI Copilot Staging 4-tab**, xem 4 trụ cột biên soạn (`Playbook`, `SVG DSL` chọn bằng dropdown/chip, `Câu hỏi 5 tầng`, `Code Lab` 3 loại `15/10/8`).
3. **Phân tích Lớp học (`/backoffice/cohort`) & Popover Chuông Rail:** Xem **2 khối tinh gọn** (Biểu đồ 4 bậc Việt hóa `Cơ bản · Áp dụng · Hiểu sâu · Làm chủ` + bảng chi tiết có lọc `"Ưu tiên cải thiện"`) và mở popover thông báo lưu DB có deep-link theo tab.

---

## 4. Cổng Quản trị AI & Hệ thống (`Admin`, 3 phút)

1. Đăng nhập `admin` / `PlumoraDemo#2026` tại `/backoffice/login` (mặc định mở `/backoffice/mlops/observability`, Header hiển thị badge tĩnh icon `ShieldCheck`).
2. **Trung tâm AI Khuyến nghị (`/backoffice/mlops/*` — URL-driven 3 tab):**
   - **Tab `Hiệu quả AI` (`/observability`):** Xem **4 thẻ KPI gọn (`154px`)** hệ màu **Forest Green + Emerald + Water Blue + Earth Brown**, biểu đồ Donut tâm hiển thị tổng số lượt gợi ý (hover xem `%`), và Top Chủ đề tiếng Việt.
   - **Tab `Cập nhật AI (Online RL)` (`/online-rl`):** Giải thích thanh tiến độ ngưỡng lô (`0 → Ngưỡng lô`), lọc `(graph_version, content_version)`, loại bỏ `demo`/`qa_internal` và `KL <= 0.02`.
   - **Tab `Kiểm duyệt & Phiên bản` (`/model-registry`):** Nhấn **Kiểm tra 5 nguyên tắc sư phạm** (`PedagogicalSanityCard`) -> trả **`5/5 Đạt`** trên `gnn_ppo_v6_1_base`; xem `gnn_ppo_v6_1_base` đang chạy (`Critic R² = [0.9582, 0.9654, 0.9738]`, `97.0%` / `99.6%` Zero-Shot), giữ `gnn_ppo_v6_base` cho **1-Click Rollback** và chức năng dọn model `BLOCKED`.
3. **Tài khoản RBAC (`/backoffice/admin/users`) & Pilot Study (`/backoffice/admin/pilot`):** Trình diễn tạo Staff (`BackOfficeFormModal` có ẩn/hiện mật khẩu), thu hồi tức thì (`Ghost-JWT Revocation`) khi khóa/xóa hoặc hạ quyền tài khoản, và xuất file Pilot CSV/JSON đã trung hòa công thức (CWE-1236).
