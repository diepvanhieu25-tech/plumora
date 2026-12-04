# Bản đồ tài liệu Plumora

Đọc theo nhu cầu, không nạp toàn bộ thư mục vào mỗi phiên.

| Tài liệu | Vai trò / thẩm quyền |
| --- | --- |
| [Định hướng gốc](brief/project-direction.md) | Bản sao nguyên byte tài liệu chủ dự án cung cấp; ba giai đoạn sản phẩm |
| [Intent](intent.md) | Tổng hợp mục tiêu, ranh giới kiến trúc chuẩn **`v5.0`** (`D-43`..`D-49`) + KPI định lượng; **Gate 1 Baseline (`v5.0` — APPROVED)** |
| [Spec](spec.md) | Tiêu chí hành vi & bất biến hệ thống `v5.0` (Đồ thị SE 5 cụm 33 khái niệm, `INV-SEQ-01..04`, 5-Depth Probing, Engineering Lab, Expert Studio Governance, Safe Online RL & Pilot Study) |
| [System Design](design.md) | Kiến trúc chạy thật thống nhất **4 Microservices + API Gateway** (`v5.0`), C4/ERD (Alembic `0001`–`0002`), Sequence, Security (`app/shared/rl_checkpoint.py`), `Redis Streams` (`k8s/` giữ ở mức *Experimental Production Blueprint*) |
| [UI Design System](ui-design-system.md) | Hệ thống thiết kế giao diện `v8.0 Botanical Vitality`, 100% SVG icons `lucide-react` (0 emoji), Public Showcase (`PUB-01`–`PUB-04`) + 2 cổng `Web Client` & `Back-Office Console`, `Recharts` và bảng Floating Row-Card `.pl-data-table` |
| [Quyết định](decisions.md) | Sổ quyết định (`D-01`–`D-59`) và biên bản phê duyệt Gate 1 (`v1.0.0`, `v2.0.0`, `v3.1`, `v4.0`–`v4.2`, **`v5.0`**, UI/UX & Overhaul `v6.x`–`v8.0`) |
| [Kế hoạch](plan.md) | Lộ trình 4 Chặng `v5.0` (`P5-SLICE-1`..`P5-SLICE-4`) kèm Ma trận Luận điểm Bảo vệ |
| [Kế hoạch Nâng cấp Back-Office](BACKOFFICE_OVERHAUL_PLAN.md) | Hợp nhất CMS 5 tab, Trung tâm AI 3 tab (`AdminAiCenterPage`), gỡ `System Health` UI, Alert Center & auto-refresh nền |
| [Kế hoạch Nâng cấp Luồng Học viên](LEARNER_FLOW_OVERHAUL_PLAN.md) | Khóa Diagnostic/Placement sau hoàn thành, 1 Active Goal (`ActiveMissionHero`), server-graded Playbook Quick Check & Re-entry Safety |
| [Kế hoạch RL](research/RL_PLAN.md) | Hợp đồng `UnifiedSEStudentSimulatorEnv` **12 chiều/node**, **Soft Priority Guardrail**, CleanRL Maskable `GNN-PPO` 3 lớp (Residual Gating, Zero-Leakage 3 seeds × `120k` steps), đối sánh 4 cấp + *Zero-shot Transfer* (`heldout_data_eng_graph` 10 node) & `Safe Micro-batch Online RL` |
| [Workflow](engineering/WORKFLOW.md) | Quy tắc kỹ thuật và mẫu bằng chứng |
| [Kiểm thử thủ công](verification/MANUAL_SYSTEM_TESTING_SCRIPT.md) | Kịch bản kiểm thử hệ thống thực tế `v5.0` theo vai trò (`learner`, `expert`, `admin`) |
| [Kịch bản Demo](defense/DEMO_RUNBOOK.md) | Kịch bản trình diễn & bảo vệ đồ án `v5.0` |
| [Báo cáo Thực nghiệm RL](defense/RL_EXPERIMENTAL_REPORT.md) | Kết quả huấn luyện `v5.0` (Zero-Leakage, `Critic R² = 0.9572`), fair ablation và đối chứng 500 episodes trong simulator |
| [Lưu trữ di sản v1](archive/v1/) | Bản lưu trữ chỉ đọc các đặc tả lịch sử MVP `v1.0.0` (`intent_v1.md`, `spec_v1.md`, `design_v1.md`, `ui_design_system_v1.md`) |
| [Phiên hiện tại](../.direwolf_memory/ACTIVE_SESSION.md) | Trạng thái ngắn để tiếp nối công việc |

Không coi sự tồn tại của tài liệu, nhãn DRAFT hay kết quả kiểm tra file là phê duyệt yêu cầu, thành công ứng dụng hoặc hiệu quả RL.
