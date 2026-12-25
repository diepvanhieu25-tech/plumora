# Hệ thống Thiết kế Giao diện Plumora (`UI Design System v11.9`)

Phiên bản hiện hành: **`11.9.0`** — **Vibrant Emerald `#15803D` Bento (Learn/Public), OTP 6 Số Thuần, Plumi Discovery 1 Luồng & Back-Office `v11.9` (`D-73`, `D-78`..`D-82`)**.

---

## 1. Nguyên tắc Cốt lõi & Kiến trúc Token (`Single Source of Truth`)

1. **Tuyệt đối không hardcode mã màu (`0` hex / `0` `rgb()` trong UI components):** Mọi màu giao diện và đồ thị khai báo tập trung tại [frontend/src/index.css](../frontend/src/index.css) và [chartTheme.ts](../frontend/src/components/ui/chartTheme.ts), được bảo vệ tự động bởi `frontend_architecture_guard.test.ts` (logo Google OAuth tách riêng tại `googleLogoPaths.ts`).
2. **100% SVG Vector Icons + 6 Ảnh Lĩnh vực Nano Banana (`256×256` WebP) & 0 Unicode Emoji (`INV-UI-01`):** Cấm emoji trên toàn bộ màn hình Public, Learn và Back-Office. Cổng Learn dùng Phosphor `weight="regular"` cho điều hướng/KPI/Rail, 6 ảnh 3D `domain-*.webp` nền trắng (`mix-blend-multiply`) cho 5 cụm SE + SE Core (`DomainClusterArt.tsx`), và `lucide-react` cho các thao tác Focus Mode.
3. **Typography Cục bộ (`frontend/src/fonts.css`):** `Be Vietnam Pro` (UI/body tiếng Việt), `Newsreader` (tiêu đề editorial Public), `JetBrains Mono` (code IDE, thông số kỹ thuật, badge).
4. **Ngân sách & An toàn chuyển động:** Tối đa `<= 550 LOC/file`, không dùng `transition-all` trên Back-Office, tôn trọng `prefers-reduced-motion`, mọi trang đạt **`0px` tràn ngang tại Mobile `390×844`** và tương phản **`WCAG 2.1 AA`**.

---

## 2. Phân tách Bảng màu & Ngữ cảnh 3 Cổng

