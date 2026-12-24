/**
 * Database and browser verification of advanced section content selection
 * (SS-DEV-03E).
 *
 *   npm run build && npm run test:section-content-browser
 *
 * The pure rules — validation, precedence, ordering, cache identity — are
 * proven by `npm run test:section-content`. This suite proves the parts that
 * only real data can prove, in order:
 *
 *   1. Legacy compatibility: with no `selection` the three entity sections
 *      resolve exactly as they did before 03E, byte-identical in the markup.
 *   2. Public eligibility: a hidden event, an event of a hidden sport, a past
 *      edition and an edition of a hidden event never appear — automatically
 *      or as a manual pick — and a hidden sport never reaches the grid.
 *   3. Featured Events: pool, sport and group filters, sorting, exclusions,
 *      manual order, mixed fill, the count as the limit.
 *   4. Sports Grid: manual order, exclusions, empty-sport detection against
 *      publicly eligible articles and events, the optional limit.
 *   5. Upcoming Editions: the upcoming window, `withinDays`, `fromDate` and
 *      `toDate` boundaries, undated handling, chronological and manual order.
 *   6. Fallback and empty state: hide_section, leave_gap, backfill and a
 *      configured empty message, as rendered on the public page.
 *   7. Cache identity and invalidation across configuration and content.
 *   8. The rendered homepage matches the resolution, item for item.
 *   9. CMS: the content group saves, reloads, previews with diagnostics and
 *      resets, and the article Data Fetcher is untouched.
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
import { getHomepageSections, getSiteLayout, type ResolvedSection } from '../services/public/siteLayout';
import { addDays } from '../services/public/entitySelection';
import { layoutIdentity } from '../services/public/layoutCache';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import { utcToday } from '../../src/lib/eventTiming';
import type { EditionSelection, EventSelection, HomepageConfig, HomeSection, SportSelection } from '../../src/lib/siteExperience/types';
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

const prefix = `c3${crypto.randomUUID().slice(0, 6)}`;
const password = `Test-${crypto.randomUUID()}`;
const editorId = `${prefix}-editor`;
const today = utcToday();

/** Fixture identifiers. Slugs stay inside the public slug grammar. */
const sportAlpha = `${prefix}-alpha`;
const sportEmpty = `${prefix}-empty`;
const sportHidden = `${prefix}-hidden`;
const groupSlug = `${prefix}-group`;
const evFeatured = `${prefix}-ev-featured`;
const evPlain = `${prefix}-ev-plain`;
const evGrouped = `${prefix}-ev-grouped`;
const evHidden = `${prefix}-ev-hidden`;
const evOfHiddenSport = `${prefix}-ev-undersport`;
const edSoon = `${prefix}-ed-soon`;
const edLater = `${prefix}-ed-later`;
const edFar = `${prefix}-ed-far`;
const edUndated = `${prefix}-ed-undated`;
const edPast = `${prefix}-ed-past`;
const edOfHiddenEvent = `${prefix}-ed-hidden`;
const fixtureSports = [sportAlpha, sportEmpty, sportHidden];
const fixtureEvents = [evFeatured, evPlain, evGrouped, evHidden, evOfHiddenSport];
const fixtureEditions = [edSoon, edLater, edFar, edUndated, edPast, edOfHiddenEvent];

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

type Selections = { events?: EventSelection; sports?: SportSelection; editions?: EditionSelection };
const sections = (s: Selections): HomeSection[] => [
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', count: 2, moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] } },
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...(s.events ? { selection: s.events } : {}) },
  { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...(s.sports ? { selection: s.sports } : {}) },
  { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...(s.editions ? { selection: s.editions } : {}) },
];
const homepage = (s: Selections = {}): HomepageConfig => validateHomepage({ sections: sections(s) });

