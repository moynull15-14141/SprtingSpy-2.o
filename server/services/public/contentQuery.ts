/**
 * Content Query resolver (SS-DEV-02B, Batch 0).
 *
 * The single, reusable implementation of "turn an editor's article selection
 * into the articles a section renders". Extracted unchanged in behaviour from
 * server/services/public/siteLayout.ts so that future layouts reuse one
 * resolver instead of growing a second fetcher.
 *
 * Batch 0 adds no editor-facing configuration. It only makes three things
 * safe to build on:
 *
 *   1. Source identity is a canonical key, not JSON.stringify, so adding
 *      fields to a source later cannot silently break dedup or batching.
 *   2. Each source's row budget is derived per source, not from the sum of
 *      every section's count, and carries explicit headroom so that offsets
 *      and exclusion rules cannot starve a later section.
 *   3. Group ("discipline") scopes for every source are looked up in one
 *      query instead of one query per source.
 *
 * Deliberately unchanged until the explicit-policy batch: page-wide
 * deduplication is always on, and a manual slot whose article is no longer
 * public is still backfilled from the automatic source rather than left as a
 * gap. Public eligibility is never decided here — it comes from
 * publishedArticleWhere() in ./content, which is the only place that defines
 * what the public may see.
 *
 * Note for later batches: new configuration must arrive as strictly validated,
 * named fields, never an open map. Manual selections stay on `articleIds` and
 * limits stay on the section's `count`; neither gets a competing second field.
 */

import type { Prisma } from '../../generated/prisma/client';
import {
  _db as db, _summarize as summarize, _summarySelect as summarySelect,
  _publishedArticleWhere as publishedArticleWhere, type ArticleSummary,
} from './content';
import type { ArticleSource, AutoSource, SourceExclusions, SourceFilters, SourceSort } from '../../../src/lib/siteExperience/types';

/**
 * A stable string for a source value, independent of property order.
 * Object keys are sorted recursively, so two sources that mean the same thing
 * always produce the same key even after the shape gains fields.
 */
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

/** Canonical identity of an automatic source. Equal sources always share a key. */
export const sourceKey = (auto: AutoSource): string => canonical(auto);

/** A "<sport>/<group>" source names one group of a sport, as the group page does. */
const groupOf = (auto: AutoSource): { sportSlug: string; disciplineSlug: string } | null => {
  if (auto.kind !== 'sport') return null;
  const [sportSlug, disciplineSlug] = auto.value.split('/');
  return disciplineSlug ? { sportSlug, disciplineSlug } : null;
};

/**
 * One section's effective automatic query (SS-DEV-02C, Batch 1).
 * `sources` replaces `auto` when present; filters and exclusions are optional.
 */
export interface ResolvedQuery {
  sources: AutoSource[];
  filters?: SourceFilters;
  exclude?: SourceExclusions;
  /** Ordering. Absent means `newest`. Part of the query: it changes the result order. */
  sort?: SourceSort;
}

/** The effective query of a stored configuration. Absent fields keep legacy behaviour. */
export const queryOf = (source: ArticleSource): ResolvedQuery => ({
  sources: source.sources?.length ? source.sources : [source.auto],
  ...(source.filters ? { filters: source.filters } : {}),
  ...(source.exclude ? { exclude: source.exclude } : {}),
  // Only a sort that changes the AUTOMATIC ordering belongs to the query.
  // `newest` is the default, and `manual` orders the editor's own picks while
  // its backfill stays newest-first, so neither splits the query.
  ...(source.sort && source.sort !== 'newest' && source.sort !== 'manual' ? { sort: source.sort } : {}),
});

/**
 * How the automatic query is ordered. Every mode ends with `id: 'asc'` so two
 * articles with the same sort value keep a stable, repeatable order.
 * `manual` orders the editor's own picks, so its automatic backfill uses the
 * default newest-first ordering.
 */
export function orderFor(sort: SourceSort | undefined): Prisma.ArticleOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest': return [{ publishedAt: 'asc' }, { id: 'asc' }];
    case 'recently_updated': return [{ updatedAt: 'desc' }, { id: 'asc' }];
    case 'title_az': return [{ title: 'asc' }, { id: 'asc' }];
    case 'newest': case 'manual': case undefined: default: return [{ publishedAt: 'desc' }, { id: 'asc' }];
  }
}

/**
 * Canonical identity of a whole query: every field that changes which
 * articles come back. Sources are sorted, because combining them with OR makes
 * their order meaningless, so two configurations that differ only in the order
 * of their sources share one query and one batch.
 */
