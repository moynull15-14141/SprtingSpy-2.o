'use client';

/**
 * SS-DEV-04X-P02 §6 — the footer appearance panel.
 *
 * Appearance only, over the footer the site already publishes. Every existing
 * string, link, privacy control, legal destination and social visibility
 * setting is edited by the panels around this one and is never touched here,
 * and every control writes one optional field whose inherit entry deletes it.
 */

import React from 'react';
import {
  BRAND_SIZES, CONTAINER_ALIGNMENTS, CONTAINER_PADDINGS, FOOTER_COLUMN_COUNTS, FOOTER_GAPS, FOOTER_SURFACES,
  HEADER_DIVIDERS, SOCIAL_SIZES, SOCIAL_STYLES, TEXT_SIZES, TEXT_WEIGHTS,
  type FooterAppearance, type FooterConfig, type FooterResponsive,
} from '../../../lib/siteExperience/types';
import { judgeContrast } from '../../../lib/siteExperience/contrast';
import { HexField, Select, labelClass } from './fields';

const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, inherit: string): [string, string][] =>
  [['', inherit], ...values.map((v): [string, string] => [v, labels[v]])];

const SIZE_LABELS = { xs: 'Extra small', sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' } as const;
const GAP_LABELS = { tight: 'Tight', normal: 'Normal', loose: 'Loose' } as const;
const SURFACE_OPTIONS = opts(FOOTER_SURFACES, {
  sunken: 'Sunken panel (today’s footer)', surface: 'White panel', inverse: 'Inverted (dark in both themes)', accent: 'Accent tint',
}, 'Default (sunken panel)');
const SURFACE_HEX: Record<string, string> = { sunken: '#f5f5f4', surface: '#ffffff', accent: '#fffbeb', inverse: '#0c0a09' };

export function FooterAppearanceEditor({ value, onChange }: { value: FooterConfig; onChange: (v: FooterConfig) => void }) {
  const a: FooterAppearance = value.appearance ?? {};
  const m: FooterResponsive = a.mobile ?? {};
  const count = Object.keys(a).length + (a.mobile ? Object.keys(m).length - 1 : 0);

  const write = (next: FooterAppearance) => {
    const cleaned = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== '')) as FooterAppearance;
    if (cleaned.mobile && !Object.keys(cleaned.mobile).length) delete cleaned.mobile;
    const { appearance: _drop, ...rest } = value;
    onChange(Object.keys(cleaned).length ? { ...rest, appearance: cleaned } : rest);
  };
  const set = (key: keyof FooterAppearance, v: string | number | undefined) => write({ ...a, [key]: v === '' || v === undefined ? undefined : v } as FooterAppearance);
  const setMobile = (key: keyof FooterResponsive, v: string | number | undefined) => {
    const next: Record<string, unknown> = { ...m };
    if (v === '' || v === undefined) delete next[key]; else next[key] = v;
    write({ ...a, mobile: next as FooterResponsive });
  };
  const field = (key: keyof FooterAppearance, label: string, options: [string, string][]) =>
    <Select key={String(key)} label={label} value={(a[key] as string) ?? ''} onChange={(v) => set(key, v)} options={options} />;

  const ink = judgeContrast(a.textColor ?? null, a.surfaceColor ?? SURFACE_HEX[a.surface ?? 'sunken']);

  return (
    <details data-footer-appearance className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Footer appearance
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {count ? `${count} control${count === 1 ? '' : 's'} set` : 'The published footer’s own look'}
        </span>
      </summary>
      <div className="space-y-5 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          How the footer looks. Its wording, its columns and links, the privacy controls, the legal links and which social profiles show
          are all edited below and are never changed by a control here.
        </p>

        <section className="space-y-3">
          <h4 className={labelClass}>Surface and colour</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field('surface', 'Footer surface', SURFACE_OPTIONS)}
            <HexField label="Footer background" value={a.surfaceColor} onChange={(v) => set('surfaceColor', v)} />
            <HexField label="Footer text" value={a.textColor} onChange={(v) => set('textColor', v)} />
            <HexField label="Accent (the brand dot, hover)" value={a.accentColor} onChange={(v) => set('accentColor', v)} />
            <HexField label="Divider and border colour" value={a.borderColor} onChange={(v) => set('borderColor', v)} />
            {field('divider', 'Rule above the footer', opts(HEADER_DIVIDERS, { none: 'None', hairline: 'Hairline', standard: 'Standard' }, 'Default (hairline)'))}
          </div>
          {a.textColor && (
            <p className={`text-[11px] ${ink.verdict === 'pass' ? 'text-emerald-700 dark:text-emerald-400' : ink.verdict === 'fail' ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`} data-contrast={ink.verdict}>
              <span className="font-bold">Footer text: {ink.verdict === 'pass' ? 'PASS' : ink.verdict === 'fail' ? 'FAIL' : ink.verdict === 'large-only' ? 'LARGE TEXT ONLY' : 'NOT MEASURABLE'}</span> — {ink.reason}
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Layout and spacing</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select label="Columns (from 1024px)" value={a.columns === undefined ? '' : String(a.columns)}
              onChange={(v) => set('columns', v ? Number(v) : undefined)}
              options={[['', 'Default (four)'], ...FOOTER_COLUMN_COUNTS.map((n): [string, string] => [String(n), `${n} columns`])]} />
            {field('gap', 'Space between columns', opts(FOOTER_GAPS, GAP_LABELS, 'Default'))}
            {field('padding', 'Vertical padding', opts(CONTAINER_PADDINGS, { none: 'None', compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Default'))}
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Typography</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field('headingSize', 'Column heading size', opts(TEXT_SIZES, SIZE_LABELS, 'Default'))}
            {field('headingWeight', 'Column heading weight', opts(TEXT_WEIGHTS, { normal: 'Regular', medium: 'Medium', semibold: 'Semibold', bold: 'Bold' }, 'Default'))}
            {field('linkSize', 'Link size', opts(TEXT_SIZES, SIZE_LABELS, 'Default'))}
            {field('linkSpacing', 'Space between links', opts(FOOTER_GAPS, GAP_LABELS, 'Default'))}
            {field('brandSize', 'Wordmark size', opts(BRAND_SIZES, { sm: 'Small', md: 'Medium', lg: 'Large' }, 'Default'))}
            {field('taglineSize', 'Description size', opts(TEXT_SIZES, SIZE_LABELS, 'Default'))}
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Social icons</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {field('socialSize', 'Icon size', opts(SOCIAL_SIZES, { sm: 'Small', md: 'Medium', lg: 'Large' }, 'Default'))}
            {field('socialStyle', 'Icon style', opts(SOCIAL_STYLES, { plain: 'Plain', outlined: 'Outlined', filled: 'Filled' }, 'Default'))}
          </div>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">Which profiles appear, and their links, stay in the Social profiles list below.</p>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Phone overrides</h4>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">Applied below 640px only.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-footer-mobile>
            <Select label="Phone columns" value={m.columns === undefined ? '' : String(m.columns)}
              onChange={(v) => setMobile('columns', v ? Number(v) : undefined)}
              options={[['', 'Same as today (one)'], ['1', '1 column'], ['2', '2 columns']]} />
            <Select label="Phone column spacing" value={m.gap ?? ''} onChange={(v) => setMobile('gap', v)} options={opts(FOOTER_GAPS, GAP_LABELS, 'Same as desktop')} />
            <Select label="Phone alignment" value={m.align ?? ''} onChange={(v) => setMobile('align', v)} options={opts(CONTAINER_ALIGNMENTS, { left: 'Left', center: 'Centred' }, 'Same as desktop')} />
          </div>
        </section>

        <div>
          <button type="button" disabled={!count} onClick={() => write({})}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            Reset footer appearance
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">Restores the published footer’s own look. The content below is left exactly as it is.</p>
        </div>
      </div>
    </details>
  );
}
