'use client';

/**
 * Unified visual preview of the homepage (SS-DEV-03F).
 *
 * Renders the editor's UNSAVED document through the same components the public
 * page uses — `HomepageSection`, and therefore `SectionShell`, `SectionHeader`,
 * `ItemGrid`, `ArticleCard`, `EventCard`, `SportTile`, `UpcomingEditionCard`
 * and `IntroBanner`. There is no second rendering engine and no server-rendered
 * HTML: the API returns resolved CONTENT only (`HomepagePreview.content`), and
 * the configuration comes from the editor's own state.
 *
 * Why an iframe: the responsive overrides are CSS media queries, which answer
 * to a viewport, not to a container. A 390px-wide <div> on a desktop screen
 * would show desktop columns and silently misreport the mobile configuration.
 * The frame gives each preview width a real viewport, so what the editor sees
 * at "Mobile" is what a phone renders. The app's own stylesheets are cloned
 * into it, so there is no second copy of any style.
 *
 * Properties this preview holds to:
 *   - Authenticated and read-only: one POST to the existing resolve endpoint,
 *     which writes nothing, publishes nothing and schedules nothing.
 *   - Bounded: content is fetched on demand, never per keystroke. Appearance
 *     edits — and heading, link and empty-message copy — re-render locally with
 *     no request at all, because only the content identity decides staleness.
 *   - Inert: the preview is for looking at. Its cards are real `next/link`
 *     anchors, and although their DOM lives in the frame, React renders them in
 *     the PARENT tree — so an unguarded click would run the admin router and
 *     navigate the CMS away, discarding unsaved edits. Every activation inside
 *     the preview is therefore cancelled in the capture phase, and the frame is
 *     sandboxed without `allow-scripts` or `allow-top-navigation` so nothing in
 *     it can navigate anything either.
 *   - Honest about what it cannot show: ad placements and anything whose image
 *     has not been resolved yet are labelled, not faked.
 */

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Monitor, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import { Button } from '../../ui/Button';
import { HomepageSection } from '../../site/HomepageSection';
import type { HomepageConfig } from '../../../lib/siteExperience/types';
import type { HomepagePreview, PreviewContent } from '../../../../server/siteExperiencePreview';
import type { ResolvedSection } from '../../../../server/services/public/siteLayout';
import type { MediaAsset } from '../../../lib/media';
import { contentIdentity, mediaIdsOf } from '../../../lib/siteExperience/previewIdentity';

export { contentIdentity };

/** The preview widths, in CSS pixels, each a real viewport inside the frame. */
export const PREVIEW_WIDTHS = { desktop: 1280, tablet: 834, mobile: 390 } as const;
export type PreviewWidth = keyof typeof PREVIEW_WIDTHS;
const WIDTH_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone };

/**
 * The frame. Clones the app's stylesheets once, then portals the preview into
 * its body so React owns the contents and the CSS owns the viewport.
 */
function PreviewFrame({ width, theme, onHeight, children }: {
  width: number; theme: 'light' | 'dark'; onHeight: (px: number) => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [mount, setMount] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const frame = ref.current;
    const doc = frame?.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>');
    doc.close();
    for (const node of Array.from(window.document.querySelectorAll('style,link[rel="stylesheet"]'))) {
      doc.head.appendChild(node.cloneNode(true));
    }
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    setMount(host);
  }, []);

  useEffect(() => {
    const doc = ref.current?.contentDocument;
    if (doc) doc.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme, mount]);

  // The frame has no layout of its own, so its height follows its content.
  useEffect(() => {
    if (!mount) return;
    const report = () => onHeight(Math.max(240, mount.scrollHeight));
    report();
    const observer = new ResizeObserver(report);
    observer.observe(mount);
    return () => observer.disconnect();
  }, [mount, onHeight]);

  return (
    <>
      {/* No `allow-scripts` (nothing runs inside: React renders from the parent)
          and no `allow-top-navigation`, so the frame cannot move the CMS. */}
      <iframe ref={ref} title="Homepage appearance preview" data-preview-frame={width} aria-label="Homepage appearance preview"
        sandbox="allow-same-origin" className="block border-0 bg-white dark:bg-[#0b0d0f]" style={{ width, height: '100%' }} />
      {mount && createPortal(children, mount)}
    </>
  );
}

