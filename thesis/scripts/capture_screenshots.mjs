#!/usr/bin/env node
/**
 * Capture 12 curated real screenshots of Plumora running on Docker
 * (http://localhost:3000 -> API Gateway :8000) for Chapter 3 (Hình 3.7–3.18),
 * plus collect runtime audit findings (console errors, HTTP >=400, overflow).
 */

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const OUT_DIR = path.resolve(__dirname, '../assets/screenshots');
const AUDIT_OUT = path.resolve(__dirname, '../scratch/ch5_live_audit_findings.json');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(AUDIT_OUT), { recursive: true });

function resolvePlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PACKAGE_PATH,
    path.join(ROOT, 'frontend/node_modules/playwright'),
    'playwright',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      const m = require(c);
      if (m.chromium) return m.chromium;
    } catch {}
  }
  throw new Error('Playwright chromium could not be resolved.');
}

function resolveChromiumExe() {
  const msCache = path.join(os.homedir(), '.cache/ms-playwright');
  if (fs.existsSync(msCache)) {
    for (const dir of fs.readdirSync(msCache).sort().reverse()) {
      if (dir.startsWith('chromium_headless_shell-')) {
        const p = path.join(msCache, dir, 'chrome-headless-shell-linux64/chrome-headless-shell');
        if (fs.existsSync(p)) return p;
      }
      if (dir.startsWith('chromium-')) {
        for (const rel of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
          const p = path.join(msCache, dir, rel);
          if (fs.existsSync(p)) return p;
        }
      }
    }
  }
  return undefined;
}

function loadAnswerBank() {
  const mc = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend/app/seed/playbook_micro_checks.json'), 'utf-8'));
  const dq = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend/app/seed/depth_questions_and_rubrics.json'), 'utf-8'));
  const v5 = JSON.parse(fs.readFileSync(path.join(ROOT, 'backend/app/seed/v5_se_questions_and_labs.json'), 'utf-8'));
  const qMap = {};
  for (const q of [...(dq.questions || []), ...(v5.questions || [])]) {
    qMap[q.id] = q;
  }
  return { microBySlug: mc.micro_checks_by_slug || {}, qMap };
}

function attachAuditors(page, screenTagRef, findings) {
  page.on('pageerror', (e) => {
    findings.pageErrors.push({ screen: screenTagRef.current, message: e.message });
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      findings.consoleErrors.push({ screen: screenTagRef.current, text: msg.text() });
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      findings.httpErrors.push({
        screen: screenTagRef.current,
        status: res.status(),
        url: res.url(),
      });
    }
  });
}

async function checkOverflow(page, label, findings) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  findings.overflowChecks.push({ label, ...metrics, overflow: metrics.scrollWidth > metrics.clientWidth });
}

