'use client';

/**
 * SS-DEV-03D — advanced section appearance editor.
 *
 * Four collapsed groups beside the 03B container panel and the 03C header
 * panel: Background and surface, Cards and items, Grid layout, and Responsive
 * overrides. Each group shows only the controls the section type and its chosen
 * layout can actually honour, so the CMS never offers a control the validator
 * would reject or the renderer would ignore.
 *
 * Each group resets independently, removing only its own key, so resetting the
 * cards never touches the Data Fetcher source, the header, or the container.
 */

import React, { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import {
  BACKGROUND_GRADIENTS, BACKGROUND_KINDS, CARD_ASPECTS, CARD_PRESENTATIONS, CARD_VARIANTS, EVENT_CARD_VARIANTS, CONTAINER_ALIGNMENTS,
  CONTAINER_PADDINGS, CONTAINER_SPACES, GRID_COLUMNS, GRID_GAPS, MOBILE_COLUMNS,
  NO_CARD_TYPES, NO_CONTAINER_TYPES, NO_GRID_TYPES,
  ARTICLE_CARD_FIELDS, EDITION_CARD_FIELDS, EVENT_CARD_FIELDS, SPORT_TILE_FIELDS,
  INTRO_MOBILE_FIELDS, BLOCK_MOBILE_FIELDS, MOBILE_FIELDS,
  type HomeSection, type SectionBackground, type SectionCards, type SectionContainer,
  type SectionGrid, type SectionMobile,
} from '../../../lib/siteExperience/types';
import { cardFieldsFor, mobileFieldsFor } from '../../../lib/siteExperience/applicability';
import { MediaPicker, thumbnailUrl } from '../media/MediaShared';
import { Select, Toggle, labelClass } from './fields';

type Any = HomeSection & {
  container?: SectionContainer; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile;
};

/**
 * The layout a section renders with. Sections without a layout field are always
 * a card grid, and a `featured` section stored before the layout field existed
 * renders the lead grid — exactly as the validator reads them.
 */
function layoutOf(s: HomeSection): 'grid' | 'lead-grid' | 'list' | null {
  if (s.type === 'intro' || s.type === 'block' || s.type === 'adSlot') return null;
  if (s.type === 'featured') return s.layout ?? 'lead-grid';
  if (s.type === 'articles') return s.layout;
  return 'grid';
}

const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, inherit: string): [string, string][] =>
  [['', inherit], ...values.map((v): [string, string] => [v, labels[v]])];

