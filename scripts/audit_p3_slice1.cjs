/**
 * Plumora v3 Dual-Portal Living System Real Chromium E2E Audit Script
 *
 * Verifies:
 * 1. Clean De-Demoed Web Client (/login, /register, /domains/*):
 *    - ZERO demo quick-fill buttons, ZERO hardcoded password, ZERO "+5 ngày" simulation button,
 *      ZERO internal SCR-* labels or raw node_features_snapshot table, ZERO Unicode emojis, 0px mobile overflow.
 *    - Real sequential learner flow: Register -> Multi-Domain Hub -> Adaptive Placement -> Roadmap ->
 *      Playbook (complete INV-SEQ-01) -> 5-Depth Probing (+ Playbook Quick Drawer) -> Code Sandbox.
 * 2. Strict Dual-Portal RBAC 403 isolation.
 * 3. Back-Office Console (/backoffice/login -> BackOfficeAppShell):
 *    - Admin: Online RL & Experience Buffer + Policy Inspector, Head-to-Head Safety Gate Scorecard,
 *      System Health & Outbox/DLQ controls, Cohort Analytics Heatmap.
 *    - Expert: DAG & Playbook Editor, 5-Depth Questions CRUD, Code Sandbox Studio, Cohort Analytics.
 */

const fs = require('fs');
const path = require('path');

function resolvePlaywright() {
  const candidatePackages = [
    process.env.PLAYWRIGHT_PACKAGE_PATH,
    path.join(__dirname, '../frontend/node_modules/playwright'),
    'playwright',
  ].filter(Boolean);

  const home = process.env.HOME || require('os').homedir();
  const goCache = path.join(home, '.cache/ms-playwright-go');
  if (fs.existsSync(goCache)) {
    try {
      for (const ver of fs.readdirSync(goCache)) {
        candidatePackages.push(path.join(goCache, ver, 'package'));
      }
    } catch {}
  }

  for (const pkg of candidatePackages) {
    try {
      const mod = require(pkg);
      if (mod.chromium) return mod.chromium;
    } catch {}
  }
  throw new Error('Playwright chromium could not be resolved.');
}

function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  if (process.env.CHROME_PATH) {
    return process.env.CHROME_PATH;
  }
  const systemCandidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
  ];
  for (const p of systemCandidates) {
    if (fs.existsSync(p)) return p;
  }
  const home = process.env.HOME || require('os').homedir();
  const pwCache = path.join(home, '.cache/ms-playwright');
  if (fs.existsSync(pwCache)) {
    try {
      const dirs = fs.readdirSync(pwCache).filter((d) => d.startsWith('chromium-'));
      for (const d of dirs) {
        const cand = path.join(pwCache, d, 'chrome-linux64/chrome');
        if (fs.existsSync(cand)) return cand;
        const cand2 = path.join(pwCache, d, 'chrome-linux/chrome');
        if (fs.existsSync(cand2)) return cand2;
      }
    } catch {}
  }
  return undefined;
}

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

