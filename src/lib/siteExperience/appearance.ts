/**
 * SS-DEV-04X-P02 — the shared appearance model.
 *
 * One definition of "what a section's appearance is", used by every reuse
 * feature: duplicate a section, copy and paste appearance between sections of
 * any two types, and save, apply, rename or delete a custom preset.
 *
 * The rule that makes reuse safe is stated once, here: **appearance is exactly
 * these six groups and nothing else.** Editorial content, the section id, the
 * section type, article and entity selections, CTA destinations, content
 * filters, counts and publishing state are never read and never written by
 * anything in this file. Copying appearance from one section to another
 * therefore cannot move a headline, a link or a selection, whatever the two
 * section types are.
 *
 * Cross-type reuse is filtered rather than refused: a value is carried over
 * only where `applicability.ts` says the destination type accepts that field,
 * and the editor is told what was dropped.
 */
import {
  cardFieldsFor, cardVariantsFor, containerFieldsFor, gridFieldsFor, headerFieldsFor, layoutRejects, mobileFieldsFor, tabletFieldsFor,
} from './applicability';
import type {
  HomeSection, HomeSectionType, SectionCards, SectionContainer, SectionGrid, SectionHeaderConfig, SectionMobile, SectionResponsive,
} from './types';

/** The six groups, in the order the editor shows them. */
export const APPEARANCE_GROUPS = ['container', 'header', 'cards', 'grid', 'tablet', 'mobile'] as const;
export type AppearanceGroup = (typeof APPEARANCE_GROUPS)[number];

export interface SectionAppearance {
  container?: SectionContainer;
  header?: SectionHeaderConfig;
  cards?: SectionCards;
  grid?: SectionGrid;
  tablet?: SectionResponsive;
  mobile?: SectionMobile;
}

type Groups = Record<string, unknown>;
const nonEmpty = (v: unknown): v is Groups => !!v && typeof v === 'object' && Object.keys(v as Groups).length > 0;

/** The appearance of a section, with every empty group left out. */
export function extractAppearance(section: HomeSection): SectionAppearance {
  const s = section as unknown as Groups;
  const out: Groups = {};
  for (const g of APPEARANCE_GROUPS) if (nonEmpty(s[g])) out[g] = structuredClone(s[g]);
  return out as SectionAppearance;
}

/** True when a section carries any appearance at all. */
export const hasAppearance = (a: SectionAppearance): boolean => APPEARANCE_GROUPS.some((g) => nonEmpty((a as Groups)[g]));

/** How many individual controls an appearance sets. */
export const appearanceSize = (a: SectionAppearance): number =>
  APPEARANCE_GROUPS.reduce((n, g) => n + Object.keys(((a as Groups)[g] ?? {}) as Groups).length, 0);

/** The fields a section type accepts in one group. */
function allowedFields(group: AppearanceGroup, type: HomeSectionType, layout?: string): readonly string[] {
  const rejects = layoutRejects(layout);
  const minus = (fields: readonly string[], drop: string[]) => fields.filter((f) => !drop.includes(f));
  switch (group) {
    case 'container': return containerFieldsFor(type) as readonly string[];
    case 'header': return headerFieldsFor(type) as readonly string[];
    case 'cards': return minus(cardFieldsFor(type) as readonly string[], rejects.cards);
    case 'grid': return minus(gridFieldsFor(type) as readonly string[], rejects.grid);
    case 'tablet': return minus(tabletFieldsFor(type) as readonly string[], rejects.mobile);
    case 'mobile': return minus(mobileFieldsFor(type) as readonly string[], rejects.mobile);
  }
}

export interface NarrowResult {
  appearance: SectionAppearance;
  /** `group.field` for every value the destination cannot take. */
  dropped: string[];
}

/**
 * Narrows an appearance to what one section type and item layout accept.
 *
 * A dropped field is reported rather than silently discarded, so the editor
 * can say what did not carry over. `cards.variant` is narrowed by vocabulary
 * as well as by name: an article shape is not an event dress, so a value from
 * the wrong vocabulary is dropped even though both types accept the key.
 */
