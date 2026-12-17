import {
  actionBox,
  arrowLine,
  decisionDiamond,
  elbowArrow,
  endNode,
  startNode,
  svgShell,
} from './svg_helpers.mjs';

function buildFlowWithBranch({ title, steps }) {
  // Generic clean Activity diagram composer supporting sequential actions & binary decision branches
  const width = 1040;
  let y = 78;
  let out = startNode(520, y);
  let prevY = y + 11;

  for (const st of steps) {
    if (st.type === 'action') {
      y += 66;
      out += arrowLine(520, prevY, 520, y - 27);
      out += actionBox(520, y, 360, 54, st.text, { fill: st.fill || '#F8FAFC', stroke: st.stroke || '#1F4E79' });
      prevY = y + 27;
    } else if (st.type === 'branch') {
      y += 78;
      out += arrowLine(520, prevY, 520, y - 34);
      out += decisionDiamond(520, y, 220, 68, st.cond);
      // Right branch (Alternative / Exception)
      out += arrowLine(630, y, 795, y, st.altLabel || 'Không');
      out += actionBox(885, y, 180, 58, st.altText, { fill: st.altFill || '#FEF2F2', stroke: st.altStroke || '#B91C1C' });
      if (st.altLoopBack) {
        out += elbowArrow([[885, y - 29], [885, y - 58], [520, y - 58]], 'Thử lại', { stroke: '#B45309', lx: 730, ly: y - 58 });
      } else {
        out += endNode(885, y + 62);
        out += arrowLine(885, y + 29, 885, y + 49);
      }
      // Continue main (Yes) branch down
      prevY = y + 34;
      y += 22;
      out += actionBox(520, y + 54, 360, 54, st.yesText, { fill: st.yesFill || '#ECFDF5', stroke: st.yesStroke || '#0F766E' });
      out += arrowLine(520, prevY, 520, y + 27, st.yesLabel || 'Có');
      y += 54;
      prevY = y + 27;
    }
  }

  y += 56;
  out += arrowLine(520, prevY, 520, y - 13);
  out += endNode(520, y);

  return svgShell(width, y + 38, title, out);
}

