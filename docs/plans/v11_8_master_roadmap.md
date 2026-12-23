# Lộ trình Tổng & Sổ Tiến độ `Plumora v11.8` (`D-81`)

> **Mục đích:** Nguồn sự thật duy nhất (Single Source of Truth) lưu trong repo để bạn có thể tạm dừng / chuyển sang phiên mới bất kỳ lúc nào mà **không mất ngữ cảnh**.
> **Baseline gốc:** `Plumora v11.7` (`D-80`, `main` `003e429`, PR `#16` merged).
> **Nhánh triển khai:** `feat/v11-8-uat-ux-onboarding-se-cms` (tạo từ `main` `003e429`).

---

## 1. Bảng Theo dõi Tiến độ Sống (Cập nhật ngay cuối mỗi chặng)

| Chặng | Tên gói | Số AC | Trạng thái | Ghi chú bàn giao / Commit |
| :--- | :--- | :---: | :---: | :--- |
| **`WP-1`** | Bugs & Core Logic (Lab state, LLM Pre-Gate, Playbook Readiness, CMS Header/Xóa nháp) | `AC-V11.8-01..04` | `DONE` | Hoàn tất & kiểm chứng xanh (`ruff`, `mypy`, `pytest 21/21`, `eslint`, `vitest 40/40 · 192/192`, `build 5.97s`); chưa commit |
| **`WP-2`** | 2-Track Onboarding, Holland RIASEC + Kiên trì, Core Spine Placement & `/se-roadmap` 2 Pha | `AC-V11.8-05..08` | `DONE` | Hoàn tất & kiểm chứng xanh (`ruff`, `mypy`, `pytest 6/6`, `eslint`, `vitest 5/5 · 32/32`, `build 5.52s`); chưa commit |
| **`WP-3`** | Sequential Stepper UX & Playbook / 5-Depth / Lab Polish | `AC-V11.8-09..13` | `DONE` | Hoàn tất & kiểm chứng xanh (`eslint`, `tsc --noEmit`, `vitest 42/42 · 200/200` gồm sửa `v11_2_backoffice_parity_and_cleanup` & `v11_8_wp3 5/5`, `build 5.81s`, `<= 550 LOC`, `0` underline, `git diff --check` clean); chưa commit |
| **`WP-4`** | Đại tu AI Authoring Copilot CMS (Staging 2 cột, Inline Edit, Regen Pillar, 1-Click Draft) | `AC-V11.8-14..16` | `DONE` | Hoàn tất & kiểm chứng xanh (`ruff`, `mypy`, `pytest 11/11`, `eslint`, `tsc`, `v11_8_wp4 3/3`, `v11_4_cms_guards 6/6`, `frontend_architecture_guard 6/6`, `<= 550 LOC`, live `gemini-3.8-flash` trả `source="llm"` full 4-pillar bundle); chưa commit |
| **`FINAL`** | Rebuild Docker + `./scripts/ci_check.sh` 7/7 + Live Chromium + Gate 3 4-Axis Review | All | `DONE` | Docker 8/8 `healthy`; `./scripts/ci_check.sh && git diff --check` **7/7 PASS** (`2026-12-24`, `4m31s`, `exit 0`, BE pytest `249/249`, RL `28/28`, FE Vitest `44/44 · 213/213`, Build `5.00s`, Live Integration `1/1` `496ms`, Chromium E2E + Negative Control, Edge Security `403/404`, `k8s YAML valid`); Live Chromium Visual Audit `9` ảnh OTP/Plumi + `4` ảnh SE Hub/`520px` Plumi + `6` ảnh `QuickZpdFeedbackBar` (`1280px`/`390px`, `0` lỗi console/5xx, `0px` overflow); Gate 3 Independent 4-Axis Review: **`PASS`** (`5cf237cc` WP-1..4 + `1212caae` UAT-UX đợt 1 + `8d341aba` OTP thuần & Plumi thích ứng + `adce97f4` 4 mục Completion/Plumi/520px/SE Hub + `af9b4184` `QuickZpdFeedbackBar` 2 hàng); **Gate 4 AUTHORIZED (`2026-12-24`)** |
| **`UAT-UX`** | OTP 6 số thuần + Plumi Hỏi đáp Thích ứng 1 luồng (Option 3) + Hub `no_goal`/SE Toàn diện + gom nút Hoàn thành + Plumi `520px` & sửa kịch bản điều phối + `QuickZpdFeedbackBar` 2 hàng | UAT 1–10 | `DONE` | Hoàn tất & đóng Gate 3 **`PASS`** (`8d341aba`, `adce97f4`, `af9b4184`): Email HTML thuần OTP 6 số (1 dòng HMAC-SHA256, 0 migration), `sessionStorage` F5/`403 EMAIL_NOT_VERIFIED`, Nginx anti-cache; Plumi 4 câu/+5 câu nhanh; gom nút `LabOutcomeView`/`TopicCompletionCard` vào footer, hạ nút sidebar trùng ở `LessonPlaybookPage`; Plumi `dismiss` Focus/Onboarding + `pre_placement` `se_adaptive` (sửa `plumi-skip-placement-btn` gửi `'se_adaptive'`, bỏ `"ZPD"`, rộng `520px`); `/domains` khi theo SE Toàn diện hiện Spotlight Card, ẩn bộ lọc `(5)/(0)`, 5 thẻ `"Thuộc Pha 2 · SE Toàn diện"` + `"Học riêng ngành này"`; **`QuickZpdFeedbackBar`** chuyển sang **2 hàng dọc (`flex-col gap-3`)**, lưới `grid-cols-3` chữ 1 dòng `34px` (`1280px`/`390px`), `Bỏ qua` tách góc phải, nền `bg-surface-bright` khi `compact` |

