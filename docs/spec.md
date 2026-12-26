# Đặc tả Hành vi & Hợp đồng Hệ thống (`Plumora v11.9`)

Phiên bản hiện hành: **`11.9.0`** — **GATE 1–4 PASSED (`2026-12-27`, `D-82`, `main` `c780157`, PR `#18`–`#22`)**. Tham chiếu: [intent.md](intent.md), [design.md](design.md), [ui-design-system.md](ui-design-system.md), [decisions.md](decisions.md), [RL_PLAN.md](research/RL_PLAN.md).

---

## 1. Vai trò, Xác thực & Phân quyền RBAC

| Vai trò (`role`) | Cổng đăng nhập | Quyền hạn cốt lõi | Chặn truy cập trái phép (`401`/`403`) |
| :--- | :--- | :--- | :--- |
| **`learner`** | `/login`, `/register`, Google/GitHub OAuth (`portal="learner"`) | Khảo sát Discovery, Adaptive Placement (hoặc `placement/skip`), học Playbook, Đào sâu 5 tầng, Engineering Lab (kèm `lab-history`), Ôn tập *Ebbinghaus* và xem khuyến nghị `GNN-PPO` của chính `current_user.id`. | Cấm gọi `/api/v2/expert/*`, `/api/v2/admin/*`, `/api/v2/backoffice/*` hoặc truy cập dữ liệu user khác (`403`/`404`). |
| **`expert`** | `/backoffice/login` (`portal="expert"`) | Biên soạn 2-Space CMS URL-driven (DAG, SVG DSL, Playbook, Câu hỏi 5 tầng/Rubric, Engineering Labs, Goal Blueprints), chạy `AI Copilot`, `Readiness Gate`, `Shadow Check` và xem Cohort Analytics + Popover Chuông Rail (`/backoffice/notifications`). | Không được sửa lịch sử điểm học viên hay gọi `/api/v2/admin/*` (`activate`, `rollback`, xóa user). |
| **`admin`** | `/backoffice/login` (`portal="admin"`) | Toàn quyền **Trung tâm AI Khuyến nghị** (**4 tab URL-driven**: Hiệu quả AI `/observability`, `Safe Online RL` `/online-rl`, Quản lý phiên bản `/model-registry` gồm **`5/5` Sanity Checks** & `Activate`/`1-Click Rollback`, xóa model `BLOCKED`, và **`Giám sát LLM`** `/llm` với Ping & Reset Circuit), quản lý Users/RBAC (`Ghost-JWT Revocation`), xuất dữ liệu Pilot Study (CSV/JSON chống CWE-1236) và toàn quyền CMS/Cohort (**20 thẻ KPI** toàn Back-Office). | Tự bảo vệ chống tự khóa/xóa chính tài khoản admin đang đăng nhập (`409`/`422`). |

- **Xác thực sạch & OTP 6 số thuần (`v11.8`):** `Argon2id` password hash, `HttpOnly` cookie + `JWT Bearer (HS256)` có `jti`, thu hồi ngay lập tức theo user bằng Redis key `plumora:revoked_user:{user_id}` (*Ghost-JWT Revocation* trả `401`, fail-closed `503` cho quyền cao & mutation khi Redis lỗi). Đăng ký Email gửi **duy nhất mã OTP 6 số** (email HTML bảng `#14532D`, 1 dòng hash HMAC-SHA256 muối `rec_id` UUID theo `JWT_SECRET` + `hmac.compare_digest`, khóa nguyên tử Redis Lua 5 lần sai / 15 phút `429 OTP_TOO_MANY_ATTEMPTS`, cooldown gửi lại nguyên tử `60s`, giữ trạng thái qua F5 bằng `sessionStorage` và tự mở lại form OTP khi đăng nhập gặp `403 EMAIL_NOT_VERIFIED` trả `details.{email, email_masked}`). Đăng ký mới (Email & OAuth) tự động gán `cohort_type` qua `DEFAULT_LEARNER_COHORT=standard` (hỗ trợ tùy chọn `PILOT_INVITE_CODE` cho `pilot` và cô lập `qa_internal`). Môi trường dev chỉ seed sẵn `expert` và `admin`.

---

## 2. Đồ thị Tri thức SE Thống nhất & Học liệu (`master_se_dag.json`)

- **5 Cụm chuyên ngành & 33 Khái niệm lõi (`47` ánh xạ trong `content_svc.domain_concept_map`):**
  1. `backend` (12 nút), `frontend` (10 nút), `devops` (9 nút), `data_engineering` (8 nút), `testing_qa` (8 nút).
  2. **6 Core Foundation Spine (`is_shared = true`):** `net-internet`, `os-basics`, `web-http`, `db-relational`, `api-rest`, `docker-containers` — điểm năng lực `(user_id, concept_slug)` và $R(t)$ đồng bộ tự động qua lại giữa mọi cụm dùng chung; tên `title` và nội dung học liệu dùng chung được đồng bộ nhất quán qua Domain Graph Service.
  3. **6 Goal Blueprints (`se_goal_blueprints`):** Gồm `fresher-se-core` chạy chế độ **`path_mode = "se_adaptive"`** (mở khóa thích ứng toàn 33 khái niệm trên 5 cụm) và 5 blueprint **`"focused_domain"`** cho từng cụm chuyên sâu. Học viên chỉ giữ **1 Active Goal** duy nhất tại một thời điểm (cổng học mới của domain khác trả `409 DOMAIN_NOT_IN_ACTIVE_GOAL`, vẫn cho phép ôn tập *Spaced Review* các chủ đề đã học).
  4. **Đồ thị kiểm thử độc lập (`Zero-Shot`):** `heldout_cloud_security_10` (10 nút, 4 tầng) dùng cho đánh giá chuyển giao không huấn luyện lại của RL.
- **Chuẩn học liệu bắt buộc (`test_arch_v11_content_quality.py` kiểm soát 5 guard):**
  - `33/33` **Enterprise Playbooks 5 khối** (`450–650` từ, `## 4.` chứa 4–6 từ khóa tự học + 2 nguồn chính thống, `## 5.` render thẻ phản tư tương tác duy nhất tại `#playbook-sec-5`).
  - `33/33` **Sơ đồ Kiến trúc SVG DSL** thật (`0` node placeholder `"Kiểm soát & Giám sát"`).
  - `275` câu hỏi 5 tầng (`110` MCQ Tầng 1–2 cân bằng tỷ lệ đáp án đúng `<= 35%` ở toàn cục và từng tầng; `165` tự luận Tầng 3–5 kèm `GradingRubric` đạt $\ge 0.75$ trên `DeterministicRubricGrader`).
  - `33` **AI-Era Engineering Labs** phân bổ đúng **`15 code_fix` (`5` test cases) + `10 pr_review` + `8 incident_triage`** (`0 pr_audit`, `0` spoiler trong `GET code-challenge` và cấu hình).

---

## 3. Luồng Đánh giá, Bất biến Tuần tự (`INV-SEQ-01..05`) & *Ebbinghaus*

