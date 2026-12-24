'use client';

/**
 * SS-DEV-03B — shared section container editor.
 *
 * One collapsed panel per homepage section, showing only the controls that
 * section type actually supports. An intro banner takes spacing alone, because
 * IntroAppearance already owns its width, alignment, padding and frame; global
 * blocks and ad placements take nothing, because they render no section
 * container of their own.
 *
 * "Reset appearance" removes the stored `container` object entirely, so a reset
 * section is indistinguishable from one that never had appearance configured.
 */

import React from 'react';
import {
  CONTAINER_ALIGNMENTS, CONTAINER_BORDERS, CONTAINER_PADDINGS, CONTAINER_RADII,
  CONTAINER_SHADOWS, CONTAINER_SPACES, CONTAINER_WIDTHS, INTRO_CONTAINER_FIELDS, NO_CONTAINER_TYPES,
  type HomeSection, type SectionContainer,
} from '../../../lib/siteExperience/types';
import { containerFieldsFor as sharedContainerFields } from '../../../lib/siteExperience/applicability';
import { Select } from './fields';

type Field = keyof SectionContainer;

/**
 * Which container controls this panel offers. SS-DEV-03F: taken from the one
 * shared applicability table rather than a copy of it, minus `background`,
 * which has its own group in the design editor.
 */
export function containerFieldsFor(type: HomeSection['type']): Field[] {
  return sharedContainerFields(type).filter((f) => f !== 'background');
}

/** '' is the stored-nothing choice for every control: it deletes the key. */
const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, inherit: string): ['' | T, string][] =>
  [['', inherit], ...values.map((v): ['' | T, string] => [v, labels[v]])];

const SPACE_LABELS = { none: 'None', tight: 'Tight', normal: 'Normal', loose: 'Loose' } as const;
const WIDTH_OPTIONS = opts(CONTAINER_WIDTHS, { contained: 'Site column', wide: 'Wide (to the page edges)', full: 'Full width (edge to edge)' }, 'Default (site column)');
const ALIGN_OPTIONS = opts(CONTAINER_ALIGNMENTS, { left: 'Left', center: 'Centred' }, 'Default (left)');
const ABOVE_OPTIONS = opts(CONTAINER_SPACES, SPACE_LABELS, 'Default page spacing');
const BELOW_OPTIONS = opts(CONTAINER_SPACES, SPACE_LABELS, 'Default page spacing');
const PADDING_OPTIONS = opts(CONTAINER_PADDINGS, { none: 'None', compact: 'Compact', normal: 'Normal', spacious: 'Spacious' }, 'Default');
const BORDER_OPTIONS = opts(CONTAINER_BORDERS, { none: 'None', hairline: 'Hairline', standard: 'Standard' }, 'Default');
const RADIUS_OPTIONS = opts(CONTAINER_RADII, { none: 'Square', md: 'Slightly rounded', lg: 'Rounded', xl: 'Very rounded' }, 'Default');
const SHADOW_OPTIONS = opts(CONTAINER_SHADOWS, { none: 'None', sm: 'Soft', md: 'Raised' }, 'Default');

export function SectionAppearanceEditor({ section, onChange }: { section: HomeSection; onChange: (s: HomeSection) => void }) {
  const fields = containerFieldsFor(section.type);
  if (!fields.length) return null;
  const c: SectionContainer = ('container' in section && section.container) || {};
  const configured = Object.keys(c).length;

  /** Sets one control, or clears it when '' is chosen. An empty object is removed outright. */
  const set = (key: Field, value: string) => {
    const next: SectionContainer = { ...c };
    if (value) (next as Record<string, string>)[key] = value;
    else delete next[key];
    const { container: _drop, ...rest } = section as HomeSection & { container?: SectionContainer };
    onChange((Object.keys(next).length ? { ...rest, container: next } : rest) as HomeSection);
  };
  const reset = () => {
    const { container: _drop, ...rest } = section as HomeSection & { container?: SectionContainer };
    onChange(rest as HomeSection);
  };
  const show = (key: Field) => fields.includes(key);
  const field = (key: Field, label: string, options: ['' | string, string][]) =>
    show(key)
      ? <Select key={key} label={label} value={(c[key] as string) ?? ''} onChange={(v) => set(key, v)} options={options as [string, string][]} />
      : null;

  return (
    <details data-section-appearance={section.type} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Appearance
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {configured ? `${configured} control${configured === 1 ? '' : 's'} set` : 'Using the site default'}
        </span>
      </summary>
      <div className="space-y-4 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          {section.type === 'intro'
            ? 'Spacing around the banner. The banner’s own size, crop and style are set under “Background image & banner style”.'
            : 'How the box around this section looks. Every control left on its default keeps the section exactly as it is today.'}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {field('width', 'Section width', WIDTH_OPTIONS)}
          {field('align', 'Content alignment', ALIGN_OPTIONS)}
          {field('spaceAbove', 'Space above', ABOVE_OPTIONS)}
          {field('spaceBelow', 'Space below', BELOW_OPTIONS)}
          {field('padding', 'Inner padding', PADDING_OPTIONS)}
          {field('border', 'Border', BORDER_OPTIONS)}
          {field('radius', 'Corner radius', RADIUS_OPTIONS)}
          {field('shadow', 'Shadow', SHADOW_OPTIONS)}
        </div>
        {show('spaceAbove') && show('spaceBelow') && (
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            <strong>How the gap between two sections is decided:</strong> it is the <em>larger</em> of the section above’s “space below” and
            this section’s “space above” — the two never add up. So setting one side to “None” does not close the gap on its own; the other
            side still applies its own value, or the default page spacing. To genuinely close a gap, set “None” on both sides of it.
            Each control replaces the default page spacing on its own edge and nothing else, so a section between two others can be tightened
            above without affecting the one below.
          </p>
        )}
        <div>
          <button type="button" onClick={reset} disabled={!configured}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            Reset appearance
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">Removes every appearance setting and restores this section’s original look.</p>
        </div>
      </div>
    </details>
  );
}