---

## 2. Quyết định Thiết kế Đã Chốt (`D-81`)

1. **Tách 2 nhóm ngay từ Màn Intro `/onboarding/discover`:**
   - *Nhóm 1 (Đã biết chuyên ngành):* Chọn ngay 1 trong 6 lộ trình (`SE Toàn diện` hoặc 5 chuyên ngành) -> đi thẳng **Bước 2: Adaptive Placement** (không bắt làm RIASEC hay 10 câu Discovery).
   - *Nhóm 2 (Chưa rõ hợp ngành nào):* *(Cập nhật sau UAT — Phương án 3)* Thay thế bản phác thảo ban đầu (bảng khảo sát 5 dòng + 10 câu) bằng **hội thoại Plumi 1 luồng thích ứng**: **4 câu đơn** (gu công việc, nhịp thử thách, quỹ giờ/tuần, trình độ hiện tại; gỡ sạch `"Holland"`/`"RIASEC"`/`"10 câu"` trên UI): `beginner` kết thúc ngay (`answers: []`, công thức `45/25/15/15`, ra Top 3 không radar 0%); `fresher`/`junior_plus` làm tiếp **5 câu MCQ nhanh** (`Câu 5/9..9/9`, 1 câu/cụm SE, chấm & chống trùng `question_id` phía server, công thức `35/30/20/15`). *(Ghi chú: tên biến nội bộ `riasec_scores` ở API giữ lại để tương thích ngược.)*
2. **Không cấm người mới học ngành khó (`DevOps`/`Data`):** Gắn nhãn `challenge_track` (*"Lộ trình Thử thách — Khởi đầu từ Nền tảng"*) kèm ước tính tuần học khi thiên hướng & kiên trì cao; ưu tiên `fresher-se-core` nếu chưa nghiêng ngành nào.
3. **Placement `se_adaptive` & Trang `/se-roadmap` 2 Pha riêng:**
   - Hỗ trợ Định vị nhanh trên **6 nút Core Spine** (trần `<= 50%`, có nút *"Bỏ qua, học từ đầu"* ở footer/topbar).
   - Trang `/se-roadmap` gom đủ 6 nút Core Spine (kể cả `docker-containers`) ở Pha 1 + Cluster Switcher 5 cụm ở Pha 2; giữ context `"Quay lại"` đúng `/se-roadmap`; Hub không tô xanh đậm cả 5 thẻ ngành cùng lúc.
