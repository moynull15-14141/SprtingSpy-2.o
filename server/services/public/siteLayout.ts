/**
 * Public side of the Site Experience (PHASE F.1): turns the effective
 * documents into what pages render. Only publicly visible content is ever
 * resolved. Manually chosen articles that are no longer public are skipped
 * (and automatic sources fill the gap), empty sections are dropped, and an
 * article already shown higher on the homepage is not repeated by an
 * automatic section.
 */

import {
  _db as db, _listArticles as listArticles, _countArticles as countArticles,
  _publishedArticleWhere as publishedArticleWhere,
  _summarizeEvents as summarizeEvents, _visibleEventWhere as visibleEventWhere,
  _toSport as toSport, _toEdition as toEdition, type ArticleSummary, type EventSummary,
} from './content';
// SS-DEV-02B: the one shared article resolver. Public eligibility, source
// scopes, canonical source keys, per-source budgets and deduplication all
// live there, so another layout reuses it instead of growing a second fetcher.
import {
  publicArticles, queryOf, queryKey, sourceBudgets, createDedupeScope, resolveSelection, loadQueries,
  type SelectionDiagnostics,
} from './contentQuery';
// SS-DEV-03E: the same principles for the three non-article entity kinds,
// kept out of the article resolver: public eligibility, exclusions, manual
// precedence, automatic fill, deterministic ordering and one query per kind.
import {
  DEFAULT_EVENT_SORT, DEFAULT_SPORT_SORT, editionOrder, editionPickWhere, editionQueryWhere,
  eventOrder, eventPickWhere, eventQueryWhere, isEmptySport, resolveEntities, sortSports,
  type EntityDiagnostics,
} from './entitySelection';
import { cached } from '../../publicCache';
import { cachedLayout, layoutIdentity } from './layoutCache';
import { canonicalJson } from './canonical';
import { editionPath } from '../../../src/lib/paths';
import { utcToday } from '../../../src/lib/eventTiming';
import { effectiveDocuments } from '../../siteExperience';
import { toMediaAsset, type MediaAsset } from '../../../src/lib/media';
import { homepageMediaIds } from '../../../src/lib/siteExperience/media';
import { inWindow, type ArticleSource, type BlockPlacement, type EditionSelection, type EventSelection, type GlobalBlock, type HomeSection, type SiteExperienceDocs, type SportSelection } from '../../../src/lib/siteExperience/types';
import { HOMEPAGE_H1, HOMEPAGE_INTRO, LEGACY_HOMEPAGE_INTRO } from '../../../src/lib/siteExperience/defaults';

export type ResolvedAnnouncement = { id: string; variant: 'breaking' | 'info'; text: string; href: string | null; label?: string };
export type ResolvedBlock = Omit<GlobalBlock, 'articleId'> & { article: ArticleSummary | null };

/** The site-wide pieces every page needs (header, footer, announcements, blocks). */
export async function getSiteLayout(options: { preview: boolean }) {
  const docs = await effectiveDocuments({ preview: options.preview });
  const now = Date.now();
  const announcements = docs.announcements.items.filter((a) => a.enabled && inWindow(a, now)).sort((a, b) => b.priority - a.priority);
  const blocks = docs.blocks.items.filter((b) => b.enabled && inWindow(b, now));
  const linked = await publicArticles([...announcements.map((a) => a.articleId), ...blocks.map((b) => b.articleId)].filter(Boolean));
  return {
    preview: options.preview,
    docs,
    announcements: announcements
      .map((a): ResolvedAnnouncement => ({ id: a.id, variant: a.variant, text: a.text, href: a.articleId ? linked.get(a.articleId)?.url ?? null : a.href || null, ...(a.label ? { label: a.label } : {}) }))
      // An announcement pointing at an article that is no longer public is withdrawn, not shown with a dead link.
      .filter((a, i) => !announcements[i].articleId || a.href),
    blocks: blocks
      .map(({ articleId, ...b }): ResolvedBlock => ({ ...b, article: articleId ? linked.get(articleId) ?? null : null }))
      .filter((b) => b.type !== 'featuredStory' || b.article),
  };
}
export type SiteLayout = Awaited<ReturnType<typeof getSiteLayout>>;

export const blocksFor = (layout: SiteLayout, placement: BlockPlacement) => layout.blocks.filter((b) => b.placements.includes(placement));

/**
 * SS-DEV-03D: a section's resolved background image, or null when none is
 * configured, or when the configured one is missing or copyright-restricted —
 * in which case the section falls back to its surface or gradient.
 */
