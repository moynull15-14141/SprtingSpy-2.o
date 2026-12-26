/**
 * SS-DEV-03E — content selection for the non-article homepage sections.
 *
 * Featured events, the sports grid and upcoming editions select entities that
 * are not articles, so they do not go through the article resolver in
 * contentQuery.ts: an offset, the page-wide article dedupe scope and strict
 * manual filtering are article concepts, and forcing three entity kinds
 * through them would couple unrelated behaviour. What this module does reuse
 * is everything that genuinely generalises — the public eligibility helpers in
 * ./content, the FallbackPolicy and EmptyStatePolicy vocabulary, and the same
 * precedence, determinism and diagnostics shape the Data Fetcher established.
 *
 * SHARED RESOLUTION RULES, in the order they apply:
 *
 *   1. PUBLIC ELIGIBILITY. A hidden sport, a hidden event or an edition
 *      outside its timing window is never a candidate, in any mode. Applied in
 *      SQL, so an ineligible entity never reaches this module.
 *   2. EXCLUSIONS. An explicitly excluded id is removed next, before any
 *      selection, so an exclusion always beats a manual pick.
 *   3. MANUAL PICKS, in the editor's order, for the manual and mixed modes.
 *   4. AUTOMATIC FILL. `mixed` and `auto` fill up to the limit by design;
 *      `manual` fills only to REPLACE picks that could not be used, and only
 *      when the fallback policy is `backfill`.
 *   5. LIMIT. The section's own count (or the sports grid's `limit`) caps the
 *      result; it is the only item limit.
 *
 * No entity appears twice within a section: a pick is never also used as fill,
 * and the queries return each row once. There is deliberately no
 * cross-ENTITY deduplication — an event and an edition of that event are
 * different things, and two sections showing related entities is a legitimate
 * editorial choice, not a bug to suppress.
 */

import type { Prisma } from '../../generated/prisma/client';
import { editionTimingOrder, editionTimingWhere, _visibleEventWhere as visibleEventWhere } from './content';
import type { SectionOutcome } from './contentQuery';
import type {
  EditionSelection, EditionSort, EventSelection, EventSort, FallbackPolicy,
  SelectionMode, SportSelection, SportSort, TimelineSelection, EditionTimingChoice,
} from '../../../src/lib/siteExperience/types';
import { EDITION_TIMINGS } from '../../../src/lib/siteExperience/types';

/**
 * Per-section resolution metadata for the CMS preview. Counts and ids only,
 * and never part of the public page payload — the same contract as
 * SelectionDiagnostics for articles.
 */
export interface EntityDiagnostics {
  mode: SelectionMode;
  requestedCount: number;
  /** Picks that survived every rule and were used. */
  selectedManual: number;
  /** Picks that are not eligible (hidden, unpublished, out of window, deleted). */
  unavailable: number;
  /** Picks removed by an explicit exclusion. */
  excluded: number;
  /** Entities the automatic query contributed by design (auto and mixed modes). */
  automaticFill: number;
  /** Entities that stood in for unusable picks (replacement, not intentional fill). */
  replacementBackfill: number;
  /** The configured ids that could not be used, so an editor can see which. */
  missingIds: string[];
  finalCount: number;
  outcome: SectionOutcome;
}

export interface EntityResolution<T> {
  items: T[];
  /** True when the section must not render at all (fallback: hide_section). */
  hidden: boolean;
  diagnostics: EntityDiagnostics;
}

/**
 * The one selection algorithm, shared by all three entity kinds.
 *
 * `eligible` holds the chosen entities that passed public eligibility, by id;
 * an id missing from it is counted as unavailable. `automatic` is the already
 * ordered, already filtered candidate list. Both come from SQL, so this
 * function performs no eligibility judgement of its own beyond exclusions.
 */