4. **Playbook mục 5:** **Bỏ hẳn ô nhập chữ `<textarea>`**, chỉ giữ câu hỏi phản tư + gợi ý đối chiếu đóng gọn.
5. **5-Depth LLM Grading:** **Không bypass LLM** ở `should_use_deterministic_pregate()` khi `det_score >= 0.95` (chỉ chặn nhanh bài quá ngắn/vô nghĩa `< 35` ký tự hoặc `0` từ khóa `< 10` từ; giữ Redis cache 24h cho chuỗi trùng).
6. **Back-Office CMS:** Gỡ badge `"Có thay đổi chưa lưu"` trùng trên Top Header; nâng chuẩn Readiness Playbook (`>= 300` ký tự / `>= 60` từ, `>= 3` `##`, `micro_checks` hợp lệ); đổi `"Sửa ngành"` -> `"Cài đặt ngành"` & hiện rõ `"Xóa nháp"`; nâng cấp AI Copilot thành Staging Workspace Modal rộng 2 cột.

---

## 3. Chi tiết File & Tiêu chí Từng Chặng

### `WP-1` — Bugs & Core Logic (`AC-V11.8-01..04`)
- **Files:**
  - `frontend/src/pages/learner/CodeSandboxPage.tsx` & `frontend/src/components/assessment/InteractiveReviewLabPanel.tsx`: Lưu `lastSubmittedReview` + `refetch()` khi `res.passed === true` để quay lại từ `LabOutcomeView` giữ nguyên bài làm (`Incident Triage` & `PR Review`).
  - `backend/app/modules/assessment/rubric_cache.py` & `backend/app/modules/assessment/rubric_grader.py`: Bỏ nhánh bypass LLM khi `det_score >= 0.95`.
  - `backend/app/modules/content/services/readiness_validators.py` & `readiness_gate.py`: Thêm `evaluate_node_playbook_readiness()`.
  - `frontend/src/shells/BackOfficeAppShell.tsx`, `frontend/src/components/expert/ExpertDomainsToolbar.tsx`, `DomainManageModal.tsx`: Gỡ badge Header trùng, đổi `"Sửa ngành"` -> `"Cài đặt ngành"`, thêm nút `"Xóa nháp"` khi domain là `draft`.
- **Tests:** Cập nhật/bổ sung pytest cho `rubric_cache` & `readiness_gate`, Vitest cho `CodeSandboxPage` review return & `ExpertDomainsToolbar`.

### `WP-2` — 2-Track Onboarding, RIASEC, Core Spine Placement & `/se-roadmap` (`AC-V11.8-05..08`)
- **Files:**
  - `backend/app/modules/assessment/services/onboarding_discovery.py`: Thêm `riasec_scores` + `challenge_readiness` (tương thích ngược `interest_tracks`), công thức `35% RIASEC + 30% ZPD + 20% Entry/Prereq + 15% Kiên trì/Thời gian`.
  - `backend/app/modules/assessment/services/placement.py`: Hỗ trợ `domain_slug == "se_adaptive"` trên 6 nút Core Spine (`<= 50%` cap, hỗ trợ `/skip`).
  - `frontend/src/pages/learner/OnboardingDiscoveryPage.tsx`, `DiscoverySurveyPanel.tsx`, `AdaptivePlacementPage.tsx`: Màn Intro 2 nhánh, ẩn banner khi làm bài, Linear Stepper 3 bước, nút Bỏ qua ở footer/topbar.
  - `[NEW] frontend/src/pages/learner/SeAdaptiveRoadmapPage.tsx` + `frontend/src/core/router.ts`, `LearnerAppShell.tsx`, `MultiDomainRoadmapPage.tsx`, `MultiDomainHubPage.tsx`.
- **Tests:** pytest cho discovery RIASEC & `se_adaptive` placement; Vitest cho Intro 2 nhánh, stepper & `/se-roadmap`.

