/**
 * Section appearance presets (SS-DEV-03F).
 *
 * A preset is an EDITOR ACTION, not stored configuration. Applying one writes
 * concrete values into the existing `container`, `header`, `cards`, `grid` and
 * `mobile` groups and stores nothing else; resetting clears those groups. This
 * is deliberate and is the whole design:
 *
 *   - One authoritative source per capability. A stored `preset` field beside
 *     the groups it sets would be a second source, and the first individual
 *     override after applying it would make the two disagree.
 *   - Overrides need no machinery. After a preset is applied the section is an
 *     ordinary configured section, so every existing control edits it.
 *   - No migration, no validator change, no renderer change. A preset can only
 *     produce values the validator already accepts.
 *   - Legacy documents stay byte-identical: a document nobody applied a preset
 *     to carries no new key.
 *
 * `appliedPreset` reads the groups back and reports which preset they match,
 * so the CMS can still show what is applied without storing it.
 *
 * Presets touch APPEARANCE only. They never write a title, eyebrow,
 * description, view-all link, sidebar heading, archive link, article source,
 * entity selection, item count, layout or block reference — asserted by
 * `verify-section-presets.ts` for every preset and every section type.
 *
 * IntroAppearance and its own ten banner styles are untouched: an intro banner
 * takes only the spacing a preset sets on its container, and its `appearance`
 * object is never read or written here.
 */

import {
  type HomeSection, type HomeSectionType, type SectionCards, type SectionContainer,
  type SectionGrid, type SectionHeaderConfig, type SectionMobile,
} from './types';
import { cardFieldsFor, cardVariantsFor, containerFieldsFor, gridFieldsFor, headerFieldsFor, layoutRejects, mobileFieldsFor } from './applicability';

/** The appearance groups a preset may write. */
export interface PresetAppearance {
  container?: SectionContainer;
  header?: PresetHeader;
  cards?: SectionCards;
  grid?: SectionGrid;
  mobile?: SectionMobile;
}

/**
 * Header fields a preset may set: the styling ones only. `description`,
 * `viewAll`, `sidebarHeading` and `archiveCta` are editorial copy and links,
 * and a preset must never overwrite them.
 */
export const PRESET_HEADER_FIELDS = ['layout', 'size', 'font', 'align', 'showEyebrow', 'divider', 'textRole', 'accentRole'] as const;
export type PresetHeader = Pick<SectionHeaderConfig, (typeof PRESET_HEADER_FIELDS)[number]>;

/** Editorial fields a preset must never touch, for the guard and its test. */
export const EDITORIAL_FIELDS = ['id', 'type', 'enabled', 'eyebrow', 'title', 'text', 'label', 'layout', 'count',
  // SS-DEV-04E: a block section's `presentation` is the placement's own
  // editorial decision, not an appearance group, so a preset never writes it.
  'source', 'selection', 'moreLink', 'primaryCta', 'secondaryCta', 'appearance', 'blockId', 'presentation', 'slot'] as const;

export const APPEARANCE_GROUPS = ['container', 'header', 'cards', 'grid', 'mobile'] as const;
export type AppearanceGroup = (typeof APPEARANCE_GROUPS)[number];

export interface SectionPreset {
  id: string;
  name: string;
  /** One line, shown in the CMS, describing what it does — not what it looks like. */
  description: string;
  appearance: PresetAppearance;
}

/**
 * The presets. Every value is one the validator already accepts, and no preset
 * selects a background image: media is chosen per section, never by a preset.
 *
 * `default` is the reset. It carries no appearance at all, so applying it
 * removes every group and returns the section to the rendering it had before
 * any 03B–03D configuration existed.
 */
