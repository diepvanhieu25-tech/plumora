# Kế hoạch Đại tu Plumora `v10.0` (Back-Office + Unslop UI/UX + Master Unified SE DAG) & `RL v6.0`

- **Phiên bản mục tiêu:** `v10.0.0` (`RL v6.0`)
- **Nhánh thực thi:** `feat/v10-backoffice-dag-rl-v6` (từ `main` `d38bfdb`)
- **Trạng thái Gate 1:** **APPROVED** (`/goal Đồng ý triển khai` — `2026-12-07`)
- **Quyết định Kiến trúc liên quan:** `D-61`..`D-65` tại [docs/decisions.md](decisions.md)

---

## 1. Bảng Theo dõi Tiến độ & Bảo toàn Ngữ cảnh (Slice Ledger)

> **Quy tắc vận hành (Anti-Drift & Anti-Hardcode):**
> 1. Đọc lại mục tiêu, danh sách file và Exit Criteria của Sub-Slice trước khi code.
> 2. Mọi file production mới hoặc sửa đổi **bắt buộc `<= 550 LOC`**.
> 3. Không bao giờ hạ chuẩn gate, rút ngắn training `< 350,000` steps/seed, chèn số cứng giả hoặc mock API khi chụp Chromium.
> 4. Gặp bất kỳ cờ dừng `STOP-*` nào → dừng ngay lập tức và báo người dùng / hand back planner kèm log thật.

