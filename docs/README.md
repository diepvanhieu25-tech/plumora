# Bản đồ tài liệu Plumora (`v11.7`)

Đọc theo nhu cầu, không nạp toàn bộ thư mục vào mỗi phiên. Trang giới thiệu song ngữ trên GitHub: [README.md](../README.md) (English) · [README.vi.md](../README.vi.md) (Tiếng Việt).

| Tài liệu | Vai trò / Thẩm quyền hiện hành (`Plumora v11.7`) |
| --- | --- |
| [Định hướng gốc](brief/project-direction.md) | Bản sao nguyên byte tài liệu chủ dự án cung cấp (bối cảnh gốc) |
| [Intent](intent.md) | Mục tiêu sản phẩm, tác nhân (`Learner`, `Expert`, `Admin`), ranh giới & KPI định lượng (`v11.7`) |
| [Spec](spec.md) | Đặc tả hành vi, Master SE DAG 33 chủ đề, bất biến `INV-SEQ-01..05` & tiêu chí nghiệm thu `AC-V11-01..15`..`AC-V11.7-01..10` |
| [System Design](design.md) | Kiến trúc `v11.7` với **7 sơ đồ Mermaid chuẩn code thật** (`C4`, `Deploy`, `ERD 4-Schema Alembic 0001–0007`, `INV-SEQ-05 State Machine`, `Sequence 3-Phase UoW`, `Security & Ghost-JWT`, `RL v6.1 Pipeline`) + hợp đồng API/Outbox |
| [UI Design System](ui-design-system.md) | Hệ thống token không hardcode (`v11.7.0`), Crisp Emerald Public Showcase, **Vibrant Emerald `#15803D` Bento Learn** (**Plumi** Auto-Peek, `Dark Forest IDE #0D1B17`) & **Back-Office `v11.7`** (**Forest/Emerald/Water/Earth** KPI, URL-driven 2-Space CMS) |
| [Quyết định](decisions.md) | Bảng tổng hợp các quyết định kỹ thuật & nghiệp vụ **đang hiệu lực** trên `Plumora v11.7` (`D-01`..`D-80`) |
| [Kế hoạch RL (`v6.1`)](research/RL_PLAN.md) | Thiết kế `UnifiedSEStudentSimulatorEnv` **14 chiều/node** Zero-Leakage, ZPD Fatigue Safety Guardrail, CleanRL Maskable `GNN-PPO v6.1` (`3 × 350k`), `8` Hard Gates, `5` Sanity Checks & Safe Online RL |
| [Báo cáo Thực nghiệm RL](defense/RL_EXPERIMENTAL_REPORT.md) | Kết quả huấn luyện `gnn_ppo_v6_1_base.zip` (`Seed 303`, **8/8 Hard Gates**, **5/5 Sanity Checks**, `Critic R² = [0.9582, 0.9654, 0.9738]`), ablation & Zero-Shot 500 episodes |
| [Kịch bản Demo Bảo vệ](defense/DEMO_RUNBOOK.md) | Kịch bản trình diễn trực tiếp chuẩn `v11.7` (`12–15 phút`) |
| [Kịch bản Kiểm thử Thủ công](verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Checklist QA thủ công đầy đủ theo 4 phần trên cụm Docker sống (`v11.7`) |
| [Workflow](engineering/WORKFLOW.md) | Quy tắc kỹ thuật và mẫu bằng chứng kiểm thử / Gate 3 |
| [Phiên hiện tại](../.direwolf_memory/ACTIVE_SESSION.md) | Tóm tắt ngắn trạng thái nhánh & bằng chứng mới nhất |

*(Các kế hoạch trung gian đã hoàn thành từ `v1.0`–`v10.x` đã được dọn khỏi thư mục `docs/` để tránh phình ngữ cảnh; lịch sử đầy đủ vẫn được lưu nguyên vẹn trong Git history.)*
