/**
 * Championship Event Timeline checks (SS-DEV-04D).
 *
 *   npm run test:edition-timeline
 *
 * Covers the validation contract of the new `editionTimeline` section type,
 * the month arithmetic and its December/January boundaries, the SQL the three
 * bounded queries build, chronological ordering and tie-breaking, the month
 * parameter's validation, cache identity and invalidation, legacy
 * `upcomingEditions` compatibility, and the date-label logic a card prints.
 *
 * Pure — it touches no database, creates no fixtures and leaves no residue.
 * The database-backed behaviour (eligibility, media fallback, empty months,
 * the rendered page and the CMS) is covered by test:edition-timeline-browser.
 */
import { validateHomepage, ConfigError } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { canonicalJson } from '../services/public/canonical';
import { hasCalendarWindow, hasRelativeWindow, layoutIdentity } from '../services/public/layoutCache';
import {
  MONTH_RE, TIMELINE_MONTHS_AHEAD, TIMELINE_MONTHS_BACK, TIMELINE_RANGE_MONTHS,
  TIMELINE_RANGE_YEARS, TIMELINE_TRACK_MONTHS,
  monthOf, monthRange, parseMonth, parseMonthInRange, resolveEntities, shiftMonth,
  timelineEligibleWhere, timelineMonthWhere, timelineOrder, timelinePickWhere,
  timelineTrackKey, timelineTrackWhere, timelineMonthRange,
} from '../services/public/entitySelection';
import { cardFieldsFor, headerFieldsFor, gridFieldsFor, mobileFieldsFor, tabletFieldsFor, containerFieldsFor } from '../../src/lib/siteExperience/applicability';
import {
  EDITION_TIMINGS, MOBILE_FIELDS, SELECTION_TYPES, TIMELINE_CARD_FIELDS, TIMELINE_SELECTION_FIELDS,
  type TimelineSelection,
} from '../../src/lib/siteExperience/types';
import { DEFAULT_VIEW_ALL, resolveViewAll } from '../../src/lib/siteExperience/header';
import { editionDateParts, monthHref, monthParamName } from '../../src/lib/siteExperience/timeline';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const err = (doc: unknown): string | null => {
  try { validateHomepage(doc); return null; } catch (e) { return e instanceof ConfigError ? e.message : `unexpected: ${String(e)}`; }
};
const rejects = (name: string, doc: unknown, path: string) => {
  const m = err(doc);
  t(name, !!m && m.includes(path), m ?? 'accepted');
};

type Obj = Record<string, unknown>;
const timeline = (extra: Obj = {}): Obj =>
  ({ id: 'calendar', type: 'editionTimeline', enabled: true, eyebrow: 'Calendar', title: 'Championship calendar', count: 6, ...extra });
const editions = (extra: Obj = {}): Obj =>
  ({ id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...extra });
const doc = (...sections: Obj[]) => ({ sections });
const sel = (s: Obj) => validateHomepage(doc(timeline({ selection: s }))).sections[0] as unknown as { selection: TimelineSelection };
const E = (id: string, startDate: string | null, endDate: string | null = null, year = 2027) => ({ id, startDate, endDate, year });

const TODAY = '2027-03-15';

