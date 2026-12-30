/**
 * Which appearance fields each homepage section type accepts (SS-DEV-03F).
 *
 * These rules already existed, privately, inside `validate.ts`. The preset
 * system and the CMS need exactly the same answers, and two copies of an
 * applicability table is precisely the "conflicting configuration source" the
 * batch forbids — so the table moved here and `validate.ts` imports it.
 *
 * Nothing here validates. It only answers "may this section type carry this
 * field?", which is what the validator asks before narrowing, what a preset
 * asks before writing, and what the editor asks before offering a control.
 */

import {
  ARTICLE_CARD_FIELDS, ARTICLES_HEADER_FIELDS, BLOCK_MOBILE_FIELDS, CARD_VARIANTS, EDITION_CARD_FIELDS, EVENT_CARD_FIELDS, EVENT_CARD_VARIANTS,
  EVENT_HEADER_FIELDS, FEATURED_HEADER_FIELDS, GRID_FIELDS, INTRO_CONTAINER_FIELDS, INTRO_MOBILE_FIELDS,
  AD_CONTAINER_FIELDS, AD_RESPONSIVE_FIELDS, MOBILE_FIELDS, NO_CARD_TYPES, NO_CONTAINER_TYPES, NO_GRID_TYPES, NO_HEADER_TYPES, SPORT_TILE_FIELDS, TIMELINE_CARD_FIELDS,
  type HomeSectionType, type SectionCards, type SectionResponsive, type SectionContainer, type SectionGrid, type SectionHeaderConfig, type SectionMobile,
} from './types';

/** Every container field. An intro banner takes only the spacing pair. */
export const CONTAINER_FIELDS = ['background', 'width', 'align', 'spaceAbove', 'spaceBelow', 'padding', 'border', 'radius', 'shadow', 'borderColor', 'borderWidth', 'measure'] as const;

export const containerFieldsFor = (type: HomeSectionType): readonly (keyof SectionContainer)[] =>
  (NO_CONTAINER_TYPES as readonly string[]).includes(type) ? []
    : type === 'adSlot' ? AD_CONTAINER_FIELDS
    : type === 'intro' ? INTRO_CONTAINER_FIELDS
    : CONTAINER_FIELDS;

export function headerFieldsFor(type: HomeSectionType): readonly (keyof SectionHeaderConfig)[] {
  if ((NO_HEADER_TYPES as readonly string[]).includes(type)) return [];
  if (type === 'featured') return FEATURED_HEADER_FIELDS;
  if (type === 'articles') return ARTICLES_HEADER_FIELDS;
  return EVENT_HEADER_FIELDS;
}

export function cardFieldsFor(type: HomeSectionType): readonly (keyof SectionCards)[] {
  if ((NO_CARD_TYPES as readonly string[]).includes(type)) return [];
  if (type === 'featured' || type === 'articles') return ARTICLE_CARD_FIELDS;
  if (type === 'featuredEvents') return EVENT_CARD_FIELDS;
  if (type === 'sportsGrid') return SPORT_TILE_FIELDS;
  // SS-DEV-04D: the timeline card is the one edition card that carries imagery.
  if (type === 'editionTimeline') return TIMELINE_CARD_FIELDS;
  return EDITION_CARD_FIELDS;
}

/**
 * SS-DEV-04E: which values a section type's `cards.variant` accepts. The field
 * key is shared, the vocabularies are not: an article card takes a shape
 * (`lead`, `standard`, `compact`), an event card takes a dress (`classic`,
 * `overlay`). One table, so the validator, the preset narrower and the editor
 * all answer the same way.
 */
export const cardVariantsFor = (type: HomeSectionType): readonly string[] =>
  type === 'featuredEvents' ? EVENT_CARD_VARIANTS : CARD_VARIANTS;

export const gridFieldsFor = (type: HomeSectionType): readonly (keyof SectionGrid)[] =>
  (NO_GRID_TYPES as readonly string[]).includes(type) ? [] : GRID_FIELDS;

export function mobileFieldsFor(type: HomeSectionType): readonly (keyof SectionMobile)[] {
  if ((NO_CONTAINER_TYPES as readonly string[]).includes(type)) return [];
  if (type === 'adSlot') return AD_RESPONSIVE_FIELDS;
  if (type === 'intro') return INTRO_MOBILE_FIELDS;
  if (type === 'block') return BLOCK_MOBILE_FIELDS;
  return MOBILE_FIELDS;
}

/**
 * SS-DEV-04X-P02 — the tablet group takes exactly what the mobile group takes,
 * minus the column counts a phone allows but a tablet does not (a tablet may
 * show three). One table, so neither breakpoint can drift from the other.
 */
export const tabletFieldsFor = (type: HomeSectionType): readonly (keyof SectionResponsive)[] =>
  mobileFieldsFor(type);

/**
 * Fields a section's item LAYOUT rejects, over and above its type. The card
 * grid accepts everything its type does; the lead grid has one lead card and
 * peers, so a single card variant and a column count cannot apply; the list
 * layout has no grid and no images at all. These are the same rules
 * `checkGridLayout` enforces, stated as data so a preset can honour them
 * before writing rather than failing validation afterwards.
 */
export function layoutRejects(layout: string | undefined): { grid: string[]; cards: string[]; mobile: string[] } {
  if (!layout || layout === 'grid') return { grid: [], cards: [], mobile: [] };
  if (layout === 'list') return { grid: ['columns', 'gap'], cards: ['variant', 'aspect', 'showImage', 'showExcerpt'], mobile: ['columns', 'gap'] };
  return { grid: ['columns'], cards: ['variant'], mobile: [] };
}
