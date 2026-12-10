# Báo cáo Thực nghiệm Học Tăng cường Đồ thị (`GNN-PPO v6.1` — Zero-Leakage, 14 Chiều + ZPD Guardrail)

**Phiên bản:** `6.1.0` (Cập nhật ngày `2026-12-09`)
**Nguồn dữ liệu kiểm chứng:**
- Checkpoint chính thức (`v6.1`): `rl/artifacts/gnn_ppo_v6_1_base.zip` (`SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`)
- Rollback khả dụng: `rl/artifacts/gnn_ppo_v6_base.zip` (`v6.0`, `9876e87b...`) và `rl/artifacts/gnn_ppo_v5_base.zip` (`v5.0`)
- SSoT Đồ thị SE Thống nhất: `backend/app/seed/master_se_dag.json` (`dag_sha256 = bf49a83672f40fff81ecdb7a3b72af28e1ba071144bd73671e3ef8b3b69b4b0e`)
- Manifest: `rl/artifacts/manifest_v6_1.json` (`selected_seed = 303`, `final_critic_r2 = 0.9738`)
- Lịch sử huấn luyện 3 seeds: `rl/artifacts/training_history_v6_1.json`
- Báo cáo đối sánh 500 episodes & 8 Cổng Thoát Cứng: `rl/artifacts/evaluation_v6_1_report.json`

> **Lưu ý khoa học bắt buộc (`.agents/rules/rl-evidence.md`):** Toàn bộ kết quả định lượng dưới đây được đo trong môi trường mô phỏng học viên đa cụm SE (`MultiDomainStudentSimulatorEnv v6.1`, `dt = 0.25d`, tham số ẩn persona và độ mệt mỏi phiên). Kết quả trong mô phỏng chứng minh năng lực học cấu trúc DAG, chọn nhánh thích nghi theo năng lực quan sát được, tuân thủ bất biến tuần tự (`placement_cleared` 0.50, `0.60/0.65` trước Tier 5, **ZPD Fatigue Safety Guard**) và khái quát hóa Zero-Shot của `GNN-PPO v6.1`, **không** đồng nhất với hiệu quả học tập trên người thật trước khi có thử nghiệm thực địa (Pilot Study).

---

## 1. Thiết kế Thực nghiệm `v6.1` & Chống Rò rỉ Dữ liệu (Zero-Leakage)

1. **Không gian trạng thái 14 chiều/node thuần quan sát (`NODE_FEAT_DIM = 14`, `MAX_NODES_PAD = 40`):**
   - **12 chiều nền (`0..11`):** `[depth_norm, confidence, retention, is_eligible, needs_review, tier_difficulty, code_score, is_goal_path, is_shared_core, fail_streak_norm, hint_latency_friction, has_lab_flag]`.
   - **2 chiều mở rộng (`12..13`):** `cluster_pass_rate` (tỷ lệ đạt làm mịn Laplace theo cụm, khởi tạo `0.50`) và `session_fatigue_signal` (tỷ lệ trượt trên cửa sổ phiên gần nhất). Cấm tuyệt đối rò rỉ tham số ẩn $(\vec{\alpha}, \beta_{\text{code}}, \lambda_{\text{forget}}, \gamma_{\text{load}}, \text{frustration})$.
   - Kết hợp ma trận kề có hướng chuẩn hóa theo bậc hàng ($\tilde{\mathbf{A}}_{\text{in}}, \tilde{\mathbf{A}}_{\text{out}}$).
2. **Nâng cấp Đồng bộ Nghiệp vụ `v6.1` (`domain_graphs.py`, `sim_dynamics.py`, `guardrail.py`):**
   - **Đồng bộ `placement_cleared` (INV-SEQ-04):** Nút hoàn thành từ Placement Test (`depth = 0.50`, `placement_cleared = True`) mở khóa node kế tiếp ngay ở `0.50` trong khi giữ nút gốc ở chế độ `DEEP_PROBE` (chặn đẩy sớm `CODE_PRACTICE` hoặc học lại `LEARN_NEW`).
   - **Bậc trung gian `0.60/0.65` trước Tier 5:** Phản ánh chuẩn thực tế học viên vượt qua một phần Depth Probe nhưng chưa qua Tier 5 nên chưa mở Engineering Lab.
   - **ZPD Fatigue Safety Guard & Goal-Retention Seal (`PolicyGuardrailStrategy`):** Khi học viên mệt mỏi (`SESSION_FATIGUE_SIGNAL >= 0.50`), lớp guardrail chia sẻ giữa Train/Eval/Production chặn đẩy bài mới/lab Tier `>= 3` nếu còn lựa chọn ôn tập hoặc củng cố nhẹ hơn (`dropout = 0.0%`), và tự động khóa retention `>= 0.65` khi toàn bộ mục tiêu đã đạt `depth >= 1.0`.