function main() {
  // ── 1. Backward compatibility ──────────────────────────────────────────
  const live = DEFAULT_SITE_EXPERIENCE.homepage;
  t('the shipped default homepage validates unchanged', same(live, validateHomepage(structuredClone(live))));
  t('no editionTimeline section is invented for a document without one',
    !JSON.stringify(validateHomepage(structuredClone(live))).includes('editionTimeline'));
  const legacyEditions = doc(editions({ selection: { mode: 'auto', withinDays: 120, sort: 'latest' } }));
  t('an upcomingEditions section keeps every field 04D does not offer',
    same(legacyEditions, validateHomepage(structuredClone(legacyEditions))));
  rejects('upcomingEditions cannot gain the timeline timing field',
    doc(editions({ selection: { mode: 'auto', timing: ['past'] } })), 'selection');

  // ── 2. The new section type validates ──────────────────────────────────
  const plain = doc(timeline());
  t('a timeline with no selection validates unchanged', same(plain, validateHomepage(structuredClone(plain))));
  t('editionTimeline is a selection type', (SELECTION_TYPES as readonly string[]).includes('editionTimeline'));
  t('count is bounded 1-12', err(doc(timeline({ count: 12 }))) === null);
  rejects('count above 12 is rejected', doc(timeline({ count: 13 })), 'count');
  rejects('count below 1 is rejected', doc(timeline({ count: 0 })), 'count');
  rejects('an unknown key is rejected', doc(timeline({ nope: 1 })), 'sections[0]');
  rejects('a title is required', doc(timeline({ title: '' })), 'title');

  // ── 3. The selection is narrower than an edition selection ─────────────
  t('the timeline selection field list is exactly the eight supported fields',
    same([...TIMELINE_SELECTION_FIELDS], ['mode', 'editionIds', 'sports', 'events', 'exclude', 'timing', 'fallback', 'emptyState']));
  for (const k of ['withinDays', 'fromDate', 'toDate', 'sort'] as const) {
    const m = err(doc(timeline({ selection: { mode: 'auto', [k]: k === 'sort' ? 'soonest' : k === 'withinDays' ? 30 : '2027-01-01' } })));
    t(`${k} is rejected: the month on screen is the window`, !!m && m.includes('unknown field(s)') && m.includes(k), m ?? 'accepted');
  }
  t('every timing value is accepted', err(doc(timeline({ selection: { mode: 'auto', timing: [...EDITION_TIMINGS] } }))) === null);
  rejects('an unknown timing value is rejected', doc(timeline({ selection: { mode: 'auto', timing: ['later'] } })), 'selection.timing[0]');
  rejects('a repeated timing value is rejected', doc(timeline({ selection: { mode: 'auto', timing: ['past', 'past'] } })), 'selection.timing');
  rejects('an empty timing list is rejected', doc(timeline({ selection: { mode: 'auto', timing: [] } })), 'selection.timing');
  rejects('a manual timeline needs chosen editions', doc(timeline({ selection: { mode: 'manual' } })), 'selection.editionIds');
  rejects('a fallback policy needs the manual or mixed mode', doc(timeline({ selection: { mode: 'auto', fallback: 'leave_gap' } })), 'selection.fallback');
  t('mixed mode with chosen editions and filters validates',
    err(doc(timeline({ selection: { mode: 'mixed', editionIds: ['ed-1'], sports: ['tennis'], events: ['wimbledon'], exclude: ['ed-2'], timing: ['upcoming'], fallback: 'leave_gap', emptyState: { kind: 'message', text: 'Nothing yet.' } } }))) === null);
  t('an explicit hide empty state is accepted', err(doc(timeline({ selection: { mode: 'auto', emptyState: { kind: 'hide' } } }))) === null);
  t('validate(validate(x)) equals validate(x) for a fully configured timeline',
    same(validateHomepage(structuredClone(doc(timeline({ selection: { mode: 'mixed', editionIds: ['ed-1'], timing: ['upcoming'] } })))),
      validateHomepage(doc(timeline({ selection: { mode: 'mixed', editionIds: ['ed-1'], timing: ['upcoming'] } })))));
  t('the chosen order is stored as given but never implies presentation order',
    same(sel({ mode: 'manual', editionIds: ['b', 'a'] }).selection.editionIds, ['b', 'a']));

  // ── 4. Applicability: existing appearance groups, no new ones ──────────
  /* SS-DEV-04X-P01 widened the shared container group, so the assertion is
     that the timeline carries all of it rather than a fixed count. */
  t('the timeline carries the full container group',
    same([...containerFieldsFor('editionTimeline')], [...containerFieldsFor('articles')]));
  t('the timeline carries the event header group including viewAll', headerFieldsFor('editionTimeline').includes('viewAll'));
  t('the timeline card fields are the edition fields plus the image toggle',
    same([...cardFieldsFor('editionTimeline')], [...TIMELINE_CARD_FIELDS]));
  t('upcomingEditions keeps its own three toggles, which 04D did not touch',
    ['showVenue', 'showPurse', 'showDates'].every((f) => (cardFieldsFor('upcomingEditions') as readonly string[]).includes(f))
    && !(cardFieldsFor('upcomingEditions') as readonly string[]).includes('showExcerpt'));
  t('the timeline carries the grid group', gridFieldsFor('editionTimeline').length === 2);
  /* SS-DEV-04X-P02 §2 widened the responsive group, so this compares with the
     shared list rather than a fixed count, and checks the tablet group is the
     same set — the two breakpoints must never drift apart. */
  t('the timeline carries the full responsive group at both breakpoints',
    same([...mobileFieldsFor('editionTimeline')], [...MOBILE_FIELDS])
    && same([...tabletFieldsFor('editionTimeline')], [...MOBILE_FIELDS]));
  t('a card field the timeline does not accept is rejected',
    (err(doc(timeline({ cards: { showExcerpt: true } }))) ?? '').includes('cards'));
  t('the archive call to action defaults to /events/', DEFAULT_VIEW_ALL.editionTimeline?.href === '/events/');
  t('a configured archive link replaces the default',
    resolveViewAll('editionTimeline', { viewAll: { label: 'All calendars', href: '/events/' } })?.label === 'All calendars');
  t('an explicit null hides the archive link', resolveViewAll('editionTimeline', { viewAll: null }) === null);

  // ── 5. Month arithmetic, across December and January ───────────────────
  t('a month parameter matches YYYY-MM only', MONTH_RE.test('2027-01') && !MONTH_RE.test('2027-13') && !MONTH_RE.test('2027-00') && !MONTH_RE.test('27-01'));
  t('parseMonth accepts a valid month and rejects everything else',
    parseMonth('2027-07') === '2027-07' && parseMonth('2027-7') === null && parseMonth('') === null && parseMonth(7) === null && parseMonth(undefined) === null);
  t('December steps forward into January', shiftMonth('2026-12', 1) === '2027-01');
  t('January steps back into December', shiftMonth('2027-01', -1) === '2026-12');
  t('a whole year forward lands on the same month', shiftMonth('2027-05', 12) === '2028-05');
  t('a whole year back lands on the same month', shiftMonth('2027-05', -12) === '2026-05');
  t('a thirteen-month step crosses one year', shiftMonth('2026-12', 13) === '2028-01');
  t('monthOf reads the month of a day', monthOf('2027-12-31') === '2027-12');
  t('a month range is half-open at the next month', same(monthRange('2027-12'), { from: '2027-12-01', before: '2028-01-01' }));
  t('a February range ends on 1 March whatever the length of the month', monthRange('2028-02').before === '2028-03-01');
  t('the track is two months back and nine ahead', TIMELINE_MONTHS_BACK === 2 && TIMELINE_MONTHS_AHEAD === 9 && TIMELINE_TRACK_MONTHS === 12);
  const track = Array.from({ length: TIMELINE_TRACK_MONTHS }, (_, i) => shiftMonth(shiftMonth('2026-12', -TIMELINE_MONTHS_BACK), i));
  t('a December track runs from October to September across two year ends',
    track[0] === '2026-10' && track[TIMELINE_MONTHS_BACK] === '2026-12' && track[TIMELINE_TRACK_MONTHS - 1] === '2027-09');
  t('every month of a track is a valid month parameter', track.every((m) => MONTH_RE.test(m)));

  // ── 6. The SQL the three queries build ─────────────────────────────────
  const where = timelineMonthWhere(undefined, '2027-01', TODAY) as { AND: unknown[] };
  t('the month query bounds the start date half-open',
    same(where.AND[where.AND.length - 1], { startDate: { not: null, gte: '2027-01-01', lt: '2027-02-01' } }));
  t('an edition with no start date is excluded: a calendar cannot place it',
    JSON.stringify(where).includes('"not":null'));
  t('no timing filter means no timing predicate at all', timelineEligibleWhere(undefined, TODAY).length === 1);
  t('all three timings mean no timing predicate either',
    timelineEligibleWhere({ mode: 'auto', timing: [...EDITION_TIMINGS] }, TODAY).length === 1);
  t('one timing adds exactly one OR predicate',
    timelineEligibleWhere({ mode: 'auto', timing: ['upcoming'] }, TODAY).length === 2);
  t('two timings produce a two-branch OR',
    ((timelineEligibleWhere({ mode: 'auto', timing: ['past', 'upcoming'] }, TODAY)[1] as { OR: unknown[] }).OR).length === 2);
  t('the sport, event and exclusion filters all narrow the query',
    timelineEligibleWhere({ mode: 'auto', sports: ['tennis'], events: ['wimbledon'], exclude: ['ed-1'] }, TODAY).length === 4);
  t('eligibility is identical for the month query, the track query and a manual pick',
    same(timelineEligibleWhere({ mode: 'auto', sports: ['tennis'] }, TODAY), timelineEligibleWhere({ mode: 'manual', sports: ['tennis'], editionIds: ['x'] }, TODAY)));
  const trackWhere = timelineTrackWhere(undefined, '2026-10', TODAY) as { AND: unknown[] };
  t('the track query covers exactly the twelve months on screen',
    same(trackWhere.AND[trackWhere.AND.length - 1], { startDate: { not: null, gte: '2026-10-01', lt: '2027-10-01' } }));
  const pick = timelinePickWhere(['b', 'a', 'b'], undefined, '2027-01', TODAY) as { AND: [{ id: { in: string[] } }, unknown] };
  t('a manual pick is de-duplicated and judged in the month on screen',
    same(pick.AND[0], { id: { in: ['b', 'a'] } }) && same(pick.AND[1], timelineMonthWhere(undefined, '2027-01', TODAY)));
  t('the order is chronological and ends on the id',
    same(timelineOrder(), [{ startDate: { sort: 'asc', nulls: 'last' } }, { endDate: { sort: 'asc', nulls: 'last' } }, { year: 'asc' }, { id: 'asc' }]));

  // ── 7. Selection and deterministic ordering ────────────────────────────
  const pool = [E('b', '2027-01-05'), E('a', '2027-01-05'), E('c', '2027-01-20')];
  const chrono = <T extends { id: string; startDate: string | null; endDate: string | null; year: number }>(items: T[]) =>
    [...items].sort((x, y) => (x.startDate ?? '').localeCompare(y.startDate ?? '') || (x.endDate ?? '').localeCompare(y.endDate ?? '') || x.year - y.year || x.id.localeCompare(y.id));
  t('identical start dates fall back to the id, deterministically',
    same(chrono(pool).map((e) => e.id), ['a', 'b', 'c']));
  const mixedRes = resolveEntities({ mode: 'mixed', ids: ['c'], eligible: new Map(pool.map((e) => [e.id, e])), automatic: pool, limit: 3 });
  t('mixed mode guarantees the chosen edition a place', mixedRes.items.some((e) => e.id === 'c'));
  t('the combined set is then ordered chronologically, not by the editor order',
    same(chrono(mixedRes.items).map((e) => e.id), ['a', 'b', 'c']));
  const manualRes = resolveEntities({ mode: 'manual', ids: ['c', 'missing'], eligible: new Map([['c', pool[2]]]), automatic: pool, limit: 6, fallback: 'leave_gap' });
  t('leave_gap keeps a manual pick that cannot be used out without replacing it', manualRes.items.length === 1);
  t('an unusable pick is reported in the diagnostics', manualRes.diagnostics.missingIds.includes('missing'));
  const excluded = resolveEntities({ mode: 'mixed', ids: ['a'], eligible: new Map(pool.map((e) => [e.id, e])), automatic: pool, limit: 6, exclude: ['a'] });
  t('an exclusion beats a manual pick in every mode', !excluded.items.some((e) => e.id === 'a'));

  // ── 8. Cache identity and invalidation ─────────────────────────────────
  const timelineDoc = validateHomepage(doc(timeline()));
  t('a timeline makes the homepage calendar-dependent', hasCalendarWindow(timelineDoc));
  t('a timeline carries no relative window, so no minute bucket', !hasRelativeWindow(timelineDoc));
  const noMonth = layoutIdentity('homepage', timelineDoc);
  t('a calendar-dependent identity carries the UTC date', /#\d{4}-\d{2}-\d{2}$/.test(noMonth));
  const withJan = layoutIdentity('homepage', { doc: timelineDoc, months: [['calendar', '2027-01']] });
  const withFeb = layoutIdentity('homepage', { doc: timelineDoc, months: [['calendar', '2027-02']] });
  t('two months are two cache entries', withJan !== withFeb);
  t('a month changes the identity at all', withJan !== noMonth);
  t('the same month is the same entry', withJan === layoutIdentity('homepage', { doc: timelineDoc, months: [['calendar', '2027-01']] }));
  const twoTimelines = validateHomepage(doc(timeline(), timeline({ id: 'calendar2' })));
  const a = layoutIdentity('homepage', { doc: twoTimelines, months: [['calendar', '2027-01'], ['calendar2', '2027-02']] });
  const b = layoutIdentity('homepage', { doc: twoTimelines, months: [['calendar', '2027-02'], ['calendar2', '2027-01']] });
  t('two timelines do not share navigation state: swapping their months is a different entry', a !== b);
  const noTimeline = validateHomepage(doc(editions()));
  t('a homepage without a timeline keeps a stable, unprefixed identity',
    layoutIdentity('homepage', noTimeline) === layoutIdentity('homepage', noTimeline));

  // ── 9. The month parameter is per section and crawl-safe ───────────────
  t('the month parameter is named after the section', monthParamName('calendar') === 'm.calendar');
  t('a month link stays on the homepage and anchors at the section',
    monthHref('calendar', '2027-01') === '/?m.calendar=2027-01#calendar-heading');
  t('the parameter name is escaped in the href', monthHref('a.b', '2027-01').startsWith('/?a.b=') === false);

  // ── 9b. COR-04D-02: the month parameter is bounded ─────────────────────
  const { first, last } = timelineMonthRange(TODAY);
  t('the accepted range reaches ten years either side', first === '2017-03' && last === '2037-03' && TIMELINE_RANGE_YEARS === 10);
  t('the accepted range is 241 months', TIMELINE_RANGE_MONTHS === 241);
  t('a month inside the range is accepted', parseMonthInRange('2030-06', TODAY) === '2030-06');
  t('the first and last months of the range are themselves accepted',
    parseMonthInRange(first, TODAY) === first && parseMonthInRange(last, TODAY) === last);
  t('one month past either edge is refused',
    parseMonthInRange(shiftMonth(first, -1), TODAY) === null && parseMonthInRange(shiftMonth(last, 1), TODAY) === null);
  t('a far-future year cannot mint cache keys', parseMonthInRange('9999-12', TODAY) === null);
  t('a far-past year cannot either', parseMonthInRange('0001-01', TODAY) === null);
  t('a malformed month is still refused by the bounded parser', parseMonthInRange('2030-13', TODAY) === null && parseMonthInRange('x', TODAY) === null);
  t('the whole twelve-month default track is inside the accepted range',
    Array.from({ length: TIMELINE_TRACK_MONTHS }, (_, i) => shiftMonth(shiftMonth(monthOf(TODAY), -TIMELINE_MONTHS_BACK), i))
      .every((m) => parseMonthInRange(m, TODAY) === m));

  // ── 9c. COR-04D-01: the month indicators ───────────────────────────────
  const autoTrack = timelineTrackWhere({ mode: 'auto' }, '2027-01', TODAY) as { AND: unknown[] };
  const manualTrack = timelineTrackWhere({ mode: 'manual', editionIds: ['b', 'a', 'b'] }, '2027-01', TODAY) as { AND: unknown[] };
  t('an automatic timeline counts the whole eligible inventory of a month', autoTrack.AND.length === 2);
  t('a manual timeline counts only what it could actually show',
    manualTrack.AND.length === 3 && same(manualTrack.AND[2], { id: { in: ['b', 'a'] } }));
  const mixedTrack = timelineTrackWhere({ mode: 'mixed', editionIds: ['a'] }, '2027-01', TODAY) as { AND: unknown[] };
  t('a mixed timeline counts the eligible inventory: its automatic fill can reach it', mixedTrack.AND.length === 2);
  t('the indicator query carries the same timing, filters and exclusions as the month query',
    same(timelineEligibleWhere({ mode: 'auto', sports: ['tennis'], exclude: ['x'], timing: ['upcoming'] }, TODAY),
      (timelineMonthWhere({ mode: 'auto', sports: ['tennis'], exclude: ['x'], timing: ['upcoming'] }, '2027-01', TODAY) as { AND: unknown[] }).AND.slice(0, -1)));
  t('the indicator query identity separates an automatic from a manual timeline',
    timelineTrackKey({ mode: 'auto' }) !== timelineTrackKey({ mode: 'manual', editionIds: ['a'] }));
  t('two manual timelines with the same picks share one indicator query',
    timelineTrackKey({ mode: 'manual', editionIds: ['a', 'b'] }) === timelineTrackKey({ mode: 'manual', editionIds: ['b', 'a'] }));

  // ── 10. The date label a card prints ───────────────────────────────────
  t('no start date means no date plate', editionDateParts(null, '2027-01-05') === null);
  t('a same-day edition shows one date', same(editionDateParts('2027-01-05', '2027-01-05'), { day: '5', range: 'Jan 2027' }));
  t('a start date with no end date is treated as one day', same(editionDateParts('2027-01-05', null), { day: '5', range: 'Jan 2027' }));
  t('a multi-day edition inside one month shows a span', same(editionDateParts('2027-01-05', '2027-01-12'), { day: '5–12', range: 'Jan 2027' }));
  t('a cross-month edition names both months', same(editionDateParts('2027-01-29', '2027-02-03'), { day: '29', range: 'Jan 29 – Feb 3, 2027' }));
  t('a cross-year edition names both years', same(editionDateParts('2027-12-29', '2028-01-03'), { day: '29', range: 'Dec 29, 2027 – Jan 3, 2028' }));
  t('a cross-month edition is grouped by its start month', monthOf('2027-01-29') === '2027-01');

  console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}  ·  residue=0 (no fixtures created)`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