export function narrowAppearance(appearance: SectionAppearance, type: HomeSectionType, layout?: string): NarrowResult {
  const dropped: string[] = [];
  const out: Groups = {};
  for (const group of APPEARANCE_GROUPS) {
    const src = (appearance as Groups)[group] as Groups | undefined;
    if (!nonEmpty(src)) continue;
    const allowed = allowedFields(group, type, layout);
    const kept: Groups = {};
    for (const [k, v] of Object.entries(src)) {
      if (!allowed.includes(k)) { dropped.push(`${group}.${k}`); continue; }
      if (group === 'cards' && k === 'variant' && !cardVariantsFor(type).includes(String(v))) { dropped.push(`${group}.${k}`); continue; }
      kept[k] = structuredClone(v);
    }
    if (Object.keys(kept).length) out[group] = kept;
  }
  return { appearance: out as SectionAppearance, dropped };
}

/**
 * Replaces a section's appearance with the given one, narrowed to what the
 * section accepts. Every key outside the six groups is carried through
 * untouched — which is the guarantee that pasting appearance cannot alter
 * content, selection, links or publishing state.
 */
export function applyAppearance<T extends HomeSection>(section: T, appearance: SectionAppearance): { section: T; dropped: string[] } {
  const layout = (section as unknown as { layout?: string }).layout;
  const { appearance: narrowed, dropped } = narrowAppearance(appearance, section.type, layout);
  const rest: Groups = {};
  for (const [k, v] of Object.entries(section as unknown as Groups)) {
    if (!(APPEARANCE_GROUPS as readonly string[]).includes(k)) rest[k] = v;
  }
  return { section: { ...rest, ...narrowed } as T, dropped };
}

/** Removes every appearance group, leaving content untouched. */
export const clearAllAppearance = <T extends HomeSection>(section: T): T =>
  applyAppearance(section, {}).section;

/** Removes one group. */
export function clearAppearanceGroup<T extends HomeSection>(section: T, group: AppearanceGroup): T {
  const next = extractAppearance(section);
  delete (next as Groups)[group];
  return applyAppearance(section, next).section;
}

/** Removes one control, leaving the rest of its group in place. */
export function clearAppearanceField<T extends HomeSection>(section: T, group: AppearanceGroup, field: string): T {
  const next = extractAppearance(section);
  const g = (next as Groups)[group] as Groups | undefined;
  if (!g) return section;
  delete g[field];
  if (!Object.keys(g).length) delete (next as Groups)[group];
  return applyAppearance(section, next).section;
}

export interface AppearanceChange {
  group: AppearanceGroup;
  field: string;
  from?: unknown;
  to?: unknown;
  kind: 'added' | 'changed' | 'removed';
}

/**
 * What applying an appearance would change, control by control — the summary
 * shown before a preset replaces what an editor has already set.
 */
export function appearanceDiff(before: SectionAppearance, after: SectionAppearance): AppearanceChange[] {
  const out: AppearanceChange[] = [];
  for (const group of APPEARANCE_GROUPS) {
    const a = ((before as Groups)[group] ?? {}) as Groups;
    const b = ((after as Groups)[group] ?? {}) as Groups;
    for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const from = a[field];
      const to = b[field];
      if (JSON.stringify(from) === JSON.stringify(to)) continue;
      out.push({ group, field, from, to, kind: from === undefined ? 'added' : to === undefined ? 'removed' : 'changed' });
    }
  }
  return out;
}

/**
 * A copy of a section with an id of its own.
 *
 * The id is derived from the original and made unique against the ids already
 * in the document, so duplicating twice gives `-copy` and `-copy-2` rather
 * than a collision. Everything else — content, selection, links, counts,
 * appearance, enabled state — is copied verbatim, because a duplicate that
 * differs from its original in anything but its id is not a duplicate.
 */
export function duplicateSection<T extends HomeSection>(section: T, takenIds: readonly string[]): T {
  const taken = new Set(takenIds);
  const stem = `${section.id}-copy`.replace(/[^a-z0-9-]/gi, '-').toLowerCase().slice(0, 48);
  let id = stem;
  for (let n = 2; taken.has(id); n++) id = `${stem}-${n}`;
  return { ...structuredClone(section), id };
}