### 3.1. Onboarding Discovery 2 Nhánh & Adaptive Placement (`<= 50%` Cap)
1. **Bước 1 (`/onboarding/discover` — 2 nhánh, hội thoại Plumi 1 luồng thích ứng):**
   - *Nhánh 1 (đã rõ ngành):* Chọn thẳng 1 trong 6 Goal Blueprints (`fresher-se-core` chế độ `se_adaptive` hoặc 5 chuyên ngành) -> chuyển thẳng tới **Bước 2: Adaptive Placement**.
   - *Nhánh 2 (chưa rõ hợp ngành nào):* Hội thoại đơn tuyến cùng **Plumi** gồm **4 câu đơn** (gu công việc, nhịp thử thách, quỹ giờ/tuần, trình độ hiện tại; gỡ sạch thuật ngữ `"Holland"`/`"RIASEC"`/`"10 câu"` trên UI). Học viên `beginner` kết thúc ngay sau 4 câu (`answers: []`, công thức `45% interest + 25% ZPD + 15% prereq + 15% time/persistence`, hiển thị Top 3 không hiện radar 0%). Học viên `fresher`/`junior_plus` làm tiếp **5 câu MCQ nhanh** (`Câu 5/9..9/9`, 1 câu/cụm SE, chấm & chống trùng `question_id` phía server, công thức `35% interest + 30% ZPD + 20% prereq + 15% time/persistence`). Ngành khó (`devops`, `data_engineering`) không bị chặn cứng mà gắn nhãn `challenge_track` (*"Lộ trình Thử thách — Khởi đầu từ Nền tảng"*). Sau khi hoàn tất hoặc bỏ qua, nút điều hướng ẩn khỏi Header; gọi lại sau khi hoàn tất trả `409`.
2. **Bước 2 (`/domains/:domain/placement` & `/se-roadmap` 2 Pha):** Hỏi tối đa `5–6` câu phân tầng theo DAG (hỗ trợ `domain_slug == "se_adaptive"` giới hạn đúng **6 nút Core Spine** `net-internet`, `os-basics`, `web-http`, `db-relational`, `api-rest`, `docker-containers`, kèm `POST /placement/skip` bền vững và trang riêng **`/se-roadmap` 2 Pha**). Hỗ trợ chọn `"Chưa chắc chắn"` với phản hồi trung tính.
   - **Bất biến Trần Placement (`INV-SEQ-05`):** Điểm khởi tạo từ Placement bị chặn cứng tại **`PLACEMENT_DEPTH_CAP = 0.50`** (`Applied`), đồng thời bật `placement_cleared = True` để mở khóa nút con tiếp theo trên DAG nhưng **tuyệt đối không nhảy `0.75`**, giữ RL tiếp tục đề xuất `Deep_Probe`.

### 3.2. Tuần tự Học Chủ đề (`Playbook -> 5-Depth Probing -> Engineering Lab`)
1. **Chặng 1 (`INV-SEQ-01` — Playbook & Server Quick Check):** Bắt buộc hoàn thành Quick Check chấm tại server đạt $\ge 80\%$ (sai dưới ngưỡng áp cooldown 20s, không lộ đáp án client-side) để mở khóa Đào sâu 5 tầng và nâng `depth_level_norm >= 0.25`. Mục 5 (`PlaybookReflectionCard`) chỉ giữ câu hỏi phản tư và gợi ý đóng gọn (bỏ `<textarea>` nhập chữ).
2. **Chặng 2 (5-Depth Focus Studio & 3 Lượt Cộng dồn):**
   - Tầng 1 (*Khái niệm*) & Tầng 2 (*Cơ chế*): MCQ chấm tất định. Tầng 3 (*Ứng dụng/Cạm bẫy*), Tầng 4 (*Đánh đổi*) & Tầng 5 (*Nội tại*): tự luận tình huống chấm qua `SharedLlmGatewayAdapter` (**Grader `15.0s` / Copilot `45.0s`** timeout, Pre-Gate chỉ chặn nhanh `< 35` ký tự hoặc `det_score == 0.0` và `< 10` từ, **không bypass LLM** khi `det_score >= 0.95`, giữ cache Redis 24h cho bài trùng, tính lại đúng $\sum w_j s_j$ theo Rubric DB) hoặc fallback offline `DeterministicRubricGrader`, chặn spam text vô nghĩa (`422 EXPLANATION_INVALID`) và copy-paste nguyên câu Rubric.
   - **3 Lượt Cộng dồn Tiêu chí & Can thiệp Sư phạm:** Tối đa `MAX_CONSECUTIVE_FAILS_AT_TIER = 3` lượt sai liên tiếp tại một tầng; lưu `passed_criteria_by_q` để cộng dồn tiêu chí đã đạt (`max(prev, cur)`), cấp 3 mức gợi mở Socratic. Khi `session_status == "ceiling_reached"`, sinh **Remediation Plan** (nút *"Ôn lại Playbook"*, cảnh báo bài tiên quyết yếu, tạo thông báo `remediation` khi lặp trần). Rời màn hình khi đang làm dở mở modal xác nhận. Kết quả kèm thanh phản hồi độ khó **`QuickZpdFeedbackBar` 2 hàng dọc** (`Bỏ qua` tách góc phải, lưới `grid-cols-3` chữ 1 dòng).
   - Luôn ưu tiên khôi phục đúng tầng dựa trên `max_passed / highest_verified_tier` khi quay lại phiên cũ (`resume_active_or_resolve_start_tier`).
3. **Chặng 3 (`INV-SEQ-05` — Cổng Lab Tầng 5 & Tách `Run`/`Submit`):**
   - **Bất biến Mở Lab & Mastery:** Chỉ mở khóa nộp bài Engineering Lab và thăng cấp `1.00 Mastery` khi **`depth_level_norm >= 0.75 AND highest_verified_tier >= 5`**.
   - **Chạy thử vs Nộp bài:** `POST /api/v2/concepts/{slug}/code-sandbox/run` chạy code ở chế độ **chỉ đọc** (không ghi `attempt_records`, không đổi năng lực, không phát RL Outbox); `POST /code-sandbox/submit` (hoặc `/engineering-lab/review-submit` cho `pr_review`/`incident_triage` với công thức `0.35*line_f1 + 0.25*cause_f1 + 0.40*rubric_score >= 0.75`) chấm chính thức, ghi ACID + Outbox, và hiển thị kết quả nội tuyến `LabOutcomeView`. Re-entry bài đã đạt `100%` hỗ trợ tự luyện lại không tụt điểm và không phát trùng RL reward.

### 3.3. Đường cong Trí nhớ *Ebbinghaus*
- Khởi tạo $S_0 = 3.0$ ngày khi `depth_level_norm >= 0.50`; tính $R(t) = e^{-\Delta t / S}$.
- Cập nhật sau ôn tập: đạt ($\ge 0.75$) $\Rightarrow \Delta t = 0,\; R = 1.0,\; S_{\text{new}} = \min(60.0, S_{\text{old}}(1 + 0.8 \cdot \text{score}))$; trượt $\Rightarrow S_{\text{new}} = \max(1.5, 0.7 \cdot S_{\text{old}})$ giữ nguyên `peak_depth_level_norm`.
- **Guardrail ôn tập:** Ép cứng `Spaced_Review` khi `depth >= 0.50 AND R(t) < 0.45`; dải `0.45 <= R(t) < 0.85` mở cờ `needs_review` để `GNN-PPO` tự tối ưu thứ tự; thông báo nhắc ôn gộp bằng `dedupe_key = "ebbinghaus_active"` phạm vi Active Goal.

---

## 4. Bất biến An toàn & Yêu cầu Phi chức năng Đo được (`NFRs`)

