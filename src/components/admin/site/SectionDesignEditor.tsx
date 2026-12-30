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
  CONTAINER_PADDINGS, CONTAINER_SPACES, GRID_COLUMNS, GRID_GAPS, MOBILE_COLUMNS, TABLET_COLUMNS, CONTAINER_WIDTHS,
  NO_CARD_TYPES, NO_CONTAINER_TYPES, NO_GRID_TYPES,
  ARTICLE_CARD_FIELDS, EDITION_CARD_FIELDS, EVENT_CARD_FIELDS, SPORT_TILE_FIELDS,
  INTRO_MOBILE_FIELDS, BLOCK_MOBILE_FIELDS, MOBILE_FIELDS,
  GRADIENT_DIRECTIONS, BORDER_WIDTHS, TEXT_MEASURES, TEXT_SIZES, TEXT_WEIGHTS, LINE_HEIGHTS,
  CARD_SURFACES, CARD_PADDINGS, CARD_BORDERS, CARD_RADII, CARD_SHADOWS, CARD_GAPS,
  META_LAYOUTS, META_ALIGNMENTS,
  type HomeSection, type SectionBackground, type SectionCards, type SectionContainer,
  type SectionGrid, type SectionMobile, type SectionResponsive,
} from '../../../lib/siteExperience/types';
import { cardFieldsFor, mobileFieldsFor } from '../../../lib/siteExperience/applicability';
import { SURFACE_COLORS, judgeContrast, readableInk } from '../../../lib/siteExperience/contrast';
import { MediaPicker, thumbnailUrl } from '../media/MediaShared';
import { HexField, Select, Toggle, labelClass } from './fields';

