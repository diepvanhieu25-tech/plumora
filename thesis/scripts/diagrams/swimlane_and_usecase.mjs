import {
  actionBox,
  actorGlyph,
  arrowLine,
  centeredLines,
  decisionDiamond,
  elbowArrow,
  endNode,
  esc,
  startNode,
  svgShell,
  useCaseOval,
} from './svg_helpers.mjs';

export function buildSwimlaneSvg() {
  const width = 1280;
  const height = 840;
  const lanes = [
    { name: 'Học viên (Learner)', x: 24, w: 300, hdr: '#0F766E', bg: '#F0FDF9' },
    { name: 'Chuyên gia Nội dung (Expert)', x: 324, w: 300, hdr: '#1F4E79', bg: '#F5F9FF' },
    { name: 'Quản trị viên (Admin)', x: 624, w: 300, hdr: '#7C2D12', bg: '#FFFBF5' },
    { name: 'Hệ thống Plumora (RL · Sandbox · Outbox)', x: 924, w: 332, hdr: '#334155', bg: '#F8FAFC' },
  ];

  let out = '';
  for (const l of lanes) {
    out += `
      <rect x="${l.x}" y="54" width="${l.w}" height="760" fill="${l.bg}" stroke="#CBD5E1" stroke-width="1.2"/>
      <rect x="${l.x}" y="54" width="${l.w}" height="40" fill="${l.hdr}"/>
      ${centeredLines(l.x + l.w / 2, 74, [l.name], { size: 12, weight: 700, color: '#FFFFFF' })}
    `;
  }

  // Expert lane
  out += actionBox(474, 150, 236, 54, 'Biên soạn DAG 5 cụm, Playbook, SVG DSL, Rubric & Lab (2-Space CMS)', { fill: '#FFFFFF', stroke: '#1F4E79' });
  out += actionBox(474, 240, 236, 52, 'Chạy Readiness Gate (422) & Xuất bản phiên bản mới', { fill: '#FFFFFF', stroke: '#1F4E79' });
  out += arrowLine(474, 177, 474, 214);

  // System publishes KG Epoch
  out += actionBox(1090, 240, 270, 54, 'Ghi content_svc, phát Outbox & cập nhật Redis KG Epoch', { fill: '#FFFFFF', stroke: '#334155' });
  out += arrowLine(592, 240, 955, 240, 'Publish');

  // Learner lane
  out += startNode(174, 125);
  out += actionBox(174, 185, 236, 50, 'Đăng ký / OAuth, Discovery & chọn Active Goal', { fill: '#FFFFFF', stroke: '#0F766E' });
  out += actionBox(174, 270, 236, 52, 'Làm Adaptive Placement (trần <= 50%, bật placement_cleared)', { fill: '#FFFFFF', stroke: '#0F766E' });
  out += arrowLine(174, 136, 174, 160);
  out += arrowLine(174, 210, 174, 244);

  // RL Recommendation
  out += actionBox(1090, 345, 270, 58, 'Suy luận Zero-Torch GNN-PPO v6.1 + Guardrail (Plumi đề xuất)', { fill: '#EFF6FF', stroke: '#1F4E79' });
  out += arrowLine(292, 270, 955, 338, 'State 14-dim');

  // Learner Playbook + 5-Depth
  out += actionBox(174, 385, 236, 54, 'Học Playbook 5 khối + SVG Canvas & Quick Check (>= 80%)', { fill: '#FFFFFF', stroke: '#0F766E' });
  out += arrowLine(955, 355, 292, 382, '(concept, mode)');
  out += actionBox(174, 480, 236, 56, 'Đào sâu 5 tầng (MCQ T1-2; Rubric 3 lượt + Socratic T3-5)', { fill: '#FFFFFF', stroke: '#0F766E' });
  out += arrowLine(174, 412, 174, 452);

  // Tier 5 gate
  out += decisionDiamond(174, 575, 190, 62, 'depth >= 0.75 & Tier 5?');
  out += arrowLine(174, 508, 174, 544);
  out += elbowArrow([[79, 575], [40, 575], [40, 480], [56, 480]], 'Chưa đạt / Remediation', { lx: 90, ly: 528, stroke: '#B45309' });

  // Lab
  out += actionBox(174, 675, 236, 56, 'Mở Engineering Lab (Code Fix / PR Review / Incident Triage)', { fill: '#ECFDF5', stroke: '#0F766E' });
  out += arrowLine(174, 606, 174, 647, 'Đạt');

  // Sandbox & Grader
  out += actionBox(1090, 560, 270, 56, 'Chấm Sandbox cô lập (<=3s, no-net) / LLM + Fallback Rubric', { fill: '#FFFFFF', stroke: '#334155' });
  out += arrowLine(292, 665, 955, 570, 'Submit UUID');
  out += actionBox(1090, 665, 270, 58, 'ACID UoW -> Outbox -> Redis Streams -> RL Experience Buffer', { fill: '#FFFBEB', stroke: '#B45309' });
  out += arrowLine(1090, 588, 1090, 636);

  // Ebbinghaus & Cohort/Admin
  out += actionBox(174, 770, 236, 50, 'Đạt 1.00 Mastery & Ôn tập Ebbinghaus R(t)', { fill: '#FFFFFF', stroke: '#0F766E' });
  out += arrowLine(955, 680, 292, 765, 'Mastery + R(t)');

  out += actionBox(474, 665, 236, 54, 'Theo dõi Cohort 30d & Failure Hotspots', { fill: '#FFFFFF', stroke: '#1F4E79' });
  out += arrowLine(955, 665, 592, 665, 'Analytics');

  // Admin lane
  out += actionBox(774, 460, 236, 56, 'Chạy 5/5 Sanity Checks & What-If Simulator', { fill: '#FFFFFF', stroke: '#7C2D12' });
  out += actionBox(774, 560, 236, 58, 'Safe Micro-batch Online RL (KL<=0.02) & Safety Gate', { fill: '#FFFFFF', stroke: '#7C2D12' });
  out += actionBox(774, 665, 236, 54, 'Activate Model / 1-Click Rollback / Ghost-JWT RBAC', { fill: '#FFFFFF', stroke: '#7C2D12' });
  out += actionBox(774, 765, 236, 50, 'Xuất dữ liệu Pilot Study (CSV/JSON CWE-1236)', { fill: '#FFFFFF', stroke: '#7C2D12' });

  out += arrowLine(1010, 374, 892, 460, 'Inspect');
  out += arrowLine(774, 488, 774, 531);
  out += arrowLine(955, 650, 892, 575, 'Buffer');
  out += arrowLine(774, 589, 774, 638);
  out += arrowLine(774, 692, 774, 740);

  out += endNode(1090, 770);
  out += arrowLine(292, 770, 1077, 770, 'Hoàn tất chu trình');

  return svgShell(width, height, 'Hình 2.1: Sơ đồ Quy trình Nghiệp vụ Tổng quát (Swimlane Diagram)', out);
}