export const queryKey = (q: ResolvedQuery): string =>
  canonical({ sources: q.sources.map(sourceKey).sort(), filters: q.filters, exclude: q.exclude, sort: q.sort });

/** Every "<sport>/<group>" a query needs scoped, from its sources and its group filter. */
const groupRefsOf = (q: ResolvedQuery): { sportSlug: string; disciplineSlug: string }[] => [
  ...q.sources.map(groupOf).filter((g): g is NonNullable<typeof g> => !!g),
  ...(q.filters?.groups ?? []).map((v) => { const [sportSlug, disciplineSlug] = v.split('/'); return { sportSlug, disciplineSlug }; }),
];

/** Every group's event slugs, looked up in ONE query however many groups are asked for. */
async function loadGroupScopes(refs: { sportSlug: string; disciplineSlug: string }[]): Promise<Map<string, string[]>> {
  const scopes = new Map<string, string[]>();
  if (!refs.length) return scopes;
  const prisma = await db();
  const unique = [...new Map(refs.map((g) => [`${g.sportSlug}/${g.disciplineSlug}`, g])).values()];
  const rows = await prisma.sportEvent.findMany({
    where: { OR: unique.map((g) => ({ sportSlug: g.sportSlug, disciplineSlug: g.disciplineSlug })) },
    select: { slug: true, sportSlug: true, disciplineSlug: true },
  });
  for (const r of rows) {
    if (!r.disciplineSlug) continue;
    const key = `${r.sportSlug}/${r.disciplineSlug}`;
    scopes.set(key, [...(scopes.get(key) ?? []), r.slug]);
  }
  return scopes;
}

/**
 * One group's scope: the group's own articles, plus event-less-discipline
 * articles under its events. Identical to disciplineArticleScope in ./content,
 * which this replaces for batched use.
 */
function groupScope(sportSlug: string, disciplineSlug: string, scopes: Map<string, string[]>): Prisma.ArticleWhereInput {
  const eventSlugs = scopes.get(`${sportSlug}/${disciplineSlug}`) ?? [];
  return {
    sportSlug,
    OR: [
      { disciplineSlug },
      ...(eventSlugs.length ? [{ disciplineSlug: null, eventSlug: { in: eventSlugs } }] : []),
    ],
  };
}

/** The scope of one automatic source. */
function sourceScope(auto: AutoSource, scopes: Map<string, string[]>): Prisma.ArticleWhereInput {
  const group = groupOf(auto);
  if (group) return groupScope(group.sportSlug, group.disciplineSlug, scopes);
  if (auto.kind === 'sport') return { sportSlug: auto.value };
  if (auto.kind === 'event') { const [sportSlug, eventSlug] = auto.value.split('/'); return { sportSlug, eventSlug }; }
  if (auto.kind === 'type') return { articleType: auto.value };
  return {};
}

/** A "<sport>/<event>" reference as a where clause. */
const eventRef = (ref: string) => { const [sportSlug, eventSlug] = ref.split('/'); return { sportSlug, eventSlug }; };

/**
 * Filter clauses. Values within one field are OR'd; each field becomes its own
 * clause, so separate fields are AND'd by the caller.
 */
function filterClauses(f: SourceFilters | undefined, scopes: Map<string, string[]>, now: Date): Prisma.ArticleWhereInput[] {
  if (!f) return [];
  const out: Prisma.ArticleWhereInput[] = [];
  if (f.sports?.length) out.push({ sportSlug: { in: f.sports } });
  if (f.groups?.length) out.push({ OR: f.groups.map((g) => { const [sp, d] = g.split('/'); return groupScope(sp, d, scopes); }) });
  if (f.events?.length) out.push({ OR: f.events.map(eventRef) });
  if (f.editions?.length) {
    out.push({ OR: f.editions.map((e) => { const [sportSlug, eventSlug, year] = e.split('/'); return { sportSlug, eventSlug, editionYear: Number(year) }; }) });
  }
  if (f.articleTypes?.length) out.push({ articleType: { in: f.articleTypes } });
  if (f.authors?.length) out.push({ authorId: { in: f.authors } });
  // Absolute and relative windows are both applied, narrowing each other.
  const from: Date[] = [];
  if (f.publishedAfter) from.push(new Date(f.publishedAfter));
  if (f.publishedWithinDays) from.push(new Date(now.getTime() - f.publishedWithinDays * 86_400_000));
  if (from.length) out.push({ publishedAt: { gte: new Date(Math.max(...from.map((d) => d.getTime()))) } });
  if (f.publishedBefore) out.push({ publishedAt: { lt: new Date(f.publishedBefore) } });
  return out;
}

