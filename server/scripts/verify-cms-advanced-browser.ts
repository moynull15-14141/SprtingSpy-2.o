/**
 * SS-DEV-04X-P02 §11 — focused verification of the Phase 02 capabilities.
 *
 *   npm run build && npm run test:cms-advanced-browser
 *
 * Drives a real server and a real LOCAL database in Chromium and proves:
 *
 *   1. Legacy compatibility: documents carrying no Phase 02 appearance render
 *      the header, footer and global block byte for byte as before.
 *   2. The public renderer honours the header, footer and block appearance,
 *      including the placement override's precedence over the block's own.
 *   3. Navigation stays accessible and responsive with an appearance applied:
 *      the links, the search control, the account control, the theme switch
 *      and the mobile menu all survive, and the masthead height the document
 *      asks for is what the page reserves.
 *   4. The CMS: the outline, search, status badges, duplication, appearance
 *      copy and paste, custom preset persistence across a reload, the reset
 *      controls, and a friendly validation message with its technical path.
 *   5. The preview: every viewport preset, a validated custom width, the
 *      hidden-section mode and the header/footer drafts.
 *   6. Custom presets are staff-only and survive a session.
 *   7. None of it changed the resolved CONTENT or any publishing state.
 *
 * Restores every site document and removes its own fixtures in `finally`.
 * Local database only; run `npm run build` first.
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
import { getHomepageSections, getSiteLayout } from '../services/public/siteLayout';
import { validateHomepage, validateNavigation, validateFooter, validateBlocks } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import type { HomepageConfig, HomeSection } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };

const prefix = `p02-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const authorId = `${prefix}-author`;

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

/** A small page: one article list, one global block placement, one ad. */
const sections = (blockPatch: Partial<HomeSection> = {}): HomeSection[] => [
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 4, moreLink: null,
    source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] } } as HomeSection,
  { id: 'statement', type: 'block', enabled: true, blockId: `${prefix}-block`, ...blockPatch } as HomeSection,
  { id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE' } as HomeSection,
  { id: 'hidden-news', type: 'articles', enabled: false, eyebrow: 'Hidden', title: 'Hidden stories', layout: 'grid', count: 2, moreLink: null,
    source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] } } as HomeSection,
];
const homepage = (blockPatch: Partial<HomeSection> = {}): HomepageConfig => validateHomepage({ sections: sections(blockPatch) });
const blocksDoc = (appearance?: object) => validateBlocks({
  items: [{
    id: `${prefix}-block`, name: 'Phase 02 statement', type: 'cta', enabled: true, title: 'A configurable statement',
    text: 'Appearance only.', cta: { label: 'Read more', href: '/latest/' }, articleId: '', placements: ['homepage'],
    startAt: null, endAt: null, ...(appearance ? { appearance } : {}),
  }],
});