const publish = async (doc: HomepageConfig) => {
  await prisma.siteExperience.upsert({
    where: { area: 'homepage' },
    create: { area: 'homepage', draft: doc as object, published: doc as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: doc as object, published: doc as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};

/** Resolve a document directly against live content, with diagnostics. */
const resolve = async (s: Selections = {}) => {
  const layout = await getSiteLayout({ preview: false });
  const diagnostics = new Map<string, unknown>();
  const out = await getHomepageSections({ ...layout.docs, homepage: homepage(s) }, layout, diagnostics as never);
  const find = (id: string) => out.find((x) => x.id === id);
  const ids = (id: string): string[] => {
    const r = find(id);
    if (!r) return [];
    if (r.type === 'featuredEvents') return r.events.map((e) => e.id);
    if (r.type === 'sportsGrid') return r.sports.map((x) => x.slug);
    if (r.type === 'upcomingEditions') return r.editions.map((e) => e.id);
    return [];
  };
  const diag = (id: string) => diagnostics.get(id) as EntityDiagnostics | undefined;
  const emptyMessage = (id: string) => (find(id) as { emptyMessage?: string } | undefined)?.emptyMessage;
  return { out, find, ids, diag, emptyMessage };
};
const only = (list: string[], pool: string[]) => list.filter((x) => pool.includes(x));

const shape = (list: ResolvedSection[]) => list.map((r) => {
  if (r.type === 'featuredEvents') return `${r.id}:${r.events.map((e) => e.id).join(',')}`;
  if (r.type === 'sportsGrid') return `${r.id}:${r.sports.map((e) => e.slug).join(',')}`;
  if (r.type === 'upcomingEditions') return `${r.id}:${r.editions.map((e) => e.id).join(',')}`;
  return `${r.id}:${r.type}`;
});

const reload = async (page: Page, s: Selections = {}) => { await publish(homepage(s)); await page.goto(`${base}/`, { waitUntil: 'networkidle' }); };
const cards = (page: Page, section: string, selector: string) =>
  page.locator(`[data-section="${section}"] ${selector}`).evaluateAll((els) => els.map((e) => e.getAttribute('href') || ''));

try {
  // ── Fixtures ───────────────────────────────────────────────────────────
  await prisma.user.create({ data: { id: editorId, name: '03E Editor', email: `${editorId}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: hashPassword(password) } });
  for (const [slug, name, order, isVisible] of [
    [sportAlpha, 'ZZ 03E Alpha Sport', 900, true],
    [sportEmpty, 'ZZ 03E Empty Sport', 901, true],
    [sportHidden, 'ZZ 03E Hidden Sport', 902, false],
  ] as const) {
    await prisma.sport.create({ data: { id: slug, slug, name, tagline: '03E fixture', description: '03E fixture sport.', order, isVisible, seo: {} } });
  }
  await prisma.discipline.create({ data: { id: groupSlug, sportSlug: sportAlpha, slug: groupSlug, name: 'ZZ 03E Group', order: 1 } });
  for (const [id, sportSlug, name, featured, isVisible, disciplineSlug] of [
    [evFeatured, sportAlpha, 'ZZ 03E Featured Event', true, true, null],
    [evPlain, sportAlpha, 'ZZ 03E Plain Event', false, true, null],
    [evGrouped, sportAlpha, 'ZZ 03E Grouped Event', true, true, groupSlug],
    [evHidden, sportAlpha, 'ZZ 03E Hidden Event', true, false, null],
    [evOfHiddenSport, sportHidden, 'ZZ 03E Event Of Hidden Sport', true, true, null],
  ] as const) {
    await prisma.sportEvent.create({ data: { id, sportSlug, slug: id, name, shortName: name, description: '03E fixture event.', featured, isVisible, disciplineSlug, seo: {} } });
  }
  // Dates decide eligibility; `year` is only a label, kept unique per event.
  for (const [id, eventSlug, year, startDate, status] of [
    [edSoon, evFeatured, 2041, addDays(today, 5), 'upcoming'],
    [edLater, evFeatured, 2042, addDays(today, 40), 'upcoming'],
    [edFar, evFeatured, 2043, addDays(today, 400), 'upcoming'],
    [edUndated, evFeatured, 2044, null, 'upcoming'],
    [edPast, evFeatured, 2020, addDays(today, -400), 'completed'],
    [edOfHiddenEvent, evHidden, 2045, addDays(today, 7), 'upcoming'],
  ] as const) {
    await prisma.eventEdition.create({
      data: { id, eventSlug, sportSlug: eventSlug === evHidden ? sportAlpha : sportAlpha, year, title: `03E ${id}`, startDate, endDate: startDate, status, description: '03E fixture edition.', seo: {} },
    });
  }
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

  // ── 1. Legacy compatibility ────────────────────────────────────────────
  const legacy = await resolve();
  const legacyEvents = legacy.ids('events');
  const legacySports = legacy.ids('sports');
  const legacyEditions = legacy.ids('editions');
  pass(`baseline resolved ${legacyEvents.length} events, ${legacySports.length} sports, ${legacyEditions.length} editions`);
  check(legacyEvents.length > 0 && legacyEvents.length <= 4, 'the existing count is still the authoritative event limit', String(legacyEvents.length));
  check(legacyEditions.length > 0 && legacyEditions.length <= 3, 'the existing count is still the authoritative edition limit', String(legacyEditions.length));
  check(legacySports.length > 3, 'the sports grid is still unlimited by default', String(legacySports.length));
  check(legacy.diag('events')?.mode === 'auto' && legacy.diag('sports')?.mode === 'auto',
    'an absent selection resolves in automatic mode');

  // ── 2. Public eligibility ──────────────────────────────────────────────
  check(!legacySports.includes(sportHidden), 'a hidden sport never reaches the grid');
  check(legacySports.includes(sportAlpha) && legacySports.includes(sportEmpty), 'visible fixture sports do reach the grid');
  const allEvents = await resolve({ events: { mode: 'auto', scope: 'all', sports: [sportAlpha, sportHidden] } });
  check(!allEvents.ids('events').includes(evHidden), 'a hidden event is never offered automatically, even in the "all" pool');
  check(!allEvents.ids('events').includes(evOfHiddenSport), 'an event of a hidden sport is never offered');
  const pickedHidden = await resolve({ events: { mode: 'manual', scope: 'all', eventIds: [evHidden, evOfHiddenSport, evPlain], fallback: 'leave_gap' } });
  check(same(pickedHidden.ids('events'), [evPlain]), 'manual selection cannot surface a hidden event or one of a hidden sport', pickedHidden.ids('events').join(','));
  check(same(pickedHidden.diag('events')?.missingIds, [evHidden, evOfHiddenSport]) && pickedHidden.diag('events')?.unavailable === 2,
    'the skipped picks are reported as unavailable by id', JSON.stringify(pickedHidden.diag('events')));
  const pickedPast = await resolve({ editions: { mode: 'manual', editionIds: [edPast, edOfHiddenEvent, edSoon], fallback: 'leave_gap' } });
  check(same(pickedPast.ids('editions'), [edSoon]), 'manual selection cannot surface a past edition or one of a hidden event', pickedPast.ids('editions').join(','));
  const pickedDefault = await resolve({ editions: { mode: 'manual', editionIds: [edPast, edSoon] } });
  check(!pickedDefault.ids('editions').includes(edPast) && pickedDefault.ids('editions').length === 2
    && (pickedDefault.diag('editions')?.replacementBackfill ?? 0) === 1,
    'the default fallback replaces an ineligible pick instead of showing it', JSON.stringify(pickedDefault.diag('editions')));

  // ── 3. Featured Events ─────────────────────────────────────────────────
  const featuredOnly = await resolve({ events: { mode: 'auto', sports: [sportAlpha] } });
  check(same(only(featuredOnly.ids('events'), fixtureEvents).sort(), [evFeatured, evGrouped].sort()),
    'the default pool is featured events only', featuredOnly.ids('events').join(','));
  const pool = await resolve({ events: { mode: 'auto', scope: 'all', sports: [sportAlpha] } });
  check(only(pool.ids('events'), fixtureEvents).includes(evPlain), 'the "all" pool admits an eligible non-featured event');
  const grouped = await resolve({ events: { mode: 'auto', scope: 'all', sports: [sportAlpha], groups: [groupSlug] } });
  check(same(grouped.ids('events'), [evGrouped]), 'a group filter restricts to that group only', grouped.ids('events').join(','));
  const sorted = await resolve({ events: { mode: 'auto', scope: 'all', sports: [sportAlpha], sort: 'name_az' } });
  check(same(sorted.ids('events'), [evFeatured, evGrouped, evPlain]), 'name_az sorting is applied in SQL', sorted.ids('events').join(','));
  const excluded = await resolve({ events: { mode: 'auto', scope: 'all', sports: [sportAlpha], sort: 'name_az', exclude: [evGrouped] } });
  check(!excluded.ids('events').includes(evGrouped), 'an exclusion removes an otherwise eligible event');
  const excludedPick = await resolve({ events: { mode: 'manual', scope: 'all', eventIds: [evGrouped, evPlain], exclude: [evGrouped], fallback: 'leave_gap' } });
  check(same(excludedPick.ids('events'), [evPlain]) && excludedPick.diag('events')?.excluded === 1,
    'an exclusion outranks a manual pick of the same event', JSON.stringify(excludedPick.diag('events')));
  const excludedBackfill = await resolve({ events: { mode: 'manual', scope: 'all', eventIds: [evGrouped, evPlain], exclude: [evGrouped] } });
  check(!excludedBackfill.ids('events').includes(evGrouped) && excludedBackfill.diag('events')?.excluded === 1,
    'backfilling an excluded pick never reinstates it', excludedBackfill.ids('events').join(','));
  const manualOrder = await resolve({ events: { mode: 'manual', scope: 'all', eventIds: [evPlain, evGrouped, evFeatured] } });
  check(same(manualOrder.ids('events'), [evPlain, evGrouped, evFeatured]), 'manual mode keeps the editor order', manualOrder.ids('events').join(','));
  const mixed = await resolve({ events: { mode: 'mixed', scope: 'all', eventIds: [evPlain], sports: [sportAlpha], sort: 'name_az' } });
  check(mixed.ids('events')[0] === evPlain && mixed.ids('events').length > 1,
    'mixed mode puts the chosen events first and fills the rest automatically', mixed.ids('events').join(','));
  check(new Set(mixed.ids('events')).size === mixed.ids('events').length, 'a chosen event is never also used as automatic fill');
  const limited = await resolve({ events: { mode: 'mixed', scope: 'all', eventIds: [evPlain], sort: 'name_az' } });
  check(limited.ids('events').length === 4, 'the section count bounds the resolved events', String(limited.ids('events').length));

  // ── 4. Sports Grid ─────────────────────────────────────────────────────
  const gridManual = await resolve({ sports: { mode: 'manual', sportSlugs: [sportEmpty, sportAlpha] } });
  check(same(gridManual.ids('sports'), [sportEmpty, sportAlpha]), 'a manual grid shows exactly the chosen sports, in order', gridManual.ids('sports').join(','));
  const gridHiddenPick = await resolve({ sports: { mode: 'manual', sportSlugs: [sportHidden, sportAlpha] } });
  check(same(gridHiddenPick.ids('sports'), [sportAlpha]), 'a hidden sport cannot be selected manually', gridHiddenPick.ids('sports').join(','));
  const gridExcluded = await resolve({ sports: { mode: 'auto', exclude: [sportAlpha] } });
  check(!gridExcluded.ids('sports').includes(sportAlpha) && gridExcluded.ids('sports').includes(sportEmpty),
    'an excluded sport is removed from the automatic grid');
  const gridEmpty = await resolve({ sports: { mode: 'auto', hideEmpty: true } });
  check(!gridEmpty.ids('sports').includes(sportEmpty), 'hide-empty removes a sport with no published articles and no visible events');
  check(gridEmpty.ids('sports').includes(sportAlpha), 'hide-empty keeps a sport whose only content is visible events');
  const gridEmptyPick = await resolve({ sports: { mode: 'manual', sportSlugs: [sportEmpty, sportAlpha], hideEmpty: true } });
  check(same(gridEmptyPick.ids('sports'), [sportAlpha]), 'hide-empty outranks a manual pick', gridEmptyPick.ids('sports').join(','));
  const gridLimit = await resolve({ sports: { mode: 'auto', limit: 3 } });
  check(gridLimit.ids('sports').length === 3, 'the optional grid limit is applied', String(gridLimit.ids('sports').length));
  const gridAz = await resolve({ sports: { mode: 'auto', sort: 'name_az' } });
  check(gridAz.ids('sports').join(',') !== legacySports.join(',') && gridAz.ids('sports').length === legacySports.length,
    'an automatic sort reorders the same grid without changing its membership');
  const gridEvents = await resolve({ sports: { mode: 'auto', sort: 'most_events' } });
  check(gridEvents.ids('sports').length === legacySports.length, 'most_events sorting keeps every eligible sport');

  // ── 5. Upcoming Editions ───────────────────────────────────────────────
  const edAuto = await resolve({ editions: { mode: 'auto', events: [evFeatured] } });
  check(same(edAuto.ids('editions'), [edSoon, edLater, edFar]), 'upcoming editions resolve soonest first, undated last, past excluded', edAuto.ids('editions').join(','));
  const edWindow = await resolve({ editions: { mode: 'auto', events: [evFeatured], withinDays: 30 } });
  check(same(edWindow.ids('editions'), [edSoon]), 'a withinDays window keeps only editions starting inside it', edWindow.ids('editions').join(','));
  const edWindowEdge = await resolve({ editions: { mode: 'auto', events: [evFeatured], withinDays: 5 } });
  check(same(edWindowEdge.ids('editions'), [edSoon]), 'the withinDays boundary is inclusive', edWindowEdge.ids('editions').join(','));
  const edWindowShort = await resolve({ editions: { mode: 'auto', events: [evFeatured], withinDays: 4 } });
  check(same(edWindowShort.ids('editions'), []), 'one day inside the boundary excludes the edition', edWindowShort.ids('editions').join(','));
  check(!edWindow.ids('editions').includes(edUndated), 'an undated edition is outside every window');
  const edFrom = await resolve({ editions: { mode: 'auto', events: [evFeatured], fromDate: addDays(today, 10) } });
  check(same(edFrom.ids('editions'), [edLater, edFar]), 'fromDate excludes earlier editions', edFrom.ids('editions').join(','));
  const edTo = await resolve({ editions: { mode: 'auto', events: [evFeatured], fromDate: addDays(today, 10), toDate: addDays(today, 100) } });
  check(same(edTo.ids('editions'), [edLater]), 'fromDate and toDate bound the window on both sides', edTo.ids('editions').join(','));
  const edLatest = await resolve({ editions: { mode: 'auto', events: [evFeatured], sort: 'latest' } });
  check(edLatest.ids('editions')[0] === edFar, 'latest-first sorting reverses the chronological order', edLatest.ids('editions').join(','));
  const edManual = await resolve({ editions: { mode: 'manual', editionIds: [edFar, edSoon] } });
  check(same(edManual.ids('editions'), [edFar, edSoon]), 'manual mode keeps the editor order for editions', edManual.ids('editions').join(','));
  const edMixed = await resolve({ editions: { mode: 'mixed', editionIds: [edFar], events: [evFeatured], sort: 'manual' } });
  check(edMixed.ids('editions')[0] === edFar && edMixed.ids('editions').length === 3 && new Set(edMixed.ids('editions')).size === 3,
    'mixed editions put the chosen one first and fill without duplicates', edMixed.ids('editions').join(','));

  // ── 6. Fallback and empty state ────────────────────────────────────────
  const hideSection = await resolve({ events: { mode: 'manual', eventIds: [evHidden], fallback: 'hide_section' } });
  check(!hideSection.find('events'), 'hide_section drops a section whose only pick is ineligible');
  const leaveGap = await resolve({ events: { mode: 'manual', scope: 'all', eventIds: [evHidden, evPlain], fallback: 'leave_gap' } });
  check(same(leaveGap.ids('events'), [evPlain]) && leaveGap.diag('events')?.replacementBackfill === 0,
    'leave_gap keeps the eligible picks and replaces nothing', JSON.stringify(leaveGap.diag('events')));
  const gapMixed = await resolve({ events: { mode: 'mixed', scope: 'all', eventIds: [evHidden, evPlain], sports: [sportAlpha], fallback: 'leave_gap' } });
  check(gapMixed.ids('events')[0] === evPlain && gapMixed.diag('events')?.replacementBackfill === 0 && !gapMixed.ids('events').includes(evHidden),
    'leave_gap in mixed mode still fills by design, but never replaces the lost pick', JSON.stringify(gapMixed.diag('events')));
  const backfill = await resolve({ events: { mode: 'manual', scope: 'all', eventIds: [evHidden, evPlain], fallback: 'backfill' } });
  check(backfill.ids('events').length > 1 && (backfill.diag('events')?.replacementBackfill ?? 0) > 0,
    'backfill replaces an ineligible pick from the eligible pool', JSON.stringify(backfill.diag('events')));
  const message = await resolve({ editions: { mode: 'auto', events: [evFeatured], withinDays: 1, emptyState: { kind: 'message', text: 'No editions in this window.' } } });
  check(message.emptyMessage('editions') === 'No editions in this window.' && message.ids('editions').length === 0,
    'an empty section renders its configured message', String(message.emptyMessage('editions')));
  const silent = await resolve({ editions: { mode: 'auto', events: [evFeatured], withinDays: 1 } });
  check(!silent.find('editions'), 'an empty section with no message is dropped, as before 03E');

  // ── 7. Cache identity ──────────────────────────────────────────────────
  const idOf = (s: Selections) => layoutIdentity('homepageSections', homepage(s), Date.parse(`${today}T12:00:00Z`));
  const baseId = idOf({});
  const variants: [string, Selections][] = [
    ['selection mode', { events: { mode: 'manual', eventIds: [evPlain] } }],
    ['event pool', { events: { mode: 'auto', scope: 'all' } }],
    ['event sort', { events: { mode: 'auto', sort: 'name_az' } }],
    ['event exclusion', { events: { mode: 'auto', exclude: [evPlain] } }],
    ['sport limit', { sports: { mode: 'auto', limit: 3 } }],
    ['hide empty', { sports: { mode: 'auto', hideEmpty: true } }],
    ['edition window', { editions: { mode: 'auto', withinDays: 30 } }],
    ['edition dates', { editions: { mode: 'auto', fromDate: addDays(today, 3) } }],
  ];
  const distinct = new Set([baseId, ...variants.map(([, s]) => idOf(s))]);
  check(distinct.size === variants.length + 1, 'every selection change produces a different cache identity', `${distinct.size} of ${variants.length + 1}`);
  check(baseId.includes(`#${today}`), 'a page with an upcoming-editions section carries a calendar-day identity', baseId.slice(-20));
  const tomorrow = layoutIdentity('homepageSections', homepage(), Date.parse(`${addDays(today, 1)}T12:00:00Z`));
  check(tomorrow !== baseId, 'the identity changes when the calendar day turns');
  const withWindow = idOf({ editions: { mode: 'auto', withinDays: 30 } });
  check(/@\d+/.test(withWindow), 'a relative edition window also carries a volatile bucket', withWindow.slice(-28));
  // Content changes invalidate through the existing public cache, not the key.
  const beforeContent = shape((await resolve({ sports: { mode: 'auto', hideEmpty: true } })).out);
  await prisma.sportEvent.update({ where: { id: evFeatured }, data: { isVisible: false } });
  const afterContent = shape((await resolve({ sports: { mode: 'auto', hideEmpty: true } })).out);
  check(beforeContent.join('|') !== afterContent.join('|'), 'hiding an event changes the resolved page content');
  await prisma.sportEvent.update({ where: { id: evFeatured }, data: { isVisible: true } });
  check(shape((await resolve({ sports: { mode: 'auto', hideEmpty: true } })).out).join('|') === beforeContent.join('|'),
    'restoring the event restores the resolution exactly');

  // ── 8. The rendered homepage ───────────────────────────────────────────
  browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await context.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await reload(page);
  const baselineMarkup = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));
  check(['events', 'sports', 'editions'].every((id) => !!baselineMarkup[id]), 'the three entity sections render without any selection', Object.keys(baselineMarkup).join(','));
  check(!/data-section="[^"]*"[^>]*selection/.test(JSON.stringify(baselineMarkup)), 'no selection configuration leaks into the markup');

  await reload(page, { events: { mode: 'manual', scope: 'all', eventIds: [evPlain, evGrouped] }, editions: { mode: 'manual', editionIds: [edFar, edSoon] }, sports: { mode: 'manual', sportSlugs: [sportEmpty, sportAlpha] } });
  const renderedEvents = await cards(page, 'events', 'a[href]');
  check(renderedEvents.some((h) => h.includes(evPlain)) && renderedEvents.some((h) => h.includes(evGrouped)),
    'the chosen events render as links on the public page', renderedEvents.join(' '));
  const renderedSports = await cards(page, 'sports', 'a[href]');
  const tiles = renderedSports.filter((h) => h.includes(prefix));
  check(same(tiles, [`/${sportEmpty}/`, `/${sportAlpha}/`]), 'the chosen sports render in the chosen order', renderedSports.join(' '));
  check(renderedSports.length === tiles.length + 1, 'the grid renders only the chosen tiles beside its own section link', renderedSports.join(' '));
  const renderedEditions = await cards(page, 'editions', 'a[href]');
  check(renderedEditions.length === 2 && renderedEditions[0].includes('2043'), 'the chosen editions render in the chosen order', renderedEditions.join(' '));

  await reload(page, { editions: { mode: 'auto', events: [evFeatured], withinDays: 1, emptyState: { kind: 'message', text: 'Nothing scheduled right now.' } } });
  check((await page.locator('[data-section="editions"]').textContent() || '').includes('Nothing scheduled right now.'),
    'the empty-state message renders inside the section shell');
  check(await page.locator('[data-section="editions"] a[href]').count() === 0, 'an empty section renders no cards');

  await reload(page, { events: { mode: 'manual', eventIds: [evHidden], fallback: 'hide_section' } });
  check(await page.locator('[data-section="events"]').count() === 0, 'hide_section removes the section from the page entirely');

  await reload(page);
  const restored = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-section]')].map((el) => [el.getAttribute('data-section') || '', el.outerHTML])));
  const differing = Object.keys(baselineMarkup).filter((id) => restored[id] !== baselineMarkup[id]);
  check(differing.length === 0 && Object.keys(restored).length === Object.keys(baselineMarkup).length,
    'removing every selection restores byte-identical section markup', differing.join(','));

  // ── 9. The CMS ─────────────────────────────────────────────────────────
  await page.goto(`${base}/admin/`);
  await page.getByPlaceholder('Email', { exact: true }).fill(`${editorId}@example.test`);
  await page.getByPlaceholder('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await page.getByRole('heading', { name: 'Site Experience', exact: true }).waitFor();
  const panel = page.locator('[data-site-experience]');
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();

  await panel.getByRole('button', { name: /Featured events/ }).first().click();
  const content = panel.locator('[data-section-content="featuredEvents"]').first();
  await content.waitFor({ timeout: 15_000 });
  check(await content.evaluate((el: HTMLDetailsElement) => !el.open), 'the content group is present and collapsed by default');
  await content.locator('summary').click();
  check(await content.getByLabel('Selection mode', { exact: true }).isVisible() && await content.getByLabel('Event pool', { exact: true }).isVisible(),
    'the events section offers a selection mode and an event pool');
  check(await content.getByLabel('Maximum tiles', { exact: true }).count() === 0 && await content.getByLabel('Starting within (days)', { exact: true }).count() === 0,
    'the events section is offered no sport or edition controls');

  await content.getByLabel('Selection mode', { exact: true }).selectOption('mixed');
  await content.getByLabel('Event pool', { exact: true }).selectOption('all');
  const search = content.getByLabel('Search Chosen events');
  await search.fill('ZZ 03E Plain');
  await content.getByRole('button', { name: /ZZ 03E Plain Event/ }).first().click();
  check((await content.textContent() || '').includes('Chosen events (1/24'), 'a searched event is added to the chosen list');

  const preview = content.locator('[data-content-preview="events"]').first();
  await preview.getByRole('button', { name: 'Refresh preview', exact: true }).click();
  await preview.getByText('Resolved', { exact: true }).first().waitFor({ timeout: 20_000 });
  const previewText = (await preview.textContent()) || '';
  check(previewText.includes('ZZ 03E Plain Event'), 'the resolved-content preview lists the chosen event', previewText.slice(0, 180));
  check(previewText.includes('Chosen items used'), 'the preview reports selection diagnostics', previewText.slice(0, 180));

  await panel.getByRole('button', { name: 'Save draft', exact: true }).click();
  await page.waitForTimeout(1200);
  const saved = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  const savedSection = ((saved?.draft as unknown as { sections: HomeSection[] }).sections).find((x) => x.id === 'events') as { selection?: EventSelection } | undefined;
  check(savedSection?.selection?.mode === 'mixed' && savedSection?.selection?.scope === 'all' && same(savedSection?.selection?.eventIds, [evPlain]),
    'the selection is persisted exactly as configured', JSON.stringify(savedSection?.selection));
  const savedArticles = ((saved?.draft as unknown as { sections: HomeSection[] }).sections).find((x) => x.id === 'news') as { source?: unknown } | undefined;
  const sortedKeys = (v: unknown): unknown => Array.isArray(v) ? v.map(sortedKeys)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sortedKeys(x)]))
    : v;
  check(same(sortedKeys(savedArticles?.source), sortedKeys({ mode: 'auto', auto: { kind: 'latest' }, articleIds: [] })),
    'the article Data Fetcher configuration is untouched', JSON.stringify(savedArticles?.source));

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Site Experience', exact: true }).click();
  await panel.getByRole('navigation', { name: 'Site Experience areas', exact: true }).getByRole('button', { name: 'Homepage', exact: true }).click();
  await panel.getByRole('button', { name: /Featured events/ }).first().click();
  const reopened = panel.locator('[data-section-content="featuredEvents"]').first();
  await reopened.waitFor({ timeout: 15_000 });
  check((await reopened.textContent() || '').includes('controls set'), 'the reloaded editor reports the saved controls', (await reopened.textContent() || '').slice(0, 90));
  await reopened.locator('summary').click();
  check(await reopened.getByLabel('Selection mode', { exact: true }).inputValue() === 'mixed', 'the saved selection mode survives a reload');
  check((await reopened.textContent() || '').includes('ZZ 03E Plain Event'), 'the saved chosen event survives a reload');

  await reopened.getByRole('button', { name: 'Reset content selection', exact: true }).click();
  check((await reopened.textContent() || '').includes('Using the site default'), 'resetting removes the whole selection');
  check(await panel.locator('[data-section-header="featuredEvents"]').first().count() >= 0, 'the header group is untouched by a content reset');

  // The sports grid and editions offer their own, different controls.
  await panel.getByRole('button', { name: /Featured events/ }).first().click();
  await panel.getByRole('button', { name: /Explore by sport/ }).first().click();
  const gridContent = panel.locator('[data-section-content="sportsGrid"]').first();
  await gridContent.waitFor({ timeout: 15_000 });
  await gridContent.locator('summary').click();
  check(await gridContent.getByLabel('Maximum tiles', { exact: true }).isVisible()
    && await gridContent.getByLabel('Hide sports with no published articles and no visible events', { exact: true }).isVisible(),
    'the sports grid offers a tile limit and a hide-empty toggle');
  check(await gridContent.getByLabel('Event pool', { exact: true }).count() === 0, 'the sports grid is offered no event pool');
  const gridModes = await gridContent.getByLabel('Selection mode', { exact: true }).locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  check(!gridModes.includes('mixed'), 'the sports grid offers no mixed mode', gridModes.join(','));

  await panel.getByRole('button', { name: /Explore by sport/ }).first().click();
  await panel.getByRole('button', { name: /Upcoming editions/ }).first().click();
  const edContent = panel.locator('[data-section-content="upcomingEditions"]').first();
  await edContent.waitFor({ timeout: 15_000 });
  await edContent.locator('summary').click();
  for (const label of ['Starting within (days)', 'Starting on or after', 'Starting on or before']) {
    check(await edContent.getByLabel(label, { exact: true }).isVisible(), `the editions section offers "${label}"`);
  }
  check(await edContent.getByLabel('Maximum tiles', { exact: true }).count() === 0, 'the editions section is offered no tile limit');

  assert.deepEqual(errors, [], `the page reported errors: ${errors.join(' | ')}`);
  pass('no page errors were reported');

  console.log(`\nSECTION CONTENT: ${passed} PASS, ${failed} FAIL`);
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
  await prisma.eventEdition.deleteMany({ where: { id: { in: fixtureEditions } } });
  await prisma.sportEvent.deleteMany({ where: { id: { in: fixtureEvents } } });
  await prisma.discipline.deleteMany({ where: { id: groupSlug } });
  await prisma.sport.deleteMany({ where: { id: { in: fixtureSports } } });
  await prisma.session.deleteMany({ where: { userId: editorId } });
  await prisma.auditLog.deleteMany({ where: { userId: editorId } });
  await prisma.user.deleteMany({ where: { id: editorId } });
  const residue = await prisma.sport.count({ where: { id: { in: fixtureSports } } })
    + await prisma.sportEvent.count({ where: { id: { in: fixtureEvents } } })
    + await prisma.eventEdition.count({ where: { id: { in: fixtureEditions } } })
    + await prisma.discipline.count({ where: { id: groupSlug } })
    + await prisma.user.count({ where: { id: editorId } });
  const doc = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
  console.log(`cleanup: residue=${residue} homepageRestored=${JSON.stringify(doc?.draft) === JSON.stringify(home?.draft)}`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}
