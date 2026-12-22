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
import type { ArticleSource, AutoSource } from '../../../src/lib/siteExperience/types';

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
 * Resolves every group scope used by `sources` in ONE query instead of one per
 * source, then builds each source's where clause synchronously.
 */
export async function prepareSources(sources: AutoSource[]) {
  const groups = sources.map(groupOf).filter((g): g is NonNullable<typeof g> => !!g);
  const eventsByGroup = new Map<string, string[]>();
  if (groups.length) {
    const prisma = await db();
    const unique = [...new Map(groups.map((g) => [`${g.sportSlug}/${g.disciplineSlug}`, g])).values()];
    const rows = await prisma.sportEvent.findMany({
      where: { OR: unique.map((g) => ({ sportSlug: g.sportSlug, disciplineSlug: g.disciplineSlug })) },
      select: { slug: true, sportSlug: true, disciplineSlug: true },
    });
    for (const r of rows) {
      if (!r.disciplineSlug) continue;
      const key = `${r.sportSlug}/${r.disciplineSlug}`;
      eventsByGroup.set(key, [...(eventsByGroup.get(key) ?? []), r.slug]);
    }
  }

  /** The scope of one source, with the same membership as before the extraction. */
  const whereFor = (auto: AutoSource): Prisma.ArticleWhereInput => {
    const group = groupOf(auto);
    if (group) {
      const eventSlugs = eventsByGroup.get(`${group.sportSlug}/${group.disciplineSlug}`) ?? [];
      return {
        sportSlug: group.sportSlug,
        OR: [
          { disciplineSlug: group.disciplineSlug },
          ...(eventSlugs.length ? [{ disciplineSlug: null, eventSlug: { in: eventSlugs } }] : []),
        ],
      };
    }
    if (auto.kind === 'sport') return { sportSlug: auto.value };
    if (auto.kind === 'event') { const [sportSlug, eventSlug] = auto.value.split('/'); return { sportSlug, eventSlug }; }
    if (auto.kind === 'type') return { articleType: auto.value };
    return {};
  };

  return { whereFor };
}

/**
 * How many rows one source must fetch.
 *
 * Only sections that resolve BEFORE the last consumer of a source can take
 * candidates away from it, so the budget is the running total of every
 * section's count up to and including that last consumer — never the sum of
 * every section on the page. `headroom` reserves extra rows for rules that
 * discard candidates after the query (offsets, exclusion lists), so a later
 * section can still be filled; it is 0 until those exist.
 *
 * @param demands section counts in resolution order, with each section's source key
 */
export function sourceBudgets(demands: { key: string; count: number }[], headroom = 0): Map<string, number> {
  const lastIndex = new Map<string, number>();
  demands.forEach((d, i) => lastIndex.set(d.key, i));
  const budgets = new Map<string, number>();
  for (const [key, last] of lastIndex) {
    const prefix = demands.slice(0, last + 1).reduce((n, d) => n + d.count, 0);
    budgets.set(key, Math.max(1, prefix + headroom));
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
  /** Candidates for this section's automatic source, already in order. */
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
  const picked = source.mode === 'auto'
    ? []
    : source.articleIds.map((id) => manual.get(id)).filter((a): a is ArticleSummary => !!a && !scope.ids.has(a.id));

  let fill: ArticleSummary[] = [];
  if (source.mode !== 'manual' && picked.length < count) {
    fill = available(automatic, scope, picked, count - picked.length);
  } else if (source.mode === 'manual' && picked.length < source.articleIds.length) {
    // Legacy behaviour, preserved until the explicit-policy batch: a manual
    // slot whose article went away falls back to the automatic source.
    fill = available(automatic, scope, picked, Math.max(0, Math.min(count, source.articleIds.length) - picked.length));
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
 * Loads every distinct source in one pass: the group ("discipline") scopes are
 * resolved once, each source then runs its own budgeted candidate query, and
 * totals are counted only for the sources a "more" link asks about.
 *
 * Ordering is deterministic (newest first, id as tie-break) so that
 * deduplication, and future offsets, stay stable between requests.
 */
export async function loadSources(
  sources: AutoSource[],
  budgets: Map<string, number>,
  totalsWanted: Set<string> = new Set(),
): Promise<{ candidates: Map<string, ArticleSummary[]>; totals: Map<string, number> }> {
  if (!sources.length) return { candidates: new Map(), totals: new Map() };
  const prisma = await db();
  // One group-scope lookup for every source, shared by candidates and totals.
  const { whereFor } = await prepareSources(sources);
  const publicWhere = await publishedArticleWhere();
  const scopeOf = (auto: AutoSource): Prisma.ArticleWhereInput => ({ AND: [publicWhere, whereFor(auto)] });
  const counted = sources.filter((auto) => totalsWanted.has(sourceKey(auto)));

  const [rows, counts] = await Promise.all([
    Promise.all(sources.map((auto) => prisma.article.findMany({
      where: scopeOf(auto),
      select: summarySelect,
      orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
      take: budgets.get(sourceKey(auto)) ?? 1,
    }))),
    Promise.all(counted.map((auto) => prisma.article.count({ where: scopeOf(auto) }))),
  ]);

  // One summarize pass for every source, rather than repeating the joins.
  const summaries = new Map((await summarize([...new Map(rows.flat().map((a) => [a.id, a])).values()])).map((a) => [a.id, a]));
  const candidates = new Map(sources.map((auto, i) => [sourceKey(auto), rows[i].map((a) => summaries.get(a.id)!)]));
  const totals = new Map(sources.map((auto) => [sourceKey(auto), 0]));
  counted.forEach((auto, i) => totals.set(sourceKey(auto), counts[i]));
  return { candidates, totals };
}