type Any = HomeSection & {
  container?: SectionContainer; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile; tablet?: SectionResponsive;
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

/**
 * Live contrast feedback for one foreground/background pair.
 *
 * SS-DEV-04X-P02 §9: the surface the text is actually read against, not the
 * colour that was typed. A translucent surface is composited over what sits
 * behind it, a supported wash is judged at its weaker end, and anything that
 * cannot be determined — a photograph, a custom gradient, an unknown backdrop
 * — is reported as undeterminable. An unsupported case is never a PASS.
 */
function ContrastNote({ label, foreground, background, overImage, opacity, behind, gradient, onDark, customGradient }: {
  label: string; foreground?: string | null; background?: string | null; overImage?: boolean;
  opacity?: number | null; behind?: string | null; gradient?: string | null; onDark?: boolean; customGradient?: boolean;
}) {
  const r = judgeContrast(foreground, background, { overImage, opacity, behind, gradient, onDark, customGradient });
  const tone = r.verdict === 'pass' ? 'text-emerald-700 dark:text-emerald-400'
    : r.verdict === 'fail' ? 'text-rose-700 dark:text-rose-400'
    : r.verdict === 'large-only' ? 'text-amber-700 dark:text-amber-400'
    : 'text-stone-500 dark:text-stone-400';
  const mark = r.verdict === 'pass' ? 'PASS' : r.verdict === 'fail' ? 'FAIL' : r.verdict === 'large-only' ? 'LARGE TEXT ONLY' : 'NOT MEASURABLE';
  return (
    <p className={`text-[11px] ${tone}`} data-contrast={r.verdict}>
      <span className="font-bold">{label}: {mark}</span> — {r.reason}
    </p>
  );
}

const SPACE_LABELS = { none: 'None', tight: 'Tight', normal: 'Normal', loose: 'Loose' } as const;
const KIND_OPTIONS = opts(BACKGROUND_KINDS, {
  surface: 'Panel surface', subtle: 'Subtle tint', inverse: 'Inverted (dark on light, light on dark)',
  accent: 'Accent', image: 'Background image',
}, 'Default (page background)');
const GRADIENT_OPTIONS = opts(BACKGROUND_GRADIENTS, { none: 'None', warm: 'Warm wash', cool: 'Cool wash', fade: 'Fade to the page', custom: 'Custom gradient' }, 'Default (none)');
const DIRECTION_OPTIONS = opts(GRADIENT_DIRECTIONS, {
  'to-bottom': 'Top to bottom', 'to-top': 'Bottom to top', 'to-right': 'Left to right',
  'to-left': 'Right to left', diagonal: 'Diagonal',
}, 'Default (top to bottom)');
const MEASURE_OPTIONS = opts(TEXT_MEASURES, { narrow: 'Narrow (42 characters)', normal: 'Normal (60)', wide: 'Wide (78)', full: 'Full width' }, 'Default (full width)');
const BORDER_WIDTH_OPTIONS: [string, string][] = [['', 'Default (1px)'], ...BORDER_WIDTHS.map((n): [string, string] => [String(n), `${n}px`])];
const CARD_SURFACE_OPTIONS = opts(CARD_SURFACES, {
  raised: 'Raised panel', sunken: 'Sunken panel', inverse: 'Inverted (dark card)', transparent: 'Transparent',
}, 'Default (as the card paints today)');
const CARD_PADDING_OPTIONS = opts(CARD_PADDINGS, { compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Default');
const CARD_BORDER_OPTIONS = opts(CARD_BORDERS, { none: 'None', hairline: 'Hairline', standard: 'Standard' }, 'Default');
const CARD_RADIUS_OPTIONS = opts(CARD_RADII, { none: 'Square', sm: 'Slight', md: 'Rounded', lg: 'Very rounded' }, 'Default');
const CARD_SHADOW_OPTIONS = opts(CARD_SHADOWS, { none: 'None', sm: 'Soft', md: 'Raised' }, 'Default');
const CARD_GAP_OPTIONS = opts(CARD_GAPS, { tight: 'Tight', normal: 'Normal', loose: 'Loose' }, 'Default');
const TEXT_SIZE_OPTIONS = opts(TEXT_SIZES, { xs: 'Extra small', sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' }, 'Default');
const WEIGHT_OPTIONS = opts(TEXT_WEIGHTS, { normal: 'Regular', medium: 'Medium', semibold: 'Semibold', bold: 'Bold' }, 'Default');
const LINE_HEIGHT_OPTIONS = opts(LINE_HEIGHTS, { tight: 'Tight', snug: 'Snug', normal: 'Normal', relaxed: 'Relaxed' }, 'Default');
const META_LAYOUT_OPTIONS = opts(META_LAYOUTS, {
  auto: 'Automatic — inline, stacking when the card is narrow',
  inline: 'Always inline (one line, clipped if it must be)',
  wrapped: 'Inline, wrapping onto more lines',
  stacked: 'Always stacked (label above value)',
}, 'Default (automatic)');
const META_ALIGN_OPTIONS = opts(META_ALIGNMENTS, { start: 'Left', between: 'Label left, value right', end: 'Right' }, 'Default (label left, value right)');
const PRESENTATION_OPTIONS = opts(CARD_PRESENTATIONS, { classic: 'Classic cards', editorial: 'Signature Editorial' }, 'Default (classic cards)');
const VARIANT_OPTIONS = opts(CARD_VARIANTS, { auto: 'Chosen by the layout', lead: 'Lead', standard: 'Standard', compact: 'Compact' }, 'Default (chosen by the layout)');
/** SS-DEV-04E: an event card's `variant` is a dress, not an article shape. */
const EVENT_VARIANT_OPTIONS = opts(EVENT_CARD_VARIANTS, { classic: 'Classic information cards', overlay: 'Premium image overlay' }, 'Default (classic information cards)');
/*
 * SS-DEV-04X-P01 (G24): the inherit entry and the stored `auto` value both read
 * "Default for the card", so the dropdown showed one label twice while the two
 * options wrote different documents — `''` removes the field, `'auto'` stores a
 * value. The stored value keeps a distinct label; `'auto'` remains VALID in the
 * validator, because documents may already carry it.
 */
const ASPECT_OPTIONS = opts(CARD_ASPECTS, { auto: 'Whatever the card chooses (stored)', square: 'Square (1:1)', '4-3': 'Landscape (4:3)', '16-9': 'Widescreen (16:9)' }, 'Default for the card');
const GAP_OPTIONS = opts(GRID_GAPS, { tight: 'Tight (16px)', normal: 'Normal (24px)', loose: 'Loose (32px)' }, 'Default');
const PADDING_OPTIONS = opts(CONTAINER_PADDINGS, { none: 'None', compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Same as desktop');
const SPACE_OPTIONS = opts(CONTAINER_SPACES, SPACE_LABELS, 'Same as desktop');
const ALIGN_OPTIONS = opts(CONTAINER_ALIGNMENTS, { left: 'Left', center: 'Centred' }, 'Same as desktop');
const COLUMN_OPTIONS: [string, string][] = [['', 'Default'], ...GRID_COLUMNS.map((n): [string, string] => [String(n), `${n} columns`])];
const MOBILE_COLUMN_OPTIONS: [string, string][] = [['', 'Default'], ...MOBILE_COLUMNS.map((n): [string, string] => [String(n), n === 1 ? '1 column' : `${n} columns`])];
const TABLET_COLUMN_OPTIONS: [string, string][] = [['', 'Default'], ...TABLET_COLUMNS.map((n): [string, string] => [String(n), n === 1 ? '1 column' : `${n} columns`])];
const WIDTH_OPTIONS = opts(CONTAINER_WIDTHS, { contained: 'Contained', wide: 'Wide', full: 'Full bleed' }, 'Same as desktop');

/** Every card-visibility control, with the plain label the CMS shows for it. */
const CARD_LABELS: Record<keyof SectionCards, string> = {
  presentation: 'Presentation', variant: 'Card style', aspect: 'Image shape',
  focalX: 'Image crop horizontal', focalY: 'Image crop vertical',
  surface: 'Card surface', surfaceColor: 'Card background colour', textColor: 'Card text colour',
  padding: 'Card padding', border: 'Card border', borderColor: 'Card border colour',
  radius: 'Card corners', shadow: 'Card shadow', gap: 'Inner spacing',
  titleSize: 'Title size', titleWeight: 'Title weight', bodySize: 'Body size', lineHeight: 'Line height',
  metaLayout: 'Metadata layout', metaAlign: 'Metadata alignment', showMetaLabels: 'Metadata labels',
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
  /*
   * SS-DEV-04X-P01 — Basic and Advanced modes.
   *
   * Basic is everything the CMS offered before this batch: named roles and
   * named steps, which is all most sections ever need. Advanced adds the
   * validated colours, opacity, gradient stops, geometry and typography. The
   * mode is editor state only — it is never stored, so it cannot change a
   * document or how a page renders, and a section opened by someone else
   * starts in Basic regardless of who set what.
   */
  const [advanced, setAdvanced] = useState(false);
  /** SS-DEV-04X-P02: which breakpoint the responsive panel is editing. */
  const [bp, setBp] = useState<'tablet' | 'mobile'>('mobile');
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
  const tablet: SectionResponsive = s.tablet ?? {};

  // ── writers. Each drops its key outright once empty, so a reset section is
  //    indistinguishable from one that was never configured. ───────────────
  const writeKey = (key: 'cards' | 'grid' | 'mobile' | 'tablet', next: object) => {
    const { [key]: _drop, ...rest } = s;
    onChange((Object.keys(next).length ? { ...rest, [key]: next } : rest) as HomeSection);
  };
  const writeBackground = (next: SectionBackground | null) => {
    const { background: _drop, ...restContainer } = container;
    const nextContainer = next ? { ...restContainer, background: next } : restContainer;
    const { container: _c, ...rest } = s;
    onChange((Object.keys(nextContainer).length ? { ...rest, container: nextContainer } : rest) as HomeSection);
  };
  /** SS-DEV-04X-P01: container fields that are not the background. */
  const patchContainer = (patch: Partial<SectionContainer>) => {
    const next: Record<string, unknown> = { ...container, ...patch };
    for (const k of Object.keys(patch)) if (next[k] === undefined || next[k] === '') delete next[k];
    const { container: _c, ...rest } = s;
    onChange((Object.keys(next).length ? { ...rest, container: next } : rest) as HomeSection);
  };
  const setCard = (key: keyof SectionCards, value: string | boolean | number | undefined) => {
    const next: Record<string, unknown> = { ...cards };
    // SS-DEV-04X-P02 §9: the two focal controls are stored as numbers, which is
    // what the validator accepts; every other card control is a named value.
    if (value === '' || value === undefined) delete next[key];
    else next[key] = key === 'focalX' || key === 'focalY' ? Number(value) : value;
    writeKey('cards', next);
  };
  const setGrid = (key: keyof SectionGrid, value: string) => {
    const next: Record<string, unknown> = { ...grid };
    if (!value) delete next[key];
    else next[key] = key === 'columns' ? Number(value) : value;
    writeKey('grid', next);
  };
  /**
   * SS-DEV-04X-P02 — one writer for both breakpoints. The two groups are
   * stored and written separately, so a tablet change can never alter what a
   * phone shows and the reverse.
   */
  const setResponsive = (bp: 'tablet' | 'mobile', key: keyof SectionResponsive & string, value: string | number | boolean | undefined) => {
    const next: Record<string, unknown> = { ...(bp === 'mobile' ? mobile : tablet) };
    if (value === '' || value === undefined || value === false) delete next[key];
    else next[key] = key === 'columns' ? Number(value) : value;
    writeKey(bp, next);
  };
  const setMobile = (key: keyof SectionMobile, value: string | number | boolean | undefined) => setResponsive('mobile', key, value);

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
    // SS-DEV-04X-P01: an event card carries photography only in the overlay, so
    // its image shape is offered only there — not on the classic panel, which
    // has no image to shape.
    if (k === 'aspect' && eventCards) return cards.variant === 'overlay' && cards.showImage !== false;
    if (k === 'aspect' || k === 'showImage' || k === 'showExcerpt') return !list;
    return true;
  });
  /*
   * SS-DEV-04X-P01 — which card controls this presentation can honour.
   *
   * The directive forbids offering a control with no effect on the selected
   * presentation. An event card in the premium overlay is a full-bleed
   * photograph with its text over a gradient: it paints no panel, so the
   * panel's surface, padding, border, corners and shadow would do nothing and
   * are not offered. Everything else applies to every presentation.
   */
  const overlayEvent = eventCards && cards.variant === 'overlay';
  const PANEL_KEYS = ['surface', 'surfaceColor', 'padding', 'border', 'borderColor', 'radius', 'shadow'] as const;
  const APPEARANCE_KEYS = [...PANEL_KEYS, 'textColor', 'gap', 'titleSize', 'titleWeight', 'bodySize', 'lineHeight'] as const;
  const META_KEYS = ['metaLayout', 'metaAlign', 'showMetaLabels'] as const;
  const STRUCTURAL_KEYS = ['presentation', 'variant', 'aspect'] as const;
  const canCard = (k: keyof SectionCards) =>
    cardVisible.includes(k) && !(overlayEvent && (PANEL_KEYS as readonly string[]).includes(k));
  /** The plain show/hide toggles: the card vocabulary minus everything above. */
  const visibilityFlags = cardVisible.filter((k) =>
    !(STRUCTURAL_KEYS as readonly string[]).includes(k)
    && !(APPEARANCE_KEYS as readonly string[]).includes(k)
    && !(META_KEYS as readonly string[]).includes(k));
  const appearanceCount = [...APPEARANCE_KEYS, ...META_KEYS].filter((k) => cards[k] !== undefined).length;

  const mobileVisible = mobileFields.filter((k) => {
    if (k === 'columns' || k === 'gap') return showGrid;
    if (k === 'focalX' || k === 'focalY') return bg?.kind === 'image';
    return true;
  });

  if (!showBackground && !cardVisible.length && !showGrid && !mobileVisible.length) return null;

  /* The surface this section actually paints, for the contrast notes. */
  const surfaceLight = bg?.surfaceColor ?? SURFACE_COLORS[bg?.kind ?? 'page']?.light ?? '#fafaf9';
  const surfaceDark = bg?.surfaceColor ?? SURFACE_COLORS[bg?.kind ?? 'page']?.dark ?? '#0c0d0e';
  const overImage = bg?.kind === 'image';

  return (
    <>
      <div data-design-mode={advanced ? 'advanced' : 'basic'} className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-300 px-3 py-2 dark:border-stone-700">
        <span className="text-xs font-bold">Design controls</span>
        <div className="flex gap-1" role="group" aria-label="Design control detail">
          {([['basic', 'Basic'], ['advanced', 'Advanced']] as const).map(([v, labelText]) => (
            <button key={v} type="button" aria-pressed={advanced === (v === 'advanced')}
              onClick={() => setAdvanced(v === 'advanced')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${advanced === (v === 'advanced') ? 'border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'border-stone-300 dark:border-stone-700'}`}>
              {labelText}
            </button>
          ))}
        </div>
        <p className="min-w-0 flex-1 text-[11px] text-stone-500 dark:text-stone-400">
          {advanced
            ? 'Advanced adds exact colours, opacity, gradients, card geometry and typography. Every colour is checked for contrast as you set it.'
            : 'Basic covers the named surfaces, spacing and card settings most sections need. Switch to Advanced for exact colours and typography.'}
        </p>
      </div>

      {showBackground && (
        <Panel group="background" title="Background and surface" count={bg ? Object.keys(bg).length : 0}
          hint="The surface behind this section. Every role has a matching light and dark treatment, so the section stays readable in both themes."
          onReset={() => writeBackground(null)}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Select label="Surface" value={bg?.kind ?? ''} onChange={setKind} options={KIND_OPTIONS} />
            {bg && <Select label="Gradient" value={bg.gradient ?? ''} onChange={(v) => patchBg({ gradient: (v || undefined) as SectionBackground['gradient'] })} options={GRADIENT_OPTIONS} />}
          </div>
          {advanced && (
            <div className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-800" data-advanced="background">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">Advanced surface</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {bg?.kind !== 'image' && (
                  <HexField label="Exact surface colour" value={bg?.surfaceColor}
                    onChange={(v) => patchBg({ surfaceColor: v })}
                    help="Replaces the named surface above. The card and heading colours below are checked against it." />
                )}
                {bg && slider('Surface opacity', bg.opacity ?? 100, 10, 100, '%', (opacity) => patchBg({ opacity }))}
              </div>
              {bg?.surfaceColor && (
                <div className="space-y-1 rounded-lg bg-stone-50 p-2 dark:bg-stone-900/50">
                  <ContrastNote label="Heading on this surface" foreground={readableInk(bg.surfaceColor)} background={bg.surfaceColor}
                    opacity={bg.opacity === undefined ? null : bg.opacity / 100}
                    gradient={bg.gradient === 'custom' ? null : bg.gradient ?? null}
                    customGradient={bg.gradient === 'custom'}
                    onDark={bg.kind === 'inverse' || bg.kind === 'image'} />
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Text on this surface automatically uses {readableInk(bg.surfaceColor) === '#f5f5f4' ? 'the light ink' : 'the dark ink'}, whichever reads better — you do not have to choose it.
                  </p>
                </div>
              )}
              {bg?.gradient === 'custom' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <HexField label="Gradient start" value={bg.gradientFrom} onChange={(v) => patchBg({ gradientFrom: v })} />
                  <HexField label="Gradient end" value={bg.gradientTo} onChange={(v) => patchBg({ gradientTo: v })} />
                  <Select label="Gradient direction" value={bg.gradientDirection ?? ''} onChange={(v) => patchBg({ gradientDirection: (v || undefined) as SectionBackground['gradientDirection'] })} options={DIRECTION_OPTIONS} />
                  {slider('Gradient opacity', bg.gradientOpacity ?? 100, 10, 100, '%', (gradientOpacity) => patchBg({ gradientOpacity }))}
                </div>
              )}
              {bg?.gradient === 'custom' && !(bg.gradientFrom && bg.gradientTo) && (
                <p role="alert" className="text-[11px] text-rose-700 dark:text-rose-400">A custom gradient needs both a start and an end colour before this section can be saved.</p>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <HexField label="Border colour" value={container.borderColor} onChange={(v) => patchContainer({ borderColor: v })}
                  help={container.border && container.border !== 'none' ? undefined : 'Set a border in the container settings for this to show.'} />
                <Select label="Border width" value={container.borderWidth ? String(container.borderWidth) : ''}
                  onChange={(v) => patchContainer({ borderWidth: (v ? Number(v) : undefined) as SectionContainer['borderWidth'] })} options={BORDER_WIDTH_OPTIONS} />
                <Select label="Text measure" value={container.measure ?? ''}
                  onChange={(v) => patchContainer({ measure: (v || undefined) as SectionContainer['measure'] })} options={MEASURE_OPTIONS} />
              </div>
            </div>
          )}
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
              <ContrastNote label="Text over this photograph" overImage />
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
            {visibilityFlags.map((k) => (
              <Toggle key={k} label={CARD_LABELS[k]} checked={cards[k] !== false} onChange={(on) => setCard(k, on ? undefined : false)} />
            ))}
          </div>
          {advanced && (
            <div className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-800" data-advanced="cards">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Advanced card appearance
                <span className="ml-2 font-normal normal-case tracking-normal">{appearanceCount ? `${appearanceCount} set` : 'none set'}</span>
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {canCard('surface') && <Select label={CARD_LABELS.surface} value={cards.surface ?? ''} onChange={(v) => setCard('surface', v)} options={CARD_SURFACE_OPTIONS} />}
                {canCard('padding') && <Select label={CARD_LABELS.padding} value={cards.padding ?? ''} onChange={(v) => setCard('padding', v)} options={CARD_PADDING_OPTIONS} />}
                {canCard('border') && <Select label={CARD_LABELS.border} value={cards.border ?? ''} onChange={(v) => setCard('border', v)} options={CARD_BORDER_OPTIONS} />}
                {canCard('radius') && <Select label={CARD_LABELS.radius} value={cards.radius ?? ''} onChange={(v) => setCard('radius', v)} options={CARD_RADIUS_OPTIONS} />}
                {canCard('shadow') && <Select label={CARD_LABELS.shadow} value={cards.shadow ?? ''} onChange={(v) => setCard('shadow', v)} options={CARD_SHADOW_OPTIONS} />}
                {canCard('gap') && <Select label={CARD_LABELS.gap} value={cards.gap ?? ''} onChange={(v) => setCard('gap', v)} options={CARD_GAP_OPTIONS} />}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {canCard('surfaceColor') && <HexField label={CARD_LABELS.surfaceColor} value={cards.surfaceColor} onChange={(v) => setCard('surfaceColor', v)} help="Overrides the card surface above." />}
                {canCard('textColor') && <HexField label={CARD_LABELS.textColor} value={cards.textColor} onChange={(v) => setCard('textColor', v)} help="Summaries and metadata are derived from this, so they stay subordinate." />}
                {canCard('borderColor') && <HexField label={CARD_LABELS.borderColor} value={cards.borderColor} onChange={(v) => setCard('borderColor', v)} />}
              </div>

              {/* SS-DEV-04X-P02 §9: the crop's focal point, offered only on the
                  card types that render an image and only while it is shown —
                  a control with no effect is not exposed. */}
              {canCard('focalX') && cards.showImage !== false && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-card-focal-controls>
                  {slider(CARD_LABELS.focalX, cards.focalX ?? 50, 0, 100, '%', (v) => setCard('focalX', v))}
                  {slider(CARD_LABELS.focalY, cards.focalY ?? 50, 0, 100, '%', (v) => setCard('focalY', v))}
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 sm:col-span-2">
                    Which part of each card image survives the crop. 50% / 50% is the centre, which is what the cards do today.
                  </p>
                </div>
              )}
              {(cards.surfaceColor || cards.textColor) && (
                <div className="space-y-1 rounded-lg bg-stone-50 p-2 dark:bg-stone-900/50">
                  <ContrastNote label="Card text on the card"
                    foreground={cards.textColor ?? readableInk(cards.surfaceColor ?? surfaceLight)}
                    background={cards.surfaceColor ?? (cards.surface === 'inverse' ? '#1c1917' : surfaceLight)}
                    /* SS-DEV-04X-P02 §9: a transparent card is read against the
                       section behind it, which may itself be a photograph. */
                    overImage={cards.surface === 'transparent' && bg?.kind === 'image'}
                    behind={surfaceLight} />
                  {!cards.textColor && cards.surfaceColor && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      With no text colour set, the card automatically uses {readableInk(cards.surfaceColor) === '#f5f5f4' ? 'the light ink' : 'the dark ink'} — whichever reads better on this background.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {canCard('titleSize') && <Select label={CARD_LABELS.titleSize} value={cards.titleSize ?? ''} onChange={(v) => setCard('titleSize', v)} options={TEXT_SIZE_OPTIONS} />}
                {canCard('titleWeight') && <Select label={CARD_LABELS.titleWeight} value={cards.titleWeight ?? ''} onChange={(v) => setCard('titleWeight', v)} options={WEIGHT_OPTIONS} />}
                {canCard('bodySize') && <Select label={CARD_LABELS.bodySize} value={cards.bodySize ?? ''} onChange={(v) => setCard('bodySize', v)} options={TEXT_SIZE_OPTIONS} />}
                {canCard('lineHeight') && <Select label={CARD_LABELS.lineHeight} value={cards.lineHeight ?? ''} onChange={(v) => setCard('lineHeight', v)} options={LINE_HEIGHT_OPTIONS} />}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {cardVisible.includes('metaLayout') && <Select label={CARD_LABELS.metaLayout} value={cards.metaLayout ?? ''} onChange={(v) => setCard('metaLayout', v)} options={META_LAYOUT_OPTIONS} />}
                {cardVisible.includes('metaAlign') && <Select label={CARD_LABELS.metaAlign} value={cards.metaAlign ?? ''} onChange={(v) => setCard('metaAlign', v)} options={META_ALIGN_OPTIONS} />}
              </div>
              {cardVisible.includes('showMetaLabels') && (
                <Toggle label={CARD_LABELS.showMetaLabels} checked={cards.showMetaLabels !== false} onChange={(on) => setCard('showMetaLabels', on ? undefined : false)} />
              )}
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Metadata is readable at every width without configuring anything: on the automatic setting a row shows its label and value side by side while the card is wide enough, and stacks them once it is not.
              </p>
              {overlayEvent && (
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  The premium overlay paints no panel, so the card surface, padding, border, corner and shadow controls are not offered for it.
                </p>
              )}
            </div>
          )}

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
        <Panel group="mobile" title="Responsive overrides" count={Object.keys(mobile).length + Object.keys(tablet).length}
          hint="What changes at narrower widths. Anything left on “same as desktop” inherits the settings above. The two breakpoints are independent: a tablet override stops at 639px and a phone override stops at 640px, so neither reaches the other."
          onReset={() => { writeKey('mobile', {}); writeKey('tablet', {}); }}>
          <div className="flex items-center gap-1 rounded-lg border border-stone-300 p-0.5 text-xs font-semibold dark:border-stone-700" role="group" aria-label="Breakpoint" data-responsive-breakpoint={bp}>
            {([['mobile', 'Phone', 'under 640px'], ['tablet', 'Tablet', '640–1023px']] as const).map(([k, label, range]) => (
              <button key={k} type="button" aria-pressed={bp === k} onClick={() => setBp(k)}
                className={`rounded-md px-2.5 py-1 ${bp === k ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900' : 'text-stone-600 dark:text-stone-300'}`}>
                {label} <span className="font-normal opacity-70">{range}</span>
                {Object.keys(k === 'mobile' ? mobile : tablet).length > 0 && <span aria-hidden="true"> •</span>}
              </button>
            ))}
          </div>
          {([['mobile', mobile, 'Mobile'], ['tablet', tablet, 'Tablet']] as const).filter(([k]) => k === bp).map(([k, v, word]) => (
            <React.Fragment key={k}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {mobileVisible.includes('columns') && <Select label={`${word} columns`} value={v.columns ? String(v.columns) : ''} onChange={(x) => setResponsive(k, 'columns', x)} options={k === 'mobile' ? MOBILE_COLUMN_OPTIONS : TABLET_COLUMN_OPTIONS} />}
                {mobileVisible.includes('gap') && <Select label={`${word} grid gap`} value={v.gap ?? ''} onChange={(x) => setResponsive(k, 'gap', x)} options={GAP_OPTIONS} />}
                {mobileVisible.includes('width') && <Select label={`${word} width`} value={v.width ?? ''} onChange={(x) => setResponsive(k, 'width', x)} options={WIDTH_OPTIONS} />}
                {mobileVisible.includes('padding') && <Select label={`${word} inner padding`} value={v.padding ?? ''} onChange={(x) => setResponsive(k, 'padding', x)} options={PADDING_OPTIONS} />}
                {mobileVisible.includes('spaceAbove') && <Select label={`${word} space above`} value={v.spaceAbove ?? ''} onChange={(x) => setResponsive(k, 'spaceAbove', x)} options={SPACE_OPTIONS} />}
                {mobileVisible.includes('spaceBelow') && <Select label={`${word} space below`} value={v.spaceBelow ?? ''} onChange={(x) => setResponsive(k, 'spaceBelow', x)} options={SPACE_OPTIONS} />}
                {mobileVisible.includes('align') && <Select label={`${word} alignment`} value={v.align ?? ''} onChange={(x) => setResponsive(k, 'align', x)} options={ALIGN_OPTIONS} />}
                {mobileVisible.includes('focalX') && slider(`${word} crop horizontal`, v.focalX ?? bg?.focalX ?? 50, 0, 100, '%', (focalX) => setResponsive(k, 'focalX', focalX))}
                {mobileVisible.includes('focalY') && slider(`${word} crop vertical`, v.focalY ?? bg?.focalY ?? 50, 0, 100, '%', (focalY) => setResponsive(k, 'focalY', focalY))}
              </div>
              {mobileVisible.includes('cardPadding') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-responsive-cards={k}>
                  <Select label={`${word} card padding`} value={v.cardPadding ?? ''} onChange={(x) => setResponsive(k, 'cardPadding', x)} options={CARD_PADDING_OPTIONS} />
                  <Select label={`${word} card spacing`} value={v.cardGap ?? ''} onChange={(x) => setResponsive(k, 'cardGap', x)} options={CARD_GAP_OPTIONS} />
                  <Select label={`${word} title size`} value={v.titleSize ?? ''} onChange={(x) => setResponsive(k, 'titleSize', x)} options={TEXT_SIZE_OPTIONS} />
                  <Select label={`${word} body size`} value={v.bodySize ?? ''} onChange={(x) => setResponsive(k, 'bodySize', x)} options={TEXT_SIZE_OPTIONS} />
                  <Select label={`${word} line height`} value={v.lineHeight ?? ''} onChange={(x) => setResponsive(k, 'lineHeight', x)} options={LINE_HEIGHT_OPTIONS} />
                  <Select label={`${word} metadata layout`} value={v.metaLayout ?? ''} onChange={(x) => setResponsive(k, 'metaLayout', x)} options={META_LAYOUT_OPTIONS} />
                  <Select label={`${word} metadata alignment`} value={v.metaAlign ?? ''} onChange={(x) => setResponsive(k, 'metaAlign', x)} options={META_ALIGN_OPTIONS} />
                </div>
              )}
              {mobileVisible.includes('hidden') && (
                <div className="space-y-1">
                  <Toggle label={k === 'mobile' ? 'Hide on phones' : 'Hide on tablets'} checked={!!v.hidden} onChange={(on) => setResponsive(k, 'hidden', on)} />
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">Hidden by stylesheet at this width only. The section is still sent to every visitor and still indexed, so search engines see the same page.</p>
                </div>
              )}
            </React.Fragment>
          ))}
        </Panel>
      )}
    </>
  );
}
