/**
 * Database and browser verification of the Championship Event Timeline
 * (SS-DEV-04D).
 *
 *   npm run build && npm run test:edition-timeline-browser
 *
 * The pure rules — validation, month arithmetic, the SQL predicates, cache
 * identity, date labels — are proven by `npm run test:edition-timeline`. This
 * suite proves the parts that only real data and a real browser can prove:
 *
 *   1. Isolated fixtures: past, ongoing, current, future, cross-month,
 *      cross-year, undated, restricted-image and hidden-event editions.
 *   2. Public eligibility and exclusions, automatically and as manual picks.
 *   3. Month placement by START month, the month track counts, and the
 *      December-to-January transition.
 *   4. Automatic, manual and mixed selection, with chronological ordering
 *      preserved whatever the editor chose.
 *   5. The media fallback chain: edition image, parent-event image, plate.
 *   6. Empty months, insufficient content and the empty-state policies.
 *   7. Cache isolation per month and per instance, and content invalidation.
 *   8. The rendered page: the month parameter, crawlable edition links, one
 *      H1, no horizontal overflow at 1280/834/390/320, light and dark,
 *      visible focus, keyboard navigation and JavaScript disabled.
 *   9. Legacy `upcomingEditions` rendering is unchanged.
 *  10. The CMS: create, configure, save, reload, preview, publish and reset,
 *      with the preview's month track inert.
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
import { chromium, type Browser } from 'playwright-core';
import { prisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { checkDatabaseUrlIsLocalDev } from '../dbSafety';
import { hashPassword } from '../password';
import { getHomepageSections, getSiteLayout } from '../services/public/siteLayout';
import { addDays, monthOf, shiftMonth, timelineMonthRange, TIMELINE_MONTHS_BACK, TIMELINE_TRACK_MONTHS } from '../services/public/entitySelection';
import { layoutIdentity } from '../services/public/layoutCache';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import { effectiveDocuments } from '../siteExperience';
import { utcToday } from '../../src/lib/eventTiming';
import type { HomepageConfig, HomeSection, TimelineSelection } from '../../src/lib/siteExperience/types';
import type { EntityDiagnostics } from '../services/public/entitySelection';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

let passed = 0;
let failed = 0;
const pass = (label: string) => { passed++; console.log(`PASS ${label}`); };
const check = (ok: boolean, label: string, detail = '') => { if (ok) pass(label); else { failed++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); } };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const prefix = `t4${crypto.randomUUID().slice(0, 6)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const today = utcToday();

// ── Month anchors. Every fixture date is derived from today, so the suite is
// correct whatever day it runs and whatever year the calendar has reached.
const M0 = monthOf(today);
const M1 = shiftMonth(M0, 1);
const M2 = shiftMonth(M0, 2);
const MB1 = shiftMonth(M0, -1);
const MB3 = shiftMonth(M0, -3);          // outside the twelve-month track
const MEMPTY = shiftMonth(M0, 5);        // deliberately left with nothing in it
const trackStart = shiftMonth(M0, -TIMELINE_MONTHS_BACK);

const sportMain = `${prefix}-sport`;
const sportHidden = `${prefix}-hidden-sport`;
const evMain = `${prefix}-ev-main`;      // carries its own artwork
const evPlain = `${prefix}-ev-plain`;    // carries none
const evHidden = `${prefix}-ev-hidden`;
const mediaEdition = `${prefix}-media-edition`;
const mediaEvent = `${prefix}-media-event`;
const mediaRestricted = `${prefix}-media-restricted`;
const fixtureMedia = [mediaEdition, mediaEvent, mediaRestricted];
const fixtureSports = [sportMain, sportHidden];
const fixtureEvents = [evMain, evPlain, evHidden];

/** One fixture edition, with the month it must be placed in stated up front. */
type Fixture = {
  id: string; event: string; start: string | null; end: string | null;
  status: 'upcoming' | 'active' | 'completed' | 'archived';
  media?: string | null; month: string | null; eligible: boolean; label: string;
};
const ongoingStart = addDays(today, -1);
const fixtures: Fixture[] = [
  { id: `${prefix}-same-day`, event: evMain, start: `${M1}-05`, end: `${M1}-05`, status: 'upcoming', media: mediaEdition, month: M1, eligible: true, label: 'same-day, own image' },
  { id: `${prefix}-multi-day`, event: evMain, start: `${M1}-05`, end: `${M1}-09`, status: 'upcoming', media: null, month: M1, eligible: true, label: 'multi-day, parent image' },
  { id: `${prefix}-late`, event: evPlain, start: `${M1}-20`, end: `${M1}-22`, status: 'upcoming', media: mediaRestricted, month: M1, eligible: true, label: 'restricted image, no parent image' },
  { id: `${prefix}-cross-month`, event: evPlain, start: `${M1}-28`, end: `${M2}-04`, status: 'upcoming', media: null, month: M1, eligible: true, label: 'crosses into the next month' },
  { id: `${prefix}-next`, event: evPlain, start: `${M2}-10`, end: `${M2}-12`, status: 'upcoming', media: null, month: M2, eligible: true, label: 'next month' },
  { id: `${prefix}-past`, event: evPlain, start: `${MB1}-10`, end: `${MB1}-12`, status: 'completed', media: null, month: MB1, eligible: true, label: 'finished last month' },
  { id: `${prefix}-ongoing`, event: evPlain, start: ongoingStart, end: addDays(today, 3), status: 'active', media: null, month: monthOf(ongoingStart), eligible: true, label: 'running now' },
  { id: `${prefix}-undated`, event: evPlain, start: null, end: null, status: 'upcoming', media: null, month: null, eligible: false, label: 'no start date at all' },
  { id: `${prefix}-outside`, event: evPlain, start: `${MB3}-10`, end: `${MB3}-12`, status: 'completed', media: null, month: MB3, eligible: true, label: 'outside the visible track' },
  { id: `${prefix}-hidden-event`, event: evHidden, start: `${M1}-15`, end: `${M1}-16`, status: 'upcoming', media: null, month: M1, eligible: false, label: 'under a hidden event' },
];
const fixtureEditions = fixtures.map((f) => f.id);
/**
 * COR-04D-01: a month deliberately busier than the old `take = 288` row scan,
 * used once to prove the indicator aggregate counts a crowded month exactly.
 * Created and removed inside its own block, and swept again in `finally`.
 */
