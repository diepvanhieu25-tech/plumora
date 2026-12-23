# Bản đồ tài liệu Plumora (`v11.8`)

Đọc theo nhu cầu, không nạp toàn bộ thư mục vào mỗi phiên. Trang giới thiệu song ngữ trên GitHub: [README.md](../README.md) (English) · [README.vi.md](../README.vi.md) (Tiếng Việt).

| Tài liệu | Vai trò / Thẩm quyền hiện hành (`Plumora v11.8`) |
| --- | --- |
| [Định hướng gốc](brief/project-direction.md) | Bản sao nguyên byte tài liệu chủ dự án cung cấp (bối cảnh gốc) |
| [Intent](intent.md) | Mục tiêu sản phẩm, tác nhân (`Learner`, `Expert`, `Admin`), ranh giới & KPI định lượng (`v11.8`, `D-81`) |
| [Spec](spec.md) | Đặc tả hành vi, Master SE DAG 33 chủ đề, bất biến `INV-SEQ-01..05` & tiêu chí nghiệm thu `AC-V11-01..15`..`AC-V11.8-01..16` |
| [System Design](design.md) | Kiến trúc `v11.8` với **7 sơ đồ Mermaid chuẩn code thật** (`C4`, `Deploy`, `ERD 4-Schema Alembic 0001–0007`, `INV-SEQ-05 State Machine`, `Sequence 3-Phase UoW`, `Security & Ghost-JWT/OTP`, `RL v6.1 Pipeline`) + hợp đồng API/Outbox |
| [UI Design System](ui-design-system.md) | Hệ thống token không hardcode (`v11.8.0`), Crisp Emerald Public Showcase, **Vibrant Emerald `#15803D` Bento Learn** (**Plumi** `520px`/Auto-Peek, `/se-roadmap` 2 Pha, `QuickZpdFeedbackBar` 2 hàng, `Dark Forest IDE #0D1B17`) & **Back-Office `v11.8`** (2-Space CMS, **AI Copilot Staging 2 cột**, KPI Forest/Emerald/Water/Earth) |
| [Quyết định](decisions.md) | Bảng tổng hợp các quyết định kỹ thuật & nghiệp vụ **đang hiệu lực** trên `Plumora v11.8` (`D-01`..`D-81`, Gate 4 AUTHORIZED `2026-12-24`) |
| [Lộ trình & Tiến độ `v11.8`](plans/v11_8_master_roadmap.md) | Nguồn tổng hợp chi tiết các gói `WP-1`..`WP-4` + `UAT-UX` (`D-81`) trên nhánh `feat/v11-8-uat-ux-onboarding-se-cms` |
| [Kế hoạch RL (`v6.1`)](research/RL_PLAN.md) | Thiết kế `UnifiedSEStudentSimulatorEnv` **14 chiều/node** Zero-Leakage, ZPD Fatigue Safety Guardrail, CleanRL Maskable `GNN-PPO v6.1` (`3 × 350k`), `8` Hard Gates, `5` Sanity Checks & Safe Online RL |
| [Báo cáo Thực nghiệm RL](defense/RL_EXPERIMENTAL_REPORT.md) | Kết quả huấn luyện `gnn_ppo_v6_1_base.zip` (`Seed 303`, **8/8 Hard Gates**, **5/5 Sanity Checks**, `Critic R² = [0.9582, 0.9654, 0.9738]`), ablation & Zero-Shot 500 episodes |
| [Kịch bản Demo Bảo vệ](defense/DEMO_RUNBOOK.md) | Kịch bản trình diễn trực tiếp chuẩn `v11.8` (`12–15 phút`) |
| [Kịch bản Kiểm thử Thủ công](verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Checklist QA thủ công đầy đủ theo 4 phần trên cụm Docker sống (`v11.8`) |
| [Workflow](engineering/WORKFLOW.md) | Quy tắc kỹ thuật và mẫu bằng chứng kiểm thử / Gate 3 |
| [Phiên hiện tại](../.direwolf_memory/ACTIVE_SESSION.md) | Tóm tắt ngắn trạng thái nhánh & bằng chứng mới nhất |

*(Các kế hoạch trung gian đã hoàn thành từ `v1.0`–`v10.x` đã được dọn khỏi thư mục `docs/` để tránh phình ngữ cảnh; lịch sử đầy đủ vẫn được lưu nguyên vẹn trong Git history.)*
