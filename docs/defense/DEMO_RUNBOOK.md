# Kịch bản Trình diễn & Bảo vệ Đồ án Plumora (`v11.2` — `D-75`)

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

1. Mở [http://localhost:3000/](http://localhost:3000/) (`PUB-01`, nền editorial xanh `#F3F8F4`): giới thiệu bản sắc *Plumule*, nút CTA trực tiếp tới Web Learn và đường cong *Ebbinghaus* tương tác (`Recharts`).
2. Mở `/how-it-works`, `/curriculum`, `/about`: trình bày mô hình **14 đặc trưng/nút**, **ZPD Fatigue + Ebbinghaus Guardrail**, chuỗi tuần tự `Playbook → 5-Depth → Engineering Lab`, **33 khái niệm SE (5 cụm)** và kiến trúc **4 Microservices + 4 PostgreSQL Schemas + Redis 7**.

---

## 2. Hành trình Học viên Cá nhân hóa (`Modern Calm Web Client`, 5 phút)

1. Đăng ký học viên mới tại `/register` -> tự động vào **Bước 1 Onboarding Discovery** (`/onboarding/discover`): làm hoặc bỏ qua để chọn **1 Active Goal** (`fresher-se-core` chế độ `se_adaptive` hoặc 1 chuyên ngành) tại `/domains`.
2. **Adaptive Placement (`INV-SEQ-05` <= 50% cap):** Làm `/domains/backend/placement` (thử chọn đáp án đúng và `"Chưa chắc chắn"`). Cho thấy Placement cấp tối đa `50%` và bật `placement_cleared` mở bài con nhưng vẫn giữ `Deep_Probe`.
3. **Bản đồ Lộ trình & Plumi Single-Orchestrator (`/domains/backend/roadmap`):** Chỉ ra linh vật **Plumi** điều phối duy nhất (lý do sư phạm, `planned_next_steps`, hoãn ôn tập 24h `snooze-review`, chuyển lộ trình `Fit Advisor`) cùng `QuickZpdFeedbackBar`.
4. **Chặng 1 — Playbook Doanh nghiệp & Interactive SVG Canvas (`/concepts/net-internet/playbook`):**
   - Bấm các node trên **SVG Canvas** (`ArchitectureMotionPlayer`), chạy từng bước hoặc bấm *Mô phỏng sự cố*.
   - Cho thấy phần lý thuyết 5 khối (từ khóa + 2 nguồn chuẩn ở Mục 4, thẻ phản tư duy nhất ở `#playbook-sec-5`) và vượt **Server Quick Check (`>= 80%`)** để mở khóa Đào sâu 5 tầng.
5. **Chặng 2 — 5-Depth Focus Studio (`INV-SEQ-05`):**
   - Làm Tầng 1–2 MCQ (giao diện 1 cột tập trung), sau đó lên Tầng 3–5 Tự luận **Split-Pane `5/7`** với 1 bảng tiêu chí Rubric cộng dồn duy nhất (`3` lượt cộng dồn + Socratic AI Tutor; minh họa thẻ *Remediation* khi chạm trần).
   - Chứng minh khóa Lab trước khi đạt **`depth >= 0.75 AND highest_verified_tier >= 5`**.
6. **Chặng 3 — Split-Pane Engineering Lab IDE (`/concepts/net-internet/code-sandbox`):**
   - Thử nút **`Chạy thử` (`POST /code-sandbox/run` — chỉ đọc)** không đổi điểm/DB, sau đó **`Nộp bài` (`/submit`)** -> chuyển sang màn hình kết quả nội tuyến **`LabOutcomeView`** đạt `1.00 Mastery` (không popup modal). Thử vào lại bài đã đạt để trình diễn `ConceptModeBanner` 1 dòng & tự luyện không tụt điểm.

---

## 3. Cổng Chuyên gia Nội dung (`2-Space CMS` & `Cohort`, 3 phút)

1. Đăng nhập `expert` / `PlumoraDemo#2026` tại `/backoffice/login`. Sidebar gọn **3 mục** (`CMS`, `Phân tích Lớp học`, `Thông báo`).
2. **2-Space CMS (`/backoffice/studio/domains`):**
   - **Không gian 1 (*Domain Workspace*):** Xem `Bản đồ DAG`, nhấn `Kiểm duyệt` (cổng `Readiness Gate` `422` chặn miền thiếu trụ cột), `Khuôn mẫu Mục tiêu` (`se_adaptive` vs `focused_domain`), và chạy `Shadow Topology Check`.
   - **Không gian 2 (*Concept Focus Studio*):** Mở một chủ đề, dùng **AI Copilot**, xem 4 trụ cột biên soạn (`Playbook`, `SVG DSL`, `Câu hỏi 5 tầng`, `Code Lab` 3 loại `15/10/8`).
3. **Phân tích Lớp học (`/backoffice/cohort`) & Thông báo (`/backoffice/notifications`):** Xem Heatmap 4 bậc 30 ngày, *failure hotspots* và danh sách cảnh báo lưu DB có deep-link theo tab.

---

## 4. Cổng Quản trị AI & Hệ thống (`Admin`, 3 phút)

1. Đăng nhập `admin` / `PlumoraDemo#2026` tại `/backoffice/login` (mặc định mở `/backoffice/mlops/observability`).
2. **Trung tâm AI Khuyến nghị (`/backoffice/mlops/*`):**
   - **Tab `Hiệu quả AI` (`/observability`):** Xem KPI thẻ vòng cung góc trên-phải, phân bổ chế độ học trên Donut Chart và Top Chủ đề được ưu tiên.
   - **Tab `Cập nhật AI (Online RL)` (`/online-rl`):** Giải thích thanh tiến độ ngưỡng lô, lọc `(graph_version, content_version)`, loại bỏ `demo`/`qa_internal` và `KL <= 0.02`.
   - **Tab `Kiểm duyệt & Phiên bản` (`/model-registry`):** Nhấn **Kiểm tra 5 nguyên tắc sư phạm** -> trả **`5/5 Đạt`** trên `gnn_ppo_v6_1_base` (bao gồm `placement_cleared_depth50_probe_guard`); xem `gnn_ppo_v6_1_base` đang chạy (`Critic R² = [0.9582, 0.9654, 0.9738]`, `97.0%` / `99.6%` Zero-Shot), giữ `gnn_ppo_v6_base` cho **1-Click Rollback** và chức năng dọn model `BLOCKED`.
3. **Tài khoản RBAC (`/backoffice/admin/users`) & Pilot Study (`/backoffice/admin/pilot`):** Trình diễn thu hồi tức thì (`Ghost-JWT Revocation`) khi khóa/xóa tài khoản và xuất file Pilot CSV/JSON đã trung hòa công thức (CWE-1236).
