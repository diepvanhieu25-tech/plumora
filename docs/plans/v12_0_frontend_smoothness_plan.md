# Kế hoạch Tối ưu Độ mượt Frontend (`Plumora v12.0` — Frontend Smoothness Pack)

- **Nhánh:** `feat/v12-0-learn-backoffice-overhaul` (tiếp nối `D-83`, **chỉ sửa Frontend — 0 Backend / 0 DB / 0 RL**)
- **Phê duyệt G1:** Người dùng phê duyệt `/goal` triển khai gói tối ưu chuyển trang/tab Frontend để kiểm thử Back-Office (`2026-12-31`), dừng trước **Gate 4** (không commit/push/merge/deploy khi chưa có lệnh duyệt).
- **Ràng buộc:** Giữ nguyên toàn bộ hành vi nghiệp vụ, bảo vệ `v11_9_ux_polish.test.tsx` (`@keyframes pl*` + `prefers-reduced-motion`), giữ file gọn (`<= 550 LOC` mỗi file backend; frontend modular sạch sẽ), kiểm chứng thực tế bằng unit test + Chromium CLS/network audit + `./scripts/ci_check.sh`.

## Bảng Acceptance Criteria (`AC-V12.0-FE-01`..`AC-V12.0-FE-08`)

| Mã AC | WP | Nội dung nghiệm thu | Trạng thái |
| :--- | :--- | :--- | :--- |
| `AC-V12.0-FE-01` | `WP-FE-1` | `index.css` thêm `html { scrollbar-gutter: stable; }` chống nhảy ngang `~15px`; làm mượt `boPanelEnter` (`0.92 -> 1`, `120ms`) / `boSubtabEnter` (`0.94 -> 1`, `100ms`, không `translateY`/`scale`); giữ hợp đồng `plViewEnter`/`plTabPanelEnter` (`opacity: 0`, `backwards`, reduced-motion) với biên độ nhỏ hơn (`4px/140ms`, `3px/120ms`); `useRouter.ts` `pushPath` reset `window.scrollTo({ top: 0, behavior: 'instant' })` khi đổi `pathname`. | [x] |
| `AC-V12.0-FE-02` | `WP-FE-1` | `BackOfficeAppShell.tsx` bỏ `backdrop-blur-sm` trên sticky `<header>` (dùng `bg-surface-bright` sạch); `ExpertDomainsPage.tsx` gỡ lớp `bo-subtab-enter` lồng 2 tầng trên Studio và bỏ `key` ép remount editor khi đổi chủ đề. | [x] |
| `AC-V12.0-FE-03` | `WP-FE-2` | Đọc `backofficeCache` đồng bộ ngay trong `useState(() => ...)` (0-frame skeleton flash) kèm `isCacheFresh(15_000)` cho `AdminAiCenterPage`, `AiLlmMonitorTab`, `AdminPilotStudyPage`, `AdminUsersRbacPage`, `CohortAnalyticsPage`, `useExpertCmsWorkspace`; loại bỏ 2-pass `useEffect` sync `initialTab` ở `AdminAiCenterPage` và `useExpertCmsWorkspace` (chuyển sang React 19 render-time state sync). | [x] |
| `AC-V12.0-FE-04` | `WP-FE-2` | Bổ sung `backofficeCache` (`isCacheFresh(15_000)` + invalidate khi mutation) cho `ExpertQuestionsPage`, `ExpertCodeChallengesPage` (bảo toàn `baselineSnapshot` để `isDirty` khởi đầu `false`, `loadingChallenges` đọc `!getCached`) và `ExpertGovernancePanel` (chỉ fetch `blueprints` khi ở tab `blueprints` hoặc legacy `!mode`); thêm `isLearnerCacheFresh` + `staleTimeMs` (mặc định `0` giữ đúng hợp đồng SWR, cho phép opt-in) trong `useAsyncQuery.ts`. | [x] |
| `AC-V12.0-FE-05` | `WP-FE-3` | Gỡ bỏ forced reflow (`useLayoutEffect` + `ResizeObserver` + `offsetLeft/offsetWidth` + `.bo-sliding-pill` animate `width/height`) trong `SubTabBar.tsx` và `ExpertDomainsToolbar.tsx`, thay bằng active pill CSS thuần GPU-friendly; dọn sạch `.bo-sliding-pill` khỏi `index.css`. | [x] |
| `AC-V12.0-FE-06` | `WP-FE-3` | Tắt `isAnimationActive={false}` trên `<Bar>` của `AiTrainingBufferPanel.tsx` & `CohortCompetencyChart.tsx`; gỡ GSAP `setState` 60fps trong `AnimatedCounter.tsx` (hiển thị số `tabular-nums` tức thì). | [x] |
| `AC-V12.0-FE-07` | `WP-FE-4` | Tạo `frontend/src/__tests__/v12_0_frontend_smoothness.test.tsx` (`7/7` tests) kiểm chứng CSS stability, 0-reflow `SubTabBar`, 0-flash cache hydration, `ExpertGovernancePanel` không gọi thừa `blueprints`, `useAsyncQuery` `staleTimeMs`, `AnimatedCounter` và render-time `initialTab` sync `M-1`; pass `lint`, `typecheck`, `test:unit`, `build`. | [x] |
| `AC-V12.0-FE-08` | `WP-FE-5` | Rebuild container `frontend`, chạy Real Chromium Smoothness Audit (`audit_v12_0_fe_smoothness.cjs`: `0` console/page/5xx, `0px` overflow `1280×800`/`390×844`, `0` gọi API thừa khi quay lại tab trong 15s, **`CLS = 0`**, kiểm tra PNG), pass `./scripts/ci_check.sh && git diff --check` (**7/7 EXIT 0**), và **Independent Gate 3 Round 2 Review `PASS (0C/0H/0M/2L)`**. | [x] |

