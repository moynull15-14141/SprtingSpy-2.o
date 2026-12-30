'use client';

/**
 * SS-DEV-03C — shared section header editor.
 *
 * A collapsed "Heading & header" panel beside the Appearance panel, showing
 * only the controls a section type supports: a featured section shows a label
 * rather than a heading, so heading size and family are not offered; an
 * article section keeps "View all" under its own Content group and gains the
 * two lead-grid sidebar fields instead.
 *
 * "Reset heading & header" removes the stored `header` object entirely, so a
 * reset section is indistinguishable from one that never had any.
 */

import React from 'react';
import {
  ARTICLES_HEADER_FIELDS, EVENT_HEADER_FIELDS, FEATURED_HEADER_FIELDS, HEADER_ACCENT_ROLES,
  HEADER_ALIGNMENTS, HEADER_FONTS, HEADER_LAYOUTS, HEADER_SIZES, HEADER_TEXT_ROLES, NO_HEADER_TYPES,
  TEXT_COLOR_ROLES, TEXT_WEIGHTS, LINE_HEIGHTS, TEXT_MEASURES,
  type CtaLink, type HomeSection, type SectionHeaderConfig,
} from '../../../lib/siteExperience/types';
import { headerFieldsFor as sharedHeaderFields } from '../../../lib/siteExperience/applicability';
import { DEFAULT_ARCHIVE_LABEL, DEFAULT_SIDEBAR_HEADING, DEFAULT_DESCRIPTION, DEFAULT_VIEW_ALL } from '../../../lib/siteExperience/header';
import { HexField, LinkFields, Select, Text, Toggle, labelClass } from './fields';

type Field = keyof SectionHeaderConfig;

/** Which header controls a section type supports: the one shared table (SS-DEV-03F). */
export const headerFieldsFor = (type: HomeSection['type']): Field[] => [...sharedHeaderFields(type)];

const opts = <T extends string>(values: readonly T[], labels: Record<T, string>, inherit: string): [string, string][] =>
  [['', inherit], ...values.map((v): [string, string] => [v, labels[v]])];

const LAYOUT_OPTIONS = opts(HEADER_LAYOUTS, { classic: 'Classic', accent: 'Accent rule', centered: 'Centred', minimal: 'Minimal' }, 'Default (classic)');
const SIZE_OPTIONS = opts(HEADER_SIZES, { sm: 'Small', md: 'Medium', lg: 'Large' }, 'Default');
const FONT_OPTIONS = opts(HEADER_FONTS, { serif: 'Serif (Newsreader)', sans: 'Sans (Plus Jakarta Sans)', display: 'Display (Cinzel)' }, 'Default (serif)');
const ALIGN_OPTIONS = opts(HEADER_ALIGNMENTS, { inherit: 'Follow the section', left: 'Left', center: 'Centred', right: 'Right' }, 'Default (follow the section)');
const TEXT_ROLE_OPTIONS = opts(HEADER_TEXT_ROLES, { default: 'Default', muted: 'Muted', strong: 'Strong' }, 'Default');
/*
 * SS-DEV-04X-P01 — one colour role per element, where there used to be a single
 * `accentRole` colouring the eyebrow and the link together. `auto` resolves
 * from the surface the element sits on, and is the readable default: it is why
 * an unconfigured heading on a dark band no longer needs an editor at all.
 */
const COLOR_ROLE_OPTIONS = opts(TEXT_COLOR_ROLES, {
  auto: 'Automatic (follows the surface)', default: 'Default ink', muted: 'Muted', strong: 'Strong',
  accent: 'Accent', 'on-dark': 'Light, for a dark surface', 'on-light': 'Dark, for a light surface',
}, 'Automatic (follows the surface)');
const WEIGHT_OPTIONS = opts(TEXT_WEIGHTS, { normal: 'Regular', medium: 'Medium', semibold: 'Semibold', bold: 'Bold' }, 'Default');
const LINE_HEIGHT_OPTIONS = opts(LINE_HEIGHTS, { tight: 'Tight', snug: 'Snug', normal: 'Normal', relaxed: 'Relaxed' }, 'Default');
const MEASURE_OPTIONS = opts(TEXT_MEASURES, { narrow: 'Narrow (42 characters)', normal: 'Normal (60)', wide: 'Wide (78)', full: 'Full width' }, 'Default');
const ACCENT_ROLE_OPTIONS = opts(HEADER_ACCENT_ROLES, { amber: 'Amber', neutral: 'Neutral' }, 'Default (amber)');