3. **Tách biệt tuyệt đối Train / Validation / Zero-Shot Test (`master_se_dag.json`):**
   - **Tập huấn luyện (`TRAIN_DOMAINS`):** 5 cụm SE (`backend`, `frontend`, `devops`, `data_engineering`, `testing_qa`) + chế độ `se_adaptive_master` (`33` nút canonical, `6` Core Spine `is_shared=True`).
   - **Chọn checkpoint & chọn seed:** Thực hiện **100% trên `TRAIN_SCENARIOS` với `val_seed = 999`** (xếp hạng theo `mean_reward + 60.0 * completion_rate` trên chính sách `gnn_ppo_masked` thực tế). Đồ thị giữ ngoài `heldout_cloud_security_10` (10 nút rời rạc tuyệt đối) **không bao giờ được truy cập** trong quá trình train hay chọn model.
   - **Đánh giá cuối cùng:** Cố định **500 episodes** với `eval_seed = 2026` trên cả **3 kịch bản**.
   - **Ngân sách huấn luyện công bằng:** **3 seeds (`101, 202, 303`) × `350,000` steps/seed** (`stopped_early = [false, false, false]`, `0` NaN/Inf).

---

## 2. Kết quả Đối sánh 4 Cấp (500 Episodes/Kịch bản, `eval_seed = 2026`)

### 2.1. Kịch bản A — Master Unified SE DAG (`se_adaptive`, 33 nút)

| Chính sách | Mean Reward ± Std | Completion Rate | Dropout Rate | Aptitude Alignment | Core Retention | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` | `-14.77 ± 14.04` | `0.0%` | `44.6%` | `24.0%` | `0.7825` | `0.00%` |
| `heuristic_b2` | `6.36 ± 18.06` | `0.0%` | `0.4%` | `25.0%` | `0.8029` | `0.00%` |
| `heuristic_b3` (Strong Rule + Ebbinghaus) | `73.06 ± 47.50` | `47.4%` | `50.4%` | `22.8%` | `0.8045` | `0.00%` |
| `dqn_mlp_unmasked` | `-377.78 ± 12.26` | `0.0%` | `0.0%` | `0.0%` | `0.8838` | `0.00%` |
| `dqn_mlp_masked` | `-9.59 ± 17.53` | `0.0%` | `0.0%` | `17.6%` | `0.8720` | `0.00%` |
| `ppo_mlp_unmasked` | `-383.02 ± 11.78` | `0.0%` | `0.0%` | `0.0%` | `0.8196` | `0.00%` |
| `ppo_mlp_masked` | `-2.93 ± 16.34` | `0.0%` | `0.0%` | `18.0%` | `0.8694` | `0.00%` |
| `gnn_ppo_unmasked` | `122.73 ± 21.34` | `93.6%` | `0.0%` | `68.4%` | `0.8395` | `0.00%` |
| **`gnn_ppo_masked` (`v6.1`, Seed 303)** | **`123.06 ± 20.82`** | **`97.0%`** | **`0.0%`** | **`68.6%`** | **`0.8493`** | **`0.00%`** |

### 2.2. Kịch bản B — 5 Cụm SE Chuyên sâu (`focused_domains`)

| Chính sách | Mean Reward ± Std | Completion Rate | Dropout Rate | Mean Steps | Invalid Rate (Unmasked) | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` | `-33.53 ± 31.03` | `0.0%` | `20.6%` | `75.00` | `28.57%` | `0.00%` |
| `heuristic_b2` | `36.73 ± 27.06` | `73.6%` | `0.0%` | `58.89` | `13.18%` | `0.00%` |
| `heuristic_b3` (Strong Rule + Ebbinghaus) | `41.78 ± 27.22` | `60.6%` | `36.4%` | `52.72` | `2.38%` | `0.00%` |
| `dqn_mlp_unmasked` | `-301.42 ± 69.24` | `0.0%` | `0.0%` | `75.00` | `93.65%` | `0.00%` |
| `dqn_mlp_masked` | `54.81 ± 13.99` | `89.2%` | `0.4%` | `51.62` | `0.00%` | `0.00%` |
| `ppo_mlp_unmasked` | `-246.50 ± 63.53` | `0.0%` | `0.2%` | `75.00` | `97.45%` | `0.00%` |
| `ppo_mlp_masked` | `50.79 ± 16.70` | `82.6%` | `0.0%` | `55.25` | `0.00%` | `0.00%` |
| `gnn_ppo_unmasked` | `64.86 ± 13.77` | `96.8%` | `0.0%` | `42.74` | `0.13%` | `0.00%` |
| **`gnn_ppo_masked` (`v6.1`, Seed 303)** | **`65.00 ± 13.62`** | **`97.0%`** | **`0.0%`** | **`42.52`** | **`0.00%`** | **`0.00%`** |