type WithBackground = { background?: MediaAsset | null };

export type ResolvedSection =
  | { id: string; type: 'intro'; section: Extract<HomeSection, { type: 'intro' }>; image: MediaAsset | null }
  | ({ id: string; type: 'featured' | 'articles'; section: Extract<HomeSection, { type: 'featured' | 'articles' }>; articles: ArticleSummary[]; total: number; emptyMessage?: string } & WithBackground)
  | ({ id: string; type: 'featuredEvents'; section: Extract<HomeSection, { type: 'featuredEvents' }>; events: EventSummary[]; emptyMessage?: string } & WithBackground)
  | ({ id: string; type: 'sportsGrid'; section: Extract<HomeSection, { type: 'sportsGrid' }>; sports: (ReturnType<typeof toSport> & { articleCount: number; eventCount: number })[]; emptyMessage?: string } & WithBackground)
  | ({ id: string; type: 'upcomingEditions'; section: Extract<HomeSection, { type: 'upcomingEditions' }>; editions: (ReturnType<typeof toEdition> & { sportName: string; url: string })[]; emptyMessage?: string } & WithBackground)
  | ({ id: string; type: 'block'; section: Extract<HomeSection, { type: 'block' }>; block: ResolvedBlock } & WithBackground)
  | { id: string; type: 'adSlot'; slot: 'HOMEPAGE_TOP' | 'HOMEPAGE_MIDDLE' };

