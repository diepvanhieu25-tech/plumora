# Hệ thống Thiết kế Giao diện Plumora (`UI Design System v11.0`)

Phiên bản hiện hành: **`11.0.0`** — **Modern Calm Engineering & Zero-Hardcode Token Architecture (`D-71`, `D-73`)**.

---

## 1. Nguyên tắc Cốt lõi & Kiến trúc Token (`Single Source of Truth`)

1. **Tuyệt đối không hardcode mã màu (`0` hex / `0` `rgb()` trong UI components):** Mọi màu giao diện và đồ thị khai báo tập trung tại [frontend/src/index.css](../frontend/src/index.css) và [chartTheme.ts](../frontend/src/components/ui/chartTheme.ts), được bảo vệ tự động bởi `frontend_architecture_guard.test.ts` (logo Google OAuth tách riêng tại `googleLogoPaths.ts`).
2. **100% SVG Vector Icons (`lucide-react`) & 0 Unicode Emoji (`INV-UI-01`):** Cấm emoji trên toàn bộ màn hình Public, Learn và Back-Office.
3. **Typography Cục bộ (`frontend/src/fonts.css`):** `Be Vietnam Pro` (UI/body tiếng Việt), `Newsreader` (tiêu đề editorial Public), `JetBrains Mono` (code IDE, thông số kỹ thuật, badge).
4. **Ngân sách & An toàn chuyển động:** Tối đa `<= 550 LOC/file`, không dùng `transition-all` trên Back-Office, tôn trọng `prefers-reduced-motion`, mọi trang đạt **`0px` tràn ngang tại Mobile `390×844`** và tương phản **`WCAG 2.1 AA`**.

---

## 2. Phân tách Bảng màu & Ngữ cảnh 3 Cổng

| Cổng ứng dụng | Bộ chọn CSS | Ngôn ngữ Thiết kế & Bảng màu |
| :--- | :--- | :--- |
| **1. Public Showcase** (`/`, `/how-it-works`, `/curriculum`, `/about`) | `[data-portal="public"]` | **Botanical Forest (7 màu thương hiệu):** Nightly Woods `#06311D`, Zucchini `#17482C`, Genever Green `#346841`, Irish Charm `#638F5D`, Watercolour Green `#95B47D`, Cricket Field `#BFD59E`, Green Eggs `#E1ECC5`; khung xem trước sản phẩm tương tác (`PublicProductStage`), nút Back-to-Top, và các màn hình Auth split-screen đồng bộ (`/login`, `/register`, `/verify-email`, `/backoffice/login`) kèm cơ chế Đăng xuất an toàn. |
| **2. Web Client Học viên** (`/login`, `/register`, `/onboarding/discover`, `/domains/*`) | `[data-portal="learner"]` | **Modern Calm Light (`#F8FAFC` / `#F1F5F9` / `#FFFFFF`, viền `#E2E8F0`, chữ `#0F172A`/`#334155`, primary `#15803D`) + Dark Slate IDE (`#0F172A`)** cho khu vực soạn code. Thanh bên thu gọn tự động khi vào chế độ tập trung (Playbook / 5-Depth / Code Lab). |
| **3. Back-Office Console** (`/backoffice/*`) | `[data-portal="backoffice"]` | **Modern Calm Light + Static Charcoal/Brand Rail (`w-[64px]`):** Nền `#F8FAFC`/`#FFFFFF` sạch, nhấn `#15803D`, tiêu điểm `.pl-bo-spotlight` tối, topbar 1 dòng tối giản kèm chuông Alert Center. |

---

## 3. Thành phần Chuyên biệt Đợt `v11.0`

- **Learner Playbook (`LessonPlaybookPage.tsx`):**
  - `ArchitectureMotionPlayer.tsx` + `diagramSvgLayout.ts`: Canvas SVG kiến trúc tương tác (`useId()`, bấm node xem giải thích, chạy từng bước / tiêm lỗi mô phỏng).
  - Tách `## 5.` khỏi Markdown render chính vào block phản tư `#playbook-sec-5` duy nhất (không trùng tiêu đề), kèm `PlaybookQuickCheckPanel.tsx` chấm tại server.