| Slice | Nội dung chính | AC IDs | Trạng thái | Max LOC / Kết quả kiểm chứng |
| --- | --- | --- | --- | --- |
| `SLICE-1A` | `master_se_dag.json` (SSoT 33 nút + 6 Core Spine + `heldout_cloud_security_10`), đồng bộ 5 seed domain, `se_goal_blueprints.json` (6 blueprints gồm `se_adaptive` + `devops`), `seed_v2_loader.py`, `learning_path.py` (`se_adaptive` unlock) | `AC-V10-01`..`03` | `DONE` | `seed_v2_loader.py` 534 LOC; `26/26` pytest + LOC guard + `ruff` 0 + `mypy --strict` 116 files 0 |
| `SLICE-1B` | Vá `outbox.py` + `completion_helpers.py` (6 cột `rl_experience_buffer` + loại `demo`), `rubric_grader.py` recompute, chặn hard-delete `published` + `delete-impact`, Cohort/Bottleneck 30d, AI Center ZPD/KL/Copilot 5 tầng, Alembic `0004` + `backoffice_notifications` + `last_login_at` | `AC-V10-04`..`08` | `DONE` | `152/152` pytest (`6/6` `test_v10_backoffice_and_rl_pipeline`) + LOC guard `<=550` + `ruff` 0 + `mypy --strict` 119 files 0 |
| `SLICE-2A` | Vá P1 đổi tầng 5-Depth + `useExpertDomainConcepts`, Dry-Run `60/65/75`, `ConceptDeprecateModal` + Rewire, Code Lab 3 loại + scroll sync, `PlaybookMicroChecksEditor`, `DiagramDslVisualForm`, `GoalBlueprintEditor`, nhãn/Lưu CMS rõ | `AC-V10-09`..`11` | `DONE` | `ExpertQuestionsPage` 535 LOC; `15/15` Vitest (`v10_backoffice_cms_fixes` + `expert_domains_studio_fixes` + `frontend_architecture_guard`) + `tsc` 0 |
| `SLICE-2B` | Trang riêng `/backoffice/notifications`, `backofficeNotificationsApi`, chuông topbar đọc DB, gỡ bỏ `CmsAuditSummaryStrip` | `AC-V10-12`..`13` | `DONE` | `BackOfficeNotificationsPage` 250 LOC; `25/25` Vitest (`v10_backoffice_notifications`, `backoffice_clean_ux`, `expert_domains_studio_fixes`, `portal_rbac_routing`, `v5_stage2_backoffice_ui`) |
| `SLICE-2C` | Đồng bộ tokens `Unslop` (`#f6f8f7`/`#111e19`/`#15803d`), xóa 94 hex cũ + `.pl-btn-tactile*` + `transition-all` + `#eef5fc`, Domain Tabs ngang CMS, AI Center badge động + Cohort 1 chỗ + RBAC cohort legend, `Exceptions-First` Governance | `AC-V10-14`..`17` | `DONE` | `eslint .` 0/0 + `tsc -b` 0 + **`19/19` Vitest (`73/73`)** + `vite build` 2350 modules; max LOC `535 <= 550` |
| `SLICE-3A` | Lõi RL `v6.0` 14 chiều Zero-Leakage (`MAX_NODES_PAD=40`), `domain_graphs.py` nạp SSoT, Simulator $\vec{\alpha}$ ẩn + Dropout, bộ máy 4 mục tiêu thống nhất Kịch bản A & B, Serving & Parity `<= 1e-5` | `AC-V10-18`..`20` | `DONE` | `rl` `22/22` pytest + `ruff`/`mypy --strict` 0; `backend` `153/153` pytest + `ruff` 0 + `mypy --strict` 119 files 0; all `<= 521 LOC` |
| `SLICE-3B` | Huấn luyện thật 3 seeds × `>= 350,000` steps/seed + Baselines, `evaluate_v6.py` với **8 Cổng Thoát Cứng** (`EXIT != 0` nếu trượt bất kỳ cổng nào), tái tạo 5 biểu đồ báo cáo | `AC-V10-21`..`22` | `DONE` | **8/8 Gates PASS (`EXIT 0`, 67m58s)**: Critic $R^2$ `[0.9783, 0.9606, 0.9470]`, Scenario A `96.8%` comp / `67.6%` align / `0.0%` drop, Scenario B `92.8%` comp / `45.20` steps, Scenario C `93.8%` comp / `0.0088%` u_inv, `4/4` sanity, parity `4.77e-6`/`7.63e-6`; SHA `9876e87b...8322d`; 5 SVG charts valid XML |
| `SLICE-4A` | Gắn `gnn_ppo_v6_base.zip` mặc định, `docker compose up -d --build`, Alembic `0004` + DB sạch, `7/7 ./scripts/ci_check.sh && git diff --check`, Chromium Desktop & Mobile audit | `AC-V10-23` | `DONE` | Docker 8/8 Healthy (`0004` + 33 nút/6 blueprints); live `gnn_ppo_v6_base` (`SHA 9876e87b...8322d`) & `4/4` sanity checks PASS; **`7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0** (`153/153` Backend, `22/22` RL, `18/18` Vitest `72/72`, `1/1` live integration, `audit_p3_slice1.cjs` + neg-control); **15/15 Desktop (`1440×900`) & Mobile (`390×844`) Chromium captures** inspected (`0` errors, `0px` overflow); `users_test_junk = 0`; max LOC `550 <= 550` |
| `SLICE-4B` | Cập nhật tài liệu (`decisions`, `spec`, `design`, `RL_PLAN`, `ui-design-system`, `RL_EXPERIMENTAL_REPORT`, `ACTIVE_SESSION`) & **Gate 3 Independent 4-Axis Review** | `AC-V10-24` | `DONE` | 6 tài liệu đồng bộ số liệu `v10.0` & `RL v6.0`; **Gate 3 Independent Review + Closure PASS** (đóng trọn 3/3 P1 + 5/5 P2 + 2/2 P3; `0` P0–P2 tồn đọng); Docker 8/8 + **`7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0** (`155/155` Backend, `22/22` RL, `18/18` Vitest `72/72`); `users_test_junk = 0`; `max LOC 550 <= 550` |

---

## 2. Hợp đồng Kỹ thuật Cốt lõi Cho Các Sub-Slice

### 2.1. `SLICE-1A`: Master Unified SE DAG (`master_se_dag.json`)
- **6 Core Foundation Spine (`is_shared: true`):**
  1. `net-internet` (T1, `[]`)
  2. `os-basics` (T1, `[]`)
  3. `web-http` (T2, `["net-internet"]`)
  4. `db-relational` (T2, `["os-basics"]`)
  5. `api-rest` (T3, `["web-http"]`)
  6. `docker-containers` (T2, `["os-basics", "net-internet"]`)
