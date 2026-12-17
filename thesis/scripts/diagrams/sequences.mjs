import { buildSequenceSvg } from './svg_helpers.mjs';

export function buildSequenceDiagrams() {
  return {
    fig_2_17_seq_uc01: buildSequenceSvg({
      title: 'Hình 2.17: Sơ đồ Tuần tự — UC-01 Đăng ký / Đăng nhập & Bảo vệ Ghost-JWT',
      participants: [
        { type: 'actor', label: 'Người dùng' },
        { label: 'React SPA (Auth)' },
        { label: 'API Gateway (:8000)' },
        { label: 'user-auth-service' },
        { label: 'Redis 7 (Ghost-JWT)' },
        { label: 'PostgreSQL (auth_svc)' },
      ],
      frames: [{ tag: 'alt [RBAC / Revoke]', fromCol: 2, toCol: 5, startRow: 3, endRow: 6 }],
      messages: [
        { from: 0, to: 1, label: 'Nhập thông tin / OAuth' },
        { from: 1, to: 2, label: 'POST /api/v1/auth/login (portal)' },
        { from: 2, to: 3, label: 'Chuyển tiếp + X-Request-ID' },
        { from: 3, to: 5, label: 'SELECT users & verify Argon2id' },
        { from: 5, to: 3, label: 'UserRecord (role, is_active)', ret: true },
        { from: 3, to: 4, label: 'Kiểm tra plumora:revoked_user:{id}' },
        { from: 4, to: 3, label: 'Hợp lệ (chưa thu hồi)', ret: true },
        { from: 3, to: 5, label: 'UPDATE last_login_at' },
        { from: 3, to: 1, label: '200 OK + HttpOnly Cookie / JWT (jti)', ret: true },
      ],
    }),

    fig_2_18_seq_uc02: buildSequenceSvg({
      title: 'Hình 2.18: Sơ đồ Tuần tự — UC-02 Discovery & Adaptive Placement (<= 50%)',
      participants: [
        { type: 'actor', label: 'Học viên' },
        { label: 'Web Client (Learn)' },
        { label: 'assessment-grader' },
        { label: 'content-kg-service' },
        { label: 'PostgreSQL (assess_svc)' },
      ],
      frames: [{ tag: 'loop [5-6 câu Placement]', fromCol: 0, toCol: 4, startRow: 4, endRow: 7 }],
      messages: [
        { from: 0, to: 1, label: 'Hoàn tất khảo sát & Mini-Diagnostic' },
        { from: 1, to: 2, label: 'POST /api/v2/onboarding/discover/submit' },
        { from: 2, to: 3, label: 'GET /internal/domains/all/blueprints' },
        { from: 2, to: 4, label: 'Lưu learner_discovery_profiles & Active Goal' },
        { from: 0, to: 1, label: 'Làm Adaptive Placement' },
        { from: 1, to: 2, label: 'POST /domains/{slug}/placement/{sid}/answer' },
        { from: 2, to: 4, label: 'Ghi depth <= 0.50 & placement_cleared = true' },
        { from: 2, to: 1, label: 'Trả kết quả (giữ Deep_Probe ở nút gốc)', ret: true },
      ],
    }),

    fig_2_19_seq_uc03: buildSequenceSvg({
      title: 'Hình 2.19: Sơ đồ Tuần tự — UC-03 Playbook 5 Khối, SVG & Quick Check (>= 80%)',
      participants: [
        { type: 'actor', label: 'Học viên' },
        { label: 'LessonPlaybookPage' },
        { label: 'content-kg-service' },
        { label: 'assessment-grader' },
        { label: 'PostgreSQL (assess_svc)' },
        { label: 'Redis Cache' },
      ],
      frames: [{ tag: 'alt [Quick Check >= 80%]', fromCol: 1, toCol: 5, startRow: 4, endRow: 7 }],
      messages: [
        { from: 0, to: 1, label: 'Mở Playbook & tương tác SVG DSL' },
        { from: 1, to: 2, label: 'GET /domains/{d}/concepts/{c}/playbook' },
        { from: 2, to: 1, label: 'Trả 5 khối + SVG DSL + Quiz (ẩn đáp án)', ret: true },
        { from: 0, to: 1, label: 'Chọn đáp án & nhấn Hoàn tất Playbook' },
        { from: 1, to: 3, label: 'POST /playbook/complete (submission_id)' },
        { from: 3, to: 2, label: 'Lấy đáp án chuẩn qua internal HTTP' },
        { from: 3, to: 4, label: 'Ghi playbook_completed_at, depth = 0.25' },
        { from: 3, to: 5, label: 'Xóa cache plumora:raw_comp_state:{uid}:*' },
        { from: 3, to: 1, label: '200 OK (mở khóa 5-Depth Studio)', ret: true },
      ],
    }),

    fig_2_20_seq_uc04: buildSequenceSvg({
      title: 'Hình 2.20: Sơ đồ Tuần tự — UC-04 Đào sâu 5 Tầng (3-Phase UoW & LLM Fallback)',
      participants: [
        { type: 'actor', label: 'Học viên' },
        { label: 'DepthProbePage' },
        { label: 'assessment-grader' },
        { label: 'LLM Gateway / Fallback' },
        { label: 'PostgreSQL (assess_svc)' },
        { label: 'Redis Streams' },
      ],
      frames: [{ tag: '3-Phase SqlAlchemyUnitOfWork', fromCol: 2, toCol: 4, startRow: 2, endRow: 6 }],
      messages: [
        { from: 0, to: 1, label: 'Gửi câu trả lời Tầng 3–5' },
        { from: 1, to: 2, label: 'POST /assessments/{sid}/submit (submission_id)' },
        { from: 2, to: 4, label: 'Phase 1: Check lock & Idempotency (Read TX)' },
        { from: 2, to: 3, label: 'Phase 2: Chấm Rubric (8.0s timeout / Fallback)' },
        { from: 3, to: 2, label: 'Điểm tiêu chí + Socratic Hint', ret: true },
        { from: 2, to: 4, label: 'Phase 3: Lưu Attempt, Competency & Outbox (ACID)' },
        { from: 2, to: 5, label: 'OutboxRelay -> XADD plumora:competency_events' },
        { from: 2, to: 1, label: '200 OK (Criteria Matrix / Remediation)', ret: true },
      ],
    }),

    fig_2_21_seq_uc05: buildSequenceSvg({
      title: 'Hình 2.21: Sơ đồ Tuần tự — UC-05 Engineering Lab (Tách Run Read-Only & Submit)',
      participants: [
        { type: 'actor', label: 'Học viên' },
        { label: 'CodeLab / ReviewUI' },
        { label: 'assessment-grader' },
        { label: 'Isolated Sandbox' },
        { label: 'PostgreSQL (assess_svc)' },
        { label: 'Redis Streams' },
      ],
      frames: [
        { tag: 'alt [Chạy thử /run - Read Only]', fromCol: 0, toCol: 3, startRow: 0, endRow: 3 },
        { tag: 'else [Nộp chính thức /submit]', fromCol: 0, toCol: 5, startRow: 4, endRow: 8 },
      ],
      messages: [
        { from: 0, to: 1, label: 'Nhấn Chạy thử' },
        { from: 1, to: 2, label: 'POST /code-sandbox/run' },
        { from: 2, to: 3, label: 'Thực thi cô lập (no-net, <=3s, 128MB)' },
        { from: 3, to: 1, label: 'Trả stdout/tests (0 ghi DB, 0 Outbox)', ret: true },
        { from: 0, to: 1, label: 'Nhấn Nộp bài (Code hoặc PR/Incident)' },
        { from: 1, to: 2, label: 'POST /submit hoặc /engineering-lab/review-submit' },
        { from: 2, to: 3, label: 'Kiểm tra Gate T5 & chấm toàn bộ tests/rubric' },
        { from: 2, to: 4, label: 'ACID TX: Mastery = 1.00 + outbox_events' },
        { from: 4, to: 5, label: 'XADD plumora:competency_events (RL reward)' },
        { from: 2, to: 1, label: '200 OK -> LabOutcomeView (inline)', ret: true },
      ],
    }),

    fig_2_22_seq_uc06: buildSequenceSvg({
      title: 'Hình 2.22: Sơ đồ Tuần tự — UC-06 Khuyến nghị GNN-PPO v6.1 & Snooze Review',
      participants: [
        { type: 'actor', label: 'Học viên' },
        { label: 'Plumi Dock (SPA)' },
        { label: 'recommendation-ai' },
        { label: 'Redis Feature Cache' },
        { label: 'NumpyGnnPredictor' },
        { label: 'PostgreSQL (rec_ai_svc)' },
      ],
      messages: [
        { from: 0, to: 1, label: 'Mở Roadmap / hỏi Plumi' },
        { from: 1, to: 2, label: 'POST /api/v2/recommendations (domain_slug)' },
        { from: 2, to: 3, label: 'Đọc snapshot năng lực & kg:epoch' },
        { from: 3, to: 2, label: '14-dim node features + R(t) + snooze', ret: true },
        { from: 2, to: 4, label: 'Suy luận Zero-Torch (A_in, A_out, X)' },
        { from: 4, to: 2, label: 'Logits (v, m) + Value V(s)', ret: true },
        { from: 2, to: 2, label: 'Áp Guardrail (ZPD Fatigue + Ebbinghaus)' },
        { from: 2, to: 5, label: 'Ghi recommendation_logs (audit)' },
        { from: 2, to: 1, label: '200 OK (next_concept, mode, rationale, next_steps)', ret: true },
      ],
    }),

    fig_2_23_seq_uc07: buildSequenceSvg({
      title: 'Hình 2.23: Sơ đồ Tuần tự — UC-07 Live Rubric Dry-Run (Expert) & Safe Online RL (Admin)',
      participants: [
        { type: 'actor', label: 'Expert / Admin' },
        { label: 'Back-Office SPA' },
        { label: 'content-kg-service' },
        { label: 'recommendation-ai' },
        { label: 'Safety Eval Gate' },
        { label: 'PostgreSQL' },
      ],
      frames: [
        { tag: 'Expert: Live Rubric Dry-Run', fromCol: 0, toCol: 2, startRow: 0, endRow: 2 },
        { tag: 'Admin: Safe Micro-batch Online RL', fromCol: 0, toCol: 5, startRow: 3, endRow: 8 },
      ],
      messages: [
        { from: 0, to: 1, label: 'Chạy thử Bộ chấm Rubric (<= 256 ký tự/tiêu chí)' },
        { from: 1, to: 2, label: 'POST /api/v2/expert/rubric/dry-run' },
        { from: 2, to: 1, label: '200 OK (điểm %, từ khóa khớp/thiếu, hint)', ret: true },
        { from: 0, to: 1, label: 'Kích hoạt Safe Micro-batch PPO Update' },
        { from: 1, to: 3, label: 'POST /api/v2/admin/online-rl/micro-batch' },
        { from: 3, to: 5, label: 'Lọc buffer (cohort!=demo, same version)' },
        { from: 3, to: 4, label: 'Đánh giá 200 kịch bản (KL<=0.02, 0% masked)' },
        { from: 4, to: 5, label: 'Lưu model_registry & online_eval_runs (PASSED/BLOCKED)' },
        { from: 3, to: 1, label: 'Trả Scorecard -> cho phép Activate / 1-Click Rollback', ret: true },
      ],
    }),
  };
}