export function buildActivityDiagrams() {
  return {
    fig_2_03_act_uc01: buildFlowWithBranch({
      title: 'Hình 2.3: Sơ đồ Hoạt động — UC-01 Đăng ký, Đăng nhập & Ghost-JWT',
      steps: [
        { type: 'action', text: 'Người dùng chọn Cổng (Learn / Back-Office) và phương thức (Local / OAuth)' },
        {
          type: 'branch',
          cond: 'Thông tin & Portal hợp lệ?',
          altLabel: 'Sai / 403',
          altText: 'Trả 401/403 & ghi log thất bại',
          yesLabel: 'Hợp lệ',
          yesText: 'Kiểm tra Redis Ghost-JWT & trạng thái is_active',
        },
        {
          type: 'branch',
          cond: 'Tài khoản không bị thu hồi?',
          altLabel: 'Bị thu hồi',
          altText: 'Chặn phiên (401 REVOKED)',
          yesLabel: 'An toàn',
          yesText: 'Cấp JWT (jti) + HttpOnly Cookie & cập nhật last_login_at',
        },
        { type: 'action', text: 'Bootstrap phiên và điều hướng đúng Dashboard theo role', fill: '#EFF6FF' },
      ],
    }),

    fig_2_04_act_uc02: buildFlowWithBranch({
      title: 'Hình 2.4: Sơ đồ Hoạt động — UC-02 Discovery & Adaptive Placement (<= 50%)',
      steps: [
        { type: 'action', text: 'Học viên làm khảo sát định hướng + Mini-Diagnostic (<= 10 MCQ)' },
        { type: 'action', text: 'Tính FitScore và gợi ý Top 3 Goal Blueprints -> lưu 1 Active Goal' },
        {
          type: 'branch',
          cond: 'Thực hiện Adaptive Placement?',
          altLabel: 'Bỏ qua',
          altText: 'Khởi tạo Roadmap ở trạng thái mặc định 0%',
          yesLabel: 'Làm Placement',
          yesText: 'Sinh 5–6 câu phân tầng DAG & thu nhận phản hồi từng bước',
        },
        { type: 'action', text: 'Áp trần PLACEMENT_DEPTH_CAP = 0.50 & bật placement_cleared = true', fill: '#ECFDF5', stroke: '#0F766E' },
        { type: 'action', text: 'Mở khóa nút con trên DAG nhưng giữ nút gốc ở chế độ Deep_Probe' },
      ],
    }),

    fig_2_05_act_uc03: buildFlowWithBranch({
      title: 'Hình 2.5: Sơ đồ Hoạt động — UC-03 Playbook 5 Khối, SVG & Quick Check (>= 80%)',
      steps: [
        { type: 'action', text: 'Mở Playbook 5 khối & tương tác Sơ đồ kiến trúc SVG (ArchitectureMotionPlayer)' },
        { type: 'action', text: 'Hoàn tất thẻ phản tư (#playbook-sec-5) và trả lời Quick Check' },
        { type: 'action', text: 'Gửi đáp án lên Server (POST /playbook/complete kèm submission_id)' },
        {
          type: 'branch',
          cond: 'Server chấm điểm >= 80%?',
          altLabel: 'Dưới 80%',
          altText: 'Trả 422 + cooldown 20s (không lộ đáp án)',
          altLoopBack: true,
          yesLabel: 'Đạt >= 80%',
          yesText: 'Ghi playbook_completed_at, nâng depth >= 0.25 & mở 5-Depth Studio',
        },
      ],
    }),

    fig_2_06_act_uc04: buildFlowWithBranch({
      title: 'Hình 2.6: Sơ đồ Hoạt động — UC-04 Đào sâu 5 Tầng & Rubric 3 Lượt Cộng dồn',
      steps: [
        { type: 'action', text: 'Khởi tạo hoặc khôi phục phiên 5-Depth tại highest_verified_tier + 1' },
        {
          type: 'branch',
          cond: 'Câu hỏi thuộc Tầng 1–2 hay 3–5?',
          altLabel: 'Tầng 1–2 (MCQ)',
          altText: 'Chấm tất định đáp án MCQ',
          yesLabel: 'Tầng 3–5 (Tự luận)',
          yesText: 'Chấm Rubric qua SharedLlmGatewayAdapter (8s) + Fallback tất định',
        },
        {
          type: 'branch',
          cond: 'Điểm cộng dồn tiêu chí >= ngưỡng?',
          altLabel: 'Chưa đạt (< 3 lượt)',
          altText: 'Cấp gợi ý Socratic 3 cấp (hoặc Remediation khi chạm trần 3 lượt)',
          altLoopBack: true,
          yesLabel: 'Đạt tầng',
          yesText: 'Cập nhật highest_verified_tier & kiểm tra cổng Tier 5 + depth >= 0.75',
        },
        { type: 'action', text: 'Ghi ACID + phát Outbox (plumora:competency_events) & mở khóa Lab', fill: '#ECFDF5', stroke: '#0F766E' },
      ],
    }),

    fig_2_07_act_uc05: buildFlowWithBranch({
      title: 'Hình 2.7: Sơ đồ Hoạt động — UC-05 Engineering Lab Cô lập (Code / PR / Incident)',
      steps: [
        { type: 'action', text: 'Kiểm tra điều kiện mở Lab: depth >= 0.75 AND highest_verified_tier >= 5' },
        {
          type: 'branch',
          cond: 'Thao tác Chạy thử hay Nộp bài?',
          altLabel: 'Chạy thử (/run)',
          altText: 'Thực thi Sandbox read-only (no-net, <=3s, 0 ghi DB)',
          altLoopBack: true,
          yesLabel: 'Nộp chính thức',
          yesText: 'Chấm Code (100% test) hoặc PR/Incident (0.35*line + 0.25*cause + 0.40*rubric)',
        },
        {
          type: 'branch',
          cond: 'Đạt chuẩn Mastery (>= 0.75 / 100%)?',
          altLabel: 'Chưa đạt',
          altText: 'Hiển thị LabOutcomeView phản hồi lỗi & gợi ý sửa',
          altLoopBack: true,
          yesLabel: 'Đạt',
          yesText: 'Thăng 1.00 Mastery, ghi Outbox & ẩn spoiler khi tự luyện lại',
        },
      ],
    }),

    fig_2_08_act_uc06: buildFlowWithBranch({
      title: 'Hình 2.8: Sơ đồ Hoạt động — UC-06 Khuyến nghị GNN-PPO v6.1 & Ôn tập Ebbinghaus',
      steps: [
        { type: 'action', text: 'Đọc trạng thái năng lực từ Redis Feature Cache / assess_svc + tính R(t) = e^(-dt/S)' },
        { type: 'action', text: 'Xây dựng vector 14 chiều Zero-Leakage & ma trận kề (A_in, A_out)' },
        {
          type: 'branch',
          cond: 'R(t) < 0.45 và chưa Snooze 24h?',
          altLabel: 'Không ép cứng',
          altText: 'Chạy NumpyGnnPredictor + ZPD Fatigue Guardrail',
          yesLabel: 'Ép ôn tập',
          yesText: 'Ưu tiên Spaced_Review & trả kèm alternative_action',
        },
        { type: 'action', text: 'Sinh lý do sư phạm tiếng Việt (Plumi), lưu recommendation_logs & ghi ZPD feedback', fill: '#EFF6FF' },
      ],
    }),

    fig_2_09_act_uc07: buildFlowWithBranch({
      title: 'Hình 2.9: Sơ đồ Hoạt động — UC-07 Back-Office 2-Space CMS, Dry-Run & Online RL',
      steps: [
        {
          type: 'branch',
          cond: 'Vai trò Expert hay Admin?',
          altLabel: 'Expert (2-Space CMS)',
          altText: 'Biên soạn DAG, SVG, Rubric Dry-Run (256 chars) & Readiness Gate (422)',
          yesLabel: 'Admin (AI & RBAC)',
          yesText: 'Chạy 5/5 Sanity Checks & Safe Micro-batch Online RL (KL <= 0.02)',
        },
        {
          type: 'branch',
          cond: 'Vượt Safety Gate (200 kịch bản) / Readiness?',
          altLabel: 'BLOCKED / 422',
          altText: 'Chặn kích hoạt / xuất bản & giữ nguyên bản Production hiện tại',
          yesLabel: 'PASSED',
          yesText: 'Kích hoạt Model Registry (hoặc Publish KG Epoch) + hỗ trợ 1-Click Rollback',
        },
      ],
    }),
  };
}