### `WP-3` — Sequential Stepper UX & Playbook / 5-Depth / Lab Polish (`AC-V11.8-09..13`)
- **Files:**
  - `ConceptJourneyStepper.tsx` & `DepthProbeStepperBar.tsx`: Connected Linear Stepper có đường nối tiến trình.
  - `PlaybookReflectionCard.tsx`, `LessonPlaybookPage.tsx`, `RetentionMeter.tsx`: Bỏ `<textarea>`, thanh xanh *"Mức độ nắm vững"*, ẩn thanh xám `RetentionMeter` khi `< 50%`.
  - `DepthProbePage.tsx` & `QuickZpdFeedbackBar.tsx`: Modal nhắc khi bấm `"Quay lại"` lúc đang làm dở; copy ZPD hướng lợi ích học viên + phản hồi thích ứng.
  - `LabOutcomeView.tsx`, `InteractiveReviewLabPanel.tsx`, `ReviewLabModeHeader.tsx`, `ReviewLabFeedbackCard.tsx`, `ActiveMissionHero.tsx`, `PlumiPopoverContent.tsx`, `MultiDomainKgNodeCard.tsx`, `CodeSandboxPage.tsx`: Đổi tên `"Xem lại bài làm"` / `"Về bản đồ lộ trình"`, bỏ `"Chọn chuyên ngành khác"`, bỏ `underline`/`hover:underline` trên nút text+icon, khối Hướng dẫn 3 bước nổi bật, tách màu `+` diff khỏi dòng chấm đúng.
- **Tests:** Vitest kiểm tra không còn textarea phản tư, modal thoát 5-Depth, nhãn `LabOutcomeView` & review guide steps.

### `WP-4` — Đại tu AI Authoring Copilot CMS (`AC-V11.8-14..16`)
- **Files:**
  - `backend/app/modules/content/services/ai_copilot.py` & `router_expert.py`: Hỗ trợ `regenerate_pillar` (`playbook` | `diagram` | `questions` | `lab`).
  - `frontend/src/components/expert/AiAuthoringCopilotDrawer.tsx`, `CopilotStagingPreviewTabs.tsx`, `ExpertDomainsPage.tsx`: Modal Staging rộng 2 cột, chỉnh sửa inline 4 trụ cột, sinh lại từng trụ cột, Dry-Run ngay trong Staging, 1-click lưu chủ đề nháp hoàn chỉnh (chặn ghi đè bài `published`).
- **Tests:** pytest `regenerate_pillar`, Vitest staging inline edit & regen.

### `UAT-UX` — OTP 6 Số Thuần, Plumi Hỏi Đáp Thích Ứng 1 Luồng (Option 3) & Hub `no_goal` Tuần Tự
- **OTP 6 số thuần (1 phương án duy nhất, mọi đường vào đều mở màn nhập mã):**
  - Backend: `email_sender.py`, `email_verification.py`, `schemas.py`, `router.py`, `test_v11_8_uat_ux_otp_verification.py` (`4/4 PASS`). Email HTML bảng (`#14532D`) chỉ gửi mã 6 số (bỏ hẳn link kích hoạt tab 2); 1 dòng HMAC-SHA256 muối `rec_id` UUID keyed `JWT_SECRET` + `hmac.compare_digest` (0 migration Alembic); Redis Lua nguyên tử (`_RESERVE_OTP_ATTEMPT_LUA`, khóa 15 phút sau 5 lần sai); Redis `SET ... EX ... NX` nguyên tử cho cooldown gửi lại; `403 EMAIL_NOT_VERIFIED` trả `details.{email, email_masked}`.
  - Frontend & Nginx: `EmailVerificationPendingCard.tsx`, `LearnerAuthPage.tsx`, `VerifyEmailPage.tsx`, `App.tsx`, `httpClient.ts`, `frontend/nginx.conf`. Gỡ hẳn `BroadcastChannel` & `localStorage` cross-tab sync; lưu `sessionStorage` (`plumora_pending_email_verification`) giữ màn OTP qua F5 và tự xóa trên `apiGetMe` / `apiLogin` / `apiRegister` / `onVerified` / `logout`; đăng nhập gặp `403 EMAIL_NOT_VERIFIED` tự mở màn OTP với nút gửi lại bật sẵn; Nginx đặt `Cache-Control: no-cache, no-store, must-revalidate` cho `/index.html`.
