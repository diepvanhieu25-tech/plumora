# Định hướng Sản phẩm Plumora (`v11.9`)

Phiên bản hiện hành: **`Plumora v11.9` (`D-82`)** — đã hoàn tất **Gate 1–4** và hợp nhất vào `main` (`23c548c`, PR `#18` & `#19`, `2026-12-24`), đang vận hành thử nghiệm thực tế (*Pilot Study*) trên GCP (`plumora-prod` / `plumora-pilot`, `https://plumora-pilot.duckdns.org`). Ngữ cảnh gốc ban đầu xem tại [project-direction.md](brief/project-direction.md); các quyết định đang hiệu lực xem tại [decisions.md](decisions.md).

---

## 1. Mục tiêu & Giá trị Cốt lõi

Xây dựng nền tảng quản lý học tập và khuyến nghị lộ trình Kỹ sư Phần mềm (Software Engineering — SE) cá nhân hóa đa lĩnh vực sử dụng **Học tăng cường Đồ thị (`GNN-PPO`)**:

- **Xác định đúng năng lực thực chất & chống học vẹt:** Phân tách đánh giá theo đồ thị tri thức có điều kiện tiên quyết (**DAG 4 tầng**), kết hợp kiểm tra lý thuyết có xác thực server (*Playbook Quick Check*), đào sâu 5 tầng (*What $\rightarrow$ How $\rightarrow$ Pitfalls $\rightarrow$ Trade-offs $\rightarrow$ Internals*), chấm tự luận theo Rubric (*LLM + Deterministic fallback*), và phòng Lab thực hành cô lập thời đại AI (`code_fix`, `pr_review`, `incident_triage`).
- **Cá nhân hóa lộ trình tuần tự & chống quên dài hạn:** Kết hợp mô hình đồ thị **Zero-Torch `GNN-PPO v6.1` (`14-dim`)**, suy giảm trí nhớ *Ebbinghaus* ($R(t) = e^{-\Delta t/S}$) và rào chắn sư phạm (*ZPD Fatigue Guardrail*, *Placement `<= 50%`*, *Tier-5 Lab Gate*) để điều phối `(concept_slug, learning_mode)` phù hợp từng cá nhân theo thời gian thực.
- **Tách bạch rạch ròi vai trò & đảm bảo an toàn ML vận hành:**
  - **`Learner`:** Tự đăng ký (`/register` xác thực email **thuần mã OTP 6 số** một tab hoặc Google/GitHub OAuth), đi qua **Onboarding 2 nhánh** (chọn thẳng lộ trình hoặc hỏi đáp **Plumi** thích ứng 4 câu / +5 câu nhanh), **Core Spine Placement** cho `se_adaptive` (hoặc `placement/skip` bền vững), trang **`/se-roadmap` 2 Pha** & học tuần tự Playbook (TOC ScrollSpy, mục 5 phản tư không `<textarea>`) $\rightarrow$ 5-Depth Focus Studio (LLM Pre-Gate chuẩn, `QuickZpdFeedbackBar` 2 hàng) $\rightarrow$ Split-Pane Engineering Lab (`lab-history`, giữ `lastSubmittedReview`) $\rightarrow$ Ôn tập *Ebbinghaus*.
  - **`Expert`:** Biên soạn & xuất bản Knowledge Graph, Playbooks (Readiness Gate `>= 300` ký tự / `>= 60` từ / `>= 3` `##`), Sơ đồ kiến trúc SVG DSL, Ngân hàng 5 tầng, Engineering Labs & Goal Blueprints trong **2-Space CMS** (URL-driven, **`AI Authoring Copilot` Staging 2 cột** sửa inline & sinh lại từng trụ cột, `Readiness Gate` & `Shadow Topology Check`).
  - **`Admin`:** Giám sát **Trung tâm AI Khuyến nghị** (**4 tab URL-driven**: Hiệu quả AI `/observability`, `Safe Micro-batch Online RL` `/online-rl` có `Safety Evaluation Gate`, Quản lý phiên bản `/model-registry` tích hợp **`5/5` Sanity Checks** & `1-Click Rollback`, và **`Giám sát LLM`** `/llm` với Redis Circuit Breaker, Ping & Reset), quản lý RBAC, `Ghost-JWT Revocation` và xuất dữ liệu nghiên cứu *Pilot Study* (**20 thẻ KPI** toàn Back-Office).

---