/** Resolves the homepage sections, in order, skipping disabled and empty ones. */
export async function getHomepageSections(
  docs: SiteExperienceDocs,
  layout: SiteLayout,
  /**
   * Optional sink for per-section resolution metadata (Batch 4 CMS preview).
   * Deliberately NOT part of the returned sections: diagnostics never travel
   * in the public page payload.
   */
  diagnostics?: Map<string, SelectionDiagnostics | EntityDiagnostics>,
): Promise<ResolvedSection[]> {
  const prisma = await db();
  const sections = docs.homepage.sections.filter((s) => s.enabled);
  const has = (t: HomeSection['type']) => sections.some((s) => s.type === t);
  const manualIds = sections.flatMap((s) => ('source' in s && s.source.mode !== 'auto' ? s.source.articleIds : []));
  // SS-DEV-03D: intro banner images and section background images in one lookup.
  // An image that is missing or restricted simply does not appear in the map, so
  // the section renders its surface or gradient instead of failing.
  const imageIds = homepageMediaIds({ sections });
  const introImages = new Map((imageIds.length ? await prisma.mediaItem.findMany({ where: { id: { in: imageIds }, copyrightReview: { not: 'restricted' } } }) : []).map((m) => [m.id, toMediaAsset(m)]));

  const articleSections = sections.filter((s): s is Extract<HomeSection, { type: 'featured' | 'articles' }> => 'source' in s);
  // A section's identity is its whole effective query (sources, filters,
  // exclusions), not just its source, so two sections that differ only by a
  // filter no longer share candidates.
  const sectionQueries = new Map(articleSections.map((s) => [s.id, queryOf(s.source)]));
  const queries = [...new Map(articleSections.map((s) => [queryKey(sectionQueries.get(s.id)!), sectionQueries.get(s.id)!])).values()];
  // Each query's row budget covers only the sections that can take candidates
  // from it (those at or before its last consumer), plus the deepest offset any
  // of them uses, instead of every section on the page. `headroom` stays 0:
  // filters and exclusions are applied in SQL, so no candidate is discarded
  // after the query.
  const budgets = sourceBudgets(articleSections.map((s) => ({ key: queryKey(sectionQueries.get(s.id)!), count: s.count, offset: s.source.offset })), 0);
  const totalsWanted = new Set(articleSections.filter((s) => s.type === 'articles' && s.moreLink).map((s) => queryKey(sectionQueries.get(s.id)!)));
  // Sections using strict manual filtering, grouped by the query that judges them.
  const strictManual = new Map<string, string[]>();
  for (const sec of articleSections) {
    if (sec.source.manualFiltering !== 'strict' || sec.source.mode === 'auto') continue;
    const k = queryKey(sectionQueries.get(sec.id)!);
    strictManual.set(k, [...(strictManual.get(k) ?? []), ...sec.source.articleIds]);
  }
  // ── SS-DEV-03E: one query per distinct entity query, not one per section ──
  // Two sections whose selections produce the same candidate query read the
  // database once; each takes only as many rows as its own limit can use, so
  // nothing is over-fetched and nothing is fetched per item.
  const today = utcToday();
  const eventSections = sections.filter((x): x is Extract<HomeSection, { type: 'featuredEvents' }> => x.type === 'featuredEvents');
  const editionSections = sections.filter((x): x is Extract<HomeSection, { type: 'upcomingEditions' }> => x.type === 'upcomingEditions');
  /** A candidate query's identity: the filters and ordering that decide its rows, nothing else. */
  const eventKey = (sel?: EventSelection) => canonicalJson({ scope: sel?.scope ?? 'featured', sports: sel?.sports ?? [], groups: sel?.groups ?? [], exclude: sel?.exclude ?? [], sort: sel?.sort ?? DEFAULT_EVENT_SORT });
  const editionKey = (sel?: EditionSelection) => canonicalJson({ sports: sel?.sports ?? [], events: sel?.events ?? [], exclude: sel?.exclude ?? [], within: sel?.withinDays ?? null, from: sel?.fromDate ?? null, to: sel?.toDate ?? null, sort: sel?.sort ?? 'soonest', today });
  const plan = <S extends { count: number; selection?: { mode: string; eventIds?: string[]; editionIds?: string[] } }>(
    list: S[], key: (s: S) => string,
  ) => {
    const byKey = new Map<string, { sections: S[]; take: number }>();
    for (const sec of list) {
      const k = key(sec);
      const entry = byKey.get(k) ?? { sections: [], take: 0 };
      entry.sections.push(sec);
      // Each section needs at most its own count of candidates: there is no
      // cross-section entity deduplication, so budgets do not accumulate.
      entry.take = Math.max(entry.take, sec.count);
      byKey.set(k, entry);
    }
    return byKey;
  };
  const eventPlan = plan(eventSections, (x) => eventKey(x.selection));
  const editionPlan = plan(editionSections, (x) => editionKey(x.selection));
  const chosenEventIds = eventSections.flatMap((x) => x.selection?.eventIds ?? []);
  const chosenEditionIds = editionSections.flatMap((x) => x.selection?.editionIds ?? []);

  const [manual, sportRows, articleSources, eventCandidateRows, editionCandidates, chosenEventRows, chosenEditionRows] = await Promise.all([
    publicArticles(manualIds),
    has('sportsGrid') || has('upcomingEditions') ? prisma.sport.findMany({ where: { isVisible: true }, orderBy: { order: 'asc' }, include: { iconMedia: { select: { url: true, variants: true } } } }) : Promise.resolve([]),
    loadQueries(queries, budgets, totalsWanted, strictManual),
    Promise.all([...eventPlan].map(async ([k, { sections: secs, take }]) => [k, await prisma.sportEvent.findMany({
      where: eventQueryWhere(secs[0].selection), orderBy: eventOrder(secs[0].selection?.sort), take,
    })] as const)),
    Promise.all([...editionPlan].map(async ([k, { sections: secs, take }]) => [k, await prisma.eventEdition.findMany({
      where: editionQueryWhere(secs[0].selection, today), orderBy: editionOrder(secs[0].selection?.sort), take,
    })] as const)),
    chosenEventIds.length ? prisma.sportEvent.findMany({ where: eventPickWhere(chosenEventIds) }) : Promise.resolve([]),
    chosenEditionIds.length ? prisma.eventEdition.findMany({ where: editionPickWhere(chosenEditionIds, today) }) : Promise.resolve([]),
  ]);
  const { candidates: automatic, totals, strictAllowed } = articleSources;
  // Every event row the page could show, summarised in ONE pass — candidates
  // and manual picks together — so adding a selection adds no query per event.
  const allEventRows = [...new Map([...eventCandidateRows.flatMap(([, rows]) => rows), ...chosenEventRows].map((r) => [r.id, r])).values()];
  const [eventSummaries, counts] = await Promise.all([
    summarizeEvents(allEventRows),
    has('sportsGrid')
      ? Promise.all([
          prisma.article.groupBy({ by: ['sportSlug'], where: await publishedArticleWhere(), _count: { _all: true } }),
          prisma.sportEvent.groupBy({ by: ['sportSlug'], where: visibleEventWhere(), _count: { _all: true } }),
        ])
      : Promise.resolve(null),
  ]);

  // Article sections resolve top to bottom so later automatic sections skip what is already shown.
  const scope = createDedupeScope();
  const resolveArticles = (sectionId: string, source: ArticleSource, count: number) => {
    const key = queryKey(sectionQueries.get(sectionId)!);
    const selection = resolveSelection({
      source, count, manual,
      automatic: automatic.get(key) ?? [],
      scope,
      ...(source.manualFiltering === 'strict' ? { strictAllowed: strictAllowed.get(key) ?? new Set<string>() } : {}),
    });
    diagnostics?.set(sectionId, selection.diagnostics);
    return selection;
  };

  const sportName = new Map(sportRows.map((s) => [s.slug, s.name]));
  // Summaries and edition rows, indexed once for every section to read.
  const eventById = new Map(eventSummaries.map((e) => [e.id, e]));
  const eventsForKey = new Map<string, EventSummary[]>(eventCandidateRows.map(([k, rows]) => [k, rows.map((r) => eventById.get(r.id)).filter((e): e is EventSummary => !!e)]));
  const editionsForKey = new Map(editionCandidates);
  const chosenEditionById = new Map(chosenEditionRows.map((r) => [r.id, r]));
  const sportCounts = {
    articles: new Map<string, number>((counts?.[0] ?? []).map((c) => [c.sportSlug, Number(c._count._all)])),
    events: new Map<string, number>((counts?.[1] ?? []).map((c) => [c.sportSlug, Number(c._count._all)])),
  };
  const out: ResolvedSection[] = [];
  for (const s of sections) {
    switch (s.type) {
      case 'intro': {
        // Upgrade only untouched legacy defaults at render time. This also
        // works when old article selections prevent republishing the document;
        // manual wording, drafts and article selections remain intact.
        const section = {
          ...s,
          title: s.title === LEGACY_HOMEPAGE_INTRO.title ? HOMEPAGE_H1 : s.title,
          text: s.text === LEGACY_HOMEPAGE_INTRO.text ? HOMEPAGE_INTRO : s.text,
          secondaryCta: s.secondaryCta?.label === LEGACY_HOMEPAGE_INTRO.secondaryCtaLabel ? { ...s.secondaryCta, label: 'Browse All Sports' } : s.secondaryCta,
        };
        out.push({ id: s.id, type: s.type, section, image: s.appearance?.mediaId ? introImages.get(s.appearance.mediaId) ?? null : null }); break;
      }
      case 'adSlot': out.push({ id: s.id, type: s.type, slot: s.slot }); break;
      case 'featured': case 'articles': {
        const { articles, hidden } = resolveArticles(s.id, s.source, s.count);
        // Precedence: a disabled section never reaches here; `hide_section`
        // then outranks the empty state, so a suppressed section shows no
        // message; otherwise an empty section renders a message if one is set,
        // and is dropped if not — the behaviour that existed before Batch 3.
        if (hidden) break;
        const total = s.type === 'articles' && s.moreLink ? totals.get(queryKey(sectionQueries.get(s.id)!)) ?? 0 : 0;
        if (articles.length) { out.push({ id: s.id, type: s.type, section: s, articles, total }); break; }
        const empty = s.source.emptyState;
        if (empty?.kind === 'message') out.push({ id: s.id, type: s.type, section: s, articles: [], total, emptyMessage: empty.text });
        break;
      }
      case 'featuredEvents': {
        const sel = s.selection;
        const resolution = resolveEntities({
          mode: sel?.mode ?? 'auto',
          ids: sel?.eventIds ?? [],
          // A chosen event is eligible only if it passed the same visibility gate.
          eligible: new Map<string, EventSummary>(chosenEventRows.flatMap((r) => { const e = eventById.get(r.id); return e ? [[r.id, e] as [string, EventSummary]] : []; })),
          automatic: eventsForKey.get(eventKey(sel)) ?? [],
          limit: s.count,
          exclude: sel?.exclude,
          fallback: sel?.fallback,
        });
        diagnostics?.set(s.id, resolution.diagnostics);
        if (resolution.hidden) break;
        if (resolution.items.length) { out.push({ id: s.id, type: s.type, section: s, events: resolution.items }); break; }
        const emptyEvents = sel?.emptyState;
        if (emptyEvents?.kind === 'message') out.push({ id: s.id, type: s.type, section: s, events: [], emptyMessage: emptyEvents.text });
        break;
      }
      case 'sportsGrid': {
        const sel: SportSelection | undefined = s.selection;
        // Exclusions and "hide empty" are applied to the candidate pool first,
        // so neither a manual pick nor an automatic one can bypass them.
        const excluded = new Set(sel?.exclude ?? []);
        const eligibleRows = sportRows.filter((r) => !excluded.has(r.slug) && !(sel?.hideEmpty && isEmptySport(r.slug, sportCounts)));
        const ordered = sortSports(eligibleRows, sel?.sort ?? DEFAULT_SPORT_SORT, sportCounts);
        const bySlug = new Map(ordered.map((r) => [r.slug, r]));
        const resolution = resolveEntities({
          mode: sel?.mode ?? 'auto',
          // The grid selects by slug; the resolver keys on id, so the chosen
          // slugs are mapped to their rows here and nowhere else.
          ids: (sel?.sportSlugs ?? []).map((slug) => bySlug.get(slug)?.id ?? slug),
          eligible: new Map(ordered.map((r) => [r.id, r])),
          automatic: sel?.mode === 'manual' ? [] : ordered,
          limit: sel?.limit ?? null,
          fallback: sel?.mode === 'manual' ? 'leave_gap' : undefined,
        });
        diagnostics?.set(s.id, resolution.diagnostics);
        const sports = resolution.items.map((r) => ({ ...toSport(r), articleCount: sportCounts.articles.get(r.slug) || 0, eventCount: sportCounts.events.get(r.slug) || 0 }));
        if (sports.length) { out.push({ id: s.id, type: s.type, section: s, sports }); break; }
        const emptySports = sel?.emptyState;
        if (emptySports?.kind === 'message') out.push({ id: s.id, type: s.type, section: s, sports: [], emptyMessage: emptySports.text });
        break;
      }
      case 'upcomingEditions': {
        const sel: EditionSelection | undefined = s.selection;
        const resolution = resolveEntities({
          mode: sel?.mode ?? 'auto',
          ids: sel?.editionIds ?? [],
          // A chosen edition is eligible only if it is still upcoming and its
          // event is still visible — the same gate the query applies.
          eligible: chosenEditionById,
          automatic: editionsForKey.get(editionKey(sel)) ?? [],
          limit: s.count,
          exclude: sel?.exclude,
          fallback: sel?.fallback,
        });
        diagnostics?.set(s.id, resolution.diagnostics);
        if (resolution.hidden) break;
        const editions = resolution.items.map((ed) => ({ ...toEdition(ed), sportName: sportName.get(ed.sportSlug) || ed.sportSlug, url: editionPath(ed.sportSlug, ed.eventSlug, ed.year) }));
        if (editions.length) { out.push({ id: s.id, type: s.type, section: s, editions }); break; }
        const emptyEditions = sel?.emptyState;
        if (emptyEditions?.kind === 'message') out.push({ id: s.id, type: s.type, section: s, editions: [], emptyMessage: emptyEditions.text });
        break;
      }
      case 'block': { const block = layout.blocks.find((b) => b.id === s.blockId && b.placements.includes('homepage')); if (block) out.push({ id: s.id, type: 'block', section: s, block }); break; }
    }
  }
  // SS-DEV-03D: attach each section's background image in one pass. A section
  // whose image is absent from the map (missing, or copyright-restricted) gets
  // null and renders its surface or gradient instead.
  for (const r of out) {
    if (r.type === 'intro' || r.type === 'adSlot') continue;
    const mediaId = r.section.container?.background?.mediaId;
    if (mediaId) r.background = introImages.get(mediaId) ?? null;
  }
  return out;
}

