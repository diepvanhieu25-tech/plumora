# Kế hoạch Nâng cấp Back-Office Craft, Tài khoản Sạch & Mượt hóa Chuyển trang (`Plumora v10.3` — `D-68`)

- **Phiên bản mục tiêu:** `v10.3.0`
- **Nhánh thực thi:** `feat/v10-backoffice-dag-rl-v6`
- **Trạng thái Gate 1:** **APPROVED** (`/goal` ngày `2026-12-08`)
- **Quyết định Kiến trúc liên quan:** `D-68` tại [decisions.md](decisions.md)

---

## 1. Bảng Theo dõi Tiến độ (`Slice Ledger`)

| Slice | Nội dung chính | AC IDs | Trạng thái | Kết quả kiểm chứng |
| --- | --- | --- | --- | --- |
| `SLICE-1` | Đổi tài khoản vận hành sang `admin` / `expert` (`cohort_type='standard'`), xóa bỏ 3 học viên demo (`learner_new`, `learner_foundation`, `learner_api_stage`), gỡ `demo` khỏi Users RBAC & cập nhật toàn bộ backend/frontend/E2E tests | `AC-V103-04` | `DONE` | `ruff` 0, `mypy` 162 files 0, `158/158` Backend pytest PASS; `plumora_dev` & `plumora_test` cleaned (`2` staff `admin`/`expert`, `0` demo learners); Users RBAC updated |
| `SLICE-2` | Floating Top Bar Header (bỏ breadcrumb lặp tiêu đề), nâng độ tương phản & chiều sâu phối màu Back-Office (`#EDF2EF` canvas / Deep Pine `#143C29` focal), gỡ sạch text ghi chú thừa sang `<InfoTooltip />` | `AC-V103-01`..`03` | `DONE` | `index.css` (`#edf2ef`), `BackOfficeAppShell.tsx` Floating Top Bar, `InfoTooltip.tsx`, cleaned `AdminAiCenter`/`Users`/`Pilot`/`Cohort`/`Governance` (`v10_1_backoffice_polish.test.tsx` 7/7 PASS) |
| `SLICE-3` | Fix click toàn thẻ *Kho phiên bản AI*, Copilot báo lỗi chi tiết + đồng bộ Overwrite, SWR Cache (`backofficeCache.ts`), bỏ gọi đồ thị thừa ở `embedded` tabs, giữ `AnimatedCounter` ổn định & fade-in 120ms | `AC-V103-05`..`07` | `DONE` | `copilotBundle.ts` (`warnings` + `persistCopilotOverwriteBundle`), `backofficeCache.ts` SWR 30s wired, `skipGraphFetch` for embedded, `AnimatedCounter` no zero-flash, `bo-panel-enter`; `20/20` Vitest (`84/84`) + `eslint` 0 + `tsc -b && vite build` PASS |
| `SLICE-4` | Rebuild Docker stack, `7/7 ./scripts/ci_check.sh && git diff --check`, `plumora_dev` sạch (`2` tài khoản `admin`/`expert`, `0` demo, `0` mồ côi), Chromium Desktop+Mobile visual/click audit, `ui-design-system.md` Mục 19, Independent Gate 3 4-Axis Review | `AC-V103-08` | `DONE` | Docker `8/8` Healthy; `21/21` Vitest (`87/87`) + `eslint` 0 + `tsc -b` 0 + `7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0; `plumora_dev` = `2` (`admin`, `expert`), `0` demo, `0` mồ côi; Chromium Desktop+Mobile audit (`nestedButtons: 0`, `v6CardSelectedByKlRow: true`, open `InfoTooltip` clamped `118+256 <= 390`, `0px` overflow); `ui-design-system.md` §19; Gate 3 Closure (`100d9042`) **PASS** (`0` P0/P1/P2) |

---

## 2. Tiêu chí Nghiệm thu (`AC-V103-01`..`08`)

- `AC-V103-01`: `<header>` trong `BackOfficeAppShell` dùng Floating Top Bar bo tròn khớp Slim Rail, không còn đường `border-b` cắt ngang, không hiển thị dòng `"Quản trị viên / ..."` trùng lặp tiêu đề trang.
- `AC-V103-02`: Bảng màu `[data-portal="backoffice"]` tách lớp nền `#EDF2EF` / thẻ `#FFFFFF` viền `#C9D6CE` rõ nét; khối trọng tâm dùng `#143C29` và thẻ KPI dùng viền nhấn trên `3px` chuẩn WCAG AA.
- `AC-V103-03`: Gỡ bỏ toàn bộ badge kỹ thuật nội bộ `Nguồn: ...`, đoạn văn giải thích thừa và khối `UsersRbacCohortLegend`; thông tin bổ trợ chỉ nằm sau icon `?` `<InfoTooltip />`.
- `AC-V103-04`: Chỉ seed và vận hành bằng 2 tài khoản nội bộ `admin` và `expert` (`cohort_type='standard'`), xóa hoàn toàn 3 học viên demo; Admin xóa được mọi tài khoản học viên/expert (chỉ khóa `role == 'admin'` và chính mình).
- `AC-V103-05`: Click bất kỳ vùng nào trên thẻ *Kho phiên bản AI* (`registry-model-card-*`) hoặc nhấn `Enter`/`Space` đều chọn đúng model cho `SafetyGateScorecard`; nút xóa tách biệt bằng `stopPropagation`.
- `AC-V103-06`: `copilotBundle.ts` trả về `warnings` chi tiết thay vì nuốt lỗi im lặng; `overwrite_selected` đồng bộ Playbook/DSL/Câu hỏi/Lab chính xác với lựa chọn người dùng.
- `AC-V103-07`: Chuyển trang/tab trong Back-Office phản hồi tức thì `0ms` từ `backofficeCache.ts` (`SWR 30s` + invalidate tự động), không gọi thừa `apiExpertGetDomainGraph` ở `embedded` sub-tabs, `AnimatedCounter` không nhảy từ `0`, nội dung đổi tab fade-in `120ms` (`CLS = 0`).
- `AC-V103-08`: Mọi file production `<= 550 LOC`, `0` `transition-all`, Docker `8/8` Healthy, `7/7 ./scripts/ci_check.sh && git diff --check` PASS, Chromium `0` lỗi/`0px` tràn ngang, và Independent Gate 3 Review `PASS`.