/** A tri-state control: inherit the built-in value, hide it, or set your own. */
function ViewAllFields({ type, value, present, onChange }: { type: HomeSection['type']; value: CtaLink | null | undefined; present: boolean; onChange: (v: { set: boolean; link: CtaLink | null }) => void }) {
  const builtIn = DEFAULT_VIEW_ALL[type];
  const state = !present ? 'default' : value ? 'custom' : 'hidden';
  return (
    <div className="space-y-2">
      <Select
        label="'View all' link"
        value={state}
        onChange={(next) => onChange(next === 'default' ? { set: false, link: null } : next === 'hidden' ? { set: true, link: null } : { set: true, link: value ?? builtIn ?? { label: 'View all', href: '/' } })}
        options={[
          ['default', builtIn ? `Default (${builtIn.label})` : 'Default (no link)'],
          ['hidden', 'Hidden'],
          ['custom', 'Custom link'],
        ]}
      />
      {state === 'custom' && <LinkFields label="Link" value={value ?? null} onChange={(link) => onChange({ set: true, link })} />}
    </div>
  );
}

export function SectionHeaderEditor({ section, onChange }: { section: HomeSection; onChange: (s: HomeSection) => void }) {
  const fields = headerFieldsFor(section.type);
  if (!fields.length) return null;
  const h: SectionHeaderConfig = ('header' in section && section.header) || {};
  const configured = Object.keys(h).length;
  const show = (key: Field) => fields.includes(key);

  const apply = (next: SectionHeaderConfig) => {
    const { header: _drop, ...rest } = section as HomeSection & { header?: SectionHeaderConfig };
    onChange((Object.keys(next).length ? { ...rest, header: next } : rest) as HomeSection);
  };
  /** Sets one control, or clears it when the default is chosen. */
  const set = (key: Field, value: unknown) => {
    const next: SectionHeaderConfig = { ...h };
    if (value === undefined) delete next[key];
    else (next as Record<string, unknown>)[key] = value;
    apply(next);
  };
  const reset = () => apply({});

  /** SS-DEV-04X-P01: a validated hex override, shown only where the type accepts it. */
  const hexField = (key: Field, label: string) =>
    show(key)
      ? <HexField key={key} label={label} value={(h[key] as string) ?? undefined} onChange={(v) => set(key, v)} />
      : null;
  const enumField = (key: Field, label: string, options: [string, string][]) =>
    show(key)
      ? <Select key={key} label={label} value={(h[key] as string) ?? ''} onChange={(v) => set(key, v || undefined)} options={options} />
      : null;

  return (
    <details data-section-header={section.type} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Heading &amp; header
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {configured ? `${configured} control${configured === 1 ? '' : 's'} set` : 'Using the section default'}
        </span>
      </summary>
      <div className="space-y-4 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          The eyebrow, heading, description and links above this section&rsquo;s content. Anything left on its default keeps the section exactly as it is today.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {enumField('layout', 'Header layout', LAYOUT_OPTIONS)}
          {enumField('size', 'Heading size', SIZE_OPTIONS)}
          {enumField('font', 'Heading font', FONT_OPTIONS)}
          {enumField('align', 'Header alignment', ALIGN_OPTIONS)}
          {enumField('textRole', 'Heading colour role', TEXT_ROLE_OPTIONS)}
          {enumField('accentRole', 'Accent colour role', ACCENT_ROLE_OPTIONS)}
        </div>
        {/* SS-DEV-04X-P01: independent roles and typography for the four text
            elements. Every one defaults to automatic, so the block below is
            additive — leaving it alone keeps the header exactly as it is. */}
        <div className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-800" data-header-advanced="colors">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">Text colours and typography</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {enumField('headingColor', 'Heading colour', COLOR_ROLE_OPTIONS)}
            {enumField('eyebrowColor', 'Eyebrow colour', COLOR_ROLE_OPTIONS)}
            {enumField('descriptionColor', 'Description colour', COLOR_ROLE_OPTIONS)}
            {enumField('linkColor', 'Link colour', COLOR_ROLE_OPTIONS)}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {enumField('weight', 'Heading weight', WEIGHT_OPTIONS)}
            {enumField('lineHeight', 'Line height', LINE_HEIGHT_OPTIONS)}
            {enumField('measure', 'Text measure', MEASURE_OPTIONS)}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {hexField('headingHex', 'Exact heading colour')}
            {hexField('eyebrowHex', 'Exact eyebrow colour')}
            {hexField('descriptionHex', 'Exact description colour')}
            {hexField('linkHex', 'Exact link colour')}
          </div>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            On <strong>Automatic</strong> each element takes its colour from the surface behind it, in both light and dark themes — which is why a heading on a dark band is readable without being set here. An exact colour overrides the role beside it and is used in both themes, so check the preview in each.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {show('showEyebrow') && (
            <div>
              <span className={labelClass}>Eyebrow</span>
              <div className="mt-1"><Toggle label={h.showEyebrow === false ? 'Hidden' : 'Shown'} checked={h.showEyebrow !== false} onChange={(v) => set('showEyebrow', v ? undefined : false)} /></div>
            </div>
          )}
          {show('divider') && (
            <div>
              <span className={labelClass}>Divider line</span>
              <div className="mt-1"><Toggle label={h.divider === false ? 'Hidden' : h.divider === true ? 'Shown' : 'Default'} checked={h.divider !== false} onChange={(v) => set('divider', v ? undefined : false)} /></div>
            </div>
          )}
        </div>
        {show('description') && (
          <Text
            label={`Description${DEFAULT_DESCRIPTION[section.type] ? ' (clear to hide)' : ' (optional)'}`}
            value={h.description ?? DEFAULT_DESCRIPTION[section.type] ?? ''}
            max={200}
            multiline
            onChange={(description) => set('description', description === (DEFAULT_DESCRIPTION[section.type] ?? '') && !Object.hasOwn(h, 'description') ? undefined : description)}
          />
        )}
        {show('viewAll') && (
          <ViewAllFields
            type={section.type}
            value={h.viewAll}
            present={Object.hasOwn(h, 'viewAll')}
            onChange={({ set: isSet, link }) => {
              const next: SectionHeaderConfig = { ...h };
              if (isSet) next.viewAll = link; else delete next.viewAll;
              apply(next);
            }}
          />
        )}
        {show('sidebarHeading') && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Text label="Sidebar heading (lead-story layout)" value={h.sidebarHeading ?? DEFAULT_SIDEBAR_HEADING} max={80}
              onChange={(v) => set('sidebarHeading', v === DEFAULT_SIDEBAR_HEADING && !Object.hasOwn(h, 'sidebarHeading') ? undefined : v)} />
            <div className="space-y-2">
              <Select label="Archive button (lead-story layout)"
                value={!Object.hasOwn(h, 'archiveCta') ? 'default' : h.archiveCta ? 'custom' : 'hidden'}
                onChange={(next) => {
                  const copy: SectionHeaderConfig = { ...h };
                  if (next === 'default') delete copy.archiveCta;
                  else if (next === 'hidden') copy.archiveCta = null;
                  else copy.archiveCta = h.archiveCta ?? { label: DEFAULT_ARCHIVE_LABEL, href: ('moreLink' in section && section.moreLink?.href) || '/latest/' };
                  apply(copy);
                }}
                options={[['default', `Default (${DEFAULT_ARCHIVE_LABEL})`], ['hidden', 'Hidden'], ['custom', 'Custom link']]} />
              {h.archiveCta && <LinkFields label="Archive link" value={h.archiveCta} onChange={(archiveCta) => set('archiveCta', archiveCta)} />}
            </div>
          </div>
        )}
        <div>
          <button type="button" onClick={reset} disabled={!configured}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            Reset heading &amp; header
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">Removes every heading and header setting and restores this section&rsquo;s original labels and links.</p>
        </div>
      </div>
    </details>
  );
}
