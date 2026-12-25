# Plumora Frontend (`v11.9` — Public + Learn + Back-Office React 19 SPA)

Giao diện **Plumora `v11.9`** xây dựng bằng **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (`@theme`) + `@phosphor-icons/react` + `lucide-react`**, áp dụng **Zero-Hardcode CSS Token Architecture** tại `src/index.css` & `src/components/ui/chartTheme.ts` (được bảo vệ bởi `frontend_architecture_guard.test.ts`):
- **Public Showcase & Learner Auth:** Crisp Emerald nền trắng tinh **`#FFFFFF`**, Hero/Footer tối **`#14532D`**, CTA **`#15803D`** + đường cong *Ebbinghaus* (`Recharts`).
- **Learn (`[data-portal="learner"]`):** **Vibrant Emerald `#15803D` Bento** (Two-Pod Floating Rail căn giữa, **Plumi `520px`** Auto-Peek, `QuickZpdFeedbackBar` 2 hàng dọc, **Dark Forest IDE `#0D1B17`**).
- **Back-Office (`[data-portal="backoffice"]`):** Modern Calm Light + Slim Brand Rail, **20** thẻ KPI hệ màu **Forest/Emerald/Water/Earth**, **2-Space CMS** URL-driven & **AI Center 4 tab**.
- **100% Vector SVG Icons (`0` emoji Unicode)** và `<= 550 LOC/file`.

---

## Kiến trúc Cổng Ứng dụng

1. **Web Client Học viên (`LearnerAppShell`):**
   - `/login`, `/register` (xác thực email **thuần mã OTP 6 số** một tab + Google/GitHub OAuth + tùy chọn mã mời Pilot — sạch không chứa nút demo).
   - `/onboarding/discover` (**Onboarding 2 nhánh**: chọn thẳng 1/6 blueprint hoặc hỏi đáp thích ứng **Plumi** 4 câu / +5 câu MCQ nhanh) & `/domains` (`ActiveMissionHero`, SE Spotlight Card, đồng bộ tức thì `se_adaptive` không cần F5).
   - `/domains/:domain/placement` (Placement `<= 50%` cap + `se_adaptive` 6 Core Spine + `placement/skip`).
   - `/se-roadmap` (2 Pha: Core Spine → 5-Cluster Switcher) & `/domains/:domain/roadmap` (Gợi ý `GNN-PPO v6.1`, `planned_next_steps`, lịch *Ebbinghaus*).
   - `/domains/:domain/concepts/:slug/playbook` (Interactive SVG `ArchitectureMotionPlayer`, `PlaybookTocCard` ScrollSpy, mục 5 phản tư không `<textarea>`, thanh xanh mức nắm vững, Server Quick Check).
   - `/domains/:domain/concepts/:slug/depth-probe` (`5-Depth Focus Studio`, Connected Linear Stepper, 3 lượt cộng dồn + Remediation + `rubric-fallback-notice`).
   - `/domains/:domain/concepts/:slug/code-sandbox` (Split-Pane Dark Forest IDE, tách `Chạy thử` read-only vs `Nộp bài`, `/lab-history`, giữ `lastSubmittedReview` & `LabOutcomeView`).
2. **Back-Office Console (`BackOfficeAppShell`):**
   - `/backoffice/login` (cấm `learner` `403`, không có tab đăng ký).
   - `/backoffice/studio/domains` (**2-Space CMS URL-driven**: *Domain Workspace* + *Concept Focus Studio*, **AI Copilot Staging Modal 2 cột + `regenerate_pillar`**, Playbook Readiness Gate).
   - `/backoffice/cohort` (2 khối tinh gọn: Biểu đồ 4 bậc Việt hóa & bảng ưu tiên cải thiện).
   - `/backoffice/mlops/observability` (**Trung tâm AI 4 tab URL-driven**: `/observability` mặc định, `/online-rl`, `/model-registry` `5/5 Đạt` & `1-Click Rollback`, **`/llm` — `Giám sát LLM`** với Ping, Reset Circuit & cảnh báo `llm_ops`).
   - `/backoffice/admin/users`, `/backoffice/admin/pilot`, `/backoffice/notifications`.

## Lệnh Phát triển & Kiểm thử

```bash
cd frontend
npm ci
npm run lint          # ESLint (0 errors / 0 warnings)
npm run typecheck     # TypeScript tsc --noEmit
npm run test:unit     # 46 files / 221 unit tests (Vitest, one-shot)
npm run build         # Production Vite bundle
```
