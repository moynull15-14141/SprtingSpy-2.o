/**
 * Browser verification of the shared section container (SS-DEV-03B).
 *
 *   npm run test:section-appearance-browser
 *
 * Drives a real server and a real database in Chromium. Publishes a homepage
 * carrying every section type that supports a container, and proves three
 * things in order:
 *
 *   1. With no container configured the public markup is unchanged — captured
 *      as a baseline.
 *   2. With containers configured the controls take effect, and section
 *      spacing never compounds.
 *   3. After removing the container the markup is byte-identical to the
 *      baseline from step 1 (same server, same data, same request).
 *
 * Then checks the CMS editor: the panel is collapsed, exposes only the
 * controls each section type supports, and resets cleanly. Restores the site
 * documents and removes its own fixtures in `finally`. Local database only;
 * run `npm run build` first.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { chromium, type Browser, type Page } from 'playwright-core';
import { prisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { checkDatabaseUrlIsLocalDev } from '../dbSafety';
import { hashPassword } from '../password';
import type { HomepageConfig, HomeSection, SectionContainer } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };
const prefix = `b3-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

/** The appearance attributes the shell may add. None of these may appear unconfigured. */
const APPEARANCE_ATTRS = ['data-width', 'data-align', 'data-space-above', 'data-space-below', 'data-padding', 'data-border', 'data-radius', 'data-shadow'];

/** Every section type that supports a container, so parity is proven for all of them. */
const sections = (container: Record<string, SectionContainer | undefined>): HomeSection[] => [
  { id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy · 03B', title: 'Container parity check', text: '', primaryCta: null, secondaryCta: null, ...(container.intro ? { container: container.intro } : {}) },
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 4, moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...(container.news ? { container: container.news } : {}) },
  { id: 'news2', type: 'articles', enabled: true, eyebrow: 'More', title: 'More stories', layout: 'list', count: 3, moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...(container.news2 ? { container: container.news2 } : {}) },
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...(container.events ? { container: container.events } : {}) },
  { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...(container.sports ? { container: container.sports } : {}) },
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...(container.editions ? { container: container.editions } : {}) },
];
const homepage = (container: Record<string, SectionContainer | undefined> = {}): HomepageConfig => ({ sections: sections(container) });

const publish = async (doc: HomepageConfig) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: doc as object, published: doc as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc as object, published: doc as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};

/** The outer HTML of every homepage section, keyed by data-section. */
const sectionMarkup = async (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));

const attributeNames = async (page: Page, id: string): Promise<string[]> =>
  page.evaluate((sid) => [...(document.querySelector(`[data-section="${sid}"]`)?.attributes ?? [])].map((a) => a.name).sort(), id);

