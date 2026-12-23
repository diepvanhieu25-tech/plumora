# Active Session Memory

- **Project:** Plumora — Adaptive Personalized Learning-Path Recommendation & Management using Graph RL (`GNN-PPO v6.1`).
- **Production Baseline (`main`):** **`Plumora v11.6` (`D-79`, `f81f8d3`)** — historical evidence retained in `docs/decisions.md` & git log.
- **Active Branch:** `feat/v11-7-backoffice-ux-routing-cms-overhaul` (cut from `main` `f81f8d3`) — **uncommitted working tree awaiting Gate 4 approval**.
- **Active Scope — `Plumora v11.7` (`D-80`, `AC-V11.7-01..10`, Gate 1 Approved `2026-12-23` + KPI Forest/Water/Earth Redesign):**
  1. **KPI Card Redesign (`BackOfficeKpiCard.tsx`, `125 LOC`, 16/16 cards):** Hệ màu **Forest Green (`#103B2E` / `#174C3A`) + Emerald (`#27845C`) + Water Blue (`#3986B8`) + Earth Brown (`#A77C52`)** qua CSS variables trong `index.css` (`--color-kpi-*`, `.pl-kpi-card`, `.pl-kpi-spotlight`), bo góc `20px`, inline organic SVG shapes (Spotlight góc dưới-phải, 3 thẻ trắng góc trên-phải), icon Lucide (`Activity`, `CheckCircle2`, `BookOpen`, `Target` trên `AiOverviewTab`) trong hộp pastel mềm, đáp ứng 4/2/1 cột cao bằng nhau (`items-stretch`). **WCAG 2.1 AA:** Chữ phụ `--color-kpi-ink-secondary: #5a6b61` (`5.66:1` trên `#FFFFFF`) & nhãn `Demo/QA` `text-tertiary-dim` (`7.09:1`).
  2. **Rail Single Bell + 1-Step Confirmed Logout + Static Role-Icon Header:** Gỡ `bo-nav-notifications`, đặt duy nhất 1 chuông (`BackOfficeAlertCenter placement="rail"`) và nút Đăng xuất xác nhận 1 bước (`confirm-logout-btn`) ở chân thanh Rail; Header hiển thị **badge tĩnh icon theo vai trò** (`ShieldCheck` Admin / `GraduationCap` Expert).
  3. **Click-Activated `InfoTooltip.tsx` (`mode="click"`, portaled `fixed z-[75]`):** Đưa mô tả quy trình/chú thích dài vào icon ghi chú nhấn để mở (không cắt trong modal cuộn, tự lật lên khi sát đáy, `Escape` capture-phase chỉ đóng popover & trả focus).
  4. **Unified 3-Tier `BackOfficeFormModal.tsx`:** Chuẩn hóa 5 modal form (`CreateDomainModal`, `CreateConceptModal` preview `slug` + `"Sửa mã"`, `DomainManageModal` Vùng nguy hiểm, `AdminCreateStaffModal` ẩn/hiện mật khẩu, `ConceptDeprecateModal`).
  5. **Nền `v11.7` (`D-80`) giữ nguyên & verified:** AI Center URL-driven 3 tab (`/observability` mặc định, `/online-rl`, `/model-registry` gồm `PedagogicalSanityCard`, xóa `CounterfactualDualInspector`); Cohort 2 khối deduplicated; 2-Space CMS URL-driven + 4 bug fixes; `backoffice_notifications.py` (`severity="info"` cho draft CMS, SQL `func.count()`, `resolved_at.is_(None)`, deep `action_url`).
- **Final Verification Evidence (`2026-12-23`):**
  - **Full CI (`./scripts/ci_check.sh`, `task-738`):** **7/7 EXIT 0** (Ruff Backend/RL, ESLint `0/0`, `npm audit 0 vuln`, Mypy `194`+`25`, `tsc --noEmit 0`, Backend pytest **`232 passed`**, RL pytest **`28 passed`**, Frontend unit **`39/39 files, 189/189 tests passed`**, Frontend build **`4.88s`**, live integration `1/1 passed` `509ms`, Chromium E2E `scripts/audit_p3_slice1.cjs` + negative control **PASSED**, Edge Security `403`/`400`/`404` & `X-Request-ID`, k8s YAML valid, `git diff --check` clean).
  - **Docker Stack:** Rebuilt `frontend` (`task-731`, 8/8 containers healthy).
  - **Live Chromium Visual Audit — Single-Line KPI Helpers (`obs_1280`, `obs_1440`, `cohort_1280`, `cohort_1440` inspected via `read_file`):**
    - Tất cả 4 thẻ trên cả 2 trang (`/observability` & `/cohort`) đều **`overflow: 0`, height `[154, 154, 154, 154]`**, **toàn bộ 16/16 đo đạc mô tả đều `h: 17px`, `truncated: false`**, `errors: []`.
  - **Gate 3 Independent 4-Axis Review:**
    - Base `v11.7` (`b2f1c453`): **`PASS (0 P0 / 0 P1 / 0 P2 / 5 P3)`**.
    - Polish Delta (`15aefa21`): **`PASS (0 P0 / 0 P1 / 0 P2 / 2 P3)`**.
    - KPI Card Delta (`0d3c51e8`): Round 1 `0/0/2/4` -> Round 2 **`PASS (0 P0 / 0 P1 / 0 P2 / 0 P3)`**.
- **Gate 4 Status:** **AUTHORIZED (`2026-12-23`)** — User đã phê duyệt commit nhánh `feat/v11-7-backoffice-ux-routing-cms-overhaul`, push, mở PR, chờ CI xanh và merge vào `main`.
