# Báo cáo Thực nghiệm Học Tăng cường Đồ thị (`GNN-PPO v6.0` — Zero-Leakage, 14 Chiều)

**Phiên bản:** `6.0.0` (Cập nhật ngày `2026-12-07`)
**Nguồn dữ liệu kiểm chứng:**
- Checkpoint chính thức: `rl/artifacts/gnn_ppo_v6_base.zip` (`SHA-256 = 9876e87b0b0bff18a4d2a245082e8af9e5da89b8745ce626d97e2e8b0868322d`)
- SSoT Đồ thị SE Thống nhất: `backend/app/seed/master_se_dag.json` (`dag_sha256 = bf49a83672f40fff81ecdb7a3b72af28e1ba071144bd73671e3ef8b3b69b4b0e`)
- Manifest: `rl/artifacts/manifest_v6.json` (`selected_seed = 101`, `critic_explained_variance_r2 = 0.9783`)
- Lịch sử huấn luyện 3 seeds: `rl/artifacts/training_history_v6.json`
- Báo cáo đối sánh 500 episodes & 8 Cổng Thoát Cứng: `rl/artifacts/evaluation_v6_report.json`

> **Lưu ý khoa học bắt buộc (`.agents/rules/rl-evidence.md`):** Toàn bộ kết quả định lượng dưới đây được đo trong môi trường mô phỏng học viên đa cụm SE (`UnifiedSEStudentSimulatorEnv v6.0`, `dt = 0.25d`, tham số ẩn persona và độ mệt mỏi phiên). Kết quả trong mô phỏng chứng minh năng lực học cấu trúc DAG, chọn nhánh thích nghi theo năng lực quan sát được, tránh vi phạm tiên quyết và khái quát hóa Zero-Shot của kiến trúc `GNN-PPO v6.0`, **không** đồng nhất với hiệu quả học tập trên người thật trước khi có thử nghiệm thực địa (Pilot Study).

---

## 1. Thiết kế Thực nghiệm & Chống Rò rỉ Dữ liệu (Zero-Leakage)

1. **Không gian trạng thái 14 chiều/node thuần quan sát (`NODE_FEAT_DIM = 14`, `MAX_NODES_PAD = 40`):**
   - **12 chiều kế thừa (`0..11`):** `[depth_norm, confidence, retention, is_eligible, needs_review, tier_difficulty, code_score, is_goal_path, is_shared_core, fail_streak_norm, hint_latency_friction, has_lab_flag]`.
   - **2 chiều mới (`v6.0`, `12..13`):** `cluster_pass_rate` (tính từ tỷ lệ đạt làm mịn Laplace trên lịch sử làm bài theo cụm, khởi tạo `0.50`) và `session_fatigue_signal` (tỷ lệ trượt trên cửa sổ phiên gần nhất). Cấm tuyệt đối rò rỉ tham số ẩn $(\vec{\alpha}, \beta_{\text{code}}, \lambda_{\text{forget}}, \gamma_{\text{load}}, \text{frustration})$.
   - Kết hợp ma trận kề có hướng chuẩn hóa theo bậc hàng ($\tilde{\mathbf{A}}_{\text{in}}, \tilde{\mathbf{A}}_{\text{out}}$).
2. **Tách biệt tuyệt đối Train / Validation / Zero-Shot Test (`master_se_dag.json`):**
   - **Tập huấn luyện (`TRAIN_DOMAINS`):** 5 cụm SE (`backend` 12 nút, `frontend` 10 nút, `devops` 9 nút, `data_engineering` 8 nút, `testing_qa` 8 nút) và chế độ thích ứng toàn đồ thị `se_adaptive` (`33` nút canonical, `6` Core Foundation Spine `is_shared=True`).
   - **Chọn checkpoint:** Thực hiện **100% trên môi trường huấn luyện với `val_seed = 999`** (`48` episodes/mốc kiểm định trong lúc train, `60` episodes xác nhận cuối sau khi nạp `best_state_dict`). Đồ thị giữ ngoài `heldout_cloud_security_10` (10 nút mới thuộc Cloud & Zero-Trust Security, hoàn toàn không giao nhau với 33 nút huấn luyện) **không bao giờ được truy cập** trong quá trình huấn luyện hay chọn `best_state_dict`.
   - **Đánh giá cuối cùng:** Chạy cố định **500 episodes** với `eval_seed = 2026` trên cả **3 kịch bản** (*SE Adaptive*, *5 Cụm Chuyên sâu*, và *Zero-Shot Transfer*).