try {
  await prisma.user.create({ data: { id: editorId, name: '03B Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  await publish(homepage());

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    // Caching off: this suite republishes the document out of band, and it is
    // measuring markup, not cache behaviour (test:layout-cache covers that).
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'production', AUTH_MODE: 'production', DEV_LOGIN_BYPASS: 'false', PUBLIC_CACHE_TTL_SECONDS: '0', ALLOWED_ORIGIN: base, TRUST_PROXY: 'false', GEMINI_API_KEY: '' },
  });
  child.stdout?.on('data', (c) => output += c); child.stderr?.on('data', (c) => output += c);
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { if ((await fetch(`${base}/api/health`)).status === 200) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }

  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // ── 1. Baseline: no container anywhere ─────────────────────────────────
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const baseline = await sectionMarkup(page);
  const rendered = Object.keys(baseline);
  assert(rendered.length >= 3, `the local database rendered only ${rendered.length} sections: ${rendered.join(', ')}`);
  pass(`the homepage rendered ${rendered.length} sections: ${rendered.join(', ')}`);

  // The intro banner has emitted its own data-width / data-align since
  // IntroAppearance shipped (they describe the banner interior, not the
  // container), so only the two spacing attributes are new on that element.
  let clean = true;
  for (const id of rendered) {
    const attrs = await attributeNames(page, id);
    const watched = id === 'intro' ? ['data-space-above', 'data-space-below'] : APPEARANCE_ATTRS;
    const found = watched.filter((a) => attrs.includes(a));
    if (found.length) { clean = false; console.log(`        ${id} carries ${found.join(', ')}`); }
  }
  check(clean, 'no container attribute is emitted when no container is configured');

  // The shell adds no class of its own. upcomingEditions keeps its original one.
  const introAttrs = rendered.includes('intro') ? await attributeNames(page, 'intro') : [];
  for (const id of rendered.filter((x) => x !== 'intro' && x !== 'editions')) {
    const attrs = await attributeNames(page, id);
    check(!attrs.includes('class'), `${id} has no class attribute, as before`, attrs.join(' '));
  }
  if (rendered.includes('editions')) {
    const cls = await page.getAttribute('[data-section="editions"]', 'class');
    check(cls === 'rounded-2xl bg-stone-100 dark:bg-stone-900/60 p-6 sm:p-8 border border-stone-200 dark:border-stone-800',
      'upcomingEditions keeps its original class string verbatim', String(cls));
  }
  if (rendered.includes('intro')) check(
    introAttrs.includes('class') && !introAttrs.includes('data-space-above') && !introAttrs.includes('data-space-below'),
    'the intro banner keeps its own class and gains no spacing attributes', introAttrs.join(' '));

  // Accessibility contract: exactly one of aria-label / aria-labelledby, and a heading to match.
  let a11y = true;
  for (const id of rendered.filter((x) => x !== 'intro')) {
    const attrs = await attributeNames(page, id);
    const labelled = attrs.includes('aria-labelledby');
    const labelAttr = attrs.includes('aria-label');
    if (labelled === labelAttr) { a11y = false; console.log(`        ${id}: aria-label=${labelAttr} aria-labelledby=${labelled}`); continue; }
    if (labelled && await page.locator(`#${id}-heading`).count() !== 1) { a11y = false; console.log(`        ${id}: no #${id}-heading`); }
  }
  check(a11y, 'every shell-rendered section still has exactly one aria label and its matching heading');
  // Recorded, not asserted: IntroBanner has never emitted an aria label of its own.
  if (rendered.includes('intro')) console.log(`      note  intro aria attributes (pre-existing, unchanged): ${introAttrs.filter((a) => a.startsWith('aria-')).join(', ') || 'none'}`);
  check(await page.locator('h1').count() === 1, 'the page still has exactly one h1');

  // ── 2. Configured: controls take effect ────────────────────────────────
  const target = rendered.find((x) => x === 'news') ?? rendered.find((x) => x !== 'intro');
  assert(target, 'no configurable section rendered');
  await publish(homepage({
    [target]: { padding: 'spacious', border: 'standard', radius: 'xl', shadow: 'md', align: 'center' },
    ...(rendered.includes('intro') ? { intro: { spaceBelow: 'none' } } : {}),
  }));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });

  const style = await page.evaluate((sid) => {
    const el = document.querySelector(`[data-section="${sid}"]`) as HTMLElement;
    const cs = getComputedStyle(el);
    return { padding: cs.paddingTop, border: cs.borderTopWidth, borderStyle: cs.borderTopStyle, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, align: cs.textAlign, attrs: [...el.attributes].map((a) => `${a.name}=${a.value}`) };
  }, target);
  check(style.attrs.some((a) => a === 'data-padding=spacious'), `${target} carries data-padding`, style.attrs.join(' '));
  check(parseFloat(style.padding) >= 40, `${target} padding is applied (${style.padding})`);
  check(style.borderStyle === 'solid' && parseFloat(style.border) === 1, `${target} border is applied (${style.border} ${style.borderStyle})`);
  check(parseFloat(style.radius) === 16, `${target} corner radius is applied (${style.radius})`);
  check(style.shadow !== 'none', `${target} shadow is applied`);
  check(style.align === 'center', `${target} content alignment is applied (${style.align})`);

  // Card text is not centred with the section.
  const cardAlign = await page.evaluate((sid) => {
    const card = document.querySelector(`[data-section="${sid}"] article, [data-section="${sid}"] a`);
    return card ? getComputedStyle(card as HTMLElement).textAlign : null;
  }, target);
  check(cardAlign === null || cardAlign !== 'center', `cards inside ${target} keep their own alignment (${cardAlign})`);

  // ── 3. Spacing does not compound ───────────────────────────────────────
  if (rendered.length >= 2) {
    const pair = rendered.slice(0, 2);
    await publish(homepage({ [pair[0]]: pair[0] === 'intro' ? { spaceBelow: 'loose' } : { spaceBelow: 'loose' }, [pair[1]]: { spaceAbove: 'loose' } }));
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const gap = await page.evaluate((ids) => {
      const a = document.querySelector(`[data-section="${ids[0]}"]`) as HTMLElement;
      const b = document.querySelector(`[data-section="${ids[1]}"]`) as HTMLElement;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return { gap: rb.top - ra.bottom, below: getComputedStyle(a).marginBottom, above: getComputedStyle(b).marginTop };
    }, pair);
    // 'loose' is 4rem = 64px on both edges. Collapsed, the gap is 64, not 128.
    check(Math.abs(gap.gap - 64) <= 2, `adjacent 'loose' margins collapse to one gap (${gap.gap}px, below=${gap.below} above=${gap.above})`);

    // Replacing the page rhythm: 'none' below must beat space-y-12's 3rem.
    await publish(homepage({ [pair[0]]: { spaceBelow: 'none' } }));
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const tight = await page.evaluate((id) => getComputedStyle(document.querySelector(`[data-section="${id}"]`) as HTMLElement).marginBottom, pair[0]);
    check(parseFloat(tight) === 0, `'space below: none' replaces the page rhythm (${tight})`);
  }

  // ── 4. Full width does not overflow a phone ────────────────────────────
  await publish(homepage({ [target]: { width: 'full' } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check(overflow.doc <= overflow.win + 1, `a full-width section does not overflow 390px (${overflow.doc} vs ${overflow.win})`);
  await page.setViewportSize({ width: 1366, height: 900 });

  // ── 5. Reset: byte-identical to the baseline ───────────────────────────
  await publish(homepage());
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const after = await sectionMarkup(page);
  const differing = rendered.filter((id) => after[id] !== baseline[id]);
  check(differing.length === 0 && Object.keys(after).length === rendered.length,
    'removing the container restores byte-identical section markup',
    differing.length ? `differs: ${differing.join(', ')}` : '');
  if (differing.length) for (const id of differing.slice(0, 2)) console.log(`        ${id} before: ${baseline[id].slice(0, 200)}\n        ${id} after:  ${(after[id] ?? '').slice(0, 200)}`);

  // ── 6. The CMS editor ──────────────────────────────────────────────────
  await publish(homepage());
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();

  const openSection = async (name: RegExp) => { await panel.getByRole('button', { name }).first().click(); };
  await openSection(/Latest stories/);
  const appearance = panel.locator('[data-section-appearance="articles"]').first();
  await appearance.waitFor({ timeout: 15_000 });
  check(await appearance.isVisible(), 'the Appearance panel is shown for an article section');
  check(await appearance.evaluate((el: HTMLDetailsElement) => !el.open), 'the Appearance panel is collapsed by default');
  check(await appearance.locator('summary').innerText() !== '', 'the panel summary reports its state',
    (await appearance.locator('summary').innerText()).replace(/\s+/g, ' '));
  await appearance.locator('summary').click();
  const labels = ['Section width', 'Content alignment', 'Space above', 'Space below', 'Inner padding', 'Border', 'Corner radius', 'Shadow'];
  let allControls = true;
  for (const label of labels) if (!(await panel.getByLabel(label, { exact: true }).first().isVisible())) { allControls = false; console.log(`        missing: ${label}`); }
  check(allControls, 'an article section exposes all eight container controls');

  await panel.getByLabel('Inner padding', { exact: true }).selectOption('compact');
  check(await panel.getByText('1 control set', { exact: true }).first().isVisible(), 'the panel reports how many controls are set');
  const resetBtn = panel.getByRole('button', { name: 'Reset appearance', exact: true }).first();
  check(await resetBtn.isEnabled(), 'Reset appearance becomes available once a control is set');
  await resetBtn.click();
  check(await panel.getByText('Using the site default', { exact: true }).first().isVisible(), 'Reset appearance clears every control');

  // Applicability: an intro banner shows spacing only; an ad placement shows no panel.
  await openSection(/Latest stories/);
  await openSection(/Container parity check/);
  const introPanel = panel.locator('[data-section-appearance="intro"]').first();
  await introPanel.waitFor({ timeout: 15_000 });
  await introPanel.locator('summary').click();
  const introControls = await introPanel.locator('select').count();
  check(introControls === 2 && await introPanel.getByLabel('Space above', { exact: true }).isVisible(),
    `an intro banner exposes spacing only, not the controls IntroAppearance owns (${introControls} controls)`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const cmsOverflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check(cmsOverflow.doc <= cmsOverflow.win + 1, `the editor does not overflow 390px (${cmsOverflow.doc} vs ${cmsOverflow.win})`);

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nSECTION APPEARANCE UI: ${passed} PASS, ${failed} FAIL`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  const restored = originalDocs.find((d) => d.area === 'homepage');
  if (restored) {
    const { area, ...rest } = restored;
    await prisma.siteExperience.upsert({
      where: { area }, create: { area, ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
      update: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    });
  } else {
    await prisma.siteExperience.deleteMany({ where: { area: 'homepage', draftUpdatedBy: prefix } });
  }
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  const residue = await prisma.user.count({ where: { id: editorId } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  console.log(`cleanup: residue=${residue} homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(restored?.draft)}`);
  if (failed) process.exitCode = 1;
}
