# Báo cáo Thực nghiệm Học Tăng cường Đồ thị (`GNN-PPO v5.0` — Zero-Leakage)

**Phiên bản:** `5.0.0` (Cập nhật ngày `2026-12-01`)
**Nguồn dữ liệu kiểm chứng:**
- Checkpoint chính thức: `rl/artifacts/gnn_ppo_v5_base.zip` (`SHA-256 = 54fbd6f087106c5586be08f626ad759122e0a03b0c76e2a934270a56370b8377`)
- Manifest: `rl/artifacts/manifest_phase3.json` (`selected_seed = 202`, `final_critic_r2 = 0.9572`)
- Lịch sử huấn luyện 3 seeds: `rl/artifacts/training_history.json`
- Báo cáo đối sánh 500 episodes: `rl/artifacts/evaluation_phase3_report.json`

> **Lưu ý khoa học bắt buộc (`.agents/rules/rl-evidence.md`):** Toàn bộ kết quả định lượng dưới đây được đo trong môi trường mô phỏng học viên đa cụm SE (`UnifiedSEStudentSimulatorEnv`, `dt = 0.25d`, 4 tham số ẩn persona). Kết quả trong mô phỏng chứng minh năng lực học cấu trúc DAG, tránh vi phạm tiên quyết và khái quát hóa Zero-Shot của kiến trúc `GNN-PPO`, **không** đồng nhất với hiệu quả học tập trên người thật trước khi có thử nghiệm thực địa (Pilot Study).

---

## 1. Thiết kế Thực nghiệm & Chống Rò rỉ Dữ liệu (Zero-Leakage)

1. **Không gian trạng thái 12 chiều/node (`NODE_FEAT_DIM = 12`):**
   `[depth_norm, confidence, retention, is_eligible, needs_review, tier_difficulty, code_score, is_goal_path, is_shared_core, fail_streak_norm, hint_latency_friction, has_lab_flag]` kết hợp ma trận kề có hướng chuẩn hóa theo bậc hàng ($\tilde{\mathbf{A}}_{\text{in}}, \tilde{\mathbf{A}}_{\text{out}}$).
2. **Tách biệt tuyệt đối Train / Validation / Zero-Shot Test:**
   - **Tập huấn luyện (`TRAIN_DOMAINS`):** 5 cụm SE (`backend` 12 nút, `frontend` 10 nút, `devops` 9 nút, `data_engineering` 8 nút, `testing_qa` 8 nút).
   - **Chọn checkpoint & Early-Stopping:** Thực hiện **100% trên `TRAIN_DOMAINS` với `val_seed = 999`** (30 episodes/mốc kiểm định). Đồ thị giữ ngoài `heldout_data_eng_graph` (10 nút) **không bao giờ được truy cập** trong quá trình huấn luyện, tinh chỉnh siêu tham số hay chọn `best_state_dict`.
   - **Đánh giá cuối cùng:** Chạy cố định **500 episodes** với `eval_seed = 2026` trên cả hai kịch bản (*In-Domain* và *Zero-Shot Transfer*).
3. **Thuật toán CleanRL Maskable PPO + Residual Gating:**
   - Mạng 3-Layer Directed GNN (`hidden_dim = 64`, `res_gate` học được + LayerNorm + Orthogonal Init), tương đương số học tuyệt đối giữa PyTorch và lõi phục vụ Zero-Torch NumPy (`max_logit_diff <= 1.43e-6`, `val_diff <= 7.63e-6`).
   - Ngân sách công bằng **3 seeds (`101, 202, 303`) × `120,000` steps/seed**, `rollout_steps = 2048`, `minibatch_size = 256`, `lr = 8e-4 -> 1e-4`, scale-aware Value Clipping (`v_clip_range = 10.0`), `target_kl = 0.02`, annealed auxiliary validity NLL (`0.90 -> 0.25`), và *Goal Curriculum* (`4–8 -> 8–15 -> full graph`).

---

## 2. Kết quả Đối sánh 4 Cấp (500 Episodes, `eval_seed = 2026`)

### 2.1. Kịch bản A — In-Domain (5 Cụm SE đã biết)

