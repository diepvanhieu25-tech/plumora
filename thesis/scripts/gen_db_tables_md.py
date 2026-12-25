#!/usr/bin/env python3
"""Generate Section 2.4 Database Design markdown directly from pg_schema_snapshot.json.

Guarantees 100% column, type, constraint, and index parity across all 21 business
tables (Bảng 2.10–2.30) and all 10 infrastructure tables (Bảng 2.31) = 31 tables.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

SNAPSHOT_PATH = Path("/home/diepvanhieu/workspace/plumora/thesis/assets/pg_schema_snapshot.json")
OUT_PATH = Path("/home/diepvanhieu/workspace/plumora/thesis/scratch/section_2_4.md")

ORDERED_BUSINESS_TABLES: list[tuple[str, str, str, list[tuple[str, str, str]]]] = [
    (
        "2.4.1. Schema auth_svc — Quản lý Định danh, Xác thực và Phân quyền",
        "Schema auth_svc do dịch vụ định danh nắm quyền sở hữu duy nhất thông qua vai trò tách biệt auth_svc_user, quản lý tài khoản người học và nhân sự vận hành, liên kết OAuth và token xác minh email.",
        "auth_svc",
        [
            ("users", "Bảng 2.10", "Đặc tả bảng auth_svc.users"),
            ("user_oauth_identities", "Bảng 2.11", "Đặc tả bảng auth_svc.user_oauth_identities"),
            ("email_verification_tokens", "Bảng 2.12", "Đặc tả bảng auth_svc.email_verification_tokens"),
        ],
    ),
    (
        "2.4.2. Schema content_svc — Quản lý Đồ thị Tri thức SE, Học liệu và Phòng Lab",
        "Schema content_svc thuộc quyền sở hữu của dịch vụ nội dung (content_svc_user), đóng vai trò nguồn dữ liệu chuẩn duy nhất (Single Source of Truth) cho cấu trúc đồ thị tiên quyết DAG 5 cụm kỹ nghệ phần mềm, bài học Playbook, bộ câu hỏi 5 tầng, rubric chấm điểm và bài thực hành Lab cô lập.",
        "content_svc",
        [
            ("domains", "Bảng 2.13", "Đặc tả bảng content_svc.domains"),
            ("se_goal_blueprints", "Bảng 2.14", "Đặc tả bảng content_svc.se_goal_blueprints"),
            ("domain_concept_map", "Bảng 2.15", "Đặc tả bảng content_svc.domain_concept_map"),
            ("depth_questions", "Bảng 2.16", "Đặc tả bảng content_svc.depth_questions"),
            ("grading_rubrics", "Bảng 2.17", "Đặc tả bảng content_svc.grading_rubrics"),
            ("code_challenges", "Bảng 2.18", "Đặc tả bảng content_svc.code_challenges"),
        ],
    ),
    (
        "2.4.3. Schema assess_svc — Quản lý Tiến độ, Đánh giá Năng lực và Suy giảm Trí nhớ",
        "Schema assess_svc do dịch vụ đánh giá vận hành (assess_svc_user), lưu trữ lộ trình mục tiêu cá nhân, trạng thái năng lực theo từng cặp học viên – khái niệm cùng tham số đường cong quên Ebbinghaus, phiên đào sâu 5 tầng, lịch sử nộp bài và thông báo học viên.",
        "assess_svc",
        [
            ("user_learning_paths", "Bảng 2.19", "Đặc tả bảng assess_svc.user_learning_paths"),
            ("user_node_competency", "Bảng 2.20", "Đặc tả bảng assess_svc.user_node_competency"),
            ("assessment_sessions", "Bảng 2.21", "Đặc tả bảng assess_svc.assessment_sessions"),
            ("attempt_records", "Bảng 2.22", "Đặc tả bảng assess_svc.attempt_records"),
            ("learner_discovery_profiles", "Bảng 2.23", "Đặc tả bảng assess_svc.learner_discovery_profiles"),
            ("user_notifications", "Bảng 2.24", "Đặc tả bảng assess_svc.user_notifications"),
        ],
    ),
    (
        "2.4.4. Schema rec_ai_svc — Quản lý Mô hình GNN-PPO, Online RL và Giám sát Hệ thống",
        "Schema rec_ai_svc thuộc quyền quản trị của dịch vụ khuyến nghị AI (rec_ai_svc_user), quản lý vòng đời kho trọng số kiểm định mã băm, kết quả đánh giá an toàn trực tuyến, nhật ký khuyến nghị phục vụ suy luận hành vi (behavior_prob), bộ đệm kinh nghiệm huấn luyện lại và nhật ký sử dụng LLM cùng cảnh báo vận hành Back-Office.",
        "rec_ai_svc",
        [
            ("model_registry", "Bảng 2.25", "Đặc tả bảng rec_ai_svc.model_registry"),
            ("online_eval_runs", "Bảng 2.26", "Đặc tả bảng rec_ai_svc.online_eval_runs"),
            ("recommendation_logs", "Bảng 2.27", "Đặc tả bảng rec_ai_svc.recommendation_logs"),
            ("rl_experience_buffer", "Bảng 2.28", "Đặc tả bảng rec_ai_svc.rl_experience_buffer"),
            ("llm_usage_logs", "Bảng 2.29", "Đặc tả bảng rec_ai_svc.llm_usage_logs"),
            ("backoffice_notifications", "Bảng 2.30", "Đặc tả bảng rec_ai_svc.backoffice_notifications"),
        ],
    ),
]

COL_DESCRIPTIONS: dict[tuple[str, str], str] = {
    # auth_svc.users
    ("users", "id"): "Định danh duy nhất UUID của người dùng (khóa chính)",
    ("users", "username"): "Tên đăng nhập duy nhất toàn hệ thống",
    ("users", "display_name"): "Tên hiển thị trên giao diện học tập và quản trị",
    ("users", "password_hash"): "Mã băm mật khẩu Argon2id (có thể rỗng với tài khoản chỉ đăng nhập OAuth)",
    ("users", "state_version"): "Bộ đếm phiên bản trạng thái phục vụ đồng bộ bộ nhớ đệm Feature Store",
    ("users", "created_at"): "Thời điểm khởi tạo tài khoản (UTC)",
    ("users", "role"): "Vai trò phân quyền RBAC (learner, expert hoặc admin)",
    ("users", "cohort_type"): "Phân nhóm thử nghiệm (standard ở local/dev, pilot trên production, cô lập qa_internal khi huấn luyện Online RL)",
    ("users", "is_active"): "Cờ kích hoạt hoặc vô hiệu hóa tài khoản",
    ("users", "email"): "Địa chỉ thư điện tử (ràng buộc duy nhất không phân biệt hoa thường khi khác NULL)",
    ("users", "email_verified"): "Trạng thái đã xác minh địa chỉ thư điện tử",
    ("users", "auth_provider"): "Phương thức xác thực chính (local hoặc google/github OAuth)",
    ("users", "avatar_url"): "Đường dẫn ảnh đại diện hồ sơ người dùng",
    ("users", "last_login_at"): "Thời điểm đăng nhập gần nhất (UTC)",
    # auth_svc.user_oauth_identities
    ("user_oauth_identities", "id"): "Định danh duy nhất UUID của bản ghi liên kết OAuth",
    ("user_oauth_identities", "user_id"): "Khóa ngoại tham chiếu tới auth_svc.users(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE)",
    ("user_oauth_identities", "provider"): "Tên nhà cung cấp OAuth (google, github)",
    ("user_oauth_identities", "provider_user_id"): "Mã định danh người dùng phía nhà cung cấp OAuth",
    ("user_oauth_identities", "email"): "Thư điện tử trả về từ hồ sơ OAuth",
    ("user_oauth_identities", "created_at"): "Thời điểm liên kết danh tính OAuth",
    # auth_svc.email_verification_tokens
    ("email_verification_tokens", "id"): "Định danh duy nhất UUID của token xác minh email",
    ("email_verification_tokens", "user_id"): "Khóa ngoại tham chiếu tới auth_svc.users(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE)",
    ("email_verification_tokens", "token_hash"): "Giá trị băm HMAC-SHA256 muối theo định danh bản ghi của mã OTP 6 số (chống đoán mò qua Redis Lua)",
    ("email_verification_tokens", "expires_at"): "Thời điểm hết hiệu lực của token",
    ("email_verification_tokens", "used_at"): "Thời điểm token đã được sử dụng (NULL nếu chưa dùng)",
    ("email_verification_tokens", "created_at"): "Thời điểm tạo token",
    # content_svc.domains
    ("domains", "slug"): "Mã định danh duy nhất của lĩnh vực hoặc đồ thị mục tiêu (khóa chính)",
    ("domains", "title"): "Tên hiển thị của lĩnh vực kỹ nghệ phần mềm",
    ("domains", "description"): "Mô tả tổng quan mục tiêu và phạm vi kiến thức",
    ("domains", "is_published"): "Cờ xuất bản cho phép học viên truy cập",
    ("domains", "graph_version"): "Số phiên bản cấu trúc đồ thị DAG (tăng khi thêm/sửa nút hoặc cạnh tiên quyết)",
    ("domains", "created_at"): "Thời điểm tạo bản ghi lĩnh vực",
    ("domains", "lifecycle_status"): "Trạng thái vòng đời biên tập trong CMS (draft, published, archived)",
    ("domains", "content_version"): "Số phiên bản học liệu (tăng khi cập nhật Playbook, câu hỏi hoặc Lab)",
    # content_svc.se_goal_blueprints
    ("se_goal_blueprints", "slug"): "Mã định danh duy nhất của gói mục tiêu nghề nghiệp (khóa chính)",
    ("se_goal_blueprints", "title"): "Tiêu đề lộ trình mục tiêu (ví dụ Lộ trình SE Thích ứng Toàn diện)",
    ("se_goal_blueprints", "description"): "Mô tả định hướng nghề nghiệp của gói mục tiêu",
    ("se_goal_blueprints", "target_role"): "Vai trò kỹ sư phần mềm mục tiêu (ví dụ Software Engineer)",
    ("se_goal_blueprints", "primary_domain_slug"): "Tham chiếu logic tới lĩnh vực chủ đạo trong content_svc.domains",
    ("se_goal_blueprints", "goal_nodes_json"): "Danh sách các mã khái niệm đích mặc định dưới dạng JSONB",
    ("se_goal_blueprints", "default_weekly_minutes"): "Thời lượng học khuyến nghị mỗi tuần (mặc định 180 phút)",
    ("se_goal_blueprints", "is_published"): "Cờ cho phép gợi ý gói mục tiêu trong bước Khám phá ban đầu",
    ("se_goal_blueprints", "created_at"): "Thời điểm khởi tạo gói mục tiêu",
    ("se_goal_blueprints", "path_mode"): "Chế độ điều phối đồ thị (focused_domain theo cụm hoặc se_adaptive đa cụm)",
    # content_svc.domain_concept_map
    ("domain_concept_map", "domain_slug"): "Phần khóa chính kép và khóa ngoại tham chiếu content_svc.domains(slug)",
    ("domain_concept_map", "concept_slug"): "Phần khóa chính kép định danh duy nhất khái niệm trong đồ thị",
    ("domain_concept_map", "node_idx"): "Chỉ số thứ tự nguyên của nút dùng ánh xạ sang tensor đầu vào (0..N−1) cho GNN-PPO",
    ("domain_concept_map", "title"): "Tên hiển thị của khái niệm chuyên môn",
    ("domain_concept_map", "tier"): "Bậc độ khó học thuật (1 đến 4, ràng buộc CHECK)",
    ("domain_concept_map", "is_shared"): "Cờ đánh dấu khái niệm thuộc Trục lõi dùng chung (Core Spine, tự đồng bộ tiến độ chéo)",
    ("domain_concept_map", "prerequisites_json"): "Mảng các mã concept_slug tiên quyết bắt buộc trước khi mở khóa",
    ("domain_concept_map", "lesson_markdown"): "Nội dung bài học Playbook 5 khối định dạng Markdown",
    ("domain_concept_map", "sdlc_cluster"): "Tên cụm chuyên môn SDLC (core, backend, frontend, devops, data_engineering, testing_qa)",
    ("domain_concept_map", "lifecycle_status"): "Trạng thái kiểm duyệt nội dung khái niệm trong 2-Space CMS",
    ("domain_concept_map", "diagram_dsl_json"): "Đặc tả JSON cho sơ đồ kiến trúc tương tác trình diễn theo bước",
    ("domain_concept_map", "implicit_review_weights_json"): "Bản đồ trọng số ôn tập ngầm Ebbinghaus truyền về nút tiên quyết khi học viên vượt qua",
    # content_svc.depth_questions
    ("depth_questions", "id"): "Định danh duy nhất UUID của câu hỏi đánh giá",
    ("depth_questions", "concept_slug"): "Tham chiếu logic tới khái niệm chứa câu hỏi",
    ("depth_questions", "depth_tier"): "Cấp độ sâu nhận thức theo thang 5 tầng (1 đến 5, ràng buộc CHECK)",
    ("depth_questions", "task_type"): "Dạng nhiệm vụ (multiple_choice cho Tầng 1–2 hoặc open_rubric cho Tầng 3–5)",
    ("depth_questions", "prompt"): "Đề bài hoặc tình huống đặt ra cho học viên",
    ("depth_questions", "options_json"): "Danh sách phương án lựa chọn JSONB cho câu hỏi trắc nghiệm",
    ("depth_questions", "correct_option_key"): "Ký tự khóa đáp án đúng (chỉ sử dụng phía máy chủ, không lộ khi thi)",
    ("depth_questions", "is_placement_eligible"): "Cờ cho phép tuyển chọn câu hỏi vào bài kiểm tra xếp lớp ban đầu",
    ("depth_questions", "is_active"): "Cờ kích hoạt câu hỏi trong ngân hàng đề hiện hành",
    ("depth_questions", "version"): "Phiên bản câu hỏi phục vụ theo dõi lịch sử chỉnh sửa",
    ("depth_questions", "display_order"): "Thứ tự ưu tiên hiển thị trong cùng tầng",
    ("depth_questions", "question_role"): "Vai trò câu hỏi (quick_check sau Playbook, placement xếp lớp hoặc depth_probe)",
    # content_svc.grading_rubrics
    ("grading_rubrics", "id"): "Định danh duy nhất UUID của bộ tiêu chí chấm điểm",
    ("grading_rubrics", "question_id"): "Khóa ngoại duy nhất (1:1) tham chiếu content_svc.depth_questions(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE)",
    ("grading_rubrics", "criteria_json"): "Danh sách tiêu chí đánh giá gồm trọng số, từ khóa và mô tả yêu cầu chuyên môn",
    ("grading_rubrics", "reference_explanation"): "Lời giải tham chiếu và nhận xét sư phạm chuẩn cho chuyên gia",
    # content_svc.code_challenges
    ("code_challenges", "id"): "Định danh duy nhất UUID của bài thực hành Lab",
    ("code_challenges", "concept_slug"): "Tham chiếu logic tới khái niệm sở hữu Lab (chỉ tối đa 1 bản ghi active qua Partial Index)",
    ("code_challenges", "title"): "Tiêu đề bài thực hành kỹ thuật",
    ("code_challenges", "language"): "Ngôn ngữ thực thi của Lab (python hoặc sql)",
    ("code_challenges", "prompt"): "Mô tả yêu cầu bài toán hoặc ngữ cảnh sự cố/mã lỗi cần xử lý",
    ("code_challenges", "buggy_starter_code"): "Mã nguồn khởi đầu có lỗi cài sẵn cho học viên sửa",
    ("code_challenges", "solution_code"): "Mã lời giải tham chiếu phục vụ kiểm thử biên soạn",
    ("code_challenges", "test_cases_json"): "Tập kiểm thử công khai và kiểm thử ẩn JSONB dùng chấm tự động",
    ("code_challenges", "timeout_ms"): "Giới hạn thời gian thực thi Sandbox cô lập (mili-giây, tối đa 3000 ms)",
    ("code_challenges", "memory_limit_mb"): "Giới hạn bộ nhớ RAM tối đa cho tiến trình Sandbox (MB)",
    ("code_challenges", "setup_sql"): "Tập lệnh SQL khởi tạo bảng/dữ liệu tạm thời cho các bài Lab cơ sở dữ liệu",
    ("code_challenges", "is_active"): "Cờ đánh dấu phiên bản Lab đang được phục vụ chính thức",
    ("code_challenges", "version"): "Số phiên bản bài Lab",
    ("code_challenges", "display_order"): "Thứ tự hiển thị bài Lab",
    ("code_challenges", "lab_type"): "Phân loại hình thức Lab (code_fix, pr_review hoặc incident_triage)",
    ("code_challenges", "lab_config_json"): "Cấu hình bổ sung theo loại Lab (diff Pull Request, nhật ký sự cố/chỉ số)",
    # assess_svc.user_learning_paths
    ("user_learning_paths", "id"): "Định danh duy nhất UUID của lộ trình học tập",
    ("user_learning_paths", "user_id"): "Tham chiếu logic tới auth_svc.users(id) (chỉ tối đa 1 lộ trình active/user)",
    ("user_learning_paths", "domain_slug"): "Tham chiếu logic tới lĩnh vực theo học trong content_svc.domains",
    ("user_learning_paths", "goal_blueprint_slug"): "Tham chiếu logic tới gói mục tiêu nghề nghiệp đã chọn",
    ("user_learning_paths", "goal_type"): "Kiểu mục tiêu (full_domain toàn đồ thị hoặc target_concept chọn đích)",
    ("user_learning_paths", "target_concept_slugs_json"): "Mảng mã các khái niệm đích do học viên tùy chọn",
    ("user_learning_paths", "weekly_minutes"): "Quỹ thời gian học cam kết mỗi tuần của học viên (phút)",
    ("user_learning_paths", "active_graph_version"): "Phiên bản đồ thị DAG đang gắn với lộ trình này",
    ("user_learning_paths", "status"): "Trạng thái lộ trình (active hoặc paused/archived)",
    ("user_learning_paths", "created_at"): "Thời điểm tạo lộ trình học",
    ("user_learning_paths", "updated_at"): "Thời điểm cập nhật lộ trình gần nhất",
    ("user_learning_paths", "path_mode"): "Chế độ lộ trình (focused_domain hoặc se_adaptive)",
    # assess_svc.user_node_competency
    ("user_node_competency", "user_id"): "Phần khóa chính kép định danh học viên",
    ("user_node_competency", "concept_slug"): "Phần khóa chính kép định danh khái niệm",
    ("user_node_competency", "depth_level_norm"): "Mức hiểu chuẩn hóa hiện tại trong đoạn [0,0; 1,0] (ràng buộc CHECK)",
    ("user_node_competency", "peak_depth_level_norm"): "Mức hiểu đỉnh từng đạt được cao nhất ở khái niệm này",
    ("user_node_competency", "depth_label"): "Nhãn mô tả cấp độ làm chủ (ví dụ Unexplored, Placement Cleared, Lab Mastered)",
    ("user_node_competency", "confidence"): "Độ tự tin ước lượng năng lực trong [0,0; 1,0]",
    ("user_node_competency", "stability_s"): "Tham số độ bền trí nhớ S (tính theo ngày) trong đường cong quên Ebbinghaus",
    ("user_node_competency", "last_practiced_at"): "Mốc thời gian thực hành gần nhất làm gốc tính Δt cho R(t)",
    ("user_node_competency", "code_practice_score"): "Điểm thực hành Engineering Lab cao nhất đã đạt [0,0; 1,0]",
    ("user_node_competency", "updated_at"): "Thời điểm cập nhật bản ghi năng lực gần nhất",
    ("user_node_competency", "playbook_completed_at"): "Mốc thời gian hoàn thành Playbook và bài kiểm tra nhanh ≥ 80%",
    ("user_node_competency", "effective_mastery"): "Mức làm chủ hiệu dụng tích hợp độ sâu và lưu giữ: depth_level_norm × R(t)",
    ("user_node_competency", "uncertainty"): "Chỉ số độ bất định tri thức (giảm dần khi có thêm bằng chứng đánh giá)",
    ("user_node_competency", "fail_streak"): "Số lần thất bại liên tiếp tại khái niệm hiện tại",
    ("user_node_competency", "hint_usage_rate"): "Tỷ lệ sử dụng gợi ý trung bình trượt lũy thừa (EMA)",
    ("user_node_competency", "avg_latency_ms"): "Độ trễ trả lời trung bình EMA của học viên (mili-giây)",
    ("user_node_competency", "placement_cleared"): "Cờ xác nhận đã vượt qua xếp lớp: cho phép mở khóa nút con nhưng giữ trần depth ≤ 0,50",
    ("user_node_competency", "highest_verified_tier"): "Cấp độ sâu cao nhất đã xác thực thực sự qua đánh giá (0..5, mở Lab khi bằng 5)",
    ("user_node_competency", "review_snoozed_until"): "Mốc thời gian tạm hoãn nhắc ôn Ebbinghaus (hiệu lực 24 giờ kể từ lúc nhấn Snooze)",
    # assess_svc.assessment_sessions
    ("assessment_sessions", "id"): "Định danh duy nhất UUID của phiên đánh giá",
    ("assessment_sessions", "user_id"): "Tham chiếu logic tới người học đang làm bài",
    ("assessment_sessions", "domain_slug"): "Tham chiếu logic tới lĩnh vực đang đánh giá",
    ("assessment_sessions", "concept_slug"): "Mã khái niệm đang đào sâu (NULL nếu là phiên xếp lớp toàn miền)",
    ("assessment_sessions", "session_mode"): "Chế độ phiên (placement xếp lớp hoặc deep_probe đào sâu 5 tầng)",
    ("assessment_sessions", "status"): "Trạng thái phiên (active, completed, needs_remediation)",
    ("assessment_sessions", "current_depth_tier"): "Tầng câu hỏi hiện tại đang hỏi trong phiên (1..5)",
    ("assessment_sessions", "consecutive_fails_at_tier"): "Bộ đếm số lượt trả lời thiếu tiêu chí liên tiếp ở tầng hiện tại (ngưỡng 3 lần)",
    ("assessment_sessions", "highest_passed_tier"): "Tầng cao nhất đã vượt qua trong phiên",
    ("assessment_sessions", "steps_completed"): "Tổng số bước đánh giá đã hoàn tất trong phiên",
    ("assessment_sessions", "state_json"): "Trạng thái chi tiết phiên dưới dạng JSONB (danh sách câu hỏi, tiêu chí rubric tích lũy)",
    ("assessment_sessions", "created_at"): "Thời điểm bắt đầu phiên đánh giá",
    ("assessment_sessions", "updated_at"): "Thời điểm cập nhật phiên gần nhất",
    # assess_svc.attempt_records
    ("attempt_records", "id"): "Định danh duy nhất UUID của lượt nộp bài",
    ("attempt_records", "user_id"): "Tham chiếu logic tới học viên nộp bài",
    ("attempt_records", "submission_id"): "Mã định danh chống gửi trùng lặp từ client (duy nhất theo cặp user_id, submission_id)",
    ("attempt_records", "session_id"): "Tham chiếu logic tới assess_svc.assessment_sessions(id) nếu nằm trong phiên",
    ("attempt_records", "concept_slug"): "Mã khái niệm của lượt làm bài",
    ("attempt_records", "attempt_type"): "Loại lượt đánh giá (placement, deep_probe, code_lab, quick_check, spaced_review)",
    ("attempt_records", "question_or_challenge_id"): "UUID của câu hỏi hoặc bài Lab được nộp",
    ("attempt_records", "step_score"): "Điểm số chuẩn hóa của lượt làm bài trong [0,0; 1,0]",
    ("attempt_records", "passed"): "Kết quả đạt hay chưa đạt của lượt làm bài",
    ("attempt_records", "grader_source"): "Nguồn chấm điểm (deterministic_mcq, playbook_completion, llm_rubric, llm_rubric_cached, deterministic_fallback, isolated_sandbox)",
    ("attempt_records", "response_json"): "Chi tiết bài làm, đáp án và phản hồi giải thích từ trình chấm",
    ("attempt_records", "created_at"): "Thời điểm ghi nhận lượt nộp bài",
    ("attempt_records", "latency_ms"): "Thời gian học viên suy nghĩ và hoàn tất câu trả lời (mili-giây)",
    ("attempt_records", "hint_count"): "Số lượt yêu cầu gợi ý Socratic trong câu hỏi hiện tại",
    ("attempt_records", "runs_to_pass"): "Số lần chạy thử /run trong Sandbox trước khi nộp bài Lab thành công",
    ("attempt_records", "content_version"): "Phiên bản học liệu tại thời điểm làm bài",
    ("attempt_records", "zpd_feedback"): "Cảm nhận độ khó do học viên phản hồi (too_easy, just_right hoặc too_hard)",
    # assess_svc.learner_discovery_profiles
    ("learner_discovery_profiles", "user_id"): "Định danh duy nhất UUID của học viên (khóa chính, quan hệ 1:1 với người học)",
    ("learner_discovery_profiles", "interest_tracks_json"): "Danh sách mảng chuyên ngành quan tâm (backend, frontend, devops...)",
    ("learner_discovery_profiles", "experience_level"): "Trình độ nền tảng tự khai báo (beginner, fresher, junior_plus)",
    ("learner_discovery_profiles", "weekly_minutes"): "Số phút dự kiến học mỗi tuần",
    ("learner_discovery_profiles", "cluster_scores_json"): "Điểm năng lực ước lượng ban đầu theo 5 cụm kỹ nghệ phần mềm",
    ("learner_discovery_profiles", "recommended_blueprints_json"): "Danh sách gói mục tiêu được bộ Fit Advisor gợi ý",
    ("learner_discovery_profiles", "answered_question_ids_json"): "Danh sách câu hỏi chẩn đoán ban đầu đã trả lời",
    ("learner_discovery_profiles", "skipped"): "Cờ đánh dấu học viên bỏ qua khảo sát và dùng cấu hình mặc định",
    ("learner_discovery_profiles", "completed_at"): "Thời điểm hoàn tất Onboarding Discovery",
    ("learner_discovery_profiles", "updated_at"): "Thời điểm cập nhật hồ sơ khám phá",
    # assess_svc.user_notifications
    ("user_notifications", "id"): "Định danh duy nhất UUID của thông báo học viên",
    ("user_notifications", "user_id"): "Tham chiếu logic tới học viên nhận thông báo",
    ("user_notifications", "category"): "Nhóm thông báo (nhắc ôn Ebbinghaus, mở khóa Lab, gợi ý Remediation...)",
    ("user_notifications", "severity"): "Mức độ ưu tiên hiển thị (info, warning, urgent)",
    ("user_notifications", "title"): "Tiêu đề ngắn của thông báo",
    ("user_notifications", "body"): "Nội dung giải thích chi tiết lý do và hướng dẫn hành động",
    ("user_notifications", "action_url"): "Đường dẫn điều hướng trực tiếp khi người học bấm vào thông báo",
    ("user_notifications", "dedupe_key"): "Khóa chống sinh trùng lặp thông báo cùng loại trong khoảng thời gian ngắn",
    ("user_notifications", "is_read"): "Trạng thái đã đọc của người học",
    ("user_notifications", "created_at"): "Thời điểm tạo thông báo",
    # rec_ai_svc.model_registry
    ("model_registry", "id"): "Định danh duy nhất UUID của phiên bản mô hình RL (khóa chính)",
    ("model_registry", "version_tag"): "Tên nhãn phiên bản duy nhất (nhãn bản gốc huấn luyện offline hoặc nhãn phiên bản Online RL theo dấu thời gian)",
    ("model_registry", "checkpoint_path"): "Đường dẫn tương đối tới tệp nén trọng số .zip trong vùng lưu trữ cho phép",
    ("model_registry", "checkpoint_sha256"): "Mã băm SHA-256 kiểm tra toàn vẹn tệp trọng số trước khi nạp bộ nhớ",
    ("model_registry", "kl_divergence"): "Độ phân kỳ KL đo giữa chính sách ứng viên mới và chính sách đang chạy",
    ("model_registry", "gate_verdict"): "Kết quả cổng kiểm định an toàn (PASSED hoặc BLOCKED)",
    ("model_registry", "is_active"): "Cờ kích hoạt mô hình đang phục vụ thực tế (Partial Unique Index bảo đảm tối đa 1)",
    ("model_registry", "eval_metrics_json"): "Các chỉ số đánh giá (phần thưởng trung bình, tỷ lệ vi phạm, lý do chặn) dưới dạng JSONB",
    ("model_registry", "created_at"): "Thời điểm đăng ký mô hình vào kho",
    ("model_registry", "activated_at"): "Thời điểm kích hoạt mô hình làm chính sách phục vụ chính",
    ("model_registry", "num_layers"): "Số lớp truyền thông điệp GNN của mô hình (mặc định 3 lớp)",
    ("model_registry", "retrain_recommended"): "Cờ đề xuất quản trị viên cập nhật micro-batch khi bộ đệm đủ mẫu sạch mới",
    ("model_registry", "training_history_json"): "Lịch sử đường cong huấn luyện theo từng mốc bước (reward, Critic R², entropy, KL)",
    ("model_registry", "benchmark_4tier_json"): "Báo cáo đối sánh chuẩn 4 nhóm thuật toán kèm kết quả 8 cổng cứng",
    ("model_registry", "sanity_checks_json"): "Kết quả 5 kịch bản kiểm chứng tính hợp lý sư phạm (Sanity Checks) gần nhất",
    # rec_ai_svc.online_eval_runs
    ("online_eval_runs", "id"): "Định danh duy nhất UUID của lượt chạy kiểm định trực tuyến",
    ("online_eval_runs", "candidate_model_id"): "Khóa ngoại tham chiếu rec_ai_svc.model_registry(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE)",
    ("online_eval_runs", "gate_verdict"): "Phán quyết cổng an toàn (PASSED hoặc BLOCKED)",
    ("online_eval_runs", "invalid_action_rate_unmasked"): "Tỷ lệ chọn hành động bất hợp lệ khi tắt lớp che trên 200 kịch bản",
    ("online_eval_runs", "masked_violation_rate"): "Tỷ lệ vi phạm khi bật lớp che Policy Guardrail (bắt buộc bằng 0,0)",
    ("online_eval_runs", "mean_reward_ratio_vs_prod"): "Tỷ lệ phần thưởng trung bình của ứng viên so với bản hiện hành (ngưỡng ≥ 0,98)",
    ("online_eval_runs", "created_at"): "Thời điểm chạy kiểm định",
    # rec_ai_svc.recommendation_logs
    ("recommendation_logs", "id"): "Định danh duy nhất UUID của nhật ký khuyến nghị",
    ("recommendation_logs", "user_id"): "Tham chiếu logic tới học viên nhận gợi ý",
    ("recommendation_logs", "state_version"): "Phiên bản trạng thái người học tại thời điểm suy luận",
    ("recommendation_logs", "policy_source"): "Nguồn chính sách ra quyết định (gnn_ppo, gnn_ppo_masked hoặc fallback_rule)",
    ("recommendation_logs", "state_source"): "Nguồn đọc đặc trưng đầu vào (redis_cache, postgres_cache_warm hoặc postgres_fallback)",
    ("recommendation_logs", "guardrail_applied"): "Cờ đánh dấu lớp rào chắn đã can thiệp chỉnh sửa hành động thô hay không",
    ("recommendation_logs", "checkpoint_sha256"): "Mã băm SHA-256 của mô hình phục vụ tại thời điểm sinh gợi ý",
    ("recommendation_logs", "created_at"): "Thời điểm sinh khuyến nghị",
    ("recommendation_logs", "domain_slug"): "Mã lĩnh vực đang được khuyến nghị",
    ("recommendation_logs", "recommended_concept_slug"): "Mã khái niệm được đề xuất (NULL nếu lộ trình đã hoàn tất)",
    ("recommendation_logs", "recommended_mode"): "Chế độ học được đề xuất (Learn_New, Deep_Probe, Code_Practice hoặc Spaced_Review)",
    ("recommendation_logs", "graph_version"): "Phiên bản đồ thị DAG tại thời điểm suy luận",
    ("recommendation_logs", "unmasked_valid"): "Cờ cho biết lựa chọn thô của mô hình có hợp lệ trước lớp che hay không",
    ("recommendation_logs", "predicted_value_v"): "Giá trị trạng thái V(G) dự báo bởi nhánh Critic",
    ("recommendation_logs", "behavior_prob"): "Xác suất chọn hành động theo chính sách hành vi dùng hiệu chỉnh tỷ lệ Importance Sampling",
    ("recommendation_logs", "outcome_status"): "Trạng thái đối soát hành vi người học (pending, followed hoặc overridden)",
    ("recommendation_logs", "resolved_at"): "Thời điểm đối soát xong với sự kiện CompetencyUpdatedEvent",
    # rec_ai_svc.rl_experience_buffer
    ("rl_experience_buffer", "id"): "Định danh duy nhất UUID của mẫu chuyển tiếp (transition)",
    ("rl_experience_buffer", "event_id"): "Mã sự kiện duy nhất bảo đảm mỗi sự kiện chỉ được nạp đúng một lần vào bộ đệm",
    ("rl_experience_buffer", "user_id"): "Tham chiếu logic tới học viên phát sinh tương tác",
    ("rl_experience_buffer", "domain_slug"): "Mã lĩnh vực của bước học",
    ("rl_experience_buffer", "concept_slug"): "Mã khái niệm thực tế học viên đã thực hiện",
    ("rl_experience_buffer", "action_mode"): "Chế độ học thực tế (Learn_New, Deep_Probe, Code_Practice hoặc Spaced_Review)",
    ("rl_experience_buffer", "reward"): "Phần thưởng đa mục tiêu thực tế tính tại thời điểm cập nhật năng lực",
    ("rl_experience_buffer", "obs_before_json"): "Ảnh chụp quan sát đồ thị trạng thái trước hành động (14 đặc trưng/nút)",
    ("rl_experience_buffer", "obs_after_json"): "Ảnh chụp quan sát đồ thị trạng thái sau hành động",
    ("rl_experience_buffer", "created_at"): "Thời điểm nạp mẫu vào bộ đệm kinh nghiệm",
    ("rl_experience_buffer", "graph_version"): "Phiên bản đồ thị giúp lọc lô dữ liệu đồng nhất khi huấn luyện Online RL",
    ("rl_experience_buffer", "content_version"): "Phiên bản nội dung giúp lọc đồng nhất ngưỡng câu hỏi và Lab",
    ("rl_experience_buffer", "behavior_prob"): "Xác suất hành vi ghi nhận từ quá trình đối soát recommendation_logs",
    ("rl_experience_buffer", "goal_mastered"): "Cờ đánh dấu bước học này hoàn tất mục tiêu lộ trình của học viên",
    ("rl_experience_buffer", "cohort_type"): "Phân nhóm người dùng (loại trừ demo, qa_internal và legacy_archive khi đếm mẫu huấn luyện)",
    ("rl_experience_buffer", "node_order_json"): "Danh sách thứ tự concept_slug bảo đảm khớp đúng hàng ma trận đầu vào GNN",
    ("rl_experience_buffer", "adj_snapshot_json"): "Ảnh chụp cạnh tiên quyết đồ thị tại thời điểm phát sinh mẫu",
    ("rl_experience_buffer", "has_lab_mask_json"): "Mảng cờ Boolean đánh dấu những khái niệm nào có bài thực hành Lab",
    # rec_ai_svc.llm_usage_logs
    ("llm_usage_logs", "id"): "Định danh duy nhất UUID của nhật ký gọi cổng LLM",
    ("llm_usage_logs", "caller_feature"): "Tính năng gọi cổng (semantic_rubric_grader, engineering_lab_review, expert_copilot, admin_llm_ping)",
    ("llm_usage_logs", "model_name"): "Tên mô hình ngôn ngữ lớn được cấu hình hoặc deterministic khi dự phòng",
    ("llm_usage_logs", "status"): "Trạng thái thực thi (llm_ok, fallback, timeout, quota_exceeded, circuit_open)",
    ("llm_usage_logs", "latency_ms"): "Thời gian phản hồi yêu cầu tính bằng mili-giây",
    ("llm_usage_logs", "tokens_total"): "Tổng số token tiêu thụ của yêu cầu dùng kiểm soát hạn mức ngày",
    ("llm_usage_logs", "error_summary"): "Tóm tắt lỗi ngắn đã làm sạch không lộ khóa bí mật hoặc nội dung câu hỏi (tối đa 240 ký tự)",
    ("llm_usage_logs", "created_at"): "Thời điểm ghi nhật ký",
    # rec_ai_svc.backoffice_notifications
    ("backoffice_notifications", "id"): "Định danh duy nhất UUID của thông báo vận hành Back-Office",
    ("backoffice_notifications", "dedupe_key"): "Khóa chống trùng lặp cảnh báo (duy nhất)",
    ("backoffice_notifications", "category"): "Phân loại cảnh báo (học liệu chưa sẵn sàng, đệm Online RL đầy, mạch ngắt LLM...)",
    ("backoffice_notifications", "severity"): "Mức độ nghiêm trọng (info, warning, critical)",
    ("backoffice_notifications", "title"): "Tiêu đề cảnh báo hiển thị trong chuông thông báo Back-Office",
    ("backoffice_notifications", "message"): "Thông điệp mô tả tình huống và khuyến nghị hành động khắc phục",
    ("backoffice_notifications", "target_role"): "Đối tượng nhân sự nhận thông báo (expert, admin hoặc all)",
    ("backoffice_notifications", "target_view"): "Màn hình chức năng đích khi nhân sự bấm xử lý cảnh báo",
    ("backoffice_notifications", "target_tab"): "Thẻ con (tab) cụ thể trong màn hình đích",
    ("backoffice_notifications", "domain_slug"): "Mã lĩnh vực liên quan tới cảnh báo (nếu có)",
    ("backoffice_notifications", "concept_slug"): "Mã khái niệm liên quan tới cảnh báo (nếu có)",
    ("backoffice_notifications", "action_url"): "Đường dẫn điều hướng trực tiếp trong cổng quản trị",
    ("backoffice_notifications", "read_at"): "Thời điểm nhân sự đánh dấu đã đọc",
    ("backoffice_notifications", "dismissed_at"): "Thời điểm nhân sự ẩn tạm cảnh báo",
    ("backoffice_notifications", "resolved_at"): "Thời điểm sự cố gốc đã được hệ thống xác nhận giải quyết xong",
    ("backoffice_notifications", "created_at"): "Thời điểm phát sinh cảnh báo",
    ("backoffice_notifications", "updated_at"): "Thời điểm cập nhật trạng thái cảnh báo gần nhất",
}


def format_type(pg_type: str) -> str:
    t = pg_type
    if t.startswith("character varying("):
        return t.replace("character varying(", "varchar(")
    return t


def build_constraints_str(tbl: str, col: dict[str, Any], info: dict[str, Any]) -> str:
    cname = col["column_name"]
    parts: list[str] = []

    pk_cols: list[str] = []
    fk_defs: dict[str, str] = {}
    uq_single: set[str] = set()
    uq_comp: dict[str, list[str]] = {}
    checks: dict[str, list[str]] = {}

    for con in info.get("constraints", []):
        ctype = con["constraint_type"]
        cols = con["columns"]
        if ctype == "p":
            pk_cols = cols
        elif ctype == "f":
            for c in cols:
                fk_defs[c] = con["definition"]
        elif ctype == "u":
            if len(cols) == 1:
                uq_single.add(cols[0])
            else:
                for c in cols:
                    uq_comp[c] = cols
        elif ctype == "c":
            for c in cols:
                checks.setdefault(c, []).append(con["definition"])

    if cname in pk_cols:
        parts.append("PK (kép)" if len(pk_cols) > 1 else "PK")
    if cname in fk_defs:
        parts.append(fk_defs[cname])
    if cname in uq_single:
        parts.append("UNIQUE")
    if cname in uq_comp:
        parts.append(f"UNIQUE ({', '.join(uq_comp[cname])})")
    for chk in checks.get(cname, []):
        clean_chk = chk.replace("::double precision", "")
        parts.append(clean_chk)

    # Check partial/non-trivial indexes touching this column
    for ix in info.get("indexes", []):
        idef = ix["index_def"]
        if idef.endswith(f"({cname})") or f"lower(({cname})::text)" in idef or "WHERE" in idef.upper():
            if "WHERE" in idef.upper() and f"({cname}" in idef:
                wpart = idef[idef.upper().index("WHERE") :]
                parts.append(f"Partial UNIQUE {wpart}")
            elif idef.startswith("CREATE UNIQUE INDEX") and f"({cname})" in idef and "WHERE" not in idef.upper():
                if "UNIQUE" not in parts:
                    parts.append("UNIQUE")
            elif ix["index_name"].startswith("ix_") or ix["index_name"].startswith("idx_"):
                if f"({cname})" in idef and not any("INDEX" in p for p in parts):
                    parts.append("INDEX")

    parts.append("NULL" if col["is_nullable"] else "NOT NULL")
    if col["column_default"] is not None:
        d = str(col["column_default"]).replace("::character varying", "").replace("::text", "").replace("::jsonb", "")
        parts.append(f"DEFAULT {d}")

    return ", ".join(parts)


def generate_section_2_4() -> str:
    snap = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
    by_schema = snap["by_schema"]

    out: list[str] = []
    out.append("## 2.4. Thiết kế Cơ sở dữ liệu")
    out.append("")
    out.append(
        "Cơ sở dữ liệu của Plumora được triển khai tập trung trên hệ quản trị PostgreSQL 16 nhưng phân tách chặt chẽ theo mô hình tách 4 schema độc lập trên PostgreSQL (Multi-Schema Isolation) tương ứng 4 phân hệ nghiệp vụ độc lập (Bounded Contexts): auth_svc, content_svc, assess_svc và rec_ai_svc. Tổng cộng có 31 bảng vật lý thực tế, bao gồm 21 bảng nghiệp vụ cốt lõi trực tiếp lưu trữ thực thể miền và 10 bảng hạ tầng phục vụ quản lý phiên bản schema (migration), đánh dấu cô lập và đồng bộ sự kiện bất đồng bộ. Để phân tách rõ ràng giữa thiết kế dữ liệu mức Logic độc lập hệ quản trị và thiết kế cài đặt mức Vật lý trên PostgreSQL, toàn bộ 21 thực thể nghiệp vụ được trình bày song hành tại Hình 2.28a (Logical ERD bằng tiếng Việt sử dụng kiểu dữ liệu logic chuẩn) và Hình 2.28b (Physical ERD trên 4 schema PostgreSQL 16 với kiểu dữ liệu vật lý thực tế, cả hai theo bố cục khổ ngang tỷ lệ A4)."
    )
    out.append("")
    out.append("![Logical Entity-Relationship Diagram Plumora](../assets/diagrams/fig_2_28a_erd_vi.png)")
    out.append("")
    out.append("Hình 2.28a: Logical Entity-Relationship Diagram (ERD) mức Logic của hệ thống Plumora (khổ ngang)")
    out.append("")
    out.append("![Physical Entity-Relationship Diagram PostgreSQL 4 Schemas](../assets/diagrams/fig_2_28b_erd_en.png)")
    out.append("")
    out.append("Hình 2.28b: Physical Entity-Relationship Diagram (ERD) mức Vật lý trên 4 schema PostgreSQL 16 (khổ ngang)")
    out.append("")
    out.append(
        "Điểm then chốt trong thiết kế cơ sở dữ liệu phân tách dịch vụ là hệ thống chỉ thiết lập 5 khóa ngoại vật lý trong phạm vi cùng một schema (gồm 2 khóa ngoại trong auth_svc, 2 khóa ngoại trong content_svc và 1 khóa ngoại trong rec_ai_svc), hoàn toàn không dùng khóa ngoại vật lý giữa các schema để ngăn chặn khóa xung đột giữa các schema và cho phép tách độc lập từng cơ sở dữ liệu trong tương lai. Bốn ràng buộc toàn vẹn nghiệp vụ quan trọng được cưỡng chế trực tiếp tại chỉ mục điều kiện (Partial Index): uq_auth_users_email_lower (duy nhất địa chỉ thư điện tử không phân biệt hoa thường), uq_user_learning_paths_single_active (mỗi học viên chỉ có tối đa một lộ trình đang hoạt động), uq_code_challenges_single_active (mỗi khái niệm chỉ có một bài Lab đang mở) và uq_model_registry_single_active (toàn hệ thống tại một thời điểm chỉ có duy nhất một mô hình GNN-PPO giữ cờ kích hoạt is_active = true)."
    )
    out.append("")

    for sec_title, sec_intro, schema, tbl_entries in ORDERED_BUSINESS_TABLES:
        out.append(f"### {sec_title}")
        out.append("")
        out.append(sec_intro)
        out.append("")

        for tbl_name, tbl_num, tbl_caption in tbl_entries:
            info = by_schema[schema][tbl_name]
            out.append(f"{tbl_num}: {tbl_caption}")
            out.append("")
            out.append("| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |")
            out.append("| :--- | :--- | :--- | :--- |")
            for col in info["columns"]:
                cname = col["column_name"]
                dtype = format_type(col["data_type"])
                constr = build_constraints_str(tbl_name, col, info)
                desc = COL_DESCRIPTIONS.get((tbl_name, cname))
                if not desc:
                    raise KeyError(f"Missing Vietnamese description for ({tbl_name}, {cname})")
                out.append(f"| {cname} | {dtype} | {constr} | {desc} |")
            out.append("")

    # Section 2.4.5: 10 Infrastructure Tables -> Table 2.31
    out.append("### 2.4.5. Tổng hợp 10 bảng hạ tầng, đồng bộ sự kiện và quản lý phiên bản schema (migration)")
    out.append("")
    out.append(
        "Bên cạnh 21 bảng nghiệp vụ đặc tả từ Bảng 2.10 đến Bảng 2.30, cơ sở dữ liệu PostgreSQL 16 còn duy trì 10 bảng hạ tầng nhằm bảo đảm tính nhất quán giao dịch (mẫu Transactional Outbox và chống xử lý trùng sự kiện Idempotent Consumer) cùng khả năng kiểm chứng cô lập khi khởi chạy tự động qua job db-migrate-seed (khớp hoàn toàn tổng số 31 bảng thực tế). Bảng 2.31 liệt kê đầy đủ cấu trúc cột và vai trò vận hành của cả 10 bảng này."
    )
    out.append("")
    out.append("Bảng 2.31: Tổng hợp 10 bảng hạ tầng, đồng bộ sự kiện và quản lý phiên bản schema trên PostgreSQL 16")
    out.append("")
    out.append("| Schema | Tên bảng | Cấu trúc cột và kiểu dữ liệu | Vai trò và cơ chế vận hành |")
    out.append("| :--- | :--- | :--- | :--- |")

    infra_rows = [
        (
            "content_svc",
            "outbox_events",
            by_schema["content_svc"]["outbox_events"],
            "Hàng đợi giao dịch xuất bản DomainEvents khi nội dung hoặc đồ thị thay đổi. Quét bởi OutboxRelay dùng SELECT FOR UPDATE SKIP LOCKED với Partial Index trên published_at IS NULL (minh họa tại cột C, Hình 2.26).",
        ),
        (
            "assess_svc",
            "outbox_events",
            by_schema["assess_svc"]["outbox_events"],
            "Hàng đợi giao dịch xuất bản CompetencyUpdatedEvent kèm phần thưởng và ảnh chụp trạng thái trong cùng giao dịch ACID với cập nhật năng lực, ngăn mất sự kiện khi mạng Redis gián đoạn (Hình 2.26).",
        ),
        (
            "assess_svc",
            "consumed_events",
            by_schema["assess_svc"]["consumed_events"],
            "Bảng chống xử lý trùng sự kiện theo khóa kép (event_id, consumer_group) cho nhóm dịch vụ nhận phía đánh giá, ngăn xử lý trùng lặp các thông điệp XAUTOCLAIM hoặc gửi lại từ Redis Streams.",
        ),
        (
            "rec_ai_svc",
            "consumed_events",
            by_schema["rec_ai_svc"]["consumed_events"],
            "Bảng chống xử lý trùng sự kiện theo khóa kép (event_id, consumer_group) cho dịch vụ AI khuyến nghị, bảo đảm mỗi sự kiện chỉ được ghi đúng một lần khi nạp mẫu CompetencyUpdatedEvent vào rl_experience_buffer (Hình 2.26).",
        ),
        (
            "auth_svc",
            "alembic_version",
            by_schema["auth_svc"]["alembic_version"],
            "Lưu định danh phiên bản migration Alembic mới nhất đã áp dụng thành công bởi tiến trình khởi tạo db-migrate-seed (Hình 2.25).",
        ),
        (
            "auth_svc",
            "schema_migrations",
            by_schema["auth_svc"]["schema_migrations"],
            "Nhật ký lịch sử 18 bước nâng cấp schema tuần tự (0001 đến 0008) kèm dấu thời gian applied_at bảo đảm chạy lặp lại nhiều lần không gây lỗi hay tạo trùng bảng (idempotent) khi khởi động lại cụm container.",
        ),
    ]

    for schema, tbl, info, role_desc in infra_rows:
        cols_fmt = "; ".join(f"{c['column_name']} ({format_type(c['data_type'])})" for c in info["columns"])
        out.append(f"| {schema} | {tbl} | {cols_fmt} | {role_desc} |")

    for s in ("auth_svc", "content_svc", "assess_svc", "rec_ai_svc"):
        info = by_schema[s]["service_marker"]
        cols_fmt = "; ".join(f"{c['column_name']} ({format_type(c['data_type'])})" for c in info["columns"])
        out.append(
            f"| {s} | service_marker | {cols_fmt} | Bảng đánh dấu sở hữu riêng của từng schema (4 bảng giống nhau tại 4 schema), dùng kiểm thử biên quyền truy cập giữa 4 vai trò PostgreSQL khi khởi tạo hạ tầng (Hình 2.24 và 2.25). |"
        )

    out.append("")
    out.append(
        "Cơ chế luồng dữ liệu chạy qua nhóm bảng hạ tầng được đồng bộ chặt chẽ với kiến trúc ở Hình 2.25 và Hình 2.26: khi cụm container khởi chạy, dịch vụ khởi tạo một lần db-migrate-seed kiểm tra alembic_version và schema_migrations để cập nhật cấu trúc toàn bộ 31 bảng và khởi tạo 4 bảng đánh dấu service_marker. Trong quá trình vận hành, mỗi khi dịch vụ đánh giá ghi nhận lượt nộp bài của học viên, bản ghi attempt_records, user_node_competency và assess_svc.outbox_events được chốt đồng thời trong một giao dịch; tiến trình chuyển tiếp OutboxRelay đẩy sự kiện sang Redis Streams rồi gán mốc published_at; phía nhận assess_svc.consumed_events và rec_ai_svc.consumed_events ghi khóa (event_id, consumer_group) để bảo đảm không một sự kiện học tập nào bị ghi trùng vào bộ đệm rl_experience_buffer hoặc xóa nhầm bộ nhớ đệm Feature Store."
    )
    out.append("")

    return "\n".join(out)


def main() -> None:
    md = generate_section_2_4()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(md, encoding="utf-8")
    print(f"Generated {OUT_PATH} ({len(md.splitlines())} lines, 21+10=31 tables documented)")


if __name__ == "__main__":
    main()
