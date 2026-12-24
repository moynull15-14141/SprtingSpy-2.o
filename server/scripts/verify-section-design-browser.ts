/**
 * Browser verification of the advanced section appearance (SS-DEV-03D).
 *
 *   npm run test:section-design-browser
 *
 * Drives a real server and a real database in Chromium. Publishes a homepage
 * carrying every section type and proves, in order:
 *
 *   1. With no 03D configuration the public markup is unchanged — captured as a
 *      baseline, including the ad placement and the global block.
 *   2. Background surfaces, gradients and images render, in light and dark, with
 *      readable contrast, and an unusable image falls back safely.
 *   3. Card variants, metadata toggles and no-image arrangements take effect.
 *   4. Desktop columns and gaps, tablet responsiveness, mobile overrides and
 *      mobile visibility behave, with no horizontal overflow at 390px.
 *   5. Section and header alignment never reach a card's interior (D.1), a
 *      global block honours the container without changing its interior (D.2),
 *      and the ad placement is untouched (D.3).
 *   6. Media integrity: a background image is reported as in use, deletion is
 *      refused, and a missing or restricted image is rejected server-side.
 *   7. Removing every 03D key restores byte-identical markup.
 *   8. The four CMS groups offer only applicable controls and reset cleanly.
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
import { saveDraft, SiteExperienceError } from '../siteExperience';
import type { BlocksConfig, HomepageConfig, HomeSection, SectionCards, SectionContainer, SectionGrid, SectionMobile } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };
const prefix = `d3-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const okImageId = `${prefix}-ok`;
const restrictedImageId = `${prefix}-restricted`;
const blockId = `${prefix.replace(/[^a-z0-9-]/g, '')}-block`.slice(0, 40);

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

/** Per-section 03D configuration, applied only where a test asks for it. */
type Design = { container?: SectionContainer; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile };
type Designs = Partial<Record<'intro' | 'hero' | 'lead' | 'news' | 'events' | 'sports' | 'editions' | 'promo', Design>>;

const sections = (d: Designs): HomeSection[] => [
  { id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy · 03D', title: 'Appearance parity check', text: '', primaryCta: null, secondaryCta: null, ...d.intro },
  { id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'grid', count: 2, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...d.hero },
  { id: 'lead', type: 'articles', enabled: true, eyebrow: 'Lead', title: 'Lead grid section', layout: 'lead-grid', count: 3, moreLink: { label: 'All articles', href: '/latest/' }, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...d.lead },
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 2, moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...d.news },
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...d.events },
  { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...d.sports },
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...d.editions },
  { id: 'promo', type: 'block', enabled: true, blockId, ...d.promo },
  { id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE' },
];
const homepage = (d: Designs = {}): HomepageConfig => ({ sections: sections(d) });
const blocks: BlocksConfig = {
  items: [{ id: blockId, name: '03D promo block', type: 'message', enabled: true, title: 'Promo block title', text: 'Promo block body copy.', cta: null, articleId: '', placements: ['homepage'], startAt: null, endAt: null }],
};