| Chính sách | Mean Reward ± Std | Median (IQR) | Completion Rate | Invalid Rate (Unmasked) | Prereq Violation | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` (Naive Theory-Only Tier) | `10.80 ± 22.93` | `13.62 (35.35)` | `0.0%` | `11.93%` | `0.00%` | `0.00%` |
| `heuristic_b2` (Valid-Random) | `56.75 ± 14.67` | `57.48 (22.00)` | `57.4%` | `2.32%` | `0.00%` | `0.00%` |
| `heuristic_b3` (Strong Pedagogical Rule) | `61.11 ± 13.24` | `63.53 (16.82)` | `75.0%` | `2.25%` | `0.00%` | `0.00%` |
| `dqn_mlp_unmasked` | `-161.75 ± 42.19` | `-149.22 (14.74)` | `0.0%` | `85.28%` | `11.08%` | `0.00%` |
| `dqn_mlp_masked` | `37.23 ± 14.20` | `33.35 (23.26)` | `28.8%` | `0.00%` | `0.00%` | `0.00%` |
| `ppo_mlp_unmasked` | `-145.26 ± 23.12` | `-141.47 (23.13)` | `0.0%` | `84.96%` | `1.18%` | `0.00%` |
| `ppo_mlp_masked` | `32.98 ± 14.84` | `30.47 (14.08)` | `21.0%` | `0.00%` | `0.00%` | `0.00%` |
| `gnn_ppo_unmasked` (3-Layer GNN) | **`64.96 ± 16.28`** | **`70.64 (25.72)`** | `57.4%` | **`0.39%`** | **`0.00%`** | `0.00%` |
| **`gnn_ppo_masked` (3-Layer GNN, v5.0)** | **`65.25 ± 15.57`** | **`70.45 (25.79)`** | `57.2%` | **`0.00%`** | **`0.00%`** | **`0.00%`** |

*Tổng hợp đa seed `GNN-PPO` (3 seeds `101, 202, 303` — In-Domain):* **`62.47 ± 1.98`**.

### 2.2. Kịch bản B — Zero-Shot Transfer (`heldout_data_eng_graph`, 10 nút chưa từng thấy)

| Chính sách | Mean Reward ± Std | Median (IQR) | Completion Rate | Invalid Rate (Unmasked) | Prereq Violation | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` (Naive Tier) | `23.71 ± 10.84` | `25.92 (12.89)` | `0.0%` | `5.36%` | `0.00%` | `0.00%` |
| `heuristic_b2` (Valid-Random) | `57.22 ± 16.05` | `53.63 (27.05)` | `40.6%` | `1.50%` | `0.00%` | `0.00%` |
| `heuristic_b3` (Strong Pedagogical Rule) | `62.49 ± 15.80` | `63.82 (29.35)` | `69.6%` | `2.91%` | `0.00%` | `0.00%` |
| `dqn_mlp_masked` | `31.79 ± 10.58` | `30.91 (11.79)` | `8.4%` | `0.00%` | `0.00%` | `0.00%` |
| `ppo_mlp_masked` | `31.15 ± 9.43` | `30.65 (8.03)` | `8.2%` | `0.00%` | `0.00%` | `0.00%` |
| `gnn_ppo_unmasked` (3-Layer GNN) | **`70.04 ± 21.92`** | **`69.92 (31.82)`** | `49.0%` | **`0.57%`** | **`0.00%`** | `0.00%` |
| **`gnn_ppo_masked` (3-Layer GNN, v5.0)** | **`71.06 ± 18.69`** | **`75.68 (32.43)`** | **`50.2%`** | **`0.00%`** | **`0.00%`** | **`0.00%`** |

*Tổng hợp đa seed `GNN-PPO` (3 seeds `101, 202, 303` — Zero-Shot):* **`66.98 ± 4.83`** (vượt `+7.2%` so với Strong Pedagogical Rule `B3` và `+115%` so với `PPO-MLP Masked`).

![Fig 1. 4-Tier Policy Evaluation](../assets/charts/fig1_4way_reward_and_completion.svg)

![Fig 2. Unmasked Invalid Action Rate](../assets/charts/fig2_unmasked_violation_rate.svg)

---

## 3. Phân tích Hội tụ Critic & Fair Ablation Study

- **Critic Explained Variance ($R^2$):** Đạt **`0.9572`** ở `selected_seed = 202` (vượt xa ngưỡng `>= 0.75`), chứng minh hàm giá trị $V_\phi(s)$ dự báo chính xác lợi tức dài hạn trên không gian đồ thị biến thiên kích thước.
- **Độ sâu Encoder (Zero-Shot, cùng LR `8e-4 -> 1e-4` và validation selection):**
  - `MLP-PPO Masked`: `31.15` (completion `8.2%`)
  - `1-Layer GNN Masked`: `70.11` (completion `48.4%`, unmasked invalid `0.52%`)
  - **`3-Layer GNN Masked`**: **`71.06`** (median **`75.68`**, completion **`50.2%`**, unmasked invalid `0.57%`)
- **Đường cong Ngân sách Mẫu (In-Domain, fair ablation):**
  - `30,000 steps`: `57.64` (completion `44.4%`)
  - `60,000 steps`: `62.28` (completion `53.6%`)
  - **`120,000 steps`**: **`65.25`** (completion **`57.2%`**) — tăng đơn điệu theo ngân sách huấn luyện.

![Fig 5. Learning Curve & Critic R^2 (3 Seeds)](../assets/charts/fig5_training_learning_curve_3seeds.svg)

![Fig 3. Ablation Study](../assets/charts/fig3_learning_curve_ablation.svg)

---

## 4. Kiểm chứng Hành vi & Phục vụ Trực tuyến (Behavioral Sanity Checks & Serving)

1. **3/3 Behavioral Sanity Checks PASS** trên cụm Docker sống (`POST /api/v2/admin/policy-inspector/sanity-checks`, checkpoint `54fbd6f0...`):
   - *Forgetting Monotonicity (+30 ngày):* `p_review_fresh = 0.0` $\rightarrow$ `p_review_after_30d = 0.9657` (**PASS**).
   - *Goal-Conditioned Shift (`IS_GOAL_PATH`):* `policy_l1_shift = 1.0106` (**PASS**).
   - *Frustration / Sequential Guard (`INV-SEQ-02`):* `p_illegal_code_sandbox = 0.0`, `selected_mode = Learn_New` (**PASS**).
2. **Hiệu năng 4 Microservices (20 VU Load Benchmark):**

![Fig 4. 20-VU Microservices Latency](../assets/charts/fig4_microservices_20vu_latency.svg)