export function resolveEntities<T extends { id: string }>(input: {
  mode: SelectionMode;
  /** The chosen ids, in the editor's order. */
  ids: readonly string[];
  eligible: Map<string, T>;
  automatic: readonly T[];
  /** The section's item limit, or null for "no limit" (the sports grid's default). */
  limit: number | null;
  exclude?: readonly string[];
  fallback?: FallbackPolicy;
}): EntityResolution<T> {
  const { mode, ids, eligible, automatic } = input;
  const fallback = input.fallback ?? 'backfill';
  const excluded = new Set(input.exclude ?? []);
  // A null limit means "every candidate"; Infinity keeps the arithmetic below
  // uniform without a second code path.
  const limit = input.limit ?? Number.POSITIVE_INFINITY;

  // ── 1. manual picks, with a reason recorded for every one dropped ──
  let unavailable = 0, excludedCount = 0;
  const missingIds: string[] = [];
  const picked: T[] = [];
  const takenIds = new Set<string>();
  if (mode !== 'auto') {
    for (const id of ids) {
      if (excluded.has(id)) { excludedCount++; missingIds.push(id); continue; }
      const entity = eligible.get(id);
      if (!entity) { unavailable++; missingIds.push(id); continue; }
      if (takenIds.has(entity.id)) continue;
      takenIds.add(entity.id);
      picked.push(entity);
    }
  }
  const dropped = unavailable + excludedCount;

  // ── 2. fill ──
  const pool = automatic.filter((e) => !takenIds.has(e.id) && !excluded.has(e.id));
  let fill: T[] = [];
  let replacement = 0;
  if (mode !== 'manual') {
    // Intentional fill: auto and mixed are meant to reach the limit from the
    // query. This is not replacement, and the fallback policy never blocks it.
    if (picked.length < limit) fill = pool.slice(0, limit - picked.length);
  } else if (dropped > 0 && fallback === 'backfill') {
    // Replacement only: stand in for picks that could not be used, never more
    // than the editor asked for.
    const want = Math.max(0, Math.min(limit, ids.length) - picked.length);
    fill = pool.slice(0, want);
    replacement = fill.length;
  }

  // ── 3. cap and outcome ──
  const all = [...picked, ...fill];
  const items = Number.isFinite(limit) ? all.slice(0, limit) : all;
  const requestedCount = mode === 'manual' ? Math.min(limit, ids.length) : (Number.isFinite(limit) ? limit : automatic.length);
  const underfilled = items.length < requestedCount;
  const hidden = fallback === 'hide_section' && mode !== 'auto' && underfilled;
  const outcome: SectionOutcome = hidden
    ? { state: 'hidden', reason: 'underfilled' }
    : items.length === 0 ? { state: 'empty', reason: 'no-articles' } : { state: 'rendered' };

  return {
    items: hidden ? [] : items,
    hidden,
    diagnostics: {
      mode,
      requestedCount: Number.isFinite(requestedCount) ? requestedCount : items.length,
      selectedManual: picked.length,
      unavailable,
      excluded: excludedCount,
      automaticFill: mode === 'manual' ? 0 : Math.min(fill.length, Math.max(0, items.length - picked.length)),
      replacementBackfill: mode === 'manual' ? Math.min(replacement, Math.max(0, items.length - picked.length)) : 0,
      missingIds,
      finalCount: hidden ? 0 : items.length,
      outcome,
    },
  };
}

// ── Featured events ───────────────────────────────────────────────────────

/** The default pool: events flagged Featured, exactly as before SS-DEV-03E. */
export const DEFAULT_EVENT_SCOPE = 'featured';
export const DEFAULT_EVENT_SORT: EventSort = 'featured';

/**
 * The automatic candidate query for one event selection, on top of public
 * visibility. Filters are applied in SQL so no candidate is discarded after
 * the query, and the exclusion list is applied there too rather than trimming
 * a page of results afterwards.
 */
export function eventQueryWhere(selection?: EventSelection): Prisma.SportEventWhereInput {
  const extra: Prisma.SportEventWhereInput = {};
  if ((selection?.scope ?? DEFAULT_EVENT_SCOPE) === 'featured') extra.featured = true;
  if (selection?.sports?.length) extra.sportSlug = { in: selection.sports };
  if (selection?.groups?.length) extra.disciplineSlug = { in: selection.groups };
  if (selection?.exclude?.length) extra.id = { notIn: selection.exclude };
  return visibleEventWhere(extra);
}

