# Kế hoạch Chuẩn hóa Bộ màu Back-Office & Tái thiết kế Bố cục CMS 2 Không gian (`Plumora v10.4` — `D-69`)

- **Phiên bản mục tiêu:** `v10.4.0`
- **Nhánh thực thi:** `feat/v10-backoffice-dag-rl-v6`
- **Trạng thái Gate 1:** **APPROVED** (Chủ dự án chốt Option A1 Charcoal Rail & A2 Kiến trúc CMS 2 Không gian + Neutral Graphite ngày `2026-12-08`)
- **Quyết định Kiến trúc liên quan:** `D-69` tại [decisions.md](decisions.md)

---

## 1. Bảng Theo dõi Tiến độ (`Slice Ledger`)

| Slice | Nội dung chính | AC IDs | Trạng thái | Kết quả kiểm chứng |
| --- | --- | --- | --- | --- |
| `SLICE-1` | Hệ màu **Neutral Graphite** (`#F7F8FA` / `#FFFFFF` / `#E5E7EB` + Single Accent `#15803D`), **Option A Static Charcoal Rail** (`#111827`, `#16A34A` active, 0 glow), gộp **Unified Single-Row Top Bar** (`h-14` chứa Page Title), bỏ viền KPI cầu vồng & color soup trên `AiOverviewTab`, `AdminUsersRbacPage`, `AdminPilotStudyPage`, `CohortAnalyticsPage`, `AdminAiCenterPage`, `AiTrainingTab`, `SafetyGateScorecard`, `AiRegistryTab`, `InfoTooltip`, `BackOfficeLoginPage`, `.pl-data-table` & biểu đồ | `AC-V104-01`..`03` | `DONE` | `[data-portal="backoffice"]` & `BackOfficeLoginPage` (`#F7F8FA`/`#111827`/`#E5E7EB`/`#15803D`); `[data-portal="learner"]` nguyên vẹn; `0` viền `border-t-[3px]` & `0` `transition-all` |
| `SLICE-2` | Tái thiết kế CMS thành **2 Không gian độc lập**: **Domain Workspace** (1 thanh Toolbar gọn gồm Domain Switcher `<select>` + 3 tab `Bản đồ DAG` / `Kiểm duyệt` / `Khuôn mẫu Mục tiêu`; thẻ chủ đề tối giản 3 dòng, click đúp vào Studio; Inspector gọn không lặp checklist 5 dòng + chip/select tiên quyết) ↔ **Concept Focus Studio** (1 Header `← Lĩnh vực / Chủ đề ▾ / Xuất bản`, lưới 2 cột gồm **Left Checklist Rail `224px`** + Editor toàn chiều rộng) | `AC-V104-04`..`06` | `DONE` | `ExpertDomainsToolbar` (1 hàng `1440px`, không tràn `390px`), `ExpertDagCanvas` (3 dòng, no nested interactive), `ExpertNodeInspectorPanel`, `ExpertGovernancePanel` (`mode`), `ConceptAuthoringStepper` (`224px` rail), `ExpertDomainsPage` |
| `SLICE-3` | Cập nhật tests + `v10_4_cms_redesign.test.tsx` + `audit_p3_slice1.cjs`, rebuild Docker, Chromium Desktop (`1440×900`) & Mobile (`390×844`) 8 ảnh kiểm tra trực quan, `7/7 ./scripts/ci_check.sh && git diff --check`, `plumora_dev` sạch (`admin`/`expert`, `0` demo, `0` mồ côi), `ui-design-system.md` §20, Independent Gate 3 4-Axis Review | `AC-V104-07` | `DONE` | Docker `8/8` Healthy; `21/21` Vitest (`89/89`) + `eslint` 0 + `tsc` 0 + `7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0 (`158/158` Backend pytest, `22/22` RL pytest, `1/1` live integration, `audit_p3_slice1.cjs`); `plumora_dev` = `2` (`admin`,`expert`), `0` demo, `0` mồ côi; `8/8` PNG (`00`..`07`) `0px` overflow / `0` console errors; `ui-design-system.md` §20; Gate 3 Closure (`4157bd87`) **PASS** (`0` P0/P1/P2) |

---

## 2. Tiêu chí Nghiệm thu (`AC-V104-01`..`07`)

- `AC-V104-01`: Toàn bộ bề mặt `[data-portal="backoffice"]` dùng **Cool Neutral Graphite** (`#F7F8FA` canvas, `#FFFFFF` thẻ, `#E5E7EB` viền, chữ `#111827`/`#4B5563`/`#6B7280`, 1 accent `#15803D`); không còn nền/viền ám xanh lá, không ảnh hưởng `[data-portal="learner"]`.
- `AC-V104-02`: Sidebar Rail (`BackOfficeAppShell`) theo **Option A Static Charcoal** (`#111827`, `w-[64px]`, `lg:rounded-2xl`, active `#16A34A` **0 glow**); `<header>` là **Single-Row Top Bar (`h-14`)** chứa luôn tên trang bên trái và Chuông + Tài khoản bên phải.
- `AC-V104-03`: Toàn bộ thẻ KPI (`AiOverviewTab`, `AdminUsersRbacPage`, `AdminPilotStudyPage`, `CohortAnalyticsPage`) là thẻ trắng sạch đồng nhất không còn viền `border-t-[3px]` cầu vồng hay vòng tròn icon tô màu; bảng Users & danh sách không lạm dụng pill màu đặc.
- `AC-V104-04`: Trang CMS ở **Domain Workspace** chỉ còn **1 thanh điều khiển ngang** gồm Domain Switcher `<select>` (`+ Lĩnh vực`), 3 tab (`Bản đồ DAG`, `Kiểm duyệt`, `Khuôn mẫu Mục tiêu`) và nút `AI Copilot` / `Lưu đồ thị` (chỉ ở `Bản đồ DAG`); ẩn hoàn toàn 4 bước Studio khỏi thanh trên.
- `AC-V104-05`: Thẻ chủ đề trên DAG (`ExpertDagCanvas`) tối giản tối đa 3 dòng (1 chấm trạng thái), hỗ trợ click đúp mở Studio; Inspector (`ExpertNodeInspectorPanel`) gọn nhẹ, không lặp `ConceptPublishChecklistCard`, dùng chip đã chọn + `<select>` thêm tiên quyết.
- `AC-V104-06`: **Concept Focus Studio** (`playbook` / `diagram` / `questions` / `code`) ẩn `ExpertDomainsToolbar`, hiển thị Studio Top Bar (`← {domainTitle}` + Concept `<select>` + Publish/Unpublish) và lưới **Left Checklist Rail `224px`** (4 trụ cột + tiến độ xuất bản) + Editor toàn chiều rộng.
- `AC-V104-07`: Mọi file production `<= 550 LOC`, `0` `transition-all`, `7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0, Docker `8/8` Healthy, Chromium Desktop+Mobile `0` lỗi/`0px` tràn ngang, `plumora_dev` sạch, Independent Gate 3 4-Axis Review `PASS`.