async function completePlaybookViaApi(page, domainSlug, conceptSlug, bank) {
  const checks = bank.microBySlug[conceptSlug] || [];
  const qcAnswers = checks.map((c) => ({ question_id: c.id, selected_option: c.correct_key }));
  await page.evaluate(async ({ domainSlug, conceptSlug, qcAnswers }) => {
    const r = await fetch(`/api/v2/domains/${domainSlug}/concepts/${conceptSlug}/playbook/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        submission_id: crypto.randomUUID(),
        self_check_passed: true,
        quick_check_answers: qcAnswers,
      }),
    });
    if (!r.ok) throw new Error(`Playbook complete failed for ${conceptSlug}: ${r.status}`);
  }, { domainSlug, conceptSlug, qcAnswers });
}

async function startDepthProbeAndAdvance(page, domainSlug, conceptSlug, bank, stopAtTier = 99) {
  const startRes = await page.evaluate(async ({ domainSlug, conceptSlug }) => {
    const r = await fetch('/api/v2/assessments/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain_slug: domainSlug, concept_slug: conceptSlug, session_mode: 'depth_probe' }),
    });
    if (!r.ok) throw new Error(`Start depth_probe failed for ${conceptSlug}: ${r.status}`);
    return r.json();
  }, { domainSlug, conceptSlug });

  let curQ = startRes.step_item;
  let sessionStatus = startRes.session_status || 'active';
  let steps = 0;
  while (curQ && sessionStatus !== 'completed' && steps < 10) {
    if (curQ.depth_tier >= stopAtTier) {
      break;
    }
    steps += 1;
    const seedQ = bank.qMap[curQ.question_id];
    const isMcq = Boolean(curQ.options && Object.keys(curQ.options).length > 0);
    const payload = isMcq
      ? {
          submission_id: crypto.randomUUID(),
          question_id: curQ.question_id,
          selected_option: seedQ?.correct_option_key || 'A',
          latency_ms: 1100,
        }
      : {
          submission_id: crypto.randomUUID(),
          question_id: curQ.question_id,
          written_explanation: `${seedQ?.rubric?.reference_explanation || ''} ${(seedQ?.rubric?.criteria || []).flatMap((c) => c.keywords || []).join(' ')} Trình bày đầy đủ cơ chế, rủi ro và phương án xử lý.`.trim(),
          latency_ms: 1900,
        };
    const subRes = await page.evaluate(async ({ sessionId, payload }) => {
      const r = await fetch(`/api/v2/assessments/${sessionId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error(`Submit failed: ${r.status}`);
      return r.json();
    }, { sessionId: startRes.session_id, payload });
    sessionStatus = subRes.session_status;
    curQ = subRes.next_step_item;
  }
  return { sessionId: startRes.session_id, curQ, sessionStatus };
}

async function finishDepthProbeSession(page, sessionId, startCurQ, bank) {
  let curQ = startCurQ;
  let sessionStatus = 'active';
  let steps = 0;
  while (curQ && sessionStatus !== 'completed' && steps < 10) {
    steps += 1;
    const seedQ = bank.qMap[curQ.question_id];
    const isMcq = Boolean(curQ.options && Object.keys(curQ.options).length > 0);
    const payload = isMcq
      ? {
          submission_id: crypto.randomUUID(),
          question_id: curQ.question_id,
          selected_option: seedQ?.correct_option_key || 'A',
          latency_ms: 1100,
        }
      : {
          submission_id: crypto.randomUUID(),
          question_id: curQ.question_id,
          written_explanation: `${seedQ?.rubric?.reference_explanation || ''} ${(seedQ?.rubric?.criteria || []).flatMap((c) => c.keywords || []).join(' ')} Trình bày đầy đủ cơ chế, rủi ro và phương án xử lý.`.trim(),
          latency_ms: 1900,
        };
    const subRes = await page.evaluate(async ({ sessionId, payload }) => {
      const r = await fetch(`/api/v2/assessments/${sessionId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error(`Finish submit failed: ${r.status}`);
      return r.json();
    }, { sessionId, payload });
    sessionStatus = subRes.session_status;
    curQ = subRes.next_step_item;
  }
}

async function snap(page, filename, waitMs = 900, findings = null) {
  await page.waitForTimeout(waitMs);
  if (findings) await checkOverflow(page, filename, findings);
  const fullPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: fullPath, fullPage: false });
  console.log(`Captured ${filename}`);
}

async function composeDualAuthFigure(browser, learnerB64, boB64, outPath) {
  const W = 1640;
  const H = 680;
  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"/></head>
<body style="margin:0;padding:24px;background:#F1F5F9;font-family:'DejaVu Sans',Arial,sans-serif;box-sizing:border-box;">
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:22px;height:100%;">
    <div style="background:#FFFFFF;border:1.5px solid #CBD5E1;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
      <div style="background:#14532D;color:#FFFFFF;padding:10px 16px;font-size:13px;font-weight:700;display:flex;justify-content:space-between;">
        <span>1. Cổng Học viên (/login)</span>
        <span style="font-weight:500;opacity:0.9;">Tài khoản thường &amp; OAuth Google/GitHub</span>
      </div>
      <img src="data:image/png;base64,${learnerB64}" style="display:block;width:100%;height:auto;"/>
    </div>
    <div style="background:#FFFFFF;border:1.5px solid #CBD5E1;border-radius:12px;overflow:hidden;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
      <div style="background:#1E3A5F;color:#FFFFFF;padding:10px 16px;font-size:13px;font-weight:700;display:flex;justify-content:space-between;">
        <span>2. Cổng Quản trị &amp; Chuyên gia (/backoffice/login)</span>
        <span style="font-weight:500;opacity:0.9;">Tài khoản nội bộ RBAC (Expert / Admin)</span>
      </div>
      <img src="data:image/png;base64,${boB64}" style="display:block;width:100%;height:auto;"/>
    </div>
  </div>
</body>
</html>`;
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: outPath, fullPage: false });
  await page.close();
  console.log(`Captured ${path.basename(outPath)} (${W}x${H}@2x composite)`);
}

async function main() {
  const base = process.env.PLUMORA_FRONTEND_URL || 'http://localhost:3000';
  const bank = loadAnswerBank();
  const chromium = resolvePlaywright();
  const executablePath = resolveChromiumExe();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  const findings = {
    timestamp: new Date().toISOString(),
    frontendUrl: base,
    pageErrors: [],
    consoleErrors: [],
    httpErrors: [],
    overflowChecks: [],
    observations: [],
  };

  let tempLearnerUsername = '';

  try {
    // --- A. Public + Dual Auth + Learner Portal ---
    const learnerCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await learnerCtx.newPage();
    const screenTag = { current: 'public_home' };
    attachAuditors(page, screenTag, findings);

    // 3.7 Public Showcase
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.getByTestId('pub01-home-page').waitFor({ state: 'visible', timeout: 12000 });
    await snap(page, 'fig_3_07_public_showcase.png', 1000, findings);

    // Capture Dual Login frames at 1080x760 (>=1024px triggers desktop dual-column layout cleanly)
    const dualCtx = await browser.newContext({
      viewport: { width: 1080, height: 760 },
      deviceScaleFactor: 2,
    });
    const lLoginPage = await dualCtx.newPage();
    await lLoginPage.goto(`${base}/login`, { waitUntil: 'networkidle' });
    await lLoginPage.getByTestId('learner-auth-page').waitFor({ state: 'visible', timeout: 10000 });
    await lLoginPage.waitForTimeout(500);
    const learnerLoginB64 = (await lLoginPage.screenshot({ type: 'png' })).toString('base64');

    const boLoginPage = await dualCtx.newPage();
    await boLoginPage.goto(`${base}/backoffice/login`, { waitUntil: 'networkidle' });
    await boLoginPage.getByTestId('backoffice-login-page').waitFor({ state: 'visible', timeout: 10000 });
    await boLoginPage.waitForTimeout(500);
    const boLoginB64 = (await boLoginPage.screenshot({ type: 'png' })).toString('base64');
    await dualCtx.close();

    // 3.8 Auth Dual Portal Composite
    await composeDualAuthFigure(
      browser,
      learnerLoginB64,
      boLoginB64,
      path.join(OUT_DIR, 'fig_3_08_auth_dual_portal.png'),
    );

    // Register clean temp learner -> Onboarding -> Domains Hub
    screenTag.current = 'learner_register_onboarding';
    await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
    await page.getByTestId('learner-auth-page').waitFor({ state: 'visible', timeout: 10000 });
    tempLearnerUsername = `thesis_snap_${Date.now().toString().slice(-6)}`;
    await page.getByTestId('tab-register-btn').click();
    await page.getByTestId('input-username').fill(tempLearnerUsername);
    await page.getByTestId('input-display-name').fill('Diệp Văn Hiếu');
    await page.getByTestId('input-password').fill('ThesisPass!2026');
    await page.getByTestId('login-submit-btn').click();
    await page.getByTestId('onboarding-discovery-page').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('skip-discovery-btn').click();
    await page.getByTestId('scr09-multi-domain-hub').waitFor({ state: 'visible', timeout: 12000 });

    // Set se_adaptive goal so cross-cluster concepts are active
    await page.evaluate(async () => {
      await fetch('/api/v2/domains/se_adaptive/learning-path', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal_type: 'full_domain',
          goal_blueprint_slug: 'fresher-se-core',
          target_concept_slugs: [],
          weekly_minutes: 240,
          path_mode: 'se_adaptive',
        }),
      });
    });

    // 3.9 Learner Domains Hub (dismiss auto-peek bubble so green SE hero banner is clean)
    screenTag.current = 'fig_3_09_learner_domains';
    await page.goto(`${base}/domains`, { waitUntil: 'networkidle' });
    await page.getByTestId('scr09-multi-domain-hub').waitFor({ state: 'visible', timeout: 12000 });
    await page.waitForTimeout(500);
    if ((await page.getByTestId('plumi-peek-close-btn').count()) > 0) {
      await page.getByTestId('plumi-peek-close-btn').click();
      await page.waitForTimeout(250);
    }
    await snap(page, 'fig_3_09_learner_domains.png', 700, findings);

    // 3.10 Learner Roadmap DAG + Plumi 3-step AI Recommendation Popover
    await page.evaluate(async () => {
      await fetch('/api/v2/domains/se_adaptive/placement/skip', { method: 'POST' });
    });
    screenTag.current = 'fig_3_10_learner_roadmap_plumi';
    await page.goto(`${base}/domains/backend/roadmap`, { waitUntil: 'networkidle' });
    await page.getByTestId('scr11-multi-domain-roadmap').waitFor({ state: 'visible', timeout: 12000 });
    await page.getByTestId('plumi-dock-toggle-btn').waitFor({ state: 'visible', timeout: 8000 });
    await page.getByTestId('plumi-dock-toggle-btn').click();
    await page.getByTestId('plumi-companion-popover').waitFor({ state: 'visible', timeout: 8000 });
    await snap(page, 'fig_3_10_learner_roadmap_plumi.png', 900, findings);

    // 3.11 Enterprise Playbook + Interactive SVG Canvas
    screenTag.current = 'fig_3_11_learner_playbook_svg';
    await page.goto(`${base}/domains/backend/concepts/net-internet/playbook`, { waitUntil: 'networkidle' });
    await page.getByTestId('lesson-playbook-page').waitFor({ state: 'visible', timeout: 12000 });
    await page.getByTestId('architecture-svg-canvas').first().waitFor({ state: 'visible', timeout: 10000 });
    await snap(page, 'fig_3_11_learner_playbook_svg.png', 900, findings);

    // 3.12 5-Depth Focus Studio (Tier 3 Rubric)
    screenTag.current = 'fig_3_12_learner_depth_probe';
    await completePlaybookViaApi(page, 'backend', 'net-internet', bank);
    const probeState = await startDepthProbeAndAdvance(page, 'backend', 'net-internet', bank, 3);
    await page.goto(`${base}/domains/backend/concepts/net-internet/depth-probe`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await snap(page, 'fig_3_12_learner_depth_probe.png', 800, findings);

    // 3.13 Engineering Lab — Code Fix (net-internet)
    screenTag.current = 'fig_3_13_learner_code_lab';
    await finishDepthProbeSession(page, probeState.sessionId, probeState.curQ, bank);
    await page.goto(`${base}/domains/backend/concepts/net-internet/code-sandbox`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await snap(page, 'fig_3_13_learner_code_lab.png', 900, findings);

    // 3.14 Engineering Lab — Incident Triage Console (os-basics)
    screenTag.current = 'fig_3_14_learner_incident_lab';
    await completePlaybookViaApi(page, 'backend', 'os-basics', bank);
    await startDepthProbeAndAdvance(page, 'backend', 'os-basics', bank, 99);
    await page.goto(`${base}/domains/backend/concepts/os-basics/code-sandbox`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await snap(page, 'fig_3_14_learner_incident_lab.png', 900, findings);

    await learnerCtx.close();

    // --- B. Expert Portal ---
    const expertCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const expPage = await expertCtx.newPage();
    const expTag = { current: 'expert_login' };
    attachAuditors(expPage, expTag, findings);

    await expPage.goto(`${base}/backoffice/login`, { waitUntil: 'networkidle' });
    await expPage.getByTestId('backoffice-login-page').waitFor({ state: 'visible', timeout: 10000 });
    await expPage.getByTestId('input-username').fill('expert');
    await expPage.getByTestId('input-password').fill('PlumoraDemo#2026');
    await expPage.getByTestId('login-submit-btn').click();
    await expPage.getByTestId('scr15-expert-domains').waitFor({ state: 'visible', timeout: 12000 });

    // 3.15 Expert 2-Space CMS DAG
    expTag.current = 'fig_3_15_expert_cms_dag';
    await snap(expPage, 'fig_3_15_expert_cms_dag.png', 1000, findings);

    // 3.16 Expert Studio -> Questions -> Tier 3 -> Live Rubric Dry-Run
    expTag.current = 'fig_3_16_expert_rubric_dryrun';
    await expPage.getByTestId('dag-open-studio-web-http').click();
    await expPage.getByTestId('cms-authoring-stepper').waitFor({ state: 'visible', timeout: 10000 });
    await expPage.getByTestId('expert-subtab-questions').click();
    await expPage.getByTestId('scr16-expert-questions').waitFor({ state: 'visible', timeout: 10000 });
    await expPage.getByTestId('scr16-tier-btn-3').click();
    await expPage.waitForTimeout(500);
    if ((await expPage.getByTestId('copy-ref-to-dry-run-btn').count()) > 0) {
      await expPage.getByTestId('copy-ref-to-dry-run-btn').click();
      await expPage.getByTestId('live-rubric-dry-run-panel').getByRole('button', { name: 'Chạy thử Bộ chấm' }).click();
      await expPage.getByTestId('live-rubric-dry-run-result').waitFor({ state: 'visible', timeout: 10000 });
    }
    // Frame cleanly: show full Live Rubric Dry-Run card & both criteria below sticky header
    await expPage.evaluate(() => {
      const panel = document.querySelector('[data-testid="live-rubric-dry-run-panel"]');
      if (panel) {
        const y = panel.getBoundingClientRect().top + window.scrollY - 96;
        window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
      }
    });
    await snap(expPage, 'fig_3_16_expert_rubric_dryrun.png', 700, findings);

    // Extra audit sweep on Expert cohort analytics
    expTag.current = 'audit_expert_cohort';
    await expPage.goto(`${base}/backoffice/cohort`, { waitUntil: 'networkidle' });
    await expPage.getByTestId('backoffice-cohort-analytics').waitFor({ state: 'visible', timeout: 12000 });
    await checkOverflow(expPage, 'audit_expert_cohort', findings);

    await expertCtx.close();

    // --- C. Admin Portal ---
    const adminCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const admPage = await adminCtx.newPage();
    const admTag = { current: 'admin_login' };
    attachAuditors(admPage, admTag, findings);

    await admPage.goto(`${base}/backoffice/login`, { waitUntil: 'networkidle' });
    await admPage.getByTestId('backoffice-login-page').waitFor({ state: 'visible', timeout: 10000 });
    await admPage.getByTestId('input-username').fill('admin');
    await admPage.getByTestId('input-password').fill('PlumoraDemo#2026');
    await admPage.getByTestId('login-submit-btn').click();
    await admPage.getByTestId('admin-ai-center-page').waitFor({ state: 'visible', timeout: 12000 });

    // 3.17 Admin AI Center Overview + KPI Forest/Emerald/Water/Earth
    admTag.current = 'fig_3_17_admin_ai_center';
    await admPage.getByTestId('bo-ai-tab-overview').click();
    await admPage.waitForTimeout(800);
    await admPage.evaluate(() => {
      document.querySelectorAll('[role="status"], [data-testid="toast-item"]').forEach((el) => el.remove());
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await snap(admPage, 'fig_3_17_admin_ai_center.png', 1000, findings);

    // 3.18 Admin Model Registry & 5/5 Pedagogical Sanity Checks
    admTag.current = 'fig_3_18_admin_model_registry';
    await admPage.getByTestId('bo-ai-tab-registry').click();
    await admPage.getByTestId('scr19-admin-registry').waitFor({ state: 'visible', timeout: 10000 });
    if ((await admPage.getByTestId('admin-run-sanity-checks-btn').count()) > 0) {
      await admPage.getByTestId('admin-run-sanity-checks-btn').click();
      await admPage.getByTestId('admin-sanity-results').waitFor({ state: 'visible', timeout: 15000 });
    }
    await admPage.evaluate(() => {
      document.querySelectorAll('[role="status"], [data-testid="toast-item"]').forEach((el) => el.remove());
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await snap(admPage, 'fig_3_18_admin_model_registry.png', 1000, findings);

    // 3.19 Admin LLM Monitor Tab (v11.9)
    admTag.current = 'fig_3_19_admin_llm_monitor';
    await admPage.getByTestId('bo-ai-tab-llm').click();
    await admPage.waitForTimeout(900);
    await admPage.evaluate(() => {
      document.querySelectorAll('[role="status"], [data-testid="toast-item"]').forEach((el) => el.remove());
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await snap(admPage, 'fig_3_19_admin_llm_monitor.png', 1000, findings);

    // Extra audit sweep on Admin RBAC & Pilot Study pages + clean up temp user
    admTag.current = 'audit_admin_users';
    await admPage.goto(`${base}/backoffice/admin/users`, { waitUntil: 'networkidle' });
    await admPage.getByTestId('admin-users-rbac-page').waitFor({ state: 'visible', timeout: 12000 });
    await checkOverflow(admPage, 'audit_admin_users', findings);

    admTag.current = 'audit_admin_pilot';
    await admPage.goto(`${base}/backoffice/admin/pilot`, { waitUntil: 'networkidle' });
    await admPage.getByTestId('admin-pilot-study-page').waitFor({ state: 'visible', timeout: 12000 });
    await checkOverflow(admPage, 'audit_admin_pilot', findings);

    if (tempLearnerUsername) {
      const deleted = await admPage.evaluate(async (uname) => {
        const res = await fetch(`/api/v2/admin/users?search=${encodeURIComponent(uname)}&limit=10`);
        if (!res.ok) return false;
        const data = await res.json();
        const match = (data.users || []).find((u) => u.username === uname);
        if (!match) return false;
        const del = await fetch(`/api/v2/admin/users/${match.id}`, { method: 'DELETE' });
        return del.ok;
      }, tempLearnerUsername);
      findings.observations.push(`Temp learner ${tempLearnerUsername} cleanup: ${deleted}`);
      console.log(`Cleanup temp learner ${tempLearnerUsername}: ${deleted}`);
    }

    await adminCtx.close();

    fs.writeFileSync(AUDIT_OUT, JSON.stringify(findings, null, 2), 'utf-8');
    console.log(
      `Audit summary: pageErrors=${findings.pageErrors.length}, consoleErrors=${findings.consoleErrors.length}, httpErrors=${findings.httpErrors.length}`,
    );
    console.log('ALL 12 CURATED SCREENSHOTS CAPTURED SUCCESSFULLY.');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