/**
 * Exclusion clauses. Null-safe: Article.eventSlug is nullable, and in SQL
 * `NOT (eventSlug = 'x')` is NULL — not true — for a row with no event, which
 * would silently drop every event-less article. Each event exclusion is
 * therefore written as "has no event OR is not this event". sportSlug and
 * articleType are non-nullable, so a plain notIn is correct for them.
 */
function excludeClauses(x: SourceExclusions | undefined): Prisma.ArticleWhereInput[] {
  if (!x) return [];
  const out: Prisma.ArticleWhereInput[] = [];
  if (x.articleIds?.length) out.push({ id: { notIn: x.articleIds } });
  if (x.sports?.length) out.push({ sportSlug: { notIn: x.sports } });
  if (x.articleTypes?.length) out.push({ articleType: { notIn: x.articleTypes } });
  for (const ref of x.events ?? []) {
    const { sportSlug, eventSlug } = eventRef(ref);
    out.push({ OR: [{ eventSlug: null }, { NOT: { sportSlug, eventSlug } }] });
  }
  return out;
}

/** True when an already-loaded article is removed by these exclusions. */
export function isExcluded(article: { id: string; sportSlug?: string | null; eventSlug?: string | null; articleType?: string | null }, x: SourceExclusions | undefined): boolean {
  if (!x) return false;
  if (x.articleIds?.includes(article.id)) return true;
  if (article.sportSlug && x.sports?.includes(article.sportSlug)) return true;
  if (article.articleType && x.articleTypes?.includes(article.articleType)) return true;
  if (article.sportSlug && article.eventSlug && x.events?.includes(`${article.sportSlug}/${article.eventSlug}`)) return true;
  return false;
}

/**
 * Prepares a batch of queries: every group scope any of them needs is resolved
 * in one lookup, after which each query's where clause is built synchronously.
 */
export async function prepareQueries(queries: ResolvedQuery[], now = new Date()) {
  const scopes = await loadGroupScopes(queries.flatMap(groupRefsOf));
  /** Sources OR'd together, then every filter and exclusion clause AND'd on top. */
  const whereForQuery = (q: ResolvedQuery): Prisma.ArticleWhereInput => ({
    AND: [
      ...(q.sources.length ? [{ OR: q.sources.map((a) => sourceScope(a, scopes)) }] : []),
      ...filterClauses(q.filters, scopes, now),
      ...excludeClauses(q.exclude),
    ],
  });
  return { whereForQuery };
}

/** Single-source form, kept for callers that have no filters or exclusions. */
export async function prepareSources(sources: AutoSource[]) {
  const scopes = await loadGroupScopes(sources.map(groupOf).filter((g): g is NonNullable<typeof g> => !!g));
  return { whereFor: (auto: AutoSource) => sourceScope(auto, scopes) };
}


/**
 * How many rows one query must fetch.
 *
 * Only sections that resolve BEFORE the last consumer of a query can take
 * candidates away from it, so the budget is the running total of every
 * section's count up to and including that last consumer — never the sum of
 * every section on the page.
 *
 * An offset is a window into that same result, so the deepest offset any
 * consumer uses is added on top: a section with offset 20 and count 4 needs
 * row 24 to exist. `headroom` reserves further rows for rules that discard
 * candidates after the query; exclusions are applied in SQL, so it is 0.
 *
 * @param demands section counts and offsets in resolution order, with each section's query key
 */
export function sourceBudgets(demands: { key: string; count: number; offset?: number }[], headroom = 0): Map<string, number> {
  const lastIndex = new Map<string, number>();
  demands.forEach((d, i) => lastIndex.set(d.key, i));
  const budgets = new Map<string, number>();
  for (const [key, last] of lastIndex) {
    const prefix = demands.slice(0, last + 1).reduce((n, d) => n + d.count, 0);
    const deepest = Math.max(0, ...demands.filter((d) => d.key === key).map((d) => d.offset ?? 0));
    budgets.set(key, Math.max(1, prefix + deepest + headroom));
  }
  return budgets;
}

/** Articles already placed on this page. Page-wide, as today. */
export interface DedupeScope { readonly ids: Set<string> }
export const createDedupeScope = (): DedupeScope => ({ ids: new Set<string>() });

export interface SelectionInput {
  source: ArticleSource;
  /** The section's content limit (`count`). Manual selections stay on `source.articleIds`. */
  count: number;
  /** Manually chosen articles that are still public, by id. */
  manual: Map<string, ArticleSummary>;
  /** Candidates for this section's automatic query, already in order. */
  automatic: ArticleSummary[];
  scope: DedupeScope;
}

export interface Selection {
  articles: ArticleSummary[];
  /** Manual slots filled from the automatic source because the chosen article was not public. */
  backfilled: number;
}

