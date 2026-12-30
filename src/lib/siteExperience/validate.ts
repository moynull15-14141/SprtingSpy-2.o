/**
 * Strict validation of Site Experience documents (PHASE F.1). Shared by the
 * API (authoritative) and the CMS editor (inline errors). Every object must
 * have exactly the known keys (no mass assignment), text is plain text (no
 * markup), and links are either site paths or https URLs.
 */

import {
  BLOCK_PLACEMENTS, SOCIAL_PLATFORMS, INTRO_STYLES, type IntroAppearance, type AnnouncementsConfig, type ArticleSource, type AutoSource, type BlocksConfig, type CtaLink, type SourceExclusions, type SourceFilters, SOURCE_SORTS, DEDUPE_POLICIES, FALLBACK_POLICIES, MANUAL_FILTERING, type EmptyStatePolicy,
  type FooterConfig, type HomeSection, type HomepageConfig, type NavigationConfig, type SiteArea, type SiteExperienceDocs,
  type SectionContainer, CONTAINER_WIDTHS, CONTAINER_ALIGNMENTS, CONTAINER_SPACES, CONTAINER_PADDINGS, CONTAINER_BORDERS, CONTAINER_RADII, CONTAINER_SHADOWS, INTRO_CONTAINER_FIELDS, NO_CONTAINER_TYPES,
  type SectionHeaderConfig, HEADER_LAYOUTS, HEADER_SIZES, HEADER_FONTS, HEADER_ALIGNMENTS, HEADER_TEXT_ROLES, HEADER_ACCENT_ROLES,
  FEATURED_HEADER_FIELDS, ARTICLES_HEADER_FIELDS, EVENT_HEADER_FIELDS, NO_HEADER_TYPES,
  ALL_CARD_FIELDS, ALL_CARD_VARIANTS, ALL_HEADER_FIELDS, MAX_CUSTOM_PRESETS,
  type CustomPresetsConfig, type SectionBackground, type SectionCards, type SectionGrid, type SectionMobile, type SectionResponsive,
  BACKGROUND_KINDS, BACKGROUND_GRADIENTS, CARD_PRESENTATIONS, CARD_VARIANTS, CARD_ASPECTS, GRID_COLUMNS, GRID_GAPS, MOBILE_COLUMNS, TABLET_COLUMNS,
  GRADIENT_DIRECTIONS, BORDER_WIDTHS, CARD_SURFACES, CARD_PADDINGS, CARD_BORDERS, CARD_RADII, CARD_SHADOWS, CARD_GAPS,
  META_LAYOUTS, META_ALIGNMENTS, TEXT_SIZES, TEXT_WEIGHTS, LINE_HEIGHTS, TEXT_MEASURES, TEXT_COLOR_ROLES, HEX_COLOR,
  ARTICLE_CARD_FIELDS, EVENT_CARD_FIELDS, SPORT_TILE_FIELDS, EDITION_CARD_FIELDS,
  GRID_FIELDS, MOBILE_FIELDS, INTRO_MOBILE_FIELDS, BLOCK_MOBILE_FIELDS, NO_GRID_TYPES, NO_CARD_TYPES,
  type EventSelection, type SportSelection, type EditionSelection, type TimelineSelection,
  SELECTION_MODES, EVENT_SCOPES, EVENT_SORTS, SPORT_SORTS, EDITION_SORTS, EDITION_TIMINGS,
  EVENT_SELECTION_FIELDS, SPORT_SELECTION_FIELDS, EDITION_SELECTION_FIELDS, TIMELINE_SELECTION_FIELDS, SELECTION_TYPES,
  HEADER_SURFACES, HEADER_HEIGHTS, HEADER_PADDINGS, BRAND_SIZES, NAV_SIZES, NAV_SPACINGS, NAV_CASES,
  NAV_ACTIVE_STYLES, NAV_HOVER_STYLES, HEADER_DIVIDERS, DROPDOWN_SURFACES,
  HEADER_RESPONSIVE_FIELDS, HEADER_APPEARANCE_FIELDS, type HeaderAppearance, type HeaderResponsive,
  FOOTER_SURFACES, FOOTER_COLUMN_COUNTS, FOOTER_GAPS, SOCIAL_SIZES, SOCIAL_STYLES,
  FOOTER_RESPONSIVE_FIELDS, FOOTER_APPEARANCE_FIELDS, type FooterAppearance, type FooterResponsive,
  BLOCK_SURFACES, CTA_STYLES, CTA_SIZES, BLOCK_RESPONSIVE_FIELDS, BLOCK_APPEARANCE_FIELDS,
  type BlockAppearance, type BlockResponsive,
} from './types';
import { CONTAINER_FIELDS, cardFieldsFor, containerFieldsFor, cardVariantsFor, headerFieldsFor, mobileFieldsFor, tabletFieldsFor } from './applicability';
import { validateSafeUrl } from '../../../server/validation';

export class ConfigError extends Error {}
const fail = (path: string, message: string): never => { throw new ConfigError(`${path}: ${message}`); };

/**
 * SS-DEV-04X-P01 — the only gate a stored colour passes through.
 *
 * Exactly `#` plus six hexadecimal digits. Three-digit shorthand, named
 * colours, `rgb()`, `hsl()`, `var()`, `url()` and every other functional
 * notation are rejected, so nothing that could carry a second declaration, a
 * network request or a selector can be stored. The accepted value is emitted
 * only as the value of a CSS custom property.
 */
const hexColor = (v: unknown, path: string): string =>
  typeof v === 'string' && HEX_COLOR.test(v.trim()) ? v.trim().toLowerCase() : fail(path, 'must be a colour like #1c1917');