- `INV-DAG-01`: Cấm học/nộp bài khi tiên quyết `< 0.75` (hoặc chưa `placement_cleared`), trả `403 CONCEPT_LOCKED`.
- `INV-IDEMP-01`: Mọi request nộp bài gửi kèm `submission_id` (UUID); trùng `(user_id, submission_id)` replay kết quả cũ (`409` nếu lệch session), tuyệt đối không nhân bản bản ghi hay reward.
- `INV-SANDBOX-01`: Code Sandbox chạy không mạng (`network_mode: none`), filesystem read-only, `RAM <= 128MB`, `CPU <= 0.5`, `pids_limit <= 64`, cắt vòng lặp vô hạn trong `<= 3000ms` (`408 SANDBOX_TIMEOUT`).
- `INV-ONLINE-RL-01`: Mọi đề xuất RL đều đi qua `Policy Guardrail` (`masked_violation_rate == 0.0%`); Online RL dùng mẫu hợp lệ `(graph_version, content_version)`, khóa `KL <= 0.02`, qua `Safety Evaluation Gate` (`200` kịch bản) trước khi kích hoạt, lưu candidate vào `plumora_rl_candidates` và hỗ trợ `1-Click Rollback` (`< 2000ms`) xác thực `SHA-256`.
- `INV-GOV-01`: Cấm xóa cứng chủ đề `published` (`409 PUBLISHED_CONCEPT_DELETE_BLOCKED`), hỗ trợ `GET /delete-impact` & deprecate/rewire có kiểm tra chu trình Kahn (`422 DAG_CYCLE_DETECTED`); `Readiness Gate` chặn xuất bản domain thiếu trụ cột (`422 DOMAIN_NOT_READY`).
- **Hiệu năng đo chuẩn:** RL inference $p95 < 250\text{ms}$; Outbox $\rightarrow$ Redis Streams lag $p95 < 500\text{ms}$; chịu tải 20 VU liên tục với tỷ lệ lỗi $5\text{xx} = 0.0\%$.

---

## 5. Bảng Tiêu chí Nghiệm thu Chính (`AC-V11-01`..`AC-V11-15`)

| Mã AC | Phạm vi Nghiệm thu | Bằng chứng Kiểm chứng Trong Repo |
| :--- | :--- | :--- |
| `AC-V11-01`..`02` | Alembic `0006` (partial unique indexes, composite indexes, `CHECK highest_verified_tier`, hợp nhất `auth_svc.schema_migrations`) & dữ liệu dev sạch | `test_v11_db_and_parity.py`, fresh-Postgres probe, `test_arch_schema_role_isolation.py` |
| `AC-V11-03`..`04` | Đóng 7 điểm lệch BO ↔ Learn ↔ RL (`depth` clamp `0.75`, `highest_verified_tier`, `readiness_gate` diagram/lab, `(graph_version, content_version)` batching, `shadow_check`, shared `title` sync) | `test_v11_db_and_parity.py`, `test_v10_backoffice_and_rl_pipeline.py` |
| `AC-V11-05` | Tách `POST /code-sandbox/run` read-only với `/submit` + `useStagedTestRunner` + inline `LabOutcomeView` (bỏ popup modal) | `test_v11_db_and_parity.py`, `v11_learn_modern_ux.test.tsx` |
| `AC-V11-06`..`10` | Bảng màu Modern Calm Light + Dark Slate IDE (`0` hardcode), `ConceptModeBanner` 1 dòng, 5-Depth Focus Studio, Split-Pane Code Lab + PR syntax highlight | `frontend_architecture_guard.test.ts`, `v11_learn_modern_ux.test.tsx`, `audit_v11_live.cjs` |
| `AC-V11-11`..`14` | `33/33` sơ đồ SVG thật, `33` Enterprise Playbooks (không lặp `## 5.`), `33` AI-Era Labs (`15/10/8`, `0` spoiler), `110` MCQ cân bằng (`<= 35%`), bảo toàn soft-delete & nâng cấp legacy | `test_arch_v11_content_quality.py`, `test_arch_seed_pedagogical_invariants.py`, `test_rem02_rem03_microservices_hardening.py` |
| `AC-V11-15` | Simulator đồng bộ `v6.1`, ZPD Fatigue Guardrail, Sanity Check #5 (`5/5 Đạt`), train `gnn_ppo_v6_1_base.zip` (`8/8` Hard Gates), rollout giữ `v6` rollback & báo cáo khớp | `test_v6_rl_kernel_and_sim.py`, `test_v10_rl_v6_serving_contract.py`, `evaluation_v6_1_report.json` |

---

## 6. Tiêu chí Nghiệm thu Nâng cấp `Plumora v11.1` (`AC-V11.1-01`..`AC-V11.1-16` — `D-74`)

| Mã AC | Vấn đề xử lý | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.1-01` | `#21`, `#24` | Redis Feature Store bảo toàn `highest_verified_tier`, `placement_cleared`, `review_snoozed_until`; cache-miss và cache-hit đồng nhất `Code_Practice` ở `(depth=0.75, tier=5, code=0)`. |
| `AC-V11.1-02` | `#4` (`se_adaptive`) | `se_adaptive` suy luận `NumpyGnnPredictor` trên đồ thị hợp nhất 33 nút, nhận `cluster_pass_rates` & `session_fatigue_signal` thật qua `UserCompetencySnapshotDTO` (khớp 4-schema). |
| `AC-V11.1-03` | `#23` | `PedagogicalRationaleBuilder` bỏ hoàn toàn chuỗi `(0%)` cho `Learn_New`, nêu rõ tiến độ lộ trình và nhận diện chủ đề cuối cùng. |
| `AC-V11.1-04` | `#3` | `POST /api/v2/concepts/{slug}/snooze-review` (`24h` qua Alembic `0007`), tạm bỏ hard-override `R(t)<0.45` trên node hoãn và trả `alternative_action` cạnh `Spaced_Review`. |
| `AC-V11.1-05` | `#4` (Pivot) | `GET /api/v2/learning-paths/fit-advisor` xếp hạng 6 blueprint từ dữ liệu học thực tế, kích hoạt `should_suggest_pivot` khi chạm trần/trượt cụm liên tiếp. |
| `AC-V11.1-06` | `#9`–`#12`, `#18` | MCQ 1 cột + `break-words` + `<InlineMarkdownText>`; chỉ 1 spinner loading; `is_practice_retake` bảo toàn Lab & trả `practice_ended` khi dừng sớm; tinh gọn Summary 5-Depth. |
| `AC-V11.1-07` | `#15` | Lưu `submitted_lines/causes/explanation` khi pass `incident_triage`/`pr_review` và trả `last_passed_review` trong `GET /code-challenge`; hỗ trợ `"Tự luyện lại"` thật. |
| `AC-V11.1-08` | `#8` | Layout SVG `diagramSvgLayout.ts` + Painter's Order `ArchitectureMotionPlayer` đạt `0` va chạm trên toàn bộ `33/33` sơ đồ `architecture_diagrams_dsl.json`. |
| `AC-V11.1-09` | `#13`, `#14` | Khóa cột đề bài Lab (`overflow-x-clip`, tab đục `shrink-0`), khóa `CodeSyntaxEditor` `shrink-0` để nút `"Nộp bài"` luôn hiển thị khi `"Chạy thử"` fail, bỏ Toast lặp. |
| `AC-V11.1-10` | `#16`, `#17`, `#22` | Checklist 3 bước + `"Khôi phục"` + `"Kiểm tra điều kiện nộp"` + nhãn `"Xử lý sự cố"` đúng loại bài, auto-scroll kết quả, khóa nộp sau pass, Footer `LabOutcomeView` có `"Quay lại lộ trình"`. |
| `AC-V11.1-11` | `#1` | Bootstrap Portal mượt sau Login (`discoveryStatus` + `domains` tải xong mới mount trang đích), khử double-jump & nháy `"Chẩn đoán"`, skeleton cho `ActiveMissionHero`. |
| `AC-V11.1-12` | `#2`, `#19`, `#20` | Logo icon + HTML `Be Vietnam Pro`, Account Dropdown `h-9 rounded-xl`, 1 Toast đăng xuất duy nhất, auto-resolve thông báo `lab_unlock`/`remediation`, không hồi sinh `ebbinghaus_active`. |
| `AC-V11.1-13` | `#5`, `#6` | Ẩn `"Thuộc mục tiêu"` khi bao phủ 100% hoặc ngoài mục tiêu; nút khóa trên Roadmap giải thích rõ điều kiện + nút nhảy nhanh bài tiên quyết, `disabled:cursor-not-allowed`. |
| `AC-V11.1-14` | `#7` | Placement không tự đóng dấu `playbook_completed_at`; Quick Check giữ tương tác không lộ đáp án trước khi chọn & lưu `last_quick_check_answers`; mục #5 thành thẻ phản tư đối chiếu. |
| `AC-V11.1-15` | `#4` (UI Companion) | `SeAdaptiveCompanionPanel` 2 pha (Core Spine `X/6` → Cụm chuyên sâu) + hiển thị Live Fit Advisor trong `GoalChangeModal`. |
| `AC-V11.1-16` | `#25` | `DomainMasteryCelebrationCard` 100% + gợi ý chuyên ngành kế tiếp (tận dụng Core Spine), sửa lỗi `ActiveMissionHero` rơi về câu người mới khi `status === 'completed'`. |

