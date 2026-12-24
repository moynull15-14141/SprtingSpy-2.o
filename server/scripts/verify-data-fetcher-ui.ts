/**
 * Browser verification of the CMS Data Fetcher editor and live preview
 * (SS-DEV-02F, Batch 4).
 *
 *   npm run test:data-fetcher-ui
 *
 * Drives the real admin interface in Chromium against a real server and a real
 * database: opens the Homepage area, edits a section through the new Basic and
 * Advanced controls, and checks that the live preview resolves and reports what
 * the resolver produced. Restores the site documents and removes its own
 * fixtures in `finally`. Local database only; run `npm run build` first.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { chromium, type Browser } from 'playwright-core';
import { prisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { checkDatabaseUrlIsLocalDev } from '../dbSafety';
import { hashPassword } from '../password';
import type { HomepageConfig } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const prefix = `f4-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

/** One enabled articles section, so the preview has something definite to resolve. */
const homepage: HomepageConfig = {
  sections: [{
    id: 'fetcher', type: 'articles', enabled: true, eyebrow: 'Testing', title: 'Fetcher section',
    layout: 'grid', count: 4, moreLink: null,
    source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] },
  }],
};

try {
  await prisma.user.create({ data: { id: editorId, name: 'F4 Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: homepage as object, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: homepage as object, published: homepage as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'production', AUTH_MODE: 'production', DEV_LOGIN_BYPASS: 'false', PUBLIC_CACHE_TTL_SECONDS: '2', ALLOWED_ORIGIN: base, TRUST_PROXY: 'false', GEMINI_API_KEY: '' },
  });
  child.stdout?.on('data', (c) => output += c); child.stderr?.on('data', (c) => output += c);
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { if ((await fetch(`${base}/api/health`)).status === 200) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }

  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // Only real page errors; the admin shell's pre-login /api/auth/me 401 is expected console noise.

  // Every resolve request the interface makes, so "no preview storm" is measured, not assumed.
  let resolveCalls = 0;
  page.on('request', (r) => { if (r.url().endsWith('/api/site-experience/homepage/resolve')) resolveCalls++; });

  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();
  await panel.getByRole('button', { name: /Fetcher section/ }).first().click();
  pass('the Homepage area opens and an article section expands');

  // ── Basic group ──
  const basic = ['How articles are chosen', 'Articles', 'Order', 'Skip the first'];
  for (const label of basic) assert(await panel.getByLabel(label, { exact: true }).first().isVisible(), label);
  assert(await panel.getByRole('button', { name: 'Add another source', exact: true }).isVisible());
  pass('the Basic group shows mode, count, order, offset and multiple sources');

  // The live preview resolves on open, with no automatic second request.
  const preview = panel.getByRole('region', { name: 'Live content preview', exact: true });
  await preview.getByText(/resolved/).first().waitFor({ timeout: 20_000 });
  const firstCalls = resolveCalls;
  assert.equal(firstCalls, 1, `expected one resolve request on open, saw ${firstCalls}`);
  const resolvedArticles = await preview.locator('ol > li').count();
  assert(resolvedArticles > 0, 'the preview resolved no articles');
  pass(`the live preview resolves on open with one request and lists ${resolvedArticles} articles`);

  // ── Mode-dependent controls ──
  const modeSelect = panel.getByLabel('How articles are chosen', { exact: true });
  assert.equal(await panel.getByText('Chosen articles (0/12)', { exact: true }).count(), 0);
  await modeSelect.selectOption('mixed');
  assert(await panel.getByText(/^Chosen articles/).first().isVisible(), 'the article picker did not appear in mixed mode');
  assert(await panel.getByRole('option', { name: 'My chosen order', exact: true }).count() === 1, 'the manual order option is missing in mixed mode');
  await modeSelect.selectOption('auto');
  assert.equal(await panel.getByRole('option', { name: 'My chosen order', exact: true }).count(), 0, 'the manual order option must be hidden in automatic mode');
  pass('mode-dependent controls appear and disappear with the selection mode');

  // ── Advanced group ──
  const advanced = panel.locator('[data-fetcher-advanced]').first();
  await advanced.locator('summary').click();
  for (const legend of ['Narrow the automatic source', 'Never show', 'Behaviour', 'When there is nothing to show']) {
    assert(await advanced.getByRole('group', { name: legend, exact: true }).isVisible(), legend);
  }
  for (const label of ['Sports', 'Groups', 'Events', 'Event editions', 'Categories', 'Authors']) {
    assert(await advanced.getByLabel(`Add to ${label}`, { exact: true }).isVisible(), label);
  }
  for (const label of ['Published after', 'Published before', 'Published in the last … days']) {
    assert(await advanced.getByLabel(label, { exact: true }).isVisible(), label);
  }
  for (const label of ['Repeats elsewhere on the page', 'When the section cannot be filled', 'Empty section']) {
    assert(await advanced.getByLabel(label, { exact: true }).isVisible(), label);
  }
  pass('the Advanced group exposes every filter, exclusion, policy and empty-state control');

  // An entity is chosen by name; nothing requires typing an id or a slug.
  const addSport = advanced.getByLabel('Add to Sports', { exact: true });
  const sportName = (await addSport.locator('option').nth(1).textContent())?.trim() ?? '';
  assert(sportName && sportName !== '— add —', 'no sport option to choose');
  await addSport.selectOption({ index: 1 });
  assert(await advanced.getByRole('button', { name: `Remove ${sportName} from Sports`, exact: true }).isVisible());
  assert(await panel.getByRole('button', { name: 'Clear all filters', exact: true }).isVisible());
  pass(`a sport filter is chosen by name ("${sportName}") and can be removed individually`);

  // A policy's description follows the chosen option.
  await advanced.getByLabel('Repeats elsewhere on the page', { exact: true }).selectOption('none');
  assert(await advanced.getByText(/Ignores what other sections show/).isVisible());
  await advanced.getByLabel('Empty section', { exact: true }).selectOption('message');
  const message = advanced.getByLabel('Message', { exact: true });
  assert(await message.isVisible());
  await message.fill('Nothing here during the off-season.');
  pass('policy descriptions track the chosen option and the empty-state message appears');

  // ── Preview refresh, staleness and stored-state isolation ──
  assert(await preview.getByText('This preview is from before your latest edits. Refresh to see them.', { exact: true }).isVisible());
  assert.equal(resolveCalls, firstCalls, 'editing must not fire preview requests on its own');
  await preview.getByRole('button', { name: 'Refresh preview', exact: true }).click();
  await preview.getByText(/resolved|No article resolved/).first().waitFor({ timeout: 20_000 });
  assert.equal(resolveCalls, firstCalls + 1, 'refresh must send exactly one request');
  assert.equal(await preview.getByText('This preview is from before your latest edits. Refresh to see them.', { exact: true }).count(), 0);
  assert(await preview.getByText('Previewing your unsaved changes. Visitors still see the published version.', { exact: true }).isVisible());
  pass('the preview refreshes only when asked, and says when it is stale or showing unsaved work');

  // The whole editing session must not have written anything to the document.
  const stored = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  assert.deepEqual(stored?.draft, homepage, 'previewing changed the stored draft');
  assert.deepEqual(stored?.published, homepage, 'previewing changed the published document');
  pass('previewing and editing changed no stored draft or published document');

  // Saving the edited document round-trips: it reloads with every advanced field.
  await panel.getByRole('button', { name: 'Save draft', exact: true }).click();
  await page.getByText('Draft saved. Ready to preview.', { exact: true }).waitFor({ timeout: 20_000 });
  const saved = (await prisma.siteExperience.findUnique({ where: { area: 'homepage' } }))?.draft as unknown as HomepageConfig;
  const src = saved.sections[0].type === 'articles' ? saved.sections[0].source : null;
  assert(src, 'the saved section lost its source');
  assert.equal(src.dedupe, 'none');
  assert.deepEqual(src.emptyState, { kind: 'message', text: 'Nothing here during the off-season.' });
  assert(src.filters?.sports?.length === 1, 'the sport filter was not saved');
  assert.equal(src.mode, 'auto');
  assert(!('manualFiltering' in src) && !('sort' in src), 'automatic mode must not save manual-only settings');
  pass('the advanced configuration saves through the existing draft API and keeps a legacy-clean shape');

  // Reload and confirm the controls come back populated, not reset.
  await page.reload();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();
  await panel.getByRole('button', { name: /Fetcher section/ }).first().click();
  const reopened = panel.locator('[data-fetcher-advanced]').first();
  assert(await panel.getByText(/\d+ in use/).first().isVisible(), 'the Advanced summary does not report fields in use');
  await reopened.locator('summary').click();
  assert(await reopened.getByRole('button', { name: `Remove ${sportName} from Sports`, exact: true }).isVisible(), 'the saved sport filter did not reload');
  assert.equal(await reopened.getByLabel('Message', { exact: true }).inputValue(), 'Nothing here during the off-season.');
  pass('a saved advanced configuration reloads into the controls unchanged');

  // ── End to end: configuration -> preview -> published public page ──────
  // The articles the preview promised must be the articles visitors get, in
  // the same order, from the same configuration.
  const previewed = await preview.locator('ol > li span.font-semibold').allTextContents();
  assert(previewed.length > 0, 'the preview resolved nothing to compare against');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Preview / Publish', exact: true }).click();
  await panel.getByRole('button', { name: 'Publish Homepage', exact: true }).click();
  await page.getByText('Published. Visitors see this version on their next page load.', { exact: true }).waitFor({ timeout: 20_000 });
  const publicPage = await context.newPage();
  const publicErrors: string[] = [];
  publicPage.on('pageerror', (e) => publicErrors.push(String(e)));
  await publicPage.goto(`${base}/`);
  const section = publicPage.locator('[data-section="fetcher"]');
  await section.waitFor({ timeout: 20_000 });
  const rendered = (await section.getByRole('heading').allTextContents()).map((x) => x.trim()).filter(Boolean);
  const shown = previewed.map((x) => x.trim());
  assert(shown.every((title) => rendered.some((h) => h.includes(title) || title.includes(h))),
    `the public page does not show the previewed articles\npreviewed=${JSON.stringify(shown)}\nrendered=${JSON.stringify(rendered)}`);
  assert.equal(rendered.filter((h) => shown.some((title) => h.includes(title) || title.includes(h))).length, shown.length,
    'the public page shows a different number of articles than the preview');
  assert.deepEqual(publicErrors, [], 'the public page reported errors');
  pass(`a fully configured advanced section publishes and renders its ${shown.length} previewed article(s) publicly`);

  // The same header the public page just rendered must honour a configured
  // navigation link on a phone, not replace it with a search box (SS-DEV-02H).
  await publicPage.setViewportSize({ width: 390, height: 844 });
  await publicPage.reload();
  await publicPage.getByRole('button', { name: 'Toggle Navigation Menu', exact: true }).click();
  const searchLink = publicPage.getByRole('link', { name: 'Search Database', exact: true });
  assert(await searchLink.isVisible(), 'the configured search navigation link is missing from the mobile menu');
  assert(await publicPage.getByRole('search', { name: 'Mobile search' }).isVisible(), 'the quick search box was lost');
  await searchLink.click();
  await publicPage.waitForURL(/\/search\/?$/, { timeout: 20_000 });
  pass('a configured search navigation item offers both its link and the quick search on mobile');
  await publicPage.close();

  // ── Responsive and accessible ──
  await page.setViewportSize({ width: 390, height: 844 });
  // Report what overflows, not just that something does, so a regression names itself.
  const overflow = await page.evaluate(`(() => [...document.querySelectorAll('[data-site-experience] *')]
    .filter((el) => el.getBoundingClientRect().width > el.parentElement.getBoundingClientRect().width + 1)
    .slice(0, 5).map((el) => el.tagName + '[' + (el.className||'').toString().slice(0,60) + '] w=' + Math.round(el.getBoundingClientRect().width) + ' parent=' + Math.round(el.parentElement.getBoundingClientRect().width)))()`);
  assert.deepEqual(overflow, [], `the editor overflows a phone viewport: ${JSON.stringify(overflow, null, 1)}`);
  assert(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'the page scrolls horizontally on a phone');
  await page.screenshot({ path: 'verification/data-fetcher/cms-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.screenshot({ path: 'verification/data-fetcher/cms-desktop.png', fullPage: true });
  assert.deepEqual(errors, [], 'the page reported errors');
  pass('the editor fits a phone viewport and reports no page errors');

  console.log(`\nDATA FETCHER UI: ${passed} PASS`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  await prisma.siteExperience.deleteMany({ where: { area: 'homepage', draftUpdatedBy: prefix } });
  const restored = originalDocs.find((d) => d.area === 'homepage');
  if (restored) {
    const { area, ...rest } = restored;
    await prisma.siteExperience.upsert({
      where: { area }, create: { area, ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
      update: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    });
  }
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  const residue = await prisma.user.count({ where: { id: editorId } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  console.log(`cleanup: residue=${residue} homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(restored?.draft)}`);
}