// ── Caching (SS-DEV-02G, Batch 5) ─────────────────────────────────────────
//
// The resolver above is cache-agnostic: it reads a document and returns
// sections. Caching belongs here, at the consumer, and uses the existing
// public cache — the same write invalidation, TTL, entry bound and
// write-in-flight bypass as every other public loader. No second layer.

/** The published site-wide layout, shared by every public request. */
export const cachedSiteLayout = cached('siteLayout', () => getSiteLayout({ preview: false }));

/**
 * Resolved homepage sections, cached under the identity of the configuration
 * they were built from rather than under one fixed name.
 *
 * The identity and the resolution are derived from the SAME layout, so the
 * entry a request reads is always the one its own configuration describes —
 * including when the published document has changed in another process, which
 * cannot invalidate this one's cache.
 */
const cachedHomepageSections = cachedLayout(
  'homepageSections',
  (layout: SiteLayout) => layoutIdentity('homepage', layout.docs.homepage),
  (layout: SiteLayout) => getHomepageSections(layout.docs, layout),
);

/**
 * The homepage sections for one request.
 *
 * A staff draft preview resolves live and neither reads nor fills the shared
 * public cache, so an unpublished draft can never be served to a visitor.
 * Everyone else shares one entry per published configuration.
 */
export async function resolveHomepageSections(layout: SiteLayout): Promise<ResolvedSection[]> {
  if (layout.preview) return getHomepageSections(layout.docs, layout);
  return cachedHomepageSections(layout);
}