type Obj = Record<string, unknown>;
function obj(v: unknown, path: string, keys: string[]): Obj {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(path, 'must be an object');
  const o = v as Obj;
  const extra = Object.keys(o).filter((k) => !keys.includes(k));
  if (extra.length) fail(path, `unknown field(s): ${extra.join(', ')}`);
  const missing = keys.filter((k) => !(k in o));
  if (missing.length) fail(path, `missing field(s): ${missing.join(', ')}`);
  return o;
}
/** Like obj(), but `optional` keys may be absent. Unknown keys are still rejected. */
function objOpt(v: unknown, path: string, required: string[], optional: string[]): Obj {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(path, 'must be an object');
  const o = v as Obj;
  const extra = Object.keys(o).filter((k) => !required.includes(k) && !optional.includes(k));
  if (extra.length) fail(path, `unknown field(s): ${extra.join(', ')}`);
  const missing = required.filter((k) => !(k in o));
  if (missing.length) fail(path, `missing field(s): ${missing.join(', ')}`);
  return o;
}
function arr(v: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(v)) fail(path, 'must be a list');
  if ((v as unknown[]).length > max) fail(path, `at most ${max} items`);
  return v as unknown[];
}
const bool = (v: unknown, path: string) => (typeof v === 'boolean' ? v : fail(path, 'must be true or false'));
function int(v: unknown, path: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) fail(path, `must be a whole number from ${min} to ${max}`);
  return v as number;
}
/** Plain text: no markup, no control characters. */
function text(v: unknown, path: string, max: number, required = false): string {
  if (typeof v !== 'string') fail(path, 'must be text');
  const s = (v as string).trim();
  if (required && !s) fail(path, 'is required');
  if (s.length > max) fail(path, `at most ${max} characters`);
  if (/[<>]/.test(s)) fail(path, 'must be plain text (no < or >)');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s)) fail(path, 'contains control characters');
  return s;
}
const oneOf = <T extends string>(v: unknown, path: string, allowed: readonly T[]): T => (allowed.includes(v as T) ? (v as T) : fail(path, `must be one of ${allowed.join(', ')}`));
/** The numeric counterpart, for column counts. */
const oneOfNumber = <T extends number>(v: unknown, path: string, allowed: readonly T[]): T => (allowed.includes(v as T) ? (v as T) : fail(path, `must be one of ${allowed.join(', ')}`));
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const id = (v: unknown, path: string) => (typeof v === 'string' && ID.test(v) ? v : fail(path, 'must be a short id (a-z, 0-9, -)'));
const ARTICLE_ID = /^[A-Za-z0-9_-]{1,100}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A site path ("/events/") or an https URL. Anything else (javascript:, data:, //host, http:) is rejected. */
export function checkHref(v: unknown, path: string, { allowEmpty = false, allowExternal = true } = {}): string {
  if (typeof v !== 'string') return fail(path, 'must be a link');
  const s = v.trim();
  if (!s) return allowEmpty ? '' : fail(path, 'is required');
  if (s.length > 500) fail(path, 'is too long');
  const safe = validateSafeUrl(s, path);
  if (!safe.valid) fail(path, safe.error ?? 'unsafe URL');
  if (/[\s<>\\]/.test(s)) fail(path, 'contains unsafe characters');
  if (s.startsWith('/')) {
    if (s.startsWith('//') || s.includes('\\') || !/^\/[A-Za-z0-9\-._~/%?=&#+]*$/.test(s)) fail(path, 'must be a site path such as /events/');
    let decoded: string;
    try { decoded = decodeURIComponent(s); } catch { return fail(path, 'contains invalid encoding'); }
    if (/[\\\u0000-\u0020\u007f<>]/.test(decoded) || decoded.startsWith('//')) fail(path, 'contains unsafe encoded characters');
    const u = new URL(s, 'https://site.invalid');
    if (u.origin !== 'https://site.invalid' || /^\/(admin|api|account)(\/|$)/i.test(decodeURIComponent(u.pathname))) fail(path, 'must link to a public page');
    return `${u.pathname}${u.search}${u.hash}`;
  }
  if (!allowExternal) fail(path, 'must be a site path starting with /');
  let u: URL;
  try { u = new URL(s); } catch { return fail(path, 'must be a site path (/…) or an https:// URL'); }
  if (u.protocol !== 'https:') fail(path, 'external links must use https://');
  if (u.username || u.password) fail(path, 'must not contain credentials');
  return u.toString();
}
export const isExternal = (href: string) => /^https:\/\//.test(href);

function iso(v: unknown, path: string): string | null {
  if (v === null) return null;
  if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) fail(path, 'must be a date/time or empty');
  return new Date(v as string).toISOString();
}
function cta(v: unknown, path: string): CtaLink | null {
  if (v === null) return null;
  const o = obj(v, path, ['label', 'href']);
  return { label: text(o.label, `${path}.label`, 60, true), href: checkHref(o.href, `${path}.href`) };
}
function uniqueIds<T extends { id: string }>(items: T[], path: string): T[] {
  const seen = new Set<string>();
  for (const i of items) { if (seen.has(i.id)) fail(path, `duplicate id "${i.id}"`); seen.add(i.id); }
  return items;
}

function autoSource(v: unknown, path: string): AutoSource {
  const kind = oneOf((v as Obj | null)?.kind, `${path}.kind`, ['latest', 'sport', 'event', 'type'] as const);
  if (kind === 'latest') { obj(v, path, ['kind']); return { kind }; }
  const o = obj(v, path, ['kind', 'value']);
  const value = text(o.value, `${path}.value`, 120, true);
  if (kind === 'sport' && !(SLUG.test(value) || /^[a-z0-9-]+\/[a-z0-9-]+$/.test(value))) fail(`${path}.value`, 'must be a sport slug or "<sport>/<group>"');
  if (kind === 'event' && !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(value)) fail(`${path}.value`, 'must be "<sport>/<event>"');
  // PHASE R: Article Types are database-backed; the server route checks the name exists.
  if (kind === 'type' && !/^[\p{L}\p{N}][\p{L}\p{N} &'’/().,-]{0,58}[\p{L}\p{N})]$/u.test(value)) fail(`${path}.value`, 'must be an article category name');
  return { kind, value } as AutoSource;
}
// ── Batch 1: bounded, named filter and exclusion fields ──
const MAX_FILTER_ITEMS = 20;
const TYPE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} &'\u2019/().,-]{0,58}[\p{L}\p{N})]$/u;

/** A bounded list of unique, pattern-checked strings. Absent stays absent. */
function slugList(v: unknown, path: string, pattern: RegExp, what: string, max = MAX_FILTER_ITEMS): string[] {
  const list = arr(v, path, max).map((x, i) => {
    const s = typeof x === 'string' ? x.trim() : fail(`${path}[${i}]`, `must be ${what}`);
    return pattern.test(s) ? s : fail(`${path}[${i}]`, `must be ${what}`);
  });
  if (!list.length) fail(path, 'must not be empty when present');
  if (new Set(list).size !== list.length) fail(path, 'contains the same value twice');
  return list;
}
/** An ISO calendar date (YYYY-MM-DD) or full timestamp. */
function isoDate(v: unknown, path: string): string {
  const s = typeof v === 'string' ? v.trim() : fail(path, 'must be a date');
  if (!/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(s) || Number.isNaN(Date.parse(s))) fail(path, 'must be a date like 2026-01-31');
  return s;
}

const SPORT_GROUP = /^[a-z0-9]+(-[a-z0-9]+)*\/[a-z0-9]+(-[a-z0-9]+)*$/;
const EDITION_REF = /^[a-z0-9]+(-[a-z0-9]+)*\/[a-z0-9]+(-[a-z0-9]+)*\/\d{4}$/;

function filters(v: unknown, path: string): SourceFilters {
  const keys = ['sports', 'groups', 'events', 'editions', 'articleTypes', 'authors', 'publishedAfter', 'publishedBefore', 'publishedWithinDays'];
  const o = objOpt(v, path, [], keys);
  const f: SourceFilters = {};
  if ('sports' in o) f.sports = slugList(o.sports, `${path}.sports`, SLUG, 'a sport slug');
  if ('groups' in o) f.groups = slugList(o.groups, `${path}.groups`, SPORT_GROUP, '"<sport>/<group>"');
  if ('events' in o) f.events = slugList(o.events, `${path}.events`, SPORT_GROUP, '"<sport>/<event>"');
  if ('editions' in o) f.editions = slugList(o.editions, `${path}.editions`, EDITION_REF, '"<sport>/<event>/<year>"');
  if ('articleTypes' in o) f.articleTypes = slugList(o.articleTypes, `${path}.articleTypes`, TYPE_NAME, 'an article category name');
  if ('authors' in o) f.authors = slugList(o.authors, `${path}.authors`, ARTICLE_ID, 'an author id');
  if ('publishedAfter' in o) f.publishedAfter = isoDate(o.publishedAfter, `${path}.publishedAfter`);
  if ('publishedBefore' in o) f.publishedBefore = isoDate(o.publishedBefore, `${path}.publishedBefore`);
  if ('publishedWithinDays' in o) f.publishedWithinDays = int(o.publishedWithinDays, `${path}.publishedWithinDays`, 1, 3650);
  if (f.publishedAfter && f.publishedBefore && Date.parse(f.publishedAfter) >= Date.parse(f.publishedBefore)) {
    fail(`${path}.publishedBefore`, 'must be after publishedAfter');
  }
  return f;
}

function exclusions(v: unknown, path: string): SourceExclusions {
  const o = objOpt(v, path, [], ['articleIds', 'sports', 'events', 'articleTypes']);
  const x: SourceExclusions = {};
  if ('articleIds' in o) x.articleIds = slugList(o.articleIds, `${path}.articleIds`, ARTICLE_ID, 'an article id');
  if ('sports' in o) x.sports = slugList(o.sports, `${path}.sports`, SLUG, 'a sport slug');
  if ('events' in o) x.events = slugList(o.events, `${path}.events`, SPORT_GROUP, '"<sport>/<event>"');
  if ('articleTypes' in o) x.articleTypes = slugList(o.articleTypes, `${path}.articleTypes`, TYPE_NAME, 'an article category name');
  return x;
}

function emptyState(v: unknown, path: string): EmptyStatePolicy {
  const kind = oneOf((v as Obj | null)?.kind, `${path}.kind`, ['hide', 'message'] as const);
  if (kind === 'hide') { obj(v, path, ['kind']); return { kind }; }
  const o = obj(v, path, ['kind', 'text']);
  return { kind, text: text(o.text, `${path}.text`, 160, true) };
}

function source(v: unknown, path: string): ArticleSource {
  const o = objOpt(v, path, ['mode', 'auto', 'articleIds'], ['sources', 'filters', 'exclude', 'sort', 'offset', 'dedupe', 'fallback', 'emptyState', 'manualFiltering']);
  const mode = oneOf(o.mode, `${path}.mode`, ['auto', 'manual', 'mixed'] as const);
  const articleIds = arr(o.articleIds, `${path}.articleIds`, 12).map((x, i) => (typeof x === 'string' && ARTICLE_ID.test(x) ? x : fail(`${path}.articleIds[${i}]`, 'must be an article id')));
  if (new Set(articleIds).size !== articleIds.length) fail(`${path}.articleIds`, 'the same article is selected twice');
  if (mode !== 'auto' && !articleIds.length) fail(`${path}.articleIds`, 'choose at least one article');
  const out: ArticleSource = { mode, auto: autoSource(o.auto, `${path}.auto`), articleIds };
  if ('sources' in o) {
    const list = arr(o.sources, `${path}.sources`, 8).map((x, i) => autoSource(x, `${path}.sources[${i}]`));
    if (!list.length) fail(`${path}.sources`, 'must not be empty when present');
    if (new Set(list.map((x) => JSON.stringify([x.kind, 'value' in x ? x.value : '']))).size !== list.length) fail(`${path}.sources`, 'contains the same source twice');
    out.sources = list;
  }
  if ('filters' in o) out.filters = filters(o.filters, `${path}.filters`);
  if ('exclude' in o) out.exclude = exclusions(o.exclude, `${path}.exclude`);
  if ('sort' in o) {
    const sort = oneOf(o.sort, `${path}.sort`, SOURCE_SORTS);
    // "manual" orders the chosen articles; it means nothing without any.
    if (sort === 'manual' && mode === 'auto') fail(`${path}.sort`, 'manual order needs chosen articles: use the manual or mixed mode');
    out.sort = sort;
  }
  if ('offset' in o) out.offset = int(o.offset, `${path}.offset`, 0, 50);
  if ('dedupe' in o) out.dedupe = oneOf(o.dedupe, `${path}.dedupe`, DEDUPE_POLICIES);
  if ('fallback' in o) out.fallback = oneOf(o.fallback, `${path}.fallback`, FALLBACK_POLICIES);
  if ('emptyState' in o) out.emptyState = emptyState(o.emptyState, `${path}.emptyState`);
  if ('manualFiltering' in o) {
    const mf = oneOf(o.manualFiltering, `${path}.manualFiltering`, MANUAL_FILTERING);
    // Strict filtering judges manual picks; without any it has nothing to judge.
    if (mf === 'strict' && mode === 'auto') fail(`${path}.manualFiltering`, 'strict filtering needs chosen articles: use the manual or mixed mode');
    out.manualFiltering = mf;
  }
  return out;
}

/**
 * SS-DEV-03E: content selection for the three non-article sections.
 *
 * The same shape of contract as ArticleSource — a mode, chosen ids, filters,
 * exclusions, an ordering and the two shared policies — expressed per entity
 * kind so no section is offered a control its entity cannot honour. Every
 * field is optional and the absent state is the pre-03E behaviour.
 *
 * `allowed` is the section type's field list, so a selection can never carry
 * another section type's fields even if they would otherwise validate.
 */
const MAX_SELECTED = 24;
/** Entity ids are database ids (cuid-like, sometimes with a timestamp suffix), not short slugs. */
const ENTITY_ID = /^[A-Za-z0-9_-]{1,100}$/;
/** Chosen ids: bounded, unique, and non-empty when the mode needs them. */
function idList(v: unknown, path: string, what: string): string[] {
  const list = arr(v, path, MAX_SELECTED).map((x, i) => (typeof x === 'string' && ENTITY_ID.test(x.trim()) ? x.trim() : fail(`${path}[${i}]`, `must be ${what}`)));
  if (new Set(list).size !== list.length) fail(path, 'contains the same selection twice');
  return list;
}

function eventSelection(v: unknown, path: string, allowed: readonly string[]): EventSelection {
  const o = objOpt(v, path, ['mode'], allowed.filter((k) => k !== 'mode'));
  const mode = oneOf(o.mode, `${path}.mode`, SELECTION_MODES);
  const out: EventSelection = { mode };
  if ('eventIds' in o) out.eventIds = idList(o.eventIds, `${path}.eventIds`, 'an event id');
  if (mode !== 'auto' && !out.eventIds?.length) fail(`${path}.eventIds`, 'choose at least one event');
  if ('scope' in o) out.scope = oneOf(o.scope, `${path}.scope`, EVENT_SCOPES);
  if ('sports' in o) out.sports = slugList(o.sports, `${path}.sports`, SLUG, 'a sport slug');
  if ('groups' in o) out.groups = slugList(o.groups, `${path}.groups`, SLUG, 'a group slug');
  if ('exclude' in o) out.exclude = idList(o.exclude, `${path}.exclude`, 'an event id');
  if ('sort' in o) {
    const sort = oneOf(o.sort, `${path}.sort`, EVENT_SORTS);
    if (sort === 'manual' && mode === 'auto') fail(`${path}.sort`, 'manual order needs chosen events: use the manual or mixed mode');
    out.sort = sort;
  }
  if ('fallback' in o) {
    const fallback = oneOf(o.fallback, `${path}.fallback`, FALLBACK_POLICIES);
    if (mode === 'auto') fail(`${path}.fallback`, 'replacement of chosen events needs the manual or mixed mode');
    out.fallback = fallback;
  }
  if ('emptyState' in o) out.emptyState = emptyState(o.emptyState, `${path}.emptyState`);
  return out;
}

function sportSelection(v: unknown, path: string, allowed: readonly string[]): SportSelection {
  const o = objOpt(v, path, ['mode'], allowed.filter((k) => k !== 'mode'));
  const mode = oneOf(o.mode, `${path}.mode`, ['auto', 'manual'] as const);
  const out: SportSelection = { mode };
  if ('sportSlugs' in o) out.sportSlugs = slugList(o.sportSlugs, `${path}.sportSlugs`, SLUG, 'a sport slug', MAX_SELECTED);
  if (mode === 'manual' && !out.sportSlugs?.length) fail(`${path}.sportSlugs`, 'choose at least one sport');
  if ('exclude' in o) out.exclude = slugList(o.exclude, `${path}.exclude`, SLUG, 'a sport slug', MAX_SELECTED);
  if ('sort' in o) {
    const sort = oneOf(o.sort, `${path}.sort`, SPORT_SORTS);
    // Manual mode keeps the editor's order, so an automatic ordering would be dead configuration.
    if (mode === 'manual') fail(`${path}.sort`, 'manual mode already orders the chosen sports');
    out.sort = sort;
  }
  if ('limit' in o) out.limit = int(o.limit, `${path}.limit`, 1, MAX_SELECTED);
  if ('hideEmpty' in o) out.hideEmpty = bool(o.hideEmpty, `${path}.hideEmpty`);
  if ('emptyState' in o) out.emptyState = emptyState(o.emptyState, `${path}.emptyState`);
  return out;
}

function editionSelection(v: unknown, path: string, allowed: readonly string[]): EditionSelection {
  const o = objOpt(v, path, ['mode'], allowed.filter((k) => k !== 'mode'));
  const mode = oneOf(o.mode, `${path}.mode`, SELECTION_MODES);
  const out: EditionSelection = { mode };
  if ('editionIds' in o) out.editionIds = idList(o.editionIds, `${path}.editionIds`, 'an edition id');
  if (mode !== 'auto' && !out.editionIds?.length) fail(`${path}.editionIds`, 'choose at least one edition');
  if ('sports' in o) out.sports = slugList(o.sports, `${path}.sports`, SLUG, 'a sport slug');
  if ('events' in o) out.events = slugList(o.events, `${path}.events`, SLUG, 'an event slug');
  if ('exclude' in o) out.exclude = idList(o.exclude, `${path}.exclude`, 'an edition id');
  if ('withinDays' in o) out.withinDays = int(o.withinDays, `${path}.withinDays`, 1, 730);
  if ('fromDate' in o) out.fromDate = isoDate(o.fromDate, `${path}.fromDate`);
  if ('toDate' in o) out.toDate = isoDate(o.toDate, `${path}.toDate`);
  if (out.fromDate && out.toDate && out.fromDate >= out.toDate) fail(`${path}.toDate`, 'must be after fromDate');
  if ('sort' in o) {
    const sort = oneOf(o.sort, `${path}.sort`, EDITION_SORTS);
    if (sort === 'manual' && mode === 'auto') fail(`${path}.sort`, 'manual order needs chosen editions: use the manual or mixed mode');
    out.sort = sort;
  }
  if ('fallback' in o) {
    const fallback = oneOf(o.fallback, `${path}.fallback`, FALLBACK_POLICIES);
    if (mode === 'auto') fail(`${path}.fallback`, 'replacement of chosen editions needs the manual or mixed mode');
    out.fallback = fallback;
  }
  if ('emptyState' in o) out.emptyState = emptyState(o.emptyState, `${path}.emptyState`);
  return out;
}

/**
 * SS-DEV-04D: the timeline's selection. Deliberately narrower than
 * EditionSelection — no date window (the month on screen IS the window) and no
 * sort (a calendar is chronological by definition). A manual pick decides which
 * editions may appear; it never decides where on the calendar they sit, so
 * there is no conflict to resolve between the two.
 */
function timelineSelection(v: unknown, path: string, allowed: readonly string[]): TimelineSelection {
  const o = objOpt(v, path, ['mode'], allowed.filter((k) => k !== 'mode'));
  const mode = oneOf(o.mode, `${path}.mode`, SELECTION_MODES);
  const out: TimelineSelection = { mode };
  if ('editionIds' in o) out.editionIds = idList(o.editionIds, `${path}.editionIds`, 'an edition id');
  if (mode !== 'auto' && !out.editionIds?.length) fail(`${path}.editionIds`, 'choose at least one edition');
  if ('sports' in o) out.sports = slugList(o.sports, `${path}.sports`, SLUG, 'a sport slug');
  if ('events' in o) out.events = slugList(o.events, `${path}.events`, SLUG, 'an event slug');
  if ('exclude' in o) out.exclude = idList(o.exclude, `${path}.exclude`, 'an edition id');
  if ('timing' in o) {
    const list = arr(o.timing, `${path}.timing`, EDITION_TIMINGS.length).map((x, i) => oneOf(x, `${path}.timing[${i}]`, EDITION_TIMINGS));
    if (new Set(list).size !== list.length) fail(`${path}.timing`, 'contains the same timing twice');
    if (!list.length) fail(`${path}.timing`, 'choose at least one timing, or leave it unset for all of them');
    out.timing = list;
  }
  if ('fallback' in o) {
    const fallback = oneOf(o.fallback, `${path}.fallback`, FALLBACK_POLICIES);
    if (mode === 'auto') fail(`${path}.fallback`, 'replacement of chosen editions needs the manual or mixed mode');
    out.fallback = fallback;
  }
  if ('emptyState' in o) out.emptyState = emptyState(o.emptyState, `${path}.emptyState`);
  return out;
}

/** The selection validator for one section type, or null where the type takes none. */
function selectionFor(type: HomeSection['type'], v: unknown, path: string) {
  if (type === 'featuredEvents') return eventSelection(v, path, EVENT_SELECTION_FIELDS);
  if (type === 'sportsGrid') return sportSelection(v, path, SPORT_SELECTION_FIELDS);
  if (type === 'upcomingEditions') return editionSelection(v, path, EDITION_SELECTION_FIELDS);
  if (type === 'editionTimeline') return timelineSelection(v, path, TIMELINE_SELECTION_FIELDS);
  return null;
}

function introAppearance(v: unknown, path: string): IntroAppearance {
  // heightPx / mobileHeightPx / bannerWidth are optional (added after launch): only required when
  // present, so banners saved before them still validate (height preset, contained banner).
  const probe = v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {};
  const hasHeightPx = Object.hasOwn(probe, 'heightPx');
  const hasMobileHeightPx = Object.hasOwn(probe, 'mobileHeightPx');
  const hasBannerWidth = Object.hasOwn(probe, 'bannerWidth');
  const o = obj(v, path, ['mediaId', 'style', 'focalX', 'focalY', 'mobileFocalX', 'mobileFocalY', 'zoom', 'overlay', 'height', 'textSize', 'align', 'vertical', 'width', ...(hasHeightPx ? ['heightPx'] : []), ...(hasMobileHeightPx ? ['mobileHeightPx'] : []), ...(hasBannerWidth ? ['bannerWidth'] : [])]);
  const mediaId = o.mediaId === '' ? '' : typeof o.mediaId === 'string' && ARTICLE_ID.test(o.mediaId) ? o.mediaId : fail(`${path}.mediaId`, 'must be a Media Library id');
  return {
    mediaId, style: oneOf(o.style, `${path}.style`, INTRO_STYLES),
    focalX: int(o.focalX, `${path}.focalX`, 0, 100), focalY: int(o.focalY, `${path}.focalY`, 0, 100),
    mobileFocalX: int(o.mobileFocalX, `${path}.mobileFocalX`, 0, 100), mobileFocalY: int(o.mobileFocalY, `${path}.mobileFocalY`, 0, 100),
    zoom: int(o.zoom, `${path}.zoom`, 100, 160), overlay: int(o.overlay, `${path}.overlay`, 25, 90),
    height: oneOf(o.height, `${path}.height`, ['compact', 'standard', 'tall']),
    textSize: oneOf(o.textSize, `${path}.textSize`, ['compact', 'standard', 'large']),
    align: oneOf(o.align, `${path}.align`, ['preset', 'left', 'center', 'right']),
    vertical: oneOf(o.vertical, `${path}.vertical`, ['preset', 'top', 'center', 'bottom']),
    width: oneOf(o.width, `${path}.width`, ['narrow', 'medium', 'wide']),
    ...(hasHeightPx ? { heightPx: int(o.heightPx, `${path}.heightPx`, 240, 800) } : {}),
    ...(hasMobileHeightPx ? { mobileHeightPx: int(o.mobileHeightPx, `${path}.mobileHeightPx`, 200, 700) } : {}),
    ...(hasBannerWidth ? { bannerWidth: oneOf(o.bannerWidth, `${path}.bannerWidth`, ['contained', 'full'] as const) } : {}),
  };
}

/**
 * SS-DEV-03B: the shared section container. Every field is optional and only
 * validated when present, so documents saved before this field existed (and
 * documents that set one control but not the others) validate unchanged
 * instead of falling back to the built-in defaults. `allowed` narrows the set
 * for section types that own some of these decisions elsewhere — an intro
 * banner takes spacing only, because IntroAppearance owns its width,
 * alignment, padding and frame.
 */
/**
 * SS-DEV-03D: the section background. `kind` is required when a background is
 * present, so there is one authoritative field for what the background is. An
 * image needs a Media Library id; whether that image exists and is usable is
 * checked server-side on save (server/siteExperience.ts), not only in the CMS.
 * Image controls carry IntroAppearance's exact ranges.
 */
function sectionBackground(v: unknown, path: string): SectionBackground {
  const o = objOpt(v, path, ['kind'], ['gradient', 'mediaId', 'focalX', 'focalY', 'overlay', 'zoom',
    'surfaceColor', 'opacity', 'gradientFrom', 'gradientTo', 'gradientDirection', 'gradientOpacity']);
  const kind = oneOf(o.kind, `${path}.kind`, BACKGROUND_KINDS);
  const has = (k: string) => Object.hasOwn(o, k);
  if (kind === 'image' && !has('mediaId')) fail(`${path}.mediaId`, 'is required for an image background');
  if (kind !== 'image' && has('mediaId')) fail(`${path}.mediaId`, 'only applies to an image background');
  for (const k of ['focalX', 'focalY', 'overlay', 'zoom']) {
    if (kind !== 'image' && has(k)) fail(`${path}.${k}`, 'only applies to an image background');
  }
  // SS-DEV-04X-P01: a custom gradient needs both stops, and stops only mean
  // something for a custom gradient. A custom surface colour cannot be
  // combined with an image, which already paints the surface.
  const gradientKind = has('gradient') ? o.gradient : undefined;
  if (gradientKind === 'custom' && !(has('gradientFrom') && has('gradientTo'))) {
    fail(`${path}.gradientFrom`, 'a custom gradient needs both a start and an end colour');
  }
  if (gradientKind !== 'custom' && (has('gradientFrom') || has('gradientTo'))) {
    fail(`${path}.gradientFrom`, 'only applies to a custom gradient');
  }
  if (kind === 'image' && has('surfaceColor')) fail(`${path}.surfaceColor`, 'does not apply to an image background');
  return {
    kind,
    ...(has('gradient') ? { gradient: oneOf(o.gradient, `${path}.gradient`, BACKGROUND_GRADIENTS) } : {}),
    ...(has('mediaId') ? { mediaId: typeof o.mediaId === 'string' && ARTICLE_ID.test(o.mediaId) ? o.mediaId : fail(`${path}.mediaId`, 'must be a Media Library id') } : {}),
    ...(has('focalX') ? { focalX: int(o.focalX, `${path}.focalX`, 0, 100) } : {}),
    ...(has('focalY') ? { focalY: int(o.focalY, `${path}.focalY`, 0, 100) } : {}),
    ...(has('overlay') ? { overlay: int(o.overlay, `${path}.overlay`, 25, 90) } : {}),
    ...(has('zoom') ? { zoom: int(o.zoom, `${path}.zoom`, 100, 160) } : {}),
    // SS-DEV-04X-P01: validated custom surface and gradient.
    ...(has('surfaceColor') ? { surfaceColor: hexColor(o.surfaceColor, `${path}.surfaceColor`) } : {}),
    ...(has('opacity') ? { opacity: int(o.opacity, `${path}.opacity`, 10, 100) } : {}),
    ...(has('gradientFrom') ? { gradientFrom: hexColor(o.gradientFrom, `${path}.gradientFrom`) } : {}),
    ...(has('gradientTo') ? { gradientTo: hexColor(o.gradientTo, `${path}.gradientTo`) } : {}),
    ...(has('gradientDirection') ? { gradientDirection: oneOf(o.gradientDirection, `${path}.gradientDirection`, GRADIENT_DIRECTIONS) } : {}),
    ...(has('gradientOpacity') ? { gradientOpacity: int(o.gradientOpacity, `${path}.gradientOpacity`, 10, 100) } : {}),
  };
}

function sectionContainer(v: unknown, path: string, allowed: readonly (keyof SectionContainer)[]): SectionContainer {
  const o = objOpt(v, path, [], allowed as unknown as string[]);
  const pick = <K extends keyof SectionContainer>(key: K, values: readonly string[]) =>
    (Object.hasOwn(o, key) ? { [key]: oneOf(o[key], `${path}.${key}`, values) } : {}) as Partial<SectionContainer>;
  return {
    ...(Object.hasOwn(o, 'background') ? { background: sectionBackground(o.background, `${path}.background`) } : {}),
    ...pick('width', CONTAINER_WIDTHS),
    ...pick('align', CONTAINER_ALIGNMENTS),
    ...pick('spaceAbove', CONTAINER_SPACES),
    ...pick('spaceBelow', CONTAINER_SPACES),
    ...pick('padding', CONTAINER_PADDINGS),
    ...pick('border', CONTAINER_BORDERS),
    ...pick('radius', CONTAINER_RADII),
    ...pick('shadow', CONTAINER_SHADOWS),
    // SS-DEV-04X-P01: border detail and text measure.
    ...(Object.hasOwn(o, 'borderColor') ? { borderColor: hexColor(o.borderColor, `${path}.borderColor`) } : {}),
    ...(Object.hasOwn(o, 'borderWidth') ? { borderWidth: oneOfNumber(o.borderWidth, `${path}.borderWidth`, BORDER_WIDTHS) } : {}),
    ...pick('measure', TEXT_MEASURES),
  };
}

/**
 * SS-DEV-03D: cards and items. `allowed` is the exact set the section type's
 * card can honour, so an unsupported toggle is rejected rather than stored as
 * a control that does nothing.
 */
function sectionCards(v: unknown, path: string, allowed: readonly (keyof SectionCards)[], variants: readonly string[] = CARD_VARIANTS): SectionCards {
  const o = objOpt(v, path, [], allowed as unknown as string[]);
  const has = (k: keyof SectionCards) => Object.hasOwn(o, k);
  const flags = ['showImage', 'showExcerpt', 'showAuthor', 'showDate', 'showReadingTime', 'showSport', 'showType', 'showDescription', 'showVenue', 'showTagline', 'showEventCount', 'showArticleCount', 'showPurse', 'showDates'] as const;
  return {
    ...(has('presentation') ? { presentation: oneOf(o.presentation, `${path}.presentation`, CARD_PRESENTATIONS) } : {}),
    ...(has('variant') ? { variant: oneOf(o.variant, `${path}.variant`, variants) as SectionCards['variant'] } : {}),
    ...(has('aspect') ? { aspect: oneOf(o.aspect, `${path}.aspect`, CARD_ASPECTS) } : {}),
    // SS-DEV-04X-P02 §9: the crop's focal point, as a percentage.
    ...(has('focalX') ? { focalX: int(o.focalX, `${path}.focalX`, 0, 100) } : {}),
    ...(has('focalY') ? { focalY: int(o.focalY, `${path}.focalY`, 0, 100) } : {}),
    ...Object.fromEntries(flags.filter((f) => has(f)).map((f) => [f, bool(o[f], `${path}.${f}`)])),
    // SS-DEV-04X-P01: shared card appearance, metadata layout and typography.
    ...(has('surface') ? { surface: oneOf(o.surface, `${path}.surface`, CARD_SURFACES) } : {}),
    ...(has('surfaceColor') ? { surfaceColor: hexColor(o.surfaceColor, `${path}.surfaceColor`) } : {}),
    ...(has('textColor') ? { textColor: hexColor(o.textColor, `${path}.textColor`) } : {}),
    ...(has('padding') ? { padding: oneOf(o.padding, `${path}.padding`, CARD_PADDINGS) } : {}),
    ...(has('border') ? { border: oneOf(o.border, `${path}.border`, CARD_BORDERS) } : {}),
    ...(has('borderColor') ? { borderColor: hexColor(o.borderColor, `${path}.borderColor`) } : {}),
    ...(has('radius') ? { radius: oneOf(o.radius, `${path}.radius`, CARD_RADII) } : {}),
    ...(has('shadow') ? { shadow: oneOf(o.shadow, `${path}.shadow`, CARD_SHADOWS) } : {}),
    ...(has('gap') ? { gap: oneOf(o.gap, `${path}.gap`, CARD_GAPS) } : {}),
    ...(has('titleSize') ? { titleSize: oneOf(o.titleSize, `${path}.titleSize`, TEXT_SIZES) } : {}),
    ...(has('titleWeight') ? { titleWeight: oneOf(o.titleWeight, `${path}.titleWeight`, TEXT_WEIGHTS) } : {}),
    ...(has('bodySize') ? { bodySize: oneOf(o.bodySize, `${path}.bodySize`, TEXT_SIZES) } : {}),
    ...(has('lineHeight') ? { lineHeight: oneOf(o.lineHeight, `${path}.lineHeight`, LINE_HEIGHTS) } : {}),
    ...(has('metaLayout') ? { metaLayout: oneOf(o.metaLayout, `${path}.metaLayout`, META_LAYOUTS) } : {}),
    ...(has('metaAlign') ? { metaAlign: oneOf(o.metaAlign, `${path}.metaAlign`, META_ALIGNMENTS) } : {}),
    ...(has('showMetaLabels') ? { showMetaLabels: bool(o.showMetaLabels, `${path}.showMetaLabels`) } : {}),
  };
}

/** SS-DEV-03D: the desktop grid intent. Tablet stays on the existing Tailwind ladder. */
function sectionGrid(v: unknown, path: string): SectionGrid {
  const o = objOpt(v, path, [], [...GRID_FIELDS]);
  return {
    ...(Object.hasOwn(o, 'columns') ? { columns: oneOfNumber(o.columns, `${path}.columns`, GRID_COLUMNS) } : {}),
    ...(Object.hasOwn(o, 'gap') ? { gap: oneOf(o.gap, `${path}.gap`, GRID_GAPS) } : {}),
  };
}

/** SS-DEV-03D: the narrow set of phone overrides, applied by media query only. */
/**
 * SS-DEV-04X-P02 — one validator for both responsive breakpoints. `columns`
 * is the one field whose vocabulary differs: a phone may show one or two, a
 * tablet one, two or three.
 */
function sectionResponsive(v: unknown, path: string, allowed: readonly (keyof SectionResponsive)[], breakpoint: 'tablet' | 'mobile'): SectionResponsive {
  const o = objOpt(v, path, [], allowed as unknown as string[]);
  const has = (k: keyof SectionResponsive) => Object.hasOwn(o, k);
  return {
    ...(has('columns') ? { columns: oneOfNumber(o.columns, `${path}.columns`, breakpoint === 'mobile' ? MOBILE_COLUMNS : TABLET_COLUMNS) } : {}),
    ...(has('gap') ? { gap: oneOf(o.gap, `${path}.gap`, GRID_GAPS) } : {}),
    ...(has('width') ? { width: oneOf(o.width, `${path}.width`, CONTAINER_WIDTHS) } : {}),
    ...(has('padding') ? { padding: oneOf(o.padding, `${path}.padding`, CONTAINER_PADDINGS) } : {}),
    ...(has('spaceAbove') ? { spaceAbove: oneOf(o.spaceAbove, `${path}.spaceAbove`, CONTAINER_SPACES) } : {}),
    ...(has('spaceBelow') ? { spaceBelow: oneOf(o.spaceBelow, `${path}.spaceBelow`, CONTAINER_SPACES) } : {}),
    ...(has('align') ? { align: oneOf(o.align, `${path}.align`, CONTAINER_ALIGNMENTS) } : {}),
    ...(has('cardPadding') ? { cardPadding: oneOf(o.cardPadding, `${path}.cardPadding`, CARD_PADDINGS) } : {}),
    ...(has('cardGap') ? { cardGap: oneOf(o.cardGap, `${path}.cardGap`, CARD_GAPS) } : {}),
    ...(has('titleSize') ? { titleSize: oneOf(o.titleSize, `${path}.titleSize`, TEXT_SIZES) } : {}),
    ...(has('bodySize') ? { bodySize: oneOf(o.bodySize, `${path}.bodySize`, TEXT_SIZES) } : {}),
    ...(has('lineHeight') ? { lineHeight: oneOf(o.lineHeight, `${path}.lineHeight`, LINE_HEIGHTS) } : {}),
    ...(has('metaLayout') ? { metaLayout: oneOf(o.metaLayout, `${path}.metaLayout`, META_LAYOUTS) } : {}),
    ...(has('metaAlign') ? { metaAlign: oneOf(o.metaAlign, `${path}.metaAlign`, META_ALIGNMENTS) } : {}),
    ...(has('focalX') ? { focalX: int(o.focalX, `${path}.focalX`, 0, 100) } : {}),
    ...(has('focalY') ? { focalY: int(o.focalY, `${path}.focalY`, 0, 100) } : {}),
    ...(has('hidden') ? { hidden: bool(o.hidden, `${path}.hidden`) } : {}),
  };
}
const sectionMobile = (v: unknown, path: string, allowed: readonly (keyof SectionMobile)[]) =>
  sectionResponsive(v, path, allowed, 'mobile');

/**
 * SS-DEV-03D: layout constraints, stated rather than silently ignored. A
 * column count and a card variant only mean something in an even card grid:
 * the lead-grid layout composes a 12-column split of three card shapes, and
 * the list layout is a single column of compact rows.
 */
/**
 * SS-DEV-03D: reject configuration that the chosen layout cannot honour, so no
 * control is ever stored dead.
 *   grid      — the full card grid: every control applies.
 *   lead-grid — one lead card over a fixed secondary grid: the column count is
 *               fixed by that layout, but gaps and the card's own fields apply.
 *   list      — stacked compact rows: there is no grid and no card image, so
 *               grid, mobile columns/gaps, image and excerpt controls are all
 *               meaningless.
 */
function checkGridLayout(path: string, layout: string, grid?: SectionGrid, cards?: SectionCards, mobile?: SectionMobile) {
  if (layout === 'grid') return;
  const has = (o: object | undefined, k: string) => !!o && Object.hasOwn(o, k);
  if (has(grid, 'columns')) fail(`${path}.grid.columns`, `only applies to the card grid layout, not ${layout}`);
  if (has(cards, 'variant')) fail(`${path}.cards.variant`, `only applies to the card grid layout, not ${layout}`);
  if (layout !== 'list') return;
  for (const k of ['columns', 'gap'] as const) {
    if (has(grid, k)) fail(`${path}.grid.${k}`, 'does not apply to the list layout, which has no grid');
    if (has(mobile, k)) fail(`${path}.mobile.${k}`, 'does not apply to the list layout, which has no grid');
  }
  for (const k of ['aspect', 'showImage', 'showExcerpt'] as const) {
    if (has(cards, k)) fail(`${path}.cards.${k}`, 'does not apply to the list layout, whose rows carry no image or excerpt');
  }
}

/**
 * SS-DEV-03C: the shared section header. Optional throughout, like the
 * container, and narrowed per section type: a featured section shows a label
 * rather than a heading (so size and family do not apply), an article section
 * keeps `moreLink` as its view-all and adds the two lead-grid fields, and the
 * banner, global blocks and ad placements take no header at all.
 *
 * `viewAll` and `archiveCta` go through the same cta() validation as every
 * other site link, so an unsafe destination is rejected here too. Text stays
 * plain: text() rejects markup and control characters.
 */
function sectionHeader(v: unknown, path: string, allowed: readonly (keyof SectionHeaderConfig)[]): SectionHeaderConfig {
  const o = objOpt(v, path, [], allowed as unknown as string[]);
  const has = (key: keyof SectionHeaderConfig) => Object.hasOwn(o, key);
  const enumField = <K extends keyof SectionHeaderConfig>(key: K, values: readonly string[]) =>
    (has(key) ? { [key]: oneOf(o[key], `${path}.${key}`, values) } : {}) as Partial<SectionHeaderConfig>;
  return {
    ...enumField('layout', HEADER_LAYOUTS),
    ...enumField('size', HEADER_SIZES),
    ...enumField('font', HEADER_FONTS),
    ...enumField('align', HEADER_ALIGNMENTS),
    ...enumField('textRole', HEADER_TEXT_ROLES),
    // SS-DEV-04X-P01: independent colour roles, hex overrides and typography.
    ...enumField('headingColor', TEXT_COLOR_ROLES),
    ...enumField('eyebrowColor', TEXT_COLOR_ROLES),
    ...enumField('descriptionColor', TEXT_COLOR_ROLES),
    ...enumField('linkColor', TEXT_COLOR_ROLES),
    ...(has('headingHex') ? { headingHex: hexColor(o.headingHex, `${path}.headingHex`) } : {}),
    ...(has('eyebrowHex') ? { eyebrowHex: hexColor(o.eyebrowHex, `${path}.eyebrowHex`) } : {}),
    ...(has('descriptionHex') ? { descriptionHex: hexColor(o.descriptionHex, `${path}.descriptionHex`) } : {}),
    ...(has('linkHex') ? { linkHex: hexColor(o.linkHex, `${path}.linkHex`) } : {}),
    ...enumField('weight', TEXT_WEIGHTS),
    ...enumField('lineHeight', LINE_HEIGHTS),
    ...enumField('measure', TEXT_MEASURES),
    ...enumField('accentRole', HEADER_ACCENT_ROLES),
    ...(has('showEyebrow') ? { showEyebrow: bool(o.showEyebrow, `${path}.showEyebrow`) } : {}),
    ...(has('divider') ? { divider: bool(o.divider, `${path}.divider`) } : {}),
    ...(has('description') ? { description: text(o.description, `${path}.description`, 200) } : {}),
    ...(has('sidebarHeading') ? { sidebarHeading: text(o.sidebarHeading, `${path}.sidebarHeading`, 80) } : {}),
    ...(has('viewAll') ? { viewAll: cta(o.viewAll, `${path}.viewAll`) } : {}),
    ...(has('archiveCta') ? { archiveCta: cta(o.archiveCta, `${path}.archiveCta`) } : {}),
  };
}

function section(v: unknown, path: string): HomeSection {
  const type = oneOf((v as Obj | null)?.type, `${path}.type`, ['intro', 'featured', 'articles', 'featuredEvents', 'sportsGrid', 'upcomingEditions', 'editionTimeline', 'block', 'adSlot'] as const);
  // `container` is optional everywhere it is supported: only accepted as a key when the stored
  // document actually carries it, so earlier documents keep validating untouched.
  const hasContainer = !!v && typeof v === 'object' && Object.hasOwn(v as Obj, 'container');
  const containerFields: readonly (keyof SectionContainer)[] = containerFieldsFor(type);
  const containerKey = hasContainer && !(NO_CONTAINER_TYPES as readonly string[]).includes(type) ? ['container'] : [];
  // Same contract for `header`: accepted as a key only where it is supported
  // and only when the stored document carries it.
  const hasHeader = !!v && typeof v === 'object' && Object.hasOwn(v as Obj, 'header');
  const headerKey = hasHeader && !(NO_HEADER_TYPES as readonly string[]).includes(type) ? ['header'] : [];
  // SS-DEV-03D: cards, grid and mobile follow the same contract — accepted as
  // keys only where supported and only when the stored document carries them.
  const own = (key: string, unsupported: readonly string[]) =>
    !!v && typeof v === 'object' && Object.hasOwn(v as Obj, key) && !unsupported.includes(type) ? [key] : [];
  const cardsKey = own('cards', NO_CARD_TYPES);
  const gridKey = own('grid', NO_GRID_TYPES);
  const mobileKey = own('mobile', NO_CONTAINER_TYPES);
  const tabletKey = own('tablet', NO_CONTAINER_TYPES);
  // SS-DEV-03E: the same contract for `selection`, accepted only on the three
  // section types that have entities of their own to select.
  const selectionKey = !!v && typeof v === 'object' && Object.hasOwn(v as Obj, 'selection')
    && (SELECTION_TYPES as readonly string[]).includes(type) ? ['selection'] : [];
  const base = (keys: string[]) => {
    const o = obj(v, path, ['id', 'type', 'enabled', ...keys, ...containerKey, ...headerKey, ...cardsKey, ...gridKey, ...mobileKey, ...tabletKey, ...selectionKey]);
    const container = containerKey.length ? { container: sectionContainer(o.container, `${path}.container`, containerFields) } : {};
    const header = headerKey.length ? { header: sectionHeader(o.header, `${path}.header`, headerFieldsFor(type)) } : {};
    const cards = cardsKey.length ? { cards: sectionCards(o.cards, `${path}.cards`, cardFieldsFor(type), cardVariantsFor(type)) } : {};
    const grid = gridKey.length ? { grid: sectionGrid(o.grid, `${path}.grid`) } : {};
    const mobile = mobileKey.length ? { mobile: sectionMobile(o.mobile, `${path}.mobile`, mobileFieldsFor(type)) } : {};
    const tablet = tabletKey.length ? { tablet: sectionResponsive(o.tablet, `${path}.tablet`, tabletFieldsFor(type), 'tablet') } : {};
    const selection = selectionKey.length ? { selection: selectionFor(type, o.selection, `${path}.selection`)! } : {};
    // A mobile crop only means something when there is a background image to crop.
    if (container.container?.background?.kind !== 'image') {
      for (const k of ['focalX', 'focalY'] as const) {
        if (mobile.mobile && Object.hasOwn(mobile.mobile, k)) fail(`${path}.mobile.${k}`, 'only applies when this section has a background image');
        if (tablet.tablet && Object.hasOwn(tablet.tablet, k)) fail(`${path}.tablet.${k}`, 'only applies when this section has a background image');
      }
    }
    return { o, id: id(o.id, `${path}.id`), enabled: bool(o.enabled, `${path}.enabled`), ...container, ...header, ...cards, ...grid, ...tablet, ...mobile, ...selection };
  };
  switch (type) {
    case 'intro': { const legacy = !Object.hasOwn(v as Obj, 'appearance'); const { o, ...b } = base(['eyebrow', 'title', 'text', 'primaryCta', 'secondaryCta', ...(legacy ? [] : ['appearance'])]); return { ...b, type, eyebrow: text(o.eyebrow, `${path}.eyebrow`, 120), title: text(o.title, `${path}.title`, 200, true), text: text(o.text, `${path}.text`, 600), primaryCta: cta(o.primaryCta, `${path}.primaryCta`), secondaryCta: cta(o.secondaryCta, `${path}.secondaryCta`), ...(legacy ? {} : { appearance: introAppearance(o.appearance, `${path}.appearance`) }) }; }
    case 'featured': { const legacy = !Object.hasOwn(v as Obj, 'layout'); const { o, ...b } = base(['label', 'source', 'count', ...(legacy ? [] : ['layout'])]); const layout = legacy ? 'lead-grid' : oneOf(o.layout, `${path}.layout`, ['lead-grid', 'grid'] as const); checkGridLayout(path, layout, b.grid, b.cards, b.mobile); return { ...b, type, label: text(o.label, `${path}.label`, 60), source: source(o.source, `${path}.source`), count: int(o.count, `${path}.count`, 1, 4), ...(legacy ? {} : { layout }) }; }
    case 'articles': { const { o, ...b } = base(['eyebrow', 'title', 'layout', 'source', 'count', 'moreLink']); const layout = oneOf(o.layout, `${path}.layout`, ['lead-grid', 'grid', 'list'] as const); checkGridLayout(path, layout, b.grid, b.cards, b.mobile); return { ...b, type, eyebrow: text(o.eyebrow, `${path}.eyebrow`, 80), title: text(o.title, `${path}.title`, 120, true), layout, source: source(o.source, `${path}.source`), count: int(o.count, `${path}.count`, 1, 12), moreLink: cta(o.moreLink, `${path}.moreLink`) }; }
    case 'featuredEvents': case 'upcomingEditions': { const { o, ...b } = base(['eyebrow', 'title', 'count']); return { ...b, type, eyebrow: text(o.eyebrow, `${path}.eyebrow`, 80), title: text(o.title, `${path}.title`, 120, true), count: int(o.count, `${path}.count`, 1, 12) } as HomeSection; }
    case 'editionTimeline': { const { o, ...b } = base(['eyebrow', 'title', 'count']); return { ...b, type, eyebrow: text(o.eyebrow, `${path}.eyebrow`, 80), title: text(o.title, `${path}.title`, 120, true), count: int(o.count, `${path}.count`, 1, 12) } as HomeSection; }
    case 'sportsGrid': { const { o, ...b } = base(['eyebrow', 'title']); return { ...b, type, eyebrow: text(o.eyebrow, `${path}.eyebrow`, 80), title: text(o.title, `${path}.title`, 120, true) } as HomeSection; }
    // SS-DEV-04E: a block section may carry an editorial eyebrow and ask for
    // the editorial dress. Both are accepted as keys only when the stored
    // document actually carries them, so every document saved before this
    // phase validates and renders exactly as it did.
    case 'block': {
      const hasEyebrow = Object.hasOwn(v as Obj, 'eyebrow');
      const hasPresentation = Object.hasOwn(v as Obj, 'presentation');
      // SS-DEV-04X-P02 §7: this placement's override of the block's own dress.
      const hasAppearance = Object.hasOwn(v as Obj, 'appearance');
      const { o, ...b } = base(['blockId', ...(hasEyebrow ? ['eyebrow'] : []), ...(hasPresentation ? ['presentation'] : []), ...(hasAppearance ? ['appearance'] : [])]);
      const appearance = hasAppearance ? blockAppearanceOf(o.appearance, `${path}.appearance`) : {};
      return {
        ...b, type, blockId: id(o.blockId, `${path}.blockId`),
        ...(hasEyebrow ? { eyebrow: text(o.eyebrow, `${path}.eyebrow`, 80) } : {}),
        ...(hasPresentation ? { presentation: oneOf(o.presentation, `${path}.presentation`, CARD_PRESENTATIONS) } : {}),
        ...(Object.keys(appearance).length ? { appearance } : {}),
      };
    }
    case 'adSlot': { const { o, ...b } = base(['slot']); return { ...b, type, slot: oneOf(o.slot, `${path}.slot`, ['HOMEPAGE_TOP', 'HOMEPAGE_MIDDLE'] as const) }; }
  }
}


/**
 * SS-DEV-04X-P02 — the stored custom presets document.
 *
 * Validated against the union of every section type's fields, because a
 * preset may be saved from one type and applied to another; `applyAppearance`
 * narrows it to the destination at apply time and reports what it dropped.
 * The document holds appearance only: there is no id, type, content,
 * selection or link in the shape, so nothing here can carry content between
 * sections.
 */
export function validateCustomPresets(v: unknown): CustomPresetsConfig {
  const root = obj(v, 'presets', ['items']);
  const raw = root.items;
  if (!Array.isArray(raw)) fail('presets.items', 'must be a list');
  const list = raw as unknown[];
  if (list.length > MAX_CUSTOM_PRESETS) fail('presets.items', `holds at most ${MAX_CUSTOM_PRESETS} presets`);
  const seen = new Set<string>();
  const items = list.map((item, i) => {
    const path = `presets.items[${i}]`;
    // The stamps are written by the server on save, so a preset sent by the
    // editor carries only its id, name and appearance.
    const o = objOpt(item, path, ['id', 'name', 'appearance'], ['updatedBy', 'updatedAt']);
    const presetId = id(o.id, `${path}.id`);
    if (seen.has(presetId)) fail(`${path}.id`, 'is used by another preset');
    seen.add(presetId);
    const a = objOpt(o.appearance, `${path}.appearance`, [], ['container', 'header', 'cards', 'grid', 'tablet', 'mobile']);
    const has = (k: string) => Object.hasOwn(a, k);
    const appearance = {
      ...(has('container') ? { container: sectionContainer(a.container, `${path}.appearance.container`, CONTAINER_FIELDS) } : {}),
      ...(has('header') ? { header: sectionHeader(a.header, `${path}.appearance.header`, ALL_HEADER_FIELDS as readonly (keyof SectionHeaderConfig)[]) } : {}),
      ...(has('cards') ? { cards: sectionCards(a.cards, `${path}.appearance.cards`, ALL_CARD_FIELDS as readonly (keyof SectionCards)[], ALL_CARD_VARIANTS) } : {}),
      ...(has('grid') ? { grid: sectionGrid(a.grid, `${path}.appearance.grid`) } : {}),
      ...(has('tablet') ? { tablet: sectionResponsive(a.tablet, `${path}.appearance.tablet`, MOBILE_FIELDS, 'tablet') } : {}),
      ...(has('mobile') ? { mobile: sectionResponsive(a.mobile, `${path}.appearance.mobile`, MOBILE_FIELDS, 'mobile') } : {}),
    };
    return {
      id: presetId,
      name: text(o.name, `${path}.name`, 60, true),
      appearance,
      ...(o.updatedBy === undefined ? {} : { updatedBy: text(o.updatedBy, `${path}.updatedBy`, 120) }),
      ...(o.updatedAt === undefined ? {} : { updatedAt: text(o.updatedAt, `${path}.updatedAt`, 40) }),
    };
  });
  return { items };
}

export function validateHomepage(v: unknown): HomepageConfig {
  const o = obj(v, 'homepage', ['sections']);
  const sections = uniqueIds(arr(o.sections, 'homepage.sections', 30).map((s, i) => section(s, `homepage.sections[${i}]`)), 'homepage.sections');
  for (const slot of ['HOMEPAGE_TOP', 'HOMEPAGE_MIDDLE']) if (sections.filter((s) => s.type === 'adSlot' && s.slot === slot).length > 1) fail('homepage.sections', `ad slot ${slot} can be placed only once`);
  return { sections };
}

/**
 * SS-DEV-04X-P02 §7 — a global block's dress, validated once for both the
 * block document and a homepage placement's override of it.
 */
function blockResponsive(v: unknown, path: string): BlockResponsive {
  const o = objOpt(v, path, [], [...BLOCK_RESPONSIVE_FIELDS]);
  const out: Record<string, unknown> = {};
  if (Object.hasOwn(o, 'padding')) out.padding = oneOf(o.padding, `${path}.padding`, CARD_PADDINGS);
  if (Object.hasOwn(o, 'align')) out.align = oneOf(o.align, `${path}.align`, CONTAINER_ALIGNMENTS);
  if (Object.hasOwn(o, 'titleSize')) out.titleSize = oneOf(o.titleSize, `${path}.titleSize`, TEXT_SIZES);
  if (Object.hasOwn(o, 'bodySize')) out.bodySize = oneOf(o.bodySize, `${path}.bodySize`, TEXT_SIZES);
  return out as BlockResponsive;
}

export function blockAppearanceOf(v: unknown, path: string): BlockAppearance {
  const o = objOpt(v, path, [], [...BLOCK_APPEARANCE_FIELDS]);
  const has = (k: string) => Object.hasOwn(o, k);
  const out: Record<string, unknown> = {};
  if (has('surface')) out.surface = oneOf(o.surface, `${path}.surface`, BLOCK_SURFACES);
  for (const k of ['surfaceColor', 'textColor', 'accentColor', 'borderColor'] as const) {
    if (has(k)) out[k] = hexColor(o[k], `${path}.${k}`);
  }
  if (has('titleSize')) out.titleSize = oneOf(o.titleSize, `${path}.titleSize`, TEXT_SIZES);
  if (has('titleWeight')) out.titleWeight = oneOf(o.titleWeight, `${path}.titleWeight`, TEXT_WEIGHTS);
  if (has('bodySize')) out.bodySize = oneOf(o.bodySize, `${path}.bodySize`, TEXT_SIZES);
  if (has('lineHeight')) out.lineHeight = oneOf(o.lineHeight, `${path}.lineHeight`, LINE_HEIGHTS);
  if (has('align')) out.align = oneOf(o.align, `${path}.align`, CONTAINER_ALIGNMENTS);
  if (has('measure')) out.measure = oneOf(o.measure, `${path}.measure`, TEXT_MEASURES);
  if (has('padding')) out.padding = oneOf(o.padding, `${path}.padding`, CARD_PADDINGS);
  if (has('border')) out.border = oneOf(o.border, `${path}.border`, CARD_BORDERS);
  if (has('radius')) out.radius = oneOf(o.radius, `${path}.radius`, CARD_RADII);
  if (has('shadow')) out.shadow = oneOf(o.shadow, `${path}.shadow`, CARD_SHADOWS);
  if (has('ctaStyle')) out.ctaStyle = oneOf(o.ctaStyle, `${path}.ctaStyle`, CTA_STYLES);
  if (has('ctaSize')) out.ctaSize = oneOf(o.ctaSize, `${path}.ctaSize`, CTA_SIZES);
  if (has('mobile')) {
    const m = blockResponsive(o.mobile, `${path}.mobile`);
    if (Object.keys(m).length) out.mobile = m;
  }
  return out as BlockAppearance;
}

/**
 * SS-DEV-04X-P02 §5 — the header appearance groups.
 *
 * Every field is optional and every value comes from a closed vocabulary or is
 * a validated #rrggbb colour, so a stored document can never carry a value the
 * renderer would not recognise, and an absent group is stored as nothing at
 * all rather than as a set of defaults.
 */
function headerResponsive(v: unknown, path: string): HeaderResponsive {
  const o = objOpt(v, path, [], [...HEADER_RESPONSIVE_FIELDS]);
  const has = (k: string) => Object.hasOwn(o, k);
  const out: Record<string, unknown> = {};
  if (has('height')) out.height = oneOf(o.height, `${path}.height`, HEADER_HEIGHTS);
  if (has('padding')) out.padding = oneOf(o.padding, `${path}.padding`, HEADER_PADDINGS);
  if (has('brandSize')) out.brandSize = oneOf(o.brandSize, `${path}.brandSize`, BRAND_SIZES);
  if (has('navSize')) out.navSize = oneOf(o.navSize, `${path}.navSize`, NAV_SIZES);
  if (has('navSpacing')) out.navSpacing = oneOf(o.navSpacing, `${path}.navSpacing`, NAV_SPACINGS);
  return out as HeaderResponsive;
}

function headerAppearanceOf(v: unknown, path: string): HeaderAppearance {
  const o = objOpt(v, path, [], [...HEADER_APPEARANCE_FIELDS]);
  const has = (k: string) => Object.hasOwn(o, k);
  const out: Record<string, unknown> = { ...headerResponsive(
    Object.fromEntries(HEADER_RESPONSIVE_FIELDS.filter((k) => has(k)).map((k) => [k, o[k]])), path) };
  if (has('surface')) out.surface = oneOf(o.surface, `${path}.surface`, HEADER_SURFACES);
  for (const k of ['surfaceColor', 'textColor', 'accentColor', 'borderColor', 'dropdownSurfaceColor', 'dropdownTextColor', 'announcementSurfaceColor', 'announcementTextColor'] as const) {
    if (has(k)) out[k] = hexColor(o[k], `${path}.${k}`);
  }
  if (has('navWeight')) out.navWeight = oneOf(o.navWeight, `${path}.navWeight`, TEXT_WEIGHTS);
  if (has('navCase')) out.navCase = oneOf(o.navCase, `${path}.navCase`, NAV_CASES);
  if (has('activeStyle')) out.activeStyle = oneOf(o.activeStyle, `${path}.activeStyle`, NAV_ACTIVE_STYLES);
  if (has('hoverStyle')) out.hoverStyle = oneOf(o.hoverStyle, `${path}.hoverStyle`, NAV_HOVER_STYLES);
  if (has('divider')) out.divider = oneOf(o.divider, `${path}.divider`, HEADER_DIVIDERS);
  if (has('dropdownSurface')) out.dropdownSurface = oneOf(o.dropdownSurface, `${path}.dropdownSurface`, DROPDOWN_SURFACES);
  if (has('mobile')) {
    const m = headerResponsive(o.mobile, `${path}.mobile`);
    if (Object.keys(m).length) out.mobile = m;
  }
  return out as HeaderAppearance;
}

export function validateNavigation(v: unknown): NavigationConfig {
  const o = objOpt(v, 'navigation', ['items'], ['appearance']);
  const items = uniqueIds(arr(o.items, 'navigation.items', 12).map((raw, i) => {
    const p = `navigation.items[${i}]`;
    const x = obj(raw, p, ['id', 'kind', 'label', 'mobileLabel', 'href', 'icon', 'desktop', 'mobile', 'newTab']);
    const kind = oneOf(x.kind, `${p}.kind`, ['sportsMenu', 'link'] as const);
    const href = checkHref(x.href, `${p}.href`);
    return { id: id(x.id, `${p}.id`), kind, label: text(x.label, `${p}.label`, 40, true), mobileLabel: text(x.mobileLabel, `${p}.mobileLabel`, 60), href, icon: oneOf(x.icon, `${p}.icon`, ['none', 'search'] as const), desktop: bool(x.desktop, `${p}.desktop`), mobile: bool(x.mobile, `${p}.mobile`), newTab: bool(x.newTab, `${p}.newTab`) && isExternal(href) };
  }), 'navigation.items');
  if (items.filter((i) => i.kind === 'sportsMenu').length > 1) fail('navigation.items', 'only one sports menu');
  if (!Object.hasOwn(o, 'appearance')) return { items };
  const appearance = headerAppearanceOf(o.appearance, 'navigation.appearance');
  // An empty group is stored as nothing, so a reset header is byte-identical
  // to one that was never configured.
  return Object.keys(appearance).length ? { items, appearance } : { items };
}

/** SS-DEV-04X-P02 §6 — the footer's appearance group. */
function footerResponsive(v: unknown, path: string): FooterResponsive {
  const o = objOpt(v, path, [], [...FOOTER_RESPONSIVE_FIELDS]);
  const out: Record<string, unknown> = {};
  if (Object.hasOwn(o, 'columns')) out.columns = oneOfNumber(o.columns, `${path}.columns`, [1, 2] as const);
  if (Object.hasOwn(o, 'gap')) out.gap = oneOf(o.gap, `${path}.gap`, FOOTER_GAPS);
  if (Object.hasOwn(o, 'align')) out.align = oneOf(o.align, `${path}.align`, CONTAINER_ALIGNMENTS);
  return out as FooterResponsive;
}

function footerAppearanceOf(v: unknown, path: string): FooterAppearance {
  const o = objOpt(v, path, [], [...FOOTER_APPEARANCE_FIELDS]);
  const has = (k: string) => Object.hasOwn(o, k);
  const out: Record<string, unknown> = {};
  if (has('surface')) out.surface = oneOf(o.surface, `${path}.surface`, FOOTER_SURFACES);
  for (const k of ['surfaceColor', 'textColor', 'accentColor', 'borderColor'] as const) {
    if (has(k)) out[k] = hexColor(o[k], `${path}.${k}`);
  }
  if (has('columns')) out.columns = oneOfNumber(o.columns, `${path}.columns`, FOOTER_COLUMN_COUNTS);
  if (has('gap')) out.gap = oneOf(o.gap, `${path}.gap`, FOOTER_GAPS);
  if (has('padding')) out.padding = oneOf(o.padding, `${path}.padding`, CONTAINER_PADDINGS);
  if (has('divider')) out.divider = oneOf(o.divider, `${path}.divider`, HEADER_DIVIDERS);
  if (has('headingSize')) out.headingSize = oneOf(o.headingSize, `${path}.headingSize`, TEXT_SIZES);
  if (has('headingWeight')) out.headingWeight = oneOf(o.headingWeight, `${path}.headingWeight`, TEXT_WEIGHTS);
  if (has('linkSize')) out.linkSize = oneOf(o.linkSize, `${path}.linkSize`, TEXT_SIZES);
  if (has('linkSpacing')) out.linkSpacing = oneOf(o.linkSpacing, `${path}.linkSpacing`, FOOTER_GAPS);
  if (has('brandSize')) out.brandSize = oneOf(o.brandSize, `${path}.brandSize`, BRAND_SIZES);
  if (has('taglineSize')) out.taglineSize = oneOf(o.taglineSize, `${path}.taglineSize`, TEXT_SIZES);
  if (has('socialSize')) out.socialSize = oneOf(o.socialSize, `${path}.socialSize`, SOCIAL_SIZES);
  if (has('socialStyle')) out.socialStyle = oneOf(o.socialStyle, `${path}.socialStyle`, SOCIAL_STYLES);
  if (has('mobile')) {
    const m = footerResponsive(o.mobile, `${path}.mobile`);
    if (Object.keys(m).length) out.mobile = m;
  }
  return out as FooterAppearance;
}

export function validateFooter(v: unknown): FooterConfig {
  const o = objOpt(v, 'footer', ['tagline', 'notes', 'copyright', 'statusText', 'columns', 'social'], ['appearance']);
  const columns = uniqueIds(arr(o.columns, 'footer.columns', 6).map((raw, i) => {
    const p = `footer.columns[${i}]`;
    const c = obj(raw, p, ['id', 'title', 'enabled', 'kind', 'sportsCount', 'links']);
    const kind = oneOf(c.kind, `${p}.kind`, ['links', 'sports'] as const);
    const links = uniqueIds(arr(c.links, `${p}.links`, 12).map((rl, j) => {
      const lp = `${p}.links[${j}]`;
      const l = obj(rl, lp, ['id', 'label', 'href', 'enabled', 'kind', 'system']);
      const lkind = oneOf(l.kind, `${lp}.kind`, ['link', 'privacyChoices'] as const);
      return { id: id(l.id, `${lp}.id`), label: text(l.label, `${lp}.label`, 60, true), href: lkind === 'privacyChoices' ? '' : checkHref(l.href, `${lp}.href`), enabled: bool(l.enabled, `${lp}.enabled`), kind: lkind, system: bool(l.system, `${lp}.system`) };
    }), `${p}.links`);
    return { id: id(c.id, `${p}.id`), title: text(c.title, `${p}.title`, 60, true), enabled: bool(c.enabled, `${p}.enabled`), kind, sportsCount: kind === 'sports' ? int(c.sportsCount, `${p}.sportsCount`, 1, 20) : 0, links };
  }), 'footer.columns');
  const social = arr(o.social, 'footer.social', SOCIAL_PLATFORMS.length).map((rs, i) => {
    const p = `footer.social[${i}]`;
    const s = obj(rs, p, ['platform', 'url', 'enabled']);
    const url = checkHref(s.url, `${p}.url`);
    if (!isExternal(url)) fail(`${p}.url`, 'must be an https:// profile URL');
    return { platform: oneOf(s.platform, `${p}.platform`, SOCIAL_PLATFORMS), url, enabled: bool(s.enabled, `${p}.enabled`) };
  });
  if (new Set(social.map((s) => s.platform)).size !== social.length) fail('footer.social', 'each platform once');
  const appearance = Object.hasOwn(o, 'appearance') ? footerAppearanceOf(o.appearance, 'footer.appearance') : {};
  return {
    tagline: text(o.tagline, 'footer.tagline', 400), notes: arr(o.notes, 'footer.notes', 3).map((n, i) => text(n, `footer.notes[${i}]`, 160)),
    copyright: text(o.copyright, 'footer.copyright', 300), statusText: text(o.statusText, 'footer.statusText', 60), columns, social,
    // An empty group is stored as nothing: a reset footer is byte-identical
    // to one that was never configured.
    ...(Object.keys(appearance).length ? { appearance } : {}),
  };
}

function windowed(o: Obj, p: string) {
  const startAt = iso(o.startAt, `${p}.startAt`), endAt = iso(o.endAt, `${p}.endAt`);
  if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) fail(`${p}.endAt`, 'must be after the start');
  return { startAt, endAt };
}

export function validateAnnouncements(v: unknown): AnnouncementsConfig {
  const o = obj(v, 'announcements', ['items']);
  return { items: uniqueIds(arr(o.items, 'announcements.items', 20).map((raw, i) => {
    const p = `announcements.items[${i}]`;
    // `label` is optional (SS-DEV-04B): a document saved before it still validates.
    const a = objOpt(raw, p, ['id', 'enabled', 'variant', 'text', 'href', 'articleId', 'priority', 'startAt', 'endAt'], ['label']);
    const articleId = typeof a.articleId === 'string' && (a.articleId === '' || ARTICLE_ID.test(a.articleId)) ? a.articleId : fail(`${p}.articleId`, 'must be an article id or empty');
    return { id: id(a.id, `${p}.id`), enabled: bool(a.enabled, `${p}.enabled`), variant: oneOf(a.variant, `${p}.variant`, ['breaking', 'info'] as const), text: text(a.text, `${p}.text`, 200, true), href: checkHref(a.href, `${p}.href`, { allowEmpty: true }), articleId, priority: int(a.priority, `${p}.priority`, 0, 100), ...windowed(a, p),
      // Optional (SS-DEV-04B). Absent or empty keeps the variant's own wording.
      ...(a.label === undefined || a.label === '' ? {} : { label: text(a.label, `${p}.label`, 24) }) };
  }), 'announcements.items') };
}

export function validateBlocks(v: unknown): BlocksConfig {
  const o = obj(v, 'blocks', ['items']);
  return { items: uniqueIds(arr(o.items, 'blocks.items', 30).map((raw, i) => {
    const p = `blocks.items[${i}]`;
    const b = objOpt(raw, p, ['id', 'name', 'type', 'enabled', 'title', 'text', 'cta', 'articleId', 'placements', 'startAt', 'endAt'], ['appearance']);
    const appearance = Object.hasOwn(b, 'appearance') ? blockAppearanceOf(b.appearance, `${p}.appearance`) : {};
    const type = oneOf(b.type, `${p}.type`, ['message', 'cta', 'featuredStory'] as const);
    const ctaLink = cta(b.cta, `${p}.cta`);
    if (type === 'cta' && !ctaLink) fail(`${p}.cta`, 'a call-to-action block needs a button');
    const articleId = typeof b.articleId === 'string' && (b.articleId === '' || ARTICLE_ID.test(b.articleId)) ? b.articleId : fail(`${p}.articleId`, 'must be an article id or empty');
    if (type === 'featuredStory' && !articleId) fail(`${p}.articleId`, 'choose the featured article');
    const placements = arr(b.placements, `${p}.placements`, BLOCK_PLACEMENTS.length).map((x, j) => oneOf(x, `${p}.placements[${j}]`, BLOCK_PLACEMENTS));
    return { id: id(b.id, `${p}.id`), name: text(b.name, `${p}.name`, 80, true), type, enabled: bool(b.enabled, `${p}.enabled`), title: text(b.title, `${p}.title`, 120, type !== 'featuredStory'), text: text(b.text, `${p}.text`, 500), cta: type === 'cta' ? ctaLink : null, articleId: type === 'featuredStory' ? articleId : '', placements: [...new Set(placements)], ...windowed(b, p), ...(Object.keys(appearance).length ? { appearance } : {}) };
  }), 'blocks.items') };
}

export const VALIDATORS: { [A in SiteArea]: (v: unknown) => SiteExperienceDocs[A] } = {
  homepage: validateHomepage, navigation: validateNavigation, footer: validateFooter, announcements: validateAnnouncements, blocks: validateBlocks,
};

/** Validates a document for an area; returns the error message instead of throwing. */
export function checkDocument<A extends SiteArea>(area: A, doc: unknown): { ok: true; value: SiteExperienceDocs[A]; error?: undefined } | { ok: false; error: string; value?: undefined } {
  try { return { ok: true, value: VALIDATORS[area](doc) }; } catch (e) { if (e instanceof ConfigError) return { ok: false, error: e.message }; throw e; }
}