- **Plumi Hỏi đáp Thích ứng 1 luồng duy nhất (Option 3):**
  - Backend: `onboarding_discovery.py` trả **5 câu nhanh** (1 câu/cụm SE); nhánh `beginner` (`answers: []`) tính điểm gợi ý ngay không cần quiz; chấm điểm hoàn toàn phía server (chống trùng `question_id` và bỏ qua `cluster_slug` giả mạo); gỡ sạch chuỗi `"RIASEC"`.
  - Frontend: `DiscoveryIntroView.tsx`, `DiscoverySurveyPanel.tsx` (4 câu 1-màn-hình: gu công việc, nhịp học, quỹ giờ, trình độ — không còn bảng tích chọn 5 dòng), `DiscoveryResultsPanel.tsx` (người mới ra thẳng Top 3 gợi ý không hiện radar 0%), `OnboardingDiscoveryPage.tsx` (`fresher`/`junior+` nối tiếp `Câu 5/9..9/9` trong cùng khung Plumi), `ActiveMissionHero.tsx`, `plumiScenarios.ts` (**0 match** toàn codebase UI cho `Holland|RIASEC|10 câu|liên kết dự phòng`).
- **Hub `no_goal` tuần tự + Mobile modal footer:**
  - `ActiveMissionHero.tsx`, `GoalChangeModal.tsx`, `MultiDomainHubPage.tsx`, `DomainHubCard.tsx`, `ColdStartGoalWizard.tsx`: Mở `GoalChangeModal` `mode="select_initial"` (không tự chọn sẵn, nút xác nhận tắt cho tới khi chọn); bấm thẻ Backend chọn đúng blueprint `focused_domain` thay vì `fresher-se-core`; xếp nút dọc trên mobile `390px` (`flex-col-reverse sm:flex-row`).
- **Tests cập nhật/bổ sung:** `test_v11_8_wp2_onboarding_and_se_placement.py` (test `beginner answers=[]` & dedupe server-side), `v11_8_uat_ux_fixes.test.tsx` (`7/7`), `v11_4_mission_resolver_and_plumi.test.tsx`, `v11_8_wp2_onboarding_and_se_roadmap.test.tsx`.
- **Non-blocking Low notes (Gate 3):** (1) `EmailVerificationPendingCard` xóa input & mở khóa trước khi `onResend()` resolve + `cooldownS` lưu thời lượng tĩnh thay vì timestamp; (2) chênh lệch nhỏ response `resend_verification` giữa email chưa xác thực và không tồn tại; (3) helper `is_otp_locked`/`record_otp_failure` chưa còn caller.

---

## 4. Quy ước Bàn giao Giữa Các Phiên (Session Handoff Protocol)

Khi kết thúc mỗi chặng (hoặc khi sắp hết quota), bắt buộc thực hiện đủ 3 việc:
1. Chạy kiểm thử của riêng chặng (`pytest` cho BE / `npm run lint && npm run test:unit && npm run build` cho FE) và ghi lại kết quả thật.
2. Cập nhật trạng thái chặng (`DONE` / `IN_PROGRESS`) + ghi chú commit/file đã đổi vào **bảng Mục 1 của file này** và `.direwolf_memory/ACTIVE_SESSION.md`.
3. Chốt commit sạch trên nhánh `feat/v11-8-uat-ux-onboarding-se-cms` (khi user cho phép commit) trước khi đóng phiên.

### Prompt mẫu 1 dòng để tiếp tục ở phiên mới
> `Đọc .direwolf_memory/ACTIVE_SESSION.md và docs/plans/v11_8_master_roadmap.md rồi triển khai tiếp chặng WP-X (thay X bằng số chặng PENDING đầu tiên).`
