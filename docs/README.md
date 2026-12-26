# Bản đồ tài liệu Plumora (`v11.9`)

Đọc theo nhu cầu, không nạp toàn bộ thư mục vào mỗi phiên. Trang giới thiệu song ngữ trên GitHub: [README.md](../README.md) (English) · [README.vi.md](../README.vi.md) (Tiếng Việt).

| Tài liệu | Vai trò / Thẩm quyền hiện hành (`Plumora v11.9`) |
| --- | --- |
| [Định hướng gốc](brief/project-direction.md) | Bản sao nguyên byte tài liệu chủ dự án cung cấp (bối cảnh gốc) |
| [Intent](intent.md) | Mục tiêu sản phẩm, tác nhân (`Learner`, `Expert`, `Admin`), ranh giới & KPI định lượng (`v11.9`, `D-82`) |
| [Spec](spec.md) | Đặc tả hành vi, Master SE DAG 33 chủ đề, bất biến `INV-SEQ-01..05` & tiêu chí nghiệm thu `AC-V11-01..15`..`AC-V11.9-01..12` |
| [System Design](design.md) | Kiến trúc `v11.9` với **7 sơ đồ Mermaid chuẩn code thật** (`C4`, `Deploy` local + GCP Pilot, `ERD 4-Schema Alembic 0001–0008`, `INV-SEQ-05 State Machine`, `Sequence 3-Phase UoW`, `Security & Ghost-JWT/OTP`, `RL v6.1 Pipeline`) + hợp đồng API/Outbox |
| [UI Design System](ui-design-system.md) | Hệ thống token không hardcode (`v11.9.0`), Crisp Emerald Public Showcase, **Vibrant Emerald `#15803D` Bento Learn** (**Plumi** `520px`/Auto-Peek, `/se-roadmap` 2 Pha, `QuickZpdFeedbackBar` 2 hàng, `Dark Forest IDE #0D1B17`) & **Back-Office `v11.9`** (2-Space CMS, **AI Copilot Staging 2 cột**, AI Center **4 tab** có `Giám sát LLM`, **20** thẻ KPI Forest/Emerald/Water/Earth) |
| [Quyết định](decisions.md) | Bảng tổng hợp các quyết định kỹ thuật & nghiệp vụ **đang hiệu lực** trên `Plumora v11.9` (`D-01`..`D-82`, PR `#18`–`#22`, `main` `c780157`) |
| [Kế hoạch Ổn định `v11.9`](plans/v11_9_stabilization_plan.md) | Tổng kết 5 gói khắc phục & dọn nợ kỹ thuật `WP-A`..`WP-E` (`AC-V11.9-STAB-A01..E06`, Redis prod `128mb noeviction`) |
| [Kế hoạch `v11.9`](plans/v11_9_preprod_llm_deploy_plan.md) | Kế hoạch pre-production hardening, Giám sát LLM cho Admin & bộ triển khai GCP Pilot (`D-82`, `AC-V11.9-01..12`) |
| [Lộ trình & Tiến độ `v11.8`](plans/v11_8_master_roadmap.md) | Tổng hợp lịch sử các gói `WP-1`..`WP-4` + `UAT-UX` (`D-81`) |
| [Kế hoạch RL (`v6.1`)](research/RL_PLAN.md) | Thiết kế `MultiDomainStudentSimulatorEnv` **14 chiều/node** Zero-Leakage, ZPD Fatigue Safety Guardrail, CleanRL Maskable `GNN-PPO v6.1` (`3 × 350k`), `8` Hard Gates, `5` Sanity Checks & Safe Online RL |
| [Báo cáo Thực nghiệm RL](defense/RL_EXPERIMENTAL_REPORT.md) | Kết quả huấn luyện `gnn_ppo_v6_1_base.zip` (`Seed 303`, **8/8 Hard Gates**, **5/5 Sanity Checks**, `Critic R² = [0.9582, 0.9654, 0.9738]`), ablation & Zero-Shot 500 episodes |
| [Kịch bản Demo Bảo vệ](defense/DEMO_RUNBOOK.md) | Kịch bản trình diễn trực tiếp chuẩn `v11.9` trên GCP Pilot & Docker local dự phòng (`12–15 phút`) |
| [Hướng dẫn Deploy GCP Pilot](engineering/DEPLOY_GCP_PILOT.md) | Hướng dẫn mẫu tự triển khai Pilot lên Google Cloud Platform |
| [Runbook Production GCP](engineering/PRODUCTION_RUNBOOK_GCP.md) | Thông số thực tế `plumora-prod` / `plumora-pilot`, lịch `STOP/START`, cập nhật code, xử lý sự cố & xuất CSV |
| [Kịch bản Kiểm thử Thủ công](verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Checklist QA thủ công đầy đủ theo 4 phần trên cụm Docker sống / GCP Pilot (`v11.9`) |
| [Workflow](engineering/WORKFLOW.md) | Quy tắc kỹ thuật và mẫu bằng chứng kiểm thử / Gate 3 |
| [Phiên hiện tại](../.direwolf_memory/ACTIVE_SESSION.md) | Tóm tắt ngắn trạng thái nhánh & bằng chứng mới nhất |

*(Các kế hoạch trung gian đã hoàn thành từ `v1.0`–`v10.x` đã được dọn khỏi thư mục `docs/` để tránh phình ngữ cảnh; lịch sử đầy đủ vẫn được lưu nguyên vẹn trong Git history.)*