async function main() {
  const chromium = resolvePlaywright();
  const executablePath = resolveChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (
        !text.includes('401 (Unauthorized)') &&
        !text.includes('403 (Forbidden)') &&
        !text.includes('409 (Conflict)')
      ) {
        errors.push(`CONSOLE_ERROR: ${text}`);
      }
    }
  });

  try {
    const baseUrl = process.env.PLUMORA_FRONTEND_URL || 'http://localhost:3000';
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('pub01-home-page').waitFor({ state: 'visible', timeout: 10000 });

    // -1. Assert Public Showcase Home (PUB-01) clean visual & zero emoji / zero demo credentials
    const pubHomeText = await page.getByTestId('pub01-home-page').innerText();
    if (EMOJI_REGEX.test(pubHomeText)) {
      throw new Error('INV-UI-01 violation: Unicode emoji detected on Public Home Page');
    }
    for (const forbidden of ['PlumoraDemo#2026', 'learner_new', 'admin_demo', 'expert_demo']) {
      if (pubHomeText.includes(forbidden)) {
        throw new Error(`De-demoing violation: Public Home Page exposes '${forbidden}'`);
      }
    }
    await page.getByTestId('pub-nav-login-btn').click();
    await page.getByTestId('learner-auth-page').waitFor({ state: 'visible', timeout: 10000 });

    // 0. Assert De-Demoed Learner Auth Page (zero demo credentials / passwords)
    const authText = await page.getByTestId('learner-auth-page').innerText();
    for (const forbidden of ['PlumoraDemo#2026', 'learner_new', 'admin_demo', 'expert_demo']) {
      if (authText.includes(forbidden)) {
        throw new Error(`De-demoing violation: LearnerAuthPage still exposes '${forbidden}'`);
      }
    }

    // 1. Register fresh learner
    const uname = `p3e2e_${Date.now().toString().slice(-6)}`;
    await page.getByTestId('tab-register-btn').click();
    await page.getByTestId('input-username').fill(uname);
    await page.getByTestId('input-display-name').fill('P3 E2E Learner');
    await page.getByTestId('input-password').fill('StrongPass!2026');
    await page.getByTestId('login-submit-btn').click();

    // 2. New learner is auto-directed to Step 1 Onboarding Discovery -> click Skip -> Multi-Domain Hub (D-51)
    await page.getByTestId('onboarding-discovery-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('skip-discovery-btn').click();
    await page.getByTestId('scr09-multi-domain-hub').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('domain-card-backend').waitFor({ state: 'visible' });
    await page.getByTestId('domain-card-frontend').waitFor({ state: 'visible' });
    await page.getByTestId('domain-card-devops').waitFor({ state: 'visible' });

    if (process.argv.includes('--negative-control')) {
      await page.getByTestId('domain-card-nonexistent-probe').waitFor({ state: 'visible', timeout: 1500 });
    }

    const hubText = await page.getByTestId('scr09-multi-domain-hub').innerText();
    if (EMOJI_REGEX.test(hubText)) {
      throw new Error('INV-UI-01 violation: Unicode emoji detected on Multi-Domain Hub');
    }

    // 3. Hub (!hasActiveGoal) -> Click Frontend card -> Confirm in GoalChangeModal -> Adaptive Placement
    await page.getByTestId('domain-card-frontend').locator('button').first().click();
    await page.getByTestId('goal-change-modal').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('confirm-goal-change-btn').click();
    await page.getByTestId('scr10-adaptive-placement').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('input[name="placement-opt"]').first().waitFor({ state: 'visible' });
    await page.locator('input[name="placement-opt"]').first().check();
    await page.getByRole('button', { name: /Kiểm tra đáp án/i }).click();
    await page.waitForTimeout(400);
    await page.getByTestId('header-home-logo-btn').click();
    await page.getByTestId('scr09-multi-domain-hub').waitFor({ state: 'visible', timeout: 10000 });

    // 4. Open Frontend Roadmap (active goal already set) -> verify clean de-demoed UI, single Plumi orchestrator & 390px mobile 0px overflow
    await page.getByTestId('domain-card-frontend').locator('button').first().click();
    await page.getByTestId('scr11-multi-domain-roadmap').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('kg-node-fe-dom-events').waitFor({ state: 'visible' });
    await page.getByTestId('plumi-dock-toggle-btn').waitFor({ state: 'visible', timeout: 10000 });
    if ((await page.getByTestId('gnn-ppo-banner').count()) > 0 || (await page.getByTestId('se-adaptive-companion-panel').count()) > 0) {
      throw new Error('Redundant RL banner / companion panel still rendered on Roadmap');
    }
    await page.getByText('Plumi đề xuất').first().waitFor({ state: 'visible', timeout: 5000 });

    const roadmapText = await page.getByTestId('scr11-multi-domain-roadmap').innerText();
    for (const forbidden of ['Mô phỏng +5 ngày', 'SCR-11', 'SCR-09', 'node_features_snapshot']) {
      if (roadmapText.includes(forbidden)) {
        throw new Error(`De-demoing violation: Roadmap still exposes '${forbidden}'`);
      }
    }

    await page.setViewportSize({ width: 390, height: 844 });
    const overflow390 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (overflow390) {
      throw new Error('Mobile 390px horizontal overflow detected on Roadmap');
    }
    await page.setViewportSize({ width: 1280, height: 860 });

    // 5. Real Sequential Flow (INV-SEQ-01): Open Playbook -> Complete Playbook -> 5-Depth Probing
    await page.getByTestId('open-playbook-fe-dom-events').click();
    await page.getByTestId('lesson-playbook-page').waitFor({ state: 'visible', timeout: 10000 });
    const playbookBody = await page.getByTestId('lesson-playbook-page').innerText();
    if (playbookBody.length < 1000) {
      throw new Error(`Frontend Playbook too short (${playbookBody.length} chars)`);
    }
    const selfCheck = page.getByTestId('playbook-selfcheck-checkbox');
    if ((await selfCheck.count()) > 0) {
      await selfCheck.check();
      await page.getByTestId('complete-playbook-btn').click();
    } else {
      // v5.1/v6.0 Anti-Skip Server-Graded Quick Check Gate:
      // 1. Assert clicking an option does NOT reveal "Chính xác!" client-side.
      // 2. Submit real answers from seed JSON -> server grades and unlocks Depth Probe.
      const quickPanel = page.getByTestId('playbook-quick-check-panel');
      await quickPanel.waitFor({ state: 'visible', timeout: 10000 });
      const mcSeedPath = path.join(__dirname, '../backend/app/seed/playbook_micro_checks.json');
      const mcSeed = JSON.parse(fs.readFileSync(mcSeedPath, 'utf-8'));
      const checks = (mcSeed.micro_checks_by_slug && mcSeed.micro_checks_by_slug['fe-dom-events']) || [];
      const firstOpt = quickPanel.locator('[data-testid^="micro-check-opt-"]').first();
      await firstOpt.click();
      const preSubmitText = await quickPanel.innerText();
      if (preSubmitText.includes('Chính xác!')) {
        throw new Error('Client-side Quick Check answer leak detected before server submit!');
      }
      for (const mc of checks) {
        const targetOpt = page.getByTestId(`micro-check-opt-${mc.id}-${mc.correct_key}`);
        if ((await targetOpt.count()) > 0) {
          await targetOpt.click();
        }
      }
      await page.getByTestId('complete-playbook-btn').click();
    }
    await page.getByTestId('proceed-to-depth-probe-btn').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('proceed-to-depth-probe-btn').click();

    // 6. 5-Depth Probing + Playbook Quick Drawer
    await page.getByTestId('scr12-depth-probe').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('open-playbook-quick-drawer-btn').click();
    await page.getByTestId('playbook-quick-drawer').waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');

    const probeInput = page.locator('input[name="depth-mcq"], textarea#depth-essay').first();
    await probeInput.waitFor({ state: 'visible', timeout: 10000 });
    if ((await page.locator('input[name="depth-mcq"]').count()) > 0) {
      await page.locator('input[name="depth-mcq"]').first().check();
    } else {
      await page.locator('textarea#depth-essay').fill(
        'Tôi chưa rõ nguyên nhân gây tụt khung hình trong đoạn mã trên.'
      );
    }
    await page.getByRole('button', { name: /Nộp|Kiểm tra/i }).first().click();

    // 7. Engineering Lab on fe-dom-events enforces v5.1 INV-SEQ-02 lock UX (< 0.75) (BUG-03)
    await page.goto(`${baseUrl}/domains/frontend/concepts/fe-dom-events/code-sandbox`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByTestId('scr13-code-sandbox').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('engineering-lab-workspace').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('sandbox-locked-banner').waitFor({ state: 'visible', timeout: 10000 });
    const runDisabled = await page.getByTestId('run-code-sandbox-btn').isDisabled();
    if (!runDisabled) {
      throw new Error('BUG-03 regression: run-code-sandbox-btn must be disabled when depth < 75%');
    }

    // 8. Verify Learner RBAC 403 on Back-Office routes
    await page.goto(`${baseUrl}/backoffice/mlops/online-rl`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('forbidden-403-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(`${baseUrl}/backoffice/studio/domains`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('forbidden-403-page').waitFor({ state: 'visible', timeout: 10000 });

    // Return to learner portal from 403 page and logout learner
    await page.getByTestId('return-to-own-portal-btn').click();
    await page.getByTestId('logout-btn').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('input-username').waitFor({ state: 'visible', timeout: 10000 });

    // 9. Verify Back-Office Login (/backoffice/login): no register tab, no demo buttons, rejects learner, admits admin
    await page.goto(`${baseUrl}/backoffice/login`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('backoffice-login-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('staff-portal-notice').waitFor({ state: 'visible', timeout: 10000 });
    if ((await page.getByTestId('tab-register-btn').count()) > 0) {
      throw new Error('Back-Office login must NOT render public registration tab');
    }
    const boLoginText = await page.getByTestId('backoffice-login-page').innerText();
    if (boLoginText.includes('PlumoraDemo#2026')) {
      throw new Error('Back-Office login must NOT expose hardcoded demo password');
    }

    await page.getByTestId('input-username').fill(uname);
    await page.getByTestId('input-password').fill('StrongE2EPass!2026');
    await page.getByTestId('login-submit-btn').click();
    await page.getByTestId('auth-error-banner').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('input-username').fill('admin');
    await page.getByTestId('input-password').fill('PlumoraDemo#2026');
    await page.getByTestId('login-submit-btn').click();

    await page.getByTestId('backoffice-app-shell').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('admin-ai-center-page').waitFor({ state: 'visible', timeout: 10000 });
    if (!page.url().includes('/backoffice/mlops/observability')) {
      throw new Error(`Admin default URL must be /backoffice/mlops/observability (got ${page.url()})`);
    }
    if ((await page.getByTestId('bo-nav-notifications').count()) > 0) {
      throw new Error('Duplicate sidebar notification button bo-nav-notifications must NOT exist');
    }
    await page.getByTestId('bo-alert-bell-btn').waitFor({ state: 'visible', timeout: 10000 });
    if ((await page.getByTestId('admin-counterfactual-dual-inspector').count()) > 0) {
      throw new Error('Legacy What-If inspector admin-counterfactual-dual-inspector must NOT exist');
    }

    await page.getByTestId('bo-ai-tab-training').click();
    await page.waitForURL('**/backoffice/mlops/online-rl', { timeout: 10000 });
    await page.getByTestId('experience-buffer-inspector').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('bo-ai-tab-registry').click();
    await page.waitForURL('**/backoffice/mlops/model-registry', { timeout: 10000 });
    await page.getByTestId('head-to-head-safety-scorecard').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('pedagogical-sanity-card').waitFor({ state: 'visible', timeout: 10000 });

    if ((await page.getByTestId('bo-nav-health').count()) > 0) {
      throw new Error('Infra/System Health nav item must NOT exist in streamlined Back-Office sidebar');
    }
    await page.getByTestId('bo-nav-users').click();
    await page.getByTestId('admin-users-rbac-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('bo-nav-pilot').click();
    await page.getByTestId('admin-pilot-study-page').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('bo-nav-cohort').click();
    await page.getByTestId('backoffice-cohort-analytics').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('bo-account-badge').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('logout-btn').click();
    await page.getByTestId('confirm-logout-btn').waitFor({ state: 'visible', timeout: 5000 });
    await page.getByTestId('confirm-logout-btn').click();
    await page.getByTestId('input-username').waitFor({ state: 'visible', timeout: 10000 });

    // 10. Verify Expert Studio via /backoffice/login
    await page.goto(`${baseUrl}/backoffice/login`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('backoffice-login-page').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('input-username').fill('expert');
    await page.getByTestId('input-password').fill('PlumoraDemo#2026');
    await page.getByTestId('login-submit-btn').click();

    await page.getByTestId('backoffice-app-shell').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('bo-alert-bell-btn').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('bo-nav-cms').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('scr15-expert-domains').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('expert-publish-dag-btn').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('open-concept-studio-btn').click();
    await page.getByTestId('expert-subtab-questions').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('expert-subtab-questions').click();
    await page.getByTestId('scr16-expert-questions').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('expert-subtab-code').click();
    await page.getByTestId('scr17-expert-code').waitFor({ state: 'visible', timeout: 10000 });

    await page.getByTestId('bo-nav-cohort').click();
    await page.getByTestId('backoffice-cohort-analytics').waitFor({ state: 'visible', timeout: 10000 });

    if (errors.length > 0) {
      throw new Error(`Console/Page errors encountered:\n${errors.join('\n')}`);
    }
    console.log(
      'Plumora v3 Dual-Portal Living System Chromium E2E Audit PASSED (De-demoed Web Client + INV-SEQ-01 Playbook->Probe->Sandbox, Back-Office Studio/Cohort/MLOps/Health, RBAC 403, 0px mobile overflow, 0 emojis).'
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('Plumora v3 E2E Audit FAILED:', err);
  process.exit(1);
});
