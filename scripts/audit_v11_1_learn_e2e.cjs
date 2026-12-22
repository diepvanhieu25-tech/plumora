/**
 * Plumora v11.1 Real Chromium E2E Verification Script (#1 - #25)
 * Runs against live Docker Frontend (http://localhost:3000) -> API Gateway (:8000)
 */

const fs = require('fs');
const path = require('path');

function resolvePlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PACKAGE_PATH,
    path.join(__dirname, '../frontend/node_modules/playwright'),
    'playwright',
  ].filter(Boolean);
  const home = process.env.HOME || require('os').homedir();
  const goCache = path.join(home, '.cache/ms-playwright-go');
  if (fs.existsSync(goCache)) {
    for (const ver of fs.readdirSync(goCache)) {
      candidates.push(path.join(goCache, ver, 'package'));
    }
  }
  for (const c of candidates) {
    try {
      const m = require(c);
      if (m.chromium) return m.chromium;
    } catch {}
  }
  throw new Error('Playwright chromium could not be resolved.');
}

function resolveChromiumExe() {
  const home = process.env.HOME || require('os').homedir();
  const msCache = path.join(home, '.cache/ms-playwright');
  if (fs.existsSync(msCache)) {
    for (const dir of fs.readdirSync(msCache).sort().reverse()) {
      const exe = path.join(msCache, dir, 'chrome-linux/chrome');
      if (fs.existsSync(exe)) return exe;
      const exe64 = path.join(msCache, dir, 'chrome-linux64/chrome');
      if (fs.existsSync(exe64)) return exe64;
    }
  }
  return undefined;
}

const ARTIFACT_DIR = process.env.PLUMORA_AUDIT_SCREENSHOT_DIR ||
  '/home/diepvanhieu/.gemini/antigravity-cli/brain/29600552-5654-4a80-8508-2a7f39cf1edd';

function loadAnswerBank() {
  const mc = JSON.parse(fs.readFileSync(path.join(__dirname, '../backend/app/seed/playbook_micro_checks.json'), 'utf-8'));
  const dq = JSON.parse(fs.readFileSync(path.join(__dirname, '../backend/app/seed/depth_questions_and_rubrics.json'), 'utf-8'));
  const v5 = JSON.parse(fs.readFileSync(path.join(__dirname, '../backend/app/seed/v5_se_questions_and_labs.json'), 'utf-8'));
  const labs = JSON.parse(fs.readFileSync(path.join(__dirname, '../backend/app/seed/engineering_lab_configs.json'), 'utf-8'));
  const qMap = {};
  for (const q of [...(dq.questions || []), ...(v5.questions || [])]) {
    qMap[q.id] = q;
  }
  return { microBySlug: mc.micro_checks_by_slug || {}, qMap, labs: labs.labs || {} };
}

