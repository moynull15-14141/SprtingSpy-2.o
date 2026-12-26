/**
 * Live content preview for the CMS Data Fetcher (SS-DEV-02F, Batch 4).
 *
 * Resolves an unsaved homepage draft with the ONE shared resolver the public
 * homepage uses (`getHomepageSections`), so what an editor sees here is what
 * the page produces for the same configuration. There is no second fetcher and
 * no duplicated query logic: this module validates the submitted document,
 * calls the resolver, and projects the result for the editor.
 *
 * Properties this preview holds to:
 *   - Read-only. Nothing is written, published or stored. The submitted
 *     document is used in memory and discarded.
 *   - Cache-free. `getHomepageSections` is called directly, never through
 *     `cached('homepage')`, so an edit is never answered from a stale entry.
 *   - Draft isolation preserved. Only the homepage comes from the request; the
 *     other areas come from the editor's own draft state, exactly as the staff
 *     draft preview on the public site resolves them. Published content is
 *     untouched either way.
 *   - Same order and same page-wide deduplication context as the real page:
 *     the whole document resolves top to bottom, so the sections preceding the
 *     one being edited contribute to the seen set just as they do publicly.
 *   - Public eligibility is the resolver's, not this module's: an unpublished,
 *     hidden or excluded article cannot appear, and no private article field
 *     is projected.
 */

import { checkDocument } from '../src/lib/siteExperience/validate';
import type { HomepageConfig, SiteExperienceDocs } from '../src/lib/siteExperience/types';
import { getHomepageSections, getSiteLayout, type ResolvedSection } from './services/public/siteLayout';
import { homepageMediaIds } from '../src/lib/siteExperience/media';
import { toMediaAsset, type MediaAsset } from '../src/lib/media';
import { _db as db } from './services/public/content';
import type { SelectionDiagnostics } from './services/public/contentQuery';
import type { EntityDiagnostics } from './services/public/entitySelection';
import type { ArticleSummary } from './services/public/content';

/** Only what a preview card shows. No body, no draft state, no private field. */
export interface PreviewArticle {
  id: string;
  title: string;
  url: string;
  sportName: string;
  eventName?: string;
  articleType: string;
  authorName?: string;
  publishedAt?: string;
}

export type PreviewState = 'rendered' | 'empty' | 'hidden' | 'disabled';

export interface PreviewSection {
  id: string;
  type: 'featured' | 'articles';
  /** The section's editorial heading, for labelling the preview only. */
  heading: string;
  state: PreviewState;
  /** Plain-language account of why the section resolved as it did. */
  explanation: string;
  articles: PreviewArticle[];
  /** The custom empty-state message that would render, when one applies. */
  emptyMessage?: string;
  /** Absent only for a disabled section, which never resolves. */
  diagnostics?: SelectionDiagnostics;
}

/** SS-DEV-03E: one resolved event, sport or edition, for the preview list. */
export interface PreviewItem {
  id: string;
  title: string;
  detail?: string;
}

/** SS-DEV-03E: the preview of one non-article section's content selection. */
export interface PreviewEntitySection {
  id: string;
  type: 'featuredEvents' | 'sportsGrid' | 'upcomingEditions' | 'editionTimeline';
  heading: string;
  state: PreviewState;
  explanation: string;
  items: PreviewItem[];
  emptyMessage?: string;
  diagnostics?: EntityDiagnostics;
}

/**
 * SS-DEV-03F: the resolved content of every section, in page order, with the
 * CONFIGURATION REMOVED. The editor already holds the configuration — it is
 * what it is editing — so sending it back would be a second copy that can
 * disagree with the unsaved one. The visual preview zips this content with its
 * own unsaved document and renders the public components from the result,
 * which is also why an appearance-only edit needs no new request.
 *
 * Every array here is the same projection the public page already serves. No
 * draft, unpublished or private field is added by this type.
 */
type WithoutConfig<T> = T extends unknown ? Omit<T, 'section' | 'background'> : never;
export type PreviewContent = WithoutConfig<ResolvedSection>;

export interface HomepagePreview {
  sections: PreviewSection[];
  /** SS-DEV-03E: featured events, the sports grid and upcoming editions. */
  contentSections: PreviewEntitySection[];
  /**
   * SS-DEV-03F: resolved content for the visual preview, in page order. A
   * section the resolver dropped is absent, exactly as on the public page.
   */
  content: PreviewContent[];
  /**
   * Usable media assets the submitted document references, by id. An id the
   * editor has just chosen is absent until the next resolve, which the preview
   * reports rather than rendering the wrong image.
   */
  media: Record<string, MediaAsset>;
  resolvedAt: string;
}

