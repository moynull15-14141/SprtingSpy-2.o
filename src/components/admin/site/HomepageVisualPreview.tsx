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
 *
 * SS-DEV-04X-P02 §3 adds, without a second engine: the eight viewport presets
 * plus a validated custom width, a hidden-section mode that resolves the page
 * as if every section were visible and labels the ones that are not, the real
 * Header and Footer rendered from their own draft documents, ad placements
 * shown inside the frame they are configured with (never the live ad), and
 * draft / published / unsaved state stated on the panel itself.
 */

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Monitor, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import { Button } from '../../ui/Button';
import { Pill } from './fields';
import { HomepageSection } from '../../site/HomepageSection';
import type { FooterConfig, HomepageConfig, NavItem } from '../../../lib/siteExperience/types';
import { SectionShell, hasContainer, hasMobile } from '../../site/SectionShell';
import { Header } from '../../layout/Header';
import { Footer } from '../../layout/Footer';
import type { HomepagePreview, PreviewContent } from '../../../../server/siteExperiencePreview';
import type { ResolvedSection } from '../../../../server/services/public/siteLayout';
import type { MediaAsset } from '../../../lib/media';
import { contentIdentity, mediaIdsOf } from '../../../lib/siteExperience/previewIdentity';

export { contentIdentity };

/**
 * The preview widths, in CSS pixels, each a real viewport inside the frame.
 * These three are the device classes the buttons select; `PREVIEW_PRESETS`
 * holds every width the Width list offers (SS-DEV-04X-P02 §3).
 */
export const PREVIEW_WIDTHS = { desktop: 1280, tablet: 834, mobile: 390 } as const;
export type PreviewWidth = keyof typeof PREVIEW_WIDTHS;
const WIDTH_ICON = { desktop: Monitor, tablet: Tablet, mobile: Smartphone };

/** The approved viewport presets, smallest first, each with what it stands for. */
export const PREVIEW_PRESETS: { px: number; label: string }[] = [
  { px: 320, label: '320 — smallest supported phone' },
  { px: 360, label: '360 — common Android phone' },
  { px: 390, label: '390 — iPhone (standard)' },
  { px: 430, label: '430 — large phone' },
  { px: 768, label: '768 — small tablet' },
  { px: 834, label: '834 — tablet' },
  { px: 1024, label: '1024 — small laptop' },
  { px: 1280, label: '1280 — desktop' },
];
/** A custom width is clamped to what a browser viewport can plausibly be. */
export const MIN_PREVIEW_WIDTH = 280;
export const MAX_PREVIEW_WIDTH = 2560;
/** Which device button a width belongs to — the breakpoints the CSS itself uses. */
export const deviceOf = (px: number): PreviewWidth => (px <= 639 ? 'mobile' : px <= 1023 ? 'tablet' : 'desktop');

/**
 * The frame. Clones the app's stylesheets once, then portals the preview into
 * its body so React owns the contents and the CSS owns the viewport.
 */
