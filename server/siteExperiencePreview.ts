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
import { getHomepageSections, getSiteLayout } from './services/public/siteLayout';
import type { SelectionDiagnostics } from './services/public/contentQuery';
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

export interface HomepagePreview {
  sections: PreviewSection[];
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

  const diagnostics = new Map<string, SelectionDiagnostics>();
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
    const d = diagnostics.get(s.id);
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
  return { error: null, preview: { sections, resolvedAt: new Date().toISOString() } };
}