3. **Kiến trúc `GNN-PPO v6.0` & Thuật toán:**
   - **Dedicated 3-Layer Actor & Critic GNN (`hidden_dim = 64`):** Tách riêng nhánh mã hóa Critic `critic_input_proj` + 3 tầng `critic_layers` kết hợp *Frozen-Actor Peak-Checkpoint Critic Calibration* (`progress >= 0.85`), đạt tương đương số học tuyệt đối giữa PyTorch và lõi phục vụ Zero-Torch NumPy (`max_logit_abs_diff = 4.77e-6 <= 1e-5`, `max_value_abs_diff = 7.63e-6 <= 1e-5`).
   - **Ngân sách huấn luyện công bằng:** **3 seeds (`101, 202, 303`) × `350,000` steps/seed** (`stopped_early = [false, false, false]`, `0` NaN/Inf).

---

## 2. Kết quả Đối sánh 4 Cấp (500 Episodes/Kịch bản, `eval_seed = 2026`)

### 2.1. Kịch bản A — Master Unified SE DAG (`se_adaptive`, 33 nút)

| Chính sách | Mean Reward ± Std | Completion Rate | Dropout Rate | Aptitude Alignment | Core Retention | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` | `-14.08 ± 13.65` | `0.0%` | `42.0%` | `25.6%` | `0.7886` | `0.00%` |
| `heuristic_b2` | `0.90 ± 18.22` | `0.0%` | `41.8%` | `26.8%` | `0.7964` | `0.00%` |
| `heuristic_b3` (Strong Rule + Ebbinghaus) | `77.17 ± 46.09` | `47.4%` | `51.4%` | `22.4%` | `0.8048` | `0.00%` |
| `dqn_mlp_unmasked` | `-363.29 ± 11.59` | `0.0%` | `0.0%` | `0.2%` | `0.9457` | `0.00%` |
| `dqn_mlp_masked` | `7.04 ± 14.51` | `0.0%` | `0.0%` | `23.6%` | `0.8907` | `0.00%` |
| `ppo_mlp_unmasked` | `-371.94 ± 9.58` | `0.0%` | `0.0%` | `0.0%` | `0.6397` | `0.00%` |
| `ppo_mlp_masked` | `2.63 ± 12.92` | `0.0%` | `0.0%` | `24.6%` | `0.8755` | `0.00%` |
| `gnn_ppo_unmasked` | `141.34 ± 21.63` | **`97.0%`** | `0.0%` | `67.6%` | **`0.8502`** | `0.00%` |
| **`gnn_ppo_masked` (`v6.0`, Seed 101)** | **`141.42 ± 21.57`** | **`96.8%`** | **`0.0%`** | **`67.6%`** | **`0.8488`** | **`0.00%`** |

### 2.2. Kịch bản B — 5 Cụm SE Chuyên sâu (`focused_domains`)

| Chính sách | Mean Reward ± Std | Completion Rate | Dropout Rate | Mean Steps | Invalid Rate (Unmasked) | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` | `-33.18 ± 30.98` | `0.0%` | `20.2%` | `75.00` | `28.38%` | `0.00%` |
| `heuristic_b2` | `39.52 ± 27.85` | `55.2%` | `37.6%` | `59.01` | `2.30%` | `0.00%` |
| `heuristic_b3` (Strong Rule + Ebbinghaus) | `45.53 ± 26.90` | `63.6%` | `32.8%` | `52.19` | `2.42%` | `0.00%` |
| `dqn_mlp_unmasked` | `-227.99 ± 47.52` | `0.0%` | `0.0%` | `75.00` | `94.47%` | `0.00%` |
| `dqn_mlp_masked` | `56.42 ± 12.36` | `90.4%` | `0.0%` | `51.03` | `0.00%` | `0.00%` |
| `ppo_mlp_unmasked` | `-197.17 ± 17.40` | `0.0%` | `0.0%` | `75.00` | `90.39%` | `0.00%` |
| `ppo_mlp_masked` | `53.18 ± 13.87` | `85.4%` | `0.0%` | `55.18` | `0.00%` | `0.00%` |
| `gnn_ppo_unmasked` | `72.02 ± 17.41` | `92.8%` | `0.8%` | `45.34` | **`0.07%`** | `0.00%` |
| **`gnn_ppo_masked` (`v6.0`, Seed 101)** | **`72.13 ± 17.44`** | **`92.8%`** | **`0.8%`** | **`45.20`** | **`0.00%`** | **`0.00%`** |