export function PreviewFrame({ width, theme, onHeight, children }: {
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
function PreviewBody({ document, content, media, missing, chrome, hiddenIds }: {
  document: HomepageConfig; content: PreviewContent[]; media: Record<string, MediaAsset>; missing: string[];
  /** Sections the STORED document hides: the hidden-section mode resolves the
   *  page with every section enabled, so `section.enabled` can no longer say. */
  hiddenIds?: string[];
  /** SS-DEV-04X-P02 §3: the draft header and footer, when they are asked for. */
  chrome?: { navigation: NavItem[]; footer: FooterConfig; sports: { id: string; slug: string; name: string; icon?: string | null }[]; siteName?: string } | null;
}) {
  const byId = new Map(document.sections.map((s) => [s.id, s]));
  const hidden = new Set(hiddenIds ?? document.sections.filter((s) => !s.enabled).map((s) => s.id));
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
    <div data-preview-body onClickCapture={inert} onAuxClickCapture={inert}
      onKeyDownCapture={(e) => { if (e.key === 'Enter' || e.key === ' ') inert(e); }}>
      {chrome && (
        <div data-preview-chrome="header">
          <Header sports={chrome.sports} navigation={chrome.navigation} siteName={chrome.siteName} />
        </div>
      )}
      <div className="space-y-12 p-6">
      {content.map((c, i) => {
        const section = byId.get(c.id);
        if (!section || section.type !== c.type) return null;
        if (c.type === 'adSlot') {
          /* SS-DEV-04X-P02 §3/§7: the placeholder stands in for the ad, inside
             the frame the placement is configured with, so the spacing, width
             and border around an advertisement can be judged without loading
             one. No provider script runs and no impression is counted. */
          const placeholder = (
            <div data-preview-placeholder="adSlot"
              className="rounded-lg border border-dashed border-stone-400 p-4 text-center text-xs text-stone-500 dark:border-stone-600 dark:text-stone-400">
              Ad placement “{c.slot}” — a placeholder. The live advertisement is never loaded in the preview: it depends on the visitor’s consent and the slot’s own configuration.
            </div>
          );
          const framed = hasContainer(section.container) || hasMobile(section.mobile) || hasMobile(section.tablet);
          return (
            <div key={c.id} data-preview-section={c.id} data-preview-hidden={hidden.has(c.id) ? 'true' : undefined}>
              {hidden.has(c.id) && <HiddenNote />}
              {framed
                ? <SectionShell id={c.id} container={section.container} tablet={section.tablet} mobile={section.mobile} label="Advertisement">{placeholder}</SectionShell>
                : placeholder}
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
          <div key={c.id} data-preview-section={c.id} data-preview-hidden={hidden.has(c.id) ? 'true' : undefined}>
            {hidden.has(c.id) && <HiddenNote />}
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
      {chrome && (
        <div data-preview-chrome="footer">
          <Footer sports={chrome.sports} config={chrome.footer} siteName={chrome.siteName} />
        </div>
      )}
    </div>
  );
}

/** Marks a section that only the hidden-section mode is showing. */
const HiddenNote = () => (
  <p data-preview-placeholder="hidden" className="mb-2 rounded border border-dashed border-violet-500 p-2 text-xs font-semibold text-violet-800 dark:text-violet-300">
    Hidden section — shown here for preview only. Visitors do not see it until it is set to Visible.
  </p>
);

export function HomepageVisualPreview({ document, unsaved, preview, loading, error, stale, onRefresh,
  includeHidden = false, onIncludeHidden, chrome, status, hiddenIds }: {
  document: HomepageConfig;
  unsaved: boolean;
  preview: HomepagePreview | null;
  loading: boolean;
  error: string;
  /** True when the CONTENT identity has moved on since `preview` was built. */
  stale: boolean;
  onRefresh: () => void;
  /** SS-DEV-04X-P02 §3: resolve the page as if every section were visible. */
  includeHidden?: boolean;
  onIncludeHidden?: (on: boolean) => void;
  /** Ids the stored document hides, for labelling them in that mode. */
  hiddenIds?: string[];
  /** The draft header and footer, available to show around the page. */
  chrome?: { navigation: NavItem[]; footer: FooterConfig; sports: { id: string; slug: string; name: string; icon?: string | null }[]; siteName?: string } | null;
  /** What state this area is in, stated on the panel rather than inferred. */
  status?: { hasDraftChanges: boolean; version: number; usingDefaults: boolean; scheduledFor: string | null } | null;
}) {
  // Closed until asked for: opening the Homepage area must cost no resolve
  // request and no frame, and the rest of the editor must paint first.
  const [open, setOpen] = useState(false);
  const [px, setPx] = useState<number>(PREVIEW_WIDTHS.desktop);
  const [custom, setCustom] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [showChrome, setShowChrome] = useState(false);
  const [height, setHeight] = useState(480);
  const [scale, setScale] = useState(1);
  const holder = useRef<HTMLDivElement>(null);
  const width = deviceOf(px);
  const preset = PREVIEW_PRESETS.find((p) => p.px === px);
  const customInvalid = custom.trim() !== '' && !(Number(custom) >= MIN_PREVIEW_WIDTH && Number(custom) <= MAX_PREVIEW_WIDTH);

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
          The whole page as visitors would see it, at any supported width
        </span>
      </summary>
      <div className="border-t border-stone-200 p-3 dark:border-stone-800" aria-label="Homepage appearance preview" role="region">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Preview width" className="flex rounded-lg border border-stone-300 dark:border-stone-700">
            {(Object.keys(PREVIEW_WIDTHS) as PreviewWidth[]).map((w) => {
              const Icon = WIDTH_ICON[w];
              return (
                <button key={w} type="button" onClick={() => { setPx(PREVIEW_WIDTHS[w]); setCustom(''); }} aria-pressed={width === w}
                  className={`px-2.5 py-1.5 text-xs font-semibold capitalize first:rounded-l-lg last:rounded-r-lg ${width === w ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200' : 'text-stone-600 dark:text-stone-300'}`}>
                  <Icon size={13} className="mr-1 inline" aria-hidden />{w}
                </button>
              );
            })}
          </div>
          <label className="text-[11px] font-semibold text-stone-600 dark:text-stone-300">
            <span className="sr-only">Viewport width</span>
            <select aria-label="Viewport width" data-preview-width value={PREVIEW_PRESETS.some((p) => p.px === px) && !custom ? String(px) : 'custom'}
              onChange={(e) => { if (e.target.value === 'custom') { setCustom(String(px)); } else { setCustom(''); setPx(Number(e.target.value)); } }}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-semibold dark:border-stone-700 dark:bg-stone-950">
              {PREVIEW_PRESETS.map((p) => <option key={p.px} value={p.px}>{p.label}</option>)}
              <option value="custom">Custom width…</option>
            </select>
          </label>
          {custom !== '' && (
            <span className="inline-flex items-center gap-1">
              <input type="number" aria-label="Custom viewport width in pixels" data-preview-custom-width
                min={MIN_PREVIEW_WIDTH} max={MAX_PREVIEW_WIDTH} value={custom} onChange={(e) => setCustom(e.target.value)}
                onBlur={() => { const n = Number(custom); if (n >= MIN_PREVIEW_WIDTH && n <= MAX_PREVIEW_WIDTH) setPx(Math.round(n)); }}
                className="w-24 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs dark:border-stone-700 dark:bg-stone-950" />
              <span className="text-[11px] text-stone-500 dark:text-stone-400">px</span>
            </span>
          )}
          <button type="button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-pressed={theme === 'dark'}
            className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-semibold text-stone-600 dark:border-stone-700 dark:text-stone-300">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </button>
          <Button size="sm" variant="outline" isLoading={loading} onClick={onRefresh}>
            <RefreshCw size={13} className="mr-1.5" aria-hidden /> Refresh content
          </Button>
          {onIncludeHidden && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
              <input type="checkbox" data-preview-hidden-mode checked={includeHidden} onChange={(e) => onIncludeHidden(e.target.checked)} className="h-4 w-4 accent-amber-600" />
              Show hidden sections
            </label>
          )}
          {chrome && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
              <input type="checkbox" data-preview-chrome-mode checked={showChrome} onChange={(e) => setShowChrome(e.target.checked)} className="h-4 w-4 accent-amber-600" />
              Show header &amp; footer
            </label>
          )}
        </div>
      </div>

      {/* SS-DEV-04X-P02 §3: what the editor is actually looking at. */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5" data-preview-state>
        {unsaved
          ? <Pill tone="amber">Unsaved edits</Pill>
          : status?.hasDraftChanges ? <Pill tone="amber">Saved draft, not published</Pill>
          : <Pill tone="emerald">Matches the published page</Pill>}
        {status && <Pill tone={status.usingDefaults ? 'stone' : 'emerald'}>{status.usingDefaults ? 'Default configuration' : `Published v${status.version}`}</Pill>}
        {status?.scheduledFor && <Pill tone="violet">Scheduled</Pill>}
        {includeHidden && <Pill tone="violet">Hidden sections shown</Pill>}
        {showChrome && <Pill tone="sky">Header &amp; footer drafts</Pill>}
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
              <PreviewBody document={document} content={preview.content} media={preview.media} missing={missing} hiddenIds={hiddenIds}
                chrome={showChrome ? chrome ?? null : null} />
            </PreviewFrame>
          </div>
        )}
        {!preview && !loading && !error && <p className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">Refresh to build the preview.</p>}
      </div>
      <p className="mt-2 text-[11px] text-stone-500 dark:text-stone-400" data-preview-indicator>
        {px}px viewport — {preset ? preset.label.split('—')[1].trim() : 'custom width'} ({width})
        {scale < 1 ? `, shown at ${Math.round(scale * 100)}% of actual size` : ', shown at actual size'}.
        Advertisements are shown as placeholders, never loaded.
      </p>
      {customInvalid && (
        <p role="alert" className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">
          A custom width must be between {MIN_PREVIEW_WIDTH} and {MAX_PREVIEW_WIDTH} pixels. The preview keeps the last valid width until it is.
        </p>
      )}
      </div>
    </details>
  );
}