/** Every ordering ends on id, so equal sort values never reorder between requests. */
export function eventOrder(sort: EventSort = DEFAULT_EVENT_SORT): Prisma.SportEventOrderByWithRelationInput[] {
  switch (sort) {
    case 'name_az': return [{ name: 'asc' }, { id: 'asc' }];
    case 'sport': return [{ sportSlug: 'asc' }, { name: 'asc' }, { id: 'asc' }];
    case 'recent_edition': return [{ currentEditionYear: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }, { id: 'asc' }];
    // `manual` orders the chosen events; its automatic fill uses the default order.
    case 'manual': case 'featured': default: return [{ featured: 'desc' }, { name: 'asc' }, { id: 'asc' }];
  }
}

/** Chosen events must pass public visibility too — they are looked up through the same gate. */
export const eventPickWhere = (ids: readonly string[]): Prisma.SportEventWhereInput =>
  visibleEventWhere({ id: { in: [...new Set(ids)] } });

// ── Sports grid ───────────────────────────────────────────────────────────

export const DEFAULT_SPORT_SORT: SportSort = 'curated';

/**
 * Sports are ordered in memory rather than in SQL: two of the four orderings
 * depend on counts the resolver already computes for the tiles, so sorting
 * here avoids a second query and keeps all four orderings in one place.
 * `curated` reproduces the previous `order: asc` exactly.
 */
export function sortSports<T extends { id: string; slug: string; name: string; order: number }>(
  rows: readonly T[],
  sort: SportSort,
  counts: { articles: Map<string, number>; events: Map<string, number> },
): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id);
  const list = [...rows];
  switch (sort) {
    case 'name_az': return list.sort(byName);
    case 'most_articles': return list.sort((a, b) => (counts.articles.get(b.slug) ?? 0) - (counts.articles.get(a.slug) ?? 0) || byName(a, b));
    case 'most_events': return list.sort((a, b) => (counts.events.get(b.slug) ?? 0) - (counts.events.get(a.slug) ?? 0) || byName(a, b));
    case 'curated': default: return list.sort((a, b) => a.order - b.order || byName(a, b));
  }
}

/**
 * A sport is "empty" when it has no publicly eligible article AND no publicly
 * visible event. Both counts come from the same groupBy queries the tiles
 * already display, which count published articles and visible events only, so
 * draft or hidden content can never make a sport look populated.
 */
export const isEmptySport = (slug: string, counts: { articles: Map<string, number>; events: Map<string, number> }) =>
  (counts.articles.get(slug) ?? 0) === 0 && (counts.events.get(slug) ?? 0) === 0;

// ── Upcoming editions ─────────────────────────────────────────────────────

export const DEFAULT_EDITION_SORT: EditionSort = 'soonest';

