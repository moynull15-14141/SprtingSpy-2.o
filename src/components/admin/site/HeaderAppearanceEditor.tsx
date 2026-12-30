'use client';

/**
 * SS-DEV-04X-P02 §5 — the header and navigation appearance panel.
 *
 * Collapsed groups over the existing Signature Editorial masthead: surface and
 * colours, masthead size, navigation typography, states, divider, dropdown
 * panels, phone overrides and the announcement bar. Every control writes one
 * optional field, and choosing the inherit entry deletes it — so "reset" is a
 * true reset and a header with nothing set is byte-identical to one saved
 * before these controls existed.
 *
 * There is no header builder here: nothing can add, move or remove a zone, a
 * link, the search control, the account controls, the theme switch or the
 * mobile menu.
 */

import React from 'react';
import {
  BRAND_SIZES, DROPDOWN_SURFACES, HEADER_DIVIDERS, HEADER_HEIGHTS, HEADER_PADDINGS, HEADER_SURFACES,
  NAV_ACTIVE_STYLES, NAV_CASES, NAV_HOVER_STYLES, NAV_SIZES, NAV_SPACINGS, TEXT_WEIGHTS,
  type HeaderAppearance, type HeaderResponsive, type NavigationConfig,
} from '../../../lib/siteExperience/types';
import { judgeContrast } from '../../../lib/siteExperience/contrast';
import { HexField, Select, labelClass } from './fields';

const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, inherit: string): [string, string][] =>
  [['', inherit], ...values.map((v): [string, string] => [v, labels[v]])];

