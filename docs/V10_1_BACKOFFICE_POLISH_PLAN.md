# Kế hoạch Thiết kế lại Back-Office, Luồng CMS Tuần tự, Dọn Dữ liệu & Biểu đồ `Plumora v10.1` (`D-66`)

- **Phiên bản mục tiêu:** `v10.1.0` (bổ sung hoàn thiện `v10.0` / `RL v6.0`)
- **Nhánh thực thi:** `feat/v10-backoffice-dag-rl-v6`
- **Trạng thái Gate 1:** **APPROVED** (`/goal đồng ý với đề xuất và có thể lên kế hoạch chi tiết để triển khai` — `2026-12-08`)
- **Quyết định Kiến trúc liên quan:** `D-66` tại [decisions.md](decisions.md)

---

## 1. Bảng Theo dõi Tiến độ (`Slice Ledger`)

| Slice | Nội dung chính | AC IDs | Trạng thái | Kết quả kiểm chứng |
| --- | --- | --- | --- | --- |
| `SLICE-1` | Tài liệu `D-66`; API `DELETE /api/v2/admin/models/{id}` & `POST /cleanup-blocked`; `serialize_admin_user` provenance + `DELETE /api/v2/admin/users/{id}`; tests backend | `AC-V101-01`..`03` | `DONE` | `ruff` 0, `mypy` 0 (162 files), `test_v10_1_backoffice_overhaul.py` PASS |
| `SLICE-2` | Tái thiết kế `BackOfficeAppShell` (Sidebar có chữ thu gọn được, bỏ lặp tiêu đề Topbar), xóa `ZPD Tri-Zone Spectrum` ở `AdminPilotStudyPage`, nhãn tiếng Việt sạch ở `BackOfficeNotificationsPage`, provenance & xóa tài khoản ở `AdminUsersRbacPage` | `AC-V101-04`..`06` | `DONE` | Desktop `1440×900` + Mobile `390×844` PASS, `0` lỗi console, `0px` overflow |
| `SLICE-3` | Phân tách ngữ cảnh Toolbar CMS (`ExpertDomainsToolbar`), `ConceptAuthoringStepper` tuần tự 5 bước + khóa bước 2–5 khi chưa lưu DAG, tách `Goal Blueprints` cấp hệ thống khỏi đơn ngành, dọn hex `v8.0` còn sót trong CMS | `AC-V101-07`..`08` | `DONE` | Vitest `v10_1_backoffice_polish.test.tsx` + Chromium `cms-authoring-stepper` & `gov-submode-*` PASS |
| `SLICE-4` | Sửa `RlLearningCurveChart` bỏ thanh đen nhảy `CLS=0`, bảng màu 5 chuyên ngành `DOMAIN_PALETTE` cho `AiTrainingBufferPanel`, sửa nhãn `v6_base` + nút Xóa model `AiRegistryTab`, rebuild Docker, làm sạch `plumora_dev`, `7/7 ci_check.sh`, Chromium audit & Independent Gate 3 | `AC-V101-09`..`11` | `DONE` | `heightDiff = 0`, `orphan_* = 0`, `4` blocked + `1` stale v5 deleted, `gnn_ppo_v6_base` active; **Gate 3 Closure `4577c077` `PASS` (`0 P0/P1/P2`, `158` BE + `22` RL + `78` FE tests)** |

---

## 2. Định hướng Thiết kế (`unslop` + `ui-ux-pro-max`)

- **Product:** Không gian biên soạn học liệu DAG thích ứng & trung tâm giám sát RL cho chuyên gia và quản trị viên Plumora.
- **Character:** `calm, exact, instrument-grade`.
- **World & Tokens:** Nền giấy kỹ thuật `#f6f8f7`, bề mặt nổi `#ffffff`, viền `1px` `#e2e8e4`, mực `#111e19`, điểm nhấn rừng `#15803d`, bảng màu 5 ngành đồng nhất Web Learn (`Backend #0D7AE0`, `Frontend #15803D`, `DevOps #334155`, `Data Eng #0D9488`, `QA & Test #D97706`).
- **Moments:** (1) Biểu đồ cột ngang 5 màu phân biệt rõ 5 cụm SE & đường cong học mượt `CLS = 0`; (2) Thanh bước biên soạn tuần tự 5 chặng trong CMS.
- **Signature:** Thẻ tầng `[T1]..[T4]` monospace & bước pipeline `1..5`.

---

## 3. Tiêu chí Nghiệm thu (`AC-V101-01`..`11`)

- `AC-V101-01`: `DELETE /api/v2/admin/models/{id}` chặn xóa model `is_active=true` hoặc `gnn_ppo_v6_base` (`409`); xóa sạch candidate `BLOCKED`/cũ khỏi DB + file candidate `.zip` an toàn + đóng thông báo `rl:blocked:*`; `POST /cleanup-blocked` dọn toàn bộ bản `BLOCKED` không active.
- `AC-V101-02`: `GET /api/v2/admin/users` trả thêm `email`, `email_verified`, `auth_provider`; `DELETE /api/v2/admin/users/{id}` chặn tự xóa (`422`) và tài khoản bảo vệ `admin`/`demo` (`409`).
- `AC-V101-03`: Dọn sạch dữ liệu mồ côi (`orphan_users = 0` trong `rl_experience_buffer` & `recommendation_logs`), loại bản ghi tiền-`v6.0` và các bản `BLOCKED`/`v5` dư thừa trong `plumora_dev`.
- `AC-V101-04`: `BackOfficeAppShell` dùng Sidebar có nhãn chữ (thu gọn được) và bỏ lặp tiêu đề Topbar–Hero.
- `AC-V101-05`: Gỡ bỏ hoàn toàn `ZPD Tri-Zone Spectrum` và 3 thẻ mô tả thừa khỏi `AdminPilotStudyPage`.
- `AC-V101-06`: Trang Thông báo dùng nhãn tiếng Việt 100%; trang Tài khoản hiển thị nguồn tài khoản và nút xóa an toàn kèm `SafetyConfirmModal`.
- `AC-V101-07`: Toolbar CMS chỉ hiện `AI Copilot Draft` / `Lưu cấu trúc Đồ thị` ở tab `Đồ thị & Bài giảng`; hiển thị `ConceptAuthoringStepper` 5 bước tuần tự và nhắc lưu Bước 1 khi chủ đề chưa có trên server.
- `AC-V101-08`: Tách biệt rõ `Kiểm duyệt Lĩnh vực` (đơn ngành) với `Khuôn mẫu Mục tiêu SE (Toàn hệ thống 5 cụm)` trong `ExpertGovernancePanel`.
- `AC-V101-09`: `AiTrainingBufferPanel` dùng 5 màu riêng biệt theo `DOMAIN_PALETTE` trên biểu đồ cột ngang dễ đọc.
- `AC-V101-10`: `RlLearningCurveChart` xóa thanh đen `rl-curve-tooltip` gây nhảy giật (`CLS = 0`), chỉ giữ Recharts Tooltip mượt mà; `SafetyAnalyticsCharts` nhận diện đúng `v6_base`.
- `AC-V101-11`: `7/7 ./scripts/ci_check.sh && git diff --check` PASS, Chromium Desktop/Mobile audit `0` lỗi / `0px` tràn ngang, mọi file production `<= 550 LOC`, và Gate 3 Independent 4-Axis Review `PASS`.
