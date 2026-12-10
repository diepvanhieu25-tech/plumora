# Plumora RL Research & Shared Zero-Torch Kernel (`v6.1`)

Thư mục `rl/` chứa môi trường mô phỏng học viên đa cụm SE (`Gymnasium`), mô hình **`GNN-PPO v6.1` (`14-dim`, Zero-Leakage)** bằng PyTorch Tensor thuần, bộ 8 Cổng Thoát Cứng (`eval_v6_gates.py`), cùng **Lõi Toán/RL Zero-Torch (`plumora_rl.domain` & `plumora_rl.inference`)** dùng chung trực tiếp với cụm Microservices Backend.

---

## 1. Cấu trúc Gói `plumora_rl`

| Module | Phụ thuộc PyTorch / Gym | Vai trò chính |
| :--- | :---: | :--- |
| `plumora_rl.domain` | **Không (`Zero-Torch`, thuần NumPy)** | SSoT cho `GraphObservationBuilder` (**14 chiều**, $\tilde{\mathbf{A}} = \mathbf{D}^{-1}\mathbf{A}$), `PolicyGuardrailStrategy` (`INV-SEQ-01..05`, **ZPD Fatigue Safety Guard**, **Goal-Retention Seal**), `EbbinghausMemoryModel` ($R(t) = e^{-\Delta t/S}$) và `MultiObjectiveRewardCalculator`. |
| `plumora_rl.inference` | **Không (`Zero-Torch`, thuần NumPy)** | `NumpyGnnPredictor` (3-layer Residual Actor + Dedicated 3-layer Critic, parity PyTorch $\le 10^{-5}$) và `micro_batch_ppo_update` ràng buộc `KL <= 0.02`. |
| `plumora_rl.domain_graphs` & `sim_dynamics` | Có (`Gymnasium`) | Nạp SSoT `master_se_dag.json` (`33` khái niệm, `has_code_challenge`, `heldout_cloud_security_10` 10 nút) & mô phỏng `0.60/0.65` + `placement_cleared` prior. |
| `plumora_rl.multidomain_sim` | Có (`Gymnasium`) | `MultiDomainStudentSimulatorEnv` (`v6.1`, `14-dim` Zero-Leakage, `5` cụm + `se_adaptive` + `Zero-Shot`). |
| `plumora_rl.gnn_ppo` | Có (`PyTorch`) | `GnnActorCritic` & CleanRL Maskable PPO Trainer (`3 seeds × 350,000` steps). |
| `plumora_rl.evaluate_v6` & `eval_v6_gates` | Có (`PyTorch`, `SB3`) | Huấn luyện & kiểm định **8/8 Hard Exit Gates** (`eval_seed = 2026`, `500` episodes/kịch bản) + **5/5 Sanity Checks**. |

---

## 2. Gói Bằng chứng Hiện hành (`rl/artifacts/`)

- **`gnn_ppo_v6_1_base.zip`:** Checkpoint mặc định hiện tại (`selected_seed = 303`, `3 × 350k` steps/seed, `SHA-256 = c12ba58f4ec144ee5a57759888613440a8a963c20a2d30f5302273b096f3848d`, `Critic R² = [0.9582, 0.9654, 0.9738]`).
- **`manifest_v6_1.json`, `training_history_v6_1.json`, `evaluation_v6_1_report.json`:** Bằng chứng 8/8 Hard Gates, 5/5 Sanity Checks, Scenario A `97.0%`, B `97.0%`, C Zero-Shot `99.6%` (`0.00%` masked violation). *(Lưu giữ thêm `gnn_ppo_v6_base.zip` cho 1-Click Rollback và artifacts `v2`/`v5` cho các test hồi quy lịch sử).*
- *(Theo `.agents/rules/rl-evidence.md`: Kết quả mô phỏng không chứng minh hiệu quả trên người học thật.)*

---

## 3. Lệnh Kiểm thử & Tái lập Thực nghiệm

```bash
cd rl
uv sync --frozen
uv run ruff check .
uv run mypy src tests
uv run pytest                     # 26 tests (parity <= 1e-5, zero-Torch, 5/5 sanity checks)

# Kiểm chứng báo cáo & hash
sha256sum artifacts/gnn_ppo_v6_1_base.zip
```