## Checklist từng Work Package

- [x] **WP-FE-0:** Tạo kế hoạch `v12_0_frontend_smoothness_plan.md` và ghi nhận G1 trong `docs/decisions.md`.
- [x] **WP-FE-1:** `index.css`, `useRouter.ts`, `BackOfficeAppShell.tsx`, `ExpertDomainsPage.tsx`.
- [x] **WP-FE-2:** `AdminAiCenterPage.tsx`, `AiLlmMonitorTab.tsx`, `AdminPilotStudyPage.tsx`, `AdminUsersRbacPage.tsx`, `CohortAnalyticsPage.tsx`, `useExpertCmsWorkspace.ts`, `useDagTopologyEditor.ts`, `ExpertQuestionsPage.tsx`, `ExpertCodeChallengesPage.tsx`, `ExpertGovernancePanel.tsx`, `learnerQueryCache.ts`, `useAsyncQuery.ts`.
- [x] **WP-FE-3:** `SubTabBar.tsx`, `ExpertDomainsToolbar.tsx`, `AiTrainingBufferPanel.tsx`, `CohortCompetencyChart.tsx`, `AnimatedCounter.tsx`.
- [x] **WP-FE-4:** `v12_0_frontend_smoothness.test.tsx` (`7/7`) + `lint` + `typecheck` + `test:unit` (`57/57`, `287/287`) + `build` (`8.54s`).
- [x] **WP-FE-5:** Rebuild `frontend` container, Chromium Smoothness Audit + đọc 3 PNG, `./scripts/ci_check.sh && git diff --check` (**7/7 EXIT 0**), Gate 3 Round 2 Independent Review (**`PASS`**), cập nhật plan/`decisions.md`/`ACTIVE_SESSION.md`.

## Bằng chứng Nghiệm thu (`2026-12-31`)

- **Chromium Filmstrip & CDP Profiler (`http://localhost:3000` sau rebuild):**
  - Đổi tab Trung tâm AI (Keep-Alive `hidden`): `44 layouts / 64ms` → **`3–4 layouts / 22–31ms`**, **`maxFrame = 17ms` (60fps)**, Recharts SVG giữ nguyên sắc nét (`148×148`, `564×184`).
  - CMS sau 180ms hover + 15ms click: `{"h": 1376, "emptyText": false, "skel": false}` (12 thẻ thật ngay frame đầu, thanh toolbar **1 hàng `56px`**, tự wrap `2xl:flex-nowrap` khi draft/dirty).
  - Cohort sau 180ms hover + 15ms click: `{"h": 2247, "skel": false, "hasKpi": true}`.
  - Learn: `learner-sync-bar` đã gỡ hoàn toàn (`exists: false`).
- **Chromium Smoothness Audit (`audit_v12_0_fe_smoothness.cjs`):** **`V12_0_FE_SMOOTHNESS_AUDIT_PASSED`** — **`CLS: 0`** (`{"total":0,"entries":[]}`), `revisitRedundantHits: 0 []`, `goal-blueprints` trên Readiness tab: `0`, `consoleErrors: []`, `pageErrors: []`, `failed5xx: []`, `0` tràn ngang (`-15px` nhờ `scrollbar-gutter: stable` trên cả `1280×800` & `390×844`).
- **Full CI 7/7 (`./scripts/ci_check.sh && git diff --check`):** EXIT `0` (`4m40s`) — Ruff BE/RL `0`, ESLint `0/0`, `npm audit` `0 vuln`, Mypy BE `223` / RL `26` `0`, `tsc --noEmit` `0`, Backend pytest **`307/307`** (`145.77s`), RL pytest **`30/30`** (`2.20s`), Frontend Vitest **`57/57` files (`289/289` tests)**, Vite build **`8.58s`**, Live integration **`1/1`** (`953ms`), Chromium E2E + negative control PASS, Edge security `403/400/404`, k8s YAML valid.
- **Independent Gate 3 Round 2 (`8d31cf46-4660-4c6f-bca5-5e6dd36c9919`):** **`PASS`** (`0 Critical / 0 High / 0 Medium / 3 Low non-blocking`; `M-1` `cacheEpoch` stale-write guard, `L-1` toolbar wrap guard, `L-2` pause hidden LLM poller đều đã xác nhận xử lý). Dừng trước Gate 4 chờ duyệt commit/PR/merge.
