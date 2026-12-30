'use client';

/**
 * SS-DEV-04X-P02 §7 — the dress for one global block.
 *
 * The same panel serves two scopes, because the fields are the same in both:
 *   - `scope="block"`, in Global Blocks: how the block looks wherever it is
 *     placed.
 *   - `scope="placement"`, inside a homepage placement: how it looks in THAT
 *     placement only.
 *
 * Precedence is stated on the panel and implemented once, in
 * `resolveBlockAppearance`: the placement wins field by field, and a field it
 * leaves unset keeps the block's own value. Nothing here is a page builder —
 * the block's heading, text and call to action are edited in Global Blocks,
 * and no control can add, move or remove one.
 */

import React from 'react';
import {
  BLOCK_SURFACES, CARD_BORDERS, CARD_PADDINGS, CARD_RADII, CARD_SHADOWS, CONTAINER_ALIGNMENTS,
  CTA_SIZES, CTA_STYLES, LINE_HEIGHTS, TEXT_MEASURES, TEXT_SIZES, TEXT_WEIGHTS,
  type BlockAppearance, type BlockResponsive,
} from '../../../lib/siteExperience/types';
import { judgeContrast } from '../../../lib/siteExperience/contrast';
import { HexField, Select, labelClass } from './fields';

const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, inherit: string): [string, string][] =>
  [['', inherit], ...values.map((v): [string, string] => [v, labels[v]])];

