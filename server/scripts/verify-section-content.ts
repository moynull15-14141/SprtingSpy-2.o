/**
 * Section content selection checks (SS-DEV-03E).
 *
 *   npm run test:section-content
 *
 * Covers the validation contract and the pure resolution rules for the three
 * non-article sections: backward compatibility of documents saved before
 * `selection` existed, strict rejection of unknown keys, out-of-range values
 * and mode-incompatible combinations, per-type applicability, the shared
 * precedence and determinism rules, the SQL filters the candidate queries
 * build, and cache identity.
 *
 * Pure — it touches no database, creates no fixtures and leaves no residue.
 * The database-backed behaviour (eligibility, date boundaries, empty sports,
 * the rendered page and the CMS) is covered by test:section-content-browser.
 */
import { validateHomepage, ConfigError } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { canonicalJson } from '../services/public/canonical';
import { hasCalendarWindow, hasRelativeWindow, layoutIdentity, VOLATILE_BUCKET_MS } from '../services/public/layoutCache';
import {
  addDays, editionOrder, editionQueryWhere, eventOrder, eventQueryWhere, isEmptySport,
  resolveEntities, sortSports,
} from '../services/public/entitySelection';
import {
  EDITION_SELECTION_FIELDS, EDITION_SORTS, EVENT_SCOPES, EVENT_SELECTION_FIELDS, EVENT_SORTS,
  SPORT_SELECTION_FIELDS, SPORT_SORTS,
  type EditionSelection, type EventSelection, type SportSelection,
} from '../../src/lib/siteExperience/types';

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
const articles = (extra: Obj = {}): Obj =>
  ({ id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null, ...extra });