*Tổng hợp đa seed `GNN-PPO` (3 seeds `101, 202, 303` — Focused In-Domain):* Mean Reward **`68.85 ± 2.71`**, Completion **`91.67%`**.

### 2.3. Kịch bản C — Chuyển giao Zero-Shot (`heldout_cloud_security_10`, 10 nút hoàn toàn mới)

| Chính sách | Mean Reward ± Std | Completion Rate | Dropout Rate | Mean Steps | Invalid Rate (Unmasked) | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` | `-23.66 ± 21.80` | `0.0%` | `27.8%` | `75.00` | `22.01%` | `0.00%` |
| `heuristic_b2` | `36.13 ± 27.99` | `56.6%` | `36.6%` | `62.54` | `2.26%` | `0.00%` |
| `heuristic_b3` (Strong Rule + Ebbinghaus) | `45.42 ± 27.66` | `66.2%` | `33.2%` | `51.19` | `2.12%` | `0.00%` |
| `dqn_mlp_masked` | `48.52 ± 15.36` | `92.4%` | `0.0%` | `54.91` | `0.00%` | `0.00%` |
| `ppo_mlp_unmasked` | `-196.56 ± 19.25` | `0.0%` | `0.2%` | `75.00` | `89.72%` | `0.00%` |
| `ppo_mlp_masked` | `42.10 ± 17.88` | `80.0%` | `0.2%` | `62.52` | `0.00%` | `0.00%` |
| `gnn_ppo_unmasked` (3-Layer GNN) | **`73.50 ± 20.67`** | **`94.2%`** | `0.4%` | **`45.72`** | **`0.0088%`** | `0.00%` |
| **`gnn_ppo_masked` (3-Layer GNN, `v6.0`)** | **`73.33 ± 20.73`** | **`93.8%`** | **`0.6%`** | **`45.80`** | **`0.00%`** | **`0.00%`** |

*Tổng hợp đa seed `GNN-PPO` (3 seeds `101, 202, 303` — Zero-Shot Transfer):* Mean Reward **`67.58 ± 4.30`**, Completion **`92.00%`**.

![Fig 1. 4-Tier Policy Evaluation](../assets/charts/fig1_4way_reward_and_completion.svg)

![Fig 2. Unmasked Invalid Action Rate](../assets/charts/fig2_unmasked_violation_rate.svg)

---

## 3. Kết quả 8 Cổng Thoát Cứng (`eval_v6_gates.py`) & Ablation Study

### 3.1. Bảng Xác nhận 8 / 8 Cổng Thoát Cứng (`PASSED`)

| Cổng | Tiêu chí Cứng | Kết quả Đo Thực tế | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Gate 1 — Budget** | `3 seeds × >= 350,000` steps/seed, không early-stop | `[350000, 350000, 350000]`, `stopped_early=[false,false,false]` | **PASS** |
| **Gate 2 — DAG SHA-256** | Khớp 100% SSoT `== manifest_v6 == zip/metadata` | `bf49a83672f40fff81ecdb7a3b72af28e1ba071144bd73671e3ef8b3b69b4b0e` | **PASS** |
| **Gate 3 — Stability** | `0` NaN/Inf, rolling `Critic R² >= 0.90`, entropy `∈ [0.15, 1.20]` | Rolling train $R^2 = [0.9783, 0.9606, 0.9470]$ (`final_val_critic_r2 = [0.9202, 0.9382, 0.8504]`, Seed `101` được chọn đạt `0.9202`), $H = [0.5373, 0.6057, 0.5967]$, NaN `0` | **PASS** |
| **Gate 4 — Kịch bản A** | Thắng `B3` (Comp/Rew/Drop), `Align >= 65%`, `Core >= 0.65` | Comp `96.8%` (`47.4%`), Rew `141.42` (`77.17`), Drop `0.0%`, Align `67.6%`, Core `0.8488` | **PASS** |
| **Gate 5 — Kịch bản B** | Thắng `B3`, Comp `>= 75%`, Steps `<= B3` | Comp `92.8%` (`63.6%`), Rew `72.13` (`45.53`), Drop `0.8%`, Steps `45.20 <= 52.19` | **PASS** |
| **Gate 6 — Zero-Shot C** | Thắng `DQN` & `PPO`, `u_inv < 5.0%`, `m_viol == 0.0%` | Rew `73.33` (`48.52`/`42.10`), Comp `93.8%` (`92.4%`/`80.0%`), `u_inv = 0.0088%` | **PASS** |
| **Gate 7 — Sanity 4/4** | Đạt cả 4 kiểm chứng đơn điệu sư phạm (`v6.0`) | `forgetting` (`0.0 -> 0.9996`), `goal_shift` (`1.8218`), `guard` (`Learn_New`), `fatigue_aptitude` (`0.1322`) | **PASS** |
| **Gate 8 — Parity & Serving** | Parity PyTorch ↔ NumPy `<= 1e-5`, khớp SHA-256 live | `max_logit_diff = 4.77e-6`, `max_val_diff = 7.63e-6`, 4 modes, SHA-256 khớp | **PASS** |

### 3.2. Fair Ablation Study (`selected_seed = 101`)

- **Độ sâu Encoder (Zero-Shot trên `heldout_cloud_security_10`):**
  - `MLP-PPO Masked`: Reward `42.10` (`comp = 80.0%`, unmasked invalid `89.72%`)
  - `1-Layer GNN Masked`: Reward `68.77` (`comp = 90.6%`, unmasked invalid `0.32%`)
  - **`3-Layer GNN Masked`**: Reward **`73.33`** (`comp = 93.8%`, unmasked invalid **`0.0088%`**)
- **Đường cong Ngân sách Mẫu (In-Domain Focused):**
  - `87,500 steps`: Reward `64.42` (`comp = 83.0%`, drop `6.8%`)
  - `175,000 steps`: Reward `69.06` (`comp = 89.4%`, drop `5.2%`)
  - **`350,000 steps`**: Reward **`72.13`** (`comp = 92.8%`, drop **`0.8%`**) — hội tụ đơn điệu rõ rệt.

![Fig 5. Learning Curve & Critic R^2 (3 Seeds)](../assets/charts/fig5_training_learning_curve_3seeds.svg)

![Fig 3. Ablation Study](../assets/charts/fig3_learning_curve_ablation.svg)

---

## 4. Kiểm chứng Phục vụ Trực tuyến (Live Docker Microservices Serving)

- **Active Model trong `rec_ai_svc.model_registry`:** `gnn_ppo_v6_base` (`SHA-256 = 9876e87b0b0bff18a4d2a245082e8af9e5da89b8745ce626d97e2e8b0868322d`).
- **4/4 Pedagogical Sanity Checks (`POST /api/v2/admin/policy-inspector/sanity-checks`):** Xác nhận `all_passed = true` trực tiếp trên cụm Docker Compose đang chạy (`0%` mock).
- **Hiệu năng Cụm 4 Microservices (tham chiếu đo 20 VU trên API Gateway + 4 Schemas):**

![Fig 4. 20-VU Microservices Latency](../assets/charts/fig4_microservices_20vu_latency.svg)