export const SECTION_PRESETS: readonly SectionPreset[] = [
  {
    id: 'default',
    name: 'Default / Original',
    description: 'Clears every appearance group and returns the section to the original site styling.',
    appearance: {},
  },
  {
    id: 'editorial-clean',
    name: 'Editorial Clean',
    description: 'Plain column, serif heading with a rule under it, generous card metadata.',
    appearance: {
      container: { width: 'contained', padding: 'none', border: 'none', radius: 'none', shadow: 'none' },
      header: { layout: 'classic', size: 'md', font: 'serif', align: 'inherit', divider: true, textRole: 'default' },
      cards: { showImage: true, showExcerpt: true, showDescription: true, showTagline: true, showDates: true },
      grid: { gap: 'normal' },
    },
  },
  {
    id: 'premium-panel',
    name: 'Premium Panel',
    description: 'Raised panel on a soft surface, large display heading, roomy cards.',
    appearance: {
      container: { background: { kind: 'subtle', gradient: 'fade' }, width: 'contained', padding: 'spacious', border: 'hairline', radius: 'xl', shadow: 'md' },
      header: { layout: 'accent', size: 'lg', font: 'display', align: 'inherit', divider: false, accentRole: 'amber', textRole: 'default' },
      cards: { variant: 'standard', aspect: '16-9', showImage: true },
      grid: { columns: 3, gap: 'loose' },
      mobile: { padding: 'compact', columns: 1 },
    },
  },
  {
    id: 'accent-section',
    name: 'Accent Section',
    description: 'Warm accent surface with an amber rule, to break up a long page.',
    appearance: {
      container: { background: { kind: 'accent' }, width: 'contained', padding: 'normal', border: 'none', radius: 'lg', shadow: 'sm' },
      header: { layout: 'accent', size: 'md', font: 'serif', align: 'inherit', divider: true, accentRole: 'amber', textRole: 'strong' },
      grid: { gap: 'normal' },
      mobile: { padding: 'compact' },
    },
  },
  {
    id: 'dark-feature',
    name: 'Dark Feature',
    description: 'Inverted surface, centred heading — a full-width feature band.',
    appearance: {
      container: { background: { kind: 'inverse', gradient: 'cool' }, width: 'wide', align: 'center', padding: 'spacious', border: 'none', radius: 'lg', shadow: 'md' },
      header: { layout: 'centered', size: 'lg', font: 'display', align: 'center', divider: false, textRole: 'strong' },
      cards: { variant: 'standard', aspect: '16-9' },
      grid: { columns: 3, gap: 'normal' },
      mobile: { columns: 1, padding: 'compact', align: 'center' },
    },
  },
  {
    id: 'compact-news',
    name: 'Compact News',
    description: 'Tight rows, small heading, minimal metadata — fits more above the fold.',
    appearance: {
      container: { width: 'contained', padding: 'compact', spaceAbove: 'tight', spaceBelow: 'tight', border: 'none', radius: 'none', shadow: 'none' },
      header: { layout: 'minimal', size: 'sm', font: 'sans', align: 'inherit', showEyebrow: false, divider: false, textRole: 'muted' },
      cards: { variant: 'compact', aspect: 'square', showExcerpt: false, showAuthor: false, showReadingTime: false, showDescription: false, showTagline: false, showPurse: false },
      grid: { columns: 4, gap: 'tight' },
      mobile: { columns: 2, gap: 'tight', padding: 'compact' },
    },
  },
];

export const presetById = (id: string) => SECTION_PRESETS.find((p) => p.id === id) ?? null;

/** A section's item layout, where it has one. */
const layoutOf = (section: HomeSection) => 'layout' in section ? section.layout as string | undefined : undefined;

/** Keep only the keys `allowed` lists and `rejected` does not. Returns undefined when nothing survives. */
function narrow<T extends object>(value: T | undefined, allowed: readonly string[], rejected: readonly string[] = []): T | undefined {
  if (!value) return undefined;
  const out = Object.fromEntries(Object.entries(value).filter(([k]) => allowed.includes(k) && !rejected.includes(k)));
  return Object.keys(out).length ? out as T : undefined;
}

/**
 * What a preset would write to this section: its appearance narrowed to the
 * fields this section's TYPE and LAYOUT accept. The validator would reject
 * anything else, so a preset adapts rather than failing — and an editor is
 * never shown a preset whose whole effect has been narrowed away.
 */
export function presetFor(section: HomeSection, preset: SectionPreset): PresetAppearance {
  const type: HomeSectionType = section.type;
  const no = layoutRejects(layoutOf(section));
  const a = preset.appearance;
  /*
   * SS-DEV-04E: `cards.variant` is accepted by two section families with two
   * different vocabularies — an article shape (`lead`, `standard`, `compact`)
   * and an event dress (`classic`, `overlay`). Narrowing by field name alone
   * would hand an article shape to an event card and produce a document the
   * validator refuses, so a value this type cannot accept is narrowed away
   * exactly like an unsupported field.
   */
  const narrowedCards = narrow(a.cards, cardFieldsFor(type) as readonly string[], no.cards);
  const cards = narrowedCards && Object.hasOwn(narrowedCards, 'variant')
    && !cardVariantsFor(type).includes(String((narrowedCards as Record<string, unknown>).variant))
    ? (() => { const { variant: _drop, ...rest } = narrowedCards as Record<string, unknown>; return Object.keys(rest).length ? rest as typeof narrowedCards : undefined; })()
    : narrowedCards;
  return {
    ...(narrow(a.container, containerFieldsFor(type)) ? { container: narrow(a.container, containerFieldsFor(type))! } : {}),
    ...(narrow(a.header, headerFieldsFor(type) as readonly string[]) ? { header: narrow(a.header, headerFieldsFor(type) as readonly string[])! } : {}),
    ...(cards ? { cards } : {}),
    ...(narrow(a.grid, gridFieldsFor(type) as readonly string[], no.grid) ? { grid: narrow(a.grid, gridFieldsFor(type) as readonly string[], no.grid)! } : {}),
    ...(narrow(a.mobile, mobileFieldsFor(type) as readonly string[], no.mobile) ? { mobile: narrow(a.mobile, mobileFieldsFor(type) as readonly string[], no.mobile)! } : {}),
  };
}

