/**
 * Browser verification of the shared section header (SS-DEV-03C).
 *
 *   npm run test:section-header-browser
 *
 * Drives a real server and a real database in Chromium. Publishes a homepage
 * carrying every section type that renders a header and proves, in order:
 *
 *   1. With no header configuration the public markup is unchanged, including
 *      every label and link the renderer used to hardcode — captured as a
 *      baseline.
 *   2. Heading hierarchy and section labelling hold, with exactly one h1.
 *   3. Configured controls take effect, in light and dark themes, and the
 *      view-all link can be replaced or hidden.
 *   4. After removing the header the markup is byte-identical to the baseline.
 *
 * Then checks the CMS panel. Restores the site documents and removes its own
 * fixtures in `finally`. Local database only; run `npm run build` first.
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
import { DEFAULT_ARCHIVE_LABEL, DEFAULT_DESCRIPTION, DEFAULT_SIDEBAR_HEADING, DEFAULT_VIEW_ALL } from '../../src/lib/siteExperience/header';
import type { HomepageConfig, HomeSection, SectionHeaderConfig } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };
const prefix = `c3-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

type Headers = Partial<Record<'hero' | 'lead' | 'news' | 'events' | 'sports' | 'editions', SectionHeaderConfig>>;
const sections = (h: Headers): HomeSection[] => [
  { id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy · 03C', title: 'Header parity check', text: '', primaryCta: null, secondaryCta: null },
  { id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'grid', count: 2, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...(h.hero ? { header: h.hero } : {}) },
  { id: 'lead', type: 'articles', enabled: true, eyebrow: 'Lead', title: 'Lead grid section', layout: 'lead-grid', count: 3, moreLink: { label: 'All articles', href: '/latest/' }, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...(h.lead ? { header: h.lead } : {}) },
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 2, moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...(h.news ? { header: h.news } : {}) },
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...(h.events ? { header: h.events } : {}) },
  { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...(h.sports ? { header: h.sports } : {}) },
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...(h.editions ? { header: h.editions } : {}) },
];
const homepage = (h: Headers = {}): HomepageConfig => ({ sections: sections(h) });

const publish = async (doc: HomepageConfig) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: doc as object, published: doc as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc as object, published: doc as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};
const sectionMarkup = async (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));
// textContent, not innerText: Chromium applies CSS text-transform to innerText and
// several of these headings are uppercased by Tailwind.
const sectionText = async (page: Page, id: string) => (await page.locator(`[data-section="${id}"]`).textContent()) ?? '';

try {
  await prisma.user.create({ data: { id: editorId, name: '03C Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  await publish(homepage());

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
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

  // ── 1. Baseline: no header configuration anywhere ──────────────────────
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const baseline = await sectionMarkup(page);
  const rendered = Object.keys(baseline);
  pass(`the homepage rendered ${rendered.length} sections: ${rendered.join(', ')}`);
  assert(rendered.includes('news') && rendered.includes('lead'), `both article sections must render; got ${rendered.join(', ')}`);

  // The strings the renderer used to hardcode must still be exactly there.
  if (rendered.includes('events')) {
    const link = page.locator('[data-section="events"] a', { hasText: DEFAULT_VIEW_ALL.featuredEvents!.label });
    check(await link.count() === 1 && (await link.first().getAttribute('href')) === DEFAULT_VIEW_ALL.featuredEvents!.href,
      'featured events keeps its built-in view-all link and destination');
  }
  if (rendered.includes('sports')) {
    const link = page.locator('[data-section="sports"] a', { hasText: DEFAULT_VIEW_ALL.sportsGrid!.label });
    check(await link.count() === 1 && (await link.first().getAttribute('href')) === DEFAULT_VIEW_ALL.sportsGrid!.href,
      'the sports grid keeps its built-in directory link and destination');
  }
  if (rendered.includes('editions')) {
    check((await sectionText(page, 'editions')).includes(DEFAULT_DESCRIPTION.upcomingEditions!),
      'upcoming editions keeps its built-in strapline');
  }
  if (rendered.includes('lead')) {
    const text = await sectionText(page, 'lead');
    check(text.includes(DEFAULT_SIDEBAR_HEADING), 'the lead-grid sidebar keeps its built-in heading');
    check(text.includes(DEFAULT_ARCHIVE_LABEL), 'the lead-grid sidebar keeps its built-in archive button');
  }
  if (rendered.includes('hero')) {
    check((await sectionText(page, 'hero')).startsWith('Top stories'), 'a featured section still shows its label alone');
    check(await page.locator('[data-section="hero"] h2').count() === 0, 'a featured section still has no heading of its own');
  }
  // No section gained a link it did not have.
  for (const id of ['hero', 'news', 'editions'].filter((x) => rendered.includes(x))) {
    const hasViewAll = await page.locator(`[data-section="${id}"] > :first-child a`).count();
    check(hasViewAll === 0, `${id} gained no view-all link`, `${hasViewAll} found in its header`);
  }

  // ── 2. Heading hierarchy and labelling ─────────────────────────────────
  check(await page.locator('h1').count() === 1, 'the page has exactly one h1');
  let hierarchy = true;
  for (const id of rendered.filter((x) => !['hero', 'intro'].includes(x))) {
    const h2 = page.locator(`#${id}-heading`);
    if (await h2.count() !== 1 || (await h2.first().evaluate((el) => el.tagName)) !== 'H2') { hierarchy = false; console.log(`        ${id}: no single h2#${id}-heading`); }
  }
  check(hierarchy, 'every headed section still has one h2 carrying its own id');
  if (rendered.includes('intro')) {
    const labelled = await page.getAttribute('[data-section="intro"]', 'aria-labelledby');
    const target = await page.locator('#intro-heading').count();
    check(labelled === 'intro-heading' && target === 1, 'the intro banner is now named by its own heading', `aria-labelledby=${labelled} targets=${target}`);
  }
  // With no enabled intro the page still has exactly one h1.
  await publish({ sections: homepage().sections.map((s) => (s.type === 'intro' ? { ...s, enabled: false } : s)) });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  check(await page.locator('h1').count() === 1, 'the page still has exactly one h1 with no enabled intro');
  check(await page.locator('h1.sr-only').count() === 1, 'the fallback h1 is the screen-reader heading');
  await publish(homepage());

  // ── 3. Configured controls ─────────────────────────────────────────────
  const configured: Headers = {
    news: { size: 'lg', font: 'sans', align: 'center', textRole: 'muted', accentRole: 'neutral', description: 'A configured subtitle', divider: false },
    events: { viewAll: null },
    sports: { viewAll: { label: 'Browse every sport', href: '/sports/' }, layout: 'accent' },
    editions: { description: '', layout: 'minimal' },
    hero: { showEyebrow: false, description: 'Featured subtitle' },
    lead: { sidebarHeading: 'Reference panel', archiveCta: null },
  };
  await publish(homepage(configured));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });

  const headStyle = await page.evaluate(() => {
    const header = document.querySelector('[data-section="news"] > div') as HTMLElement;
    const h2 = document.querySelector('#news-heading') as HTMLElement;
    const eyebrow = header.querySelector('span') as HTMLElement;
    const cs = getComputedStyle(header), hs = getComputedStyle(h2);
    return {
      attrs: [...header.attributes].map((a) => `${a.name}=${a.value}`),
      fontSize: hs.fontSize, fontFamily: hs.fontFamily, colour: hs.color,
      align: cs.textAlign, borderBottom: cs.borderBottomWidth,
      eyebrowColour: eyebrow ? getComputedStyle(eyebrow).color : null,
    };
  });
  check(headStyle.attrs.some((a) => a === 'data-size=lg'), 'the header carries its configuration as data attributes', headStyle.attrs.join(' '));
  check(parseFloat(headStyle.fontSize) === 40, `heading size is applied (${headStyle.fontSize})`);
  check(/Jakarta/i.test(headStyle.fontFamily), `heading font family is applied (${headStyle.fontFamily})`);
  check(headStyle.colour === 'rgb(87, 83, 78)', `the muted text role is applied (${headStyle.colour})`);
  check(headStyle.eyebrowColour === 'rgb(87, 83, 78)', `the neutral accent role is applied (${headStyle.eyebrowColour})`);
  check(headStyle.align === 'center', `header alignment is applied (${headStyle.align})`);
  check(parseFloat(headStyle.borderBottom) === 0, `the divider can be hidden (${headStyle.borderBottom})`);
  check((await sectionText(page, 'news')).includes('A configured subtitle'), 'a description renders under the heading');

  // Header alignment overrides container alignment; cards are unaffected.
  await publish(homepage({ news: { align: 'left' } }));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const precedence = await page.evaluate(() => {
    const header = document.querySelector('[data-section="news"] > div') as HTMLElement;
    const card = document.querySelector('[data-section="news"] article') as HTMLElement;
    return { header: getComputedStyle(header).textAlign, card: card ? getComputedStyle(card).textAlign : null };
  });
  check(precedence.header === 'left', `an explicit header alignment is applied (${precedence.header})`);
  check(precedence.card !== 'center', `cards keep their own alignment (${precedence.card})`);
  await publish(homepage(configured));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });

  // View-all: hidden, replaced, and the lead-grid sidebar fields.
  check(await page.locator('[data-section="events"] a', { hasText: 'All Permanent Events' }).count() === 0,
    'a built-in view-all link can be hidden');
  const custom = page.locator('[data-section="sports"] a', { hasText: 'Browse every sport' });
  check(await custom.count() === 1 && (await custom.first().getAttribute('href')) === '/sports/',
    'a view-all link label and destination can be replaced');
  check(!(await sectionText(page, 'editions')).includes(DEFAULT_DESCRIPTION.upcomingEditions!), 'a built-in strapline can be cleared');
  if (rendered.includes('lead')) {
    const text = await sectionText(page, 'lead');
    check(text.includes('Reference panel') && !text.includes(DEFAULT_SIDEBAR_HEADING), 'the lead-grid sidebar heading can be changed');
    check(!text.includes(DEFAULT_ARCHIVE_LABEL), 'the lead-grid archive button can be hidden');
  }
  check(!(await sectionText(page, 'hero')).startsWith('Top stories') || (await page.locator('[data-section="hero"] p', { hasText: 'Top stories' }).count()) === 0,
    'a featured label can be hidden');
  check((await sectionText(page, 'hero')).includes('Featured subtitle'), 'a featured section can show a description');

  // ── 4. Dark theme ──────────────────────────────────────────────────────
  const dark = await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    const h2 = getComputedStyle(document.querySelector('#news-heading') as HTMLElement).color;
    const eyebrow = getComputedStyle(document.querySelector('[data-section="news"] > div span') as HTMLElement).color;
    document.documentElement.classList.remove('dark');
    return { h2, eyebrow };
  });
  check(dark.h2 === 'rgb(168, 162, 158)', `the muted text role has a dark value (${dark.h2})`);
  check(dark.eyebrow === 'rgb(168, 162, 158)', `the neutral accent role has a dark value (${dark.eyebrow})`);

  // ── 5. Mobile ──────────────────────────────────────────────────────────
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check(overflow.doc <= overflow.win + 1, `configured headers do not overflow 390px (${overflow.doc} vs ${overflow.win})`);
  await page.setViewportSize({ width: 1366, height: 900 });

  // ── 6. Reset: byte-identical to the baseline ───────────────────────────
  await publish(homepage());
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const after = await sectionMarkup(page);
  const differing = rendered.filter((id) => after[id] !== baseline[id]);
  check(differing.length === 0 && Object.keys(after).length === rendered.length,
    'removing the header restores byte-identical section markup',
    differing.length ? `differs: ${differing.join(', ')}` : '');
  for (const id of differing.slice(0, 2)) console.log(`        ${id} before: ${baseline[id].slice(0, 240)}\n        ${id} after:  ${(after[id] ?? '').slice(0, 240)}`);

  // ── 7. The CMS editor ──────────────────────────────────────────────────
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();

  await panel.getByRole('button', { name: /Latest stories/ }).first().click();
  const headerPanel = panel.locator('[data-section-header="articles"]').first();
  await headerPanel.waitFor({ timeout: 15_000 });
  check(await headerPanel.evaluate((el: HTMLDetailsElement) => !el.open), 'the Heading & header panel is collapsed by default');
  await headerPanel.locator('summary').click();
  const labels = ['Header layout', 'Heading size', 'Heading font', 'Header alignment', 'Heading colour role', 'Accent colour role'];
  let allControls = true;
  for (const label of labels) if (!(await headerPanel.getByLabel(label, { exact: true }).first().isVisible())) { allControls = false; console.log(`        missing: ${label}`); }
  check(allControls, 'an article section exposes every supported header control with a label');
  check(await headerPanel.getByLabel(/^Sidebar heading/).isVisible(), 'the lead-grid sidebar heading is offered to article sections');
  check(await headerPanel.getByLabel("'View all' link", { exact: true }).count() === 0, 'article sections are not offered a second view-all control');

  await headerPanel.getByLabel('Heading size', { exact: true }).selectOption('lg');
  check(await headerPanel.getByText('1 control set', { exact: true }).isVisible(), 'the panel reports how many controls are set');
  const resetBtn = headerPanel.getByRole('button', { name: 'Reset heading & header', exact: true });
  check(await resetBtn.isEnabled(), 'Reset becomes available once a control is set');
  await resetBtn.click();
  check(await headerPanel.getByText('Using the section default', { exact: true }).isVisible(), 'Reset clears every header control');

  await panel.getByRole('button', { name: /Latest stories/ }).first().click();
  await panel.getByRole('button', { name: /Featured events/ }).first().click();
  const eventsPanel = panel.locator('[data-section-header="featuredEvents"]').first();
  await eventsPanel.waitFor({ timeout: 15_000 });
  await eventsPanel.locator('summary').click();
  check(await eventsPanel.getByLabel("'View all' link", { exact: true }).isVisible()
    && await eventsPanel.getByLabel(/^Sidebar heading/).count() === 0,
    'featured events is offered a view-all control and no lead-grid fields');

  await panel.getByRole('button', { name: /Featured events/ }).first().click();
  await panel.getByRole('button', { name: /Header parity check/ }).first().click();
  check(await panel.locator('[data-section-header]').count() === 0, 'an intro banner is offered no header controls');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const cmsOverflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check(cmsOverflow.doc <= cmsOverflow.win + 1, `the editor does not overflow 390px (${cmsOverflow.doc} vs ${cmsOverflow.win})`);

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nSECTION HEADER UI: ${passed} PASS, ${failed} FAIL`);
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
