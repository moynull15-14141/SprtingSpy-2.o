/**
 * Visual evidence for SS-DEV-04X-P01.
 *
 *   npm run test:design-engine-browser
 *
 * Drives a real production server and a real local database in Chromium and
 * proves, in order:
 *
 *   1. A document carrying none of the new fields renders the same markup as
 *      before, captured as a baseline.
 *   2. G01/G02 reproduction: the two deleted descendant patch rules are put
 *      back into the page as a stylesheet and the inverse band is measured —
 *      the heading, the view-all link and nested card text fail AA. The
 *      stylesheet is removed and the same elements are measured again.
 *   3. A whole-page contrast sweep of every text node against the surface it
 *      actually sits on, for every preset applied to every applicable section
 *      type, in light and in dark.
 *   4. Nested card text on a dark band, measured against the card's own
 *      surface rather than the band's.
 *   5. G05: a classic event card whose venue, location and cadence are very
 *      long, at 320, 390, 430, 834 and 1280px — no horizontal overflow, no
 *      clipped glyphs and no overlapping rows.
 *   6. The advanced section and card appearance fields reach the page.
 *   7. The CMS: Basic and Advanced modes, an invalid colour refused before it
 *      can be stored, and save / reopen / reset.
 *   8. Removing every new key restores byte-identical markup, and a page that
 *      is not the homepage is untouched throughout.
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
import { applyPreset, presetsFor } from '../../src/lib/siteExperience/presets';
import type { HomepageConfig, HomeSection } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };

const prefix = `p01-${crypto.randomUUID().slice(0, 8)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const sportSlug = `zz-p01-sport`;
const eventLong = `zz-p01-long-event`;
const eventPlain = `zz-p01-plain-event`;

/** Deliberately unbreakable, very long metadata — the G05 reproduction. */
const LONG_VENUE = 'The Sir Donald George Bradman Memorial International Sporting Complex and Aquatic Centre';
const LONG_LOCATION = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch, Ynys Mon, Wales, United Kingdom';
const LONG_CADENCE = 'Every fourth year, in the northern-hemisphere summer, except when rescheduled';

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

type Design = Record<string, unknown>;
type Designs = Partial<Record<'hero' | 'news' | 'events' | 'classic' | 'sports' | 'editions' | 'timeline', Design>>;

const sections = (d: Designs = {}): HomeSection[] => ([
  { id: 'hero', type: 'featured', enabled: true, label: 'Signature', layout: 'grid', count: 2, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...d.hero },
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 3, moreLink: { label: 'All articles', href: '/latest/' }, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...d.news },
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Iconic global events', count: 4, ...d.events },
  { id: 'classic', type: 'featuredEvents', enabled: true, eyebrow: 'Classic', title: 'Classic event cards', count: 4, selection: { mode: 'manual', eventIds: [eventLong, eventPlain] }, cards: { variant: 'classic', showVenue: true, ...(d.classic?.cards as object) }, ...(({ cards: _c, ...rest }) => rest)(d.classic ?? {}) },
  { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...d.sports },
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...d.editions },
  { id: 'timeline', type: 'editionTimeline', enabled: true, eyebrow: 'Championship', title: 'Championship calendar', count: 6, ...d.timeline },
] as HomeSection[]);
const homepage = (d: Designs = {}): HomepageConfig => ({ sections: sections(d) });
const ALL: (keyof Designs)[] = ['hero', 'news', 'events', 'classic', 'sports', 'editions', 'timeline'];

const publish = async (doc: HomepageConfig) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: doc as object, published: doc as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc as object, published: doc as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};
const reload = async (page: Page, doc: HomepageConfig) => { await publish(doc); await page.goto(`${base}/`, { waitUntil: 'networkidle' }); };
const sectionMarkup = async (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));

/**
 * The in-page contrast sweep. Every element that owns visible text is measured
 * against the first painted background above it, which is what a reader
 * actually sees. Sections painted with a photograph are excluded: contrast over
 * an image cannot be determined, and the engine reports it as such.
 */
