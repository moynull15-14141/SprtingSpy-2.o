'use client';

/**
 * Live content preview for one Data Fetcher section (SS-DEV-02F, Batch 4).
 *
 * Posts the homepage document as it currently stands in the editor — saved or
 * not — to the authenticated resolve endpoint, which runs the same shared
 * resolver the public homepage uses, and shows the articles this section would
 * actually contain plus why.
 *
 * Deliberate behaviours:
 *   - Preview is fetched on demand, not on every keystroke: once when the panel
 *     is first opened, then only when the editor asks for it. A short note says
 *     when the preview is older than the current edits.
 *   - A response is applied only if it is the newest one requested, so a slow
 *     earlier request can never overwrite a newer result.
 *   - The whole document resolves, so this section inherits the same page-wide
 *     deduplication context it has on the real page; the sections above it are
 *     summarised underneath.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { Button } from '../../ui/Button';
import type { HomepageConfig } from '../../../lib/siteExperience/types';
import type { HomepagePreview, PreviewEntitySection, PreviewSection } from '../../../../server/siteExperiencePreview';
import { contentIdentity } from '../../../lib/siteExperience/previewIdentity';
import { Pill } from './fields';

const STATE_TONE = { rendered: 'emerald', empty: 'amber', hidden: 'stone', disabled: 'stone' } as const;
const STATE_LABEL = { rendered: 'Renders', empty: 'Empty', hidden: 'Hidden by policy', disabled: 'Disabled' } as const;

/** Only the counts that are not zero, so the common case reads as one short line. */
function Diagnostics({ s }: { s: PreviewSection }) {
  const d = s.diagnostics;
  if (!d) return null;
  const rows: [string, number][] = [
    ['Requested', d.requestedCount],
    ['Resolved', d.finalCount],
    ['Chosen articles used', d.selectedManual],
    ['Filled automatically', d.automaticFill],
    ['Replaced a chosen article', d.replacementBackfill],
    ['Chosen but unavailable', d.unavailable],
    ['Chosen but excluded', d.excluded],
    ['Chosen but filtered out', d.filterRejected],
    ['Chosen but already shown', d.deduplicated],
  ];
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 sm:grid-cols-3">
      {rows.filter(([label, n]) => n > 0 || label === 'Requested' || label === 'Resolved').map(([label, n]) => (
        <div key={label} className="flex items-baseline justify-between gap-2 border-b border-stone-200 py-0.5 dark:border-stone-800">
          <dt className="text-[11px] text-stone-500 dark:text-stone-400">{label}</dt>
          <dd className="text-[11px] font-bold tabular-nums">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The one request this preview makes, shared by the article preview and the
 * SS-DEV-03E content preview: both read the same resolved document, so they
 * must not each post their own and disagree about what the page would do.
 */
export function useHomepagePreview(document: HomepageConfig, options: { eager?: boolean } = {}) {
  // `eager: false` leaves the first resolve to the caller, so a panel that is
  // closed until asked for costs no request when the area opens (SS-DEV-03F).
  const { eager = true } = options;
  const { apiCall } = useApp();
  const api = useRef(apiCall);
  api.current = apiCall;
  const [data, setData] = useState<HomepagePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // The document the shown preview was built from, so edits since then are visible as such.
  const [previewed, setPreviewed] = useState('');
  const seq = useRef(0);
  const current = JSON.stringify(document);
  // SS-DEV-03F: what the SERVER must resolve again, as opposed to what the
  // editor can re-render on its own. An appearance or copy edit changes
  // `current` but not this, so the visual preview is not marked stale for it.
  const contentKey = contentIdentity(document);
  const [previewedContent, setPreviewedContent] = useState('');

  const refresh = useCallback(async (doc: string) => {
    const mine = ++seq.current;
    setLoading(true); setError('');
    const res = await api.current<HomepagePreview>('/api/site-experience/homepage/resolve', { method: 'POST', body: { document: JSON.parse(doc) } });
    // A response that is not the newest requested is discarded, never applied.
    if (mine !== seq.current) return;
    if (res.data) { setData(res.data); setPreviewed(doc); setPreviewedContent(contentIdentity(JSON.parse(doc) as HomepageConfig)); } else setError(res.error ?? 'The preview could not be built.');
    setLoading(false);
  }, []);

  useEffect(() => { if (eager) void refresh(current); /* once, when the panel opens */ /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  return { data, loading, error, current, stale: !!data && previewed !== current, contentStale: !!data && previewedContent !== contentKey, refresh };
}

export function SectionPreview({ document, sectionId, unsaved }: { document: HomepageConfig; sectionId: string; unsaved: boolean }) {
  const { data, loading, error, current, stale, refresh } = useHomepagePreview(document);

  const section = data?.sections.find((s) => s.id === sectionId) ?? null;
  const above = data ? data.sections.slice(0, data.sections.findIndex((s) => s.id === sectionId)) : [];
  const contributing = above.filter((s) => s.state === 'rendered');

  return (
    <section aria-label="Live content preview" className="rounded-lg border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold">Live preview {section && <Pill tone={STATE_TONE[section.state]}>{STATE_LABEL[section.state]}</Pill>}</h4>
        <Button size="sm" variant="outline" isLoading={loading} onClick={() => void refresh(current)}>
          <RefreshCw size={13} className="mr-1.5" aria-hidden /> Refresh preview
        </Button>
      </div>

      {stale && !loading && <p role="status" className="mt-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">This preview is from before your latest edits. Refresh to see them.</p>}
      {!stale && unsaved && !loading && <p role="status" className="mt-2 text-[11px] text-stone-500 dark:text-stone-400">Previewing your unsaved changes. Visitors still see the published version.</p>}
      {loading && <p role="status" className="mt-2 text-xs">Resolving this section against live content…</p>}
      {error && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{error}</p>}

      {section && !loading && (
        <div className="mt-2">
          <p className="text-[11px] leading-snug text-stone-600 dark:text-stone-300">{section.explanation}</p>
          {section.emptyMessage && <p className="mt-2 rounded border border-dashed border-stone-300 p-2 text-[11px] italic dark:border-stone-700">Visitors would see: “{section.emptyMessage}”</p>}
          {section.articles.length > 0 && (
            <ol className="mt-2 space-y-1">
              {section.articles.map((a, i) => (
                <li key={a.id} className="flex items-baseline gap-2 rounded border border-stone-200 px-2 py-1 dark:border-stone-800">
                  <span className="w-4 shrink-0 text-[11px] font-bold tabular-nums text-stone-500 dark:text-stone-400">{i + 1}.</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{a.title}</span>
                    <span className="block truncate text-[10px] text-stone-500 dark:text-stone-400">
                      {[a.sportName, a.eventName, a.articleType, a.authorName, a.publishedAt ? new Date(a.publishedAt).toLocaleDateString() : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <Diagnostics s={section} />
          {above.length > 0 && (
            <p className="mt-2 text-[11px] text-stone-500 dark:text-stone-400">
              Resolved after {above.length === 1 ? '1 article section' : `${above.length} article sections`} above it
              {contributing.length ? `, which contributed ${contributing.reduce((n, s) => n + s.articles.length, 0)} articles to the page.` : ', none of which rendered.'}
            </p>
          )}
        </div>
      )}
      {!section && !loading && !error && data && <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">This section is not in the preview. Save or refresh after adding it.</p>}
    </section>
  );
}

/**
 * SS-DEV-03E: the resolved events, sports or editions one section would show,
 * with the same diagnostic counts, through the same authenticated endpoint.
 */
function EntityDiagnosticsList({ s }: { s: PreviewEntitySection }) {
  const d = s.diagnostics;
  if (!d) return null;
  const rows: [string, number][] = [
    ['Requested', d.requestedCount],
    ['Resolved', d.finalCount],
    ['Chosen items used', d.selectedManual],
    ['Filled automatically', d.automaticFill],
    ['Replaced a chosen item', d.replacementBackfill],
    ['Chosen but no longer eligible', d.unavailable],
    ['Chosen but excluded', d.excluded],
  ];
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 sm:grid-cols-3">
      {rows.filter(([label, n]) => n > 0 || label === 'Requested' || label === 'Resolved').map(([label, n]) => (
        <div key={label} className="flex items-baseline justify-between gap-2 border-b border-stone-200 py-0.5 dark:border-stone-800">
          <dt className="text-[11px] text-stone-500 dark:text-stone-400">{label}</dt>
          <dd className="text-[11px] font-bold tabular-nums">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ContentPreview({ document, sectionId, unsaved }: { document: HomepageConfig; sectionId: string; unsaved: boolean }) {
  const { data, loading, error, current, stale, refresh } = useHomepagePreview(document);
  const section = data?.contentSections.find((s) => s.id === sectionId) ?? null;

  return (
    <section aria-label="Resolved content preview" data-content-preview={sectionId} className="rounded-lg border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold">Resolved content {section && <Pill tone={STATE_TONE[section.state]}>{STATE_LABEL[section.state]}</Pill>}</h4>
        <Button size="sm" variant="outline" isLoading={loading} onClick={() => void refresh(current)}>
          <RefreshCw size={13} className="mr-1.5" aria-hidden /> Refresh preview
        </Button>
      </div>

      {stale && !loading && <p role="status" className="mt-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">This preview is from before your latest edits. Refresh to see them.</p>}
      {!stale && unsaved && !loading && <p role="status" className="mt-2 text-[11px] text-stone-500 dark:text-stone-400">Previewing your unsaved changes. Visitors still see the published version.</p>}
      {loading && <p role="status" className="mt-2 text-xs">Resolving this section against live content…</p>}
      {error && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{error}</p>}

      {section && !loading && (
        <div className="mt-2">
          <p className="text-[11px] leading-snug text-stone-600 dark:text-stone-300">{section.explanation}</p>
          {section.emptyMessage && <p className="mt-2 rounded border border-dashed border-stone-300 p-2 text-[11px] italic dark:border-stone-700">Visitors would see: “{section.emptyMessage}”</p>}
          {section.items.length > 0 && (
            <ol className="mt-2 space-y-1">
              {section.items.map((item, i) => (
                <li key={item.id} className="flex items-baseline gap-2 rounded border border-stone-200 px-2 py-1 dark:border-stone-800">
                  <span className="w-4 shrink-0 text-[11px] font-bold tabular-nums text-stone-500 dark:text-stone-400">{i + 1}.</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{item.title}</span>
                    {item.detail && <span className="block truncate text-[10px] text-stone-500 dark:text-stone-400">{item.detail}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <EntityDiagnosticsList s={section} />
        </div>
      )}
      {!section && !loading && !error && data && <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">This section is not in the preview. Save or refresh after adding it.</p>}
    </section>
  );
}