- **Toàn bộ 33 nút canonical:** hợp nhất 0 mâu thuẫn cạnh tiên quyết giữa `backend` (12), `frontend` (10), `devops` (9), `data_engineering` (8), `testing_qa` (8). Mọi cạnh `(u -> v)` trong từng domain projection phải hợp lệ theo đồ thị canonical.
- **`heldout_cloud_security_10`:** 10 nút hoàn toàn mới thuộc mảng Cloud & Zero-Trust Security không giao nhau với 33 nút huấn luyện.
- **6 Goal Blueprints (`se_goal_blueprints.json`):**
  - `fresher-se-core` (`path_mode: "se_adaptive"`): Software Engineer Toàn diện (6 nút Core Spine + 5 nút mốc 5 cụm SE, mở khóa học thích ứng toàn đồ thị 33 chủ đề, KHÔNG gắn nhãn `[backend]`).
  - `backend-system-design` (`focused_domain`, `backend`).
  - `frontend-architecture` (`focused_domain`, `frontend`).
  - `devops-cloud-sre` (`focused_domain`, `devops`).
  - `data-reliability-engineer` (`focused_domain`, `data_engineering`).
  - `quality-devops-sre` (`focused_domain`, `testing_qa`).

### 2.2. `SLICE-3A` / `SLICE-3B`: Hợp đồng RL `v6.0` (14 chiều) & 8 Cổng Thoát Cứng
- **14 chiều quan sát (0% rò rỉ):** `0..11` (12 chiều `v5.0`) + `12: cluster_pass_rate` (từ `attempt_records`, mặc định `0.5`) + `13: session_fatigue_signal` (tỉ lệ trượt trong 4 lượt gần nhất). Cấm tuyệt đối rò rỉ $\vec{\alpha}, \beta_{\text{code}}, \lambda_{\text{forget}}, \gamma_{\text{load}}, \text{frustration}$.
- **Output 4 chế độ khớp Web Learn:** `Learn_New`, `Deep_Probe`, `Code_Practice`, `Spaced_Review` + `behavior_prob`, `predicted_value_v`, `policy_entropy`, `policy_source`, `guardrail_applied`, `checkpoint_sha256`.
- **8 Cổng Thoát Cứng (`evaluate_v6.py`):**
  1. `3 seeds × >= 350,000` steps/seed, không early-stop `< 280k`.
  2. `dag_sha256` khớp 100% giữa `master_se_dag.json`, `manifest_v6.json`, `gnn_ppo_v6_base.zip/metadata.json`.
  3. `0` NaN/Inf, `final_critic_r2 >= 0.90` trên cả 3 seeds, `final_entropy in [0.15, 1.20]`.
  4. Kịch bản A (`se_adaptive`, 500 ep): `Completion >= B3`, `Reward > B3`, `Dropout < B3`, `Aptitude-Branch Alignment >= 65%`, `Core Retention >= 0.65`.
  5. Kịch bản B (`focused_domain`, 500 ep): `Completion >= B3` & `>= 75%`, `Reward > B3`, `Dropout < B3`, `Steps <= B3`.
  6. Kịch bản C Zero-Shot (`heldout_cloud_security_10`, 500 ep): thắng `DQN-MLP` & `PPO-MLP` về Reward & Completion; `Unmasked Invalid < 5.0%`; `Masked Violation == 0.0%`.
  7. `4/4` Pedagogical Sanity Checks PASS.
  8. Parity PyTorch ↔ NumPy `<= 1e-5` + Live Backend serving đúng `checkpoint_sha256`.

---

## 3. Cờ Dừng Báo Người Dùng (`STOP-*`)
- `STOP-RL-01`: Trượt bất kỳ cổng nào trong 8 Cổng Thoát Cứng sau huấn luyện đầy đủ.
- `STOP-RL-02`: Quá trình train RL sập/OOM/NaN/dừng trước `350,000` steps/seed.
- `STOP-RL-03`: Lệch `dag_sha256` hoặc parity `> 1e-5`.
- `STOP-DB-01`: Migration `0004` hoặc `seed_v2_loader` xung đột / rủi ro mất dữ liệu học thật.
- `STOP-UI-01`: Chromium thật có lỗi console/overflow hoặc file vượt `550 LOC`.
- `STOP-SCOPE-01`: Mâu thuẫn hợp đồng giữa `se_adaptive` và khóa 1 mục tiêu `D-60`.
