# Kế hoạch Đại tu Nghiệp vụ Cổng Web Learn & Nội dung Playbook Plumora

- **Nhánh thực hiện:** `fix/expert-studio-domains-ux-and-bugs`
- **Khởi tạo:** 2026-12-04 (`GMT+7`)
- **Trạng thái tổng thể:** **HOÀN TẤT & ĐÃ KIỂM CHỨNG (`7/7 ./scripts/ci_check.sh` EXIT 0 + PostgreSQL Live Sync + Desktop `1280×800` & Mobile `390×844` Chromium PASS)**

---

## 1. 6 Hạng mục Nghiệp vụ Đã Hoàn thiện

1. **Chẩn đoán đầu vào (Discovery & Placement):** Khóa làm lại khi đã hoàn tất (`409 DISCOVERY_ALREADY_COMPLETED` / `409 PLACEMENT_ALREADY_COMPLETED` khi đã làm hoặc đã có nút `depth >= 0.25`); đổi tab Topbar *"Chẩn đoán"* thành *"Hồ sơ năng lực"* với chế độ chỉ đọc (`OnboardingDiscoveryPage.tsx` + `PlacementResultSummary.tsx`).
2. **Mục tiêu & Lộ trình (Single Active Goal):** 1 mục tiêu cam kết duy nhất hiển thị rõ trên `ActiveMissionHero` (`GET /api/v2/learning-paths/active`, bổ sung route `/api/v2/learning-paths` tại `api_gateway.py`); bỏ lặp `ColdStartGoalWizard` trên Hub khi đã có mục tiêu; đổi mục tiêu qua `GoalChangeModal` xác nhận rõ ràng (bảo toàn Mastery); nhãn `Thuộc mục tiêu` & xác nhận trước khi ghi đè Blueprint trong `PathReplanDiffCard.tsx`.
3. **Thông báo học viên (`NotificationPopover.tsx` + `notifications.py`):** Badge chuông chỉ đếm đúng `unreadCount` (bỏ fallback `totalDueReviews`); tự refetch qua `refreshSignal` (`progressVersion`); tự đánh dấu đã đọc `spaced_review` khi `due == 0` và trỏ thẳng `?mode=spaced_review`; dùng tên chủ đề tiếng Việt và bắn thông báo khi hoàn thành 100% Mục tiêu.
4. **Luồng tuần tự đầu–cuối & Hoàn thành Chủ đề / Lộ trình:** Sửa lỗi `AdaptiveNextStepCard` đẩy ngược về Roadmap (`onNavigateNextStep`); thêm `TopicCompletionCard` hiển thị Mastery, độ bền Ebbinghaus, các chủ đề vừa mở khóa (`unlocked_concepts`) và nút đi thẳng sang bước kế tiếp; thêm tổng kết hoàn thành 100% Mục tiêu giải thích giai đoạn duy trì Ebbinghaus và chọn mục tiêu tiếp theo.
5. **Logic vào học lại bài cũ (Re-entry):** Playbook hiển thị banner chế độ Xem lại (`depth >= 0.75`); DepthProbe/Ôn tập bảo toàn `1.00` Mastery không tăng `fail_streak` hay phát `CompetencyUpdatedEvent`; `CodeChallengeOut` trả `already_passed`, `last_passed_code`, `passed_at`, nạp sẵn mã đã pass và có nút *"Làm lại từ đầu (Tự luyện)"*; Roadmap thêm nút *"Ôn nhanh"* trên chủ đề đã làm chủ.
6. **Chống đoán mò Quick Check & Nâng cấp Nội dung Playbook:** Bỏ `correct_key`/`correct_option`/`explanation` khỏi API `GET` trước khi hoàn thành Playbook; bỏ chấm click tức thì trong `ArchitectureMotionPlayer.tsx`; chuyển sang `PlaybookQuickCheckPanel.tsx` cuối bài với 2–3 câu mỗi chủ đề (73 câu trong `playbook_micro_checks.json`), chấm phía máy chủ kèm `422 QUICK_CHECK_NOT_PASSED`, `review_sections` và cooldown `20s`; làm giàu Playbook 33 chủ đề chuẩn (`min_len >= 2218`, Backend `>= 3371`, 0 tiêu chí Rubric bị sót trên 275 câu hỏi 5 tầng) và đồng bộ trực tiếp vào `content_svc.domain_concept_map` trên PostgreSQL Live.

---

## 2. Bảng Tiến độ Thực hiện

| Chặng | Nội dung chính | Trạng thái | Kết quả đã kiểm chứng |
|---|---|---|---|
| **1** | **Backend Hardening (`completion_helpers.py`, `kg_service.py`, `placement.py`, `onboarding_discovery.py`, `learning_path.py`, `notifications.py`, `code_sandbox.py`, `depth_probe.py`, `api_gateway.py`)** | Hoàn tất | `ruff`, `mypy` (153 files), `50/50` tests liên quan + `3/3` `test_v6_learner_flow_overhaul.py` PASS |
| **2** | **Nâng cấp Nội dung Playbook & 73 Micro-Checks (`playbook_micro_checks.json`, 5 JSON hạt nhân, `seed_v2_loader.py`) + Sync PostgreSQL Live** | Hoàn tất | `bad_published_rows = 0` trên 46 bản ghi published (`min_len >= 2218`, `min_mc >= 2`), `0` rubric sót |
| **3** | **Frontend Web Learn (`GoalChangeModal`, `PlaybookQuickCheckPanel`, `TopicCompletionCard`, `PlacementResultSummary`, Hub, Discovery, Placement, Playbook, DepthProbe, CodeSandbox, Notifications)** | Hoàn tất | Mọi module `<= 550 LOC`, `0` ESLint errors, `tsc -b && vite build` EXIT 0, `55/55` Vitest PASS |
| **4** | **Tests, Rebuild Docker, `7/7 ci_check.sh`, Chromium Desktop/Mobile Audit & Dọn DB** | Hoàn tất | Docker Compose Healthy, **`7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0** (`133/133` Backend, `55/55` Frontend, `0` console error, `0px` overflow), `users_test_junk = 0` |