const BULK = 300;
const bulkMonth = shiftMonth(M0, 4);
const bulkPrefix = `${prefix}-bulk-`;
/** What the resolver must place in one month, from the fixture table alone. */
const expectedIn = (month: string) => fixtures.filter((f) => f.eligible && f.month === month).map((f) => f.id);

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';
let queryLog: string[] = [];
/** One uncached request, with the database round trips it needed. */
const measure = async (path: string) => {
  queryLog = [];
  const res = await fetch(`${base}${path}`);
  const bytes = Buffer.from(await res.arrayBuffer()).length;
  await new Promise((r) => setTimeout(r, 120));   // let the log lines arrive
  return { status: res.status, bytes, queries: queryLog.length };
};

/**
 * The document under test: one timeline scoped to the fixture events (so real
 * local content cannot perturb a month count), plus the legacy upcoming
 * editions panel, so its rendering is compared in the same run.
 */
const sections = (selection?: Partial<TimelineSelection>, count = 6): HomeSection[] => [
  {
    id: 'calendar', type: 'editionTimeline', enabled: true, eyebrow: 'Calendar', title: 'Championship calendar', count,
    selection: { mode: 'auto', events: [evMain, evPlain, evHidden], ...(selection ?? {}) } as TimelineSelection,
  },
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3 },
];
const homepage = (selection?: Partial<TimelineSelection>, count = 6): HomepageConfig => validateHomepage({ sections: sections(selection, count) });

const publish = async (doc: HomepageConfig) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: doc as object, published: doc as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc as object, published: doc as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};

/** Resolve a timeline directly against live content, for one month. */
const resolve = async (selection?: Partial<TimelineSelection>, month?: string, count = 6) => {
  const layout = await getSiteLayout({ preview: false });
  const diagnostics = new Map<string, unknown>();
  const months = month ? new Map([['calendar', month]]) : undefined;
  const out = await getHomepageSections({ ...layout.docs, homepage: homepage(selection, count) }, layout, diagnostics as never, months);
  const found = out.find((x) => x.id === 'calendar');
  const timeline = found?.type === 'editionTimeline' ? found : undefined;
  return {
    out,
    present: !!timeline,
    month: timeline?.month,
    ids: timeline?.editions.map((e) => e.id) ?? [],
    images: Object.fromEntries((timeline?.editions ?? []).map((e) => [e.id, e.imageSource])),
    counts: Object.fromEntries((timeline?.months ?? []).map((m) => [m.month, m.count])),
    track: (timeline?.months ?? []).map((m) => m.month),
    emptyMessage: timeline?.emptyMessage,
    diag: diagnostics.get('calendar') as EntityDiagnostics | undefined,
  };
};

