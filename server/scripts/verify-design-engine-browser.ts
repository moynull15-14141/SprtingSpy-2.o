/**
 * Browser verification of the SS-DEV-04X-P01 design engine.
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

try {
  await prisma.user.create({ data: { id: editorId, name: 'P01 Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // ── 1. Baseline ────────────────────────────────────────────────────────
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const baseline = await sectionMarkup(page);
  const rendered = Object.keys(baseline);
  pass(`the homepage rendered ${rendered.length} sections: ${rendered.join(', ')}`);
  assert(ALL.every((id) => rendered.includes(id)), `every fixture section must render; got ${rendered.join(', ')}`);
  const eventsPageBefore = await (await fetch(`${base}/events/`)).text();

  {
    const light = await sweep(page, false), dark = await sweep(page, true);
    check(light.length === 0 && dark.length === 0, 'an unconfigured homepage already meets AA everywhere, in both themes', describe([...light, ...dark]));
  }

  // ── 2. G01 / G02 reproduction and resolution ───────────────────────────
  /* G01 happened through the `strong` heading role: its rule outranked the
     repair the deleted descendant rules were meant to provide. */
  const darkBand: Designs = Object.fromEntries(ALL.map((id) => [id, { container: { background: { kind: 'inverse' } } }]));
  (darkBand.news as Record<string, unknown>).header = { textRole: 'strong', accentRole: 'amber' };
  await reload(page, homepage(darkBand));
  /* String form: tsx compiles a named inner function with esbuild's keepNames
     helper, which does not exist inside the page. */
  const MEASURE = `(() => {
    const colour = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).color : null; };
    return {
      heading: colour('#news-heading'),
      link: colour('[data-section="news"] a[href="/latest/"]'),
      cardTitle: colour('[data-section="news"] article h3, [data-section="news"] article h2'),
    };
  })()`;
  const measure = async () => page.evaluate(MEASURE) as Promise<{ heading: string | null; link: string | null; cardTitle: string | null }>;
  await page.addStyleTag({ content: DELETED_RULES });
  await settle(page);
  const broken = await measure();
  const brokenSweep = await sweep(page, false);
  check(brokenSweep.length > 0, `BEFORE — with the deleted descendant rules restored, ${brokenSweep.length} elements fail AA on the dark band`, describe(brokenSweep));
  check(broken.link === 'rgb(0, 0, 0)', 'BEFORE — the view-all link resolves to black (color: initial), as G02 reported', String(broken.link));
  await page.evaluate(() => { for (const s of [...document.querySelectorAll('style')]) if (s.textContent?.includes('color: initial')) s.remove(); });
  await settle(page);
  const fixed = await measure();
  const fixedSweep = await sweep(page, false);
  check(fixedSweep.length === 0, 'AFTER — with the rules gone, every element on the dark band meets AA', describe(fixedSweep));
  check(broken.heading === 'rgb(12, 10, 9)', 'BEFORE — the `strong` heading role resolves to light-theme ink on the dark band, as G01 reported', String(broken.heading));
  check(fixed.heading === 'rgb(255, 255, 255)' && fixed.link !== broken.link,
    'AFTER — the heading resolves to the dark band\'s own strong ink and the link to its accent',
    `${broken.heading}→${fixed.heading}, ${broken.link}→${fixed.link}`);
  {
    const dark = await sweep(page, true);
    check(dark.length === 0, 'the dark band also meets AA in the dark theme', describe(dark));
  }

  // ── 3. Preset × section type × theme matrix ────────────────────────────
  const presetIds = [...new Set(sections().flatMap((s) => presetsFor(s).map((p) => p.id)))];
  for (const id of presetIds) {
    const doc: HomepageConfig = { sections: sections().map((s) => (presetsFor(s).some((p) => p.id === id) ? applyPreset(s, id) : s)) };
    await publish(doc);
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const light = await sweep(page, false), dark = await sweep(page, true);
    check(light.length === 0 && dark.length === 0, `preset "${id}" meets AA on every applicable section type, light and dark`, describe([...light, ...dark]));
  }

  // ── 4. Nested card surfaces on a dark band ─────────────────────────────
  await reload(page, homepage({
    news: { container: { background: { kind: 'inverse' } }, cards: { surface: 'raised' } },
    events: { container: { background: { kind: 'inverse' } }, cards: { surface: 'inverse' } },
    classic: { container: { background: { kind: 'inverse' } }, cards: { variant: 'classic', showVenue: true, surface: 'sunken' } },
  }));
  const nested = await page.evaluate(() => {
    const out: { section: string; surface: string | null; cardBg: string; bandBg: string }[] = [];
    for (const s of ['news', 'events', 'classic']) {
      const section = document.querySelector(`[data-section="${s}"]`) as HTMLElement;
      const card = section?.querySelector('[data-card-surface]') as HTMLElement | null;
      if (section && card) out.push({ section: s, surface: card.getAttribute('data-card-surface'), cardBg: getComputedStyle(card).backgroundColor, bandBg: getComputedStyle(section).backgroundColor });
    }
    return out;
  });
  check(nested.length === 3, 'every configured card surface reached the page', JSON.stringify(nested));
  check(nested.some((n) => n.cardBg !== n.bandBg), 'a card paints its own surface rather than the band\'s', JSON.stringify(nested));
  {
    const light = await sweep(page, false), dark = await sweep(page, true);
    check(light.length === 0 && dark.length === 0, 'card text on a dark band resolves against the card\'s own surface', describe([...light, ...dark]));
  }

  // ── 5. G05: long metadata at five widths ───────────────────────────────
  await reload(page, homepage({ classic: { cards: { variant: 'classic', showVenue: true } } }));
  for (const width of [320, 390, 430, 834, 1280]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const section = document.querySelector('[data-section="classic"]') as HTMLElement;
      const rows = [...section.querySelectorAll('[class*="metaRow"]')] as HTMLElement[];
      const clipped = rows.flatMap((row) => [...row.children] as HTMLElement[])
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        .map((el) => `${el.textContent?.slice(0, 24)} ${el.scrollWidth}/${el.clientWidth} ${el.scrollHeight}/${el.clientHeight}`);
      let overlap = 0;
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1].getBoundingClientRect(), b = rows[i].getBoundingClientRect();
        if (a.left === b.left && b.top + 1 < a.bottom) overlap++;
      }
      const wide = [...section.querySelectorAll('*')].filter((el) => (el as HTMLElement).getBoundingClientRect().right > document.documentElement.clientWidth + 1).length;
      return { rows: rows.length, clipped, overlap, wide, doc: document.documentElement.scrollWidth, win: document.documentElement.clientWidth };
    });
    check(r.rows > 0, `${width}px — the classic event card renders its metadata rows (${r.rows})`);
    check(r.clipped.length === 0, `${width}px — no metadata value is clipped or truncated`, r.clipped.join(' | '));
    check(r.overlap === 0, `${width}px — no two metadata rows overlap`, String(r.overlap));
    check(r.doc <= r.win + 1 && r.wide === 0, `${width}px — nothing overflows the viewport horizontally`, `${r.doc} vs ${r.win}, ${r.wide} wide`);
  }
  await page.setViewportSize({ width: 1280, height: 1000 });

  // ── 6. The advanced fields reach the page ──────────────────────────────
  await reload(page, homepage({
    news: { container: { background: { kind: 'subtle', surfaceColor: '#102030', opacity: 90 }, borderColor: '#334455', borderWidth: 3, border: 'hairline', measure: 'narrow' },
      header: { headingColor: 'on-dark', eyebrowHex: '#ffd166', weight: 'semibold', lineHeight: 'tight', measure: 'narrow' },
      cards: { surfaceColor: '#1b1b1b', textColor: '#f0f0f0', padding: 'spacious', radius: 'lg', shadow: 'md', titleSize: 'lg', metaLayout: 'stacked', showMetaLabels: false } },
    events: { container: { background: { kind: 'surface', gradient: 'custom', gradientFrom: '#0b1d2a', gradientTo: '#123b55', gradientDirection: 'diagonal', gradientOpacity: 80 } } },
  }));
  const advanced = await page.evaluate(() => {
    const news = document.querySelector('[data-section="news"]') as HTMLElement;
    const events = document.querySelector('[data-section="events"]') as HTMLElement;
    const head = news.querySelector('[data-heading-color]') as HTMLElement;
    const card = news.querySelector('[data-card-surface]') as HTMLElement;
    const title = news.querySelector('[data-card-surface] h3, [data-card-surface] h2') as HTMLElement;
    return {
      bgCustom: news.getAttribute('data-bg-custom'), borderCustom: news.getAttribute('data-border-custom'),
      measure: news.getAttribute('data-measure'), borderWidth: getComputedStyle(news).borderTopWidth,
      borderColor: getComputedStyle(news).borderTopColor,
      gradient: events.getAttribute('data-gradient'), direction: events.getAttribute('data-gradient-direction'),
      headingColor: head?.getAttribute('data-heading-color'), eyebrowColor: head?.getAttribute('data-eyebrow-color'),
      eyebrow: getComputedStyle(news.querySelector('[class*="eyebrow"]') as HTMLElement).color,
      cardSurface: card?.getAttribute('data-card-surface'), cardPad: card?.getAttribute('data-card-padding'),
      metaLayout: (news.querySelector('[data-meta-layout]') as HTMLElement)?.getAttribute('data-meta-layout'),
      cardBg: getComputedStyle(card).backgroundColor, titleSize: title ? getComputedStyle(title).fontSize : null,
      titleAttr: card?.getAttribute('data-title-size'),
    };
  });
  check(advanced.bgCustom === 'true' && advanced.cardSurface === 'custom', 'a validated custom surface colour reaches the section and the card', JSON.stringify(advanced));
  check(advanced.borderCustom === 'true' && advanced.borderWidth === '3px' && advanced.borderColor === 'rgb(51, 68, 85)', 'the custom border colour and width are painted', `${advanced.borderWidth} ${advanced.borderColor}`);
  check(advanced.measure === 'narrow', 'the text measure reaches the container');
  check(advanced.gradient === 'custom' && advanced.direction === 'diagonal', 'a controlled custom gradient and its direction reach the page', `${advanced.gradient}/${advanced.direction}`);
  check(advanced.headingColor === 'on-dark' && advanced.eyebrowColor === 'custom' && advanced.eyebrow === 'rgb(255, 209, 102)', 'independent heading and eyebrow colours apply, the exact colour included', `${advanced.eyebrowColor} ${advanced.eyebrow}`);
  check(advanced.cardPad === 'spacious' && advanced.titleAttr === 'lg' && advanced.metaLayout === 'stacked', 'card padding, title size and metadata layout apply', JSON.stringify(advanced));
  check(advanced.cardBg === 'rgb(27, 27, 27)', 'the card paints its exact configured colour', String(advanced.cardBg));
  {
    const light = await sweep(page, false), dark = await sweep(page, true);
    check(light.length === 0 && dark.length === 0, 'a fully advanced configuration still meets AA in both themes', describe([...light, ...dark]));
  }

  // ── 7. Removing every new key restores the baseline markup ─────────────
  await reload(page, homepage());
  const after = await sectionMarkup(page);
  const differing = rendered.filter((id) => baseline[id] !== after[id]);
  check(differing.length === 0, 'removing every SS-DEV-04X-P01 key restores byte-identical section markup', differing.join(', '));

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

  const bg = panel.locator('[data-section-design="background"]').first();
  await bg.locator('summary').click();
  const basic = panel.getByRole('button', { name: 'Basic', exact: true }).first();
  const adv = panel.getByRole('button', { name: 'Advanced', exact: true }).first();
  check(await basic.getAttribute('aria-pressed') === 'true', 'the appearance editor opens in Basic mode');
  check(await bg.locator('[data-advanced="background"]').count() === 0, 'Basic mode hides the advanced background controls');
  await adv.click();
  check(await adv.getAttribute('aria-pressed') === 'true' && await bg.locator('[data-advanced="background"]').count() === 1, 'Advanced mode reveals them');
  await bg.getByLabel('Surface', { exact: true }).selectOption('subtle');
  const hex = bg.locator('[data-advanced="background"]').getByPlaceholder('Not set').first();
  await hex.fill('not-a-colour');
  await hex.blur();
  check(await bg.getByRole('alert').count() > 0, 'an invalid colour is refused with a visible message');
  const stored = await page.evaluate(async () => (await (await fetch('/api/site-experience/homepage', { credentials: 'include' })).json()));
  check(!JSON.stringify(stored).includes('not-a-colour'), 'the invalid colour was never written to the document');
  await hex.fill('#204060');
  await hex.blur();
  check(await bg.getByRole('alert').count() === 0, 'a valid colour clears the message');
  const contrastNote = bg.locator('[data-contrast]').first();
  check(await contrastNote.count() > 0, 'the editor reports a live contrast verdict for the chosen colours', await contrastNote.getAttribute('data-contrast') ?? '');
  await bg.getByRole('button', { name: 'Reset background and surface', exact: true }).click();
  check(await bg.getByText('Using the site default', { exact: true }).isVisible(), 'resetting the background group clears the advanced fields too');

  await basic.click();
  check(await basic.getAttribute('aria-pressed') === 'true' && await bg.locator('[data-advanced="background"]').count() === 0,
    'the editor returns to Basic and hides the advanced controls again');

  // ── 9. Nothing outside the homepage changed ────────────────────────────
  const eventsPageAfter = await (await fetch(`${base}/events/`)).text();
  /* Two renders of the SAME page differ in ways that are not visual: the
     nonce, React's streaming boundary ids, the flight payload's row labels and
     row order, and the order React happens to emit the head's own elements in.
     So the comparison is of the body markup plus the head's elements as a
     SORTED set — every stylesheet, style block, title and meta tag must still
     be there, in any order. */
  const headTags = (h: string) => {
    const head = h.slice(h.indexOf('<head'), h.indexOf('</head>'));
    return (head.match(/<(?:link|meta|title|style)\b[^>]*>(?:[\s\S]*?<\/(?:title|style)>)?/g) ?? []).sort().join('\n');
  };
  const body = (h: string) => h.slice(h.indexOf('<body'));
  const normalise = (h: string) => `${headTags(h)}\n@@BODY@@\n${body(h)}`
    .replace(/<script[^>]*>self\.__next_f\.push\([\s\S]*?\)<\/script>/g, '')
    .replace(/[A-Za-z0-9+/]{22}==/g, '')
    .replace(/B:\d+|P:\d+|"\$?[A-Za-z]\d+"/g, '');
  const [a, b] = [normalise(eventsPageBefore), normalise(eventsPageAfter)];
  let at = 0; while (at < a.length && a[at] === b[at]) at++;
  check(a === b, 'a page that is not the homepage is unchanged by every homepage configuration in this run',
    a === b ? '' : `first difference at ${at}: ...${a.slice(Math.max(0, at - 90), at + 60)} ... vs ... ${b.slice(Math.max(0, at - 90), at + 60)}`);

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nDESIGN ENGINE: ${passed} PASS, ${failed} FAIL`);
} catch (e) {
  failed++;
  console.log(`FAIL the suite threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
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
  } else {
    await prisma.siteExperience.deleteMany({ where: { area: 'homepage', draftUpdatedBy: prefix } });
  }
  await prisma.eventEdition.deleteMany({ where: { sportSlug } });
  await prisma.sportEvent.deleteMany({ where: { sportSlug } });
  await prisma.sport.deleteMany({ where: { slug: sportSlug } });
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  const residue = await prisma.sport.count({ where: { slug: sportSlug } }) + await prisma.user.count({ where: { id: editorId } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  console.log(`cleanup: residue=${residue} homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(restored?.draft)}`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}