export function buildUseCaseSvg() {
  const width = 1280;
  const height = 880;
  let out = '';

  // System Boundary
  out += `
    <rect x="230" y="58" width="820" height="796" rx="14" fill="#F8FAFC" stroke="#1F4E79" stroke-width="2"/>
    <text x="640" y="84" text-anchor="middle" font-size="14" font-weight="700" fill="#1F4E79">&lt;&lt;System&gt;&gt; Nền tảng Học tập &amp; Khuyến nghị Plumora (v11.3)</text>
  `;

  // Actors left
  out += actorGlyph(105, 165, 'Khách (Guest)', '#475569');
  out += actorGlyph(105, 455, 'Học viên (Learner)', '#0F766E');

  // Actors right
  out += actorGlyph(1170, 225, 'Chuyên gia (Expert)', '#1F4E79');
  out += actorGlyph(1170, 505, 'Quản trị viên (Admin)', '#7C2D12');
  out += actorGlyph(1170, 745, 'Hệ thống ngoài (OAuth / LLM)', '#475569');

  const ucs = [
    // Auth & Discovery
    { id: 'uc0', x: 430, y: 145, rx: 145, ry: 28, t: 'Xem Public Showcase & Giáo trình', fill: '#F1F5F9', stroke: '#475569' },
    { id: 'uc1', x: 430, y: 225, rx: 145, ry: 30, t: 'UC-01: Đăng ký / Đăng nhập & OAuth', fill: '#ECFDF5', stroke: '#0F766E' },
    { id: 'uc2', x: 430, y: 315, rx: 145, ry: 32, t: 'UC-02: Onboarding Discovery & Placement <= 50%', fill: '#ECFDF5', stroke: '#0F766E' },
    { id: 'uc3', x: 430, y: 410, rx: 145, ry: 32, t: 'UC-03: Học Playbook SVG & Quick Check >= 80%', fill: '#ECFDF5', stroke: '#0F766E' },
    { id: 'uc4', x: 430, y: 505, rx: 145, ry: 34, t: 'UC-04: Đào sâu 5 Tầng (Rubric 3 lượt + Socratic)', fill: '#ECFDF5', stroke: '#0F766E' },
    { id: 'uc5', x: 430, y: 605, rx: 145, ry: 34, t: 'UC-05: Engineering Lab (Code Fix / PR / Incident)', fill: '#ECFDF5', stroke: '#0F766E' },
    { id: 'uc6', x: 430, y: 705, rx: 145, ry: 34, t: 'UC-06: Gợi ý GNN-PPO (Plumi) & Ôn tập Ebbinghaus', fill: '#ECFDF5', stroke: '#0F766E' },
    { id: 'uc6b', x: 430, y: 795, rx: 145, ry: 28, t: 'Chuyển đổi Mục tiêu (Fit Advisor) & Snooze 24h', fill: '#F0FDF9', stroke: '#0F766E' },

    // Back-Office
    { id: 'uc7a', x: 840, y: 185, rx: 155, ry: 32, t: 'UC-07a: Biên soạn 2-Space CMS (DAG, SVG, Rubric, Lab)', fill: '#EFF6FF', stroke: '#1F4E79' },
    { id: 'uc7b', x: 840, y: 275, rx: 155, ry: 30, t: 'Live Rubric Dry-Run & Kiểm duyệt Readiness Gate', fill: '#EFF6FF', stroke: '#1F4E79' },
    { id: 'uc7c', x: 840, y: 365, rx: 155, ry: 30, t: 'Phân tích Cohort 30d & Thông báo Back-Office', fill: '#EFF6FF', stroke: '#1F4E79' },
    { id: 'uc7d', x: 840, y: 475, rx: 155, ry: 32, t: 'UC-07b: Giám sát AI Center, 5/5 Sanity & What-If', fill: '#FFF7ED', stroke: '#7C2D12' },
    { id: 'uc7e', x: 840, y: 570, rx: 155, ry: 32, t: 'Safe Online RL (KL<=0.02), Activate & 1-Click Rollback', fill: '#FFF7ED', stroke: '#7C2D12' },
    { id: 'uc7f', x: 840, y: 665, rx: 155, ry: 30, t: 'Quản lý Users RBAC (Ghost-JWT) & Xuất Pilot Study', fill: '#FFF7ED', stroke: '#7C2D12' },
  ];

  const byId = Object.fromEntries(ucs.map((u) => [u.id, u]));

  // Actor associations
  const assoc = [
    [135, 165, byId.uc0.x - byId.uc0.rx, byId.uc0.y],
    [135, 175, byId.uc1.x - byId.uc1.rx, byId.uc1.y],
    [135, 430, byId.uc1.x - byId.uc1.rx, byId.uc1.y + 8],
    [135, 440, byId.uc2.x - byId.uc2.rx, byId.uc2.y],
    [135, 450, byId.uc3.x - byId.uc3.rx, byId.uc3.y],
    [135, 460, byId.uc4.x - byId.uc4.rx, byId.uc4.y],
    [135, 470, byId.uc5.x - byId.uc5.rx, byId.uc5.y],
    [135, 480, byId.uc6.x - byId.uc6.rx, byId.uc6.y],
    // Expert
    [1140, 220, byId.uc7a.x + byId.uc7a.rx, byId.uc7a.y],
    [1140, 230, byId.uc7b.x + byId.uc7b.rx, byId.uc7b.y],
    [1140, 240, byId.uc7c.x + byId.uc7c.rx, byId.uc7c.y],
    // Admin inherits Expert ops + Admin AI/RBAC
    [1140, 495, byId.uc7d.x + byId.uc7d.rx, byId.uc7d.y],
    [1140, 505, byId.uc7e.x + byId.uc7e.rx, byId.uc7e.y],
    [1140, 515, byId.uc7f.x + byId.uc7f.rx, byId.uc7f.y],
    [1140, 480, byId.uc7c.x + byId.uc7c.rx, byId.uc7c.y + 10],
    // External systems
    [1140, 735, byId.uc1.x + byId.uc1.rx, byId.uc1.y + 10],
    [1140, 745, byId.uc4.x + byId.uc4.rx, byId.uc4.y + 10],
    [1140, 755, byId.uc7a.x + byId.uc7a.rx, byId.uc7a.y + 15],
  ];
  for (const [x1, y1, x2, y2] of assoc) {
    out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#64748B" stroke-width="1.3"/>`;
  }

  // Admin --|> Expert inheritance arrow
  out += `<line x1="1170" y1="465" x2="1170" y2="292" stroke="#1F4E79" stroke-width="1.6" marker-end="url(#inherit)"/>`;

  // Include / Extend dashed lines
  out += arrowLine(byId.uc6.x, byId.uc6.y + 34, byId.uc6b.x, byId.uc6b.y - 28, '<<extend>>', { dashed: true, stroke: '#0F766E' });
  out += arrowLine(byId.uc7a.x, byId.uc7a.y + 32, byId.uc7b.x, byId.uc7b.y - 30, '<<include>>', { dashed: true, stroke: '#1F4E79' });
  out += arrowLine(byId.uc7d.x, byId.uc7d.y + 32, byId.uc7e.x, byId.uc7e.y - 32, '<<include>>', { dashed: true, stroke: '#7C2D12' });

  for (const u of ucs) {
    out += useCaseOval(u.x, u.y, u.rx, u.ry, u.t, u.fill, u.stroke);
  }

  return svgShell(width, height, 'Hình 2.2: Sơ đồ Use Case Tổng quát Hệ thống Plumora', out);
}