*Tổng hợp đa seed `GNN-PPO` (3 seeds `101, 202, 303` — Focused In-Domain):* Mean Reward **`66.33 ± 1.00`**, Completion **`91.73%`**.

### 2.3. Kịch bản C — Chuyển giao Zero-Shot (`heldout_cloud_security_10`, 10 nút hoàn toàn mới)

| Chính sách | Mean Reward ± Std | Completion Rate | Dropout Rate | Mean Steps | Invalid Rate (Unmasked) | Masked Violation |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `heuristic_b1` | `-24.04 ± 21.24` | `0.0%` | `24.4%` | `75.00` | `22.21%` | `0.00%` |
| `heuristic_b2` | `37.32 ± 26.02` | `68.6%` | `0.2%` | `62.85` | `8.85%` | `0.00%` |
| `heuristic_b3` (Strong Rule + Ebbinghaus) | `42.21 ± 28.31` | `63.2%` | `34.8%` | `52.61` | `2.54%` | `0.00%` |
| `dqn_mlp_unmasked` | `-290.65 ± 67.71` | `0.0%` | `0.0%` | `75.00` | `94.88%` | `0.00%` |
| `dqn_mlp_masked` | `53.15 ± 15.93` | `96.4%` | `0.6%` | `53.42` | `0.00%` | `0.00%` |
| `ppo_mlp_unmasked` | `-211.62 ± 14.23` | `0.0%` | `0.2%` | `75.00` | `95.13%` | `0.00%` |
| `ppo_mlp_masked` | `43.51 ± 16.70` | `84.8%` | `0.0%` | `60.90` | `0.00%` | `0.00%` |
| `gnn_ppo_unmasked` (3-Layer GNN) | `64.04 ± 15.21` | `99.0%` | `0.4%` | `42.82` | **`0.0986%`** | `0.00%` |
| **`gnn_ppo_masked` (3-Layer GNN, `v6.1`)** | **`64.45 ± 14.43`** | **`99.6%`** | **`0.0%`** | **`42.52`** | **`0.00%`** | **`0.00%`** |

*Tổng hợp đa seed `GNN-PPO` (3 seeds `101, 202, 303` — Zero-Shot Transfer):* Mean Reward **`66.19 ± 1.25`**, Completion **`92.73%`**.

![Fig 1. 4-Tier Policy Evaluation](../assets/charts/fig1_4way_reward_and_completion.svg)

![Fig 2. Unmasked Invalid Action Rate](../assets/charts/fig2_unmasked_violation_rate.svg)

---

## 3. Kết quả 8 Cổng Thoát Cứng (`eval_v6_gates.py`) & Ablation Study

### 3.1. Bảng Xác nhận 8 / 8 Cổng Thoát Cứng (`PASSED`)