/**
 * One section's articles. Resolution order matters: sections resolve top to
 * bottom and claim their articles, so a later automatic section does not
 * repeat one already shown.
 */
export function resolveSelection({ source, count, manual, automatic, scope }: SelectionInput): Selection {
  // Exclusions are absolute: they override the automatic query AND an
  // editor's manual picks. Filters do NOT apply to manual picks (see
  // SourceFilters) — that is the behaviour that existed before Batch 1.
  const picked = source.mode === 'auto'
    ? []
    : source.articleIds
        .map((id) => manual.get(id))
        .filter((a): a is ArticleSummary => !!a && !scope.ids.has(a.id) && !isExcluded(a, source.exclude));

  // The offset is a window into this query's own ordered result, taken BEFORE
  // deduplication: "skip the first N articles this query returns". An earlier
  // section that already showed some of them is handled by deduplication, not
  // by skipping again, so the two never compound into a double skip.
  const pool = source.offset ? automatic.slice(source.offset) : automatic;

  let fill: ArticleSummary[] = [];
  if (source.mode !== 'manual' && picked.length < count) {
    fill = available(pool, scope, picked, count - picked.length);
  } else if (source.mode === 'manual' && picked.length < source.articleIds.length) {
    // Legacy behaviour, preserved until the explicit-policy batch: a manual
    // slot whose article went away falls back to the automatic source.
    fill = available(pool, scope, picked, Math.max(0, Math.min(count, source.articleIds.length) - picked.length));
  }

  const articles = [...picked, ...fill].slice(0, count);
  articles.forEach((a) => scope.ids.add(a.id));
  return { articles, backfilled: Math.min(fill.length, Math.max(0, articles.length - picked.length)) };
}

function available(automatic: ArticleSummary[], scope: DedupeScope, picked: ArticleSummary[], need: number): ArticleSummary[] {
  if (need <= 0) return [];
  const taken = new Set([...scope.ids, ...picked.map((a) => a.id)]);
  return automatic.filter((a) => !taken.has(a.id)).slice(0, need);
}

/** Manually chosen articles that are still public. Eligibility comes from ./content. */
export async function publicArticles(ids: string[]): Promise<Map<string, ArticleSummary>> {
  if (!ids.length) return new Map();
  const prisma = await db();
  const rows = await prisma.article.findMany({ where: await publishedArticleWhere({ id: { in: [...new Set(ids)] } }), select: summarySelect });
  return new Map((await summarize(rows)).map((a) => [a.id, a]));
}

/**
 * Loads every distinct query in one pass: all group scopes resolve once, each
 * query then runs its own budgeted candidate query, and totals are counted
 * only for the queries a "more" link asks about.
 *
 * Ordering follows the query's sort, always with id as a tie-break, so
 * deduplication and offsets stay stable between requests. An offset is NOT
 * part of the query key: it does not change the result set, only the window
 * into it, so sections that differ only by offset still share one query and
 * slice it themselves.
 */
export async function loadQueries(
  queries: ResolvedQuery[],
  budgets: Map<string, number>,
  totalsWanted: Set<string> = new Set(),
  now = new Date(),
): Promise<{ candidates: Map<string, ArticleSummary[]>; totals: Map<string, number> }> {
  if (!queries.length) return { candidates: new Map(), totals: new Map() };
  const prisma = await db();
  const { whereForQuery } = await prepareQueries(queries, now);
  const publicWhere = await publishedArticleWhere();
  const scopeOf = (q: ResolvedQuery): Prisma.ArticleWhereInput => ({ AND: [publicWhere, whereForQuery(q)] });
  const counted = queries.filter((q) => totalsWanted.has(queryKey(q)));

  const [rows, counts] = await Promise.all([
    Promise.all(queries.map((q) => prisma.article.findMany({
      where: scopeOf(q),
      select: summarySelect,
      orderBy: orderFor(q.sort),
      take: budgets.get(queryKey(q)) ?? 1,
    }))),
    Promise.all(counted.map((q) => prisma.article.count({ where: scopeOf(q) }))),
  ]);

  // One summarize pass for every query, rather than repeating the joins.
  const summaries = new Map((await summarize([...new Map(rows.flat().map((a) => [a.id, a])).values()])).map((a) => [a.id, a]));
  const candidates = new Map(queries.map((q, i) => [queryKey(q), rows[i].map((a) => summaries.get(a.id)!)]));
  const totals = new Map(queries.map((q) => [queryKey(q), 0]));
  counted.forEach((q, i) => totals.set(queryKey(q), counts[i]));
  return { candidates, totals };
}
