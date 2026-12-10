# Bản đồ tài liệu Plumora

Đọc theo nhu cầu, không nạp toàn bộ thư mục vào mỗi phiên. Trang giới thiệu tổng quan song ngữ trên GitHub: [README.md](../README.md) (English) · [README.vi.md](../README.vi.md) (Tiếng Việt).

| Tài liệu | Vai trò / thẩm quyền |
| --- | --- |
| [Định hướng gốc](brief/project-direction.md) | Bản sao nguyên byte tài liệu chủ dự án cung cấp; ba giai đoạn sản phẩm |
| [Intent](intent.md) | Tổng hợp mục tiêu, ranh giới kiến trúc + KPI định lượng; lịch sử Gate 1 từ `v1.0.0` đến `v11.0` |
| [Spec](spec.md) | Tiêu chí hành vi & bất biến hệ thống (`INV-SEQ-01..05`, đồ thị SE 5 cụm 33 khái niệm, 5-Depth Probing, AI-Era Engineering Lab, Safe Online RL & Pilot Study) |
| [System Design](design.md) | Kiến trúc **4 Microservices + API Gateway + `db-migrate-seed`**, Hexagonal Ports & Adapters, 3-Phase UoW, ERD 4 Schema PostgreSQL (Alembic `0001`–`0006`), `Redis Streams` + Ghost-JWT (`k8s/` giữ ở mức *Experimental Production Blueprint*) |
| [UI Design System](ui-design-system.md) | Hệ thống màu sắc & component tokens (Editorial green Public Showcase, **Modern Calm Light + Dark Slate IDE** cho Learn & Back-Office), 100% SVG icons `lucide-react` |
| [Quyết định](decisions.md) | Sổ quyết định (`D-01`–`D-73`) và biên bản phê duyệt Gate 1 / Gate 3 xuyên suốt `v1.0`–`v11.0` |
| [Theo dõi `v11.0`](V11_IMPLEMENTATION_TRACKER.md) | Bảng tiến độ 10 slices (`SLICE-A1`..`SLICE-D2`) của đợt đại tu toàn diện `v11.0` (`D-73`) |
| [Kế hoạch RL `v6.x`](research/RL_PLAN.md) | Hợp đồng `UnifiedSEStudentSimulatorEnv` **14 chiều/node**, ZPD Fatigue Safety Guardrail, CleanRL Maskable `GNN-PPO v6.1` (3 seeds × `350k` steps), *Zero-shot Transfer* (`heldout_cloud_security_10`) & Safe Micro-batch Online RL |
| [Báo cáo Thực nghiệm RL](defense/RL_EXPERIMENTAL_REPORT.md) | Kết quả huấn luyện `gnn_ppo_v6_1_base.zip` (`3 × 350k`, **8/8 Hard Exit Gates**, **5/5 Sanity Checks**, `Critic R² = [0.9582, 0.9654, 0.9738]`), fair ablation và đối chứng 500 episodes trong simulator |
| [Kế hoạch lịch sử `v5.0`–`v10.4`](V10_OVERHAUL_AND_RL_V6_PLAN.md) | Hồ sơ thiết kế & nâng cấp tuần tự qua các mốc `plan.md`, `BACKOFFICE_OVERHAUL_PLAN.md`, `LEARNER_FLOW_OVERHAUL_PLAN.md`, `V10_1`–`V10_4` |
| [Workflow](engineering/WORKFLOW.md) | Quy tắc kỹ thuật và mẫu bằng chứng kiểm thử / Gate 3 |
| [Kiểm thử thủ công](verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Kịch bản kiểm thử hệ thống thực tế theo vai trò (`learner`, `expert`, `admin`) |
| [Kịch bản Demo](defense/DEMO_RUNBOOK.md) | Kịch bản trình diễn & bảo vệ đồ án |
| [Lưu trữ di sản v1](archive/v1/) | Bản lưu trữ chỉ đọc các đặc tả lịch sử MVP `v1.0.0` (`intent_v1.md`, `spec_v1.md`, `design_v1.md`, `ui_design_system_v1.md`) |
| [Phiên hiện tại](../.direwolf_memory/ACTIVE_SESSION.md) | Trạng thái ngắn gọn nhất của phiên làm việc và bằng chứng xác minh gần nhất |

Không coi sự tồn tại của tài liệu, nhãn DRAFT hay kết quả kiểm tra file là phê duyệt yêu cầu, thành công ứng dụng hoặc hiệu quả RL trên người học thật.