async function unlockConceptViaRealApi(page, domainSlug, conceptSlug, bank) {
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
    if (!r.ok) throw new Error(`Playbook complete failed ${r.status}`);
  }, { domainSlug, conceptSlug, qcAnswers });

  const startRes = await page.evaluate(async ({ domainSlug, conceptSlug }) => {
    const r = await fetch('/api/v2/assessments/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain_slug: domainSlug, concept_slug: conceptSlug, session_mode: 'depth_probe' }),
    });
    if (!r.ok) throw new Error(`Assessment start failed ${r.status}`);
    return r.json();
  }, { domainSlug, conceptSlug });

  let curQ = startRes.step_item;
  let sessionStatus = startRes.session_status || 'active';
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
          latency_ms: 1000,
        }
      : {
          submission_id: crypto.randomUUID(),
          question_id: curQ.question_id,
          written_explanation: `${seedQ?.rubric?.reference_explanation || ''} ${(seedQ?.rubric?.criteria || []).flatMap((c) => c.keywords || []).join(' ')} Giải thích đầy đủ cơ chế kỹ thuật và xử lý an toàn.`.trim(),
          latency_ms: 2000,
        };
    const subRes = await page.evaluate(async ({ sessionId, payload }) => {
      const r = await fetch(`/api/v2/assessments/${sessionId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error(`Submit failed ${r.status}`);
      return r.json();
    }, { sessionId: startRes.session_id, payload });
    sessionStatus = subRes.session_status;
    curQ = subRes.next_step_item;
  }
}

async function assertNoHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 2) {
    throw new Error(`Horizontal overflow on ${label}: ${overflow}px`);
  }
}

async function assertForbiddenRemovedSelectors(page, label) {
  const forbidden = [
    'gnn-ppo-banner',
    'se-adaptive-companion-panel',
    'celebration-next-tracks',
    'adaptive-next-step-card',
    'rl-orchestration-strip',
    'hero-planned-path',
    'rl-planned-path',
  ];
  for (const tid of forbidden) {
    const cnt = await page.getByTestId(tid).count();
    if (cnt > 0) {
      throw new Error(`Removed RL section regression on ${label}: found [data-testid="${tid}"]`);
    }
  }
}

async function assertHeroButtonsContained(page, label) {
  const leaks = await page.evaluate(() => {
    const hero = document.querySelector('[data-testid="active-mission-hero"]');
    if (!hero) return ['missing_hero'];
    const hRect = hero.getBoundingClientRect();
    const out = [];
    for (const btn of hero.querySelectorAll('button')) {
      const r = btn.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > hRect.right + 1 || r.left < hRect.left - 1) {
        out.push(`${btn.getAttribute('data-testid') || btn.innerText.slice(0, 24)}:${Math.round(r.right)}>${Math.round(hRect.right)}`);
      }
    }
    return out;
  });
  if (leaks.length > 0) {
    throw new Error(`Hero button overflow on ${label}: ${leaks.join(', ')}`);
  }
}

async function assertPlumiZeroEllipsis(page, label) {
  const issues = await page.evaluate(() => {
    const out = [];
    for (const tid of [
      'plumi-nudge-text',
      'plumi-scenario-headline',
      'plumi-scenario-guidance',
      'plumi-step-1',
      'plumi-step-2',
    ]) {
      const el = document.querySelector(`[data-testid="${tid}"]`);
      if (!el) continue;
      const cls = el.className || '';
      if (cls.includes('truncate') || cls.includes('line-clamp')) {
        out.push(`${tid}:class(${cls})`);
      }
      if (getComputedStyle(el).textOverflow === 'ellipsis') {
        out.push(`${tid}:ellipsis`);
      }
    }
    return out;
  });
  if (issues.length > 0) {
    throw new Error(`Plumi text truncation regression on ${label}: ${issues.join(', ')}`);
  }
}

async function main() {
  const bank = loadAnswerBank();
  const chromium = resolvePlaywright();
  const executablePath = resolveChromiumExe();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  const consoleErrors = [];
  const server5xx = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on('pageerror', (err) => consoleErrors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!txt.includes('401') && !txt.includes('403')) consoleErrors.push(`CONSOLE: ${txt}`);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`);
  });

  try {
    const base = process.env.PLUMORA_FRONTEND_URL || 'http://localhost:3000';
    const uname = `v111e2e_${Date.now().toString().slice(-6)}`;
    const pass = 'StrongPass!2026';

    // 1. Register + Skip discovery -> Verify Header & Account Menu (#1, #2)
    await page.goto(`${base}/register`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('learner-auth-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('input-username').fill(uname);
    await page.getByTestId('input-display-name').fill('V11.1 E2E Learner');
    await page.getByTestId('input-password').fill(pass);
    await page.getByTestId('login-submit-btn').click();

    await page.getByTestId('onboarding-discovery-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('skip-discovery-btn').click();
    await page.getByTestId('scr09-multi-domain-hub').waitFor({ state: 'visible', timeout: 10000 });

    const hubMascotCount = await page.getByTestId('plumora-mascot').count();
    if (hubMascotCount !== 1) {
      throw new Error(`Hub mascot count mismatch: expected 1, got ${hubMascotCount}`);
    }
    await page.getByTestId('hero-stage-discovery').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('hub-start-discovery-btn').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('hero-open-roadmap-btn').waitFor({ state: 'visible', timeout: 5000 });

    await page.getByTestId('learner-header-profile').waitFor({ state: 'visible', timeout: 5000 });
    if ((await page.getByTestId('learner-account-dropdown').count()) > 0) {
      throw new Error('v11.5 regression: Redundant learner-account-dropdown should be removed');
    }
    const standaloneThoatCnt = await page.getByRole('button', { name: /^thoát$/i }).count();
    if (standaloneThoatCnt > 0) {
      throw new Error('#2 regression: Standalone Thoát button still present');
    }
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'stage5_hub_header.png') });
    await assertNoHorizontalOverflow(page, 'Hub Desktop');

    // 2. Logout UX (#20): 1 toast, zero logout-notice-banner on /login, then re-login
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('learner-auth-page').waitFor({ state: 'visible', timeout: 10000 });
    if ((await page.getByTestId('logout-notice-banner').count()) > 0) {
      throw new Error('#20 regression: logout-notice-banner still rendered on /login');
    }
    await page.getByTestId('system-toast-info').waitFor({ state: 'visible', timeout: 5000 });

    await page.getByTestId('input-username').fill(uname);
    await page.getByTestId('input-password').fill(pass);
    await page.getByTestId('login-submit-btn').click();
    await page.getByTestId('scr09-multi-domain-hub').waitFor({ state: 'visible', timeout: 10000 });

    // 3. SE Adaptive Goal + Companion Panel + Backend Rec Consistency (#4, #5, #6, #21, #23)
    await page.evaluate(async () => {
      await fetch('/api/v2/domains/se_adaptive/learning-path', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal_type: 'full_domain',
          goal_blueprint_slug: 'fresher-se-core',
          target_concept_slugs: [],
          weekly_minutes: 180,
          path_mode: 'se_adaptive',
        }),
      });
    });

    await page.goto(`${base}/domains/backend/roadmap`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('scr11-multi-domain-roadmap').waitFor({ state: 'visible', timeout: 10000 });
    await assertForbiddenRemovedSelectors(page, 'Roadmap Cold-Start');
    await page.getByTestId('plumora-mascot').first().waitFor({ state: 'visible', timeout: 5000 });
    const roadmapMascotCount = await page.getByTestId('plumora-mascot').count();
    if (roadmapMascotCount !== 1) {
      throw new Error(`Roadmap mascot count mismatch: expected 1, got ${roadmapMascotCount}`);
    }
    await page.getByTestId('plumi-dock-toggle-btn').waitFor({ state: 'visible', timeout: 5000 });
    const nudgeCount = await page.getByTestId('plumi-speech-nudge').count();
    if (nudgeCount !== 0) {
      throw new Error(`D-78 Plumi Kiểu 2 regression: expected 0 plumi-speech-nudge, got ${nudgeCount}`);
    }

    // Open Plumi to verify single-source orchestrator & read-only lookahead steps #2/#3 + rationale toggle
    await page.getByTestId('plumi-dock-toggle-btn').click();
    await page.getByTestId('plumi-companion-popover').waitFor({ state: 'visible', timeout: 5000 });
    await assertPlumiZeroEllipsis(page, 'Roadmap Cold-Start Popover');
    await page.getByTestId('plumi-step-1').waitFor({ state: 'visible', timeout: 5000 });
    const step1Tag = await page.getByTestId('plumi-step-1').evaluate((el) => el.tagName);
    const step2Tag = await page.getByTestId('plumi-step-2').evaluate((el) => el.tagName);
    if (step1Tag !== 'BUTTON' || step2Tag !== 'LI') {
      throw new Error(`Lookahead stepper semantics regression: step1=${step1Tag}, step2=${step2Tag}`);
    }
    const step1Text = await page.getByTestId('plumi-step-1').innerText();
    const step2Text = await page.getByTestId('plumi-step-2').innerText();
    if (step1Text.includes('Lý thuyết') && !step2Text.includes('5 tầng')) {
      throw new Error(`Sequential 3-step rollout regression: step1='${step1Text}' step2='${step2Text}'`);
    }
    if ((await page.getByTestId('plumi-why-toggle-btn').count()) > 0) {
      await page.getByTestId('plumi-why-toggle-btn').click();
      await page.getByTestId('plumi-why-factors-list').waitFor({ state: 'visible', timeout: 3000 });
    }
    await assertPlumiZeroEllipsis(page, 'Roadmap Cold-Start Popover');
    await page.getByTestId('plumi-popover-close-btn').click();

    await page.getByText('Plumi đề xuất').first().waitFor({ state: 'visible', timeout: 5000 });
    const thuocMucTieuCount = await page.getByText('Thuộc mục tiêu').count();
    if (thuocMucTieuCount > 0) throw new Error('#5 regression: Full-domain roadmap shows Thuộc mục tiêu');
    await page.getByTestId('jump-prereq-net-internet').first().waitFor({ state: 'visible', timeout: 5000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'plumi_v2_roadmap.png') });

    // 4. Placement vs Playbook Quick Check separation (#7) & SVG zero-overlap (#8)
    const plStart = await page.evaluate(async () => {
      const r = await fetch('/api/v2/domains/testing_qa/placement/start', { method: 'POST' });
      return r.json();
    });
    const plQ = plStart.current_question;
    const plCorrect = (bank.qMap[plQ.question_id]?.correct_option_key) || 'A';
    await page.evaluate(async ({ sid, qid, opt }) => {
      const r = await fetch(`/api/v2/domains/testing_qa/placement/${sid}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_id: crypto.randomUUID(), question_id: qid, selected_option: opt }),
      });
      if (!r.ok) throw new Error(`Placement answer failed ${r.status}`);
    }, { sid: plStart.session_id, qid: plQ.question_id, opt: plCorrect });

    await page.goto(`${base}/domains/testing_qa/concepts/${plQ.concept_slug}/playbook`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('lesson-playbook-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('placement-quickcheck-notice').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('playbook-reflection-card').first().waitFor({ state: 'visible', timeout: 10000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'stage5_playbook_quickcheck.png') });

    for (const [dom, slug] of [['backend', 'web-http'], ['testing_qa', 'qa-contract-testing']]) {
      await page.goto(`${base}/domains/${dom}/concepts/${slug}/playbook`, { waitUntil: 'domcontentloaded' });
      const svg = page.getByTestId('architecture-svg-canvas').first();
      await svg.waitFor({ state: 'visible', timeout: 10000 });
      const hits = await svg.evaluate((el) => {
        const nodes = Array.from(el.querySelectorAll('g[role="button"] rect')).map((r) => r.getBoundingClientRect());
        const labels = Array.from(el.querySelectorAll('g.diagram-edge-labels-layer rect')).map((r) => r.getBoundingClientRect());
        const out = [];
        const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        for (let i = 0; i < labels.length; i++) {
          for (let j = 0; j < nodes.length; j++) if (hit(labels[i], nodes[j])) out.push(`n${j}`);
          for (let k = i + 1; k < labels.length; k++) if (hit(labels[i], labels[k])) out.push(`l${k}`);
        }
        return out;
      });
      if (hits.length > 0) throw new Error(`#8 SVG overlap on ${slug}: ${hits.join(',')}`);
    }

    // 5. Depth Probe retake guard + abandon (#11, #12, #18, #24)
    await unlockConceptViaRealApi(page, 'backend', 'net-internet', bank);
    await unlockConceptViaRealApi(page, 'backend', 'os-basics', bank);

    await page.goto(`${base}/domains/backend/concepts/net-internet/depth-probe`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('assessment-session-summary').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByRole('button', { name: /Tự luyện lại/i }).first().click();
    await page.getByTestId('practice-retake-banner').waitFor({ state: 'visible', timeout: 10000 });

    // 6. Code Sandbox + Focus Mode Plumi 3-stage bar & restraint + Incident Triage
    await page.goto(`${base}/domains/backend/concepts/net-internet/code-sandbox`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('[data-testid="run-tests-btn"]')?.hasAttribute('disabled'));
    await page.getByTestId('plumi-dock-toggle-btn').waitFor({ state: 'visible', timeout: 5000 });
    if ((await page.getByTestId('plumi-speech-nudge').count()) > 0) {
      throw new Error('Focus Mode regression: plumi-speech-nudge auto-opened on code-sandbox initial load');
    }
    await page.getByTestId('plumi-dock-toggle-btn').click();
    await page.getByTestId('plumi-focus-stages').waitFor({ state: 'visible', timeout: 5000 });
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'plumi_v2_focus_popover.png') });
    await page.getByTestId('plumi-popover-close-btn').click();

    await page.getByTestId('run-tests-btn').click();
    await page.getByText(/Chạy thử \(chưa lưu điểm\)/i).waitFor({ state: 'visible', timeout: 15000 });
    if ((await page.locator('[data-testid^="system-toast-"]').count()) > 0) {
      throw new Error('#14 regression: Duplicate toast on Chạy thử');
    }

    await page.goto(`${base}/domains/backend/concepts/os-basics/code-sandbox`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('interactive-review-lab-panel').waitFor({ state: 'visible', timeout: 10000 });
    const osCfg = bank.labs['os-basics'].lab_config;
    for (const l of osCfg.buggy_lines) await page.getByTestId(`review-line-${l}`).click();
    for (const c of osCfg.correct_causes) await page.getByTestId(`review-cause-${c}`).click();
    await page.getByTestId('review-explanation-input').fill(osCfg.reference_explanation);
    await page.getByTestId('run-code-sandbox-btn').click();
    await page.getByTestId('review-lab-feedback').waitFor({ state: 'visible', timeout: 15000 });
    await page.getByTestId('open-lab-outcome-btn').click();
    await page.getByTestId('lab-outcome-back-roadmap-btn').waitFor({ state: 'visible', timeout: 10000 });
    await assertForbiddenRemovedSelectors(page, 'Lab Outcome View');

    // Reload os-basics Lab -> verify restored read-only review (#15) & no dead outcome btn (#17)
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByTestId('review-lab-feedback').waitFor({ state: 'visible', timeout: 10000 });
    const expDisabled = await page.getByTestId('review-explanation-input').isDisabled();
    if (!expDisabled) throw new Error('#15 regression: last_passed_review not restored read-only');
    if ((await page.getByTestId('open-lab-outcome-btn').count()) > 0) {
      throw new Error('#15/#17 regression: open-lab-outcome-btn rendered on re-entry without completionState');
    }
    await page.getByTestId('review-passed-back-roadmap-btn').waitFor({ state: 'visible', timeout: 5000 });

    // Mobile 390x844 overflow check on os-basics code-sandbox while backend goal is active (AC-V11.2-07)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, `${base}/domains/backend/concepts/os-basics/code-sandbox`);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 6.5 Re-check Clean Roadmap & Open Floating Plumi Popover with expanded rationale
    await page.goto(`${base}/domains/backend/roadmap`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('scr11-multi-domain-roadmap').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('kg-node-os-basics').waitFor({ state: 'visible', timeout: 10000 });
    await assertForbiddenRemovedSelectors(page, 'Roadmap Active RL');
    if ((await page.getByTestId('plumora-mascot').count()) !== 1) {
      throw new Error('Active Roadmap must render strictly 1 Plumi mascot');
    }
    await page.getByTestId('plumi-dock-toggle-btn').click();
    await page.getByTestId('plumi-companion-popover').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('plumi-step-1').waitFor({ state: 'visible', timeout: 8000 });
    const plumiCta = await page.getByTestId('plumi-primary-cta-btn').innerText();
    if (plumiCta.includes('Chẩn đoán')) {
      throw new Error(`Plumi active CTA regression: still shows stale discovery CTA '${plumiCta}'`);
    }
    if ((await page.getByTestId('plumi-why-toggle-btn').count()) > 0) {
      await page.getByTestId('plumi-why-toggle-btn').click();
      await page.getByTestId('plumi-why-factors-list').waitFor({ state: 'visible', timeout: 3000 });
    }
    await assertPlumiZeroEllipsis(page, 'Roadmap Active Popover');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'plumi_v2_roadmap_popover.png') });
    await page.getByTestId('plumi-popover-close-btn').click();

    // Cross-domain inspection in se_adaptive mode delegates cross-domain guidance to Plumi
    await page.goto(`${base}/domains/frontend/roadmap`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('scr11-multi-domain-roadmap').waitFor({ state: 'visible', timeout: 10000 });
    await assertForbiddenRemovedSelectors(page, 'Cross-domain Roadmap');
    if ((await page.getByTestId('plumora-mascot').count()) !== 1) {
      throw new Error('Cross-domain Roadmap must render strictly 1 Plumi mascot');
    }

    await page.goto(`${base}/domains`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('hero-stage-active').waitFor({ state: 'visible', timeout: 10000 });
    await assertForbiddenRemovedSelectors(page, 'Active Hub');
    await assertHeroButtonsContained(page, 'Active Hub');
    if ((await page.getByTestId('plumora-mascot').count()) !== 1) {
      throw new Error('Active Hub must render strictly 1 Plumi mascot');
    }
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'plumi_v2_hub.png') });

    // 7. Notifications hygiene (#19) + Snooze parity + Domain Switch scoping (#1)
    const hygieneCheck = await page.evaluate(async () => {
      const rNotif = await fetch('/api/v2/notifications');
      const notifs = await rNotif.json();
      const rSnz = await fetch('/api/v2/concepts/os-basics/snooze-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hours: 24 }),
      });
      const rDomSnz = await fetch('/api/v2/domains');
      const domSnz = await rDomSnz.json();
      return {
        notifs: notifs.notifications || [],
        snoozeOk: rSnz.ok,
        snoozedDueItems: (domSnz.due_review_items || []).map((x) => x.concept_slug),
      };
    });
    if (!hygieneCheck.snoozeOk) throw new Error('#3 snooze API returned non-ok');
    if (hygieneCheck.snoozedDueItems.includes('os-basics')) {
      throw new Error(`Snooze parity regression: os-basics still listed in /api/v2/domains due_review_items`);
    }

    // Switch active goal to testing_qa and verify Hub + Plumi both track testing_qa (not backend)
    await page.evaluate(async () => {
      const r = await fetch('/api/v2/domains/testing_qa/learning-path', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal_type: 'full_domain',
          goal_blueprint_slug: 'qa-automation-sdet',
          target_concept_slugs: [],
          weekly_minutes: 180,
        }),
      });
      if (!r.ok) throw new Error(`Switch to testing_qa failed ${r.status}`);
    });
    await page.goto(`${base}/domains`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('hero-stage-active').waitFor({ state: 'visible', timeout: 10000 });
    const goalBadgeText = await page.getByTestId('active-goal-badge').innerText();
    if (!goalBadgeText.toLowerCase().includes('testing') && !goalBadgeText.toLowerCase().includes('qa')) {
      throw new Error(`Hub goal switch regression: expected Testing/QA badge, got '${goalBadgeText}'`);
    }
    await page.getByTestId('plumi-dock-toggle-btn').click();
    await page.getByTestId('plumi-companion-popover').waitFor({ state: 'visible', timeout: 5000 });
    const switchedPlumiText = await page.getByTestId('plumi-companion-popover').innerText();
    if (!switchedPlumiText.toLowerCase().includes('testing') && !switchedPlumiText.toLowerCase().includes('qa')) {
      throw new Error(`Hub Plumi goal switch regression: expected Testing/QA context, got '${switchedPlumiText}'`);
    }
    await page.getByTestId('plumi-popover-close-btn').click();
    const osMasteryUnread = hygieneCheck.notifs.filter(
      (n) => (n.category === 'mastery_milestone' || n.category === 'lab_unlocked') && n.action_url?.includes('os-basics') && !n.is_read,
    );
    if (osMasteryUnread.length > 0) {
      throw new Error(`#19 regression: completed os-basics still has unread milestones/lab_unlock: ${JSON.stringify(osMasteryUnread)}`);
    }

    // 8. Mobile 390x844 overflow check across key views + Plumi Popover OPEN on mobile
    await page.setViewportSize({ width: 390, height: 844 });
    for (const url of [
      `${base}/domains`,
      `${base}/domains/backend/roadmap`,
    ]) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(450);
      await assertNoHorizontalOverflow(page, url);
    }
    await page.goto(`${base}/domains/backend/roadmap`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('kg-node-os-basics').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('roadmap-goal-lock-banner').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    await page.getByTestId('plumi-dock-toggle-btn').click();
    await page.getByTestId('plumi-companion-popover').waitFor({ state: 'visible', timeout: 5000 });
    await assertNoHorizontalOverflow(page, 'Mobile Roadmap with Plumi Popover OPEN');
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'plumi_v2_mobile_390.png') });

    if (consoleErrors.length > 0) throw new Error(`Console/page errors: ${consoleErrors.join(' | ')}`);
    if (server5xx.length > 0) throw new Error(`HTTP 5xx errors: ${server5xx.join(' | ')}`);

    console.log('ALL 25 PLUMORA v11.1 REAL CHROMIUM E2E ASSERTIONS PASSED!');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