const publishArea = async (area: string, doc: object) => {
  await prisma.siteExperience.upsert({
    where: { area },
    create: { area, draft: doc, published: doc, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc, published: doc, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};
const publish = (doc: HomepageConfig) => publishArea('homepage', doc as object);

const sectionMarkup = async (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));
const sectionText = async (page: Page, id: string) => (await page.locator(`[data-section="${id}"]`).textContent()) ?? '';
const reload = async (page: Page, doc: HomepageConfig) => { await publish(doc); await page.goto(`${base}/`, { waitUntil: 'networkidle' }); };
/**
 * WCAG relative luminance of a computed colour. Tailwind v4 emits wide-gamut
 * colours, so getComputedStyle returns `lab(L a b)` as well as `rgb(...)`.
 * CIE L* is a function of relative luminance alone, so it converts exactly.
 */
const luminance = (colour: string) => {
  const nums = (colour.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  if (colour.startsWith('lab')) {
    const L = nums[0] ?? 0;
    return L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3;
  }
  const [r, g, b] = nums.slice(0, 3).map((n) => {
    const c = n / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

try {
  await prisma.user.create({ data: { id: editorId, name: '03D Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  for (const [id, review] of [[okImageId, 'approved'], [restrictedImageId, 'restricted']] as const) {
    await prisma.mediaItem.create({ data: { id, title: `03D ${review} image`, url: '/assets/images/placeholder.jpg', altText: '', uploadedAt: new Date(), category: 'image', copyrightReview: review, width: 1600, height: 900 } });
  }
  await publishArea('blocks', blocks as object);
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

  // ── 1. Baseline: no 03D configuration anywhere ─────────────────────────
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const baseline = await sectionMarkup(page);
  const rendered = Object.keys(baseline);
  pass(`the homepage rendered ${rendered.length} sections: ${rendered.join(', ')}`);
  assert(rendered.includes('news') && rendered.includes('lead'), `both article sections must render; got ${rendered.join(', ')}`);
  const blockSel = `[data-block-id="${blockId}"]`;
  check(await page.locator(blockSel).count() === 1, 'the global block rendered');
  check(!rendered.includes('promo'), 'an unconfigured global block renders bare, with no section wrapper of its own');
  const baselineAd = await page.locator('[data-ad-slot], [data-section="ad"]').count();
  const baselineBlockHtml = await page.locator(blockSel).first().innerHTML();
  const noShell = await page.evaluate(() =>
    [...document.querySelectorAll('[data-section]')].filter((el) => [...el.attributes].some((a) => a.name.startsWith('data-bg') || a.name.startsWith('data-mobile'))).length);
  check(noShell === 0, 'no section carries a background or mobile attribute without configuration', `${noShell} did`);

  // ── 2. Background and surface ──────────────────────────────────────────
  const surfaces: Record<string, string> = {};
  for (const kind of ['surface', 'subtle', 'inverse', 'accent'] as const) {
    await reload(page, homepage({ news: { container: { background: { kind } } } }));
    const got = await page.evaluate(() => {
      const el = document.querySelector('[data-section="news"]') as HTMLElement;
      const h2 = document.querySelector('#news-heading') as HTMLElement;
      const bg = getComputedStyle(el).backgroundColor, text = getComputedStyle(h2).color;
      document.documentElement.classList.add('dark');
      const darkBg = getComputedStyle(el).backgroundColor, darkText = getComputedStyle(h2).color;
      document.documentElement.classList.remove('dark');
      return { attr: el.getAttribute('data-bg'), bg, text, darkBg, darkText };
    });
    surfaces[kind] = got.bg;
    check(got.attr === kind, `the ${kind} surface is emitted as a data attribute`, String(got.attr));
    check(!/rgba\(0, 0, 0, 0\)/.test(got.bg), `the ${kind} surface paints a background in light mode`, got.bg);
    check(got.darkBg !== got.bg, `the ${kind} surface has a distinct dark treatment`, `${got.bg} -> ${got.darkBg}`);
    const light = contrast(got.bg, got.text), dark = contrast(got.darkBg, got.darkText);
    check(light >= 4.5 && dark >= 4.5, `the ${kind} surface keeps readable heading contrast`,
      `light ${light.toFixed(1)}:1 (${got.bg} / ${got.text}), dark ${dark.toFixed(1)}:1 (${got.darkBg} / ${got.darkText})`);
  }
  check(new Set(Object.values(surfaces)).size === 4, 'the four surface roles are visually distinct', JSON.stringify(surfaces));

  for (const gradient of ['warm', 'cool', 'fade'] as const) {
    await reload(page, homepage({ news: { container: { background: { kind: 'surface', gradient } } } }));
    const layer = await page.evaluate(() => {
      const el = document.querySelector('[data-section="news"]') as HTMLElement;
      const first = el.firstElementChild as HTMLElement | null;
      return { attr: el.getAttribute('data-gradient'), image: first ? getComputedStyle(first).backgroundImage : '', hidden: first?.getAttribute('aria-hidden') };
    });
    check(layer.attr === gradient && /gradient/.test(layer.image), `the ${gradient} gradient renders a decorative layer`, JSON.stringify(layer));
    check(layer.hidden === 'true', `the ${gradient} gradient layer is hidden from assistive technology`);
  }

  // A real, usable background image.
  await reload(page, homepage({ news: { container: { background: { kind: 'image', mediaId: okImageId, overlay: 60, zoom: 120, focalX: 25, focalY: 75 } } } }));
  const imageLayer = await page.evaluate(() => {
    const el = document.querySelector('[data-section="news"]') as HTMLElement;
    const img = el.querySelector('img') as HTMLImageElement | null;
    const style = (el as HTMLElement).getAttribute('style') ?? '';
    const cs = img ? getComputedStyle(img) : null;
    return { attr: el.getAttribute('data-bg'), style, hasImage: !!img, objectPosition: cs?.objectPosition, transform: cs?.transform, alt: img?.getAttribute('alt') };
  });
  check(imageLayer.attr === 'image' && imageLayer.hasImage, 'a background image renders a picture layer');
  check(imageLayer.alt === '', 'the background image is decorative (empty alt)');
  check(/--focal-x:\s*25%/.test(imageLayer.style) && /--focal-y:\s*75%/.test(imageLayer.style), 'focal positioning is a typed custom property, not a composed style', imageLayer.style);
  check(/--scrim:\s*0?\.6/.test(imageLayer.style), 'the overlay is a typed custom property', imageLayer.style);
  check(imageLayer.objectPosition === '25% 75%', 'the focal point is applied to the image', String(imageLayer.objectPosition));
  check(imageLayer.transform !== 'none', 'the zoom is applied to the image', String(imageLayer.transform));
  check(!/[;:]\s*(background|color)\s*:/.test(imageLayer.style), 'no colour or background string is composed into the inline style', imageLayer.style);

  // An image that cannot be served falls back to the surface role rather than breaking.
  await reload(page, homepage({ news: { container: { background: { kind: 'image', mediaId: `${prefix}-missing` } } } }));
  const fallback = await page.evaluate(() => {
    const el = document.querySelector('[data-section="news"]') as HTMLElement;
    return { attr: el.getAttribute('data-bg'), images: el.querySelectorAll(':scope > [aria-hidden="true"] img').length, bg: getComputedStyle(el).backgroundColor, headingVisible: !!document.querySelector('#news-heading') };
  });
  check(fallback.attr === 'image' && fallback.images === 0, 'an unavailable background image renders no picture layer', JSON.stringify(fallback));
  check(fallback.headingVisible && !/rgba\(0, 0, 0, 0\)/.test(fallback.bg), 'the section still renders on its surface role when the image is unavailable', fallback.bg);

  // ── 3. Card appearance ─────────────────────────────────────────────────
  const beforeCards = await sectionText(page, 'news');
  await reload(page, homepage({ news: { cards: { showAuthor: false, showDate: false, showReadingTime: false, showSport: false, showType: false } } }));
  const strippedMeta = await page.evaluate(() => {
    const el = document.querySelector('[data-section="news"]') as HTMLElement;
    return { cards: el.querySelectorAll('article').length, text: el.textContent ?? '' };
  });
  check(strippedMeta.cards > 0, 'the cards still render with every metadata item hidden');
  check(!/min read/.test(strippedMeta.text), 'reading time can be hidden');
  check(beforeCards.length > strippedMeta.text.length, 'hiding metadata removes text from the card', `${beforeCards.length} -> ${strippedMeta.text.length}`);

  await reload(page, homepage({ news: { cards: { showImage: false, showExcerpt: false } } }));
  const noImage = await page.evaluate(() => {
    const el = document.querySelector('[data-section="news"]') as HTMLElement;
    const card = el.querySelector('article') as HTMLElement;
    return { images: el.querySelectorAll('article img').length, cards: el.querySelectorAll('article').length, height: card?.getBoundingClientRect().height ?? 0, paragraphs: el.querySelectorAll('article p').length };
  });
  check(noImage.images === 0 && noImage.cards > 0, 'a standard card can render with no image at all');
  check(noImage.height > 40, 'a no-image card still has a real height, not a collapsed box', `${noImage.height}px`);

  await reload(page, homepage({ lead: { cards: { showImage: false } } }));
  const leadNoImage = await page.evaluate(() => {
    const el = document.querySelector('[data-section="lead"]') as HTMLElement;
    const card = el.querySelector('article') as HTMLElement;
    const text = card?.querySelector('div') as HTMLElement;
    return { images: card?.querySelectorAll('img').length ?? 0, cardWidth: card?.getBoundingClientRect().width ?? 0, textWidth: text?.getBoundingClientRect().width ?? 0 };
  });
  check(leadNoImage.images === 0, 'a lead card can render with no image');
  check(leadNoImage.textWidth > leadNoImage.cardWidth * 0.8, 'a lead card with no image gives its text the full width', `${leadNoImage.textWidth} of ${leadNoImage.cardWidth}`);

  for (const [aspect, ratio] of [['square', 1], ['4-3', 4 / 3], ['16-9', 16 / 9]] as const) {
    await reload(page, homepage({ news: { cards: { aspect } } }));
    const box = await page.evaluate(() => {
      const img = document.querySelector('[data-section="news"] article img') as HTMLElement;
      const frame = img?.parentElement as HTMLElement;
      const r = frame?.getBoundingClientRect();
      return r ? { w: r.width, h: r.height } : null;
    });
    check(!!box && Math.abs(box.w / box.h - ratio) < 0.08, `the ${aspect} image shape is applied`, box ? `${(box.w / box.h).toFixed(2)} vs ${ratio.toFixed(2)}` : 'no image');
  }

  await reload(page, homepage({ news: { cards: { variant: 'compact' } } }));
  check(await page.locator('[data-section="news"] article img').count() === 0 && await page.locator('[data-section="news"] article').count() > 0,
    'the compact card variant can be chosen for a card grid');

  await reload(page, homepage({ events: { cards: { showDescription: false, showVenue: false } }, sports: { cards: { showTagline: false, showEventCount: false, showArticleCount: false } }, editions: { cards: { showVenue: false, showPurse: false, showDates: false } } }));
  check(!(await sectionText(page, 'events')).includes('Permanent Venue'), 'an event card can hide its venue row');
  check(!(await sectionText(page, 'sports')).includes('Articles'), 'a sport tile can hide its article count');
  check(!/\bVenue:|Purse:|Dates:/.test(await sectionText(page, 'editions')), 'an edition card can hide its venue, purse and dates');
  check(await page.locator('[data-section="events"] [data-card="event"]').count() > 0
    && await page.locator('[data-section="sports"] a').count() > 0
    && await page.locator('[data-section="editions"] a').count() > 0,
    'every card type still renders with its metadata hidden');

  // ── 4. Grid, gaps and responsive behaviour ─────────────────────────────
  for (const columns of [2, 3, 4] as const) {
    await reload(page, homepage({ sports: { grid: { columns } } }));
    const tracks = await page.evaluate(() => {
      const grid = document.querySelector('[data-section="sports"] [data-columns]') as HTMLElement;
      return grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0;
    });
    check(tracks === columns, `${columns} desktop columns are applied`, `${tracks} tracks`);
  }
  for (const [gap, px] of [['tight', 16], ['normal', 24], ['loose', 32]] as const) {
    await reload(page, homepage({ sports: { grid: { gap } } }));
    const got = await page.evaluate(() => {
      const grid = document.querySelector('[data-section="sports"] [data-gap]') as HTMLElement;
      return grid ? getComputedStyle(grid).rowGap : '';
    });
    check(parseFloat(got) === px, `the ${gap} grid gap is ${px}px`, got);
  }

  const responsive = homepage({
    sports: { grid: { columns: 4 }, mobile: { columns: 1, gap: 'tight' } },
    news: { container: { padding: 'spacious' }, mobile: { padding: 'none', spaceAbove: 'none', align: 'center' } },
    editions: { mobile: { hidden: true } },
  });
  await reload(page, responsive);
  const desktopTracks = await page.evaluate(() => getComputedStyle(document.querySelector('[data-section="sports"] [data-columns]') as HTMLElement).gridTemplateColumns.split(' ').length);
  check(desktopTracks === 4, 'the desktop column count holds at 1366px', String(desktopTracks));
  // Tablet keeps the automatic arrangement: the desktop override starts at 1024px.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForTimeout(150);
  const tablet = await page.evaluate(() => ({
    sports: getComputedStyle(document.querySelector('[data-section="sports"] [data-columns]') as HTMLElement).gridTemplateColumns.split(' ').length,
    editionsVisible: getComputedStyle(document.querySelector('[data-section="editions"]') as HTMLElement).display !== 'none',
  }));
  check(tablet.sports === 3, 'tablet width keeps the automatic three-up arrangement', String(tablet.sports));
  check(tablet.editionsVisible, 'a section hidden on phones is still visible on a tablet');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  const mobile = await page.evaluate(() => {
    const sports = document.querySelector('[data-section="sports"] [data-mobile-columns]') as HTMLElement;
    const news = document.querySelector('[data-section="news"]') as HTMLElement;
    const editions = document.querySelector('[data-section="editions"]') as HTMLElement;
    const card = document.querySelector('[data-section="news"] article') as HTMLElement;
    return {
      tracks: getComputedStyle(sports).gridTemplateColumns.split(' ').length,
      gap: getComputedStyle(sports).rowGap,
      padding: getComputedStyle(news).padding,
      marginTop: getComputedStyle(news).marginBlockStart,
      align: getComputedStyle(news).textAlign,
      cardAlign: card ? getComputedStyle(card).textAlign : null,
      editionsDisplay: getComputedStyle(editions).display,
      editionsPresent: !!editions,
      overflow: { doc: document.documentElement.scrollWidth, win: window.innerWidth },
    };
  });
  check(mobile.tracks === 1, 'the mobile column override is applied', String(mobile.tracks));
  check(parseFloat(mobile.gap) === 16, 'the mobile grid gap override is applied', mobile.gap);
  check(parseFloat(mobile.padding) === 0, 'the mobile padding override is applied', mobile.padding);
  check(parseFloat(mobile.marginTop) === 0, 'the mobile spacing override is applied', mobile.marginTop);
  check(mobile.align === 'center', 'the mobile alignment override is applied', mobile.align);
  check(mobile.cardAlign !== 'center', 'a mobile alignment override does not reach a card interior', String(mobile.cardAlign));
  check(mobile.editionsPresent && mobile.editionsDisplay === 'none', 'a section hidden on phones is still served and indexed, only hidden by stylesheet');
  check(mobile.overflow.doc <= mobile.overflow.win + 1, `no horizontal overflow at 390px (${mobile.overflow.doc} vs ${mobile.overflow.win})`);

  // A mobile crop overrides the desktop focal point, below the breakpoint only.
  await reload(page, homepage({ news: { container: { background: { kind: 'image', mediaId: okImageId, focalX: 10, focalY: 10 } }, mobile: { focalX: 90, focalY: 90 } } }));
  const cropMobile = await page.evaluate(() => getComputedStyle(document.querySelector('[data-section="news"] img') as HTMLElement).objectPosition);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.waitForTimeout(150);
  const cropDesktop = await page.evaluate(() => getComputedStyle(document.querySelector('[data-section="news"] img') as HTMLElement).objectPosition);
  check(cropMobile === '90% 90%', 'the mobile focal point applies on a phone', cropMobile);
  check(cropDesktop === '10% 10%', 'the desktop focal point is unaffected by the mobile override', cropDesktop);

  // ── 5. Carried-forward limitations ─────────────────────────────────────
  await reload(page, homepage({ events: { container: { align: 'center' } } }));
  const alignment = await page.evaluate(() => {
    const section = document.querySelector('[data-section="events"]') as HTMLElement;
    const header = section.querySelector(':scope > div') as HTMLElement;
    const card = section.querySelector('[data-card="event"]') as HTMLElement;
    const row = card?.querySelector('div > span') as HTMLElement;
    return { section: getComputedStyle(section).textAlign, header: getComputedStyle(header).textAlign, card: card ? getComputedStyle(card).textAlign : null, row: row ? getComputedStyle(row).textAlign : null };
  });
  check(alignment.section === 'center' && alignment.header === 'center', 'centring a section centres its own text', JSON.stringify(alignment));
  check(alignment.card === 'start' || alignment.card === 'left', 'an event card interior keeps its own alignment (D.1)', String(alignment.card));

  await reload(page, homepage({ promo: { container: { padding: 'spacious', radius: 'lg', border: 'standard' }, mobile: { padding: 'none' } } }));
  const blockShell = await page.evaluate(() => {
    const el = document.querySelector('[data-section="promo"]') as HTMLElement | null;
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { padding: cs.padding, radius: cs.borderRadius, border: cs.borderTopWidth, inner: el.innerHTML };
  });
  check(!!blockShell && parseFloat(blockShell.padding) > 0 && parseFloat(blockShell.radius) > 0 && parseFloat(blockShell.border) > 0,
    'a global block honours the shared container controls (D.2)', JSON.stringify({ ...blockShell, inner: undefined }));
  const wrappedBlockHtml = await page.locator(blockSel).first().innerHTML();
  check(wrappedBlockHtml === baselineBlockHtml, 'the global block interior is byte-identical inside the container (D.2)');

  const adAfter = await page.locator('[data-ad-slot], [data-section="ad"]').count();
  check(adAfter === baselineAd, 'the ad placement is untouched by section appearance (D.3)', `${baselineAd} -> ${adAfter}`);

  // ── 6. Media integrity ─────────────────────────────────────────────────
  await publish(homepage({ news: { container: { background: { kind: 'image', mediaId: okImageId } } } }));
  const usage = (await mediaUsageMap())[okImageId] ?? [];
  check(usage.some((u) => u.id.includes(':background')), 'a section background image is reported as in use', JSON.stringify(usage));
  check(usage.some((u) => u.title.includes('(background)')), 'usage reporting names it as a background image', JSON.stringify(usage.map((u) => u.title)));
  check(usage.length >= 2, 'it is reported for both the draft and the published document', `${usage.length} place(s)`);
  const refused = await deleteMedia(okImageId);
  check(refused.ok === false && refused.status === 409, 'deletion is refused while a section background uses the image', JSON.stringify(refused));
  const still = await prisma.mediaItem.count({ where: { id: okImageId } });
  check(still === 1, 'the refused deletion left the image in place');

  const actor = { userId: editorId, userName: '03D Editor' };
  const saveError = async (doc: HomepageConfig): Promise<string | null> => {
    try { await saveDraft('homepage', doc, actor); return null; } catch (e) { return e instanceof SiteExperienceError ? e.message : `unexpected: ${String(e)}`; }
  };
  const missing = await saveError(homepage({ news: { container: { background: { kind: 'image', mediaId: `${prefix}-nope` } } } }));
  check(!!missing && missing.includes('section background image'), 'a missing background image is rejected server-side', String(missing));
  const restricted = await saveError(homepage({ news: { container: { background: { kind: 'image', mediaId: restrictedImageId } } } }));
  check(!!restricted && restricted.includes('section background image'), 'a copyright-restricted background image is rejected server-side', String(restricted));
  const banner = await saveError({ sections: sections({}).map((s) => (s.type === 'intro' ? { ...s, appearance: { style: 'stadium', height: 'standard', textSize: 'standard', width: 'medium', align: 'preset', vertical: 'preset', overlay: 50, focalX: 50, focalY: 50, mobileFocalX: 50, mobileFocalY: 50, zoom: 100, mediaId: restrictedImageId } } as HomeSection : s)) });
  check(!!banner && banner.includes('banner image'), 'a restricted banner image still reports the banner message', String(banner));
  check(await saveError(homepage({ news: { container: { background: { kind: 'image', mediaId: okImageId } } } })) === null, 'a usable background image saves');

  // ── 7. Reset: byte-identical to the baseline ───────────────────────────
  await reload(page, homepage());
  const after = await sectionMarkup(page);
  const differing = rendered.filter((id) => after[id] !== baseline[id]);
  check(differing.length === 0 && Object.keys(after).length === rendered.length,
    'removing every 03D key restores byte-identical section markup',
    differing.length ? `differs: ${differing.join(', ')}` : '');
  for (const id of differing.slice(0, 2)) console.log(`        ${id} before: ${baseline[id].slice(0, 300)}\n        ${id} after:  ${(after[id] ?? '').slice(0, 300)}`);
  const blockAfter = await page.locator(blockSel).first().innerHTML();
  check(blockAfter === baselineBlockHtml && !(await sectionMarkup(page)).promo,
    'the global block interior is byte-identical after a reset, and its section wrapper is gone');

  // ── 8. The CMS editor ──────────────────────────────────────────────────
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();

  await panel.getByRole('button', { name: /Latest stories/ }).first().click();
  const groups = ['background', 'cards', 'grid', 'mobile'];
  let allGroups = true;
  for (const g of groups) {
    const d = panel.locator(`[data-section-design="${g}"]`).first();
    await d.waitFor({ timeout: 15_000 });
    if (!(await d.evaluate((el: HTMLDetailsElement) => !el.open))) { allGroups = false; console.log(`        ${g} was not collapsed`); }
  }
  check(allGroups, 'all four appearance groups are present and collapsed by default');

  const cardsPanel = panel.locator('[data-section-design="cards"]').first();
  await cardsPanel.locator('summary').click();
  check(await cardsPanel.getByLabel('Card style', { exact: true }).isVisible(), 'the card grid layout offers a card style control');
  check(await cardsPanel.getByLabel('Image shape', { exact: true }).isVisible(), 'the card grid layout offers an image shape control');
  for (const label of ['Image', 'Summary text', 'Author', 'Date', 'Reading time']) {
    if (!(await cardsPanel.getByLabel(label, { exact: true }).first().isVisible())) { check(false, `the cards group offers "${label}"`); allGroups = false; }
  }
  check(await cardsPanel.getByLabel('Venue', { exact: true }).count() === 0, 'an article section is not offered event-card controls');
  await cardsPanel.getByLabel('Author', { exact: true }).first().click();
  check(await cardsPanel.getByText('1 control set', { exact: true }).isVisible(), 'the cards group reports how many controls are set');
  const cardsReset = cardsPanel.getByRole('button', { name: 'Reset cards and items', exact: true });
  check(await cardsReset.isEnabled(), 'the cards group has its own reset');
  await cardsReset.click();
  check(await cardsPanel.getByText('Using the site default', { exact: true }).isVisible(), 'resetting the cards group clears only that group');
  check(await panel.locator('[data-section-header="articles"]').first().getByText('Using the section default', { exact: true }).isVisible(),
    'the header configuration is untouched by a cards reset');

  const gridPanel = panel.locator('[data-section-design="grid"]').first();
  await gridPanel.locator('summary').click();
  check(await gridPanel.getByLabel('Desktop columns', { exact: true }).isVisible() && await gridPanel.getByLabel('Grid gap', { exact: true }).isVisible(),
    'the grid group offers desktop columns and a gap for the card grid layout');
  const mobilePanel = panel.locator('[data-section-design="mobile"]').first();
  await mobilePanel.locator('summary').click();
  check(await mobilePanel.getByLabel('Mobile columns', { exact: true }).isVisible(), 'the responsive group offers a mobile column override');
  check(await mobilePanel.getByLabel('Mobile crop horizontal').count() === 0, 'no mobile crop control is offered without a background image');

  const bgPanel = panel.locator('[data-section-design="background"]').first();
  await bgPanel.locator('summary').click();
  check(await bgPanel.getByLabel('Surface', { exact: true }).isVisible(), 'the background group offers the surface role');
  check(await bgPanel.getByLabel('Gradient', { exact: true }).count() === 0, 'the gradient control appears only once a surface is chosen');
  await bgPanel.getByLabel('Surface', { exact: true }).selectOption('image');
  check(await bgPanel.getByRole('button', { name: 'Choose background image', exact: true }).isVisible(), 'choosing an image surface offers the Media Library picker');
  check(await bgPanel.getByRole('alert').first().isVisible(), 'an image surface with no image chosen is flagged before saving');
  await bgPanel.getByRole('button', { name: 'Reset background and surface', exact: true }).click();
  check(await bgPanel.getByText('Using the site default', { exact: true }).isVisible(), 'resetting the background group restores the default');

  // A list layout offers no grid or image controls at all.
  await panel.getByRole('button', { name: /Latest stories/ }).first().click();
  await panel.getByRole('button', { name: /Lead grid section/ }).first().click();
  const leadGridPanel = panel.locator('[data-section-design="grid"]').first();
  await leadGridPanel.waitFor({ timeout: 15_000 });
  await leadGridPanel.locator('summary').click();
  check(await leadGridPanel.getByLabel('Desktop columns', { exact: true }).count() === 0 && await leadGridPanel.getByLabel('Grid gap', { exact: true }).isVisible(),
    'the lead grid offers a gap but no column count');
  const leadCards = panel.locator('[data-section-design="cards"]').first();
  await leadCards.locator('summary').click();
  check(await leadCards.getByLabel('Card style', { exact: true }).count() === 0, 'the lead grid offers no card style control');

  await panel.getByRole('button', { name: /Lead grid section/ }).first().click();
  await panel.getByRole('button', { name: /Appearance parity check/ }).first().click();
  const introGroups = await panel.locator('[data-section-design]').evaluateAll((els) => els.map((e) => e.getAttribute('data-section-design')));
  check(!introGroups.includes('cards') && !introGroups.includes('grid'), 'an intro banner is offered no card or grid controls', JSON.stringify(introGroups));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const cmsOverflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  check(cmsOverflow.doc <= cmsOverflow.win + 1, `the editor does not overflow 390px (${cmsOverflow.doc} vs ${cmsOverflow.win})`);

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nSECTION DESIGN UI: ${passed} PASS, ${failed} FAIL`);
} catch (e) {
  failed++;
  console.log(`FAIL the suite threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  for (const area of ['homepage', 'blocks']) {
    const restored = originalDocs.find((d) => d.area === area);
    if (restored) {
      const { area: a, ...rest } = restored;
      await prisma.siteExperience.upsert({
        where: { area: a }, create: { area: a, ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
        update: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
      });
    } else {
      await prisma.siteExperience.deleteMany({ where: { area, draftUpdatedBy: prefix } });
    }
  }
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  await prisma.mediaItem.deleteMany({ where: { id: { in: [okImageId, restrictedImageId] } } });
  const residue = await prisma.user.count({ where: { id: editorId } }) + await prisma.mediaItem.count({ where: { id: { in: [okImageId, restrictedImageId] } } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  const home = originalDocs.find((d) => d.area === 'homepage');
  console.log(`cleanup: residue=${residue} homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(home?.draft)}`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}