const card = (a: ArticleSummary): PreviewArticle => ({
  id: a.id,
  title: a.title,
  url: a.url,
  sportName: a.sportName,
  ...(a.eventName ? { eventName: a.eventName } : {}),
  articleType: a.articleType,
  ...(a.authorName ? { authorName: a.authorName } : {}),
  ...(a.publishedAt ? { publishedAt: a.publishedAt } : {}),
});

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Why the section ended up in this state, from its diagnostics alone. */
function explain(state: PreviewState, d: SelectionDiagnostics | undefined, hasMessage: boolean): string {
  if (state === 'disabled') return 'Hidden in the section list. A disabled section never renders, whatever its policies say.';
  if (!d) return '';
  const losses = [
    d.unavailable && `${plural(d.unavailable, 'chosen article')} not publicly available`,
    d.excluded && `${plural(d.excluded, 'chosen article')} removed by an exclusion`,
    d.filterRejected && `${plural(d.filterRejected, 'chosen article')} rejected by strict filtering`,
    d.deduplicated && `${plural(d.deduplicated, 'chosen article')} already shown higher on the page`,
  ].filter(Boolean).join('; ');
  if (state === 'hidden') {
    return `Section hidden: it resolved ${d.finalCount} of the ${d.requestedCount} articles it asked for and its fallback policy is "hide the section".${losses ? ` ${losses}.` : ''} A hidden section shows no empty-state message and contributes nothing to the rest of the page.`;
  }
  if (state === 'empty') {
    return `No article resolved.${losses ? ` ${losses}.` : ''} ${hasMessage ? 'The custom empty-state message renders in its place.' : 'With no empty-state message set, the section is left out of the page entirely.'}`;
  }
  const made = [
    d.selectedManual && `${plural(d.selectedManual, 'chosen article')}`,
    d.automaticFill && `${plural(d.automaticFill, 'automatic article')}`,
    d.replacementBackfill && `${plural(d.replacementBackfill, 'replacement')}`,
  ].filter(Boolean).join(' + ');
  const short = d.finalCount < d.requestedCount ? ` Short of the ${d.requestedCount} requested.` : '';
  return `${d.finalCount} of ${d.requestedCount} resolved${made ? ` (${made})` : ''}.${short}${losses ? ` ${losses}.` : ''}`;
}

/**
 * SS-DEV-03E: the same plain-language account for an entity section. The
 * vocabulary is deliberately the article one, minus the concepts an entity
 * selection does not have (strict filtering, page-wide deduplication).
 */
function explainEntities(state: PreviewState, d: EntityDiagnostics | undefined, noun: string, hasMessage: boolean): string {
  if (state === 'disabled') return 'Hidden in the section list. A disabled section never renders, whatever its policies say.';
  if (!d) return '';
  const losses = [
    d.unavailable && `${plural(d.unavailable, `chosen ${noun}`)} no longer eligible`,
    d.excluded && `${plural(d.excluded, `chosen ${noun}`)} removed by an exclusion`,
  ].filter(Boolean).join('; ');
  const missing = d.missingIds.length ? ` Skipped: ${d.missingIds.slice(0, 5).join(', ')}${d.missingIds.length > 5 ? '…' : ''}.` : '';
  if (state === 'hidden') {
    return `Section hidden: it resolved ${d.finalCount} of the ${d.requestedCount} it asked for and its fallback policy is "hide the section".${losses ? ` ${losses}.` : ''}${missing}`;
  }
  if (state === 'empty') {
    return `No ${noun} resolved.${losses ? ` ${losses}.` : ''}${missing} ${hasMessage ? 'The custom empty-state message renders in its place.' : 'With no empty-state message set, the section is left out of the page entirely.'}`;
  }
  const made = [
    d.selectedManual && plural(d.selectedManual, `chosen ${noun}`),
    d.automaticFill && plural(d.automaticFill, `automatic ${noun}`),
    d.replacementBackfill && plural(d.replacementBackfill, 'replacement'),
  ].filter(Boolean).join(' + ');
  const short = d.finalCount < d.requestedCount ? ` Short of the ${d.requestedCount} requested.` : '';
  return `${d.finalCount} of ${d.requestedCount} resolved${made ? ` (${made})` : ''}.${short}${losses ? ` ${losses}.` : ''}${missing}`;
}

/**
 * Resolves an unsaved homepage document and returns its article sections.
 *
 * Every article section of the document is reported, in document order, so the
 * editor can see the deduplication context the section being edited inherits
 * from the ones above it. Returns a validation error instead of throwing, so
 * the route answers 400 with the field path the editor needs.
 */
