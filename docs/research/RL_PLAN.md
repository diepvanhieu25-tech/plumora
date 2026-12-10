# Kế hoạch & Đặc tả Mô hình Học Tăng cường (`GNN-PPO v6.1`)

Phiên bản hiện hành: **`6.1.0`** — **APPROVED & VERIFIED (`14-dim` Zero-Leakage CleanRL Maskable `GNN-PPO` + ZPD Fatigue Safety Guardrail — `D-73`)**.
Báo cáo kết quả thực nghiệm chính thức xem tại [RL_EXPERIMENTAL_REPORT.md](../defense/RL_EXPERIMENTAL_REPORT.md).

---

## 1. Mục tiêu Nghiên cứu & Nguyên tắc Chống Rò rỉ Dữ liệu (`Zero-Leakage`)

1. **Tổng quát hóa theo cấu trúc Đồ thị (`GNN`):** Mô hình đọc trực tiếp cấu trúc có hướng của DAG tiên quyết và vector đặc trưng từng nút, cho phép suy luận trên đồ thị có số nút $N$ tùy biến (`backend` 12, `frontend` 10, `devops` 9, `data_engineering` 8, `testing_qa` 8, toàn bộ đồ thị hợp nhất 33 nút, hoặc đồ thị mới do Expert xuất bản) và chuyển giao **Zero-Shot** sang `heldout_cloud_security_10` (10 nút) không cần huấn luyện lại.
2. **Cá nhân hóa 2 chiều $(v, m)$:** Chọn đồng thời khái niệm đích $v \in \{0, \dots, N-1\}$ và chế độ học $m \in \{\text{Learn\_New}, \text{Deep\_Probe}, \text{Code\_Practice}, \text{Spaced\_Review}\}$.
3. **Tuyệt đối không rò rỉ (`0% Data Leakage`):**
   - Các tham số ẩn mô phỏng học viên ($\alpha$ tốc độ tiếp thu, $\beta_{\text{code}}$ năng lực code, $\lambda_{\text{forget}}$ tốc độ quên, $\gamma_{\text{load}}$ ngưỡng quá tải, trạng thái frustration) nằm hoàn toàn trong `MultiDomainStudentSimulatorEnv` (`rl/src/plumora_rl/multidomain_sim.py`), không bao giờ đưa vào vector quan sát $\mathbf{X}$.
   - Toàn bộ quá trình huấn luyện (`train_seeds = [101, 202, 303]`) và chọn checkpoint (`val_seed = 999`) chỉ chạy trên 5 cụm huấn luyện; tập `heldout_cloud_security_10` được cách ly hoàn toàn cho bước benchmark cuối (`eval_seed = 2026`, `500` episodes).

---

## 2. SSoT Đồ thị, Vector 14 Chiều & Động học Simulator `v6.1`

### 2.1. Nguồn Đồ thị & Không gian Quan sát (`NODE_FEAT_DIM = 14`)
- **`domain_graphs.py`:** Nạp SSoT từ `backend/app/seed/master_se_dag.json` (`33` khái niệm lõi, `dag_sha256 = bf49a83672f40fff81ecdb7a3b72af28e1ba071144bd73671e3ef8b3b69b4b0e`) cùng thuộc tính `has_code_challenge` trên từng node (`MAX_NODES_PAD = 40` cho baseline MLP).
- **14 đặc trưng chuẩn hóa trong $[0.0, 1.0]$ của mỗi node $v \in \mathcal{V}$ (`NodeFeatureIdx`):**
  1. `0: depth_level_norm` ($0.0 \rightarrow 1.0$)
  2. `1: confidence` ($\in [0.0, 1.0]$)
  3. `2: retention_ebbinghaus` ($R_v(t) = e^{-\Delta t_v / S_{\text{eff}, v}}$)
  4. `3: is_eligible` ($1.0$ khi các tiên quyết đều đã $\ge 0.75$ hoặc `placement_cleared = True`)
  5. `4: needs_review` ($1.0$ khi `depth >= 0.50` và $R_v(t) < 0.85$)
  6. `5: tier_difficulty` ($\text{tier} / 4.0$)
  7. `6: code_practice_score` ($\in [0.0, 1.0]$)
  8. `7: is_goal_path` ($1.0$ nếu nằm trong lộ trình mục tiêu SE đang theo)
  9. `8: is_shared_core` ($1.0$ nếu là khái niệm giao thoa đa cụm)
  10. `9: fail_streak_norm` (số lượt trượt liên tiếp chuẩn hóa)
  11. `10: hint_latency_friction` (tín hiệu dùng gợi ý & độ trễ làm bài)
  12. `11: has_lab_flag` ($1.0$ nếu chủ đề có bài Lab thực hành)
  13. `12: cluster_pass_rate` (tỷ lệ pass có làm mượt Laplace theo cụm SDLC từ `attempt_records`, mặc định `0.50`)
  14. `13: session_fatigue_signal` (tín hiệu mệt mỏi phiên học dựa trên mật độ trượt gần nhất)

