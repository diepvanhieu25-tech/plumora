#!/usr/bin/env node
/**
 * Capture a real pgAdmin 4 screenshot connected to live PostgreSQL 16 (plumora_dev)
 * showing Object Explorer (4 schemas, tables, roles) + Query Tool (31 tables row count).
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const OUT_FILE = path.resolve(__dirname, '../assets/screenshots/fig_3_01a_pgadmin_live_db.png');
fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });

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

const SQL_QUERY = `SELECT
  s.schemaname AS schema_name,
  s.relname AS table_name,
  s.n_live_tup AS live_rows,
  (SELECT count(*) FROM information_schema.columns c
   WHERE c.table_schema = s.schemaname AND c.table_name = s.relname) AS columns
FROM pg_stat_user_tables s
WHERE s.schemaname IN ('auth_svc', 'content_svc', 'assess_svc', 'rec_ai_svc')
ORDER BY s.schemaname, s.relname;`;

async function handleDialog(page) {
  const dialog = page.locator('.MuiDialog-root');
  if (await dialog.isVisible({ timeout: 500 }).catch(() => false)) {
    const textInput = dialog.locator('input:not([type="checkbox"]):not([type="hidden"])').first();
    if (await textInput.isVisible({ timeout: 1000 }).catch(() => false)) {
      console.log('Filling Connect to Server password...');
      await textInput.fill('plumora_dev_pass_local_only');
    }
    const saveCb = dialog.locator('input[type="checkbox"]').first();
    if (await saveCb.isVisible({ timeout: 500 }).catch(() => false)) {
      if (!(await saveCb.isChecked().catch(() => false))) {
        await saveCb.click({ force: true });
      }
    }
    await dialog.getByRole('button', { name: /OK/i }).first().click();
    await dialog.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);
    return true;
  }
  return false;
}

async function run() {
  const chromium = resolvePlaywright();
  const exe = resolveChromiumExe();
  const browser = await chromium.launch({
    headless: true,
    ...(exe ? { executablePath: exe } : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  try {
    console.log('Opening pgAdmin 4 at http://127.0.0.1:5055 ...');
    await page.goto('http://127.0.0.1:5055/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('text=Object Explorer', { timeout: 30000 });
    await page.waitForTimeout(1000);

    // 1. Ensure Servers is expanded idempotently using click + ArrowRight
    const serverNode = page.getByText('Plumora PostgreSQL 16 (plumora_dev)').first();
    for (let attempt = 0; attempt < 3; attempt++) {
      if (await serverNode.isVisible({ timeout: 1000 }).catch(() => false)) break;
      const serversNode = page.getByText(/^Servers(\s*\(\d+\))?$/).first();
      await serversNode.waitFor({ state: 'visible', timeout: 15000 });
      await serversNode.click();
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(1000);
    }

    // 2. Deterministic connect loop (up to 15s)
    const dbText = page.getByText(/^Databases\b/).first();
    let connected = false;
    for (let pass = 0; pass < 10; pass++) {
      await handleDialog(page);
      if (await dbText.isVisible({ timeout: 1000 }).catch(() => false)) {
        connected = true;
        break;
      }
      if (await serverNode.isVisible({ timeout: 500 }).catch(() => false)) {
        const dialogOpen = await page.locator('.MuiDialog-root').isVisible().catch(() => false);
        if (!dialogOpen) {
          await serverNode.click();
          await page.keyboard.press('ArrowRight');
          await page.waitForTimeout(1200);
        }
      }
      await page.waitForTimeout(800);
    }
    if (!connected) {
      throw new Error('Could not connect to PostgreSQL server in pgAdmin 4.');
    }
    console.log('Connected to PostgreSQL 16 server.');

    // 3. Widen Object Explorer splitter cleanly to x=310 if narrower
    const dividers = page.locator('.dock-divider');
    const divCount = await dividers.count();
    for (let i = 0; i < divCount; i++) {
      const box = await dividers.nth(i).boundingBox();
      if (box && box.width < 16 && box.height > 300 && box.x > 160 && box.x < 305) {
        await page.mouse.move(box.x + box.width / 2, box.y + 150);
        await page.mouse.down();
        await page.mouse.move(315, box.y + 150, { steps: 10 });
        await page.mouse.up();
        await page.waitForTimeout(300);
        break;
      }
    }

    // 4. Expand Databases -> plumora_dev -> Schemas idempotently via ArrowRight
    await dbText.click();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(900);

    const dbNode = page.getByText('plumora_dev', { exact: true }).first();
    await dbNode.waitFor({ state: 'visible', timeout: 15000 });
    await dbNode.click();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(900);

    const schemasNode = page.getByText(/^Schemas\b/).first();
    await schemasNode.waitFor({ state: 'visible', timeout: 15000 });
    await schemasNode.click();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(1000);

    // Also expand Login/Group Roles if visible at bottom of left tree
    const rolesNode = page.getByText(/^Login\/Group Roles\b/).first();
    if (await rolesNode.isVisible({ timeout: 1500 }).catch(() => false)) {
      await rolesNode.click();
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(800);
    }

    // 5. Open Query Tool only if SQL editor is not already visible
    let editorScope = page;
    let cm = page.locator('.cm-content').first();
    if (!(await cm.isVisible({ timeout: 1000 }).catch(() => false))) {
      await dbNode.click();
      await page.waitForTimeout(400);
      const qtBtn = page.locator('button[aria-label="Query Tool"], button[title*="Query Tool"], [data-test="query-tool"]').first();
      if (await qtBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
        await qtBtn.click();
      } else {
        await page.getByText('Tools', { exact: true }).first().click();
        await page.waitForTimeout(400);
        await page.getByText('Query Tool', { exact: true }).first().click();
      }
    }
    const deadline = Date.now() + 25000;
    let foundEditor = false;
    while (Date.now() < deadline) {
      if (await cm.isVisible({ timeout: 300 }).catch(() => false)) {
        foundEditor = true;
        break;
      }
      for (const f of page.frames()) {
        const fcm = f.locator('.cm-content').first();
        if (await fcm.isVisible({ timeout: 200 }).catch(() => false)) {
          editorScope = f;
          cm = fcm;
          foundEditor = true;
          break;
        }
      }
      if (foundEditor) break;
      await page.waitForTimeout(400);
    }
    if (!foundEditor) {
      throw new Error('Query Tool CodeMirror editor (.cm-content) did not appear.');
    }

    await cm.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(SQL_QUERY);
    await page.waitForTimeout(400);

    // 7. Execute query
    const execBtn = editorScope.locator('button[data-test="btn-execute"], button[aria-label*="Execute script"], button[title*="Execute script"]').first();
    if (await execBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await execBtn.click();
    } else {
      await page.keyboard.press('F5');
    }

    // Wait for result grid (`assess_svc`) in editorScope or page
    await editorScope.waitForSelector('text=assess_svc', { timeout: 20000 });
    await page.waitForTimeout(1000);

    // Move mouse off toolbar buttons so tooltips (Execute script F5) disappear
    await page.mouse.move(10, 10);

    // Close Scratch Pad tab if present to give full width to SQL editor
    const scratchClose = page.locator('[aria-label*="Close"][title*="Scratch"], .dock-tab:has-text("Scratch Pad") .dock-tab-close-btn, .dock-tab:has-text("Scratch Pad") button').first();
    if (await scratchClose.isVisible({ timeout: 1000 }).catch(() => false)) {
      await scratchClose.click();
      await page.waitForTimeout(300);
    }

    // Nudge horizontal splitter slightly up so ~13 full rows show cleanly without clipping row 11
    const allDivs = await page.locator('.dock-divider').all();
    for (const d of allDivs) {
      const box = await d.boundingBox().catch(() => null);
      if (box && box.height < 16 && box.width > 400 && box.x > 250 && box.y > 420 && box.y < 650) {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, 405, { steps: 8 });
        await page.mouse.up();
        await page.waitForTimeout(400);
        break;
      }
    }

    // Dismiss any toast notifications (including Mui/Alert snackbars)
    const closeBtns = page.locator('.Toastify__close-button, button[aria-label="close"], button[aria-label="Close"]');
    const nClose = await closeBtns.count();
    for (let i = 0; i < nClose; i++) {
      await closeBtns.nth(i).click().catch(() => {});
    }
    await page.mouse.move(10, 10);
    await page.waitForTimeout(400);

    await page.screenshot({ path: OUT_FILE, fullPage: false });
    console.log(`Saved ${OUT_FILE}`);
  } catch (err) {
    const dbg = path.resolve(__dirname, '../scratch/pgadmin_debug.png');
    await page.screenshot({ path: dbg, fullPage: false }).catch(() => {});
    console.error('pgAdmin capture failed:', err.message);
    console.error('Debug screenshot saved at:', dbg);
    throw err;
  } finally {
    await browser.close();
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