| Cổng ứng dụng | Bộ chọn CSS | Ngôn ngữ Thiết kế & Bảng màu |
| :--- | :--- | :--- |
| **1. Public Showcase** (`/`, `/how-it-works`, `/curriculum`, `/about`) | `[data-portal="public"]` | **Editorial Crisp Emerald — Phương án 2 (đồng bộ Learn `v11.5` `D-78`):** Nền trang **trắng tinh `#FFFFFF`** (`body:has([data-portal="public"])` & `--color-pub-paper`), bề mặt phụ **`#F1F5F3`** (`--color-pub-stone`), viền trung tính **`#E2E8F0`** (`--color-outline-variant`), chữ thân **`#0F172A`** / phụ **`#475569`**, nút CTA chính **`#15803D`** (hover `#166534`), **Hero/Footer/Lab tối Deep Emerald `#14532D`** kèm CTA trắng **`#FFFFFF`** chữ `#14532D` và điểm nhấn nhỏ **`#FBBF24`**; nhấn phụ `#DCFCE7` / `#BBF7D0` / `#86EFAC` / `#16A34A`; màn hình Auth Học viên (`/login`, `/register`, `/verify-email`) đồng bộ cùng bảng màu này. |
| **2. Web Client Học viên** (`/login`, `/register`, `/onboarding/discover`, `/domains/*`) | `[data-portal="learner"]` | **Vibrant Emerald `#15803D` Bento (`v11.5` `D-78`):** **(60%)** Nền trang (`body:has([data-portal="learner"])` & shell) **trắng tinh `#FFFFFF`**, thân card `#FFFFFF` tách lớp bằng viền trung tính **`#E2E8F0`** + bóng đổ đa tầng, vùng thông tin dưới của thẻ lĩnh vực dùng **`#F1F5F3`** để nổi thông tin rõ hơn; chữ tương phản cao **`#0F172A`** / **`#475569`** / **`#64748B`**. **(30%)** Xanh ngọc lục bảo tươi **`#15803D` → `#166534`** (khớp `@theme --color-primary` trong `index.css`) cho Floating Rail, Hero *"Nhiệm vụ tiếp theo"*, avatar Header và nút CTA chính (chữ `#FFFFFF`, nhấn vàng `#FBBF24`). **(10%)** KPI dùng **vòm góc cong bám sát mép trên–trái card (`rounded-br-[28px]`)** chứa icon (`#15803D` / `#0369A1` / `#B45309`); thẻ lĩnh vực **bỏ hoàn toàn line màu trên đỉnh**, chia 2 vùng rõ ràng: **trên nền trắng tinh `#FFFFFF` tôn ảnh 3D (`mix-blend-multiply`) + dưới `#F1F5F3` tách thông tin** (`BE` `#15803D`, `FE` `#C2410C`, `OPS` `#0F766E`, `DE` `#1D4ED8`, `QA` `#B45309`). **0% tím Indigo, 0% neon lime `#B5E930`, 0% blur glow, 0% `AI Adaptive`**. **Lưới `3 + 2` đồng nhất (`lg:grid-cols-3`)**, không cắt `…` (`line-clamp`/`truncate`), DAG 4 cột vừa `1280px`, Playbook 8 cột, DepthProbe `409` tiếng Việt sạch, Code Lab `#0D1B17` mobile gọn & nút khóa rõ chữ. |
| **3. Back-Office Console** (`/backoffice/*`) | `[data-portal="backoffice"]` | **Modern Calm Light + Slim Brand Rail (`w-[64px]`):** Nền `#F8FAF8`/`#FFFFFF` (`--color-kpi-canvas`), nhấn `#15803D`, KPI tiêu điểm `.pl-kpi-spotlight` (`#103B2E` + `#174C3A`), topbar 1 dòng tối giản kèm badge tĩnh icon theo vai trò (`ShieldCheck` / `GraduationCap`); chuông duy nhất & đăng xuất xác nhận 1 bước nằm ở chân thanh Rail. |

---

## 3. Thành phần Chuyên biệt Đợt `v11.0`

- **Learner Playbook (`LessonPlaybookPage.tsx`):**
  - `ArchitectureMotionPlayer.tsx` + `diagramSvgLayout.ts`: Canvas SVG kiến trúc tương tác (`useId()`, bấm node xem giải thích, chạy từng bước / tiêm lỗi mô phỏng).
  - Tách `## 5.` khỏi Markdown render chính vào block phản tư `#playbook-sec-5` duy nhất (không trùng tiêu đề), kèm `PlaybookQuickCheckPanel.tsx` chấm tại server.