| Cổng | Tiêu chí Cứng | Kết quả Đo Thực tế (`v6.1`) | Trạng thái |
| :--- | :--- | :--- | :---: |
| **Gate 1 — Budget** | `3 seeds × >= 350,000` steps/seed, không early-stop | `[350000, 350000, 350000]`, `stopped_early=[false,false,false]` | **PASS** |
| **Gate 2 — DAG SHA-256** | Khớp 100% SSoT `== manifest_v6_1 == zip/metadata` | `bf49a83672f40fff81ecdb7a3b72af28e1ba071144bd73671e3ef8b3b69b4b0e` | **PASS** |
| **Gate 3 — Stability** | `0` NaN/Inf, rolling `Critic R² >= 0.90`, entropy `∈ [0.15, 1.20]` | Rolling train $R^2 = [0.9582, 0.9654, 0.9738]$ (Seed `303` đạt `0.9738`), $H = [0.5940, 0.6445, 0.4614]$, NaN `0` | **PASS** |
| **Gate 4 — Kịch bản A** | Thắng `B3` (Comp/Rew/Drop), `Align >= 65%`, `Core >= 0.65` | Comp `97.0%` (`47.4%`), Rew `123.06` (`73.06`), Drop `0.0%` (`50.4%`), Align `68.6%`, Core `0.8493` | **PASS** |
| **Gate 5 — Kịch bản B** | Thắng `B3`, Comp `>= 75%`, Steps `<= B3` | Comp `97.0%` (`60.6%`), Rew `65.00` (`41.78`), Drop `0.0%` (`36.4%`), Steps `42.52 <= 52.72` | **PASS** |
| **Gate 6 — Zero-Shot C** | Thắng `DQN` & `PPO`, `u_inv < 5.0%`, `m_viol == 0.0%` | Rew `64.45` (`53.15`/`43.51`), Comp `99.6%` (`96.4%`/`84.8%`), `u_inv = 0.0986%` | **PASS** |
| **Gate 7 — Sanity 5/5** | Đạt cả **5** kiểm chứng đơn điệu sư phạm (`v6.1`) | `forgetting` (`0.0 -> 0.9990`), `goal_shift` (`1.2387`), `frustration_guard` (`Learn_New`), `fatigue_aptitude` (`0.0200`), `placement_cleared_depth50_probe_guard` (`p_lab=0.0, p_learn=0.0, Deep_Probe`) | **PASS** |
| **Gate 8 — Parity & Serving** | Parity PyTorch ↔ NumPy `<= 1e-5`, khớp SHA-256 live | `max_logit_diff = 7.63e-6`, `max_val_diff = 3.81e-6`, 4 modes, SHA-256 khớp | **PASS** |

### 3.2. Fair Ablation Study (`selected_seed = 303`)

- **Độ sâu Encoder (Zero-Shot trên `heldout_cloud_security_10`):**
  - `MLP-PPO Masked`: Reward `43.51` (`comp = 84.8%`, `steps = 60.90`, unmasked invalid `95.13%`)
  - `1-Layer GNN Masked`: Reward `65.22` (`comp = 96.0%`, `steps = 45.49`, unmasked invalid `2.79%`)
  - **`3-Layer GNN Masked`**: Reward **`64.45`** (**`comp = 99.6%`**, **`steps = 42.52`**, unmasked invalid **`0.0986%`**)
- **Đường cong Ngân sách Mẫu (In-Domain Focused):**
  - `87,500 steps`: Reward `63.67` (`comp = 95.6%`, `steps = 43.88`)
  - `175,000 steps`: Reward `63.55` (`comp = 95.6%`, `steps = 43.90`)
  - **`350,000 steps`**: Reward **`65.00`** (`comp = 97.0%`, `steps = 42.52`) — hội tụ ổn định.

![Fig 5. Learning Curve & Critic R^2 (3 Seeds)](../assets/charts/fig5_training_learning_curve_3seeds.svg)

![Fig 3. Ablation Study](../assets/charts/fig3_learning_curve_ablation.svg)

---

## 4. Kiểm chứng Phục vụ Trực tuyến (Live Docker Microservices Serving)

- **Active Model trong `rec_ai_svc.model_registry`:** `gnn_ppo_v6_1_base` (`SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`), giữ sẵn `gnn_ppo_v6_base` và `gnn_ppo_v5_base` để *1-Click Rollback*.
- **5/5 Pedagogical Sanity Checks (`POST /api/v2/admin/policy-inspector/sanity-checks`):** Xác nhận `all_passed = true` (`5/5`, bao gồm kiểm chứng `placement_cleared_depth50_probe_guard`) trực tiếp trên cụm Docker Compose đang chạy.
- **Hiệu năng Cụm 4 Microservices (tham chiếu đo 20 VU trên API Gateway + 4 Schemas):**

![Fig 4. 20-VU Microservices Latency](../assets/charts/fig4_microservices_20vu_latency.svg)