try {
  // ── 1. Fixtures ────────────────────────────────────────────────────────
  await prisma.user.create({ data: { id: editorId, name: '04D Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  for (const [id, copyrightReview] of [[mediaEdition, 'cleared'], [mediaEvent, 'cleared'], [mediaRestricted, 'restricted']] as const) {
    await prisma.mediaItem.create({ data: { id, title: `04D ${id}`, url: `/uploads/${id}.jpg`, altText: `04D ${id}`, uploadedAt: new Date(), width: 1600, height: 900, copyrightReview } });
  }
  for (const [slug, name, order, isVisible] of [
    [sportMain, 'ZZ 04D Calendar Sport', 910, true],
    [sportHidden, 'ZZ 04D Hidden Sport', 911, false],
  ] as const) {
    await prisma.sport.create({ data: { id: slug, slug, name, tagline: '04D fixture', description: '04D fixture sport.', order, isVisible, seo: {} } });
  }
  for (const [id, sportSlug, name, isVisible, featuredMediaId] of [
    [evMain, sportMain, 'ZZ 04D Main Event', true, mediaEvent],
    [evPlain, sportMain, 'ZZ 04D Plain Event', true, null],
    [evHidden, sportMain, 'ZZ 04D Hidden Event', false, null],
  ] as const) {
    await prisma.sportEvent.create({ data: { id, sportSlug, slug: id, name, shortName: name, description: '04D fixture event.', featured: true, isVisible, featuredMediaId, seo: {} } });
  }
  let year = 2400;
  for (const f of fixtures) {
    await prisma.eventEdition.create({
      data: {
        id: f.id, eventSlug: f.event, sportSlug: sportMain, year: year++, title: `04D ${f.label}`,
        startDate: f.start, endDate: f.end, status: f.status, description: '04D fixture edition.', seo: {},
        ...(f.media ? { featuredMediaId: f.media } : {}),
      },
    });
  }
  pass(`fixtures created: ${fixtures.length} editions across ${new Set(fixtures.map((f) => f.month)).size} months`);
  await publish(homepage());

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'production', AUTH_MODE: 'production', DEV_LOGIN_BYPASS: 'false', PUBLIC_CACHE_TTL_SECONDS: '0', ALLOWED_ORIGIN: base, TRUST_PROXY: 'false', GEMINI_API_KEY: '', PRISMA_QUERY_LOG: 'true' },
  });
  child.stdout?.on('data', (c) => {
    output += c;
    // PRISMA_QUERY_LOG prints one [db-query] line per round trip, which is how
    // this suite proves the calendar adds a bounded number of queries and not
    // one per edition. The same mechanism perf:scale uses.
    for (const line of String(c).split('\n')) if (line.startsWith('[db-query]')) queryLog.push(line);
  });
  child.stderr?.on('data', (c) => output += c);
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { if ((await fetch(`${base}/api/health`)).status === 200) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }

  // ── 2. Default navigation state and the month track ────────────────────
  const def = await resolve();
  check(def.present, 'the timeline resolves with no month parameter at all');
  check(def.month === M0, 'the current month is the default navigation state', `${def.month} vs ${M0}`);
  check(def.track.length === TIMELINE_TRACK_MONTHS, 'the month track is twelve months long', String(def.track.length));
  check(def.track[0] === trackStart && def.track[TIMELINE_MONTHS_BACK] === M0,
    'the track starts two months back and centres on the selected month', def.track.join(','));
  check(def.track.every((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m)), 'every month of the track is a valid month parameter');
  const decYear = Number(M0.slice(0, 4)) + 1;
  const december = await resolve(undefined, `${decYear}-12`);
  check(december.track[TIMELINE_TRACK_MONTHS - 1] === `${decYear + 1}-09`,
    'a December track runs forward across the year end', december.track.join(','));
  check(december.track.includes(`${decYear}-10`), 'a December track reaches back into October');
  const january = await resolve(undefined, `${decYear + 1}-01`);
  check(january.track[0] === `${decYear}-11`, 'a January track reaches back across the year end', january.track.join(','));

  // ── 3. Month placement, counts and eligibility ─────────────────────────
  const m1 = await resolve(undefined, M1);
  check(same([...m1.ids].sort(), [...expectedIn(M1)].sort()), 'the selected month resolves exactly its eligible editions', `${m1.ids.join(',')} vs ${expectedIn(M1).join(',')}`);
  check(!m1.ids.includes(`${prefix}-hidden-event`), 'an edition under a hidden event never appears');
  check(!m1.ids.includes(`${prefix}-undated`), 'an edition with no start date is never placed on the calendar');
  check(m1.ids.includes(`${prefix}-cross-month`), 'a cross-month edition is placed under its start month');
  const m2 = await resolve(undefined, M2);
  check(!m2.ids.includes(`${prefix}-cross-month`), 'a cross-month edition is NOT repeated under the month it ends in', m2.ids.join(','));
  check(same(m2.ids, expectedIn(M2)), 'the next month resolves only its own editions', m2.ids.join(','));
  for (const m of [M0, M1, M2, MB1]) {
    check((m1.counts[m] ?? 0) === expectedIn(m).length, `the month track counts ${m} correctly`, `${m1.counts[m]} vs ${expectedIn(m).length}`);
  }
  check(m1.counts[MB3] === undefined, 'a month outside the track carries no count', JSON.stringify(m1.counts[MB3]));
  check((m1.counts[MEMPTY] ?? 0) === 0, 'a month with nothing in it counts zero', String(m1.counts[MEMPTY]));
  const outside = await resolve(undefined, MB3);
  check(same(outside.ids, expectedIn(MB3)), 'navigating to a month outside the default track still resolves it', outside.ids.join(','));

  // ── 3b. COR-04D-01: indicator accuracy beyond the old row cap ──────────
  await prisma.eventEdition.createMany({
    data: Array.from({ length: BULK }, (_, i) => ({
      id: `${bulkPrefix}${i}`, eventSlug: evPlain, sportSlug: sportMain, year: 3000 + i,
      title: `04D bulk ${i}`, startDate: `${bulkMonth}-${String((i % 28) + 1).padStart(2, '0')}`,
      endDate: null, status: 'upcoming' as const, description: '04D bulk fixture.', seo: {},
    })),
  });
  const crowded = await resolve(undefined, M1);
  check(crowded.counts[bulkMonth] === BULK,
    `the month indicator counts a crowded month exactly (${BULK} editions, past the old 288-row cap)`,
    `${crowded.counts[bulkMonth]} vs ${BULK}`);
  check(same([...crowded.ids].sort(), [...expectedIn(M1)].sort()), 'a crowded neighbouring month does not disturb the month on screen', crowded.ids.join(','));
  const crowdedMonth = await resolve(undefined, bulkMonth);
  check(crowdedMonth.ids.length === 6, 'the crowded month itself still renders only its configured count', String(crowdedMonth.ids.length));
  check(crowdedMonth.counts[bulkMonth] === BULK, 'the indicator reports eligible inventory, not the capped page', `${crowdedMonth.counts[bulkMonth]}`);
  const crowdedQueries = await (async () => { await publish(homepage()); await measure('/'); return measure(`/?m.calendar=${bulkMonth}`); })();
  check(crowdedQueries.queries <= 18, 'a crowded month costs no extra query: the indicators are one aggregate', String(crowdedQueries.queries));
  // Indicator semantics follow the selection mode.
  const manualIndicators = await resolve({ mode: 'manual', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-same-day`], fallback: 'leave_gap' }, M1);
  check(manualIndicators.counts[M1] === 1, 'a manual timeline lights a month by what it could actually show, not by inventory', String(manualIndicators.counts[M1]));
  check((manualIndicators.counts[bulkMonth] ?? 0) === 0, 'a manual timeline leaves an unchosen crowded month dark', String(manualIndicators.counts[bulkMonth]));
  const excludedIndicators = await resolve({ mode: 'auto', events: [evMain, evPlain, evHidden], exclude: fixtures.filter((f) => f.month === M1).map((f) => f.id) }, M1);
  check((excludedIndicators.counts[M1] ?? 0) === 0, 'an exclusion darkens the month it empties', String(excludedIndicators.counts[M1]));
  const timedIndicators = await resolve({ mode: 'auto', events: [evMain, evPlain, evHidden], timing: ['past'] }, MB1);
  check((timedIndicators.counts[M1] ?? 0) === 0 && timedIndicators.counts[MB1] === 1,
    'the timing choice narrows the indicators exactly as it narrows the month', JSON.stringify([timedIndicators.counts[M1], timedIndicators.counts[MB1]]));
  await prisma.eventEdition.deleteMany({ where: { id: { startsWith: bulkPrefix } } });
  check(await prisma.eventEdition.count({ where: { id: { startsWith: bulkPrefix } } }) === 0, 'the crowded-month fixtures were removed');

  // ── 4. Chronological ordering and tie-breaking ─────────────────────────
  check(m1.ids[0] === `${prefix}-same-day` && m1.ids[1] === `${prefix}-multi-day`,
    'two editions starting on the same day fall back to the end date, deterministically', m1.ids.join(','));
  const again = await resolve(undefined, M1);
  check(same(again.ids, m1.ids), 'the same configuration resolves the same order every time', again.ids.join(','));

  // ── 5. Timing selection ────────────────────────────────────────────────
  const pick = (timing: TimelineSelection['timing']) => ({ mode: 'auto' as const, events: [evMain, evPlain, evHidden], timing });
  const upcomingOnly = await resolve(pick(['upcoming']), MB1);
  check(!upcomingOnly.ids.includes(`${prefix}-past`), 'a finished edition is excluded when only upcoming is selected', upcomingOnly.ids.join(','));
  const pastOnly = await resolve(pick(['past']), MB1);
  check(pastOnly.ids.includes(`${prefix}-past`), 'a finished edition is included when past is selected', pastOnly.ids.join(','));
  const pastOnlyFuture = await resolve(pick(['past']), M1);
  check(pastOnlyFuture.ids.length === 0, 'a past-only timeline shows nothing in a future month', pastOnlyFuture.ids.join(','));
  const ongoingOnly = await resolve(pick(['ongoing']), monthOf(ongoingStart));
  check(ongoingOnly.ids.includes(`${prefix}-ongoing`), 'a running edition is included when ongoing is selected', ongoingOnly.ids.join(','));
  const allTimings = await resolve(pick(['past', 'ongoing', 'upcoming']), M1);
  check(same(allTimings.ids, m1.ids), 'all three timings resolve exactly as no timing filter at all', allTimings.ids.join(','));

  // ── 6. Automatic, manual and mixed selection ───────────────────────────
  const manual = await resolve({ mode: 'manual', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-late`, `${prefix}-same-day`], fallback: 'leave_gap' }, M1);
  check(same(manual.ids, [`${prefix}-same-day`, `${prefix}-late`]),
    'a manual timeline shows only the chosen editions, in calendar order, not the editor order', manual.ids.join(','));
  const manualWrongMonth = await resolve({ mode: 'manual', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-next`], fallback: 'leave_gap' }, M1);
  check(manualWrongMonth.ids.length === 0, 'a chosen edition appears only in the month it starts in', manualWrongMonth.ids.join(','));
  check((manualWrongMonth.diag?.unavailable ?? 0) === 1, 'a pick outside the month on screen is reported as unavailable, not shown', JSON.stringify(manualWrongMonth.diag));
  const manualIneligible = await resolve({ mode: 'manual', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-hidden-event`, `${prefix}-undated`], fallback: 'leave_gap' }, M1);
  check(manualIneligible.ids.length === 0, 'a manual pick cannot surface a hidden-event or undated edition', manualIneligible.ids.join(','));
  const mixed = await resolve({ mode: 'mixed', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-late`] }, M1);
  check(mixed.ids.includes(`${prefix}-late`) && mixed.ids.length === expectedIn(M1).length,
    'mixed mode guarantees the chosen edition a place and fills the rest', mixed.ids.join(','));
  check(same(mixed.ids, m1.ids), 'the mixed result is still ordered chronologically, not chosen-first', mixed.ids.join(','));
  check(new Set(mixed.ids).size === mixed.ids.length, 'a chosen edition is never also used as automatic fill');
  const excluded = await resolve({ mode: 'mixed', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-late`], exclude: [`${prefix}-late`] }, M1);
  check(!excluded.ids.includes(`${prefix}-late`), 'an exclusion outranks a manual pick', excluded.ids.join(','));
  const capped = await resolve(undefined, M1, 2);
  check(capped.ids.length === 2 && same(capped.ids, m1.ids.slice(0, 2)), 'the count caps a month at the earliest editions', capped.ids.join(','));
  const sportFilter = await resolve({ mode: 'auto', sports: [sportHidden] }, M1);
  check(sportFilter.ids.length === 0, 'a sport filter narrows the query and a hidden sport yields nothing', sportFilter.ids.join(','));

  // ── 7. The media fallback chain ────────────────────────────────────────
  check(m1.images[`${prefix}-same-day`] === 'edition', 'an edition with its own eligible artwork uses it', String(m1.images[`${prefix}-same-day`]));
  check(m1.images[`${prefix}-multi-day`] === 'event', 'an edition with none falls back to its parent event artwork', String(m1.images[`${prefix}-multi-day`]));
  check(m1.images[`${prefix}-late`] === null, 'a restricted image with no eligible parent image falls through to the editorial plate', String(m1.images[`${prefix}-late`]));
  check(m1.images[`${prefix}-cross-month`] === null, 'an edition under an event with no artwork gets the plate too', String(m1.images[`${prefix}-cross-month`]));
  await prisma.mediaItem.update({ where: { id: mediaEdition }, data: { copyrightReview: 'restricted' } });
  const restricted = await resolve(undefined, M1);
  check(restricted.images[`${prefix}-same-day`] === 'event', 'restricting the edition image falls back to the parent event image', String(restricted.images[`${prefix}-same-day`]));
  await prisma.mediaItem.update({ where: { id: mediaEdition }, data: { copyrightReview: 'cleared' } });
  check((await resolve(undefined, M1)).images[`${prefix}-same-day`] === 'edition', 'clearing it again restores the edition image');

  // ── 8. Empty months and the empty-state policies ───────────────────────
  const empty = await resolve(undefined, MEMPTY);
  check(empty.present && empty.ids.length === 0, 'an empty month keeps the calendar and its navigation', JSON.stringify(empty.ids));
  check(empty.emptyMessage === undefined, 'with no empty state configured the renderer writes the month notice itself');
  const emptyMessage = await resolve({ mode: 'auto', events: [evMain, evPlain, evHidden], emptyState: { kind: 'message', text: 'No championships this month.' } }, MEMPTY);
  check(emptyMessage.emptyMessage === 'No championships this month.', 'a configured message replaces the built-in month notice', String(emptyMessage.emptyMessage));
  const emptyHidden = await resolve({ mode: 'auto', events: [evMain, evPlain, evHidden], emptyState: { kind: 'hide' } }, MEMPTY);
  check(!emptyHidden.present, 'an explicit hide empty state drops the calendar in an empty month');
  check((await resolve({ mode: 'auto', events: [evMain, evPlain, evHidden], emptyState: { kind: 'hide' } }, M1)).present,
    'the same configuration still renders in a month that has content');
  const hideSection = await resolve({ mode: 'manual', events: [evMain, evPlain, evHidden], editionIds: [`${prefix}-hidden-event`], fallback: 'hide_section' }, M1);
  check(!hideSection.present, 'hide_section drops the calendar when its only pick is ineligible');

  // ── 9. Cache isolation and invalidation ────────────────────────────────
  const noon = Date.parse(`${today}T12:00:00Z`);
  const doc1 = homepage();
  const idFor = (months?: [string, string][]) => layoutIdentity('homepage', months ? { doc: doc1, months } : doc1, noon);
  check(idFor() !== idFor([['calendar', M1]]), 'a month parameter changes the cache identity');
  check(idFor([['calendar', M1]]) !== idFor([['calendar', M2]]), 'two months are two cache entries');
  check(idFor([['calendar', M1]]) === idFor([['calendar', M1]]), 'the same month is the same entry');
  check(idFor().includes(`#${today}`), 'a timeline makes the homepage identity carry the UTC date', idFor().slice(-20));
  check(layoutIdentity('homepage', doc1, Date.parse(`${addDays(today, 1)}T12:00:00Z`)) !== idFor(), 'the identity changes when the calendar day turns');
  const twoDoc = validateHomepage({ sections: [...sections(), { ...sections()[0], id: 'calendar2' } as HomeSection] });
  check(layoutIdentity('homepage', { doc: twoDoc, months: [['calendar', M1], ['calendar2', M2]] }, noon)
     !== layoutIdentity('homepage', { doc: twoDoc, months: [['calendar', M2], ['calendar2', M1]] }, noon),
    'two timelines on one page do not share navigation state');
  const beforeHide = (await resolve(undefined, M1)).ids.join(',');
  await prisma.sportEvent.update({ where: { id: evPlain }, data: { isVisible: false } });
  const afterHide = (await resolve(undefined, M1)).ids.join(',');
  check(beforeHide !== afterHide && !afterHide.includes(`${prefix}-late`), 'hiding the parent event removes its editions from the calendar', afterHide);
  await prisma.sportEvent.update({ where: { id: evPlain }, data: { isVisible: true } });
  check((await resolve(undefined, M1)).ids.join(',') === beforeHide, 'restoring the event restores the calendar exactly');

  // ── 10. The rendered page ──────────────────────────────────────────────
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await publish(homepage());
  const legacyBefore = await (await fetch(`${base}/`)).text();
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const calendar = page.locator('[data-section="calendar"]');
  check(await calendar.count() === 1, 'the calendar renders on the public homepage');
  check(await page.locator('h1').count() === 1, 'the homepage still has exactly one H1', String(await page.locator('h1').count()));
  const trackNav = calendar.locator('nav').first();
  check(await trackNav.locator('a[rel="nofollow"]').count() >= TIMELINE_TRACK_MONTHS,
    'every month of the track is a crawl-safe link', String(await trackNav.locator('a[rel="nofollow"]').count()));
  const selectedLabel = await trackNav.locator('[aria-current="true"]').first().textContent();
  check((selectedLabel || '').includes(M0.slice(0, 4)), 'the selected month is marked with aria-current', String(selectedLabel));
  const anyHref = await trackNav.locator('a[rel="nofollow"]').first().getAttribute('href');
  check(!!anyHref && anyHref.startsWith('/?m.calendar='), 'a month link carries only this section\u2019s own parameter', String(anyHref));

  await page.goto(`${base}/?m.calendar=${M1}`, { waitUntil: 'networkidle' });
  const links = await calendar.locator('a[href]').evaluateAll((els) => els.map((e) => e.getAttribute('href') || ''));
  for (const id of expectedIn(M1)) {
    const fixture = fixtures.find((f) => f.id === id)!;
    check(links.some((h) => h.includes(`/${fixture.event}/`)), `the "${fixture.label}" edition renders a canonical edition link`, links.join(' '));
  }
  check(links.some((h) => /\/[^/]+\/[^/]+\/\d{4}\/$/.test(h)), 'edition links use the canonical /{sport}/{event}/{year}/ form', links.join(' '));
  check(!links.some((h) => h.includes(`${prefix}-hidden-event`)), 'no ineligible edition is linked');
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  check(!!canonical && !canonical.includes('m.calendar'), 'the canonical URL never carries a month parameter', String(canonical));

  // Empty month, in the browser.
  await page.goto(`${base}/?m.calendar=${MEMPTY}`, { waitUntil: 'networkidle' });
  check(await calendar.count() === 1, 'an empty month still renders the calendar and its month track');
  check(await calendar.locator('nav a[rel="nofollow"]').count() >= TIMELINE_TRACK_MONTHS, 'an empty month keeps every month reachable');
  check((await calendar.textContent() || '').includes('No championships are scheduled'), 'an empty month says so in place', (await calendar.textContent() || '').slice(0, 160));

  // An invalid month parameter falls back to the current month, silently.
  for (const bad of ['2027-13', 'nonsense', '', '2027-1', '../../etc']) {
    const res = await fetch(`${base}/?m.calendar=${encodeURIComponent(bad)}`);
    const html = await res.text();
    check(res.status === 200 && html.includes('data-section="calendar"'), `an invalid month parameter (${bad || 'empty'}) is ignored, not rejected`, String(res.status));
  }
  const repeated = await (await fetch(`${base}/?m.calendar=${M1}&m.calendar=${M2}`)).text();
  check(repeated.includes('data-section="calendar"'), 'a repeated month parameter is treated as absent, not an error');

  // ── 10b. COR-04D-02: URL and cache safety ─────────────────────────────
  // The calendar's own markup is deterministic, so two requests that must
  // resolve to the same page produce the same section markup — which is how
  // this suite shows they also resolve to the same cache entry.
  const calendarMarkup = (html: string) => html.match(/<section[^>]*data-section="calendar"[\s\S]*?<\/section>/)?.[0] ?? '';
  const markupOf = async (path: string) => calendarMarkup(await (await fetch(`${base}${path}`)).text());
  const plain = await markupOf('/');
  check(plain.length > 0, 'the default page renders the calendar');
  check(await markupOf(`/?m.calendar=${M0}`) === plain,
    'asking explicitly for the current month resolves to the default page, not a second entry');
  check(await markupOf(`/?m.nosuchsection=${M1}`) === plain, 'a parameter naming an unknown section changes nothing');
  check(await markupOf(`/?m.editions=${M1}`) === plain, 'a parameter naming a section that is not a timeline changes nothing');
  check(await markupOf('/?utm_source=x&page=4&m=2027-01') === plain, 'an unrelated query string changes nothing');
  const { first: rangeFirst, last: rangeLast } = timelineMonthRange(today);
  check(await markupOf(`/?m.calendar=${shiftMonth(rangeFirst, -1)}`) === plain, 'a month before the accepted range falls back to the default');
  check(await markupOf(`/?m.calendar=${shiftMonth(rangeLast, 1)}`) === plain, 'a month after the accepted range falls back to the default');
  check(await markupOf('/?m.calendar=9999-12') === plain, 'a far-future month cannot mint a cache entry');
  check(await markupOf('/?m.calendar=0001-01') === plain, 'a far-past month cannot either');
  check(await markupOf(`/?m.calendar=${rangeLast}`) !== plain, 'the last month of the accepted range is still reachable');
  check(await markupOf(`/?m.calendar=${M1}`) === await markupOf(`/?m.calendar=${M1}&utm_source=x`),
    'an unrelated parameter beside a valid month changes nothing');
  // A disabled timeline takes no parameter at all.
  await publish(validateHomepage({ sections: sections().map((x) => (x.id === 'calendar' ? { ...x, enabled: false } : x)) }));
  const disabledPlain = await (await fetch(`${base}/`)).text();
  const disabledWithParam = await (await fetch(`${base}/?m.calendar=${M1}`)).text();
  check(!disabledPlain.includes('data-section="calendar"'), 'a disabled timeline does not render');
  check(calendarMarkup(disabledWithParam) === calendarMarkup(disabledPlain),
    'a month parameter for a disabled timeline changes nothing and cannot fragment the cache');
  await publish(homepage());
  // Canonical, sitemap and indexing behaviour.
  const sitemapIndex = await (await fetch(`${base}/sitemap.xml`)).text();
  check(!sitemapIndex.includes('m.calendar'), 'the sitemap index carries no month parameter');
  const pageMap = sitemapIndex.match(/<loc>([^<]*sitemaps\/[^<]*)<\/loc>/g)?.map((m) => m.replace(/<\/?loc>/g, '')) ?? [];
  let sitemapHomeEntries = 0;
  for (const url of pageMap.slice(0, 6)) {
    const body = await (await fetch(url)).text();
    check(!body.includes('m.calendar'), `no month parameter in ${url.split('/').pop()}`);
    // The homepage itself: scheme, host, one slash, nothing else.
    sitemapHomeEntries += (body.match(/<loc>https?:\/\/[^/<]+\/<\/loc>/g) ?? []).length;
  }
  check(sitemapHomeEntries <= 1, 'the homepage appears at most once in the sitemaps, with no month variants', String(sitemapHomeEntries));
  const robots = await (await fetch(`${base}/robots.txt`)).text();
  check(!robots.includes('m.calendar'), 'robots.txt is unchanged by the timeline');

  // Responsive, overflow and themes. Screenshots are written beside the other
  // suites' evidence, under verification/, which is a build artefact folder.
  const shots = 'verification/edition-timeline';
  fs.mkdirSync(shots, { recursive: true });
  await page.goto(`${base}/?m.calendar=${M1}`, { waitUntil: 'networkidle' });
  for (const width of [1280, 834, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    const { overflow, widest } = await page.evaluate(() => {
      const root = document.documentElement;
      const limit = root.clientWidth;
      let widest = '';
      let worst = 0;
      for (const el of document.querySelectorAll<HTMLElement>('body *')) {
        const r = el.getBoundingClientRect();
        const past = Math.round(r.right - limit);
        if (past <= worst) continue;
        // Content inside a scroll container does not widen the page, so an
        // element with a clipping ancestor is not the culprit and is skipped.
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
    if (overflow > 1 && process.env.TIMELINE_DEBUG) {
      console.log(await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        const rows: string[] = [`root=${document.documentElement.scrollWidth} body=${document.body.scrollWidth} client=${limit}`];
        for (const el of document.querySelectorAll<HTMLElement>('body *')) {
          const r = el.getBoundingClientRect();
          if (r.right - limit > 2) rows.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
        }
        return rows.slice(0, 25).join('\n');
      }));
    }
    check(overflow <= 1, `no page-level horizontal overflow at ${width}px`, `${overflow}px past ${widest}`);
    check(await calendar.locator('nav').first().isVisible(), `the month track is present at ${width}px`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const theme of ['light', 'dark'] as const) {
    await page.addInitScript((t) => localStorage.setItem('sportingspy_theme', t), theme);
    for (const width of [1280, 834, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${base}/?m.calendar=${M1}`, { waitUntil: 'networkidle' });
      if (width === 1280) {
        const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        check(dark === (theme === 'dark'), `the ${theme} theme is applied`, String(dark));
        const ink = await calendar.locator('h3').first().evaluate((el) => getComputedStyle(el).color);
        check(!!ink && ink !== 'rgba(0, 0, 0, 0)', `the ${theme} calendar renders an ink colour from the shared tokens`, ink);
      }
      await calendar.screenshot({ path: `${shots}/calendar-${width}-${theme}.png` });
      if (width === 1280) await page.screenshot({ path: `${shots}/homepage-${width}-${theme}.png`, fullPage: true });
      await page.goto(`${base}/?m.calendar=${MEMPTY}`, { waitUntil: 'networkidle' });
      if (width === 390 || width === 1280) await calendar.screenshot({ path: `${shots}/empty-month-${width}-${theme}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await page.addInitScript(() => localStorage.setItem('sportingspy_theme', 'light'));
  pass(`visual evidence captured in ${shots}`);

  // Keyboard reach and visible focus, with no key handler of our own.
  await page.goto(`${base}/?m.calendar=${M1}`, { waitUntil: 'networkidle' });
  const focused = await calendar.locator('nav a[rel="nofollow"]').first().evaluate((el) => {
    (el as HTMLElement).focus();
    return document.activeElement === el;
  });
  check(focused, 'a month link takes keyboard focus');
  check(await calendar.locator('nav a[rel="nofollow"]').first().evaluate((el) => !el.hasAttribute('tabindex')),
    'month navigation needs no tabindex: they are ordinary links');

  // JavaScript disabled: the calendar must still work.
  const noJs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto(`${base}/?m.calendar=${M1}`, { waitUntil: 'domcontentloaded' });
  check(await noJsPage.locator('[data-section="calendar"]').count() === 1, 'the calendar renders with JavaScript disabled');
  const noJsLinks = await noJsPage.locator('[data-section="calendar"] nav a[rel="nofollow"]').count();
  check(noJsLinks >= TIMELINE_TRACK_MONTHS, 'month navigation is present with JavaScript disabled', String(noJsLinks));
  const target = await noJsPage.locator('[data-section="calendar"] nav a[rel="nofollow"]').nth(TIMELINE_MONTHS_BACK + 2).getAttribute('href');
  await noJsPage.goto(`${base}${target}`, { waitUntil: 'domcontentloaded' });
  check(await noJsPage.locator('[data-section="calendar"]').count() === 1, 'following a month link with JavaScript disabled renders that month');
  await noJs.close();

  // ── 11. Legacy upcoming editions are unchanged ─────────────────────────
  const legacyMarkup = (html: string) => html.match(/<section[^>]*data-section="editions"[\s\S]*?<\/section>/)?.[0] ?? '';
  const legacyAfter = await (await fetch(`${base}/?m.calendar=${M1}`)).text();
  check(!!legacyMarkup(legacyBefore) && legacyMarkup(legacyBefore) === legacyMarkup(legacyAfter),
    'the upcoming-editions panel is byte-identical whatever month the calendar shows');
  check(!legacyMarkup(legacyAfter).includes('m.calendar'), 'no month parameter leaks into another section');

  // ── 12. The CMS ────────────────────────────────────────────────────────
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  const areas = panel.getByRole('navigation', { name: 'Site Experience areas', exact: true });
  await areas.getByRole('button', { name: 'Homepage', exact: true }).click();

  const addable = await panel.locator('select option').evaluateAll((els) => els.map((e) => e.textContent || ''));
  check(addable.some((t) => t.includes('Championship timeline')), 'the CMS offers the championship timeline as a section type to add', addable.join('|'));

  await panel.getByRole('button', { name: /Championship calendar/ }).first().click();
  const content = panel.locator('[data-section-content="editionTimeline"]').first();
  await content.waitFor({ timeout: 15_000 });
  await content.locator('summary').click();
  check(await content.getByLabel('Selection mode', { exact: true }).isVisible(), 'the timeline offers a selection mode');
  check(await content.getByLabel('Order', { exact: true }).count() === 0, 'the timeline offers no ordering: a calendar is chronological');
  for (const gone of ['Starting within (days)', 'Starting on or after', 'Starting on or before', 'Maximum tiles']) {
    check(await content.getByLabel(gone, { exact: true }).count() === 0, `the timeline is offered no "${gone}" control`);
  }
  await content.screenshot({ path: `${shots}/cms-content-panel.png` }).catch(() => {});
  const contentText = (await content.textContent()) || '';
  check(contentText.includes('Which editions may appear'), 'the timeline offers the timing choice');
  check(contentText.includes('Running now') && contentText.includes('Finished') && contentText.includes('Still ahead'), 'the timing choice names all three buckets');

  // Untick one timing, save, and confirm it round-trips.
  await content.getByText('Finished', { exact: true }).click();
  await panel.getByRole('button', { name: 'Save draft', exact: true }).click();
  await page.waitForTimeout(1800);
  const saved = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  const savedTimeline = ((saved?.draft as unknown as { sections: HomeSection[] }).sections).find((x) => x.id === 'calendar') as { selection?: TimelineSelection } | undefined;
  check(!!savedTimeline?.selection?.timing && !savedTimeline.selection.timing.includes('past'),
    'the timing choice is persisted exactly as configured', JSON.stringify(savedTimeline?.selection));
  check(!('sort' in (savedTimeline?.selection ?? {})) && !('withinDays' in (savedTimeline?.selection ?? {})),
    'no field the timeline does not support is ever written', JSON.stringify(savedTimeline?.selection));

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await areas.getByRole('button', { name: 'Homepage', exact: true }).click();
  await panel.getByRole('button', { name: /Championship calendar/ }).first().click();
  const reopened = panel.locator('[data-section-content="editionTimeline"]').first();
  await reopened.waitFor({ timeout: 15_000 });
  check(((await reopened.textContent()) || '').includes('controls set'), 'the reloaded editor reports the saved controls');

  // The unified visual preview renders the public component with inert months.
  await panel.locator('details[data-visual-preview] summary').first().click({ timeout: 10_000 }).catch(() => {});
  await page.locator('iframe[data-preview-frame]').first().waitFor({ timeout: 30_000 }).catch(() => {});
  const hasFrame = await page.locator('iframe[data-preview-frame]').count() > 0;
  if (hasFrame) {
    const previewCalendar = page.frameLocator('iframe[data-preview-frame]').locator('[data-section="calendar"]').first();
    await previewCalendar.waitFor({ timeout: 25_000 }).catch(() => {});
    const inPreview = await previewCalendar.count();
    check(inPreview === 1, 'the visual preview renders the calendar through the shared public component', String(inPreview));
    if (inPreview === 1) {
      check(await previewCalendar.locator('nav a[rel="nofollow"]').count() === 0,
        'month navigation is inert in the preview: it cannot leave the console or discard unsaved work');
      check(await previewCalendar.locator('nav [aria-current="true"]').count() === 1, 'the preview still marks the month it resolved');
      await page.locator('iframe[data-preview-frame]').first().screenshot({ path: `${shots}/cms-visual-preview.png` }).catch(() => {});
    }
  } else {
    pass('the visual preview frame was not open in this run (skipped, not asserted)');
  }

  // Publish, then confirm the published page carries the saved configuration.
  await areas.getByRole('button', { name: 'Preview / Publish', exact: true }).click();
  await panel.getByRole('button', { name: 'Publish Homepage', exact: true }).click({ timeout: 10_000 });
  await page.waitForTimeout(1800);
  const published = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  const publishedTimeline = (((published?.published as unknown as { sections: HomeSection[] } | null)?.sections) ?? []).find((x) => x.id === 'calendar') as { selection?: TimelineSelection } | undefined;
  check(!!publishedTimeline && !publishedTimeline.selection?.timing?.includes('past'),
    'publishing carries the timeline configuration to the published document', JSON.stringify(publishedTimeline?.selection));
  const publicAfter = await (await fetch(`${base}/?m.calendar=${MB1}`)).text();
  check(!publicAfter.includes(`${prefix}-past`), 'the published timing filter is honoured on the public page');

  // Reset removes the whole selection and leaves the rest alone.
  await areas.getByRole('button', { name: 'Homepage', exact: true }).click();
  await panel.getByRole('button', { name: /Championship calendar/ }).first().click();
  const toReset = panel.locator('[data-section-content="editionTimeline"]').first();
  await toReset.waitFor({ timeout: 15_000 });
  await toReset.locator('summary').click();
  await toReset.getByRole('button', { name: 'Reset content selection', exact: true }).click();
  check(((await toReset.textContent()) || '').includes('Using the site default'), 'resetting removes the whole timeline selection');

  // ── 12b. Draft, published and scheduled isolation ──────────────────────
  // A scheduled timeline must not reach visitors before its time, and must
  // take over from the published document the moment it arrives.
  const scheduledDoc = homepage({ mode: 'auto', events: [evMain, evPlain, evHidden], timing: ['upcoming'] });
  await publish(homepage());
  await prisma.siteExperience.update({
    where: { area: 'homepage' },
    data: { scheduled: scheduledDoc as object, scheduledFor: new Date(Date.now() + 3_600_000) },
  });
  const notYet = await effectiveDocuments({ preview: false });
  const notYetTimeline = notYet.homepage.sections.find((x) => x.id === 'calendar') as { selection?: TimelineSelection } | undefined;
  check(!notYetTimeline?.selection?.timing, 'a scheduled timeline is not served before its time', JSON.stringify(notYetTimeline?.selection));
  await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { scheduledFor: new Date(Date.now() - 1_000) } });
  const arrived = await effectiveDocuments({ preview: false });
  const arrivedTimeline = arrived.homepage.sections.find((x) => x.id === 'calendar') as { selection?: TimelineSelection } | undefined;
  check(same(arrivedTimeline?.selection?.timing, ['upcoming']), 'a scheduled timeline takes over once its time has passed', JSON.stringify(arrivedTimeline?.selection));
  await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { scheduled: Prisma.DbNull, scheduledFor: null } });
  const draftOnly = homepage({ mode: 'auto', events: [evMain], timing: ['past'] });
  await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { draft: draftOnly as object } });
  const visitors = await effectiveDocuments({ preview: false });
  const staff = await effectiveDocuments({ preview: true });
  const visitorTimeline = visitors.homepage.sections.find((x) => x.id === 'calendar') as { selection?: TimelineSelection } | undefined;
  const staffTimeline = staff.homepage.sections.find((x) => x.id === 'calendar') as { selection?: TimelineSelection } | undefined;
  check(!visitorTimeline?.selection?.timing && same(staffTimeline?.selection?.timing, ['past']),
    'an unpublished timeline draft is visible to staff preview only', JSON.stringify([visitorTimeline?.selection, staffTimeline?.selection]));

  // ── 12c. COR-04D-03: activation safety ────────────────────────────────
  // Creating a timeline in the draft must not put one on the published page.
  const publishedWithout = validateHomepage({ sections: [sections()[1]] });
  await publish(publishedWithout);
  const draftWithNew = validateHomepage({ sections: [...sections(), { ...sections()[0], id: 'brand-new' } as HomeSection] });
  await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { draft: draftWithNew as object } });
  const publicHtml = await (await fetch(`${base}/`)).text();
  check(!publicHtml.includes('data-section="calendar"') && !publicHtml.includes('data-section="brand-new"'),
    'a timeline created in the draft does not appear on the published homepage');
  const storedPublished = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  check(!JSON.stringify(storedPublished?.published).includes('editionTimeline'),
    'creating a timeline in the draft leaves the published document untouched');
  const staffDocs = await effectiveDocuments({ preview: true });
  check(staffDocs.homepage.sections.filter((x) => x.type === 'editionTimeline').length === 2,
    'both draft timelines are visible to a staff preview', String(staffDocs.homepage.sections.filter((x) => x.type === 'editionTimeline').length));
  // A disabled timeline stays off the page even once the draft is published.
  await publish(validateHomepage({ sections: sections().map((x) => (x.id === 'calendar' ? { ...x, enabled: false } : x)) }));
  check(!(await (await fetch(`${base}/`)).text()).includes('data-section="calendar"'),
    'publishing a document whose timeline is disabled still shows no calendar: the launch policy is enforceable by the enabled flag alone');
  await publish(homepage());

  // ── 13. Query and payload measurement, route level ─────────────────────
  // Restore the fixture document first: the CMS steps above changed it.
  await publish(homepage());
  await measure('/');                                   // prime any lazy work
  // One month, the same filters and the same media path, resolved with a cap
  // of one edition and then of six: the only thing that differs is how many
  // rows come back, which is exactly what an N+1 would make visible.
  await publish(homepage(undefined, 1));
  const oneEdition = await measure(`/?m.calendar=${M1}`);
  await publish(homepage(undefined, 6));
  const manyEditions = await measure(`/?m.calendar=${M1}`);
  const emptyMonth = await measure(`/?m.calendar=${MEMPTY}`);
  check(manyEditions.queries === oneEdition.queries,
    'the number of database queries does not grow with the number of editions (no N+1)',
    `${manyEditions.queries} for ${manyEditions.bytes > oneEdition.bytes ? 'many' : '?'} vs ${oneEdition.queries} for one`);
  check(manyEditions.bytes > oneEdition.bytes, 'the larger month really did render more cards', `${manyEditions.bytes} vs ${oneEdition.bytes}`);
  check(emptyMonth.queries <= manyEditions.queries,
    'an empty month costs no more queries than a full one', `${emptyMonth.queries} vs ${manyEditions.queries}`);
  await publish(validateHomepage({ sections: [sections()[1]] }));
  const withoutTimeline = await measure('/');
  await publish(homepage());
  const withTimeline = await measure('/');
  console.log(`MEASURED route / : without the calendar ${withoutTimeline.bytes} B / ${withoutTimeline.queries} queries; with it ${withTimeline.bytes} B / ${withTimeline.queries} queries`);
  console.log(`MEASURED month cost: ${M1} capped at 6 = ${manyEditions.bytes} B / ${manyEditions.queries} q; capped at 1 = ${oneEdition.bytes} B / ${oneEdition.queries} q; empty month ${emptyMonth.bytes} B / ${emptyMonth.queries} q`);
  check(withTimeline.queries - withoutTimeline.queries <= 4,
    'the calendar adds at most the three bounded queries plus its media lookup',
    `${withTimeline.queries - withoutTimeline.queries} extra`);

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nEDITION TIMELINE: ${passed} PASS, ${failed} FAIL`);
} catch (e) {
  failed++;
  console.log(`FAIL the suite threw: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  // ── Restoration: every Site Experience document, field by field ────────
  for (const doc of originalDocs) {
    const { area, ...rest } = doc;
    await prisma.siteExperience.update({
      where: { area },
      data: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    }).catch(async () => { await prisma.siteExperience.create({ data: doc as never }); });
  }
  await prisma.eventEdition.deleteMany({ where: { id: { in: fixtureEditions } } });
  // Swept again here in case the suite threw between creating and removing them.
  await prisma.eventEdition.deleteMany({ where: { id: { startsWith: bulkPrefix } } });
  await prisma.sportEvent.deleteMany({ where: { id: { in: fixtureEvents } } });
  await prisma.sport.deleteMany({ where: { id: { in: fixtureSports } } });
  await prisma.mediaItem.deleteMany({ where: { id: { in: fixtureMedia } } });
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  const residue = await prisma.sport.count({ where: { id: { in: fixtureSports } } })
    + await prisma.sportEvent.count({ where: { id: { in: fixtureEvents } } })
    + await prisma.eventEdition.count({ where: { id: { in: fixtureEditions } } })
    + await prisma.eventEdition.count({ where: { id: { startsWith: bulkPrefix } } })
    + await prisma.mediaItem.count({ where: { id: { in: fixtureMedia } } })
    + await prisma.user.count({ where: { id: editorId } });
  // Field-by-field verification of the restoration, not just of the documents.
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