- **5-Depth Focus Studio (`DepthProbePage.tsx`):** Thanh `ConceptModeBanner` 1 dòng thống nhất; bố cục **1 cột tập trung** cho MCQ & tổng kết (dùng `bg-primary` rõ nét), **Split-Pane `5/7` (45/55)** cho Tự luận với 1 danh sách tiêu chí Rubric cộng dồn duy nhất (`rubric-cumulative-checklist`) và nút thoát ở header bar (`abandon-assessment-btn`), kèm `DepthProbeRemediationCard` khi chạm trần.
- **Split-Pane Code Lab & Inline Outcome (`CodeSandboxPage.tsx`):** Khoá chiều cao viewport (`lg:h-[calc(100vh-160px)]`), tách nút **`Chạy thử`** (read-only, phím tắt `Ctrl+Enter`) với **`Nộp bài`** (`useStagedTestRunner`), tô sáng cú pháp PR diff (`InteractiveReviewLabPanel.tsx`), và chuyển sang màn hình kết quả nội tuyến **`LabOutcomeView.tsx`** (đã gỡ bỏ popup `LabCompletionModal`).
- **Back-Office 2-Space CMS & AI Center (`v11.7`–`v11.9`, `D-80`–`D-82`):** Tách riêng **Domain Workspace** (Toolbar 1 hàng, thẻ DAG 3 dòng, Kiểm duyệt, Goal Blueprints) với **Concept Focus Studio** (Sidebar tiến độ `224px` 4 trụ cột + `AI Copilot`, mỗi view/step có URL riêng); **AI Center 4 tab URL-driven** (`/observability` mặc định, `/online-rl`, `/model-registry` gồm `PedagogicalSanityCard` `5/5 Đạt`, và **`/llm` — `Giám sát LLM`** có badge cảnh báo `'!'` khi Circuit Breaker mở / quota `>= 85%` / lỗi trong 1h); **20/20 KPI card** ở 5 màn hình/tab (`AiOverviewTab`, `AiLlmMonitorTab`, `CohortAnalyticsPage`, `UsersRbacKpiStrip`, `AdminPilotStudyPage`) dùng `BackOfficeKpiCard` hệ màu **Forest Green (`#103B2E`) + Emerald (`#27845C`) + Water Blue (`#3986B8`) + Earth Brown (`#A77C52`)** (CSS variables, bo `18px`, gọn `154px`, số `28–32px` tabular, mô tả 1 dòng `truncate`, inline organic SVG corner shapes, icon Lucide trong hộp pastel mềm, lưới 4/2/1 cột); **Chuông duy nhất** (hiện thêm cảnh báo chủ động `llm_ops`) & Đăng xuất xác nhận 1 bước nằm ở chân thanh Rail, Header chỉ hiển thị **badge tĩnh icon theo vai trò + tên + chức danh**; ghi chú quy trình gom vào `InfoTooltip mode="click"`; 5 modal nhập liệu chuẩn hóa qua **`BackOfficeFormModal`** (3 tầng `h-10`, preview `slug` + `"Sửa mã"`, ẩn/hiện mật khẩu, tách Vùng nguy hiểm); phía Học viên hiển thị `rubric-fallback-notice` khi LLM tạm chuyển sang chấm cục bộ.
- **Flush Corner-Arc Domain Cards, Plumi Auto-Peek, Playbook TOC ScrollSpy & 3-Tier Completion Cards (`v11.6`, `D-79`):**
  - **`DomainHubCard` (`3+2`, Inverted Active Card) & Centered Two-Pod Rail:** Giữ lưới `3+2` đồng nhất (`lg:grid-cols-3`, đã bỏ nhánh `horizontal` thừa), bỏ viền dày `border-2 border-brand`; thẻ chuyên ngành đang theo nổi bật nhờ vùng thông tin dưới xanh đậm `bg-brand-deep` (chữ trắng, CTA trắng, chấm nhấn `#FBBF24`, thanh tiến độ vàng), 4 thẻ còn lại giữ `#F1F5F3`; nhãn mã chuyên ngành tăng cỡ bám góc trên-trái (`top-0 left-0 px-4 py-2 min-w-[54px] rounded-br-[22px] text-[13px]`) và `x/y vững` bám góc trên-phải (`top-0 right-0 px-3.5 py-2 rounded-bl-[22px] text-xs`). Thanh `LearnerFloatingRail` là **Two-Pod Floating Dock căn giữa dọc màn hình** (`sticky top-16 h-[calc(100dvh-64px)] justify-center`, `gap-4` giữa 2 pod, `py-4` / `gap-3` giữa các icon).
  - **Plumi Suggestion Beacon & Auto-Peek Bubble (`PlumiCompanionDock`):** Khi có đề xuất chưa đọc ngoài Focus Mode, hiển thị vòng halo `.pl-plumi-beacon` (tắt ở `prefers-reduced-motion`), chấm chỉ báo và bong bóng tự hé mở `6.5s` (`plumi-peek-bubble`) ghi nhớ theo `nudge.key` trong `sessionStorage`; mở popover hoặc bấm `×` sẽ tắt tín hiệu chưa đọc, và tooltip `"Trợ lý Plumi"` tự ẩn khi peek đang mở.
  - **Playbook TOC ScrollSpy (`PlaybookTocCard`):** Gỡ thanh tiến trình `2px` rời khỏi `ConceptWorkspaceBar`; tích hợp nhãn `x/y phần · z%`, thanh `progressbar` `h-1.5` và chỉ báo 3 trạng thái (`passed` tích xanh / `active` highlight xanh nhạt / `upcoming` trung tính) có đường nối dọc ngay trong cột mục lục sticky.
  - **Cấp 1 — Hoàn thành Bài tập / Chặng:** Thẻ trắng `pl-bento-card` với vòm góc xanh `#15803D` (hoặc `#B45309` khi dừng sớm/chưa đạt Tầng 5), 1 tiêu đề + 1 dải 2 chỉ số + 1 thanh hành động duy nhất (không lồng card lặp).
  - **Cấp 2 — Hoàn thành Chủ đề (`TopicCompletionCard`):** Bố cục 2 vùng (trên `#FFFFFF` vòm góc check + mascot/badge + 2 chỉ số lớn `tabular-nums`, dưới `#F1F5F3` chỉ hiển thị tên tiếng Việt của chủ đề mới mở khóa — không lộ `slug`).
  - **Cấp 3 — Hoàn thành Lĩnh vực 100% (`DomainMasteryCelebrationCard`):** Thẻ tôn vinh `#15803D→#166534` có chấm vàng `#FBBF24`, huy hiệu `learn-mastery-badge`, dải 3 chỉ số thành tích & tối đa 2 nút hành động.