## 2. Phạm vi & Ranh giới Kiến trúc Hiện tại (`v11.9`)

- **Đồ thị Tri thức SE Thống nhất (`master_se_dag.json`):** `33` khái niệm lõi trên **5 cụm chuyên ngành** (`backend`, `frontend`, `devops`, `data_engineering`, `testing_qa`, tổng `47` ánh xạ và `6` Core Spine `is_shared = true`), `6` Goal Blueprints (gồm `fresher-se-core` chạy chế độ **`se_adaptive`** toàn 5 cụm) và đồ thị giữ ngoài **`heldout_cloud_security_10`** (10 nút) cho *Zero-Shot Transfer*.
- **Kiến trúc Runtime Docker Compose (Local & GCP Production Pilot):** `4` Microservices FastAPI độc lập (`user-auth`, `content-kg`, `assessment-grader`, `recommendation-ai`) + `API Gateway` (`:8000`) + `db-migrate-seed` (`Alembic 0001`–`0008`) + `PostgreSQL 16` (`4` Schema & Role cô lập) + `Redis 7` (`Feature Cache`, `Streams`, `Ghost-JWT`, `LLM Circuit Breaker`) + `Nginx React 19 SPA` (`:3000`); bản **GCP Pilot (`docker-compose.prod.yml`)** bổ sung `caddy:2.8-alpine` auto-HTTPS Let's Encrypt (`9/9` container `healthy`). Thư mục `k8s/` giữ ở mức *Experimental Production Blueprint*.
- **Không sử dụng tài khoản demo học viên trên UI/Seed:** Học viên luôn tự đăng ký hoặc đăng nhập OAuth (`DEFAULT_LEARNER_COHORT=standard`, hỗ trợ tùy chọn `PILOT_INVITE_CODE` & `qa_internal`); môi trường dev chỉ seed sẵn `expert` và `admin` phục vụ kiểm thử Back-Office.

---

## 3. Tiêu chí Đánh giá Thành công & KPI Định lượng

1. **Tính toàn vẹn Sư phạm (`INV-SEQ-01..05`):** Placement bị chặn trần `<= 50%` (`placement_cleared=true`), mở khóa Lab & đạt `1.00 Mastery` bắt buộc `depth >= 0.75 AND highest_verified_tier >= 5`; 5 CI Guards (`test_arch_v11_content_quality.py`) xác nhận `33/33` Playbook chuẩn, `33/33` sơ đồ SVG thật, `15/10/8` Labs không lộ đáp án và `110` MCQ cân bằng (`<= 35%`).
2. **Hiệu quả RL `GNN-PPO v6.1` trong Simulator (`eval_seed = 2026`, `500` episodes/kịch bản):**
   - `gnn_ppo_v6_1_base.zip` (`3 seeds × 350k` steps, `val_seed = 999`, 0% rò rỉ Zero-Shot) phải vượt **8/8 Hard Exit Gates**: `masked_violation_rate == 0.0%`, `unmasked_invalid_action_rate < 5.0%`, vượt `DQN-MLP` & `PPO-MLP` tối thiểu $\ge 15\%$ ở **Zero-Shot Transfer** (`heldout_cloud_security_10`), vượt **5/5 Sanity Checks**, và giữ sai số số học PyTorch $\leftrightarrow$ NumPy $\le 10^{-5}$.
   - *Nguyên tắc khoa học (`.agents/rules/rl-evidence.md`):* Kết quả mô phỏng không tự chứng minh hiệu quả học tập trên người thật.
3. **An toàn `Safe Micro-batch Online RL` (`INV-ONLINE-RL-01`):** Lô mẫu đồng nhất `(graph_version, content_version)`, loại bỏ `demo`, ràng buộc `KL <= 0.02`, qua `Safety Evaluation Gate` (`reward >= 0.98 * prod`, `0%` masked violation) trước khi Admin `Activate`, hỗ trợ `1-Click Rollback` (`< 2000ms`) với xác thực `SHA-256`.
4. **Hiệu năng & Cô lập (`NFRs`):** Suy luận khuyến nghị $p95 < 250\text{ms}$; Code Sandbox cô lập (`timeout <= 3000ms`, `RAM <= 128MB`, `network_mode: none`); đồng bộ Outbox $\rightarrow$ Redis Streams $p95 < 500\text{ms}$; chịu tải 20 VU $5\text{xx} = 0.0\%$.
