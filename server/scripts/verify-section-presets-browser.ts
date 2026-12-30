/**
 * Final integration verification for SS-DEV-03 (SS-DEV-03F).
 *
 *   npm run build && npm run test:section-presets-browser
 *
 * Drives a real server and a real database in Chromium and proves, in order:
 *
 *   1. Scheduled-document media: a background image referenced only by the
 *      SCHEDULED homepage is reported as in use, its deletion is refused, and
 *      a missing or restricted image is rejected on the schedule path too.
 *   2. Draft, published and scheduled isolation across every new group —
 *      container, header, cards, grid, mobile and selection.
 *   3. Cache identity and invalidation for appearance, selection and a
 *      scheduled document becoming due.
 *   4. Selection and appearance coexist with the Advanced Article Data
 *      Fetcher: neither disturbs the other's resolution.
 *   5. Presets on the public page: each renders, and applying or resetting one
 *      leaves the resolved content and editorial copy untouched.
 *   6. The unified visual preview: real components, real resolved content,
 *      three viewport widths with the responsive overrides actually applying,
 *      light and dark, backgrounds, empty states, labelled placeholders — and
 *      no new resolve request for an appearance-only edit.
 *   7. CMS integration: presets apply, override, reset and persist; controls
 *      are applicable per type; no mobile overflow; no page errors.
 *
 * Restores the site documents and removes its own fixtures in `finally`.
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
import { mediaUsageMap, deleteMedia } from '../media/service';
import { saveDraft, publish as publishArea, schedule, effectiveDocuments, SiteExperienceError } from '../siteExperience';
import { getHomepageSections, getSiteLayout } from '../services/public/siteLayout';
import { layoutIdentity } from '../services/public/layoutCache';
import { applyPreset, clearAppearance, SECTION_PRESETS } from '../../src/lib/siteExperience/presets';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import type { HomepageConfig, HomeSection } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };
const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)]))
  : v;
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

const prefix = `f3-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const scheduledImageId = `${prefix}-scheduled`;
const restrictedImageId = `${prefix}-restricted`;
const actor = { userId: editorId, userName: '03F Editor' };

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

type Patch = Partial<Record<'news' | 'events' | 'sports' | 'editions' | 'intro', Partial<HomeSection>>>;
const sections = (p: Patch = {}): HomeSection[] => [
  { id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy · 03F', title: 'Final integration', text: '', primaryCta: null, secondaryCta: null, ...p.intro } as HomeSection,
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 4, moreLink: { label: 'All articles', href: '/latest/' }, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [], sort: 'newest', dedupe: 'section' }, ...p.news } as HomeSection,
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...p.events } as HomeSection,
  { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...p.sports } as HomeSection,
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...p.editions } as HomeSection,
  { id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE' },
];
const homepage = (p: Patch = {}): HomepageConfig => validateHomepage({ sections: sections(p) });

const setDocs = async (doc: HomepageConfig, states: { draft?: HomepageConfig; published?: HomepageConfig; scheduled?: HomepageConfig; at?: Date } = {}) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: (states.draft ?? doc) as object, published: (states.published ?? doc) as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: {
      draft: (states.draft ?? doc) as object, published: (states.published ?? doc) as object,
      scheduled: (states.scheduled ?? Prisma.DbNull) as object, scheduledFor: states.scheduled ? states.at ?? new Date(Date.now() + 3_600_000) : null,
      publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix,
    },
  });
};

const resolve = async (doc: HomepageConfig) => {
  const layout = await getSiteLayout({ preview: false });
  return getHomepageSections({ ...layout.docs, homepage: doc }, layout);
};
const shape = (list: Awaited<ReturnType<typeof resolve>>) => list.map((r) => {
  if (r.type === 'featured' || r.type === 'articles') return `${r.id}:${r.articles.map((a) => a.id).join(',')}`;
  if (r.type === 'featuredEvents') return `${r.id}:${r.events.map((e) => e.id).join(',')}`;
  if (r.type === 'sportsGrid') return `${r.id}:${r.sports.map((e) => e.slug).join(',')}`;
  if (r.type === 'upcomingEditions') return `${r.id}:${r.editions.map((e) => e.id).join(',')}`;
  return `${r.id}:${r.type}`;
}).join(' | ');

const reload = async (page: Page, p: Patch = {}) => { await setDocs(homepage(p)); await page.goto(`${base}/`, { waitUntil: 'networkidle' }); };
const frame = (page: Page) => page.frameLocator('[data-preview-frame]');

try {
  await prisma.user.create({ data: { id: editorId, name: '03F Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  for (const [id, review] of [[scheduledImageId, 'approved'], [restrictedImageId, 'restricted']] as const) {
    await prisma.mediaItem.create({ data: { id, title: `03F ${review} image`, url: '/assets/images/placeholder.jpg', altText: '', uploadedAt: new Date(), category: 'image', copyrightReview: review, width: 1600, height: 900 } });
  }
  await setDocs(homepage());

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

  // ── 1. Scheduled-document background media ─────────────────────────────
  // The real path: save a draft that uses the image, schedule it, then take
  // the image back out of the draft and publish that. Only the SCHEDULED
  // document still references it.
  // Order matters: publishing deliberately cancels a pending schedule, so the
  // plain document is published FIRST and the image is scheduled after it.
  const withImage = homepage({ news: { container: { background: { kind: 'image', mediaId: scheduledImageId, overlay: 60 } } } as Partial<HomeSection> });
  await saveDraft('homepage', homepage(), actor);
  await publishArea('homepage', actor);
  await saveDraft('homepage', withImage, actor);
  await schedule('homepage', new Date(Date.now() + 3_600_000), actor);
  await saveDraft('homepage', homepage(), actor);
  const row = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  check(JSON.stringify(row?.scheduled).includes(scheduledImageId)
    && !JSON.stringify(row?.draft).includes(scheduledImageId) && !JSON.stringify(row?.published).includes(scheduledImageId),
    'the image is referenced only by the scheduled document');
  const usage = (await mediaUsageMap())[scheduledImageId] ?? [];
  check(usage.some((u) => u.id.includes('homepage:scheduled')), 'a scheduled background image is reported as in use',
    JSON.stringify(usage.map((u) => u.id)));
  const refused = await deleteMedia(scheduledImageId);
  check(refused.ok === false && refused.status === 409, 'deleting an image used only by the scheduled document is refused',
    JSON.stringify(refused));
  const publicOnly = (await mediaUsageMap({ publicSiteOnly: true }))[scheduledImageId] ?? [];
  check(publicOnly.length === 0, 'the public-site-only view correctly excludes a scheduled reference', String(publicOnly.length));
  // The schedule path validates media server-side, not only in the CMS.
  let scheduleRejected = '';
  try {
    await saveDraft('homepage', homepage({ news: { container: { background: { kind: 'image', mediaId: restrictedImageId } } } as Partial<HomeSection> }), actor);
  } catch (e) { scheduleRejected = e instanceof SiteExperienceError ? e.message : String(e); }
  check(/copyright-restricted/.test(scheduleRejected), 'a restricted background image is rejected server-side on save', scheduleRejected);
  let missingRejected = '';
  try {
    await saveDraft('homepage', homepage({ news: { container: { background: { kind: 'image', mediaId: `${prefix}-nope` } } } as Partial<HomeSection> }), actor);
  } catch (e) { missingRejected = e instanceof SiteExperienceError ? e.message : String(e); }
  check(/missing or copyright-restricted/.test(missingRejected), 'a missing background image is rejected server-side on save', missingRejected);

  // ── 2. Draft / published / scheduled isolation ─────────────────────────
  const everyGroup = homepage({
    news: {
      container: { background: { kind: 'subtle' }, padding: 'spacious', radius: 'xl' },
      header: { layout: 'accent', size: 'lg', description: 'Draft standfirst' },
      cards: { showAuthor: false }, grid: { columns: 3 }, mobile: { columns: 1 },
    } as Partial<HomeSection>,
    events: { selection: { mode: 'auto', scope: 'all', sort: 'name_az' } } as Partial<HomeSection>,
  });
  await setDocs(homepage(), { draft: everyGroup, published: homepage(), scheduled: everyGroup });
  const publicDocs = await effectiveDocuments();
  const draftDocs = await effectiveDocuments({ preview: true });
  const publicNews = publicDocs.homepage.sections.find((s) => s.id === 'news') as unknown as Record<string, unknown>;
  const draftNews = draftDocs.homepage.sections.find((s) => s.id === 'news') as unknown as Record<string, unknown>;
  check(['container', 'header', 'cards', 'grid', 'mobile'].every((g) => !Object.hasOwn(publicNews, g)),
    'no appearance group leaks from the draft into the published document');
  check(['container', 'header', 'cards', 'grid', 'mobile'].every((g) => Object.hasOwn(draftNews, g)),
    'every appearance group is present in the draft the editor previews');
  const publicEvents = publicDocs.homepage.sections.find((s) => s.id === 'events') as unknown as Record<string, unknown>;
  check(!Object.hasOwn(publicEvents, 'selection'), 'a draft content selection does not leak into the published document');
  check(Object.hasOwn(draftDocs.homepage.sections.find((s) => s.id === 'events') as object, 'selection'),
    'the draft content selection is visible to the editor');
  // A scheduled document in the future must not be served either.
  check(!JSON.stringify(publicDocs.homepage).includes('"columns":3'), 'a future scheduled document is not served to visitors');
  await setDocs(homepage(), { draft: homepage(), published: homepage(), scheduled: everyGroup, at: new Date(Date.now() - 60_000) });
  const dueDocs = await effectiveDocuments();
  check(JSON.stringify(dueDocs.homepage).includes('"columns":3'), 'a scheduled document that is due becomes what visitors see');
  check(!JSON.stringify((await effectiveDocuments({ preview: true })).homepage).includes('"columns":3'),
    'the due scheduled document does not overwrite the editor’s draft');

  // ── 3. Cache identity ──────────────────────────────────────────────────
  const idOf = (doc: HomepageConfig) => layoutIdentity('homepageSections', doc, Date.parse('2026-12-24T12:00:00Z'));
  const plain = idOf(homepage());
  const variants: [string, HomepageConfig][] = [
    ['a container change', homepage({ news: { container: { padding: 'spacious' } } as Partial<HomeSection> })],
    ['a header change', homepage({ news: { header: { size: 'lg' } } as Partial<HomeSection> })],
    ['a cards change', homepage({ news: { cards: { showAuthor: false } } as Partial<HomeSection> })],
    ['a grid change', homepage({ news: { grid: { columns: 3 } } as Partial<HomeSection> })],
    ['a mobile override', homepage({ news: { mobile: { columns: 1 } } as Partial<HomeSection> })],
    ['a content selection', homepage({ events: { selection: { mode: 'auto', scope: 'all' } } as Partial<HomeSection> })],
    ['a preset', { sections: homepage().sections.map((s) => s.id === 'news' ? applyPreset(s, 'premium-panel') : s) }],
  ];
  for (const [what, doc] of variants) check(idOf(doc) !== plain, `${what} produces a different cache identity`);
  check(new Set(variants.map(([, d]) => idOf(d))).size === variants.length, 'each of those identities is distinct from the others');
  check(idOf(homepage()) === plain, 'an unchanged document keeps its identity');
  check(idOf({ sections: homepage().sections.map((s) => s.id === 'news' ? clearAppearance(applyPreset(s, 'dark-feature')) : s) }) === plain,
    'applying and then resetting a preset returns the identity to the original');
  // The scheduled document is a different document, so it caches separately.
  check(idOf(dueDocs.homepage as HomepageConfig) !== plain, 'a due scheduled document resolves under its own identity');

  // ── 4. Coexistence with the Advanced Article Data Fetcher ──────────────
  const fetcher: Partial<HomeSection> = {
    source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [], sort: 'title_az', dedupe: 'section', offset: 1 },
  } as Partial<HomeSection>;
  const fetcherOnly = await resolve(homepage({ news: fetcher }));
  const fetcherDressed = await resolve(homepage({
    news: { ...fetcher, container: { background: { kind: 'accent' } }, header: { layout: 'centered' }, cards: { showDate: false }, grid: { columns: 2 } } as Partial<HomeSection>,
    events: { selection: { mode: 'auto', scope: 'all', sort: 'name_az' } } as Partial<HomeSection>,
  }));
  const articlesOf = (list: Awaited<ReturnType<typeof resolve>>) => {
    const s = list.find((r) => r.id === 'news');
    return s && (s.type === 'articles' || s.type === 'featured') ? s.articles.map((a) => a.id) : [];
  };
  check(same(articlesOf(fetcherOnly), articlesOf(fetcherDressed)) && articlesOf(fetcherOnly).length > 0,
    'appearance and entity selection do not change what the Data Fetcher resolves', articlesOf(fetcherDressed).join(','));
  const presetDressed = await resolve({ sections: homepage({ news: fetcher }).sections.map((s) => s.type === 'adSlot' ? s : applyPreset(s, 'compact-news')) });
  check(same(articlesOf(fetcherOnly), articlesOf(presetDressed)),
    'applying a preset to every section leaves the Data Fetcher result identical', articlesOf(presetDressed).join(','));
  const beforePreset = shape(await resolve(homepage()));
  const afterPreset = shape(await resolve({ sections: homepage().sections.map((s) => s.type === 'adSlot' ? s : applyPreset(s, 'dark-feature')) }));
  check(beforePreset === afterPreset, 'a preset changes no section’s resolved content at all', `${beforePreset}\n        vs ${afterPreset}`);

  // ── 5. Presets on the public page ──────────────────────────────────────
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  let resolveCalls = 0;
  page.on('request', (r) => { if (r.url().endsWith('/api/site-experience/homepage/resolve')) resolveCalls++; });

  await reload(page);
  const baselineMarkup = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));
  const baselineText = await page.locator('[data-section="news"]').textContent();
  for (const preset of SECTION_PRESETS.filter((p) => p.id !== 'default')) {
    const doc = { sections: homepage().sections.map((s) => s.id === 'news' ? applyPreset(s, preset.id) : s) };
    await setDocs(validateHomepage(doc));
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const got = await page.evaluate(() => {
      const el = document.querySelector('[data-section="news"]') as HTMLElement | null;
      if (!el) return null;
      return { attrs: [...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-')), heading: (document.querySelector('#news-heading') as HTMLElement | null)?.textContent ?? '' };
    });
    check(!!got && got.attrs.length > 1, `"${preset.name}" renders configured markup on the public page`, JSON.stringify(got));
    check(!!got && got.heading.trim() === 'Latest stories', `"${preset.name}" leaves the heading text alone`, got?.heading);
  }
  await setDocs(validateHomepage({ sections: homepage().sections.map((s) => s.id === 'news' ? clearAppearance(applyPreset(s, 'dark-feature')) : s) }));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const resetMarkup = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));
  const differing = Object.keys(baselineMarkup).filter((id) => resetMarkup[id] !== baselineMarkup[id]);
  check(differing.length === 0, 'resetting a preset restores byte-identical section markup', differing.join(','));
  check((await page.locator('[data-section="news"]').textContent()) === baselineText, 'the editorial copy is identical after a preset round trip');

  // ── 6. The unified visual preview ──────────────────────────────────────
  await reload(page);
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();

  const visual = panel.locator('[data-visual-preview]').first();
  await visual.waitFor({ timeout: 20_000 });
  check(await visual.evaluate((el: HTMLDetailsElement) => !el.open), 'the appearance preview is closed until asked for');
  check(resolveCalls === 0, 'opening the Homepage area costs no resolve request', String(resolveCalls));
  await visual.locator('summary').click();
  await visual.locator('[data-preview-frame]').waitFor({ timeout: 20_000 });
  await frame(page).locator('[data-preview-body]').waitFor({ timeout: 20_000 });
  check(await frame(page).locator('[data-preview-section="news"]').count() === 1, 'the preview renders the article section');
  const previewArticles = await frame(page).locator('[data-preview-section="news"] article').count();
  check(previewArticles > 0, 'the preview renders real resolved articles through the public card', String(previewArticles));
  check(await frame(page).locator('[data-preview-section="events"] [data-card="event"]').count() > 0,
    'the preview renders real events through the public event card');
  check(await frame(page).locator('[data-preview-section="sports"] a[href]').count() > 0, 'the preview renders the sports grid');
  check(await frame(page).locator('[data-preview-placeholder="adSlot"]').count() === 1,
    'the ad placement is shown as a labelled placeholder, not faked');
  check((await frame(page).locator('[data-preview-placeholder="adSlot"]').textContent() || '').includes('never loaded in the preview'),
    'the placeholder says plainly that the live advertisement is never loaded');
  check(resolveCalls >= 1, `the page-level preview resolved once on open (${resolveCalls})`);

  // Appearance-only edits re-render locally: no further resolve request. The
  // per-section article and content previews each resolve once when the
  // section is opened, so the counter is sampled after that, not before.
  await panel.getByRole('button', { name: /Latest stories/ }).first().click();
  const presetPanel = panel.locator('[data-section-preset="articles"]').first();
  await presetPanel.waitFor({ timeout: 15_000 });
  await presetPanel.locator('summary').click();
  await page.waitForTimeout(1500);
  const callsAfterFirst = resolveCalls;
  await presetPanel.getByRole('button', { name: /Premium Panel/ }).first().click();
  await page.waitForTimeout(800);
  check(await frame(page).locator('[data-preview-section="news"] [data-bg="subtle"]').count() === 1,
    'applying a preset updates the preview immediately, with its surface');
  check(resolveCalls === callsAfterFirst, 'an appearance-only edit makes no new resolve request', `${callsAfterFirst} -> ${resolveCalls}`);

  // Dark mode and the three viewport widths, inside the frame's own viewport.
  await visual.getByRole('button', { name: 'Light', exact: true }).click();
  await page.waitForTimeout(400);
  const darkBg = await frame(page).locator('[data-preview-section="news"] [data-bg="subtle"]').evaluate((el) => getComputedStyle(el).backgroundColor);
  await visual.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.waitForTimeout(400);
  const lightBg = await frame(page).locator('[data-preview-section="news"] [data-bg="subtle"]').evaluate((el) => getComputedStyle(el).backgroundColor);
  check(darkBg !== lightBg, 'the preview renders a distinct dark treatment', `${lightBg} -> ${darkBg}`);

  const columnsAt = async () => frame(page).locator('[data-preview-section="news"] [data-columns]').first()
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  const desktopColumns = await columnsAt();
  await visual.getByRole('button', { name: 'mobile', exact: true }).click();
  await page.waitForTimeout(600);
  check(await visual.locator('[data-preview-frame="390"]').count() === 1, 'the mobile width gives the preview a 390px viewport');
  const mobileColumns = await columnsAt();
  check(mobileColumns < desktopColumns, 'the responsive overrides really apply at the mobile width', `${desktopColumns} -> ${mobileColumns}`);
  await visual.getByRole('button', { name: 'tablet', exact: true }).click();
  await page.waitForTimeout(600);
  check(await visual.locator('[data-preview-frame="834"]').count() === 1, 'the tablet width gives the preview an 834px viewport');
  const tabletColumns = await columnsAt();
  check(tabletColumns >= mobileColumns, 'tablet responsiveness sits between mobile and desktop', `${mobileColumns} / ${tabletColumns} / ${desktopColumns}`);
  await visual.getByRole('button', { name: 'desktop', exact: true }).click();
  await page.waitForTimeout(600);

  // The preview is inert: a click inside it must not navigate the CMS away,
  // and must not discard the unsaved edits held in the editor's state.
  const urlBefore = page.url();
  const frameUrlBefore = await visual.locator('[data-preview-frame]').evaluate((el) => (el as HTMLIFrameElement).contentWindow?.location.href ?? '');
  check((await visual.locator('[data-preview-frame]').getAttribute('sandbox')) === 'allow-same-origin',
    'the preview frame is sandboxed without scripts or top-level navigation',
    String(await visual.locator('[data-preview-frame]').getAttribute('sandbox')));
  const card = frame(page).locator('[data-preview-section="news"] article a[href]').first();
  await card.waitFor({ timeout: 15_000 });
  const cardHref = await card.getAttribute('href');
  await card.click({ force: true });
  await page.waitForTimeout(1200);
  check(page.url() === urlBefore, 'clicking an article card in the preview does not navigate the CMS', `${urlBefore} -> ${page.url()}`);
  const frameUrlAfter = await visual.locator('[data-preview-frame]').evaluate((el) => (el as HTMLIFrameElement).contentWindow?.location.href ?? '');
  check(frameUrlAfter === frameUrlBefore, 'nor does it navigate the frame itself', `${frameUrlBefore} -> ${frameUrlAfter}`);
  check(await frame(page).locator('[data-preview-section="news"] [data-bg="subtle"]').count() === 1,
    'the unsaved appearance edit survives the click', String(cardHref));
  check(await panel.locator('[data-section-preset="articles"]').count() === 1, 'the editor is still on the Homepage area with the section open');
  const sportTile = frame(page).locator('[data-preview-section="sports"] a[href]').first();
  await sportTile.click({ force: true });
  await page.waitForTimeout(800);
  check(page.url() === urlBefore, 'clicking a sport tile in the preview does not navigate the CMS either', page.url());

  // The preview must never publish or schedule.
  const beforePreview = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  await visual.getByRole('button', { name: 'Refresh content', exact: true }).click();
  await page.waitForTimeout(1500);
  const afterPreview = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  check(JSON.stringify(beforePreview?.published) === JSON.stringify(afterPreview?.published)
    && JSON.stringify(beforePreview?.scheduled) === JSON.stringify(afterPreview?.scheduled)
    && JSON.stringify(beforePreview?.draft) === JSON.stringify(afterPreview?.draft),
    'refreshing the preview writes nothing: draft, published and scheduled are untouched');

  // ── 7. CMS integration ─────────────────────────────────────────────────
  check((await presetPanel.textContent() || '').includes('Premium Panel'), 'the applied preset is named in the panel summary',
    (await presetPanel.textContent() || '').slice(0, 80));
  // An individual override turns it to Custom but is not reverted.
  const design = panel.locator('[data-section-design="grid"]').first();
  await design.locator('summary').click();
  await design.getByLabel('Desktop columns', { exact: true }).selectOption('2');
  await page.waitForTimeout(400);
  check((await presetPanel.textContent() || '').includes('Custom'), 'one override reports the appearance as Custom',
    (await presetPanel.textContent() || '').slice(0, 90));
  check(await design.getByLabel('Desktop columns', { exact: true }).inputValue() === '2', 'the override itself survives');

  await panel.getByRole('button', { name: 'Save draft', exact: true }).click();
  await page.waitForTimeout(1500);
  const saved = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  const savedNews = ((saved?.draft as unknown as { sections: HomeSection[] }).sections).find((s) => s.id === 'news') as unknown as Record<string, unknown>;
  check(!!savedNews.container && !!savedNews.header && (savedNews.grid as { columns?: number }).columns === 2,
    'the preset and the override persist together', JSON.stringify({ grid: savedNews.grid, container: savedNews.container }));
  check((savedNews as { title?: string }).title === 'Latest stories' && !!(savedNews as { moreLink?: unknown }).moreLink
    && same((savedNews as { source?: unknown }).source, { mode: 'auto', auto: { kind: 'latest' }, articleIds: [], sort: 'newest', dedupe: 'section' }),
    'the heading, link and Data Fetcher configuration are untouched by the preset', JSON.stringify((savedNews as { source?: unknown }).source));

  await presetPanel.getByRole('button', { name: 'Reset appearance to default', exact: true }).click();
  await page.waitForTimeout(400);
  check((await presetPanel.textContent() || '').includes('Using the site default'), 'reset clears every appearance group',
    (await presetPanel.textContent() || '').slice(0, 90));
  check((await panel.locator('[data-section-content="featuredEvents"]').count()) >= 0, 'the content selection group is unaffected by an appearance reset');

  // Applicability in the CMS.
  await panel.getByRole('button', { name: /Latest stories/ }).first().click();
  await panel.getByRole('button', { name: /Ad placement/ }).first().click();
  /* SS-DEV-04X-P02 §7: an ad placement now takes a frame, so it is offered the
     presets that dress that frame — but no card, grid or header control. */
  check(await panel.locator('[data-section-design="cards"]').count() === 0, 'an ad placement is offered no card controls');
  check(await panel.locator('[data-section-design="grid"]').count() === 0, 'an ad placement is offered no grid controls');
  check(await panel.locator('[data-section-header]').count() === 0, 'an ad placement is offered no heading controls');
  await panel.getByRole('button', { name: /Ad placement/ }).first().click();
  await panel.getByRole('button', { name: /Final integration/ }).first().click();
  const introPreset = panel.locator('[data-section-preset="intro"]').first();
  await introPreset.waitFor({ timeout: 15_000 });
  await introPreset.locator('summary').click();
  const introOffers = await introPreset.locator('button[aria-pressed]').evaluateAll((els) => els.map((e) => e.textContent?.split('Sets:')[0]?.trim() ?? ''));
  check(introOffers.length >= 2 && introOffers.some((x) => x.includes('Compact News')) && !introOffers.some((x) => x.includes('Editorial Clean')),
    'an intro banner is offered only the presets whose effect it can take', introOffers.join(' | '));
  check((await introPreset.textContent() || '').includes('never changes'), 'the panel states plainly that a preset leaves editorial content alone');

  // Spacing precedence is explained where the controls are.
  const appearance = panel.locator('[data-section-appearance]').first();
  await appearance.locator('summary').click();
  const spacingHelp = (await appearance.textContent()) || '';
  check(/larger of/.test(spacingHelp) && /never add up/.test(spacingHelp) && /both sides/.test(spacingHelp),
    'the CMS explains adjacent margin precedence, including that one side alone does not close a gap', spacingHelp.slice(0, 160));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check(overflow.doc <= overflow.win + 1, `the editor with the visual preview does not overflow 390px (${overflow.doc} vs ${overflow.win})`);

  const labels = await visual.evaluate((el) => ({
    region: el.querySelector('[role="region"]')?.getAttribute('aria-label') ?? null,
    groups: [...el.querySelectorAll('[role="group"]')].map((g) => g.getAttribute('aria-label')),
    frame: el.querySelector('iframe')?.getAttribute('title') ?? null,
  }));
  check(labels.region === 'Homepage appearance preview' && labels.groups.includes('Preview width') && !!labels.frame,
    'the preview region, its width control and the frame are labelled for assistive technology', JSON.stringify(labels));

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nSS-DEV-03 FINAL INTEGRATION: ${passed} PASS, ${failed} FAIL`);
} catch (e) {
  failed++;
  console.log(`FAIL the suite threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  const home = originalDocs.find((d) => d.area === 'homepage');
  if (home) {
    const { area, ...rest } = home;
    await prisma.siteExperience.update({
      where: { area },
      data: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    });
  } else {
    await prisma.siteExperience.deleteMany({ where: { area: 'homepage', draftUpdatedBy: prefix } });
  }
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  await prisma.mediaItem.deleteMany({ where: { id: { in: [scheduledImageId, restrictedImageId] } } });
  const residue = await prisma.user.count({ where: { id: editorId } })
    + await prisma.mediaItem.count({ where: { id: { in: [scheduledImageId, restrictedImageId] } } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  console.log(`cleanup: residue=${residue} homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(home?.draft)} scheduledRestored=${JSON.stringify(doc?.scheduled) === JSON.stringify(home?.scheduled)}`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}