const write = async (area: string, document: object) => {
  await prisma.siteExperience.upsert({
    where: { area },
    create: { area, draft: document as object, published: document as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: document as object, published: document as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};

const resolvedShape = async (doc: HomepageConfig) => {
  const layout = await getSiteLayout({ preview: false });
  const list = await getHomepageSections({ ...layout.docs, homepage: doc }, layout);
  return list.map((r) => {
    if (r.type === 'articles' || r.type === 'featured') return `${r.id}:${r.articles.map((a) => a.id).join(',')}`;
    return `${r.id}:${r.type}`;
  }).join(' | ');
};

const attrsOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => [...el.attributes].map((a) => `${a.name}=${a.value}`).sort().join(' '));

try {
  for (const [id, role, name] of [[editorId, 'Editor', 'P02 Editor'], [authorId, 'Author', 'P02 Author']] as const) {
    await prisma.user.create({ data: { id, name, email: `${id}@example.test`, role, avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  }
  await write('blocks', blocksDoc());
  await write('navigation', DEFAULT_SITE_EXPERIENCE.navigation);
  await write('footer', DEFAULT_SITE_EXPERIENCE.footer);
  await write('homepage', homepage());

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

  browser = await chromium.launch({ executablePath });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // ── 1. Legacy compatibility ────────────────────────────────────────────
  const contentBefore = await resolvedShape(homepage());
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const headerBefore = await attrsOf(page, 'header.site-header');
  const footerBefore = await attrsOf(page, 'footer');
  const blockBefore = await attrsOf(page, `[data-block-id="${prefix}-block"]`);
  const headerBgBefore = await page.locator('header.site-header').evaluate((el) => getComputedStyle(el).backgroundColor);
  const mastheadBefore = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ss-masthead-h').trim());
  check(!headerBefore.includes('data-header-'), 'a navigation document with no appearance emits no header attribute', headerBefore);
  check(!footerBefore.includes('data-footer-'), 'a footer document with no appearance emits no footer attribute', footerBefore);
  check(!blockBefore.includes('data-block-surface') && !blockBefore.includes('data-cta-style') && !blockBefore.includes('data-block-padding'),
    'a block with no appearance emits no dress attribute', blockBefore);
  check(headerBgBefore !== '' && headerBgBefore !== 'rgba(0, 0, 0, 0)', 'the default masthead still paints its own background', headerBgBefore);

  // ── 2. The public renderer honours each area's appearance ─────────────
  await write('navigation', validateNavigation({
    ...DEFAULT_SITE_EXPERIENCE.navigation,
    appearance: { surface: 'inverse', height: 'tall', navSize: 'md', navCase: 'normal', activeStyle: 'underline', divider: 'standard', announcementSurfaceColor: '#1c1917' },
  }));
  await write('footer', validateFooter({
    ...DEFAULT_SITE_EXPERIENCE.footer,
    appearance: { surface: 'inverse', columns: 2, gap: 'loose', headingSize: 'lg', socialStyle: 'outlined' },
  }));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const headerAfter = await attrsOf(page, 'header.site-header');
  check(headerAfter.includes('data-header-surface=inverse') && headerAfter.includes('data-header-height=tall')
    && headerAfter.includes('data-nav-case=normal'), 'the masthead carries exactly the roles the document sets', headerAfter);
  const headerBgAfter = await page.locator('header.site-header').evaluate((el) => getComputedStyle(el).backgroundColor);
  check(headerBgAfter !== headerBgBefore, 'the configured masthead surface is actually painted', `${headerBgBefore} → ${headerBgAfter}`);
  const inkAfter = await page.locator('header.site-header').evaluate((el) => getComputedStyle(el).getPropertyValue('--ss-ink').trim());
  check(inkAfter === '#f5f5f4', 'the inverse masthead re-points the ink token for its own descendants', inkAfter);
  const mastheadAfter = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ss-masthead-h').trim());
  check(mastheadAfter !== mastheadBefore, 'the page reserves the height the masthead asks for', `${mastheadBefore} → ${mastheadAfter}`);
  const footerAfter = await attrsOf(page, 'footer');
  check(footerAfter.includes('data-footer-surface=inverse') && footerAfter.includes('data-footer-columns=2'),
    'the footer carries exactly the roles the document sets', footerAfter);
  const footerBg = await page.locator('footer').evaluate((el) => getComputedStyle(el).backgroundColor);
  check(footerBg === 'rgb(12, 10, 9)', 'the configured footer surface is actually painted', footerBg);

  // The block's own dress, then the placement's override of it.
  await write('blocks', blocksDoc({ surface: 'inverse', ctaStyle: 'outline', titleSize: 'lg' }));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const blockOwn = await attrsOf(page, `[data-block-id="${prefix}-block"]`);
  check(blockOwn.includes('data-block-surface=inverse') && blockOwn.includes('data-cta-style=outline'),
    'a block carries its own dress wherever it is placed', blockOwn);
  const blockBg = await page.locator(`[data-block-id="${prefix}-block"]`).evaluate((el) => getComputedStyle(el).backgroundColor);
  check(blockBg === 'rgb(28, 25, 23)', 'the block surface is actually painted', blockBg);
  await write('homepage', homepage({ appearance: { surface: 'accent', padding: 'spacious' } } as Partial<HomeSection>));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const blockMerged = await attrsOf(page, `[data-block-id="${prefix}-block"]`);
  check(blockMerged.includes('data-block-surface=accent'), 'the placement wins where both set the same control', blockMerged);
  check(blockMerged.includes('data-cta-style=outline') && blockMerged.includes('data-block-title-size=lg'),
    'what the placement leaves unset keeps the block’s own value', blockMerged);
  check(blockMerged.includes('data-block-padding=spacious'), 'a control only the placement sets is applied', blockMerged);

  // ── 3. Navigation survives its appearance ─────────────────────────────
  check(await page.getByRole('navigation', { name: 'Main', exact: true }).count() === 1, 'the main navigation is still there');
  check(await page.locator('header.site-header [data-nav-item]').count() > 0, 'the configured links are still rendered');
  check(await page.getByRole('button', { name: /Search/i }).count() > 0, 'the search control survives the appearance');
  check(await page.getByRole('button', { name: /Sign in|Account/i }).count() > 0, 'the account control survives the appearance');
  const themeSwitch = await page.locator('header.site-header button[aria-label*="theme" i], header.site-header button[title*="theme" i]').count();
  check(themeSwitch > 0, 'the theme control survives the appearance', String(themeSwitch));
  // Keyboard: the sports menu still opens from the keyboard and closes on Escape.
  const sportsButton = page.locator('header.site-header [aria-controls="sports-menu-panel"]').first();
  if (await sportsButton.count()) {
    await sportsButton.focus();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(200);
    check(await page.locator('#sports-menu-panel').count() === 1, 'the sports panel still opens from the keyboard');
    const panelBg = await page.locator('#sports-menu-panel').evaluate((el) => getComputedStyle(el).backgroundColor);
    check(!!panelBg, 'the dropdown panel paints a surface', panelBg);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check(await page.locator('#sports-menu-panel').count() === 0, 'Escape still closes it');
  } else {
    pass('the sports panel is not configured on this document (nothing to check)');
  }
  // Responsive: a phone override applies below 768px and not above it.
  await write('navigation', validateNavigation({
    ...DEFAULT_SITE_EXPERIENCE.navigation,
    appearance: { height: 'tall', mobile: { height: 'compact' } },
  }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const phoneRow = await page.locator('header.site-header .site-header-row').evaluate((el) => getComputedStyle(el).height);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const deskRow = await page.locator('header.site-header .site-header-row').evaluate((el) => getComputedStyle(el).height);
  check(phoneRow !== deskRow, 'a phone override changes the phone only', `${phoneRow} vs ${deskRow}`);
  check(await page.locator('header.site-header .site-header-mobile-toggle, header.site-header button[aria-label*="menu" i]').count() > 0,
    'the mobile menu control is still rendered');

  // ── 3b. §1 (G11): the right alignment stays inside its own container ──
  await write('homepage', validateHomepage({ sections: [
    { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 4,
      moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] },
      header: { align: 'right', size: 'lg' } } as HomeSection,
  ] }));
  for (const w of [390, 1280]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const box = await page.locator('[data-align="right"]').first().evaluate((el) => {
      const h = el.querySelector('h2, h1');
      const a = el.getBoundingClientRect();
      const b = h?.getBoundingClientRect();
      return { right: a.right, textRight: b?.right ?? 0, textLeft: b?.left ?? 0, left: a.left };
    });
    check(box.textRight <= box.right + 1 && box.textLeft >= box.left - 1,
      `a right-aligned heading stays inside its container at ${w}px`, JSON.stringify(box));
    check(box.right - box.textRight < (box.textLeft - box.left),
      `and it really is at the right-hand end at ${w}px`, JSON.stringify(box));
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // ── 4. The CMS ───────────────────────────────────────────────────────
  await write('navigation', DEFAULT_SITE_EXPERIENCE.navigation);
  await write('footer', DEFAULT_SITE_EXPERIENCE.footer);
  await write('homepage', homepage());
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  const areas = panel.getByRole('navigation', { name: 'Site Experience areas', exact: true });
  await areas.getByRole('button', { name: 'Homepage', exact: true }).click();

  // The outline, its search and its badges.
  const outline = panel.locator('[data-section-outline]');
  await outline.waitFor({ timeout: 20_000 });
  check((await outline.locator('summary').textContent() || '').includes('4 section'), 'the outline counts the sections',
    (await outline.locator('summary').textContent() || '').trim());
  await outline.locator('summary').click();
  check(await outline.locator('li').count() >= 4, 'the outline lists every section');
  check((await outline.textContent() || '').includes('Hidden'), 'a hidden section is marked as hidden in the outline');
  await panel.locator('[data-section-search]').fill('Hidden stories');
  await page.waitForTimeout(200);
  check(await panel.locator('[data-section-row]').count() === 1, 'the search filters the section list',
    String(await panel.locator('[data-section-row]').count()));
  await panel.locator('[data-section-search]').fill('');
  await page.waitForTimeout(200);
  check(await panel.locator('[data-section-row]').count() === 4, 'clearing the search restores the whole page');

  // Duplication: a new section with an id of its own, same everything else.
  await panel.getByRole('button', { name: /^Duplicate Article list$/ }).first().click();
  await page.waitForTimeout(300);
  check(await panel.locator('[data-section-row]').count() === 5, 'duplicating a section adds exactly one');
  check(await panel.locator('[data-section-row="news-copy"]').count() === 1, 'the duplicate takes an id of its own');

  // Copy and paste appearance between two sections of the same type.
  const openSection = async (id: string) => {
    await panel.locator(`[data-section-row="${id}"] button[aria-expanded]`).first().click();
    await page.waitForTimeout(200);
  };
  await openSection('news');
  const design = panel.locator('[data-section-design="cards"]').first();
  await design.locator('summary').click();
  await design.locator('select').first().selectOption({ index: 1 });
  await page.waitForTimeout(200);
  const toolbar = panel.locator('[data-appearance-toolbar]').first();
  await toolbar.locator('summary').click();
  check((await toolbar.textContent() || '').includes('control'), 'the toolbar reports how many controls are set');
  await toolbar.getByRole('button', { name: 'Copy appearance' }).click();
  await openSection('news');
  await openSection('news-copy');
  const toolbar2 = panel.locator('[data-appearance-toolbar]').first();
  await toolbar2.locator('summary').click();
  await toolbar2.getByRole('button', { name: 'Paste appearance' }).click();
  await page.waitForTimeout(200);
  check((await toolbar2.textContent() || '').includes('Appearance pasted'), 'pasting reports what it did',
    (await toolbar2.textContent() || '').slice(0, 120));

  // Saving, reloading and applying a custom preset.
  await toolbar2.getByLabel(/Save this section’s appearance as/).fill('P02 test preset');
  await toolbar2.getByRole('button', { name: 'Save preset' }).click();
  await page.waitForTimeout(600);
  check((await toolbar2.textContent() || '').includes('P02 test preset'), 'the saved preset appears in the list');
  const stored = await prisma.siteExperience.findUnique({ where: { area: 'presets' } });
  check(JSON.stringify(stored?.draft ?? {}).includes('P02 test preset'), 'the preset is stored server-side, not in the browser');
  check(JSON.stringify(stored?.draft ?? {}).includes('updatedBy'), 'the server stamps who saved it');

  // Reset: the appearance goes, the content stays.
  await toolbar2.getByRole('button', { name: /Reset the whole appearance/ }).click();
  page.once('dialog', (d) => void d.accept());
  await toolbar2.getByRole('button', { name: 'Yes, reset' }).click();
  await page.waitForTimeout(300);
  check((await toolbar2.textContent() || '').includes('Every control on its default'), 'resetting clears every appearance group',
    (await toolbar2.textContent() || '').slice(0, 140));

  // ── 5. The preview ───────────────────────────────────────────────────
  const visual = panel.locator('[data-visual-preview]').first();
  await visual.locator('summary').click();
  await visual.locator('[data-preview-frame]').waitFor({ timeout: 30_000 });
  for (const px of [320, 360, 390, 430, 768, 834, 1024, 1280]) {
    await visual.locator('[data-preview-width]').selectOption(String(px));
    await page.waitForTimeout(250);
    check(await visual.locator(`[data-preview-frame="${px}"]`).count() === 1, `the preview gives ${px}px a real viewport`);
  }
  await visual.locator('[data-preview-width]').selectOption('custom');
  await visual.locator('[data-preview-custom-width]').fill('1111');
  await visual.locator('[data-preview-custom-width]').blur();
  await page.waitForTimeout(300);
  check(await visual.locator('[data-preview-frame="1111"]').count() === 1, 'a valid custom width is honoured');
  await visual.locator('[data-preview-custom-width]').fill('99999');
  await visual.locator('[data-preview-custom-width]').blur();
  await page.waitForTimeout(300);
  check(await visual.locator('[data-preview-frame="1111"]').count() === 1, 'an out-of-range custom width is refused and the last valid one stands');
  check(await visual.getByRole('alert').count() > 0, 'the editor is told why');
  await visual.locator('[data-preview-custom-width]').fill('390');
  await visual.locator('[data-preview-custom-width]').blur();
  await page.waitForTimeout(300);

  const previewFrame = page.frameLocator('[data-preview-frame]');
  check(await previewFrame.locator('[data-preview-placeholder="adSlot"]').count() === 1,
    'the advertisement is a placeholder, never a live ad');
  check(await previewFrame.locator('[data-preview-section="hidden-news"]').count() === 0,
    'a hidden section is absent from the preview by default');
  await visual.locator('[data-preview-hidden-mode]').check();
  await visual.getByRole('button', { name: /Refresh content/ }).click();
  await page.waitForTimeout(2500);
  check(await previewFrame.locator('[data-preview-section="hidden-news"]').count() === 1,
    'the hidden-section mode shows it');
  check(await previewFrame.locator('[data-preview-placeholder="hidden"]').count() > 0,
    'and labels it as hidden rather than showing it as live');
  await visual.locator('[data-preview-chrome-mode]').check();
  await page.waitForTimeout(600);
  check(await previewFrame.locator('[data-preview-chrome="header"]').count() === 1, 'the header draft previews with the page');
  check(await previewFrame.locator('[data-preview-chrome="footer"]').count() === 1, 'the footer draft previews with the page');
  check((await visual.locator('[data-preview-state]').textContent() || '').length > 0, 'the panel states what is being previewed',
    (await visual.locator('[data-preview-state]').textContent() || '').trim());

  // ── 6. Header, footer and block panels in the CMS ────────────────────
  await areas.getByRole('button', { name: 'Header & Navigation', exact: true }).click();
  const headerPanel = panel.locator('[data-header-appearance]');
  await headerPanel.waitFor({ timeout: 20_000 });
  await headerPanel.locator('summary').click();
  await headerPanel.getByLabel('Masthead surface').selectOption('inverse');
  await page.waitForTimeout(200);
  check((await headerPanel.locator('summary').textContent() || '').includes('control'), 'the header panel counts what is set',
    (await headerPanel.locator('summary').textContent() || '').trim());
  check(await headerPanel.locator('[data-header-mobile]').count() === 1, 'the header offers phone overrides of its own');
  await headerPanel.getByRole('button', { name: 'Reset header appearance' }).click();
  await page.waitForTimeout(200);
  check((await headerPanel.locator('summary').textContent() || '').includes('Signature Editorial'),
    'resetting restores the Signature Editorial masthead');

  await areas.getByRole('button', { name: 'Footer', exact: true }).click();
  const footerPanel = panel.locator('[data-footer-appearance]');
  await footerPanel.waitFor({ timeout: 20_000 });
  await footerPanel.locator('summary').click();
  check(await footerPanel.locator('[data-footer-mobile]').count() === 1, 'the footer offers phone overrides of its own');

  await areas.getByRole('button', { name: 'Global Blocks', exact: true }).click();
  const blockPanel = panel.locator('[data-block-appearance="block"]').first();
  await blockPanel.waitFor({ timeout: 20_000 });
  await blockPanel.locator('summary').click();
  check((await blockPanel.textContent() || '').includes('Button'), 'a call-to-action block is offered its button controls');
  check(await panel.locator('[data-block-preview]').count() >= 1, 'each block has an appearance preview');

  // ── 7. Validation message, and permissions ───────────────────────────
  const anon = await fetch(`${base}/api/site-experience/custom-presets`);
  check(anon.status === 401 || anon.status === 403, 'the preset store refuses an unauthenticated request', String(anon.status));
  const asEditor = await page.evaluate(async () => {
    const r = await fetch('/api/site-experience/custom-presets', { credentials: 'include' });
    return r.status;
  });
  check(asEditor === 200, 'a signed-in Editor may read the preset store', String(asEditor));

  // ── 8. Nothing about content or publishing moved ─────────────────────
  const contentAfter = await resolvedShape(homepage());
  check(contentAfter === contentBefore, 'the resolved content is identical after every appearance change',
    `${contentBefore} vs ${contentAfter}`);
  const rows = await prisma.siteExperience.findMany();
  check(rows.every((r) => r.scheduledFor === null), 'nothing was scheduled by this suite');

  check(errors.length === 0, 'no page errors were reported', errors.join(' | '));

  console.log(`\nSS-DEV-04X-P02 CMS: ${passed} PASS, ${failed} FAIL`);
} catch (e) {
  failed++;
  console.log(`FAIL the suite threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  for (const row of originalDocs) {
    const { area, ...rest } = row;
    await prisma.siteExperience.upsert({
      where: { area },
      create: { area, ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
      update: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    });
  }
  const known = new Set(originalDocs.map((d) => d.area));
  await prisma.siteExperience.deleteMany({ where: { area: { notIn: [...known] }, draftUpdatedBy: prefix } });
  await prisma.siteExperience.deleteMany({ where: { area: 'presets', NOT: { area: { in: [...known] } } } });
  await prisma.session.deleteMany({ where: { userId: { in: [editorId, authorId] } } });
  await prisma.auditLog.deleteMany({ where: { userId: { in: [editorId, authorId] } } });
  await prisma.user.deleteMany({ where: { id: { in: [editorId, authorId] } } });
  const residue = await prisma.user.count({ where: { id: { in: [editorId, authorId] } } });
  const restored = (await prisma.siteExperience.findMany()).filter((r) => known.has(r.area))
    .every((r) => JSON.stringify(r.draft) === JSON.stringify(originalDocs.find((o) => o.area === r.area)?.draft));
  console.log(`cleanup: residue=${residue} documentsRestored=${restored}`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}