const intro = (extra: Obj = {}): Obj =>
  ({ id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy', title: 'Headline', text: '', primaryCta: null, secondaryCta: null, ...extra });
const sportsGrid = (extra: Obj = {}): Obj =>
  ({ id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...extra });
const events = (extra: Obj = {}): Obj =>
  ({ id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...extra });
const editions = (extra: Obj = {}): Obj =>
  ({ id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...extra });
const featured = (extra: Obj = {}): Obj =>
  ({ id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, ...extra });
const block = (extra: Obj = {}): Obj => ({ id: 'promo', type: 'block', enabled: true, blockId: 'promo-block', ...extra });
const adSlot = (extra: Obj = {}): Obj => ({ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE', ...extra });
const doc = (...sections: Obj[]) => ({ sections });
const out = <T,>(d: unknown, key: string): T => (validateHomepage(d).sections[0] as unknown as Record<string, T>)[key];

/** Minimal entity rows for the pure resolver checks. */
const E = (id: string) => ({ id });

function main() {
  // ── 1. Backward compatibility ──────────────────────────────────────────
  const live = DEFAULT_SITE_EXPERIENCE.homepage;
  const liveOut = validateHomepage(structuredClone(live));
  t('the shipped default homepage validates unchanged', same(live, liveOut));
  t('no selection key is invented for a document without one', !JSON.stringify(liveOut).includes('"selection"'));
  const legacy = doc(intro(), featured(), articles(), events(), sportsGrid(), editions(), block(), adSlot());
  t('a document saved before 03E validates unchanged for all eight types',
    same(legacy, validateHomepage(structuredClone(legacy))));
  // The 03B-03D configuration must survive untouched beside a selection.
  const combined = events({
    container: { width: 'wide', padding: 'normal' }, header: { size: 'lg' },
    cards: { showVenue: false }, grid: { columns: 3 }, mobile: { columns: 1 },
    selection: { mode: 'auto', scope: 'all' },
  });
  t('03B-03D configuration survives beside a content selection', same(validateHomepage(doc(combined)).sections[0], combined));

  // ── 2. Per-type applicability ──────────────────────────────────────────
  for (const [name, make] of [['intro', intro], ['featured', featured], ['articles', articles], ['block', block], ['adSlot', adSlot]] as const) {
    rejects(`${name} takes no content selection`, doc(make({ selection: { mode: 'auto' } })), 'selection');
  }
  for (const [name, make] of [['featuredEvents', events], ['sportsGrid', sportsGrid], ['upcomingEditions', editions]] as const) {
    t(`${name} accepts a content selection`, !err(doc(make({ selection: { mode: 'auto' } }))), err(doc(make({ selection: { mode: 'auto' } }))) ?? '');
  }
  rejects('a selection with no mode is rejected', doc(events({ selection: { scope: 'all' } })), 'selection');
  rejects('an unknown selection key is rejected', doc(events({ selection: { mode: 'auto', limit: 3 } })), 'selection');
  // One section type never accepts another's fields.
  const foreign: [string, Obj, readonly string[], string[]][] = [
    ['featuredEvents', events(), EVENT_SELECTION_FIELDS, ['sportSlugs', 'editionIds', 'limit', 'hideEmpty', 'withinDays']],
    ['sportsGrid', sportsGrid(), SPORT_SELECTION_FIELDS, ['eventIds', 'editionIds', 'scope', 'groups', 'withinDays', 'fallback']],
    ['upcomingEditions', editions(), EDITION_SELECTION_FIELDS, ['eventIds', 'sportSlugs', 'scope', 'groups', 'limit', 'hideEmpty']],
  ];
  for (const [name, fixture, , unsupported] of foreign) {
    for (const k of unsupported) {
      rejects(`${name} rejects the unrelated field ${k}`, doc({ ...fixture, selection: { mode: 'auto', [k]: k === 'hideEmpty' ? true : k === 'limit' || k === 'withinDays' ? 3 : k === 'scope' ? 'all' : k === 'fallback' ? 'backfill' : ['x'] } }), 'selection');
    }
  }

  // ── 3. Featured events ─────────────────────────────────────────────────
  for (const scope of EVENT_SCOPES) {
    t(`event scope ${scope} is accepted`, same(out<EventSelection>(doc(events({ selection: { mode: 'auto', scope } })), 'selection'), { mode: 'auto', scope }));
  }
  for (const sort of EVENT_SORTS) {
    const sel = { mode: sort === 'manual' ? 'mixed' : 'auto', ...(sort === 'manual' ? { eventIds: ['event-a'] } : {}), sort };
    t(`event sort ${sort} is accepted`, !err(doc(events({ selection: sel }))), err(doc(events({ selection: sel }))) ?? '');
  }
  rejects('an unknown event scope is rejected', doc(events({ selection: { mode: 'auto', scope: 'everything' } })), 'selection.scope');
  rejects('an unknown event sort is rejected', doc(events({ selection: { mode: 'auto', sort: 'random' } })), 'selection.sort');
  rejects('manual event order needs chosen events', doc(events({ selection: { mode: 'auto', sort: 'manual' } })), 'selection.sort');
  rejects('manual mode needs at least one chosen event', doc(events({ selection: { mode: 'manual' } })), 'selection.eventIds');
  rejects('mixed mode needs at least one chosen event', doc(events({ selection: { mode: 'mixed', eventIds: [] } })), 'selection.eventIds');
  rejects('the same event cannot be chosen twice', doc(events({ selection: { mode: 'manual', eventIds: ['event-a', 'event-a'] } })), 'selection.eventIds');
  rejects('an unsafe event id is rejected', doc(events({ selection: { mode: 'manual', eventIds: ['../../etc/passwd'] } })), 'selection.eventIds[0]');
  rejects('a fallback policy needs chosen events', doc(events({ selection: { mode: 'auto', fallback: 'leave_gap' } })), 'selection.fallback');
  t('a full event selection is accepted',
    !err(doc(events({ selection: { mode: 'mixed', eventIds: ['event-wimbledon'], scope: 'all', sports: ['tennis', 'golf'], groups: ['jumping'], exclude: ['event-t-1791097131595'], sort: 'manual', fallback: 'leave_gap', emptyState: { kind: 'message', text: 'No events yet.' } } }))),
    err(doc(events({ selection: { mode: 'mixed', eventIds: ['event-wimbledon'], scope: 'all', sports: ['tennis'], groups: ['jumping'], exclude: ['event-x'], sort: 'manual', fallback: 'leave_gap', emptyState: { kind: 'message', text: 'No events yet.' } } }))) ?? '');

  // ── 4. Sports grid ─────────────────────────────────────────────────────
  for (const sort of SPORT_SORTS) {
    t(`sport sort ${sort} is accepted`, !err(doc(sportsGrid({ selection: { mode: 'auto', sort } }))));
  }
  rejects('the sports grid has no mixed mode', doc(sportsGrid({ selection: { mode: 'mixed', sportSlugs: ['tennis'] } })), 'selection.mode');
  rejects('manual mode needs at least one chosen sport', doc(sportsGrid({ selection: { mode: 'manual' } })), 'selection.sportSlugs');
  rejects('an automatic order is dead configuration in manual mode', doc(sportsGrid({ selection: { mode: 'manual', sportSlugs: ['tennis'], sort: 'name_az' } })), 'selection.sort');
  rejects('a zero tile limit is rejected', doc(sportsGrid({ selection: { mode: 'auto', limit: 0 } })), 'selection.limit');
  rejects('a tile limit over 24 is rejected', doc(sportsGrid({ selection: { mode: 'auto', limit: 25 } })), 'selection.limit');
  rejects('a non-boolean hideEmpty is rejected', doc(sportsGrid({ selection: { mode: 'auto', hideEmpty: 'yes' } })), 'selection.hideEmpty');
  rejects('a sport is identified by slug, not by id', doc(sportsGrid({ selection: { mode: 'manual', sportSlugs: ['Sport_Tennis'] } })), 'selection.sportSlugs[0]');
  t('a full sports selection is accepted',
    same(out<SportSelection>(doc(sportsGrid({ selection: { mode: 'auto', exclude: ['kabady'], sort: 'most_articles', limit: 8, hideEmpty: true, emptyState: { kind: 'hide' } } })), 'selection'),
      { mode: 'auto', exclude: ['kabady'], sort: 'most_articles', limit: 8, hideEmpty: true, emptyState: { kind: 'hide' } }));

  // ── 5. Upcoming editions ───────────────────────────────────────────────
  for (const sort of EDITION_SORTS) {
    const sel = { mode: sort === 'manual' ? 'mixed' : 'auto', ...(sort === 'manual' ? { editionIds: ['french-open-2027'] } : {}), sort };
    t(`edition sort ${sort} is accepted`, !err(doc(editions({ selection: sel }))));
  }
  rejects('manual mode needs at least one chosen edition', doc(editions({ selection: { mode: 'manual' } })), 'selection.editionIds');
  rejects('withinDays 0 is rejected', doc(editions({ selection: { mode: 'auto', withinDays: 0 } })), 'selection.withinDays');
  rejects('withinDays over 730 is rejected', doc(editions({ selection: { mode: 'auto', withinDays: 731 } })), 'selection.withinDays');
  rejects('a malformed fromDate is rejected', doc(editions({ selection: { mode: 'auto', fromDate: '14/02/2027' } })), 'selection.fromDate');
  rejects('toDate must be after fromDate', doc(editions({ selection: { mode: 'auto', fromDate: '2027-06-01', toDate: '2027-05-01' } })), 'selection.toDate');
  t('an equal from/to window is rejected rather than silently empty',
    !!err(doc(editions({ selection: { mode: 'auto', fromDate: '2027-06-01', toDate: '2027-06-01' } }))));
  t('a full edition selection is accepted',
    !err(doc(editions({ selection: { mode: 'mixed', editionIds: ['french-open-2027'], sports: ['tennis'], events: ['wimbledon'], exclude: ['wimbledon-2027'], withinDays: 180, sort: 'manual', fallback: 'hide_section', emptyState: { kind: 'message', text: 'Calendar coming soon.' } } }))),
    err(doc(editions({ selection: { mode: 'mixed', editionIds: ['french-open-2027'], sports: ['tennis'], events: ['wimbledon'], exclude: ['wimbledon-2027'], withinDays: 180, sort: 'manual', fallback: 'hide_section', emptyState: { kind: 'message', text: 'Calendar coming soon.' } } }))) ?? '');
  t('withinDays and an absolute window can be combined',
    !err(doc(editions({ selection: { mode: 'auto', withinDays: 90, fromDate: '2027-01-01' } }))));

  // ── 6. Shared resolution rules: precedence ─────────────────────────────
  const auto = [E('a'), E('b'), E('c'), E('d')];
  const eligible = new Map([E('p1'), E('p2'), E('p3')].map((e) => [e.id, e]));
  const r = (over: Partial<Parameters<typeof resolveEntities>[0]>) =>
    resolveEntities({ mode: 'auto', ids: [], eligible, automatic: auto, limit: 3, ...over } as Parameters<typeof resolveEntities<{ id: string }>>[0]);

  t('auto mode takes the query in order', same(r({}).items.map((x) => x.id), ['a', 'b', 'c']));
  t('manual mode takes only the chosen items, in the chosen order',
    same(r({ mode: 'manual', ids: ['p3', 'p1'] }).items.map((x) => x.id), ['p3', 'p1']));
  t('mixed mode puts the chosen items first, then fills',
    same(r({ mode: 'mixed', ids: ['p2'] }).items.map((x) => x.id), ['p2', 'a', 'b']));
  t('an exclusion beats a manual pick',
    same(r({ mode: 'manual', ids: ['p1', 'p2'], exclude: ['p1'], fallback: 'leave_gap' }).items.map((x) => x.id), ['p2']));
  t('an exclusion beats an automatic candidate',
    same(r({ exclude: ['a', 'c'] }).items.map((x) => x.id), ['b', 'd']));
  t('an ineligible pick is skipped, not shown',
    same(r({ mode: 'manual', ids: ['p1', 'gone'], fallback: 'leave_gap' }).items.map((x) => x.id), ['p1']));
  t('a missing pick is reported by id for the editor',
    same(r({ mode: 'manual', ids: ['p1', 'gone'], fallback: 'leave_gap' }).diagnostics.missingIds, ['gone']));
  t('backfill replaces an unusable pick, never more than requested',
    same(r({ mode: 'manual', ids: ['p1', 'gone'] }).items.map((x) => x.id), ['p1', 'a']));
  t('leave_gap replaces nothing',
    same(r({ mode: 'manual', ids: ['p1', 'gone'], fallback: 'leave_gap' }).items.map((x) => x.id), ['p1']));
  const hid = r({ mode: 'manual', ids: ['p1', 'gone'], fallback: 'hide_section' });
  t('hide_section hides an underfilled section', hid.hidden && hid.items.length === 0);
  t('hide_section reports its reason', hid.diagnostics.outcome.state === 'hidden');
  t('hide_section never hides a purely automatic section', !r({ fallback: 'hide_section' }).hidden);
  t('the limit caps the result', r({ mode: 'mixed', ids: ['p1', 'p2'], limit: 2 }).items.length === 2);
  t('a null limit means every candidate', r({ limit: null }).items.length === auto.length);
  t('no entity appears twice within a section',
    (() => { const items = r({ mode: 'mixed', ids: ['p1', 'p1'] }).items.map((x) => x.id); return new Set(items).size === items.length; })());
  t('a pick is never also used as automatic fill',
    (() => {
      const shared = [E('p1'), E('a')];
      const res = resolveEntities({ mode: 'mixed', ids: ['p1'], eligible, automatic: shared, limit: 3 });
      return same(res.items.map((x) => x.id), ['p1', 'a']);
    })());

  // Diagnostics add up, so the CMS cannot report an impossible resolution.
  const d = r({ mode: 'mixed', ids: ['p1', 'gone'] }).diagnostics;
  t('diagnostics account for every slot',
    d.selectedManual + d.automaticFill + d.replacementBackfill === d.finalCount,
    JSON.stringify(d));
  t('diagnostics name the mode they resolved under', d.mode === 'mixed');

  // ── 7. Deterministic ordering ──────────────────────────────────────────
  for (const sort of EVENT_SORTS) {
    const order = eventOrder(sort);
    t(`event order ${sort} ends on a stable tie-break`, canonicalJson(order[order.length - 1]) === canonicalJson({ id: 'asc' }), canonicalJson(order));
  }
  for (const sort of EDITION_SORTS) {
    const order = editionOrder(sort);
    t(`edition order ${sort} ends on a stable tie-break`, canonicalJson(order[order.length - 1]) === canonicalJson({ id: 'asc' }), canonicalJson(order));
  }
  const sportRows = [
    { id: 's3', slug: 'c', name: 'Cricket', order: 3 },
    { id: 's1', slug: 'a', name: 'Athletics', order: 1 },
    { id: 's2', slug: 'b', name: 'Boxing', order: 1 },
  ];
  const counts = { articles: new Map([['a', 2], ['b', 9], ['c', 0]]), events: new Map([['a', 5], ['b', 0], ['c', 1]]) };
  t('curated order reproduces the Sports admin order, with a name tie-break',
    same(sortSports(sportRows, 'curated', counts).map((x) => x.slug), ['a', 'b', 'c']));
  t('name order is alphabetical', same(sortSports(sportRows, 'name_az', counts).map((x) => x.slug), ['a', 'b', 'c']));
  t('most_articles orders by article count', same(sortSports(sportRows, 'most_articles', counts).map((x) => x.slug), ['b', 'a', 'c']));
  t('most_events orders by event count', same(sortSports(sportRows, 'most_events', counts).map((x) => x.slug), ['a', 'c', 'b']));
  t('sorting never mutates the input', sportRows[0].slug === 'c');
  t('an empty sport has neither an article nor an event', isEmptySport('c', { articles: counts.articles, events: new Map([['c', 0]]) }));
  t('a sport with only events is not empty', !isEmptySport('c', counts));
  t('a sport with only articles is not empty', !isEmptySport('a', { articles: counts.articles, events: new Map() }));

  // ── 8. The SQL the candidate queries build ─────────────────────────────
  const whereJson = (sel?: EventSelection) => JSON.stringify(eventQueryWhere(sel));
  t('no selection keeps the featured-only pool and public visibility',
    /"featured":true/.test(whereJson()) && /"isVisible":true/.test(whereJson()));
  t('the "all" scope drops the featured requirement but keeps visibility',
    !/"featured"/.test(whereJson({ mode: 'auto', scope: 'all' })) && /"isVisible":true/.test(whereJson({ mode: 'auto', scope: 'all' })));
  t('a sport filter becomes an IN clause', /"sportSlug":\{"in":\["tennis"\]\}/.test(whereJson({ mode: 'auto', sports: ['tennis'] })));
  t('a group filter becomes an IN clause', /"disciplineSlug":\{"in":\["jumping"\]\}/.test(whereJson({ mode: 'auto', groups: ['jumping'] })));
  t('an event exclusion becomes a NOT IN clause, in SQL not in memory',
    /"id":\{"notIn":\["event-x"\]\}/.test(whereJson({ mode: 'auto', exclude: ['event-x'] })));

  const today = '2027-01-10';
  const editionJson = (sel?: EditionSelection) => JSON.stringify(editionQueryWhere(sel, today));
  t('editions always require a visible event and the upcoming window',
    /"isVisible":true/.test(editionJson()) && editionJson().includes('"status"'));
  t('an edition sport filter narrows the query', /"sportSlug":\{"in":\["tennis"\]\}/.test(editionJson({ mode: 'auto', sports: ['tennis'] })));
  t('an edition event filter narrows the query', /"eventSlug":\{"in":\["wimbledon"\]\}/.test(editionJson({ mode: 'auto', events: ['wimbledon'] })));
  t('an edition exclusion becomes a NOT IN clause', /"notIn":\["wimbledon-2027"\]/.test(editionJson({ mode: 'auto', exclude: ['wimbledon-2027'] })));
  t('withinDays bounds the start date from today', editionJson({ mode: 'auto', withinDays: 30 }).includes(addDays(today, 30)));
  t('an absolute window bounds the start date both ways',
    editionJson({ mode: 'auto', fromDate: '2027-02-01', toDate: '2027-03-01' }).includes('2027-02-01')
    && editionJson({ mode: 'auto', fromDate: '2027-02-01', toDate: '2027-03-01' }).includes('2027-03-01'));
  t('an explicit toDate wins over withinDays',
    editionJson({ mode: 'auto', withinDays: 30, toDate: '2027-12-31' }).includes('2027-12-31')
    && !editionJson({ mode: 'auto', withinDays: 30, toDate: '2027-12-31' }).includes(addDays(today, 30)));
  t('a date window excludes undated editions rather than keeping them silently',
    /"startDate":\{"not":null/.test(editionJson({ mode: 'auto', withinDays: 30 })));
  t('no window leaves the long-standing undated handling alone', !/"startDate":\{"not":null/.test(editionJson()));
  t('addDays crosses a month boundary correctly', addDays('2027-01-25', 10) === '2027-02-04');
  t('addDays crosses a leap day correctly', addDays('2028-02-28', 1) === '2028-02-29');

  // ── 9. Cache identity ──────────────────────────────────────────────────
  const baseDoc = doc(events({ selection: { mode: 'auto', scope: 'all' } }));
  const variants: [string, unknown][] = [
    ['scope', doc(events({ selection: { mode: 'auto', scope: 'featured' } }))],
    ['mode', doc(events({ selection: { mode: 'mixed', eventIds: ['event-a'], scope: 'all' } }))],
    ['sports filter', doc(events({ selection: { mode: 'auto', scope: 'all', sports: ['tennis'] } }))],
    ['exclusion', doc(events({ selection: { mode: 'auto', scope: 'all', exclude: ['event-a'] } }))],
    ['sort', doc(events({ selection: { mode: 'auto', scope: 'all', sort: 'name_az' } }))],
    ['sports grid limit', doc(sportsGrid({ selection: { mode: 'auto', limit: 6 } }))],
    ['hideEmpty', doc(sportsGrid({ selection: { mode: 'auto', hideEmpty: true } }))],
    ['edition window', doc(editions({ selection: { mode: 'auto', fromDate: '2027-01-01' } }))],
  ];
  const baseId = layoutIdentity('homepage', baseDoc);
  const clashes = variants.filter(([, v]) => layoutIdentity('homepage', v) === baseId).map(([n]) => n);
  t('every selection change changes the cache identity', clashes.length === 0, clashes.join(', '));
  t('all the variants are distinct from each other',
    new Set(variants.map(([, v]) => layoutIdentity('homepage', v))).size === variants.length);

  const now = Date.UTC(2027, 0, 10, 12);
  const relative = doc(editions({ selection: { mode: 'auto', withinDays: 30 } }));
  t('a rolling edition window is detected as relative', hasRelativeWindow(relative));
  t('a rolling edition window carries a time bucket', layoutIdentity('homepage', relative, now).includes('@'));
  t('the bucket rotates on a schedule the TTL cannot extend',
    layoutIdentity('homepage', relative, now) !== layoutIdentity('homepage', relative, now + VOLATILE_BUCKET_MS * 2));
  t('an absolute edition window is not relative', !hasRelativeWindow(doc(editions({ selection: { mode: 'auto', fromDate: '2027-02-01' } }))));
  t('an upcoming-editions section depends on the calendar day', hasCalendarWindow(doc(editions())));
  t('a homepage without one does not', !hasCalendarWindow(doc(events(), sportsGrid(), articles())));
  t('a calendar-dependent identity carries the UTC date',
    layoutIdentity('homepage', doc(editions()), now).includes('#2027-01-10'));
  t('it rotates at UTC midnight',
    layoutIdentity('homepage', doc(editions()), now) !== layoutIdentity('homepage', doc(editions()), now + 86_400_000));
  t('it holds within the same day',
    layoutIdentity('homepage', doc(editions()), now) === layoutIdentity('homepage', doc(editions()), now + 3_600_000));
  t('a homepage with no calendar-dependent section keeps a stable key',
    layoutIdentity('homepage', doc(events()), now) === layoutIdentity('homepage', doc(events()), now + 86_400_000 * 10));

  // ── 10. Round trip and the Data Fetcher ────────────────────────────────
  const mixed = validateHomepage(doc(
    events({ selection: { mode: 'mixed', eventIds: ['event-wimbledon'], scope: 'all', sort: 'manual' } }),
    sportsGrid({ selection: { mode: 'auto', sort: 'name_az', limit: 8, hideEmpty: true } }),
    editions({ selection: { mode: 'auto', withinDays: 120 } }),
    articles({ source: { mode: 'auto', auto: { kind: 'sport', value: 'tennis' }, articleIds: [], sort: 'newest', dedupe: 'section', filters: { articleTypes: ['Report'] } } }),
  ));
  t('validate(validate(x)) equals validate(x)', same(validateHomepage(structuredClone(mixed)), mixed));
  const reordered = { sections: mixed.sections.map((s) => Object.fromEntries(Object.entries(s).reverse())) };
  t('key order does not change the canonical form', same(validateHomepage(reordered), mixed));
  t('an advanced Data Fetcher source is untouched by 03E',
    same((mixed.sections[3] as { source?: unknown }).source,
      { mode: 'auto', auto: { kind: 'sport', value: 'tennis' }, articleIds: [], sort: 'newest', dedupe: 'section', filters: { articleTypes: ['Report'] } }));
  const stripped = mixed.sections[0] as unknown as Obj;
  const { selection: _drop, ...rest } = stripped;
  t('removing the selection restores the original section', same(rest, validateHomepage(doc(events())).sections[0]));

  console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}  ·  residue=0 (no fixtures created)`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