/**
 * Zips the editor's unsaved sections with the resolved content and renders the
 * public component for each. A section the resolver dropped (disabled, empty
 * with no message, or hidden by its fallback) is absent from `content` and so
 * is absent here — exactly as it would be absent from the page.
 */
function PreviewBody({ document, content, media, missing }: {
  document: HomepageConfig; content: PreviewContent[]; media: Record<string, MediaAsset>; missing: string[];
}) {
  const byId = new Map(document.sections.map((s) => [s.id, s]));
  const firstIntro = content.find((c) => c.type === 'intro')?.id;
  /**
   * The preview is inert. These anchors are rendered by the parent React tree,
   * so their click handlers are the admin's router: without this, clicking a
   * card would navigate the CMS away and lose every unsaved edit. Cancelled in
   * the capture phase, before any handler of theirs runs.
   */
  const inert = (e: React.SyntheticEvent) => {
    if ((e.target as HTMLElement).closest?.('a,button')) { e.preventDefault(); e.stopPropagation(); }
  };
  return (
    <div className="space-y-12 p-6" data-preview-body onClickCapture={inert} onAuxClickCapture={inert}
      onKeyDownCapture={(e) => { if (e.key === 'Enter' || e.key === ' ') inert(e); }}>
      {content.map((c, i) => {
        const section = byId.get(c.id);
        if (!section || section.type !== c.type) return null;
        if (c.type === 'adSlot') {
          return (
            <div key={c.id} data-preview-placeholder="adSlot"
              className="rounded-lg border border-dashed border-stone-400 p-4 text-center text-xs text-stone-500 dark:border-stone-600 dark:text-stone-400">
              Ad placement “{c.slot}” — not rendered in the preview. Advertising depends on the visitor’s consent and the live slot configuration.
            </div>
          );
        }
        // The image comes from the resolved media map, under the same
        // usability gate the public page applies: an unusable asset is simply
        // absent, and the section falls back to its surface.
        const mediaId = 'container' in section ? section.container?.background?.mediaId : undefined;
        const introId = section.type === 'intro' ? section.appearance?.mediaId : undefined;
        const resolved: ResolvedSection = {
          ...(c as object), section,
          ...(section.type === 'intro' ? { image: introId ? media[introId] ?? null : null } : {}),
          ...(mediaId ? { background: media[mediaId] ?? null } : {}),
        } as ResolvedSection;
        const unresolved = [mediaId, introId].filter((id): id is string => !!id && missing.includes(id));
        return (
          <div key={c.id} data-preview-section={c.id}>
            {unresolved.length > 0 && (
              <p data-preview-placeholder="media" className="mb-2 rounded border border-dashed border-amber-500 p-2 text-xs text-amber-800 dark:text-amber-300">
                This image was chosen since the last refresh, so the preview is showing the section without it.
              </p>
            )}
            {/* SS-DEV-04D: month navigation is inert in the preview, so a click
                can neither leave the console nor discard unsaved work. The
                month shown is the one the resolve returned. */}
            <HomepageSection section={resolved} firstHeading={c.id === firstIntro} atTop={i === 0} linkMonths={false} />
          </div>
        );
      })}
      {content.length === 0 && (
        <p className="p-6 text-center text-sm text-stone-500 dark:text-stone-400">
          No section resolves to anything on this page. Every section is disabled, empty or hidden by its own policy.
        </p>
      )}
    </div>
  );
}