const SPACE_LABELS = { none: 'None', tight: 'Tight', normal: 'Normal', loose: 'Loose' } as const;
const KIND_OPTIONS = opts(BACKGROUND_KINDS, {
  surface: 'Panel surface', subtle: 'Subtle tint', inverse: 'Inverted (dark on light, light on dark)',
  accent: 'Accent', image: 'Background image',
}, 'Default (page background)');
const GRADIENT_OPTIONS = opts(BACKGROUND_GRADIENTS, { none: 'None', warm: 'Warm wash', cool: 'Cool wash', fade: 'Fade to the page' }, 'Default (none)');
const PRESENTATION_OPTIONS = opts(CARD_PRESENTATIONS, { classic: 'Classic cards', editorial: 'Signature Editorial' }, 'Default (classic cards)');
const VARIANT_OPTIONS = opts(CARD_VARIANTS, { auto: 'Chosen by the layout', lead: 'Lead', standard: 'Standard', compact: 'Compact' }, 'Default (chosen by the layout)');
/** SS-DEV-04E: an event card's `variant` is a dress, not an article shape. */
const EVENT_VARIANT_OPTIONS = opts(EVENT_CARD_VARIANTS, { classic: 'Classic information cards', overlay: 'Premium image overlay' }, 'Default (classic information cards)');
const ASPECT_OPTIONS = opts(CARD_ASPECTS, { auto: 'Default for the card', square: 'Square (1:1)', '4-3': 'Landscape (4:3)', '16-9': 'Widescreen (16:9)' }, 'Default for the card');
const GAP_OPTIONS = opts(GRID_GAPS, { tight: 'Tight (16px)', normal: 'Normal (24px)', loose: 'Loose (32px)' }, 'Default');
const PADDING_OPTIONS = opts(CONTAINER_PADDINGS, { none: 'None', compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Same as desktop');
const SPACE_OPTIONS = opts(CONTAINER_SPACES, SPACE_LABELS, 'Same as desktop');
const ALIGN_OPTIONS = opts(CONTAINER_ALIGNMENTS, { left: 'Left', center: 'Centred' }, 'Same as desktop');
const COLUMN_OPTIONS: [string, string][] = [['', 'Default'], ...GRID_COLUMNS.map((n): [string, string] => [String(n), `${n} columns`])];
const MOBILE_COLUMN_OPTIONS: [string, string][] = [['', 'Default'], ...MOBILE_COLUMNS.map((n): [string, string] => [String(n), n === 1 ? '1 column' : `${n} columns`])];

/** Every card-visibility control, with the plain label the CMS shows for it. */
const CARD_LABELS: Record<keyof SectionCards, string> = {
  presentation: 'Presentation', variant: 'Card style', aspect: 'Image shape',
  showImage: 'Image', showExcerpt: 'Summary text', showAuthor: 'Author', showDate: 'Date',
  showReadingTime: 'Reading time', showSport: 'Sport and event', showType: 'Article type',
  showDescription: 'Description', showVenue: 'Venue', showTagline: 'Tagline',
  showEventCount: 'Event count', showArticleCount: 'Article count',
  showPurse: 'Prize money', showDates: 'Dates',
};

// SS-DEV-03F: card and mobile applicability come from the one shared table.

function Panel({ group, title, count, hint, children, onReset }: {
  group: string; title: string; count: number; hint: string; children: React.ReactNode; onReset: () => void;
}) {
  return (
    <details data-section-design={group} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        {title}
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {count ? `${count} control${count === 1 ? '' : 's'} set` : 'Using the site default'}
        </span>
      </summary>
      <div className="space-y-4 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">{hint}</p>
        {children}
        <div>
          <button type="button" onClick={onReset} disabled={!count}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            Reset {title.toLowerCase()}
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
            Clears only these settings. The section’s content, heading and container settings are left alone.
          </p>
        </div>
      </div>
    </details>
  );
}

export function SectionDesignEditor({ section, onChange }: { section: HomeSection; onChange: (s: HomeSection) => void }) {
  const { mediaItems } = useApp();
  const [picking, setPicking] = useState(false);
  const s = section as Any;
  const type = section.type;
  const layout = layoutOf(section);
  const list = layout === 'list';

  // ── stored state ────────────────────────────────────────────────────────
  const container: SectionContainer = s.container ?? {};
  const bg: SectionBackground | undefined = container.background;
  const cards: SectionCards = s.cards ?? {};
  const grid: SectionGrid = s.grid ?? {};
  const mobile: SectionMobile = s.mobile ?? {};

  // ── writers. Each drops its key outright once empty, so a reset section is
  //    indistinguishable from one that was never configured. ───────────────
  const writeKey = (key: 'cards' | 'grid' | 'mobile', next: object) => {
    const { [key]: _drop, ...rest } = s;
    onChange((Object.keys(next).length ? { ...rest, [key]: next } : rest) as HomeSection);
  };
  const writeBackground = (next: SectionBackground | null) => {
    const { background: _drop, ...restContainer } = container;
    const nextContainer = next ? { ...restContainer, background: next } : restContainer;
    const { container: _c, ...rest } = s;
    onChange((Object.keys(nextContainer).length ? { ...rest, container: nextContainer } : rest) as HomeSection);
  };
  const setCard = (key: keyof SectionCards, value: string | boolean | undefined) => {
    const next: Record<string, unknown> = { ...cards };
    if (value === '' || value === undefined) delete next[key]; else next[key] = value;
    writeKey('cards', next);
  };
  const setGrid = (key: keyof SectionGrid, value: string) => {
    const next: Record<string, unknown> = { ...grid };
    if (!value) delete next[key];
    else next[key] = key === 'columns' ? Number(value) : value;
    writeKey('grid', next);
  };
  const setMobile = (key: keyof SectionMobile, value: string | number | boolean | undefined) => {
    const next: Record<string, unknown> = { ...mobile };
    if (value === '' || value === undefined || value === false) delete next[key];
    else next[key] = key === 'columns' ? Number(value) : value;
    writeKey('mobile', next);
  };

  // ── background image state ──────────────────────────────────────────────
  const selected = mediaItems.find((m) => m.id === bg?.mediaId);
  const usable = selected && selected.copyrightReview !== 'restricted';
  const patchBg = (patch: Partial<SectionBackground>) => writeBackground({ ...(bg ?? { kind: 'surface' }), ...patch } as SectionBackground);

  /**
   * Changing the surface role away from an image drops every image-only field,
   * because the validator accepts them on an image background alone.
   */
  const setKind = (value: string) => {
    if (!value) { writeBackground(null); return; }
    if (value !== 'image') {
      writeBackground({ kind: value as SectionBackground['kind'], ...(bg?.gradient ? { gradient: bg.gradient } : {}) });
      // A mobile crop cannot survive the image it cropped.
      if (mobile.focalX !== undefined || mobile.focalY !== undefined) {
        const { focalX: _x, focalY: _y, ...rest } = mobile;
        writeKey('mobile', rest);
      }
      return;
    }
    patchBg({ kind: 'image' });
  };

  const slider = (label: string, value: number, min: number, max: number, suffix: string, onSet: (n: number) => void) => (
    <label className={labelClass}>
      {label} <span className="font-normal">{value}{suffix}</span>
      <input type="range" min={min} max={max} step={1} value={value} onChange={(e) => onSet(Number(e.target.value))} className="mt-2 block w-full accent-amber-600" />
    </label>
  );

  const showBackground = !(NO_CONTAINER_TYPES as readonly string[]).includes(type);
  const cardFields = (NO_CARD_TYPES as readonly string[]).includes(type) ? [] : cardFieldsFor(type);
  const showGrid = !(NO_GRID_TYPES as readonly string[]).includes(type) && !list;
  const mobileFields = (NO_CONTAINER_TYPES as readonly string[]).includes(type) ? [] : mobileFieldsFor(type);

  // Controls the chosen layout cannot honour are not offered at all.
  // SS-DEV-04E: the same field key, two vocabularies and two labels.
  const eventCards = type === 'featuredEvents';
  const cardVisible = cardFields.filter((k) => {
    // SS-DEV-04C: presentation is the card's dress, so every article layout
    // can carry it — including the list, whose rows are dressed too.
    if (k === 'variant') return eventCards || layout === 'grid';
    // An event card carries photography only in the overlay presentation, so
    // the image toggle is offered only there.
    if (k === 'showImage' && eventCards) return cards.variant === 'overlay';
    if (k === 'aspect' || k === 'showImage' || k === 'showExcerpt') return !list;
    return true;
  });
  const mobileVisible = mobileFields.filter((k) => {
    if (k === 'columns' || k === 'gap') return showGrid;
    if (k === 'focalX' || k === 'focalY') return bg?.kind === 'image';
    return true;
  });

  if (!showBackground && !cardVisible.length && !showGrid && !mobileVisible.length) return null;

  return (
    <>
      {showBackground && (
        <Panel group="background" title="Background and surface" count={bg ? Object.keys(bg).length : 0}
          hint="The surface behind this section. Every role has a matching light and dark treatment, so the section stays readable in both themes."
          onReset={() => writeBackground(null)}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select label="Surface" value={bg?.kind ?? ''} onChange={setKind} options={KIND_OPTIONS} />
            {bg && <Select label="Gradient" value={bg.gradient ?? ''} onChange={(v) => patchBg({ gradient: (v || undefined) as SectionBackground['gradient'] })} options={GRADIENT_OPTIONS} />}
          </div>
          {bg?.kind === 'image' && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                {usable && <img src={thumbnailUrl(selected)} alt="" className="h-16 w-28 rounded-lg object-cover" />}
                <div className="min-w-0">
                  <p className="text-xs font-semibold">{selected?.title ?? (bg.mediaId ? 'Selected image is unavailable' : 'No background image selected')}</p>
                  <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">Choose or upload through the Media Library. The section’s content sits over the photograph.</p>
                </div>
                <button type="button" onClick={() => setPicking(true)} className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold dark:border-stone-700">
                  {bg.mediaId ? 'Change background image' : 'Choose background image'}
                </button>
              </div>
              {bg.mediaId && !usable && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">This image is missing or copyright-restricted. Choose another before saving; the section would fall back to its plain surface.</p>
              )}
              {!bg.mediaId && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">Choose an image, or change the surface, before saving.</p>
              )}
              {picking && <MediaPicker onClose={() => setPicking(false)} onSelect={(m) => { patchBg({ mediaId: m.id }); setPicking(false); }} />}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {slider('Overlay darkness', bg.overlay ?? 50, 25, 90, '%', (overlay) => patchBg({ overlay }))}
                {slider('Image zoom', bg.zoom ?? 100, 100, 160, '%', (zoom) => patchBg({ zoom }))}
                {slider('Crop horizontal', bg.focalX ?? 50, 0, 100, '%', (focalX) => patchBg({ focalX }))}
                {slider('Crop vertical', bg.focalY ?? 50, 0, 100, '%', (focalY) => patchBg({ focalY }))}
              </div>
            </>
          )}
        </Panel>
      )}

      {cardVisible.length > 0 && (
        <Panel group="cards" title="Cards and items" count={Object.keys(cards).length}
          hint="What each card in this section shows. Everything is shown by default; turning an item off removes it from every card here."
          onReset={() => writeKey('cards', {})}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cardVisible.includes('presentation') && <Select label={CARD_LABELS.presentation} value={cards.presentation ?? ''} onChange={(v) => setCard('presentation', v)} options={PRESENTATION_OPTIONS} />}
            {cardVisible.includes('variant') && <Select label={eventCards ? 'Presentation' : CARD_LABELS.variant} value={cards.variant ?? ''} onChange={(v) => setCard('variant', v)} options={eventCards ? EVENT_VARIANT_OPTIONS : VARIANT_OPTIONS} />}
            {cardVisible.includes('aspect') && cards.showImage !== false && <Select label={CARD_LABELS.aspect} value={cards.aspect ?? ''} onChange={(v) => setCard('aspect', v)} options={ASPECT_OPTIONS} />}
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {cardVisible.filter((k) => k !== 'presentation' && k !== 'variant' && k !== 'aspect').map((k) => (
              <Toggle key={k} label={CARD_LABELS[k]} checked={cards[k] !== false} onChange={(on) => setCard(k, on ? undefined : false)} />
            ))}
          </div>
          {eventCards && cards.variant === 'overlay' && cards.showImage === false && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">With its photography turned off, every overlay card uses the editorial plate.</p>
          )}
          {eventCards && cards.variant === 'overlay' && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">The premium overlay sets each event’s title over its photograph. An event with no eligible Media Library image keeps a complete, linked card with an editorial plate instead — which is most events today, so check the preview before publishing.</p>
          )}
          {cardVisible.includes('showImage') && cards.showImage === false && !eventCards && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">With no image, a lead card gives its text the full width and a standard card becomes a text card. The image shape control is hidden because it has nothing to shape.</p>
          )}
        </Panel>
      )}

      {showGrid && (
        <Panel group="grid" title="Grid layout" count={Object.keys(grid).length}
          hint="How the cards are arranged on a desktop screen. Tablet widths keep their automatic arrangement."
          onReset={() => writeKey('grid', {})}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {layout === 'grid' && <Select label="Desktop columns" value={grid.columns ? String(grid.columns) : ''} onChange={(v) => setGrid('columns', v)} options={COLUMN_OPTIONS} />}
            <Select label="Grid gap" value={grid.gap ?? ''} onChange={(v) => setGrid('gap', v)} options={GAP_OPTIONS} />
          </div>
          {layout === 'lead-grid' && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">The lead grid’s own arrangement — one lead story over a two-up secondary grid beside the reference panel — is fixed, so only the gap is configurable here. Choose the card grid layout for a configurable column count.</p>
          )}
        </Panel>
      )}

      {mobileVisible.length > 0 && (
        <Panel group="mobile" title="Responsive overrides" count={Object.keys(mobile).length}
          hint="What changes on a phone. Anything left on “same as desktop” inherits the settings above; tablet widths are always arranged automatically."
          onReset={() => writeKey('mobile', {})}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {mobileVisible.includes('columns') && <Select label="Mobile columns" value={mobile.columns ? String(mobile.columns) : ''} onChange={(v) => setMobile('columns', v)} options={MOBILE_COLUMN_OPTIONS} />}
            {mobileVisible.includes('gap') && <Select label="Mobile grid gap" value={mobile.gap ?? ''} onChange={(v) => setMobile('gap', v)} options={GAP_OPTIONS} />}
            {mobileVisible.includes('padding') && <Select label="Mobile inner padding" value={mobile.padding ?? ''} onChange={(v) => setMobile('padding', v)} options={PADDING_OPTIONS} />}
            {mobileVisible.includes('spaceAbove') && <Select label="Mobile space above" value={mobile.spaceAbove ?? ''} onChange={(v) => setMobile('spaceAbove', v)} options={SPACE_OPTIONS} />}
            {mobileVisible.includes('spaceBelow') && <Select label="Mobile space below" value={mobile.spaceBelow ?? ''} onChange={(v) => setMobile('spaceBelow', v)} options={SPACE_OPTIONS} />}
            {mobileVisible.includes('align') && <Select label="Mobile alignment" value={mobile.align ?? ''} onChange={(v) => setMobile('align', v)} options={ALIGN_OPTIONS} />}
            {mobileVisible.includes('focalX') && slider('Mobile crop horizontal', mobile.focalX ?? bg?.focalX ?? 50, 0, 100, '%', (focalX) => setMobile('focalX', focalX))}
            {mobileVisible.includes('focalY') && slider('Mobile crop vertical', mobile.focalY ?? bg?.focalY ?? 50, 0, 100, '%', (focalY) => setMobile('focalY', focalY))}
          </div>
          {mobileVisible.includes('hidden') && (
            <div className="space-y-1">
              <Toggle label="Hide on phones" checked={!!mobile.hidden} onChange={(on) => setMobile('hidden', on)} />
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Hidden by stylesheet at phone widths. The section is still sent to every visitor and still indexed, so search engines see the same page.</p>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