### 2.2. Đồng bộ Động học `v6.1` với Luồng Tuần tự `INV-SEQ-05`
- **Mô phỏng Placement `0.50` (`_placement_cleared`):** 30% episode khởi tạo prior có xác suất sinh trạng thái vượt Placement (`depth = 0.50`, `placement_cleared = True`) mở khóa node con ngay dù `depth < 0.75`, nhưng **khóa `Learn_New` và `Code_Practice`**, buộc RL chọn `Deep_Probe`.
- **Bước trung gian Tầng 3–4 (`0.60`/`0.65` $\rightarrow$ `0.75`):** Mô phỏng chính xác bước chuyển giữa Tầng 3 (`0.60`), Tầng 4 (`0.65`) và Tầng 5 (`0.75`) ở `sim_dynamics.py` thay vì nhảy thẳng một bước.
- **Điều kiện hoàn thành (`GoalMastered`):** Đạt `depth_level_norm >= 0.75`, vượt Lab (`code_practice_score >= 1.0` nếu `has_code_challenge`), và giữ trí nhớ an toàn (`retention >= 0.65`).

---

## 3. Kiến trúc `GNN-PPO` & Bộ Rào chắn Sư phạm (`PolicyGuardrailStrategy`)

1. **Kiến trúc Mạng (`gnn_model.py` + `NumpyGnnPredictor` Zero-Torch):**
   - Bộ mã hóa đồ thị có hướng 3 lớp thuần PyTorch Tensor với hai ma trận chuẩn hóa $\tilde{\mathbf{A}}_{\text{in}} = \mathbf{D}_{\text{in}}^{-1}\mathbf{A}_{\text{prereq}\to\text{node}}$ và $\tilde{\mathbf{A}}_{\text{out}} = \mathbf{D}_{\text{out}}^{-1}\mathbf{A}_{\text{node}\to\text{dep}}$, dùng **Residual Gating** (`res_gate`) và **Orthogonal Init**.
   - **Tách nhánh Critic 3 lớp (`Dedicated 3-Layer Critic GNN`):** Giảm nhiễu gradient giữa Value Head và Actor Head, giúp `Critic Explained Variance R²` đạt **`[0.9582, 0.9654, 0.9738]`** trên 3 seeds.
   - Bản phục vụ production chạy 100% bằng NumPy thuần qua `NumpyGnnPredictor` (sai số tuyệt đối tối đa $\le 10^{-5}$ so với PyTorch).
2. **Rào chắn Hành động (`rl/src/plumora_rl/domain/guardrail.py`):**
   - **Action Masking cứng (`INV-SEQ-01..05`):** Cấm chọn node chưa mở khóa (`0.00%` `masked_violation`), cấm `Code_Practice` khi `depth < 0.75` hoặc không có Lab, cấm `Learn_New`/`Code_Practice` sai pha sau `placement_cleared`.
   - **Soft Priority Guardrail (Ebbinghaus):** Ép ôn tập khi `depth >= 0.50 & R(t) < 0.45`; vùng `0.45 <= R(t) < 0.85` mở cho `GNN-PPO` quyết định chủ động.
   - **ZPD Fatigue Safety Guard:** Khi `SESSION_FATIGUE_SIGNAL >= 0.50`, tự động che chắn hành động độ khó Tầng 3–4 nếu có phương án giảm tải hợp lệ ở Tầng thấp hơn hoặc ôn tập.
   - **Goal-Retention Completion Seal:** Giữ trạng thái ưu tiên củng cố nếu `depth >= 1.0` nhưng `retention < 0.65`.

---

## 4. Quy trình Huấn luyện, 8 Cổng Thoát Cứng & `Safe Micro-batch Online RL`

- **Siêu tham số Offline (`gnn_ppo.py`, `evaluate_v6.py`):** `3 seeds [101, 202, 303] × 350,000` steps (`rollout_steps=2048`, `minibatch=256`, `lr=8e-4->1e-4`, `critic_lr_end=1e-4`, `target_kl=0.02`, gradient clipping `0.5`); chọn seed theo hàm cân bằng reward + tỷ lệ hoàn thành trên `val_seed=999` (`Seed 303`).
- **8 Hard Exit Gates (`eval_v6_gates.py`):**
  1. Đủ `350,000` bước cho cả 3 seeds (`stopped_early = false`).
  2. Khớp `dag_sha256` từ `master_se_dag.json`.
  3. Critic $R^2 \ge 0.80$, Entropy khỏe mạnh, `0` NaN/Inf.
  4. Kịch bản A (`se_adaptive` 33 bài): `GNN-PPO` vượt `heuristic_b3`.
  5. Kịch bản B (`5` cụm chuyên biệt): `GNN-PPO` vượt `heuristic_b3`.
  6. Kịch bản C (`Zero-Shot heldout_cloud_security_10`): vượt `DQN-MLP` & `PPO-MLP`, `unmasked_invalid < 5.0%`, `masked_violation == 0.0%`.
  7. **5/5 Pedagogical Sanity Checks PASS** (`forgetting_monotonicity`, `goal_conditioned_shift`, `frustration_sequential_guard`, `fatigue_and_aptitude_shift`, `placement_cleared_depth50_probe_guard`).
  8. Parity PyTorch $\leftrightarrow$ NumPy $\le 10^{-5}$ & khớp `SHA-256` checkpoint (`c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`).
- **Safe Micro-batch Online RL (`INV-ONLINE-RL-01`):** Chỉ gom các mẫu `rl_experience_buffer` hợp lệ cùng `(graph_version, content_version)` (bỏ qua tài khoản `demo`), kẹp tỷ lệ importance sampling $\le 5.0$, khóa `KL <= 0.02`, bắt buộc qua `Safety Evaluation Gate` (`200` kịch bản) trước khi `Admin` được kích hoạt (`Activate`), lưu candidate tại volume `plumora_rl_candidates` và hỗ trợ `1-Click Rollback` về `gnn_ppo_v6_base.zip`.
