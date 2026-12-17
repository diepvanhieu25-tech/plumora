import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/diepvanhieu/workspace/plumora/frontend/package.json');
const { chromium } = require('playwright');

const CATALOG_PATH = '/home/diepvanhieu/workspace/plumora/thesis/assets/pg_live_catalog.json';
const OUT_PNG = '/home/diepvanhieu/workspace/plumora/thesis/assets/diagrams/fig_3_01_pg16_implementation.png';

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function findChromiumExecutable() {
  const home = process.env.HOME || '/home/diepvanhieu';
  const cacheDir = path.join(home, '.cache', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return undefined;
  for (const d of fs.readdirSync(cacheDir).sort().reverse()) {
    if (d.startsWith('chromium-')) {
      const candidate = path.join(cacheDir, d, 'chrome-linux64', 'chrome');
      if (fs.existsSync(candidate)) return candidate;
    }
    if (d.startsWith('chromium_headless_shell-')) {
      const candidate = path.join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

function badgesForTable(t) {
  const badges = [];
  const types = new Set(t.constraints.map((c) => c.type));
  if (types.has('p')) badges.push({ code: 'PK', bg: '#FEF3C7', bd: '#D97706', fg: '#B45309' });
  if (types.has('f')) badges.push({ code: 'FK', bg: '#DBEAFE', bd: '#1D4ED8', fg: '#1E40AF' });
  if (types.has('c')) badges.push({ code: 'CHECK', bg: '#FCE7F3', bd: '#DB2777', fg: '#9D174D' });
  for (const pi of t.partial_indexes || []) {
    if (pi.def.toUpperCase().includes('CREATE UNIQUE INDEX')) {
      badges.push({ code: 'Partial UQ', bg: '#EDE9FE', bd: '#6D28D9', fg: '#5B21B6' });
    } else {
      badges.push({ code: 'Partial IX', bg: '#E0F2FE', bd: '#0284C7', fg: '#0369A1' });
    }
  }
  if (t.table === 'outbox_events') badges.push({ code: 'Outbox', bg: '#ECFDF5', bd: '#059669', fg: '#047857' });
  if (t.table === 'consumed_events') badges.push({ code: 'Idempotent', bg: '#F0FDFA', bd: '#0F766E', fg: '#0F766E' });
  return badges;
}

function noteForTable(t) {
  if (t.schema === 'auth_svc') {
    if (t.table === 'users') return 'email_lower Partial Unique; Argon2id + RBAC';
    if (t.table === 'user_oauth_identities') return 'FK -> users(id) CASCADE; UQ(provider, uid)';
    if (t.table === 'email_verification_tokens') return 'FK -> users(id) CASCADE; UQ(token_hash)';
    if (t.table === 'alembic_version') return 'Phiên bản migration Alembic mới nhất';
    if (t.table === 'schema_migrations') return 'Lịch sử 17 bước nâng cấp (0001..0007)';
    if (t.table === 'service_marker') return 'Đánh dấu sở hữu schema cho kiểm thử biên quyền';
  }
  if (t.schema === 'content_svc') {
    if (t.table === 'domains') return '5 lĩnh vực SE (backend, frontend, devops, data, qa)';
    if (t.table === 'se_goal_blueprints') return '6 khuôn mẫu mục tiêu (bao gồm se_adaptive)';
    if (t.table === 'domain_concept_map') return 'FK -> domains; 33 khái niệm lõi / 47 ánh xạ';
    if (t.table === 'depth_questions') return 'CHECK tier 1..5; 110 MCQ + 165 tự luận Rubric';
    if (t.table === 'grading_rubrics') return 'FK 1:1 -> depth_questions(id) CASCADE';
    if (t.table === 'code_challenges') return 'Partial UQ(is_active): 33 Lab hoạt động + 2 lưu trữ';
    if (t.table === 'outbox_events') return 'Partial IX(published_at IS NULL) đồng bộ KG Epoch';
    if (t.table === 'service_marker') return 'Đánh dấu sở hữu schema content_svc';
  }
  if (t.schema === 'assess_svc') {
    if (t.table === 'learner_discovery_profiles') return 'Hồ sơ khảo sát định hướng đầu vào (1:1)';
    if (t.table === 'user_learning_paths') return 'Partial UQ: mỗi học viên tối đa 1 lộ trình active';
    if (t.table === 'user_node_competency') return 'CHECK depth [0,1] & tier 0..5; tham số Ebbinghaus S';
    if (t.table === 'assessment_sessions') return 'Phiên xếp lớp & đào sâu 5 tầng';
    if (t.table === 'attempt_records') return 'UQ(user_id, submission_id) chống gửi trùng';
    if (t.table === 'user_notifications') return 'Nhắc ôn Ebbinghaus, Remediation & thông báo Lab';
    if (t.table === 'outbox_events') return 'Partial IX(published_at IS NULL) phát sự kiện RL';
    if (t.table === 'consumed_events') return 'Chống xử lý trùng sự kiện Domain/KG từ Redis Streams';
    if (t.table === 'service_marker') return 'Đánh dấu sở hữu schema assess_svc';
  }
  if (t.schema === 'rec_ai_svc') {
    if (t.table === 'model_registry') return 'Partial UQ: duy nhất 1 mô hình is_active = true';
    if (t.table === 'online_eval_runs') return 'FK -> model_registry(id) CASCADE; kiểm định 200 kịch bản';
    if (t.table === 'recommendation_logs') return 'Nhật ký gợi ý, behavior_prob & trạng thái đối soát';
    if (t.table === 'rl_experience_buffer') return 'UQ(event_id); mẫu 14 chiều phục vụ Online RL';
    if (t.table === 'llm_usage_logs') return 'Nhật ký gọi SharedLlmGatewayAdapter (0 = chưa kích hoạt LLM)';
    if (t.table === 'backoffice_notifications') return 'Cảnh báo vận hành Back-Office (CQRS/Outbox)';
    if (t.table === 'consumed_events') return '178 sự kiện đã xử lý đúng 1 lần từ Redis Streams';
    if (t.table === 'service_marker') return 'Đánh dấu sở hữu schema rec_ai_svc';
  }
  return '';
}

function buildSvg(catalog) {
  const W = 2240;
  const H = 1400;

  const SCHEMA_CARDS = [
    {
      schema: 'auth_svc',
      role: 'auth_svc_user',
      title: 'SCHEMA: auth_svc  •  Định danh, Xác thực & Phân quyền (6 bảng: 3 nghiệp vụ + 3 hạ tầng)',
      color: '#1E3A5F',
      fill: '#F8FAFC',
      x: 28,
      y: 78,
      w: 1068,
      h: 564,
    },
    {
      schema: 'content_svc',
      role: 'content_svc_user',
      title: 'SCHEMA: content_svc  •  Đồ thị Tri thức SE, Học liệu & Lab (8 bảng: 6 nghiệp vụ + 2 hạ tầng)',
      color: '#1D4ED8',
      fill: '#F7FAFF',
      x: 1144,
      y: 78,
      w: 1068,
      h: 564,
    },
    {
      schema: 'assess_svc',
      role: 'assess_svc_user',
      title: 'SCHEMA: assess_svc  •  Tiến độ, Đánh giá & Đường cong quên (9 bảng: 6 nghiệp vụ + 3 hạ tầng)',
      color: '#0F766E',
      fill: '#F5FBFA',
      x: 28,
      y: 700,
      w: 1068,
      h: 606,
    },
    {
      schema: 'rec_ai_svc',
      role: 'rec_ai_svc_user',
      title: 'SCHEMA: rec_ai_svc  •  Mô hình GNN-PPO, Online RL & Giám sát (8 bảng: 6 nghiệp vụ + 2 hạ tầng)',
      color: '#4F46E5',
      fill: '#F9F8FF',
      x: 1144,
      y: 700,
      w: 1068,
      h: 606,
    },
  ];

  const bySchema = {};
  for (const t of catalog.tables) {
    (bySchema[t.schema] ||= []).push(t);
  }

  const ORDER = {
    auth_svc: ['users', 'user_oauth_identities', 'email_verification_tokens', 'alembic_version', 'schema_migrations', 'service_marker'],
    content_svc: ['domains', 'se_goal_blueprints', 'domain_concept_map', 'depth_questions', 'grading_rubrics', 'code_challenges', 'outbox_events', 'service_marker'],
    assess_svc: ['learner_discovery_profiles', 'user_learning_paths', 'user_node_competency', 'assessment_sessions', 'attempt_records', 'user_notifications', 'outbox_events', 'consumed_events', 'service_marker'],
    rec_ai_svc: ['model_registry', 'online_eval_runs', 'recommendation_logs', 'rl_experience_buffer', 'llm_usage_logs', 'backoffice_notifications', 'consumed_events', 'service_marker'],
  };

  const parts = [];
  parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF"/>`);

  // Top Banner
  parts.push(`
    <rect x="28" y="16" width="${W - 56}" height="46" rx="8" fill="#EEF2F7" stroke="#1E3A5F" stroke-width="1.6"/>
    <text x="${W / 2}" y="44" text-anchor="middle" font-size="16" font-weight="700" fill="#0F172A">CẤU TRÚC TRIỂN KHAI CƠ SỞ DỮ LIỆU POSTGRESQL 16 (4 SCHEMA ĐỘC LẬP — 31 BẢNG THỰC TẾ)</text>
  `);

  // Center isolation divider & Redis Streams badge
  parts.push(`
    <line x1="${W / 2}" y1="78" x2="${W / 2}" y2="1306" stroke="#CBD5E1" stroke-width="1.5" stroke-dasharray="6 5"/>
    <line x1="28" y1="671" x2="${W - 28}" y2="671" stroke="#CBD5E1" stroke-width="1.5" stroke-dasharray="6 5"/>
    <rect x="${W / 2 - 210}" y="654" width="420" height="34" rx="17" fill="#FFFFFF" stroke="#0F766E" stroke-width="1.5"/>
    <text x="${W / 2}" y="675" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F766E">Đồng bộ liên schema qua Outbox + Redis Streams (Không FK chéo)</text>
  `);

  for (const sc of SCHEMA_CARDS) {
    const list = ORDER[sc.schema].map((name) => bySchema[sc.schema].find((x) => x.table === name));
    const biz = list.filter((x) => x.kind === 'business');
    const inf = list.filter((x) => x.kind === 'infra');

    parts.push(`
      <rect x="${sc.x}" y="${sc.y}" width="${sc.w}" height="${sc.h}" rx="10" fill="${sc.fill}" stroke="${sc.color}" stroke-width="1.7"/>
      <rect x="${sc.x}" y="${sc.y}" width="${sc.w}" height="36" rx="10" fill="${sc.color}"/>
      <rect x="${sc.x}" y="${sc.y + 20}" width="${sc.w}" height="16" fill="${sc.color}"/>
      <text x="${sc.x + 16}" y="${sc.y + 23}" font-size="12.5" font-weight="700" fill="#FFFFFF">${escXml(sc.title)}</text>
      <rect x="${sc.x + sc.w - 178}" y="${sc.y + 7}" width="164" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.16" stroke="#FFFFFF" stroke-opacity="0.35"/>
      <text x="${sc.x + sc.w - 96}" y="${sc.y + 21.5}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#FFFFFF">Role: ${escXml(sc.role)}</text>
    `);

    const innerX = sc.x + 16;
    const innerW = sc.w - 32;
    let cy = sc.y + 48;

    const renderGroup = (label, rows, accentBg) => {
      parts.push(`
        <rect x="${innerX}" y="${cy}" width="${innerW}" height="24" rx="4" fill="${accentBg}"/>
        <text x="${innerX + 10}" y="${cy + 16}" font-size="10.8" font-weight="700" fill="${sc.color}">${escXml(label)}</text>
        <text x="${innerX + 305}" y="${cy + 16}" font-size="10" font-weight="700" fill="#475569">Số cột</text>
        <text x="${innerX + 382}" y="${cy + 16}" font-size="10" font-weight="700" fill="#475569">Bản ghi</text>
        <text x="${innerX + 465}" y="${cy + 16}" font-size="10" font-weight="700" fill="#475569">Ràng buộc &amp; Đặc tả vận hành thực tế</text>
      `);
      cy += 26;

      const rowH = 38;
      rows.forEach((t, idx) => {
        const ry = cy + idx * rowH;
        const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        parts.push(`
          <rect x="${innerX}" y="${ry}" width="${innerW}" height="${rowH - 3}" rx="5" fill="${rowBg}" stroke="#E2E8F0" stroke-width="1"/>
          <text x="${innerX + 12}" y="${ry + 22}" font-size="11.5" font-weight="700" fill="#0F172A">${escXml(t.table)}</text>
          <text x="${innerX + 322}" y="${ry + 22}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">${t.columns}</text>
          <text x="${innerX + 402}" y="${ry + 22}" text-anchor="middle" font-size="11" font-weight="700" fill="${sc.color}">${t.rows}</text>
        `);

        // Badges
        let bx = innerX + 465;
        const badges = badgesForTable(t);
        for (const b of badges) {
          const bw = b.code.length * 6.5 + 14;
          parts.push(`
            <rect x="${bx}" y="${ry + 9.5}" width="${bw}" height="17" rx="3.5" fill="${b.bg}" stroke="${b.bd}" stroke-width="0.9"/>
            <text x="${bx + bw / 2}" y="${ry + 21}" text-anchor="middle" font-size="8.8" font-weight="700" fill="${b.fg}">${escXml(b.code)}</text>
          `);
          bx += bw + 6;
        }
        parts.push(`
          <text x="${bx + 4}" y="${ry + 21.5}" font-size="10.2" fill="#475569">${escXml(noteForTable(t))}</text>
        `);
      });
      cy += rows.length * rowH + 10;
    };

    renderGroup(`Bảng nghiệp vụ cốt lõi (${biz.length} bảng)`, biz, '#E2E8F0');
    renderGroup(`Bảng hạ tầng & đồng bộ Outbox (${inf.length} bảng)`, inf, '#EEF2F7');
  }

  // Bottom Legend Bar
  parts.push(`
    <rect x="28" y="1328" width="${W - 56}" height="52" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.3"/>
    <text x="50" y="1359" font-size="11.5" font-weight="700" fill="#0F172A">CHÚ GIẢI KÝ HIỆU:</text>

    <rect x="205" y="1346" width="32" height="17" rx="3.5" fill="#FEF3C7" stroke="#D97706" stroke-width="0.9"/>
    <text x="221" y="1358" text-anchor="middle" font-size="9" font-weight="700" fill="#B45309">PK</text>
    <text x="246" y="1359" font-size="11" fill="#334155">Khóa chính</text>

    <rect x="355" y="1346" width="32" height="17" rx="3.5" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="0.9"/>
    <text x="371" y="1358" text-anchor="middle" font-size="9" font-weight="700" fill="#1E40AF">FK</text>
    <text x="396" y="1359" font-size="11" fill="#334155">Khóa ngoại vật lý nội-schema (5 ràng buộc)</text>

    <rect x="690" y="1346" width="76" height="17" rx="3.5" fill="#EDE9FE" stroke="#6D28D9" stroke-width="0.9"/>
    <text x="728" y="1358" text-anchor="middle" font-size="9" font-weight="700" fill="#5B21B6">Partial UQ</text>
    <text x="774" y="1359" font-size="11" fill="#334155">Chỉ mục duy nhất có điều kiện (4 ràng buộc)</text>

    <rect x="1080" y="1346" width="54" height="17" rx="3.5" fill="#ECFDF5" stroke="#059669" stroke-width="0.9"/>
    <text x="1107" y="1358" text-anchor="middle" font-size="9" font-weight="700" fill="#047857">Outbox</text>
    <text x="1142" y="1359" font-size="11" fill="#334155">Hàng đợi xuất bản sự kiện (2 bảng)</text>

    <rect x="1405" y="1346" width="76" height="17" rx="3.5" fill="#F0FDFA" stroke="#0F766E" stroke-width="0.9"/>
    <text x="1443" y="1358" text-anchor="middle" font-size="9" font-weight="700" fill="#0F766E">Idempotent</text>
    <text x="1489" y="1359" font-size="11" fill="#334155">Chống xử lý trùng sự kiện (2 bảng)</text>

    <rect x="1765" y="1346" width="54" height="17" rx="3.5" fill="#FCE7F3" stroke="#DB2777" stroke-width="0.9"/>
    <text x="1792" y="1358" text-anchor="middle" font-size="9" font-weight="700" fill="#9D174D">CHECK</text>
    <text x="1827" y="1359" font-size="11" fill="#334155">Ràng buộc miền giá trị</text>
  `);

  return {
    width: W,
    height: H,
    svg: `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'DejaVu Sans', Arial, sans-serif">\n${parts.join('\n')}\n</svg>`,
  };
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf-8'));
  const { width, height, svg } = buildSvg(catalog);
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    await page.setContent(
      `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#fff;overflow:hidden;">${svg}</body></html>`,
      { waitUntil: 'load' },
    );
    fs.mkdirSync(path.dirname(OUT_PNG), { recursive: true });
    await page.screenshot({ path: OUT_PNG, type: 'png' });
    await page.close();
    console.log('Rendered Fig 3.1:', OUT_PNG, `${width}x${height}@2x`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
