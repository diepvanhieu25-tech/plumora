# Kế hoạch & Tiến độ Tái cấu trúc Back-Office Plumora

- **Nhánh thực hiện:** `fix/expert-studio-domains-ux-and-bugs`
- **Cập nhật lần cuối:** 2026-12-04 02:38 (`GMT+7`)
- **Trạng thái tổng thể:** Hoàn thành toàn bộ cả Giai đoạn 1 (AI Center & Clean UX) lẫn Giai đoạn 2 (Gom CMS 5 tab, Modal tạo mới tự sinh `slug`, Quét Kiểm duyệt Tự động & Trung tâm Thông báo/Cảnh báo Back-Office) — Đã kiểm chứng `7/7 ./scripts/ci_check.sh` Exit 0 + Audit Chromium Desktop/Mobile PASS + PostgreSQL Live sạch.

---

## 1. Các quyết định đã được chốt

1. **Bỏ hẳn mục `Hạ tầng & Outbox / DLQ` khỏi Back-Office:** Xóa `AdminSystemHealthPage` và các thẻ hạ tầng dev (`LlmGatewayMonitorCard`, v.v.) khỏi giao diện quản trị và thanh điều hướng. (Vẫn giữ nguyên API backend `/api/v2/admin/system-health` phục vụ kiểm thử tự động và giám sát Docker/CLI).
2. **Gộp 3 trang RL rời rạc thành 1 `Trung tâm AI Khuyến nghị` (`AdminAiCenterPage`) với 3 tab tuần tự:**
   - **Tab 1 — Hiệu quả & Kiểm thử:** Chỉ giữ 4 KPI cốt lõi bằng tiếng Việt dễ hiểu, phân bổ chế độ học, Top chủ đề ưu tiên và **1 công cụ duy nhất** để kiểm thử *What-If* & 3 nguyên tắc sư phạm (bỏ các bảng log thô và bỏ bản kiểm thử trùng lặp `PolicyInspectorPanel`).
   - **Tab 2 — Cập nhật AI (Online RL):** Tiến độ gom dữ liệu thật đồng nhất 1 nguồn đếm, điều kiện kích hoạt rõ ràng (`batch_size 16–2048`, `KL <= 0.05` có thông báo validation), bỏ bảng log `recent_transitions` và các chỉ số kỹ thuật dev (`behavior_prob > 0`, `by_graph_version`).
   - **Tab 3 — Kiểm duyệt & Phiên bản:** Đối sánh an toàn dễ hiểu, lọc/tìm phiên bản AI mượt mà, sửa triệt để modal `Kích hoạt` & `1-Click Rollback` (dùng `SafetyConfirmModal` báo lỗi trực tiếp trong modal), gập gọn biểu đồ học & bảng đối sánh khoa học phục vụ báo cáo đồ án.
3. **Bổ sung `Tìm chủ đề` & sửa lỗi `Tìm tài khoản`:**
   - Thêm ô tìm chủ đề tức thì theo tên/mã ở *Đồ thị & Bài giảng*, *Câu hỏi 5 Tầng*, *Bài tập Code Sandbox* và *Phân tích Lớp học*.
   - Tách rõ nút **`+ Thêm chủ đề`** khỏi thanh tìm kiếm; gập gọn mặc định bảng **`Danh sách cạnh tiên quyết`** (chỉ tự mở khi đồ thị có chu trình cần gỡ).
   - Nâng cấp `GET /api/v2/admin/users?q=` tìm kiếm trực tiếp phía máy chủ để không bị cắt sót khi danh sách lớn.
4. **Chuẩn hóa Thông báo & Pop-up toàn Back-Office:**
   - Chuyển Global Toast lên góc **trên-phải (`top-4 right-4`)**, có thanh tiến trình đếm ngược thực & tạm dừng khi rê chuột, truyền `onNotify` xuống tất cả màn hình Back-Office.
   - Bổ sung nút đóng `X` (`onDismiss`) tách bạch khỏi `Thử lại` trên `StatusAlertBanner`.
   - Chuẩn hóa toàn bộ hộp thoại xác nhận qua `SafetyConfirmModal` (hỗ trợ `Esc`, bấm nền ngoài an toàn, hiển thị `errorMessage` ngay trong modal) và sửa lỗi đổi state trước khi xác nhận trong `BackOfficeAppShell`.