---

## 7. Tiêu chí Nghiệm thu `Plumora v11.2` (`AC-V11.2-01`..`AC-V11.2-10` — `D-75`)

| Mã AC | Nhóm lỗi | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.2-01` | Bảo mật RBAC (`P0`) | Đổi `role` qua `PATCH /api/v2/admin/users/{id}` lập tức gọi `revoke_user_tokens(target.id)`; JWT cũ của user bị hạ quyền bị từ chối `401` ngay trên mọi service. |
| `AC-V11.2-02` | CMS Notifications (`P0`) | `/api/v2/internal/readiness-summary` & `fetch_cms_readiness_gaps_internal()` đọc đúng `matrix`/`is_ready`/`missing`; Back-Office Notifications sinh đúng `cms_readiness`, hỗ trợ `target_tab="playbook"` và `action_url` khớp `router.ts`. |
| `AC-V11.2-03` | ZPD KPI 4-Schema (`P0`) | Thêm `POST /api/v2/internal/analytics/zpd-attempts`; `rl_metrics_helpers.py` gọi internal HTTP trên Docker -> KPI `"Gợi ý vừa sức (ZPD)"` & `delayed_transfer_accuracy` phản ánh đúng số liệu thật. |
| `AC-V11.2-04` | Cohort Lọc Demo (`P0`) | Cấp `AUTH_SERVICE_URL` cho `content-kg-service` trong `docker-compose.yml` & `k8s/microservices.yaml`; tài khoản `demo` bị loại khỏi Cohort Analytics trên Docker. |
| `AC-V11.2-05` | Policy Inspector Parity (`P1`) | `inspect_policy_for_admin()` dùng đủ `goal_target_slugs` (cả `se_adaptive` 2 pha), `cluster_pass_rates`, `session_fatigue_signal` và `build_snooze_masked_observation()` khớp `Plumi` trên Learn. |
| `AC-V11.2-06` | Buffer DTO & Domains (`P1`) | `get_online_rl_buffer_summary()` trả `non_demo_samples`, `excluded_demo_samples`, `avg_behavior_prob`; `rl_diagnostics.py` & `online_rl_eval.py` lấy domain qua `GET /api/v2/internal/domains`. |
| `AC-V11.2-07` | Registry, Lock & Consistency (`P1`) | Sửa `if loaded:` ở `model_registry.py`; default `gemini-3.8-flash` ở `llm_gateway.py`; cache `30s` `cohorts_map`; thêm `enforce_active_goal_domain` ở `get_code_challenge_for_concept`; lọc `active_attempt_cnt` theo `active_dom` ở `fit_advisor.py`. |
| `AC-V11.2-08` | UX & Copy Back-Office (`P1`) | F5 `/backoffice/*` hiện `"Đang khôi phục phiên Back-Office..."`; dropdown AI Center hiển thị nhãn tiếng Việt cho `se_adaptive`; sửa `"3"` -> `"5"` sanity checks & `"N x 14 features"`. |
| `AC-V11.2-09` | Dọn Rác Nhóm A (`P2`) | Gỡ 5 Admin System API (`system_health.py` + routes `/llm-monitor*`, `/outbox/relay`, `/streams/dlq`, `/system-health`) trả `404`; xóa `assessment/service_v2.py` & `rlUiHelpers.ts`; bỏ dead exports FE, `/infra/system-health`, `cohort_analytics`, 2 `.zip` rác. |
| `AC-V11.2-10` | Tài liệu & Kiểm chứng | Đồng bộ docs lên `v11.2`, mọi file `<= 550 LOC`, `./scripts/ci_check.sh` 7/7 PASS, Live Docker E2E Learn & Back-Office PASS, Gate 3 đạt `0 P0 / 0 P1 / 0 P2`. |

---

## 8. Tiêu chí Nghiệm thu `Plumora v11.3` (`AC-V11.3-01`..`AC-V11.3-06` — `D-76`)

| Mã AC | Hạng mục | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.3-01` | Live Rubric Dry-Run | `ExpertRubricCriterionIn.name` hỗ trợ tối đa `256` ký tự (`max_length=256`); toàn bộ `165` Rubric đang active (kể cả `web-http`, `fe-xss-csrf`, `os-basics` dài >128 ký tự) đạt `200 OK` khi gọi `POST /api/v2/expert/rubric/dry-run` với `reference_explanation`. |
| `AC-V11.3-02` | Giải thích lỗi `422` chi tiết | `httpClient.ts` phân tích mảng `detail` từ `VALIDATION_ERROR` trả thông báo tiếng Việt rõ tên trường và ràng buộc (thay vì câu chung chung `"Dữ liệu đầu vào không hợp lệ."`). |
| `AC-V11.3-03` | Tách biệt `PR Review` vs `Incident Triage` | Gỡ sạch tiền tố `"[PR Audit] "` trong seed & DB; phân biệt rõ `pr_review` (`pr_branch`, `pr_author`, `diff_added_lines`, giao diện PR Diff) và `incident_triage` (`incident_severity`, `service_name`, `alert_metric`, `incident_log`, `mitigation_steps`, giao diện Production Incident Console) ở cả Back-Office Studio lẫn Learn Portal. |
| `AC-V11.3-04` | Lịch sử phiên bản Lab gọn rõ | `ExpertChallengeMetadataBar` hiển thị duy nhất thẻ `Active` nổi bật, thu gọn các bản `Archived` trong nút `"Lịch sử phiên bản"` để tránh hiểu nhầm 1 chủ đề có nhiều bài Lab song song. |
| `AC-V11.3-05` | Back-Office Fluid UX | Bổ sung `.bo-panel-enter`, `.bo-subtab-enter`, `.bo-drawer-enter`, `.bo-card-interactive`, `.bo-btn-press` (hỗ trợ `prefers-reduced-motion: reduce`), tooltip slide & skeleton loading khi chuyển Space/Tab/Node/Tier trong Back-Office. |
| `AC-V11.3-06` | Chất lượng & Kiểm chứng | Giữ `<= 550 LOC/file`, `0` emoji Unicode, `0` màu hex hardcode, `./scripts/ci_check.sh` 7/7 PASS, `audit_v11_1_learn_e2e.cjs` 25/25 PASS, Gate 3 đạt `0 P0 / 0 P1 / 0 P2`. |

---

## 9. Tiêu chí Nghiệm thu `Plumora v11.4` (`AC-V11.4-01`..`AC-V11.4-12` — `D-77`)

| Mã AC | Gói / Pha | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.4-01` | `WP-01` (Pha 0) | Lọc bỏ `archived` khỏi `GET /graph` (`nodes`, tách `archived_nodes`), chặn re-insert `archived` (`409`), bắt buộc `edges` trong `PUT /graph` & chặn `422` xóa trắng cạnh domain `published`; chặn Learner khỏi domain/concept `draft` & `archived`; cấm xóa câu hỏi cuối trên concept `published` (`409`), kiểm tra `concept_slug`, đồng bộ `artifact_lines >= 4` & `default_weekly_minutes <= 1200`; sửa test URL `/playbook` giả. |
| `AC-V11.4-02` | `WP-02` (Pha 0) | Tối ưu `gemini-3.8-flash`: `SharedLlmGatewayAdapter` hỗ trợ `max_tokens`/`reasoning_effort` (kèm retry fallback HTTP 400), tách fence ```` ```json ````, shared Redis daily quota & circuit breaker, biến env model grader/copilot riêng; `rubric_grader` thêm Deterministic Pre-Gate + Redis Cache 24h + JSON gọn & tính điểm theo `weight` DB + `written_explanation <= 2500`; `ai_copilot` dùng `45s` (`55s` gateway), `notes <= 1000`, `_slugify` dấu `-`, validate Pydantic chặt & không gắn giả `source="llm"`. |
| `AC-V11.4-03` | `WP-03` (Pha 0) | Chống spoofing `X-Forwarded-For` (`TRUSTED_PROXY_IPS`), rate-limit endpoint LLM & `/verify-email`, sửa `_resolve_upstream` theo regex segment; Ghost-JWT fail-closed (`503`) cho Admin/Expert & mutation khi Redis lỗi; tôn trọng `email_verified` từ GitHub; `exec` trong `redirect_stdout` ở Python Sandbox & hardening Node `vm`; fail-fast dev secret khi `APP_ENV=production`. |
| `AC-V11.4-04` | `WP-04` (Pha 1) | Việt hóa nhãn `422`, rõ `console_fallback` & ẩn nút OAuth chưa cấu hình; gỡ `.catch()` bịa trạng thái ở `LearnerAppShell` & `roadmapHelpers`; chống kẹt `opacity: 0` ở trang chủ `/`. |
| `AC-V11.4-05` | `WP-05` (Pha 1) | Hợp nhất `ActiveMissionHero` + `Plumi` qua `resolveLearnerNextMission()`; bỏ mặc định `backend`, tách `no_goal` / `se_adaptive` / `focused_domain`, thống nhất `10 câu (khoảng 3 phút)`, tắt bong bóng Plumi trong Focus Mode, sửa header scroll Popover & tách danh tính `Plumi` vs `Gia sư AI`. |
| `AC-V11.4-06` | `WP-06` (Pha 1) | Tính Ebbinghaus $R(t)$ động khi đọc Redis cache; Discovery bỏ chọn sẵn `backend`, Việt hóa `cluster_slug`, `BlueprintCard` dùng chung thống nhất số lượng `fresher-se-core`, `GoalChangeModal` sticky footer, mở ôn nhanh ngoài mục tiêu khi `>= 75%`. |
| `AC-V11.4-07` | `WP-07` (Pha 1) | Lưu `submitted_code` & payload review cho mọi lượt nộp Lab; thêm `GET /concepts/{slug}/lab-history`; thêm tab `Lịch sử nộp bài` & khôi phục read-only cho `code_fix` đã đạt `100%`. |
| `AC-V11.4-08` | `WP-08` (Pha 1) | Vá vỡ chữ Mobile `Câu 3` Quick Check, dời `Toast` xuống `top-20`, chấm 5 tầng lượt 1–2 inline không che bài viết, Console tách công khai/ẩn + diff Expected/Actual, PR/Incident tô màu dòng đúng/thừa/thiếu. |
| `AC-V11.4-09` | `WP-09` (Pha 2) | `DEFAULT_LEARNER_COHORT=standard`, hỗ trợ `qa_internal` & ô/link `PILOT_INVITE_CODE`, lọc chuẩn `cohort=pilot` khi xuất CSV/KPI hội đồng; sửa `redis_cache` & `gnn_ppo_masked` trong `rl_diagnostics.py`. |
| `AC-V11.4-10` | `WP-10` (Pha 2) | Vá 4 lỗi im lặng 4-microservices (CMS notifications, `503` upstream failure, sync cohort notice, `shadow_check` active model); vòng đời reset `retrain_recommended`; sửa biểu đồ KL (`0.020`), preset & delta What-If, khớp ngưỡng `0.75` ở `RubricDryRunPanel`. |
| `AC-V11.4-11` | `WP-11` (Pha 3) | Bổ sung `isDirty` cho 4 editor còn lại, `SafetyConfirmModal` cho Unpublish/Cohort, CRUD thiếu (Domain update/delete nháp, Blueprint delete, Lab archive, Admin tạo Staff), fix link Cohort->Playbook & bỏ `min-w-[540px]` SVG preview hẹp. |
| `AC-V11.4-12` | `WP-12` (Pha 3) | Thiết kế lại AI Copilot thành Staging Review 4-tab (chặn ghi đè live `published`), dọn test yếu (`test_v11_3_rubric...`, `p3_slice1_ui...`), `./scripts/ci_check.sh` + Live E2E + Gate 3 đạt `0 P0 / 0 P1 / 0 P2`. |

---

## 10. Tiêu chí Nghiệm thu `Plumora v11.5` (`AC-V11.5-01`..`AC-V11.5-08` — `D-78`)

| Mã AC | Gói / Pha | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.5-01` | `WP-01` (Pha 1) | Hệ token **Vibrant Emerald `#15803D` Bento (`#FFFFFF`)** trong `index.css` (`[data-portal="learner"]`) & `chartTheme.ts`: canvas `#FFFFFF` (kể cả `body:has([data-portal="learner"])`), card `#FFFFFF`, vùng thông tin phụ & bài khóa `#F1F5F3`, viền `#E2E8F0` + bóng đổ đa tầng, chữ `#0F172A`/`#475569`/`#64748B`; thương hiệu Learn **`#15803D`/`#166534`** (khớp `@theme --color-primary`, sáng tươi thay cho `#10372C`); accent đậm (`BE #15803D`, `FE #C2410C`, `OPS #0F766E`, `DE #1D4ED8`, `QA #B45309`, Retention `#0369A1`, Ebbinghaus `#B45309`, Gold `#FBBF24`). `0%` Indigo, `0%` neon lime, `0%` blur glow, `0%` `AI Adaptive`, `0` hex/`rgb()` hardcode trong component; không ảnh hưởng Public hay Back-Office. |
| `AC-V11.5-02` | `WP-01` (Pha 1) | **Borderless Minimal Top Header (`h-16`, `border-b: 0`, không nhãn `"Learn"`)** hiển thị Logo + `Chào mừng, [Tên]` + avatar SVG `Student` (`bg-brand text-on-brand`) kèm tên đầy đủ duy nhất (bỏ `@username`/email). **3-Group Floating Rail (`w-[64px]`, `sticky top-[76px]`, nút `42px`, icon `20px` `weight="regular"`)** tách `Điều hướng` (`Tổng quan`/`Lộ trình` + `Khảo sát` ẩn sau khi hoàn tất/bỏ qua/có mục tiêu) · `Tiện ích & AI` (`Đổi mục tiêu`/Plumi `.pl-mascot-alive`/`Thông báo`) · `Đăng xuất` trực tiếp, custom tooltip không kẹt sau click; **Side Panel tự co chiều cao (`max-h-[min(640px,calc(100dvh-96px))]`)** cho Plumi & Thông báo (mobile `createPortal` `fixed left-3 right-3`); tích hợp 6 ảnh 3D `256×256` WebP (`31.08 kB`) + ảnh `src/assets/learn/` qua `learnVisualAssets.ts`. |
| `AC-V11.5-03` | `WP-02` (Pha 2) | **Hub Bento 2 cột cân đối (`7/5`)**: Trái (`HubBentoKpiStrip` card trắng nổi có **vòm icon bám góc trên–trái `rounded-br-[28px]`** `#15803D`/`#0369A1`/`#B45309` & `HubReviewScheduleCard` sọc trái `#15803D`/`#B45309`, không `truncate`), Phải (`ActiveMissionHero` `#15803D→#166534`, nhấn vàng `#FBBF24` & CTA trắng tương phản cao, không mascot lớn); lưới **5 Chuyên ngành SE đồng nhất `3 + 2`** (`lg:grid-cols-3`, **bỏ hoàn toàn line màu trên đỉnh**, phần trên nền trắng `#FFFFFF` tôn ảnh 3D `mix-blend-multiply`, phần thông tin dưới nền `#F1F5F3`, không cắt chữ `…`). |
| `AC-V11.5-04` | `WP-02` (Pha 2) | Làm mới toàn diện **Discovery Bước 1** (`Dark Forest Hero` + `learn-discovery-hero`, `DiscoverySurveyPanel` icon IT & style chọn thống nhất, quiz thẻ tương tác `max-w-3xl`, `DiscoveryReadonlyPanel`) và **Adaptive Placement Bước 2** (gộp 1 thanh Focus Top Bar, thẻ đáp án phím tắt `1–4` ẩn radio thô, `PlacementTierTimeline` dọc đơn lớp, `PlacementResultSummary`). |
| `AC-V11.5-05` | `WP-03` (Pha 3) | **Roadmap (`Giáo trình` & `Sơ đồ DAG`):** thanh lọc pill trên `#FFFFFF`; mỗi bài học là 1 thẻ `rounded-2xl` độc lập phân cấp 3 trạng thái: `Plumi đề xuất` (trắng viền `2px #10372C` + sọc trái `5px #059669`), `Sẵn sàng học` (trắng viền `#CBD5E1` + bóng đổ), `Chưa mở khóa` (lùi `#F3F5F8`, chữ `#0F172A`/`#475569` rõ nét); DAG 4 cột vừa khít `1280px` (`NODE_W=158`). |
| `AC-V11.5-06` | `WP-03` (Pha 3) | **Playbook (Lý thuyết):** tờ bài giảng trắng `rounded-3xl` lấp đủ 8 cột trên `#FFFFFF`, mục lục sticky nhẹ, khung SVG đồng tâm, tách rõ vùng Phản tư & Quick Check (`>= 80%`, Mobile `390px` không vỡ chữ). |
| `AC-V11.5-07` | `WP-04` (Pha 4) | **Đào sâu 5 tầng & Code Lab:** gộp gọn đầu trang Focus Mode, báo lỗi `409` Playbook tiếng Việt sạch kèm nút mở Lý thuyết (không tích xanh giả / không rail `"Đang cập nhật"`), **Gia sư AI (Socratic Tutor)** đồng bộ brand `#10372C`; **Code Lab** giữ `Dark Forest IDE #0D1B17`, banner khóa mobile xuống dòng gọn, 2 nút khóa rõ chữ (`opacity-75`/`opacity-80`), tab trái dạng segmented pills và `LabOutcomeView`. |
| `AC-V11.5-08` | `WP-04` (Pha 4) | Giữ `<= 550 LOC/file` (production), `0` emoji Unicode, `frontend_architecture_guard.test.ts` + `v11_5_learn_soft_bento_ui.test.tsx` PASS, `./scripts/ci_check.sh` 7/7 EXIT 0, audit trực quan Playwright Chromium (`1280×860` & `390×844`, `0px` tràn ngang, `failed5xx: []`), Gate 3 độc lập đạt `0 P0 / 0 P1 / 0 P2`. |
| `AC-V11.5-09` | `WP-05` (Mở rộng `D-78`) | **Public Showcase & Learner Auth — Phương án 2 (`#FFFFFF` + `#15803D` + `#14532D` + `#0F172A`):** đồng bộ `--color-pub-*` và `[data-portal="public"]` (`body:has([data-portal="public"])` trắng tinh `#FFFFFF`, bề mặt phụ `#F1F5F3`, viền `#E2E8F0`, chữ `#0F172A`/`#475569`, CTA `#15803D`, Hero/Footer/Lab `#14532D` + CTA trắng `#FFFFFF` + chấm nhấn `#FBBF24`); không ảnh hưởng `[data-portal="backoffice"]`; kiểm chứng trực quan 6 route Desktop (`/`, `/how-it-works`, `/curriculum`, `/about`, `/login`, `/register`) & Mobile (`/`, `/login`) `0px` tràn ngang. |

---

## 11. Tiêu chí Nghiệm thu `Plumora v11.6` (`AC-V11.6-01`..`AC-V11.6-09` — `D-79`)

| Mã AC | Mục | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.6-01` | Mục 1 | Trang `/domains` chỉ giữ **1 điểm vào** `"Đổi mục tiêu học tập"` trên `LearnerFloatingRail` (Desktop) / `MobileOverviewNav` (Mobile); bỏ `change-active-goal-btn` trùng ở `HubBentoKpiStrip`. |
| `AC-V11.6-02` | Mục 1.1 | Vòng tiến trình trên `ActiveMissionHero` dùng rãnh/nền trắng mờ tương phản cao (không chìm ở `0%`); chỉ giữ **1 Primary CTA** trắng + tối đa **1 liên kết chữ nhẹ** (`active` & `pre_placement`). |
| `AC-V11.6-03` | Mục 1.2 & Rail | Giữ nguyên **lưới `3+2` đồng nhất (`lg:grid-cols-3`, `layout="vertical"`)**, bỏ `border-2 border-brand` và nhánh `horizontal` thừa; thẻ mục tiêu đang theo dùng **vùng thông tin dưới `bg-brand-deep` chữ trắng + CTA trắng + chấm nhấn `#FBBF24`** (nhãn mã ngành `text-[13px]` `rounded-br-[22px]` & `x/y vững` `text-xs` `rounded-bl-[22px]` sát góc). **Two-Pod Rail căn giữa theo chiều dọc (`sticky top-16 h-[calc(100dvh-64px)] justify-center`, nới `gap-4`/`gap-3`, `py-4`):** pill xanh tự co gọn + nút tròn trắng `Đăng xuất` (`52px`) tách riêng `16px` bên dưới. |
| `AC-V11.6-04` | Mục 2 | Endpoint `POST /api/v2/domains/{slug}/placement/skip` (0 migration DB, `AssessmentSessionModel.status="skipped"`, idempotent) cập nhật `user_summary.placement_completed=true`; bấm bỏ qua từ `ActiveMissionHero`, `AdaptivePlacementCtaBanner` hoặc `Plumi` tắt nhắc Định vị đồng bộ trên mọi thiết bị. |
| `AC-V11.6-05` | Mục 3 | Gỡ bỏ nút `"Tùy chỉnh lộ trình"` (`toggle-goal-replan-btn`) và component `PathReplanDiffCard` khỏi `MultiDomainRoadmapPage`. |
| `AC-V11.6-06` | Mục 4 | Thiết kế lại 3 cấp card hoàn thành (Bài tập/Chặng, Chủ đề 2 vùng bỏ hoàn toàn `slug` kỹ thuật, Lĩnh vực 100% Mastery gồm 3 số liệu & tối đa 2 nút), xóa hoàn toàn hiện tượng lồng card lặp thông tin trong `DepthProbeSummaryCard` & `LabOutcomeView`. |
| `AC-V11.6-07` | Mục 5 | `LearnerTopHeader` ẩn hoàn toàn nút `"Đăng xuất"` (`LearnerHeaderAccountMenu`) khi `isFocusView=true` (`playbook`, `depth_probe`, `code_sandbox`, `placement`). |
| `AC-V11.6-08` | Mục 6 | Toàn bộ nút quay lại đầu trang trong Learn hiển thị ngắn gọn `"Quay lại"` (vẫn giữ `aria-label` và `title` đầy đủ để đảm bảo khả năng truy cập). |
| `AC-V11.6-09` | Mục 7 | Bấm `"Xem bài tiên quyết"` hoặc tên bài tiên quyết trên thẻ khóa gọi Toast `onNotify` nêu rõ lý do chưa mở khóa & bài tiên quyết cần đạt `>= 75%`, đồng thời cuộn tới và làm nổi bật thẻ tiên quyết đích (`isFocused`). |
| `AC-V11.6-10` | Bổ sung Plumi | Khi có đề xuất chưa đọc ngoài Focus Mode, `PlumiCompanionDock` hiển thị vòng beacon (`.pl-plumi-beacon`), chấm trạng thái (`plumi-suggestion-dot` hoặc `plumi-status-dot` khi cần ôn/mệt mỏi), và **bong bóng tự hé mở (`plumi-peek-bubble`, tự ẩn sau `6.5s`, tạm ẩn tooltip Rail)**; bấm mở/đóng đánh dấu đã xem trong `sessionStorage`. |
| `AC-V11.6-11` | Mục Playbook | Gỡ thanh tiến trình `2px` khỏi `ConceptWorkspaceBar`; tích hợp thanh tiến trình đọc + **ScrollSpy 3 trạng thái (`passed`/`active`/`upcoming`)** và nhãn `x/y phần · z%` trực tiếp trong thẻ sticky `PlaybookTocCard`. |

---

## 12. Tiêu chí Nghiệm thu `Plumora v11.7` (`AC-V11.7-01`..`AC-V11.7-10` — `D-80`)

| Mã AC | Gói | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.7-01` | `WP-01` | Back-Office chỉ còn **1 nút thông báo duy nhất** (`bo-alert-bell-btn`) đặt ở chân thanh Rail cùng **nút Đăng xuất có modal xác nhận 1 bước** (`confirm-logout-btn`), gỡ `bo-nav-notifications`; Popover bỏ tab `Nhật ký phiên`; chấm đỏ chỉ đếm cảnh báo `critical`/`warning` chưa đọc (`0` migration DB). |
| `AC-V11.7-02` | `WP-01` | Top Header góc phải hiển thị `BackOfficeAccountMenu` dạng **badge tĩnh** (`bo-account-badge`) dùng **icon theo vai trò** (`ShieldCheck` Admin / `GraduationCap` Expert), Tên hiển thị & Vai trò tiếng Việt (hiển thị cả trên Mobile `390px`). |
| `AC-V11.7-03` | `WP-01` | Toàn bộ 16 thẻ KPI ở 4 trang (`AiOverviewTab`, `CohortAnalyticsPage`, `UsersRbacKpiStrip`, `AdminPilotStudyPage`) dùng chung `BackOfficeKpiCard` hệ màu **Forest Green (`#103B2E`) + Emerald (`#27845C`) + Water Blue (`#3986B8`) + Earth Brown (`#A77C52`)** qua CSS variables, bo `18px`, gọn `154px` (`28–32px` tabular numerals, mô tả 1 dòng `truncate`), icon Lucide trong hộp pastel mềm, organic inline SVG corner shape, đáp ứng 4/2/1 cột. |
| `AC-V11.7-04` | `WP-01` | Toast sạch: không bắn Toast cho `Dry-Run`, `Sanity Checks`, `Export CSV/JSON` thành công và `Undo` cục bộ; lưu thành công không hiện đồng thời cả Banner xanh lẫn Toast xanh; lỗi kiểm tra form hiện inline bền vững. |
| `AC-V11.7-05` | `WP-02` | `AdminAiCenterPage` đồng bộ URL thật khi đổi tab (`/observability`, `/online-rl`, `/model-registry`); Admin đăng nhập mặc định vào `/backoffice/mlops/observability`; F5 và Back/Forward giữ đúng tab. |
| `AC-V11.7-06` | `WP-02` | Biểu đồ & KPI AI Center rõ nghĩa: tâm `RlModeDonutChart` mặc định hiển thị Tổng số lượt (hover mới hiện `%`); Top Chủ đề hiển thị tên tiếng Việt; thanh bộ đệm `AiTrainingTab` hiển thị `0 → Ngưỡng lô` (bỏ con số giả `173`); `AiTrainingBufferPanel` Việt hóa `Độ tin cậy gợi ý TB` & `Điểm tiến bộ (Reward)`; `SafetyAnalyticsCharts` bỏ đồng hồ bán nguyệt lặp & gắn nhãn vùng an toàn/bị chặn. |
| `AC-V11.7-07` | `WP-02` | Gỡ hoàn toàn form So sánh What-If A/B & slider ngày khỏi `AiOverviewTab`; chuyển kiểm thử **`5 nguyên tắc sư phạm`** (`POST /api/v2/admin/policy-inspector/sanity-checks`) sang `PedagogicalSanityCard` trong `AiRegistryTab`. |
| `AC-V11.7-08` | `WP-03` | Trang `/backoffice/cohort` có dòng mô tả vai trò rõ ràng, gộp 4 khối lặp thành **2 khối** (Biểu đồ 4 bậc Việt hóa `Cơ bản · Áp dụng · Hiểu sâu · Làm chủ` + Bảng chi tiết có lọc `"Ưu tiên cải thiện"`, giữ liên kết nhảy thẳng sang Sửa Playbook/Đề). |
| `AC-V11.7-09` | `WP-04` | 2-Space CMS đồng bộ URL theo không gian & chủ đề (`/studio/domains/:domain`, `/readiness`, `/blueprints`, `/domains/:domain/concepts/:concept/{playbook|diagram|questions|lab}`, giữ alias cũ); F5 giữ đúng chủ đề & bước biên soạn; mọi file `<= 550 LOC`. |
| `AC-V11.7-10` | `WP-04` | Khắc phục 4 lỗi thao tác CMS: (a) `"+ Thêm chủ đề"` lưu thẳng `draft` lên server; (b) `"Thêm câu kiểm nhanh"` tự khởi tạo khung DSL chuẩn thay vì bấm im lặng; (c) `"Tạo mới"` (Câu hỏi / Blueprint / Lab) hiển thị badge trạng thái + auto-focus + giải thích lý do khóa nút Lưu; (d) `DiagramDslVisualForm` chọn `from`/`to` & `active_nodes` từ danh sách `nodes`, toolbar & nhãn kỹ thuật Việt hóa gọn gàng. |

---

## 13. Tiêu chí Nghiệm thu `Plumora v11.8` (`AC-V11.8-01`..`AC-V11.8-16` & `UAT-UX` — `D-81`)

| Mã AC | Gói | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.8-01` | `WP-1` | `CodeSandboxPage` + `InteractiveReviewLabPanel` lưu `lastSubmittedReview` & `refetch()` khi `passed === true` để bấm `"Xem lại bài làm"` từ `LabOutcomeView` giữ nguyên bài làm (`PR Review` & `Incident Triage`). |
| `AC-V11.8-02` | `WP-1` | `should_use_deterministic_pregate()` trong `rubric_cache.py` chỉ fast-fail `< 35` ký tự hoặc (`det_score == 0.0` và `< 10` từ); **không bypass LLM** khi `det_score >= 0.95` (giữ cache Redis 24h). |
| `AC-V11.8-03` | `WP-1` | `evaluate_node_playbook_readiness()` kiểm tra Playbook `>= 300` ký tự, `>= 60` từ, `>= 3` đề mục `##` và `micro_checks` hợp lệ trước khi pass Readiness Gate. |
| `AC-V11.8-04` | `WP-1` | Gỡ badge `"Có thay đổi chưa lưu"` trùng trên Header Back-Office; đổi `"Sửa ngành"` -> `"Cài đặt ngành"` và hiện rõ `"Xóa nháp"` cho domain `draft`. |
| `AC-V11.8-05..08` | `WP-2` | Onboarding 2 nhánh (chọn thẳng 1/6 blueprint hoặc hỏi đáp thích ứng Plumi 4 câu / +5 câu nhanh), gắn nhãn `challenge_track` cho ngành khó, `placement.py` hỗ trợ `se_adaptive` (6 Core Spine `<= 50%` + `/skip`), trang **`/se-roadmap` 2 Pha** giữ đúng luồng `"Quay lại"`. |
| `AC-V11.8-09..13` | `WP-3` | Connected Linear Stepper (`ConceptJourneyStepper`, `DepthProbeStepperBar`), Playbook mục 5 bỏ `<textarea>` + thanh xanh + ẩn `RetentionMeter < 50%`, modal nhắc thoát 5-Depth, `LabOutcomeView` gom nút footer (`Xem lại bài làm` / `Về bản đồ lộ trình`, bỏ `"Chọn chuyên ngành khác"`), hướng dẫn Lab 3 bước & tách màu `+` diff. |
| `AC-V11.8-14..16` | `WP-4` | `POST /api/v2/expert/copilot/draft-concept` hỗ trợ `regenerate_pillar` (`playbook \| diagram \| questions \| lab`); Modal **AI Copilot Staging 2 cột** cho phép sửa inline 4 trụ cột, sinh lại từng trụ cột, Dry-Run tại chỗ và lưu nháp 1-click (không ghi đè bài `published`). |
| `UAT-UX` | `D-81` | **OTP 6 số thuần** (HMAC-SHA256 muối `rec_id`, Redis Lua 5 lần/15p, cooldown `SET NX` 60s, `sessionStorage` F5, `403 EMAIL_NOT_VERIFIED`, Nginx anti-cache `/index.html`); **Plumi Discovery 1 luồng** (`0` match `Holland\|RIASEC\|10 câu\|liên kết dự phòng\|ZPD`); **`/domains`** `GoalChangeModal` tuần tự `mode="select_initial"` & SE Spotlight Card; **Plumi** rộng `520px` + `dismiss` Focus/Discovery + `pre_placement` `se_adaptive`; **`QuickZpdFeedbackBar` 2 hàng dọc** (`flex-col`, `grid-cols-3`, chữ 1 dòng `34px` ở `1280px` & `390px`). |

---

## 14. Tiêu chí Nghiệm thu `Plumora v11.9` (`AC-V11.9-01`..`AC-V11.9-12` & PR `#19` — `D-82`)

| Mã AC | Nhóm | Phạm vi Nghiệm thu Bắt buộc |
| :--- | :--- | :--- |
| `AC-V11.9-01..02` | Hardening & Edge | `docker-compose.yml` dùng `${FRONTEND_ORIGIN}` & forward đủ env LLM/Auth; khi `APP_ENV=production`: CORS khóa theo `FRONTEND_ORIGIN`, tắt `/docs`/`/redoc`/`/openapi.json`, bật HSTS, cấm placeholder `CHANGE_ME_*`, Gateway timeout `90s` cho `/online-rl/micro-batch` & `95s` cho Copilot; Nginx giữ `X-Forwarded-Proto`, `proxy_read_timeout 110s`, cache `immutable` cho `/assets/`. |
| `AC-V11.9-03..04` | Auth & Online RL | Cờ `ALLOW_LOCAL_REGISTER` (`403 LOCAL_REGISTER_DISABLED`) & `REQUIRE_PILOT_INVITE_CODE` (`403 PILOT_INVITE_REQUIRED`); `create_admin_cli.py` (mật khẩu `>= 12` ký tự, chặn mật khẩu demo, thu hồi JWT cũ); `online_rl.py` lọc nhất quán `qa_internal` ở cả `buf_count` & `candidate_pool`. |
| `AC-V11.9-05..07` | Migration `0008` & LLM Monitor | Alembic `0008_v11_9_llm_observability` thêm `error_summary VARCHAR(240) NULL` vào `rec_ai_svc.llm_usage_logs`; Redis-synced Circuit Breaker liên microservice (`reset_circuit_breaker()` giữ quota ngày, `tokens_total` fallback); 3 endpoint Admin (`/api/v2/admin/llm-observability`, `/reset-circuit`, `/ping`) + tab 4 **`Giám sát LLM`** (`/backoffice/mlops/llm`, nâng tổng **20** thẻ KPI Back-Office) + cảnh báo `llm_ops` & `rubric-fallback-notice`. |
| `AC-V11.9-08..10` | GCP Pilot Deploy Kit | `docker-compose.prod.yml` (`9` container, Caddy `2.8` auto-HTTPS, `--workers 1`, shared image, PG/Redis tuned), `deploy/Caddyfile`, `.env.prod.example`, `scripts/backup_pg_to_gcs.sh`, `scripts/export_pilot_raw_csv.sh`, `docs/engineering/DEPLOY_GCP_PILOT.md` & `docs/engineering/PRODUCTION_RUNBOOK_GCP.md`. |
| `PR #19` | Đồng bộ `se_adaptive` | `OnboardingDiscoveryPage` + `LearnerAppShell` (`applySavedGoal`, bỏ `activePathFallback` trùng) + `MultiDomainHubPage` + `ActiveMissionHero` (`SE Toàn diện` badge & route `se_roadmap`) + `LearnerFloatingRail` (active trên `se_roadmap`) + `DiscoveryReadonlyPanel`/`GoalChangeModal` đồng bộ tức thì không cần F5 (`v11_9_se_onboarding_sync.test.tsx`). |
| `PR #20` | Adherence & Docs Sync | Vá đối soát `recommendation_logs` (`AC-V11.9-ADHERENCE-01..03`: `superseded` dòng `pending` cũ & đối soát chéo `se_adaptive`); đồng bộ tài liệu, sơ đồ, ảnh UI thực tế & script mẫu báo cáo Word ĐH SPKT ĐN. |
| `PR #21` | Milestones & Learn UX | `AC-V11.9-MILESTONE-01..05` (PA 3 khóa mềm tab Pha 2, thông báo `se_phase1_complete`, Plumi chúc mừng, bảng Pilot `active_goal_blueprint`) & `AC-V11.9-UX-POLISH-01..14` (tiến độ `se_adaptive` theo pha, SWR cache, mở rộng popover/toast, `PortalTransitionLoader` Plumi duy nhất, chế độ tự ôn Playbook `>= 75%`, ẩn ô mã mời Pilot mặc định, Learn motion pack). |
| `PR #22` | Stabilization `WP-A..E` | `AC-V11.9-MILESTONE-06`, `AC-V11.9-ADHERENCE-04` (`occurred_at` causality guard), `AC-V11.9-CMS-01..03` (Dual Sandbox Verification & Blueprint parity), `AC-V11.9-STAB-A01..E06` (prod OTP guard, sandbox language/public-only `/run`, cache epoch `se_adaptive`, Discovery 5 cụm, PPO masked parity, Online RL version re-check, tự ôn `0/N` trung thực + `selfReviewResetting`, uniform `resend-verification` & `console_fallback`, `setup_sql` preservation & empty-DSL guard, single-fire `401` logout, lazy `BackOfficeAppShell` `index 1476->908 kB`, Redis prod `128mb noeviction`). |