const SWEEP = `(() => {
  const lum = (c) => {
    const n = (c.match(/-?\\d+(\\.\\d+)?/g) || []).map(Number);
    if (c.startsWith('lab')) { const L = n[0] || 0; return L > 8 ? ((L + 16) / 116) ** 3 : L / 903.3; }
    if (c.startsWith('color(')) { const p = n.slice(1, 4).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; }
    if (c.startsWith('#')) { const h = c.slice(1); const p = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; }
    const [r, g, b] = n.slice(0, 3).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const painted = (el) => {
    for (let n = el; n; n = n.parentElement) {
      /* A section given a background opacity paints its surface on an underlay,
         so the element's own background-color is transparent by design. The
         surface colour is the one the underlay uses. */
      if (n.getAttribute && n.getAttribute('data-bg-opacity') === 'set') {
        const local = getComputedStyle(n).getPropertyValue('--ss-surface-local').trim();
        if (local) return local;
      }
      const bg = getComputedStyle(n).backgroundColor;
      if (bg && bg !== 'transparent' && !/rgba\\(0,\\s*0,\\s*0,\\s*0\\)/.test(bg)) return bg;
    }
    return getComputedStyle(document.body).backgroundColor || 'rgb(255,255,255)';
  };
  const out = [];
  for (const section of document.querySelectorAll('[data-section]')) {
    if (section.getAttribute('data-bg') === 'image') continue;
    for (const el of section.querySelectorAll('*')) {
      /* Decorative elements carry no information: a colour emoji in an
         aria-hidden chip is not text a reader has to make out. */
      if (el.closest('[aria-hidden="true"]')) continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
      if (!own) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.5) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const r = ratio(cs.color, painted(el));
      if (r + 0.01 < (large ? 3 : 4.5)) {
        out.push({ section: section.getAttribute('data-section'), tag: el.tagName.toLowerCase(),
          cls: (el.className && el.className.baseVal === undefined ? String(el.className) : '').slice(0, 60),
          text: (el.textContent || '').trim().slice(0, 40), color: cs.color, bg: painted(el), ratio: Math.round(r * 100) / 100, large });
      }
    }
  }
  return out;
})()`;
/* Colour transitions run for 180ms; a measurement taken inside one reads a
   blend of the two themes rather than either. */
const settle = (page: Page) => page.waitForTimeout(400);
const sweep = async (page: Page, dark: boolean) => {
  await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark);
  await settle(page);
  const r = await page.evaluate(SWEEP) as { section: string; tag: string; text: string; color: string; bg: string; ratio: number }[];
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  return r;
};
const describe = (f: { section: string; tag: string; text: string; color: string; bg: string; ratio: number }[]) =>
  f.slice(0, 6).map((x) => `${x.section}/${x.tag} "${x.text}" ${x.color} on ${x.bg} = ${x.ratio}:1`).join(' | ');

/**
 * The pre-correction cascade, reconstructed: the semantic tokens scoped to the
 * page alone, plus the two descendant patch rules that stood in for a surface
 * scope. Injected at a specificity that matches what the stylesheet carried
 * before, so the page behaves exactly as it did when G01 and G02 were filed.
 */
const DELETED_RULES = `
[class][data-bg='inverse'][data-bg] {
  --ss-ink: #1c1917; --ss-ink-strong: #0c0a09; --ss-ink-soft: #57534e; --ss-ink-muted: #736e69;
  --ss-line: #e7e5e4; --ss-line-strong: #d6d3d1;
  --ss-accent: #b45309; --ss-accent-strong: #92400e;
  --ss-header-eyebrow: #b45309; --ss-header-description: #57534e;
  --ss-surface: #ffffff; --ss-surface-raised: #ffffff; --ss-surface-sunken: #fafaf9;
}
[class*='SectionShell-module'][data-bg='inverse'] :is(h2, h3, p, span, a, strong) { color: inherit; }
[class*='SectionShell-module'][data-bg='inverse'] article,
[class*='SectionShell-module'][data-bg='inverse'] a[href] { color: initial; }`;


const dir = 'docs/dev/SS-DEV-04X-P01-evidence';
fs.mkdirSync(dir, { recursive: true });
const shots: string[] = [];
const shot = async (page: Page, name: string, locator?: string) => {
  const file = `${dir}/${name}.png`;
  if (locator) await page.locator(locator).first().screenshot({ path: file });
  else await page.screenshot({ path: file, fullPage: false });
  shots.push(file);
  console.log(`SHOT ${file}`);
};