5. **Dọn sạch dữ liệu test rác trong PostgreSQL live:** Xóa tài khoản test tự động (`p3e2e_*`, `p3live_*`, `p3_*`, v.v.) trong `auth_svc.users`, các bản ghi `model_registry` giả (`f10_*` và candidate mất file `.zip`), và làm sạch mẫu buffer rác để đồng bộ số liệu thật.

---

## 2. Bảng Tiến độ Thực hiện

| # | Hạng mục | Phạm vi file / thành phần chính | Trạng thái | Kết quả / Ghi chú |
|---|----------|----------------------------------|:----------:|-------------------|
| **1** | **Backend: Tìm kiếm Users & Đồng bộ số đếm Buffer** | `backend/app/modules/auth/{router.py,services/admin_users.py}`, `backend/app/modules/recommendation/services/rl_diagnostics.py`, `backend/tests/test_v5_stage2_backoffice_and_crud_rl_safety.py` | **Hoàn thành** | Đã thêm `?q=` + `total` chính xác; sửa `total_buffer_samples` dùng `COUNT(*)`; `ruff` (0) & `mypy --strict` (151 files, 0) đạt chuẩn. |
| **2** | **Chuẩn hóa Toast, AlertBanner & SafetyConfirmModal** | `frontend/src/components/ui/{Toast.tsx,StatusAlertBanner.tsx,SafetyConfirmModal.tsx}`, `frontend/src/App.tsx` | **Hoàn thành** | Toast chuyển `top-4 right-4` (`z-[70]`) + đếm ngược thực + hover pause; `StatusAlertBanner` có `onDismiss`; `SafetyConfirmModal` hỗ trợ `defaultReason` & `errorMessage`. |
| **3** | **Bỏ Hạ tầng & Hợp nhất 3 trang RL thành `Trung tâm AI Khuyến nghị`** | Xóa `AdminSystemHealthPage`, `LlmGatewayMonitorCard`, `PolicyInspectorPanel`, `TrainingDataQualityGateCard`, `AdminOnlineRlPage`, `AdminModelRegistryPage`, `AdminRlObservabilityPage`; tạo `AdminAiCenterPage.tsx` + `AiOverviewTab.tsx` + `AiTrainingTab.tsx` + `AiRegistryTab.tsx`; cập nhật `router.ts`, `BackOfficeAppShell.tsx`, `SafetyGateScorecard.tsx` | **Hoàn thành** | Sidebar Admin còn đúng 7 mục (`bo-nav-health` = 0); 3 tab hợp nhất hoàn chỉnh bằng tiếng Việt dễ hiểu; lỗi `Kích hoạt`/`1-Click Rollback` hiển thị trực tiếp trong `SafetyConfirmModal`; bảng `SafetyGateScorecard` đã cân đối cột khi tên phiên bản dài. |
| **4** | **Tìm chủ đề, Dọn Expert Studio, Users RBAC & Pilot Study** | `ExpertDagCanvas.tsx`, `ExpertDomainsToolbar.tsx`, `ExpertDomainsPage.tsx`, `ExpertQuestionsPage.tsx`, `ExpertCodeChallengesPage.tsx`, `CohortAnalyticsPage.tsx`, `AdminUsersRbacPage.tsx`, `AdminPilotStudyPage.tsx`, `useExpertDomainConcepts.ts`, `adminApi.ts` | **Hoàn thành** | Đã thêm tìm chủ đề tức thì ở 4 màn hình Expert/Cohort, ẩn form `+ Thêm chủ đề` & gập *Danh sách cạnh tiên quyết* theo mặc định, nối `?q=` server-side cho Users, thêm thanh 3 mục tiêu ở Pilot Study và tinh chỉnh `<select>` responsive trên Mobile `390px`. |
| **5** | **Dọn sạch dữ liệu test rác trong PostgreSQL Live** | `plumora-postgres` (`auth_svc.users`, `rec_ai_svc.model_registry`, `rec_ai_svc.rl_experience_buffer`, `assess_svc.*`) | **Hoàn thành** | Đã xóa sạch toàn bộ tài khoản test tự động (`p3e2e_*`, `p3live_*`...); DB live giữ nguyên `19` tài khoản thật/pilot/demo (`0` tài khoản rác), `3` model (`gnn_ppo_v5_base` active) và `149` mẫu buffer thật. |
| **6** | **Cập nhật Test, Rebuild Docker & Kiểm chứng toàn diện** | `test_remediation_batch3_red.py`, `portal_rbac_routing.test.tsx`, `p3_slice3_ui.test.tsx`, `v5_stage2_backoffice_ui.test.tsx`, `v6_ui_motion_and_syntax.test.tsx`, `backoffice_clean_ux.test.tsx`, `scripts/audit_p3_slice1.cjs`, `./scripts/ci_check.sh`, Chromium Live Check | **Hoàn thành** | `ruff` (0), `eslint` (0), `npm audit` (0), `mypy --strict` (151 backend + 20 RL, 0), `tsc --noEmit` (0), `130/130` Backend, `17/17` RL, `14/14` Frontend unit (`49/49`) + `1/1` Integration, `./scripts/ci_check.sh && git diff --check` **7/7 Exit 0**, mọi file `<= 536 LOC`, Chromium Desktop (`1280×800`) & Mobile (`390×844`) `0px` overflow / `0` console error. |
| **7** | **Giai đoạn 2: Gom CMS 1 mục sidebar, Modal tạo mới, Quét Tự động & Alert Center** | `BackOfficeAppShell.tsx`, `ExpertDomainsPage.tsx`, `useExpertCmsWorkspace.ts`, `ExpertQuestionsPage.tsx`, `ExpertCodeChallengesPage.tsx`, `CmsCreateModals.tsx`, `slugify.ts`, `useBackOfficeAlerts.ts`, `BackOfficeAlertCenter.tsx`, `CmsAuditSummaryStrip.tsx` | **Hoàn thành** | Sidebar Admin còn **5 mục** (Expert còn **2**); 5 tab CMS hợp nhất (*Đồ thị & Bài giảng*, *Sơ đồ Động*, *Câu hỏi 5 Tầng*, *Bài tập Code Lab*, *Kiểm duyệt & Blueprints*); Modal tạo Lĩnh vực/Chủ đề tự sinh `slug` tiếng Việt; Quét tự động phát hiện thiếu 5 trụ cột / `BLOCKED` / `retrain_recommended`; Topbar có chuông `Cảnh báo` lưu bền thông báo/lỗi trong phiên. |