const SURFACE_OPTIONS = opts(HEADER_SURFACES, {
  surface: 'White panel', subtle: 'Subtle tint', inverse: 'Inverted (dark in both themes)', accent: 'Accent tint',
}, 'Default (the editorial masthead)');
const HEIGHT_OPTIONS = opts(HEADER_HEIGHTS, { compact: 'Compact', normal: 'Normal', tall: 'Tall' }, 'Default');
const PADDING_OPTIONS = opts(HEADER_PADDINGS, { compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Default');
const BRAND_OPTIONS = opts(BRAND_SIZES, { sm: 'Small', md: 'Medium', lg: 'Large' }, 'Default');
const NAV_SIZE_OPTIONS = opts(NAV_SIZES, { xs: 'Extra small', sm: 'Small', md: 'Medium' }, 'Default');
const NAV_SPACING_OPTIONS = opts(NAV_SPACINGS, { tight: 'Tight', normal: 'Normal', loose: 'Loose' }, 'Default');
const NAV_WEIGHT_OPTIONS = opts(TEXT_WEIGHTS, { normal: 'Regular', medium: 'Medium', semibold: 'Semibold', bold: 'Bold' }, 'Default');
const NAV_CASE_OPTIONS = opts(NAV_CASES, { upper: 'UPPERCASE', normal: 'As written' }, 'Default (uppercase)');
const ACTIVE_OPTIONS = opts(NAV_ACTIVE_STYLES, { color: 'Accent colour', bold: 'Bolder weight', underline: 'Accent underline' }, 'Default (accent and bold)');
const HOVER_OPTIONS = opts(NAV_HOVER_STYLES, { color: 'Accent colour', underline: 'Underline' }, 'Default (stronger ink)');
const DIVIDER_OPTIONS = opts(HEADER_DIVIDERS, { none: 'None', hairline: 'Hairline', standard: 'Standard' }, 'Default (hairline)');
const DROPDOWN_OPTIONS = opts(DROPDOWN_SURFACES, { raised: 'Raised panel', sunken: 'Sunken panel', inverse: 'Inverted (dark)' }, 'Default');

/** The surface a custom foreground is judged against, when one is known. */
const SURFACE_HEX: Record<string, string> = { surface: '#ffffff', subtle: '#fafaf9', accent: '#fffbeb', inverse: '#1c1917' };

export function HeaderAppearanceEditor({ value, onChange }: { value: NavigationConfig; onChange: (v: NavigationConfig) => void }) {
  const a: HeaderAppearance = value.appearance ?? {};
  const m: HeaderResponsive = a.mobile ?? {};
  const count = Object.keys(a).length + (a.mobile ? Object.keys(m).length - 1 : 0);

  const write = (next: HeaderAppearance) => {
    const cleaned = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== '')) as HeaderAppearance;
    if (cleaned.mobile && !Object.keys(cleaned.mobile).length) delete cleaned.mobile;
    const { appearance: _drop, ...rest } = value;
    onChange(Object.keys(cleaned).length ? { ...rest, appearance: cleaned } : rest);
  };
  const set = (key: keyof HeaderAppearance, v: string | undefined) => write({ ...a, [key]: v || undefined });
  const setMobile = (key: keyof HeaderResponsive, v: string | undefined) => {
    const next: HeaderResponsive = { ...m };
    if (v) (next as Record<string, string>)[key] = v; else delete next[key];
    write({ ...a, mobile: next });
  };
  const field = (key: keyof HeaderAppearance, label: string, options: [string, string][]) =>
    <Select key={String(key)} label={label} value={(a[key] as string) ?? ''} onChange={(v) => set(key, v)} options={options} />;

  const surfaceHex = a.surfaceColor ?? (a.surface ? SURFACE_HEX[a.surface] : '#ffffff');
  const ink = judgeContrast(a.textColor ?? null, surfaceHex);

  return (
    <details data-header-appearance className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Header appearance
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {count ? `${count} control${count === 1 ? '' : 's'} set` : 'The Signature Editorial masthead'}
        </span>
      </summary>
      <div className="space-y-5 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          How the masthead looks. The zones, the links, search, the account controls, the theme switch and the mobile menu are
          structure — nothing here can add, move or remove one, and keyboard access is unaffected.
        </p>

        <section className="space-y-3">
          <h4 className={labelClass}>Surface and colour</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field('surface', 'Masthead surface', SURFACE_OPTIONS)}
            <HexField label="Masthead background" value={a.surfaceColor} onChange={(v) => set('surfaceColor', v)} />
            <HexField label="Masthead text" value={a.textColor} onChange={(v) => set('textColor', v)} />
            <HexField label="Accent (active links, the brand dot)" value={a.accentColor} onChange={(v) => set('accentColor', v)} />
            <HexField label="Divider and border colour" value={a.borderColor} onChange={(v) => set('borderColor', v)} />
            {field('divider', 'Divider under the masthead', DIVIDER_OPTIONS)}
          </div>
          {a.textColor && (
            <p className={`text-[11px] ${ink.verdict === 'pass' ? 'text-emerald-700 dark:text-emerald-400' : ink.verdict === 'fail' ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`} data-contrast={ink.verdict}>
              <span className="font-bold">Masthead text: {ink.verdict === 'pass' ? 'PASS' : ink.verdict === 'fail' ? 'FAIL' : ink.verdict === 'large-only' ? 'LARGE TEXT ONLY' : 'NOT MEASURABLE'}</span> — {ink.reason}
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Masthead size</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {field('height', 'Masthead height', HEIGHT_OPTIONS)}
            {field('padding', 'Side padding', PADDING_OPTIONS)}
            {field('brandSize', 'Wordmark size', BRAND_OPTIONS)}
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Navigation</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {field('navSize', 'Link size', NAV_SIZE_OPTIONS)}
            {field('navSpacing', 'Space between links', NAV_SPACING_OPTIONS)}
            {field('navWeight', 'Link weight', NAV_WEIGHT_OPTIONS)}
            {field('navCase', 'Link capitalisation', NAV_CASE_OPTIONS)}
            {field('activeStyle', 'Current page', ACTIVE_OPTIONS)}
            {field('hoverStyle', 'Hover and focus', HOVER_OPTIONS)}
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Dropdown panels</h4>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">The Sports menu and the account menu.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {field('dropdownSurface', 'Panel surface', DROPDOWN_OPTIONS)}
            <HexField label="Panel background" value={a.dropdownSurfaceColor} onChange={(v) => set('dropdownSurfaceColor', v)} />
            <HexField label="Panel text" value={a.dropdownTextColor} onChange={(v) => set('dropdownTextColor', v)} />
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Announcement bar</h4>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Colour only. Which announcements appear, their order and the two-item cap are set under Announcements.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <HexField label="Bar background" value={a.announcementSurfaceColor} onChange={(v) => set('announcementSurfaceColor', v)} />
            <HexField label="Bar text" value={a.announcementTextColor} onChange={(v) => set('announcementTextColor', v)} />
          </div>
        </section>

        <section className="space-y-3">
          <h4 className={labelClass}>Phone overrides</h4>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Applied below 768px only. Left on “Same as desktop”, a phone keeps whatever the controls above set.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-header-mobile>
            <Select label="Phone masthead height" value={m.height ?? ''} onChange={(v) => setMobile('height', v)} options={opts(HEADER_HEIGHTS, { compact: 'Compact', normal: 'Normal', tall: 'Tall' }, 'Same as desktop')} />
            <Select label="Phone side padding" value={m.padding ?? ''} onChange={(v) => setMobile('padding', v)} options={opts(HEADER_PADDINGS, { compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Same as desktop')} />
            <Select label="Phone wordmark size" value={m.brandSize ?? ''} onChange={(v) => setMobile('brandSize', v)} options={opts(BRAND_SIZES, { sm: 'Small', md: 'Medium', lg: 'Large' }, 'Same as desktop')} />
            <Select label="Phone menu text size" value={m.navSize ?? ''} onChange={(v) => setMobile('navSize', v)} options={opts(NAV_SIZES, { xs: 'Extra small', sm: 'Small', md: 'Medium' }, 'Same as desktop')} />
            <Select label="Phone menu spacing" value={m.navSpacing ?? ''} onChange={(v) => setMobile('navSpacing', v)} options={opts(NAV_SPACINGS, { tight: 'Tight', normal: 'Normal', loose: 'Loose' }, 'Same as desktop')} />
          </div>
        </section>

        <div>
          <button type="button" disabled={!count} onClick={() => write({})}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            Reset header appearance
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
            Restores the Signature Editorial masthead. The navigation links themselves are left exactly as they are.
          </p>
        </div>
      </div>
    </details>
  );
}