/** The presets worth offering for this section: the reset, plus any that still set something. */
export const presetsFor = (section: HomeSection): readonly SectionPreset[] =>
  SECTION_PRESETS.filter((p) => p.id === 'default' || Object.keys(presetFor(section, p)).length > 0);

/**
 * Apply a preset. Every appearance group is REPLACED by what the preset sets
 * and removed where it sets nothing, so applying two presets in a row leaves no
 * residue of the first. Editorial configuration is carried over untouched —
 * including `header.description`, `viewAll`, `sidebarHeading` and `archiveCta`,
 * which live in the header group a preset otherwise rewrites.
 */
export function applyPreset<T extends HomeSection>(section: T, presetId: string): T {
  const preset = presetById(presetId);
  if (!preset) return section;
  const applied = presetFor(section, preset);
  const kept = keptHeaderCopy(section);
  const header = applied.header || Object.keys(kept).length ? { ...applied.header, ...kept } : undefined;
  const out = { ...section } as Record<string, unknown>;
  for (const group of APPEARANCE_GROUPS) delete out[group];
  for (const [group, value] of Object.entries({ ...applied, header })) {
    if (value && Object.keys(value).length) out[group] = value;
  }
  return out as T;
}

/** Remove every appearance group. Content and editorial copy are untouched. */
export function clearAppearance<T extends HomeSection>(section: T): T {
  const out = { ...section } as Record<string, unknown>;
  for (const group of APPEARANCE_GROUPS) delete out[group];
  const kept = keptHeaderCopy(section);
  if (Object.keys(kept).length) out.header = kept;
  return out as T;
}

/** The editorial parts of a header, which survive both apply and reset. */
function keptHeaderCopy(section: HomeSection): Partial<SectionHeaderConfig> {
  const header = 'header' in section ? section.header : undefined;
  if (!header) return {};
  const out: Partial<SectionHeaderConfig> = {};
  for (const k of ['description', 'viewAll', 'sidebarHeading', 'archiveCta'] as const) {
    if (Object.hasOwn(header, k)) (out as Record<string, unknown>)[k] = header[k];
  }
  return out;
}

/**
 * Which preset this section's appearance currently matches, or null when it
 * matches none (a hand-made combination, or a preset plus an override). Read
 * from the groups themselves, so there is nothing to keep in step.
 */
export function appliedPreset(section: HomeSection): string | null {
  const current = JSON.stringify(canonical(pickAppearance(section)));
  for (const p of SECTION_PRESETS) {
    const applied = pickAppearance(applyPreset(section, p.id));
    if (JSON.stringify(canonical(applied)) === current) return p.id;
  }
  return null;
}

/** How many appearance values a section carries, for the CMS summary line. */
export function appearanceCount(section: HomeSection): number {
  return Object.values(pickAppearance(section)).reduce<number>((n, group) => n + Object.keys(group as object).length, 0);
}

const pickAppearance = (section: HomeSection): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const g of APPEARANCE_GROUPS) {
    const value = (section as unknown as Record<string, unknown>)[g];
    if (value && Object.keys(value).length) out[g] = value;
  }
  // The editorial header copy is not appearance, so it never decides a match.
  if (out.header) {
    const header = Object.fromEntries(Object.entries(out.header as object).filter(([k]) => (PRESET_HEADER_FIELDS as readonly string[]).includes(k)));
    if (Object.keys(header).length) out.header = header; else delete out.header;
  }
  return out;
};

/** Key order must not decide a match. */
const canonical = (v: unknown): unknown => Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, canonical(x)]))
    : v;
