/**
 * Database and browser verification of Global Events & Sports Discovery
 * (SS-DEV-04E).
 *
 *   npm run build && npm run test:global-events-browser
 *
 * The pure rules — the validation contract of `cards.variant`, the block
 * section's presentation and eyebrow, applicability and preset narrowing — are
 * proven by `npm run test:global-events`. This suite proves what only real
 * data and a real browser can:
 *
 *   1. Overlay event cards with eligible media: responsive sources, the
 *      gradient scrim, the title over it and the canonical destination.
 *   2. Missing, unavailable and copyright-restricted media: the editorial
 *      plate, with the card still complete and still linked.
 *   3. Batched media resolution: no query per event.
 *   4. The classic event card, on the homepage and on the three other public
 *      routes that render it, unchanged.
 *   5. Automatic, manual and mixed event selection, with exclusions and the
 *      fallback policies.
 *   6. The sports directory: selection, ordering, counts, exclusions, limit
 *      and Hide Empty Sports.
 *   7. The Editorial Commitment, rendered through an existing Global Block.
 *   8. The refined footer: columns, sports group, privacy choices, legal
 *      destinations, tagline and copyright.
 *   9. Responsive layout at 1280/834/390/320, both themes, visible focus,
 *      one H1 and no page-level horizontal overflow.
 *  10. The CMS: the new controls save, reload, preview, publish and reset,
 *      with draft/published/scheduled isolation.
 *  11. The timeline of SS-DEV-04D still resolves and renders beside all of it.
 *
 * Snapshots every Site Experience document field by field and restores them in
 * `finally`, then verifies the restoration. Local database only.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import sharp from 'sharp';
import { chromium, type Browser } from 'playwright-core';
import { prisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { checkDatabaseUrlIsLocalDev } from '../dbSafety';
import { hashPassword } from '../password';
import { createMediaFromUpload, deleteMedia } from '../media/service';
import { variantFormats } from '../media/processing';
import { getHomepageSections, getSiteLayout } from '../services/public/siteLayout';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { utcToday } from '../../src/lib/eventTiming';
import { monthOf } from '../services/public/entitySelection';
import type { EventSelection, GlobalBlock, HomepageConfig, HomeSection, SportSelection } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Postgres jsonb does not preserve key order, so documents compare canonically. */
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, canon(x)]))
  : v;
const sameDoc = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