const SIZE_LABELS = { xs: 'Extra small', sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' } as const;
const SURFACE_HEX: Record<string, string> = { surface: '#ffffff', sunken: '#fafaf9', accent: '#fffbeb', inverse: '#1c1917' };

export function BlockAppearanceEditor({ value, onChange, scope, inherited, hasCta }: {
  value?: BlockAppearance;
  onChange: (next: BlockAppearance | undefined) => void;
  scope: 'block' | 'placement';
  /** For a placement: the block's own dress, so inheritance can be shown. */
  inherited?: BlockAppearance;
  /** A call-to-action block is the only one whose button controls do anything. */
  hasCta: boolean;
}) {
  const a: BlockAppearance = value ?? {};
  const m: BlockResponsive = a.mobile ?? {};
  const count = Object.keys(a).length + (a.mobile ? Object.keys(m).length - 1 : 0);
  const placement = scope === 'placement';

  const write = (next: BlockAppearance) => {
    const cleaned = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== '')) as BlockAppearance;
    if (cleaned.mobile && !Object.keys(cleaned.mobile).length) delete cleaned.mobile;
    onChange(Object.keys(cleaned).length ? cleaned : undefined);
  };
  const set = (key: keyof BlockAppearance, v: string | undefined) => write({ ...a, [key]: v || undefined });
  const setMobile = (key: keyof BlockResponsive, v: string | undefined) => {
    const next: Record<string, unknown> = { ...m };
    if (v) next[key] = v; else delete next[key];
    write({ ...a, mobile: next as BlockResponsive });
  };
  /** The inherit entry names what the control falls back to, so inheritance is visible. */
  const inheritLabel = (key: keyof BlockAppearance, fallback: string) =>
    placement && inherited?.[key] !== undefined ? `From the block (${String(inherited[key])})` : fallback;
  const field = (key: keyof BlockAppearance, label: string, values: readonly string[], labels: Record<string, string>, fallback = 'Default') =>
    <Select key={String(key)} label={label} value={(a[key] as string) ?? ''} onChange={(v) => set(key, v)}
      options={opts(values as readonly string[], labels, inheritLabel(key, fallback))} />;

  const ink = judgeContrast(a.textColor ?? inherited?.textColor ?? null,
    a.surfaceColor ?? inherited?.surfaceColor ?? SURFACE_HEX[a.surface ?? inherited?.surface ?? 'accent'] ?? null,
    { overImage: (a.surface ?? inherited?.surface) === 'transparent' });

  return (
    <details data-block-appearance={scope} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        {placement ? 'Appearance for this placement' : 'Block appearance'}
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {count ? `${count} control${count === 1 ? '' : 's'} set` : placement ? 'Using the block’s own appearance' : 'Using the default panel'}
        </span>
      </summary>
      <div className="space-y-5 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          {placement
            ? 'How this block looks HERE. Anything set below wins over the block’s own appearance, control by control; anything left on “From the block” keeps what the block sets. Other placements are unaffected.'
            : 'How this block looks wherever it is placed. A homepage placement can override any of these for itself. The block’s heading, text and button are edited above.'}
        </p>

        <section className="space-y-3">
          <h4 className={labelClass}>Surface and colour</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field('surface', 'Block surface', BLOCK_SURFACES, {
              surface: 'White panel', sunken: 'Sunken panel', inverse: 'Inverted (dark)', accent: 'Accent tint', transparent: 'Transparent',
            }, 'Default (accent panel)')}
            <HexField label="Block background" value={a.surfaceColor} onChange={(v) => set('surfaceColor', v)} />
            <HexField label="Block text" value={a.textColor} onChange={(v) => set('textColor', v)} />
            <HexField label="Accent (the button, the eyebrow)" value={a.accentColor} onChange={(v) => set('accentColor', v)} />
            <HexField label="Border colour" value={a.borderColor} onChange={(v) => set('borderColor', v)} />
          </div>
          {(a.textColor || a.surfaceColor) && (
            <p className={`text-[11px] ${ink.verdict === 'pass' ? 'text-emerald-700 dark:text-emerald-400' : ink.verdict === 'fail' ? 'text-rose-700 dark:text-rose-400' : ink.verdict === 'large-only' ? 'text-amber-700 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'}`} data-contrast={ink.verdict}>
              <span className="font-bold">Block text: {ink.verdict === 'pass' ? 'PASS' : ink.verdict === 'fail' ? 'FAIL' : ink.verdict === 'large-only' ? 'LARGE TEXT ONLY' : 'NOT MEASURABLE'}</span> — {ink.reason}
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Box</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field('padding', 'Padding', CARD_PADDINGS, { compact: 'Compact', normal: 'Normal', spacious: 'Spacious' })}
            {field('border', 'Border', CARD_BORDERS, { none: 'None', hairline: 'Hairline', standard: 'Standard' })}
            {field('radius', 'Corners', CARD_RADII, { none: 'Square', sm: 'Slight', md: 'Rounded', lg: 'Very rounded' })}
            {field('shadow', 'Shadow', CARD_SHADOWS, { none: 'None', sm: 'Soft', md: 'Raised' })}
            {field('align', 'Alignment', CONTAINER_ALIGNMENTS, { left: 'Left', center: 'Centred' })}
            {field('measure', 'Text width', TEXT_MEASURES, { narrow: 'Narrow (42 characters)', normal: 'Normal (60)', wide: 'Wide (78)', full: 'Full width' })}
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Typography</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {field('titleSize', 'Heading size', TEXT_SIZES, SIZE_LABELS)}
            {field('titleWeight', 'Heading weight', TEXT_WEIGHTS, { normal: 'Regular', medium: 'Medium', semibold: 'Semibold', bold: 'Bold' })}
            {field('bodySize', 'Text size', TEXT_SIZES, SIZE_LABELS)}
            {field('lineHeight', 'Line height', LINE_HEIGHTS, { tight: 'Tight', snug: 'Snug', normal: 'Normal', relaxed: 'Relaxed' })}
          </div>
        </section>

        {hasCta && (
          <section className="space-y-3">
            <h4 className={labelClass}>Button</h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {field('ctaStyle', 'Button style', CTA_STYLES, { link: 'Underlined link', button: 'Filled button', outline: 'Outlined button' })}
              {field('ctaSize', 'Button size', CTA_SIZES, { sm: 'Small', md: 'Medium', lg: 'Large' })}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400">The button’s wording and destination stay with the block itself.</p>
          </section>
        )}

        <section className="space-y-3">
          <h4 className={labelClass}>Phone overrides</h4>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">Applied below 640px only.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-block-mobile>
            <Select label="Phone padding" value={m.padding ?? ''} onChange={(v) => setMobile('padding', v)} options={opts(CARD_PADDINGS, { compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Same as desktop')} />
            <Select label="Phone alignment" value={m.align ?? ''} onChange={(v) => setMobile('align', v)} options={opts(CONTAINER_ALIGNMENTS, { left: 'Left', center: 'Centred' }, 'Same as desktop')} />
            <Select label="Phone heading size" value={m.titleSize ?? ''} onChange={(v) => setMobile('titleSize', v)} options={opts(TEXT_SIZES, SIZE_LABELS, 'Same as desktop')} />
            <Select label="Phone text size" value={m.bodySize ?? ''} onChange={(v) => setMobile('bodySize', v)} options={opts(TEXT_SIZES, SIZE_LABELS, 'Same as desktop')} />
          </div>
        </section>

        <div>
          <button type="button" disabled={!count} onClick={() => onChange(undefined)}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            {placement ? 'Reset to the block’s own appearance' : 'Reset block appearance'}
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
            {placement ? 'Removes every override here. The block’s own appearance applies again.' : 'Removes every setting. The block renders as the default panel again.'}
          </p>
        </div>
      </div>
    </details>
  );
}