---

## 3. Tiêu chí Nghiệm thu sau khi Hoàn tất

- Sidebar Back-Office role Admin chỉ còn **7 mục rõ ràng** (`Trung tâm AI Khuyến nghị`, `Tài khoản & Phân quyền`, `Thực nghiệm Người dùng (Pilot)` và 4 mục `Biên soạn & Lớp học`); tuyệt đối **không còn** `Hạ tầng & Outbox / DLQ`.
- Toàn bộ 3 tab của `Trung tâm AI Khuyến nghị` dùng **tiếng Việt dễ hiểu**, không chứa tên bảng DB nội bộ, không lặp công cụ *What-If*, không lộ log/cấu trúc dev thô, nút `Kích hoạt` & `1-Click Rollback` hiển thị lỗi ngay trong modal nếu gặp sự cố và bắn Toast chuẩn khi thành công.
- Chức năng **Tìm chủ đề** hoạt động tức thì ở Expert Studio & Cohort Analytics; chức năng **Tìm tài khoản** tìm được chính xác `admin_demo`, `expert_demo`, người dùng `pilot` bất kể tổng số dòng trong DB.
- Mọi hộp thoại đều đóng được bằng phím `Esc` và bấm nền ngoài; Toast hiển thị đồng nhất ở góc trên-phải trên tất cả trang Back-Office.
- Bộ kiểm thử `./scripts/ci_check.sh && git diff --check` chạy qua toàn bộ **7/7 bước (Exit 0)** và không vi phạm giới hạn `<= 550 LOC/file`.