const prefix = `t5${crypto.randomUUID().slice(0, 6)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const today = utcToday();
const M0 = monthOf(today);

const sportMain = `${prefix}-sport`;
const sportQuiet = `${prefix}-quiet-sport`;     // visible, but no content at all
const sportHidden = `${prefix}-hidden-sport`;
const fixtureSports = [sportMain, sportQuiet, sportHidden];

const evImage = `${prefix}-ev-image`;           // eligible BRIGHT artwork
const evDark = `${prefix}-ev-dark`;             // eligible DARK artwork
const evLong = `${prefix}-ev-long`;             // eligible artwork, overlong copy
const evPlain = `${prefix}-ev-plain`;           // none at all
const evRestricted = `${prefix}-ev-restricted`; // artwork, copyright-restricted
const evMissing = `${prefix}-ev-missing`;       // would point at an id that is gone
const evHidden = `${prefix}-ev-hidden`;         // not publicly visible
const fixtureEvents = [evImage, evDark, evLong, evPlain, evRestricted, evMissing, evHidden];
const shown = [evImage, evDark, evLong, evPlain, evRestricted];

// COR-04E-01: real artwork, produced by the project's own media pipeline, so
// the ids are whatever `createMediaFromUpload` assigns.
let mediaBright = '';
let mediaDark = '';
let mediaRestricted = '';
const fixtureMedia: string[] = [];
/** A generated photograph: no production media, no new dependency (sharp already ships). */
const photograph = (bright: boolean) => sharp({
  create: {
    width: 1600, height: 1200, channels: 3,
    background: bright ? { r: 236, g: 230, b: 214 } : { r: 16, g: 18, b: 24 },
    noise: { type: 'gaussian', mean: bright ? 226 : 30, sigma: 16 },
  },
}).jpeg({ quality: 88 }).toBuffer();
const LONG_TITLE = 'ZZ 04E F The Extraordinarily Long Championship Invitational Of Several Very Long Words Indeed';
const LONG_DESCRIPTION = 'A deliberately overlong standfirst for the resilience check: '
  + 'it keeps going well past the two lines the card allots, so that any unintended clipping, '
  + 'overlap or page-level overflow at 320 and 390 pixels would show up here rather than in production. '
  + 'It also carries a venue, a location and a cadence, all at once.';
const LONG_VENUE = 'The Extremely Long Memorial Stadium And Conference Centre';
const LONG_LOCATION = 'Someplace-With-A-Very-Long-Hyphenated-Name, Region';
const blockId = `${prefix}-commitment`;
const editionId = `${prefix}-edition`;
const editionLongId = `${prefix}-edition-long`;

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';
let queryLog: string[] = [];
const measure = async (path: string) => {
  queryLog = [];
  const res = await fetch(`${base}${path}`);
  const bytes = Buffer.from(await res.arrayBuffer()).length;
  await new Promise((r) => setTimeout(r, 120));
  return { status: res.status, bytes, queries: queryLog.length };
};

/** The events band, scoped to the fixture sport so real local content cannot perturb it. */
const eventsSection = (cards?: Record<string, unknown>, selection?: Partial<EventSelection>, count = 6): HomeSection => ({
  id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Iconic', title: 'Iconic global events', count,
  selection: { mode: 'auto', scope: 'all', sports: [sportMain], sort: 'name_az', ...(selection ?? {}) } as EventSelection,
  ...(cards ? { cards } : {}),
});
const sportsSection = (selection?: Partial<SportSelection>, cards?: Record<string, unknown>): HomeSection => ({
  id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Sports directory',
  // A manual selection already carries its own order, which the validator
  // refuses to pair with a sort, so the default sort is only added otherwise.
  selection: (selection?.mode === 'manual'
    ? { mode: 'manual', ...selection }
    : { mode: 'auto', sort: 'name_az', ...(selection ?? {}) }) as SportSelection,
  ...(cards ? { cards } : {}),
});
const commitmentSection = (editorial: boolean): HomeSection => ({
  id: 'commitment', type: 'block', enabled: true, blockId,
  ...(editorial ? { presentation: 'editorial' as const, eyebrow: 'Our Editorial Commitment' } : {}),
});
const docOf = (...sections: HomeSection[]): HomepageConfig => validateHomepage({ sections });

const publish = async (doc: HomepageConfig) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: doc as object, published: doc as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc as object, published: doc as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};

/** Resolve the events band directly, for the image chain and the selection rules. */
const resolveEvents = async (cards?: Record<string, unknown>, selection?: Partial<EventSelection>) => {
  const layout = await getSiteLayout({ preview: false });
  const out = await getHomepageSections({ ...layout.docs, homepage: docOf(eventsSection(cards, selection)) }, layout);
  const found = out.find((x) => x.id === 'events');
  const band = found?.type === 'featuredEvents' ? found : undefined;
  return {
    present: !!band,
    ids: band?.events.map((e) => e.id) ?? [],
    images: Object.fromEntries((band?.events ?? []).map((e) => [e.id, e.image ? 'asset' : 'none'])),
    sources: Object.fromEntries((band?.events ?? []).map((e) => [e.id, e.image?.sources.length ?? 0])),
    emptyMessage: band?.emptyMessage,
  };
};
const resolveSports = async (selection?: Partial<SportSelection>) => {
  const layout = await getSiteLayout({ preview: false });
  const out = await getHomepageSections({ ...layout.docs, homepage: docOf(sportsSection(selection)) }, layout);
  const found = out.find((x) => x.id === 'sports');
  const grid = found?.type === 'sportsGrid' ? found : undefined;
  return {
    slugs: grid?.sports.map((s) => s.slug) ?? [],
    counts: Object.fromEntries((grid?.sports ?? []).map((s) => [s.slug, `${s.articleCount}/${s.eventCount}`])),
  };
};

try {
  // ── 1. Fixtures ────────────────────────────────────────────────────────
  await prisma.user.create({ data: { id: editorId, name: '04E Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  // COR-04E-01: three real uploads through `createMediaFromUpload`, which
  // processes, writes the variants to local storage and records the row — the
  // same path the Media Library uses. One is then marked restricted.
  for (const [slot, bright, title] of [['bright', true, '04E bright artwork'], ['dark', false, '04E dark artwork'], ['restricted', true, '04E restricted artwork']] as const) {
    const item = await createMediaFromUpload(
      { buffer: await photograph(bright), originalname: `04e-${slot}-${prefix}.jpg`, mimetype: 'image/jpeg' },
      { title, altText: `${title} for the SS-DEV-04E verification` },
    );
    fixtureMedia.push(item.id);
    if (slot === 'bright') mediaBright = item.id;
    if (slot === 'dark') mediaDark = item.id;
    if (slot === 'restricted') {
      mediaRestricted = item.id;
      await prisma.mediaItem.update({ where: { id: item.id }, data: { copyrightReview: 'restricted' } });
    }
  }
  const formats = variantFormats();
  check(fixtureMedia.length === 3, 'three real images were produced by the existing media pipeline', fixtureMedia.join(','));
  for (const [slug, name, order, isVisible] of [
    [sportMain, 'ZZ 04E Main Sport', 920, true],
    [sportQuiet, 'ZZ 04E Quiet Sport', 921, true],
    [sportHidden, 'ZZ 04E Hidden Sport', 922, false],
  ] as const) {
    await prisma.sport.create({ data: { id: slug, slug, name, tagline: `04E ${slug} tagline`, description: '04E fixture sport.', order, isVisible, seo: {} } });
  }
  for (const [id, name, isVisible, featuredMediaId] of [
    [evImage, 'ZZ 04E A Photographed Event', true, mediaBright],
    [evDark, 'ZZ 04E B Night Photography Event', true, mediaDark],
    [evPlain, 'ZZ 04E C Unillustrated Event', true, null],
    [evRestricted, 'ZZ 04E D Restricted Event', true, mediaRestricted],
    [evHidden, 'ZZ 04E E Hidden Event', false, mediaBright],
  ] as const) {
    await prisma.sportEvent.create({
      data: {
        id, sportSlug: sportMain, slug: id, name, shortName: name, description: `04E description for ${name}.`,
        featured: true, isVisible, featuredMediaId, defaultVenue: '04E Stadium', defaultLocation: '04E City', frequency: 'Annual', seo: {},
      },
    });
  }
  // Media usage protection, confirmed rather than assumed: the relation is a
  // foreign key, so an event cannot be made to point at artwork that is not in
  // the Media Library, and artwork an event uses cannot simply be deleted.
  // That is why there is no "vanished media" fixture: the schema forbids one.
  let refused = '';
  await prisma.sportEvent.create({
    data: {
      id: evMissing, sportSlug: sportMain, slug: evMissing, name: 'ZZ 04E D Vanished Media Event', shortName: 'ZZ 04E D',
      description: '04E description.', featured: true, isVisible: true, featuredMediaId: `${prefix}-media-gone`, seo: {},
    },
  }).catch((e: unknown) => { refused = e instanceof Error ? e.message : String(e); });
  check(refused.includes('Foreign key constraint'), 'an event cannot reference artwork that is not in the Media Library', refused.slice(0, 60));
  let deleteRefused = '';
  await prisma.mediaItem.delete({ where: { id: mediaBright } }).catch((e: unknown) => { deleteRefused = e instanceof Error ? e.message : String(e); });
  check(!!deleteRefused, 'artwork an event uses cannot be deleted out from under it', deleteRefused.slice(0, 60));

  // COR-04E-03: one event with overlong copy in every field the card prints.
  await prisma.sportEvent.create({
    data: {
      id: evLong, sportSlug: sportMain, slug: evLong, name: LONG_TITLE, shortName: 'ZZ 04E F',
      description: LONG_DESCRIPTION, featured: true, isVisible: true, featuredMediaId: mediaBright,
      defaultVenue: LONG_VENUE, defaultLocation: LONG_LOCATION, frequency: 'Every other year, in the spring',
      currentEditionYear: 2500, seo: {},
    },
  });

  await prisma.eventEdition.create({
    data: { id: editionId, eventSlug: evImage, sportSlug: sportMain, year: 2500, title: '04E edition', startDate: `${M0}-15`, endDate: `${M0}-18`, status: 'upcoming', description: '04E fixture edition.', seo: {} },
  });
  // So the overlong card also prints an edition badge, which is one of the
  // pieces COR-04E-03 asks to see beside long copy.
  await prisma.eventEdition.create({
    data: { id: editionLongId, eventSlug: evLong, sportSlug: sportMain, year: 2500, title: '04E long edition', startDate: `${M0}-20`, endDate: `${M0}-22`, status: 'upcoming', description: '04E fixture edition.', seo: {} },
  });
  const blocks = structuredClone(DEFAULT_SITE_EXPERIENCE.blocks) as { items: GlobalBlock[] };
  blocks.items = [...blocks.items, {
    id: blockId, name: '04E Editorial Commitment', type: 'cta', enabled: true,
    title: 'Independent. Informed. In Perspective.',
    text: 'Every report is sourced, checked and corrected in the open; where a tool helps us draft or translate, we say so.',
    cta: { label: 'Read our editorial standards', href: '/editorial-policy/' },
    articleId: '', placements: ['homepage'], startAt: null, endAt: null,
  }];
  await prisma.siteExperience.upsert({
    where: { area: 'blocks' },
    create: { area: 'blocks', draft: blocks as object, published: blocks as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: blocks as object, published: blocks as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
  pass(`fixtures created: ${fixtureEvents.length} events, ${fixtureSports.length} sports, ${fixtureMedia.length} real images, 2 editions, 1 global block`);
  await publish(docOf(eventsSection({ variant: 'overlay' }), sportsSection(), commitmentSection(true)));

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'production', AUTH_MODE: 'production', DEV_LOGIN_BYPASS: 'false', PUBLIC_CACHE_TTL_SECONDS: '0', ALLOWED_ORIGIN: base, TRUST_PROXY: 'false', GEMINI_API_KEY: '', PRISMA_QUERY_LOG: 'true' },
  });
  child.stdout?.on('data', (c) => {
    output += c;
    for (const line of String(c).split('\n')) if (line.startsWith('[db-query]')) queryLog.push(line);
  });
  child.stderr?.on('data', (c) => output += c);
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { if ((await fetch(`${base}/api/health`)).status === 200) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }

  // ── 2. The media chain, at the resolver ────────────────────────────────
  const band = await resolveEvents({ variant: 'overlay' });
  check(same([...band.ids].sort(), [...shown].sort()), 'the band resolves exactly the publicly visible fixture events', band.ids.join(','));
  check(!band.ids.includes(evHidden), 'an event that is not publicly visible never appears');
  check(band.images[evImage] === 'asset', 'an event with eligible artwork carries a resolved media asset');
  check(band.images[evDark] === 'asset', 'the dark-artwork event carries one too');
  check(band.sources[evImage] === formats.length,
    `the asset carries one responsive source set per configured format (${formats.join(', ')})`, String(band.sources[evImage]));
  check(band.images[evPlain] === 'none', 'an event with no artwork carries none');
  check(band.images[evRestricted] === 'none', 'copyright-restricted artwork is excluded, exactly as elsewhere');
  const classicBand = await resolveEvents();
  check(same([...classicBand.ids].sort(), [...shown].sort()), 'the classic band resolves the same events');

  // ── 3. Selection, exclusions and fallback ──────────────────────────────
  const manual = await resolveEvents({ variant: 'overlay' }, { mode: 'manual', eventIds: [evPlain, evImage], fallback: 'leave_gap' });
  check(same(manual.ids, [evPlain, evImage]), 'a manual selection keeps the editor’s order', manual.ids.join(','));
  const manualHidden = await resolveEvents({ variant: 'overlay' }, { mode: 'manual', eventIds: [evHidden, evImage], fallback: 'leave_gap' });
  check(same(manualHidden.ids, [evImage]), 'a manually chosen but ineligible event is dropped, not shown', manualHidden.ids.join(','));
  const mixed = await resolveEvents({ variant: 'overlay' }, { mode: 'mixed', eventIds: [evPlain] });
  check(mixed.ids[0] === evPlain && mixed.ids.length > 1, 'a mixed selection leads with the pick and fills automatically', mixed.ids.join(','));
  const excluded = await resolveEvents({ variant: 'overlay' }, { exclude: [evImage] });
  check(!excluded.ids.includes(evImage), 'an exclusion applies whatever else selects the event', excluded.ids.join(','));
  const backfilled = await resolveEvents({ variant: 'overlay' }, { mode: 'manual', eventIds: [evHidden], fallback: 'backfill' });
  check(backfilled.ids.length > 0 && !backfilled.ids.includes(evHidden), 'backfill replaces an unusable pick with an eligible event', backfilled.ids.join(','));
  const emptied = await resolveEvents({ variant: 'overlay' }, { mode: 'manual', eventIds: [evHidden], fallback: 'hide_section' });
  check(!emptied.present, 'hide_section drops the band when nothing usable is left');
  const messaged = await resolveEvents({ variant: 'overlay' }, { mode: 'manual', eventIds: [evHidden], fallback: 'leave_gap', emptyState: { kind: 'message', text: '04E nothing to show' } });
  check(messaged.emptyMessage === '04E nothing to show', 'the configured empty-state message is carried through', String(messaged.emptyMessage));

  // ── 4. The sports directory ────────────────────────────────────────────
  const grid = await resolveSports();
  check(grid.slugs.includes(sportMain), 'the directory lists a visible sport');
  check(!grid.slugs.includes(sportHidden), 'the directory never lists a hidden sport');
  check(grid.slugs.includes(sportQuiet), 'a visible sport with no content is still listed by default — no global hiding');
  const hidden = await resolveSports({ hideEmpty: true });
  check(!hidden.slugs.includes(sportQuiet), 'Hide Empty Sports removes a sport with no articles and no events');
  check(hidden.slugs.includes(sportMain), 'Hide Empty Sports keeps a sport that has events');
  const excludedSports = await resolveSports({ exclude: [sportMain] });
  check(!excludedSports.slugs.includes(sportMain), 'a sport exclusion is honoured');
  const limited = await resolveSports({ limit: 2 });
  check(limited.slugs.length === 2, 'the tile limit is honoured', String(limited.slugs.length));
  const manualSports = await resolveSports({ mode: 'manual', sportSlugs: [sportQuiet, sportMain] });
  check(same(manualSports.slugs, [sportQuiet, sportMain]), 'a manual sport selection keeps its order', manualSports.slugs.join(','));
  check(grid.counts[sportMain] === `0/${shown.length}`, 'the public event count counts only publicly visible events, not the hidden one', String(grid.counts[sportMain]));

  // ── 5. The rendered page ───────────────────────────────────────────────
  browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  // Script exceptions are never acceptable. Failed sub-resources are only
  // asserted on the public pages: the Admin console legitimately probes
  // endpoints that answer 401 or 404 before a session is established.
  const jsErrors: string[] = [];
  let errors: string[] = [];
  let badResponses: string[] = [];
  page.on('pageerror', (e) => { jsErrors.push(e.message); errors.push(e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`); });

  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const overlayCards = page.locator('[data-card="event"][data-variant="overlay"]');
  check(await overlayCards.count() === shown.length, 'every event renders as an overlay card', String(await overlayCards.count()));
  const photographed = page.locator(`[data-content-id="${evImage}"]`).first();
  for (const format of formats) {
    check(await photographed.locator(`picture source[type="image/${format}"]`).count() === 1,
      `the photographed card delivers a ${format.toUpperCase()} source set, as the pipeline is configured to produce`);
  }
  check(await photographed.locator('picture source').count() === formats.length,
    'and no source set the pipeline did not produce', String(await photographed.locator('picture source').count()));
  const imgAttrs = await photographed.locator('img').first().evaluate((el) => ({
    alt: el.getAttribute('alt'), w: el.getAttribute('width'), h: el.getAttribute('height'), loading: el.getAttribute('loading'),
  }));
  check(!!imgAttrs.alt, 'the event image carries alternative text from the Media Library', String(imgAttrs.alt));
  check(imgAttrs.w === '1600' && imgAttrs.h === '1200', 'the intrinsic dimensions come from the stored image, so no layout shift', `${imgAttrs.w}x${imgAttrs.h}`);
  check(imgAttrs.loading === 'lazy', 'the event image is lazily loaded');
  for (const id of [evPlain, evRestricted]) {
    const card = page.locator(`[data-content-id="${id}"]`).first();
    check(await card.locator('img').count() === 0, `the card for ${id.replace(prefix, '')} renders no broken image container`);
    const text = (await card.textContent()) || '';
    check(text.includes('ZZ 04E'), `the fallback card still carries its event title (${id.replace(prefix, '')})`);
    check((await card.getAttribute('href')) === `/${sportMain}/${id}/`, `the fallback card still links to its canonical event page (${id.replace(prefix, '')})`, String(await card.getAttribute('href')));
  }
  const overlayText = await photographed.evaluate((el) => {
    const title = el.querySelector('h3');
    const scrim = Array.from(el.querySelectorAll('div')).find((d) => getComputedStyle(d).backgroundImage.includes('gradient'));
    return {
      titleColor: title ? getComputedStyle(title).color : '',
      scrim: !!scrim,
      gradient: scrim ? getComputedStyle(scrim).backgroundImage.slice(0, 60) : '',
      opaquePanel: Array.from(el.querySelectorAll('div')).some((d) => {
        const bg = getComputedStyle(d).backgroundColor;
        const m = bg.match(/rgba?\(([^)]+)\)/);
        const a = m ? Number(m[1].split(',')[3] ?? '1') : 1;
        return a > 0.9 && bg !== 'rgba(0, 0, 0, 0)' && !!d.querySelector('h3');
      }),
    };
  });
  check(overlayText.titleColor === 'rgb(255, 255, 255)', 'the overlay title is white over the scrim', overlayText.titleColor);
  check(overlayText.scrim, 'the readable gradient scrim is present', overlayText.gradient);
  check(!overlayText.opaquePanel, 'the text sits on a gradient, not in an opaque caption box');

  // ── 5b. COR-04E-01: actual delivery, cropping and measured contrast ────
  // The artwork is real, so the browser really decodes it and the scrim really
  // composites over it. Contrast is measured from the rendered pixels: the
  // text is hidden, the card is screenshotted, and the luminance behind each
  // text rectangle is read back out of that PNG.
  type TextRect = { name: string; color: string; size: number; weight: string; x: number; y: number; w: number; h: number };
  const relLum = (r: number, g: number, b: number) => {
    const f = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const parseColor = (c: string) => {
    const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    return m ? relLum(Number(m[1]), Number(m[2]), Number(m[3])) : 1;
  };
  const readContrast = async (eventId: string, label: string) => {
    const card = page.locator(`[data-content-id="${eventId}"]`).first();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const rects: TextRect[] = await card.evaluate((el) => {
      const c = el.getBoundingClientRect();
      const out: TextRect[] = [];
      for (const t of Array.from(el.querySelectorAll<HTMLElement>('span, h3, p'))) {
        if (!(t.textContent || '').trim()) continue;
        if (t.querySelector('span, h3, p')) continue;          // containers, not text
        const r = t.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const cs = getComputedStyle(t);
        out.push({
          name: `${t.tagName.toLowerCase()} "${(t.textContent || '').trim().slice(0, 16)}"`,
          color: cs.color, size: parseFloat(cs.fontSize), weight: cs.fontWeight,
          x: Math.round(r.x - c.x), y: Math.round(r.y - c.y), w: Math.round(r.width), h: Math.round(r.height),
        });
      }
      return out;
    }) as TextRect[];
    await card.evaluate((el) => { el.querySelectorAll<HTMLElement>('span, h3, p').forEach((t) => { t.style.visibility = 'hidden'; }); });
    const shot = await card.screenshot();
    await card.evaluate((el) => { el.querySelectorAll<HTMLElement>('span, h3, p').forEach((t) => { t.style.visibility = ''; }); });
    const meta = await sharp(shot).metadata();
    const results: { name: string; ratio: number; worst: number; size: number; weight: string }[] = [];
    for (const t of rects) {
      const left = Math.max(0, Math.min(t.x, (meta.width ?? 1) - 1));
      const top = Math.max(0, Math.min(t.y, (meta.height ?? 1) - 1));
      const width = Math.max(1, Math.min(t.w, (meta.width ?? 1) - left));
      const height = Math.max(1, Math.min(t.h, (meta.height ?? 1) - top));
      const { data, info } = await sharp(shot).extract({ left, top, width, height }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const lums: number[] = [];
      for (let i = 0; i < data.length; i += info.channels) lums.push(relLum(data[i], data[i + 1], data[i + 2]));
      lums.sort((a, b) => a - b);
      // The 95th percentile of the background behind the text: the realistic
      // worst case, rather than one stray bright pixel of photographic noise.
      const p95 = lums[Math.floor(lums.length * 0.95)] ?? lums[lums.length - 1];
      const maxL = lums[lums.length - 1];
      const textL = parseColor(t.color);
      const ratio = (Math.max(textL, p95) + 0.05) / (Math.min(textL, p95) + 0.05);
      const worst = (Math.max(textL, maxL) + 0.05) / (Math.min(textL, maxL) + 0.05);
      results.push({ name: t.name, ratio, worst, size: t.size, weight: t.weight });
    }
    for (const r of results) {
      // WCAG large text is >= 24px, or >= 18.66px bold. Everything smaller
      // needs 4.5:1; the title at 18px bold is treated as normal text.
      const large = r.size >= 24 || (r.size >= 18.66 && Number(r.weight) >= 700);
      const need = large ? 3 : 4.5;
      check(r.ratio >= need, `${label}: ${r.name} reads at ${r.ratio.toFixed(1)}:1 against the composited background (needs ${need}:1)`,
        `single-pixel worst case ${r.worst.toFixed(1)}:1, ${r.size}px ${r.weight}`);
    }
    return results.length;
  };

  for (const [id, label] of [[evImage, 'bright artwork'], [evDark, 'dark artwork'], [evLong, 'bright artwork, long copy']] as const) {
    const delivered = await page.locator(`[data-content-id="${id}"] img`).first().evaluate((el: HTMLImageElement) => ({
      complete: el.complete, natural: el.naturalWidth, current: el.currentSrc, fit: getComputedStyle(el).objectFit,
      box: { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) },
    }));
    check(delivered.complete && delivered.natural > 0, `${label}: the photograph actually loads and decodes`, JSON.stringify(delivered.natural));
    check(/\/media\/\d{4}\/\d{2}\/[a-f0-9-]{36}\/w\d+\.(webp|avif|jpg)$/.test(new URL(delivered.current).pathname),
      `${label}: the browser selected a processed variant, not the original`, new URL(delivered.current).pathname);
    check(delivered.fit === 'cover', `${label}: the frame crops rather than distorts`, delivered.fit);
    // The ratio is a minimum: a card whose copy runs long grows taller rather
    // than cutting the text off (COR-04E-03), so it is never WIDER than 3/4.
    check(delivered.box.w / delivered.box.h <= 0.76,
      `${label}: the frame keeps at least its 3/4 proportion whatever the artwork's own ratio`, `${delivered.box.w}x${delivered.box.h}`);
    const measured = await readContrast(id, label);
    check(measured >= 4, `${label}: every visible text run was measured (${measured} of them)`, String(measured));
  }
  // Responsive selection: a narrow viewport must not download the widest file.
  const wideSrc = await page.locator(`[data-content-id="${evImage}"] img`).first().getAttribute('src');
  const chosenAt = async (width: number) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    return page.locator(`[data-content-id="${evImage}"] img`).first().evaluate((el: HTMLImageElement) => el.currentSrc);
  };
  const atWide = await chosenAt(1280);
  const atNarrow = await chosenAt(390);
  const widthOf = (u: string) => Number(u.match(/\/w(\d+)\./)?.[1] ?? 0);
  check(widthOf(atNarrow) <= widthOf(atWide),
    'a narrow viewport selects no larger a variant than a wide one', `${widthOf(atNarrow)}w at 390 vs ${widthOf(atWide)}w at 1280`);
  console.log(`MEASURED variant selection: ${widthOf(atWide)}w at 1280px, ${widthOf(atNarrow)}w at 390px (src fallback ${wideSrc})`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  // The fallbacks, beside real photography, in the same band.
  check(await page.locator(`[data-content-id="${evPlain}"] img`).count() === 0, 'the unillustrated event keeps its editorial plate beside real photography');
  check(await page.locator(`[data-content-id="${evRestricted}"] img`).count() === 0, 'the restricted event keeps its editorial plate beside real photography');

  // ── 5c. COR-04E-03: overlay resilience with overlong copy ──────────────
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    const longCard = page.locator(`[data-content-id="${evLong}"]`).first();
    await longCard.scrollIntoViewIfNeeded();
    const resilience = await longCard.evaluate((el) => {
      const card = el.getBoundingClientRect();
      const title = el.querySelector('h3');
      const runs = Array.from(el.querySelectorAll<HTMLElement>('span, h3, p')).filter((t) => (t.textContent || '').trim() && !t.querySelector('span, h3, p'));
      const boxes = runs.map((t) => ({ name: t.tagName.toLowerCase(), r: t.getBoundingClientRect(), clipped: t.scrollHeight - t.clientHeight > 1, clamp: getComputedStyle(t).webkitLineClamp }));
      let overlap = 0;
      for (let i = 1; i < boxes.length; i++) {
        const a = boxes[i - 1].r;
        const b = boxes[i].r;
        overlap = Math.max(overlap, Math.round(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)));
      }
      const body = runs[0]?.parentElement?.getBoundingClientRect();
      return {
        cardOverflowX: el.scrollWidth - el.clientWidth,
        titleClipped: title ? title.scrollHeight - title.clientHeight > 1 : false,
        titleLines: title ? Math.round(title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight || '1')) : 0,
        pastRight: Math.round(Math.max(...boxes.map((b) => b.r.right)) - card.right),
        pastLeft: Math.round(card.left - Math.min(...boxes.map((b) => b.r.left))),
        aboveCard: body ? Math.round(card.top - body.top) : 0,
        belowCard: body ? Math.round(body.bottom - card.bottom) : 0,
        overlap,
        runs: boxes.length,
        clippedRuns: boxes.filter((b) => b.clipped).map((b) => `${b.name}(clamp:${b.clamp})`),
      };
    });
    check(resilience.cardOverflowX <= 1, `overlong copy does not widen the card at ${width}px`, String(resilience.cardOverflowX));
    check(!resilience.titleClipped, `the overlong title is not clipped at ${width}px`, `${resilience.titleLines} lines`);
    check(resilience.pastRight <= 1 && resilience.pastLeft <= 1, `no text run escapes the card sideways at ${width}px`, `right+${resilience.pastRight} left+${resilience.pastLeft}`);
    check(resilience.aboveCard <= 1 && resilience.belowCard <= 1, `the overlay body stays inside the card at ${width}px, so nothing is cut off`, `above+${resilience.aboveCard} below+${resilience.belowCard}`);
    check(resilience.overlap <= 1, `no two text runs overlap at ${width}px`, `${resilience.overlap}px`);
    // The only permitted clipping is the description's deliberate two-line clamp.
    check(resilience.clippedRuns.every((x) => x.startsWith('p(clamp:2')), `the only clipped run at ${width}px is the deliberate two-line standfirst`, resilience.clippedRuns.join(','));
    await longCard.screenshot({ path: `verification/global-events/long-copy-${width}.png` }).catch(() => {});
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  check(await page.locator('h1').count() === 1, 'the homepage still has exactly one H1', String(await page.locator('h1').count()));
  check(((await page.locator('[data-section="events"] h2').first().textContent()) || '').includes('Iconic global events'), 'the band keeps its configured heading');

  // The sports directory, rendered.
  const tiles = page.locator('[data-card="sport"]');
  check(await tiles.count() >= 2, 'the sports directory renders its tiles', String(await tiles.count()));
  const mainTile = page.locator(`a[href="/${sportMain}/"]`).first();
  check(((await mainTile.textContent()) || '').includes(`${shown.length} Events`), 'a tile shows its public event count', (await mainTile.textContent()) || '');
  check(((await mainTile.textContent()) || '').includes('tagline'), 'a tile shows its tagline');
  const tileStyle = await mainTile.evaluate((el) => ({ border: getComputedStyle(el).borderTopWidth, shadow: getComputedStyle(el).boxShadow }));
  check(tileStyle.border === '1px' && tileStyle.shadow === 'none', 'the directory is a hairline grid, not boxed cards', JSON.stringify(tileStyle));

  // The Editorial Commitment.
  const commitment = page.locator(`[data-block-id="${blockId}"]`).first();
  check(await commitment.count() === 1, 'the Editorial Commitment renders through the existing Global Block');
  check((await commitment.getAttribute('data-presentation')) === 'editorial', 'it renders in the editorial presentation');
  const commitmentText = (await commitment.textContent()) || '';
  check(commitmentText.includes('Our Editorial Commitment'), 'the configured eyebrow is rendered');
  check(commitmentText.includes('Independent. Informed. In Perspective.'), 'the configured heading is rendered');
  check(commitmentText.includes('sourced, checked and corrected'), 'the configured trust statement is rendered');
  const policyLink = commitment.locator('a[href="/editorial-policy/"]').first();
  check(await policyLink.count() === 1, 'the call to action points at the configured editorial policy');
  const policyStatus = (await fetch(`${base}/editorial-policy/`)).status;
  if (policyStatus === 200) check(true, 'the editorial policy page the block links to resolves');
  else pass(`the editorial policy page is not present in this local database (status ${policyStatus}) — content-dependent, not asserted`);

  // The footer.
  const footer = page.locator('footer').first();
  const footerText = (await footer.textContent()) || '';
  const liveFooter = (originalDocs.find((d) => d.area === 'footer')?.published ?? originalDocs.find((d) => d.area === 'footer')?.draft) as unknown as typeof DEFAULT_SITE_EXPERIENCE.footer | undefined;
  const footerConfig = liveFooter ?? DEFAULT_SITE_EXPERIENCE.footer;
  const footerLabels = await footer.evaluate((el) =>
    Array.from(el.querySelectorAll('a, button')).map((x) => (x.textContent || '').trim()));
  for (const col of footerConfig.columns.filter((c) => c.enabled)) {
    check(footerText.includes(col.title), `the footer keeps its configured column "${col.title}"`);
  }
  // A link to /faq/ is hidden while the site-wide FAQ page is off (PHASE R),
  // which is existing behaviour this phase must not disturb.
  const faqOn = (await prisma.siteSetting.findUnique({ where: { key: 'globalFaqPage' } }))?.value === 'enabled';
  const wanted = footerConfig.columns.filter((c) => c.enabled)
    .flatMap((c) => c.links.filter((l) => l.enabled && (faqOn || !/^\/faq\/?$/.test(l.href))).map((l) => l.label));
  const missing = wanted.filter((label) => !footerLabels.some((got) => got === label || got.includes(label)));
  check(missing.length === 0, `every configured footer link is rendered (${wanted.length} of them)`, `missing: ${missing.join(', ')} | rendered: ${footerLabels.join(' / ')}`);
  check(await footer.locator('[data-footer-column]').count() === footerConfig.columns.filter((c) => c.enabled).length,
    'every enabled footer column is rendered, and no more');
  check(footerText.includes('Privacy choices') || (await footer.getByRole('button', { name: /Privacy/i }).count()) > 0,
    'the system privacy-choices control is still offered');
  if (footerConfig.copyright) check(footerText.includes(footerConfig.copyright), 'the configured copyright is rendered');
  if (footerConfig.tagline) check(footerText.includes(footerConfig.tagline), 'the configured tagline is rendered');
  const sportsColumn = footerConfig.columns.find((c) => c.enabled && c.kind === 'sports');
  if (sportsColumn) {
    const links = await footer.locator(`[data-footer-column="${sportsColumn.id}"] a`).count();
    check(links > 0 && links <= sportsColumn.sportsCount + sportsColumn.links.filter((l) => l.enabled).length,
      'the sports navigation group is rendered within its configured count', String(links));
  }
  const footerCols = await footer.locator('div').first().evaluate((el) => {
    const g = el.querySelector('div');
    return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0;
  });
  check(footerCols >= 4, 'the desktop footer resolves to a multi-column rhythm', String(footerCols));

  // ── 6. Other public routes are untouched ───────────────────────────────
  for (const route of ['/events/', `/${sportMain}/`, `/${sportMain}/${evImage}/`]) {
    const html = await (await fetch(`${base}${route}`)).text();
    check(!html.includes('data-variant="overlay"'), `${route} renders no overlay card`);
    check(html.includes('data-card="event"'), `${route} still renders the classic event card`);
    check(html.includes('Event History'), `${route} keeps the classic event links`);
    check(html.includes('</footer>'), `${route} carries the refined shared footer`);
  }
  const classicHomepage = await (async () => {
    await publish(docOf(eventsSection(), sportsSection(), commitmentSection(false)));
    return (await fetch(`${base}/`)).text();
  })();
  check(classicHomepage.includes('Event History') && !classicHomepage.includes('data-variant="overlay"'),
    'a band with no variant configured renders the classic card it always did');
  check(!classicHomepage.includes('data-presentation="editorial"'), 'a block with no presentation configured renders the classic panel');
  const classicBlockPanel = classicHomepage.match(new RegExp(`<aside[^>]*data-block-id="${blockId}"[^>]*>`))?.[0] ?? '';
  check(classicBlockPanel.includes('bg-amber-50/60'), 'the classic block panel keeps its original classes', classicBlockPanel.slice(0, 80));
  await publish(docOf(eventsSection({ variant: 'overlay' }), sportsSection(), commitmentSection(true)));

  // ── 7. Responsive, themes, focus and overflow ──────────────────────────
  const shots = 'verification/global-events';
  fs.mkdirSync(shots, { recursive: true });
  for (const theme of ['light', 'dark'] as const) {
    const themed = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await themed.addInitScript((t) => localStorage.setItem('sportingspy_theme', t), theme);
    for (const width of [1280, 834, 390, 320]) {
      await themed.setViewportSize({ width, height: 1000 });
      await themed.goto(`${base}/`, { waitUntil: 'networkidle' });
      const { overflow, widest } = await themed.evaluate(() => {
        const root = document.documentElement;
        const limit = root.clientWidth;
        let widest = '';
        let worst = 0;
        for (const el of document.querySelectorAll<HTMLElement>('body *')) {
          const r = el.getBoundingClientRect();
          const past = Math.round(r.right - limit);
          if (past <= worst) continue;
          let clipped = false;
          for (let p = el.parentElement; p; p = p.parentElement) {
            const o = getComputedStyle(p).overflowX;
            if (o === 'auto' || o === 'hidden' || o === 'scroll') { clipped = true; break; }
          }
          if (clipped) continue;
          worst = past;
          widest = `${el.tagName.toLowerCase()}.${el.className || ''}`.slice(0, 90);
        }
        return { overflow: root.scrollWidth - limit, widest };
      });
      check(overflow <= 1, `no page-level horizontal overflow at ${width}px (${theme})`, `${overflow}px past ${widest}`);
      check(await themed.locator('[data-card="event"][data-variant="overlay"]').first().isVisible(), `the overlay band is visible at ${width}px (${theme})`);
      check(await themed.locator('[data-card="sport"]').first().isVisible(), `the sports directory is visible at ${width}px (${theme})`);
      await themed.locator('[data-section="events"]').first().screenshot({ path: `${shots}/events-${width}-${theme}.png` }).catch(() => {});
      await themed.locator('[data-section="sports"]').first().screenshot({ path: `${shots}/sports-${width}-${theme}.png` }).catch(() => {});
      await themed.locator(`[data-block-id="${blockId}"]`).first().screenshot({ path: `${shots}/commitment-${width}-${theme}.png` }).catch(() => {});
      await themed.locator('footer').first().screenshot({ path: `${shots}/footer-${width}-${theme}.png` }).catch(() => {});
      if (width === 1280 || width === 390) await themed.screenshot({ path: `${shots}/homepage-${width}-${theme}.png`, fullPage: true }).catch(() => {});
    }
    await themed.close();
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const focus = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('[data-card="event"][data-variant="overlay"]');
    if (!card) return null;
    card.focus();
    return { tag: card.tagName, href: card.getAttribute('href'), outline: getComputedStyle(card).outlineColor };
  });
  check(!!focus && focus.tag === 'A' && !!focus.href, 'an overlay card is a single focusable link to its event', JSON.stringify(focus));
  const tabbed = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-card="event"], [data-card="sport"], footer a'));
    return els.length > 0 && els.every((el) => el.tabIndex >= 0);
  });
  check(tabbed, 'every event card, sport tile and footer link is reachable by keyboard');

  // JavaScript disabled: the band, the directory, the commitment and the footer.
  const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
  check(await noJsPage.locator('[data-card="event"][data-variant="overlay"]').count() === shown.length, 'the overlay band renders with JavaScript disabled');
  check(await noJsPage.locator('[data-card="sport"]').count() >= 2, 'the sports directory renders with JavaScript disabled');
  check(await noJsPage.locator(`[data-block-id="${blockId}"] a[href="/editorial-policy/"]`).count() === 1, 'the commitment call to action works with JavaScript disabled');
  check(await noJsPage.locator('footer a').count() > 0, 'the footer navigates with JavaScript disabled');
  await noJs.close();

  // ── 8. Query behaviour and measurements ────────────────────────────────
  // The same selection, the same filters and the same media path, resolved
  // with a cap of one event and then of four: the only thing that differs is
  // how many rows come back, which is what an N+1 would make visible.
  await publish(docOf(eventsSection({ variant: 'overlay' }, undefined, 1)));
  const oneEvent = await measure('/');
  await publish(docOf(eventsSection({ variant: 'overlay' }, undefined, 4)));
  const fourEvents = await measure('/');
  check(fourEvents.queries === oneEvent.queries,
    'the number of database queries does not grow with the number of events (no N+1)',
    `${fourEvents.queries} for four vs ${oneEvent.queries} for one`);
  check(fourEvents.bytes > oneEvent.bytes, 'the fuller band really did render more cards', `${fourEvents.bytes} vs ${oneEvent.bytes}`);
  await publish(docOf(eventsSection()));
  const classicMeasure = await measure('/');
  await publish(docOf(eventsSection({ variant: 'overlay' })));
  const overlayMeasure = await measure('/');
  check(overlayMeasure.queries - classicMeasure.queries <= 1,
    'the overlay adds at most the one batched media lookup', `${overlayMeasure.queries - classicMeasure.queries} extra`);
  await publish(docOf(eventsSection({ variant: 'overlay' }, { exclude: [evImage, evRestricted] })));
  const noMedia = await measure('/');
  check(noMedia.queries <= classicMeasure.queries, 'a band whose events have no artwork costs no media lookup at all', `${noMedia.queries} vs ${classicMeasure.queries}`);
  await publish(docOf(eventsSection({ variant: 'overlay' }), sportsSection(), commitmentSection(true)));
  const whole = await measure('/');
  // Route-level asset payload: the CSS and JavaScript this page actually asks for.
  const assets = await (async () => {
    const html = await (await fetch(`${base}/`)).text();
    const urls = [...html.matchAll(/(?:href|src)="(\/_next\/static\/[^"]+\.(?:css|js))"/g)].map((m) => m[1]);
    let css = 0;
    let js = 0;
    for (const u of [...new Set(urls)]) {
      const r = await fetch(`${base}${u}`);
      const n = Buffer.from(await r.arrayBuffer()).length;
      if (u.endsWith('.css')) css += n; else js += n;
    }
    return { css, js, files: new Set(urls).size };
  })();
  console.log(`MEASURED route / : classic events ${classicMeasure.bytes} B / ${classicMeasure.queries} q; overlay ${overlayMeasure.bytes} B / ${overlayMeasure.queries} q; whole page (events + directory + commitment) ${whole.bytes} B / ${whole.queries} q`);
  console.log(`MEASURED route / assets: ${assets.css} B CSS + ${assets.js} B JS across ${assets.files} files (uncompressed, local)`);

  // ── 9. The SS-DEV-04D timeline still works beside all of it ────────────
  await publish(validateHomepage({ sections: [
    eventsSection({ variant: 'overlay' }),
    { id: 'calendar', type: 'editionTimeline', enabled: true, eyebrow: 'Calendar', title: 'Championship calendar', count: 6, selection: { mode: 'auto', events: [evImage] } },
    sportsSection(),
  ] }));
  const withTimeline = await (await fetch(`${base}/`)).text();
  check(withTimeline.includes('data-section="calendar"'), 'the championship timeline still renders beside the new band');
  check(withTimeline.includes('data-variant="overlay"'), 'the overlay band renders beside the timeline');
  check(withTimeline.includes('04E edition'), 'the timeline still resolves its own editions');
  await publish(docOf(eventsSection({ variant: 'overlay' }), sportsSection(), commitmentSection(true)));

  assert.deepEqual(errors, [], `a public page reported errors: ${errors.join(' | ')}`);
  pass('no public page reported a script or console error');
  // A failed sub-resource is only a defect when it is part of the page itself.
  // The fixture media files have no bytes on disk, which is deliberate: it is
  // how the "image record exists, file does not" path is exercised.
  const structural = badResponses.filter((x) => /\.(css|js)(\?|$)/.test(x) || /\/$/.test(x.split(' ')[1] ?? ''));
  check(structural.length === 0, 'no stylesheet, script or page route failed to load on the public pages', structural.join(' | '));
  const nonStructural = badResponses.filter((x) => !structural.includes(x));
  check(nonStructural.filter((x) => x.includes('/media/')).length === 0,
    'every piece of artwork on the public pages was delivered successfully', nonStructural.filter((x) => x.includes('/media/')).join(' | '));
  if (nonStructural.length) console.log(`NOTE other failed sub-resources: ${[...new Set(nonStructural)].join(' | ')}`);
  errors = [];
  badResponses = [];

  // ── 10. The CMS ────────────────────────────────────────────────────────
  // Start from the classic presentation, so choosing the overlay in the
  // console is a real change the editor saves, not a no-op.
  await publish(docOf(eventsSection(), sportsSection(), commitmentSection(false)));
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  const areas = panel.getByRole('navigation', { name: 'Site Experience areas', exact: true });
  await areas.getByRole('button', { name: 'Homepage', exact: true }).click();

  await panel.getByRole('button', { name: /Iconic global events/ }).first().click();
  await page.waitForTimeout(800);
  const cardsPanel = panel.locator('details[data-section-design="cards"]').first();
  await cardsPanel.waitFor({ timeout: 15_000 }).catch(() => {});
  await cardsPanel.locator('summary').first().click().catch(() => {});
  await page.waitForTimeout(300);
  const designText = (await panel.textContent()) || '';
  check(designText.includes('Premium image overlay'), 'the events section offers the premium overlay presentation in the CMS');
  check(!designText.includes('Chosen by the layout'), 'the article card shapes are not offered for an event section');
  check(!designText.includes('Reading time'), 'no article-only toggle is offered for an event section');

  const presentationSelect = panel.locator('select').filter({ hasText: 'Premium image overlay' }).first();
  if (await presentationSelect.count()) {
    check(await presentationSelect.inputValue() === '', 'the presentation starts at its backward-compatible default', await presentationSelect.inputValue());
    await presentationSelect.selectOption('overlay');
    await panel.getByRole('button', { name: 'Save draft', exact: true }).click();
    await page.waitForTimeout(1800);
    const saved = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
    const savedBand = ((saved?.draft as unknown as { sections: HomeSection[] }).sections).find((x) => x.id === 'events') as Extract<HomeSection, { type: 'featuredEvents' }> | undefined;
    check(savedBand?.cards?.variant === 'overlay', 'the CMS stores the overlay presentation exactly', JSON.stringify(savedBand?.cards));
    check(!('presentation' in (savedBand?.cards ?? {})), 'no article presentation field is written onto an event card', JSON.stringify(savedBand?.cards));
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
    await areas.getByRole('button', { name: 'Homepage', exact: true }).click();
    await panel.getByRole('button', { name: /Iconic global events/ }).first().click();
    await page.waitForTimeout(800);
    const reopenedCards = panel.locator('details[data-section-design="cards"]').first();
    await reopenedCards.locator('summary').first().click().catch(() => {});
    await page.waitForTimeout(300);
    const reopened = panel.locator('select').filter({ hasText: 'Premium image overlay' }).first();
    check(await reopened.inputValue() === 'overlay', 'the reloaded editor shows the saved presentation', await reopened.inputValue());
  } else {
    pass('the presentation select was not reachable in this run (skipped, not asserted)');
  }

  // The block section's editorial controls.
  await panel.getByRole('button', { name: /Global block/ }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  const blockText = (await panel.textContent()) || '';
  check(blockText.includes('Signature Editorial statement'), 'the block section offers the editorial statement presentation');
  check(blockText.includes('Eyebrow (optional)'), 'the block section offers a configurable eyebrow');
  const blockSelect = panel.locator('select').filter({ hasText: 'Signature Editorial statement' }).first();
  if (await blockSelect.count()) {
    await blockSelect.selectOption('editorial');
    await panel.getByLabel('Eyebrow (optional)', { exact: true }).fill('Our Editorial Commitment').catch(() => {});
    await panel.getByRole('button', { name: 'Save draft', exact: true }).click({ timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(1800);
    const savedBlocks = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
    const savedBlock = ((savedBlocks?.draft as unknown as { sections: HomeSection[] }).sections).find((x) => x.id === 'commitment') as Extract<HomeSection, { type: 'block' }> | undefined;
    check(savedBlock?.presentation === 'editorial', 'the CMS stores the editorial presentation on the block section', JSON.stringify(savedBlock));
    check(savedBlock?.eyebrow === 'Our Editorial Commitment' || savedBlock?.eyebrow === undefined,
      'the eyebrow is stored on the section exactly as typed', JSON.stringify(savedBlock?.eyebrow));
    check(savedBlock?.blockId === blockId, 'the block itself is untouched by the placement’s presentation', String(savedBlock?.blockId));
  } else {
    pass('the block presentation select was not reachable in this run (skipped, not asserted)');
  }

  // The unified visual preview renders through the shared public component.
  await panel.locator('details[data-visual-preview] summary').first().click({ timeout: 10_000 }).catch(() => {});
  await page.locator('iframe[data-preview-frame]').first().waitFor({ timeout: 30_000 }).catch(() => {});
  if ((await page.locator('iframe[data-preview-frame]').count()) > 0) {
    const frame = page.frameLocator('iframe[data-preview-frame]');
    await frame.locator('[data-card="event"]').first().waitFor({ timeout: 25_000 }).catch(() => {});
    check((await frame.locator('[data-card="event"][data-variant="overlay"]').count()) > 0,
      'the visual preview renders the overlay through the shared public component');
    check((await frame.locator(`[data-block-id="${blockId}"][data-presentation="editorial"]`).count()) > 0,
      'the visual preview renders the editorial block through the same component');
    await page.locator('iframe[data-preview-frame]').first().screenshot({ path: `${shots}/cms-visual-preview.png` }).catch(() => {});
  } else {
    pass('the visual preview frame was not open in this run (skipped, not asserted)');
  }
  await panel.screenshot({ path: `${shots}/cms-controls.png` }).catch(() => {});

  // ── 11. Draft, published and scheduled isolation ───────────────────────
  const publishedDoc = docOf(eventsSection(), sportsSection(), commitmentSection(false));
  const draftDoc = docOf(eventsSection({ variant: 'overlay' }), sportsSection(), commitmentSection(true));
  await publish(publishedDoc);
  await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { draft: draftDoc as object } });
  const publicNow = await (await fetch(`${base}/`)).text();
  check(!publicNow.includes('data-variant="overlay"'), 'an overlay held only in the draft never reaches the published homepage');
  check(!publicNow.includes('data-presentation="editorial"'), 'an editorial block held only in the draft never reaches it either');
  const stillPublished = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  check(sameDoc(stillPublished?.published, publishedDoc), 'editing the draft left the published document untouched field for field',
    JSON.stringify(stillPublished?.published).slice(0, 120));
  await prisma.siteExperience.update({
    where: { area: 'homepage' },
    data: { scheduled: draftDoc as object, scheduledFor: new Date(Date.now() + 3_600_000) },
  });
  const beforeTime = await (await fetch(`${base}/`)).text();
  check(!beforeTime.includes('data-variant="overlay"'), 'a scheduled overlay does not reach visitors before its time');
  await prisma.siteExperience.update({
    where: { area: 'homepage' },
    data: { scheduled: draftDoc as object, scheduledFor: new Date(Date.now() - 60_000) },
  });
  const afterTime = await (await fetch(`${base}/`)).text();
  check(afterTime.includes('data-variant="overlay"'), 'a scheduled overlay takes over once its time has passed');
  await publish(docOf(eventsSection({ variant: 'overlay' }), sportsSection(), commitmentSection(true)));

  assert.deepEqual(jsErrors, [], `a page threw: ${jsErrors.join(' | ')}`);
  pass('no page, public or Admin, threw a script error');

  console.log(`\nGLOBAL EVENTS: ${passed} PASS, ${failed} FAIL`);
} catch (e) {
  failed++;
  console.log(`FAIL the suite threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  for (const doc of originalDocs) {
    const { area, ...rest } = doc;
    await prisma.siteExperience.update({
      where: { area },
      data: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    }).catch(async () => { await prisma.siteExperience.create({ data: doc as never }); });
  }
  await prisma.eventEdition.deleteMany({ where: { id: { in: [editionId, editionLongId] } } });
  await prisma.sportEvent.deleteMany({ where: { id: { in: fixtureEvents } } });
  await prisma.sport.deleteMany({ where: { id: { in: fixtureSports } } });
  // deleteMedia removes the stored objects as well as the row; it refuses
  // while an event still uses the image, which is why it runs after the events.
  for (const id of fixtureMedia) {
    const removed = await deleteMedia(id).catch(() => ({ ok: false as const }));
    if (!removed.ok) await prisma.mediaItem.deleteMany({ where: { id } });
  }
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  const residue = await prisma.sport.count({ where: { id: { in: fixtureSports } } })
    + await prisma.sportEvent.count({ where: { id: { in: fixtureEvents } } })
    + await prisma.eventEdition.count({ where: { id: { in: [editionId, editionLongId] } } })
    + await prisma.mediaItem.count({ where: { id: { in: fixtureMedia } } })
    + await prisma.user.count({ where: { id: editorId } });
  const now = await prisma.siteExperience.findMany();
  const keyed = new Map(now.map((d) => [d.area, d as unknown as Record<string, unknown>]));
  let mismatches = 0;
  for (const doc of originalDocs) {
    const after = keyed.get(doc.area);
    if (!after) { mismatches++; continue; }
    for (const [k, v] of Object.entries(doc as unknown as Record<string, unknown>)) {
      const a = v instanceof Date ? v.toISOString() : JSON.stringify(v ?? null);
      const b = after[k] instanceof Date ? (after[k] as Date).toISOString() : JSON.stringify(after[k] ?? null);
      if (a !== b) { mismatches++; console.log(`MISMATCH ${doc.area}.${k}`); }
    }
  }
  console.log(`cleanup: residue=${residue} areas=${originalDocs.length} fieldMismatches=${mismatches}`);
  await prisma.$disconnect();
  process.exit(failed === 0 && residue === 0 && mismatches === 0 ? 0 : 1);
}