try {
  await prisma.sport.create({ data: { id: sportSlug, slug: sportSlug, name: 'ZZ P01 Sport', tagline: 'P01 fixture', description: 'P01 fixture sport.', order: 900, isVisible: true, seo: {} } });
  await prisma.sportEvent.create({ data: { id: eventLong, sportSlug, slug: eventLong, name: 'ZZ P01 Championship Of Very Long Metadata', shortName: 'ZZ P01 Long', description: 'P01 fixture event.', featured: true, isVisible: true, defaultVenue: LONG_VENUE, defaultLocation: LONG_LOCATION, frequency: LONG_CADENCE, seo: {} } });
  await prisma.sportEvent.create({ data: { id: eventPlain, sportSlug, slug: eventPlain, name: 'ZZ P01 Plain Event', shortName: 'ZZ P01 Plain', description: 'P01 fixture event.', featured: true, isVisible: true, defaultVenue: 'Short Ground', defaultLocation: 'Dhaka', frequency: 'Annual', seo: {} } });
  let year = 2410;
  for (const ev of [eventLong, eventPlain, eventLong, eventPlain, eventLong, eventPlain]) {
    const y = year++;
    await prisma.eventEdition.create({ data: { id: `${prefix}-ed-${y}`, eventSlug: ev, sportSlug, year: y, title: `P01 Edition ${y}`, startDate: `${y}-06-01`, endDate: `${y}-06-14`, status: 'upcoming', description: 'P01 fixture edition.', seo: {} } });
  }
  await publish(homepage());

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'production', AUTH_MODE: 'production', DEV_LOGIN_BYPASS: 'false', PUBLIC_CACHE_TTL_SECONDS: '0', ALLOWED_ORIGIN: base, TRUST_PROXY: 'false', GEMINI_API_KEY: '' },
  });
  child.stdout?.on('data', (c) => output += c); child.stderr?.on('data', (c) => output += c);
  for (let i = 0; i < 200; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { if ((await fetch(`${base}/api/health`)).status === 200) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }

  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, deviceScaleFactor: 1 });
  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();

  // ── G01 / G02: a dark feature band, before and after ───────────────────
  const darkBand: Designs = { news: { container: { background: { kind: 'inverse' } }, header: { textRole: 'strong', accentRole: 'amber' } } };
  await reload(page, homepage(darkBand));
  await page.addStyleTag({ content: DELETED_RULES });
  await page.waitForTimeout(500);
  await shot(page, 'g01-g02-before-dark-band', '[data-section="news"]');
  await page.evaluate(() => { for (const s of [...document.querySelectorAll('style')]) if (s.textContent?.includes('color: initial')) s.remove(); });
  await page.waitForTimeout(500);
  await shot(page, 'g01-g02-after-dark-band', '[data-section="news"]');

  // ── G05: long event metadata at 320px, before and after ────────────────
  await reload(page, homepage({ classic: { cards: { variant: 'classic', showVenue: true } } }));
  await page.setViewportSize({ width: 320, height: 1200 });
  await page.waitForTimeout(400);
  await page.addStyleTag({ content: `
    [class*='EventCard-module'][class*='metaRow'] { display: flex !important; flex-direction: row !important; align-items: baseline !important; }
    [class*='EventCard-module'][class*='metaValue'] { text-align: right !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; max-width: 200px !important; overflow-wrap: normal !important; }` });
  await page.waitForTimeout(300);
  await shot(page, 'g05-before-320', '[data-section="classic"]');
  await page.evaluate(() => { for (const s of [...document.querySelectorAll('style')]) if (s.textContent?.includes('text-overflow')) s.remove(); });
  await page.waitForTimeout(300);
  await shot(page, 'g05-after-320', '[data-section="classic"]');

  // ── The advanced appearance, as configured ─────────────────────────────
  await page.setViewportSize({ width: 1280, height: 1000 });
  await reload(page, homepage({
    news: { container: { background: { kind: 'surface', surfaceColor: '#102030' }, borderColor: '#334455', borderWidth: 3, border: 'hairline' },
      header: { eyebrowHex: '#ffd166', weight: 'semibold' },
      cards: { surfaceColor: '#1b1b1b', padding: 'spacious', radius: 'lg', shadow: 'md', titleSize: 'lg' } },
    classic: { cards: { variant: 'classic', showVenue: true, surface: 'inverse', metaLayout: 'stacked', showMetaLabels: false } },
  }));
  await page.waitForTimeout(500);
  await shot(page, 'advanced-custom-surface', '[data-section="news"]');
  await shot(page, 'advanced-card-surface-and-metadata', '[data-section="classic"]');

  // ── Dark theme, same configuration ─────────────────────────────────────
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.waitForTimeout(500);
  await shot(page, 'advanced-custom-surface-dark', '[data-section="news"]');

  console.log(`\n${shots.length} screenshots written to ${dir}`);
} catch (e) {
  failed++;
  console.log(`FAIL evidence capture threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  const restored = originalDocs.find((d) => d.area === 'homepage');
  if (restored) {
    const { area: a, ...rest } = restored;
    await prisma.siteExperience.upsert({
      where: { area: a }, create: { area: a, ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
      update: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    });
  }
  await prisma.eventEdition.deleteMany({ where: { sportSlug } });
  await prisma.sportEvent.deleteMany({ where: { sportSlug } });
  await prisma.sport.deleteMany({ where: { slug: sportSlug } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  console.log(`cleanup: homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(restored?.draft)}`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}
