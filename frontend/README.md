# Plumora Frontend (`v11.0` — Public + Learn + Back-Office React 19 SPA)

Giao diện **Plumora `v11.0`** xây dựng bằng **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (`@theme`) + `lucide-react`**, áp dụng **Zero-Hardcode CSS Token Architecture** tại `src/index.css` & `src/utils/chartTheme.ts` (được bảo vệ bởi `frontend_architecture_guard.test.ts`):
- **Public Showcase (`/`):** Nền xanh editorial (`#F3F8F4`, `#164437`, CTA `#B5E930`) + đường cong *Ebbinghaus* (`Recharts`).
- **Learn & Back-Office:** Thống nhất **Modern Calm Light (`#F8FAFC` / `#FFFFFF`, primary `#15803D`) + Dark Slate IDE (`#0F172A`)**.
- **100% Vector SVG Icons (`lucide-react`)** (`0` emoji Unicode) và `<= 550 LOC/file`.

---

## Kiến trúc Cổng Ứng dụng

1. **Web Client Học viên (`LearnerAppShell`):**
   - `/login`, `/register` (email & Google/GitHub OAuth — sạch không chứa nút demo).
   - `/onboarding/discover` (Khảo sát + FitScore) & `/domains` (`ActiveMissionHero`, 1 Active Goal).
   - `/domains/:domain/placement` (Placement `<= 50%` cap + `placement_cleared`).
   - `/domains/:domain/roadmap` (Gợi ý `GNN-PPO v6.1`, `planned_next_steps`, lịch *Ebbinghaus*).
   - `/domains/:domain/concepts/:slug/playbook` (Interactive SVG `ArchitectureMotionPlayer`, 5 khối Playbook, `#playbook-sec-5` không lặp, Server Quick Check).
   - `/domains/:domain/concepts/:slug/depth-probe` (`5-Depth Focus Studio`, `ConceptModeBanner`, 1 cột MCQ, Split-Pane Tự luận 3 lượt + Remediation).
   - `/domains/:domain/concepts/:slug/code-sandbox` (Split-Pane IDE khoá chiều cao, tách `Chạy thử` read-only vs `Nộp bài`, PR diff highlight & inline `LabOutcomeView`).
2. **Back-Office Console (`BackOfficeAppShell`):**
   - `/backoffice/login` (cấm `learner` `403`, không có tab đăng ký).
   - `/backoffice/studio/domains` (**2-Space CMS**: *Domain Workspace* vs *Concept Focus Studio* + `AI Copilot` + `Readiness Gate` + `Shadow Check`).
   - `/backoffice/cohort` (Heatmap 4 bậc & điểm nghẽn 30 ngày).
   - `/backoffice/mlops/online-rl` (**Trung tâm AI**: `5/5 Đạt` Sanity Checks, Safe Online RL, `gnn_ppo_v6_1_base` active + `gnn_ppo_v6_base` 1-Click Rollback).
   - `/backoffice/admin/users`, `/backoffice/admin/pilot`, `/backoffice/notifications`.

## Lệnh Phát triển & Kiểm thử

```bash
cd frontend
npm ci
npm run lint          # ESLint (0 errors / 0 warnings)
npm run typecheck     # TypeScript tsc --noEmit
npm run test:unit     # 23 files / 100 unit tests (Vitest)
npm run build         # Production Vite bundle
```