export async function previewHomepage(document: unknown): Promise<{ error: string | null; preview: HomepagePreview | null }> {
  const checked = checkDocument('homepage', document);
  if (!checked.ok) return { error: checked.error, preview: null };
  const homepage = checked.value as HomepageConfig;

  // Draft context for the other areas, as the staff preview of the public site
  // resolves them. Read-only, and never through the public homepage cache.
  const layout = await getSiteLayout({ preview: true });
  const docs: SiteExperienceDocs = { ...layout.docs, homepage };

  const diagnostics = new Map<string, SelectionDiagnostics | EntityDiagnostics>();
  const resolved = await getHomepageSections(docs, layout, diagnostics);
  const rendered = new Map(resolved.filter((s) => s.type === 'featured' || s.type === 'articles').map((s) => [s.id, s]));

  const sections: PreviewSection[] = [];
  for (const s of homepage.sections) {
    if (s.type !== 'featured' && s.type !== 'articles') continue;
    const heading = s.type === 'featured' ? s.label : s.title;
    if (!s.enabled) {
      sections.push({ id: s.id, type: s.type, heading, state: 'disabled', explanation: explain('disabled', undefined, false), articles: [] });
      continue;
    }
    const d = diagnostics.get(s.id) as SelectionDiagnostics | undefined;
    const out = rendered.get(s.id) as { articles: ArticleSummary[]; emptyMessage?: string } | undefined;
    const message = s.source.emptyState?.kind === 'message' ? s.source.emptyState.text : undefined;
    // `hidden` is the one state with no rendered entry at all; an empty section
    // with a message does have one, carrying no articles.
    const state: PreviewState = !out ? (d?.outcome.state === 'hidden' ? 'hidden' : 'empty')
      : out.articles.length ? 'rendered' : 'empty';
    sections.push({
      id: s.id, type: s.type, heading, state,
      explanation: explain(state, d, !!message),
      articles: (out?.articles ?? []).map(card),
      ...(state === 'empty' && message ? { emptyMessage: message } : {}),
      ...(d ? { diagnostics: d } : {}),
    });
  }
  // ── SS-DEV-03E: the three entity sections, in document order ──────────
  const ENTITY_NOUN = { featuredEvents: 'event', sportsGrid: 'sport', upcomingEditions: 'edition', editionTimeline: 'edition' } as const;
  const resolvedEntities = new Map(resolved.filter((r) => r.type === 'featuredEvents' || r.type === 'sportsGrid' || r.type === 'upcomingEditions' || r.type === 'editionTimeline').map((r) => [r.id, r]));
  const contentSections: PreviewEntitySection[] = [];
  for (const s of homepage.sections) {
    if (s.type !== 'featuredEvents' && s.type !== 'sportsGrid' && s.type !== 'upcomingEditions' && s.type !== 'editionTimeline') continue;
    const noun = ENTITY_NOUN[s.type];
    if (!s.enabled) {
      contentSections.push({ id: s.id, type: s.type, heading: s.title, state: 'disabled', explanation: explainEntities('disabled', undefined, noun, false), items: [] });
      continue;
    }
    const d = diagnostics.get(s.id) as EntityDiagnostics | undefined;
    const out = resolvedEntities.get(s.id);
    const items: PreviewItem[] = !out ? []
      // SS-DEV-04E: whether an overlay card will have photography or fall back
      // to its editorial plate is the one thing an editor cannot tell from the
      // event's name, so the eligible-image state is named here.
      : out.type === 'featuredEvents' ? out.events.map((e) => ({ id: e.id, title: e.name, detail: `${e.sportName}${e.image ? ' · image: event' : ' · no image'}` }))
      : out.type === 'sportsGrid' ? out.sports.map((x) => ({ id: x.id, title: x.name, detail: `${x.articleCount} article(s) · ${x.eventCount} event(s)` }))
      // SS-DEV-04D: a timeline's items are the month on screen, and the month
      // is named in the detail so an editor can see which one resolved.
      : out.type === 'editionTimeline' ? out.editions.map((ed) => ({ id: ed.id, title: ed.title, detail: `${ed.sportName} · ${ed.startDate ?? 'no start date'}${ed.imageSource ? ` · image: ${ed.imageSource}` : ' · no image'}` }))
      : out.editions.map((ed) => ({ id: ed.id, title: ed.title, detail: `${ed.sportName}${ed.startDate ? ` · ${ed.startDate}` : ''}` }));
    const message = s.selection?.emptyState?.kind === 'message' ? s.selection.emptyState.text : undefined;
    const state: PreviewState = !out ? (d?.outcome.state === 'hidden' ? 'hidden' : 'empty') : items.length ? 'rendered' : 'empty';
    contentSections.push({
      id: s.id, type: s.type, heading: s.title, state,
      explanation: explainEntities(state, d, noun, !!message),
      items,
      ...(state === 'empty' && message ? { emptyMessage: message } : {}),
      ...(d ? { diagnostics: d } : {}),
    });
  }

  // ── SS-DEV-03F: content and media for the visual preview ──────────────
  // `section` and `background` are dropped: the editor supplies the first from
  // its unsaved document and derives the second from `media`, so the preview
  // has exactly one source for configuration.
  const content: PreviewContent[] = resolved.map((r) => {
    const { ...rest } = r as Record<string, unknown>;
    delete rest.section;
    delete rest.background;
    return rest as unknown as PreviewContent;
  });
  // The same usability gate the public resolver applies: a missing or
  // copyright-restricted asset never reaches the preview, so an unusable image
  // falls back to its surface here exactly as it does publicly.
  const ids = homepageMediaIds(homepage);
  const rows = ids.length ? await (await db()).mediaItem.findMany({ where: { id: { in: ids }, copyrightReview: { not: 'restricted' } } }) : [];
  const media = Object.fromEntries(rows.map((m) => [m.id, toMediaAsset(m)]));

  return { error: null, preview: { sections, contentSections, content, media, resolvedAt: new Date().toISOString() } };
}