- **Nâng cấp UI/UX `v11.8` (`D-81`):**
  - **Xác thực Email thuần OTP 6 số (`EmailVerificationPendingCard`):** Giao diện nhập 6 ô số duy nhất trên 1 tab (khôi phục qua `sessionStorage` sau F5, tự mở khi login `403 EMAIL_NOT_VERIFIED`, email HTML bảng `#14532D` chỉ chứa mã 6 số).
  - **Onboarding 2 Nhánh & Hỏi đáp Plumi 1 Luồng (`DiscoveryIntroView`, `DiscoverySurveyPanel`, `DiscoveryResultsPanel`):** Gỡ bảng 5 dòng & thuật ngữ `"Holland"`/`"RIASEC"`/`"10 câu"`; 4 câu hỏi đơn chọn cùng Plumi (`beginner` ra thẳng Top 3 không radar 0%; `fresher`/`junior+` nối tiếp `Câu 5/9..9/9`).
  - **Hub `/domains` & `/se-roadmap` 2 Pha:** `GoalChangeModal` tuần tự `mode="select_initial"` (footer xếp dọc trên mobile `390px`); khi đang học `SE Toàn diện`, `/domains` hiện Spotlight Card (`Tiếp tục Lộ trình SE Toàn diện`), ẩn bộ lọc `(5)/(0)` và gắn nhãn 5 thẻ `"Thuộc Pha 2 · SE Toàn diện"` + `"Học riêng ngành này"`; `/se-roadmap` tách rõ Pha 1 (6 Core Spine) & Pha 2 (5-Cluster Switcher).
  - **Connected Linear Stepper, Playbook & `QuickZpdFeedbackBar` 2 Hàng:** Đường nối tiến trình trên `ConceptJourneyStepper` & `DepthProbeStepperBar`; `PlaybookReflectionCard` bỏ `<textarea>`, thêm thanh xanh *"Mức độ nắm vững"* & ẩn `RetentionMeter < 50%`; **`QuickZpdFeedbackBar`** chuyển sang **bố cục thẻ 2 hàng (`flex-col gap-3`)**: Hàng 1 tiêu đề + nút `Bỏ qua` tách góc phải, Hàng 2 lưới `grid-cols-3` chữ 1 dòng (`whitespace-nowrap`, `34px` ở cả `1280px` & `390px`), nền `bg-surface-bright` khi `compact`.
  - **Thẻ Hoàn thành Thống nhất & Plumi `520px`:** Gom nút hành động vào footer thống nhất trên `LabOutcomeView` (`Xem lại bài làm` / `Về bản đồ lộ trình`, bỏ `"Chọn chuyên ngành khác"`) & `TopicCompletionCard`; hạ CTA sidebar trùng ở `LessonPlaybookPage`; mở rộng popover **Plumi** lên **`520px`** (desktop rail) / **`480px`** (topbar), `max-h-[min(660px,...)]`, thêm `'dismiss'` ở Focus/Discovery & gỡ `"ZPD"`.
  - **AI Authoring Copilot Staging 2 Cột (`AiAuthoringCopilotDrawer`, `CopilotStagingPreviewTabs`, `CopilotStagingAssessLabEditors`):** Modal rộng 2 cột cho phép sửa inline 4 trụ cột, sinh lại từng trụ cột (`regenerate_pillar`), Dry-Run tại chỗ & lưu nháp 1-click; gỡ badge header trùng, đổi `"Sửa ngành"` -> `"Cài đặt ngành"` và hiện `"Xóa nháp"`.