/** `YYYY-MM-DD`, `days` after `today`. Dates are strings, so comparison is calendar order. */
export function addDays(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The automatic candidate query for one edition selection.
 *
 * The existing eligibility and date semantics are preserved exactly: an
 * edition must belong to a visible event and satisfy `editionTimingWhere`
 * ('upcoming'). Every 03E filter narrows that further and never widens it.
 */
export function editionQueryWhere(selection: EditionSelection | undefined, today: string): Prisma.EventEditionWhereInput {
  const and: Prisma.EventEditionWhereInput[] = [{ event: visibleEventWhere() }, editionTimingWhere('upcoming', today)];
  if (selection?.sports?.length) and.push({ sportSlug: { in: selection.sports } });
  if (selection?.events?.length) and.push({ eventSlug: { in: selection.events } });
  if (selection?.exclude?.length) and.push({ id: { notIn: selection.exclude } });
  // A date window bounds the START date. An edition with no start date is not
  // inside any window, so it is excluded while one is set rather than silently
  // kept; without a window it keeps its long-standing place, undated last.
  const from = selection?.fromDate;
  const to = selection?.toDate ?? (selection?.withinDays ? addDays(today, selection.withinDays) : undefined);
  if (from || to) {
    and.push({ startDate: { not: null, ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } });
  }
  return { AND: and };
}

/** `soonest` is the long-standing order; `latest` reverses it. Both end on id. */
export function editionOrder(sort: EditionSort = DEFAULT_EDITION_SORT): Prisma.EventEditionOrderByWithRelationInput[] {
  if (sort === 'latest') return [{ startDate: { sort: 'desc', nulls: 'last' } }, { endDate: { sort: 'desc', nulls: 'last' } }, { year: 'desc' }, { id: 'asc' }];
  // `manual` orders the chosen editions; its automatic fill uses the default order.
  return editionTimingOrder('upcoming');
}

/**
 * Chosen editions must pass the same eligibility as automatic candidates:
 * a visible event and the upcoming window. A manual pick can therefore never
 * surface a hidden, unpublished or past edition.
 */
export const editionPickWhere = (ids: readonly string[], today: string): Prisma.EventEditionWhereInput =>
  ({ AND: [{ id: { in: [...new Set(ids)] } }, { event: visibleEventWhere() }, editionTimingWhere('upcoming', today)] });

// ── SS-DEV-04D: the championship event timeline ───────────────────────────
//
// The timeline is the same selection algorithm over the same editions; what
// differs is the window. A feed asks "the next N"; a calendar asks "this
// month's", so the month on screen IS the date window and the selection
// carries no relative one. Everything below is pure string arithmetic on
// `YYYY-MM` and `YYYY-MM-DD`, which compare in calendar order, so December to
// January needs no special case and no timezone of its own: the only "now" is
// the UTC day the resolver already uses everywhere else.

/** `YYYY-MM`, exactly as a month parameter is spelled. */
export const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** How far the month track reaches either side of the selected month. */
export const TIMELINE_MONTHS_BACK = 2;
export const TIMELINE_MONTHS_AHEAD = 9;
/** The track's length, so a caller never recomputes it. */
export const TIMELINE_TRACK_MONTHS = TIMELINE_MONTHS_BACK + 1 + TIMELINE_MONTHS_AHEAD;

/** The month a `YYYY-MM-DD` day belongs to. */
export const monthOf = (day: string): string => day.slice(0, 7);

/** `YYYY-MM`, `by` months from `month`. Negative goes back; years roll over. */
export function shiftMonth(month: string, by: number): string {
  const m = MONTH_RE.exec(month);
  if (!m) return month;
  // Zero-based month arithmetic, so a carry across December is ordinary division.
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + by;
  const year = Math.floor(total / 12);
  const index = total - year * 12;
  return `${String(year).padStart(4, '0')}-${String(index + 1).padStart(2, '0')}`;
}

/** The half-open day range a month covers: `[from, before)`. */
export const monthRange = (month: string) => ({ from: `${month}-01`, before: `${shiftMonth(month, 1)}-01` });

/** A validated month, or null. Used by the route and the resolver alike. */
export const parseMonth = (v: unknown): string | null => (typeof v === 'string' && MONTH_RE.test(v) ? v : null);

/**
 * COR-04D-02: how far a month parameter may reach either side of today.
 *
 * `YYYY-MM` alone admits ten thousand years, so a crafted URL could mint a
 * hundred thousand distinct cache keys per timeline. A calendar of
 * championships has no business ten years out, so the accepted range is
 * bounded here, at the edge, and a month outside it is ignored exactly as a
 * malformed one is — the timeline falls back to the current month.
 */
export const TIMELINE_RANGE_YEARS = 10;
export const timelineMonthRange = (today: string) => ({
  first: shiftMonth(monthOf(today), -TIMELINE_RANGE_YEARS * 12),
  last: shiftMonth(monthOf(today), TIMELINE_RANGE_YEARS * 12),
});
/** The total number of months a timeline will ever accept: 241 by default. */
export const TIMELINE_RANGE_MONTHS = TIMELINE_RANGE_YEARS * 24 + 1;

/** A month that is well formed AND inside the accepted range, or null. */
export function parseMonthInRange(v: unknown, today: string): string | null {
  const month = parseMonth(v);
  if (!month) return null;
  const { first, last } = timelineMonthRange(today);
  return month >= first && month <= last ? month : null;
}

/**
 * Which timing buckets a timeline accepts. Absent means all of them, which is
 * the whole table, so the gate is omitted rather than written as a union of
 * three mutually exhaustive predicates.
 */
function timelineTimingWhere(timing: readonly EditionTimingChoice[] | undefined, today: string): Prisma.EventEditionWhereInput[] {
  if (!timing?.length || timing.length === EDITION_TIMINGS.length) return [];
  return [{ OR: timing.map((t) => editionTimingWhere(t, today)) }];
}

/**
 * Everything that makes an edition eligible for a timeline, except the month:
 * a visible event, the configured timing buckets, the sport and event filters
 * and the explicit exclusions. Shared by the month query, the track-count
 * query and the manual-pick query, so no two of them can disagree.
 */
export function timelineEligibleWhere(selection: TimelineSelection | undefined, today: string): Prisma.EventEditionWhereInput[] {
  const and: Prisma.EventEditionWhereInput[] = [{ event: visibleEventWhere() }, ...timelineTimingWhere(selection?.timing, today)];
  if (selection?.sports?.length) and.push({ sportSlug: { in: selection.sports } });
  if (selection?.events?.length) and.push({ eventSlug: { in: selection.events } });
  if (selection?.exclude?.length) and.push({ id: { notIn: selection.exclude } });
  return and;
}

/**
 * The candidate query for one month of a timeline.
 *
 * An edition is placed by its START month, for this release, so a fixture that
 * runs from 29 January to 3 February appears once, under January. An edition
 * with no start date cannot be placed on a calendar at all and is therefore
 * excluded — the timeline never invents a date for it.
 */
export const timelineMonthWhere = (selection: TimelineSelection | undefined, month: string, today: string): Prisma.EventEditionWhereInput => {
  const { from, before } = monthRange(month);
  return { AND: [...timelineEligibleWhere(selection, today), { startDate: { not: null, gte: from, lt: before } }] };
};

/**
 * The whole visible track, for the month indicators. Half-open at both ends.
 *
 * COR-04D-01: the indicators answer "is there anything in this month", so they
 * must use the SAME gate as the month query — eligibility, timing, filters and
 * exclusions — AND the selection mode, because in `manual` mode only a chosen
 * edition can ever appear, so an unchosen one must not light a month up. In
 * `auto` and `mixed` the automatic query fills the month, so the whole eligible
 * inventory is the right answer.
 */
export const timelineTrackWhere = (selection: TimelineSelection | undefined, firstMonth: string, today: string): Prisma.EventEditionWhereInput => {
  const from = `${firstMonth}-01`;
  const before = `${shiftMonth(firstMonth, TIMELINE_TRACK_MONTHS)}-01`;
  const and = [...timelineEligibleWhere(selection, today), { startDate: { not: null, gte: from, lt: before } } as Prisma.EventEditionWhereInput];
  if (selection?.mode === 'manual') and.push({ id: { in: [...new Set(selection.editionIds ?? [])] } });
  return { AND: and };
};

/**
 * The identity of one track query: its filters, its mode and, in manual mode,
 * the chosen ids — everything `timelineTrackWhere` reads, and nothing else.
 */
export const timelineTrackKey = (selection: TimelineSelection | undefined): string => JSON.stringify([
  selection?.mode ?? 'auto',
  selection?.mode === 'manual' ? [...new Set(selection.editionIds ?? [])].sort() : [],
]);

/**
 * A chosen edition must pass exactly the same eligibility as an automatic
 * candidate, and must also start inside the month on screen: a manual pick
 * decides WHICH editions may appear, never WHERE on the calendar they sit.
 */
export const timelinePickWhere = (ids: readonly string[], selection: TimelineSelection | undefined, month: string, today: string): Prisma.EventEditionWhereInput =>
  ({ AND: [{ id: { in: [...new Set(ids)] } }, timelineMonthWhere(selection, month, today)] });

/**
 * Chronological order, always. Ties on the start date fall to the end date,
 * then the year, then the id, so two editions beginning on the same day have
 * one stable order across every request and every cache entry.
 */
export const timelineOrder = (): Prisma.EventEditionOrderByWithRelationInput[] =>
  [{ startDate: { sort: 'asc', nulls: 'last' } }, { endDate: { sort: 'asc', nulls: 'last' } }, { year: 'asc' }, { id: 'asc' }];