- **5-Depth Focus Studio (`DepthProbePage.tsx`):** Thanh `ConceptModeBanner` 1 dòng thống nhất; bố cục **1 cột tập trung** cho MCQ & tổng kết (dùng `bg-primary` rõ nét), **Split-Pane `5/7` (45/55)** cho Tự luận với 1 danh sách tiêu chí Rubric cộng dồn duy nhất (`rubric-cumulative-checklist`) và nút thoát ở header bar (`abandon-assessment-btn`), kèm `DepthProbeRemediationCard` khi chạm trần.
- **Split-Pane Code Lab & Inline Outcome (`CodeSandboxPage.tsx`):** Khoá chiều cao viewport (`lg:h-[calc(100vh-160px)]`), tách nút **`Chạy thử`** (read-only, phím tắt `Ctrl+Enter`) với **`Nộp bài`** (`useStagedTestRunner`), tô sáng cú pháp PR diff (`InteractiveReviewLabPanel.tsx`), và chuyển sang màn hình kết quả nội tuyến **`LabOutcomeView.tsx`** (đã gỡ bỏ popup `LabCompletionModal`).
- **Back-Office 2-Space CMS & AI Center:** Tách riêng **Domain Workspace** (Toolbar 1 hàng, thẻ DAG 3 dòng, Kiểm duyệt, Goal Blueprints) với **Concept Focus Studio** (Sidebar tiến độ `224px` 4 trụ cột + `AI Copilot`); **AI Center 3 tab** (gồm `CounterfactualDualInspector` `5/5 Đạt`, Online RL buffer bar, Model Registry với `gnn_ppo_v6_1_base` active + `gnn_ppo_v6_base` rollback); trang **`/backoffice/notifications`** riêng biệt.

---

## 4. Sơ đồ Luồng Trải nghiệm 3 Vai trò (`DIAG-UX-FLOW` — `v11.0`)

```mermaid
flowchart TD
    Public(["Public Showcase: / · /how-it-works · /curriculum · /about"]) --> AuthCheck{"Cổng Truy cập?"}

    AuthCheck -- "Học viên (/login · /register · OAuth)" --> Discover["/onboarding/discover\nKhảo sát & FitScore Blueprints"]
    Discover --> Hub["/domains — Multi-Domain Hub\n1 Active Goal · ActiveMissionHero"]
    Hub -->|"Định vị <= 50%"| Place["/domains/:domain/placement\nBật placement_cleared"]
    Hub --> Roadmap
    Place --> Roadmap["/domains/:domain/roadmap\nGNN-PPO v6.1 + Planned Path + Quick ZPD"]

    Roadmap --> Playbook["Chặng 1: Playbook 5 Khối\nSVG Canvas + #playbook-sec-5 + Quick Check >=80%"]
    Playbook --> Probe["Chặng 2: 5-Depth Focus Studio\nMCQ 1 cột · Tự luận Split-Pane 3 lượt + Remediation"]
    Probe -->|"Depth >= 75% AND Tier 5"| Lab["Chặng 3: Split-Pane Engineering Lab\n15 code_fix · 10 pr_review · 8 incident_triage\nChạy thử (Run) -> Nộp bài (Submit) -> LabOutcomeView"]
    Lab --> Roadmap

    AuthCheck -- "Chuyên gia / Quản trị (/backoffice/login)" --> BORoute{"Vai trò Back-Office?"}
    BORoute -- "expert | admin" --> CMS["2-Space CMS (/backoffice/studio/domains)\nDomain Workspace -> Concept Focus Studio + AI Copilot"]
    BORoute -- "expert | admin" --> Cohort["Cohort 30d (/backoffice/cohort)"]
    BORoute -- "expert | admin" --> Notif["Alert Center (/backoffice/notifications)"]
    BORoute -- "admin only" --> AICenter["AI Center (/backoffice/mlops/online-rl)\nOverview (5/5 Checks) · Online RL · Registry/Rollback"]
    BORoute -- "admin only" --> AdminOps["Users RBAC (Ghost-JWT) & Pilot CSV/JSON"]
```