export function HomepageVisualPreview({ document, unsaved, preview, loading, error, stale, onRefresh }: {
  document: HomepageConfig;
  unsaved: boolean;
  preview: HomepagePreview | null;
  loading: boolean;
  error: string;
  /** True when the CONTENT identity has moved on since `preview` was built. */
  stale: boolean;
  onRefresh: () => void;
}) {
  // Closed until asked for: opening the Homepage area must cost no resolve
  // request and no frame, and the rest of the editor must paint first.
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState<PreviewWidth>('desktop');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [height, setHeight] = useState(480);
  const [scale, setScale] = useState(1);
  const holder = useRef<HTMLDivElement>(null);
  const px = PREVIEW_WIDTHS[width];

  // Scale the frame down to fit the panel; never up, so nothing is magnified.
  useLayoutEffect(() => {
    const fit = () => {
      const available = holder.current?.clientWidth ?? px;
      setScale(Math.min(1, available / px));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [px]);

  const onHeight = useCallback((h: number) => setHeight(h), []);
  const missing = useMemo(() => {
    if (!preview) return [];
    const known = new Set(Object.keys(preview.media));
    return document.sections.flatMap(mediaIdsOf).filter((id) => !known.has(id));
  }, [document, preview]);

  return (
    <details data-visual-preview onToggle={(e) => {
      const isOpen = (e.currentTarget as HTMLDetailsElement).open;
      setOpen(isOpen);
      // The first open is what asks the server to resolve the page.
      if (isOpen && !preview && !loading) onRefresh();
    }} className="rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950">
      <summary className="cursor-pointer px-3 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Appearance preview
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          The whole page as visitors would see it, at three widths
        </span>
      </summary>
      <div className="border-t border-stone-200 p-3 dark:border-stone-800" aria-label="Homepage appearance preview" role="region">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Preview width" className="flex rounded-lg border border-stone-300 dark:border-stone-700">
            {(Object.keys(PREVIEW_WIDTHS) as PreviewWidth[]).map((w) => {
              const Icon = WIDTH_ICON[w];
              return (
                <button key={w} type="button" onClick={() => setWidth(w)} aria-pressed={width === w}
                  className={`px-2.5 py-1.5 text-xs font-semibold capitalize first:rounded-l-lg last:rounded-r-lg ${width === w ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' : 'text-stone-600 dark:text-stone-300'}`}>
                  <Icon size={13} className="mr-1 inline" aria-hidden />{w}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-pressed={theme === 'dark'}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-600 dark:border-stone-700 dark:text-stone-300">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </button>
          <Button size="sm" variant="outline" isLoading={loading} onClick={onRefresh}>
            <RefreshCw size={13} className="mr-1.5" aria-hidden /> Refresh content
          </Button>
        </div>
      </div>

      <p className="mt-2 text-[11px] text-stone-500 dark:text-stone-400">
        Appearance, headings and spacing update as you edit. Content, and newly chosen images, need a refresh.
      </p>
      {stale && !loading && <p role="status" className="mt-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">Content selection has changed since this preview was built. Refresh to resolve it again.</p>}
      {!stale && unsaved && !loading && <p role="status" className="mt-2 text-[11px] text-stone-500 dark:text-stone-400">Previewing your unsaved changes. Visitors still see the published version.</p>}
      {loading && <p role="status" className="mt-2 text-xs">Resolving the page against live content…</p>}
      {error && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{error}</p>}

      <div ref={holder} className="mt-3 overflow-hidden rounded-lg border border-stone-300 dark:border-stone-700">
        {preview && open && (
          <div style={{ width: px, height, transform: `scale(${scale})`, transformOrigin: 'top left', marginBottom: height * (scale - 1) }}>
            <PreviewFrame width={px} theme={theme} onHeight={onHeight}>
              <PreviewBody document={document} content={preview.content} media={preview.media} missing={missing} />
            </PreviewFrame>
          </div>
        )}
        {!preview && !loading && !error && <p className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">Refresh to build the preview.</p>}
      </div>
      <p className="mt-2 text-[11px] text-stone-500 dark:text-stone-400">
        {width === 'desktop' ? '1280' : width === 'tablet' ? '834' : '390'}px viewport{scale < 1 ? `, shown at ${Math.round(scale * 100)}%` : ''}. Ad placements are not rendered.
      </p>
      </div>
    </details>
  );
}