---

## 4. Sơ đồ Luồng Trải nghiệm 3 Vai trò (`DIAG-UX-FLOW` — `v11.8`)

```mermaid
flowchart TD
    Public(["Public Showcase: / · /how-it-works · /curriculum · /about"]) --> AuthCheck{"Cổng Truy cập?"}

    AuthCheck -- "Học viên (/login · /register · OAuth)" --> OTP["OTP 6 Số Thuần (1 Tab)\nsessionStorage F5 • 403 auto-open"]
    OTP --> Discover["/onboarding/discover — 2 Nhánh\nChọn thẳng 1/6 Blueprint hoặc Plumi 4 câu (+5 câu nhanh)"]
    Discover --> Hub["/domains — Multi-Domain Hub\nSE Spotlight Card • 3+2 Grid • GoalChangeModal tuần tự"]
    Hub -->|"Định vị <= 50% (6 Core Spine) hoặc Skip"| Place["/domains/:domain/placement\nplacement_cleared / status=skipped"]
    Hub --> Roadmap
    Place --> Roadmap["/se-roadmap (2 Pha) hoặc /domains/:domain/roadmap\nGNN-PPO v6.1 + Plumi 520px Auto-Peek"]

    Roadmap --> Playbook["Chặng 1: Playbook 5 Khối + TOC ScrollSpy\nBỏ textarea mục 5 + Quick Check >=80%"]
    Playbook --> Probe["Chặng 2: 5-Depth Focus Studio\nConnected Stepper • 3 lượt • QuickZpdFeedbackBar 2 hàng"]
    Probe -->|"Depth >= 75% AND Tier 5"| Lab["Chặng 3: Dark Forest IDE (#0D1B17)\n15 code_fix · 10 pr_review · 8 incident_triage\nRun -> Submit -> LabOutcomeView (footer thống nhất)"]
    Lab --> Roadmap

    AuthCheck -- "Chuyên gia / Quản trị (/backoffice/login)" --> BORoute{"Vai trò Back-Office?"}
    BORoute -- "expert | admin" --> CMS["2-Space CMS (URL-Driven)\nDomain Workspace -> Concept Studio + AI Copilot Staging 2 cột"]
    BORoute -- "expert | admin" --> Cohort["Cohort 30d (/backoffice/cohort)\n2 khối tinh gọn + Ưu tiên cải thiện"]
    BORoute -- "expert | admin" --> Notif["Chuông Rail (Popover) & /backoffice/notifications\nĐăng xuất xác nhận 1 bước ở chân Rail"]
    BORoute -- "admin only" --> AICenter["AI Center 4 Tab (URL-Driven)\n/observability · /online-rl · /model-registry (5/5) · /llm (Giám sát LLM)"]
    BORoute -- "admin only" --> AdminOps["Users RBAC (Ghost-JWT) & Pilot CSV/JSON"]
```
