/**
 * Site Experience (PHASE F.1): the structured, validated configuration of the
 * site-wide presentation areas editors control from the CMS. Each area is one
 * JSON document with draft / published / scheduled versions (Prisma model
 * SiteExperience). This is a structured news CMS, not a page builder: only
 * the section types, sources, layouts and link kinds below exist.
 */

export const SITE_AREAS = ['homepage', 'navigation', 'footer', 'announcements', 'blocks'] as const;
export type SiteArea = (typeof SITE_AREAS)[number];

// ── Homepage ──
export type AutoSource =
  | { kind: 'latest' }
  | { kind: 'sport'; value: string } // "<sportSlug>" or "<sportSlug>/<groupSlug>" (one group of the sport)
  | { kind: 'event'; value: string } // "<sportSlug>/<eventSlug>"
  | { kind: 'type'; value: string }; // article type (category)

/**
 * Narrowing rules for the automatic query (SS-DEV-02C, Batch 1).
 *
 * Semantics, fixed and deliberate:
 *   - Selections WITHIN one field are OR'd   (sports: [a, b] -> a or b).
 *   - Separate fields are AND'd              (sports AND articleTypes).
 *   - Filters narrow the AUTOMATIC query only. They never apply to manually
 *     chosen articles, which is the behaviour that existed before filters and
 *     is preserved on purpose: an editor's explicit pick is not silently
 *     dropped because it falls outside the section's query. Use `exclude` to
 *     remove an article from every path.
 * Every field is optional; a query with none behaves exactly as before.
 */
export interface SourceFilters {
  /** Sport slugs. */
  sports?: string[];
  /** "<sport>/<group>" — one group of a sport, with the same membership as its landing page. */
  groups?: string[];
  /** "<sport>/<event>". */
  events?: string[];
  /** "<sport>/<event>/<year>". */
  editions?: string[];
  /** Article type (category) names. */
  articleTypes?: string[];
  /** Author ids. */
  authors?: string[];
  /** Absolute publication window, ISO date (inclusive from / exclusive to). */
  publishedAfter?: string;
  publishedBefore?: string;
  /** Relative window, in days back from now. Combined with the absolute window as AND. */
  publishedWithinDays?: number;
}

/**
 * Removals. Exclusions are absolute: they override the automatic query AND
 * manual selections, so an excluded article can never appear in a section.
 */
export interface SourceExclusions {
  articleIds?: string[];
  sports?: string[];
  /** "<sport>/<event>". */
  events?: string[];
  articleTypes?: string[];
}

/**
 * Ordering of the automatic query (SS-DEV-02D, Batch 2). Every mode carries a
 * deterministic tie-break on id, so equal sort values never reorder between
 * requests. `manual` keeps the editor's `articleIds` order for the chosen
 * articles and appends automatic backfill newest-first; it adds no second
 * selection field.
 */
export const SOURCE_SORTS = ['newest', 'oldest', 'recently_updated', 'title_az', 'manual'] as const;
export type SourceSort = (typeof SOURCE_SORTS)[number];

/**
 * Content policies (SS-DEV-02E, Batch 3). Every policy is optional and its
 * default is the behaviour that existed before this batch, so no stored
 * configuration changes meaning.
 */

/**
 * How a section interacts with the page-wide set of articles already shown.
 * Each policy states what it READS from that set and what it CONTRIBUTES.
 *
 *   page    reads and contributes  — the default, unchanged behaviour
 *   section does not read, but contributes: "I may repeat what came before,
 *           but later sections should not repeat me"
 *   none    neither reads nor contributes: invisible to the rest of the page
 *
 * Within one section an article never appears twice under any policy: the
 * query returns each article once however many of its sources match, and a
 * manual pick is never also used as automatic fill.
 */
export const DEDUPE_POLICIES = ['page', 'section', 'none'] as const;
export type DedupePolicy = (typeof DEDUPE_POLICIES)[number];

/**
 * What happens when a manual pick is not available (unpublished, hidden,
 * excluded, or rejected by strict filtering). This governs REPLACEMENT only.
 * The automatic filling that `mixed` mode performs by design is intentional,
 * not replacement, and is never suppressed by this policy.
 *
 *   backfill     replace it from the automatic query — the default, unchanged
 *   leave_gap    keep the picks that are available, replace nothing
 *   hide_section drop the section when it ends up below its requested count
 */
export const FALLBACK_POLICIES = ['backfill', 'leave_gap', 'hide_section'] as const;
export type FallbackPolicy = (typeof FALLBACK_POLICIES)[number];

/** What a section with no articles does. `hide` is the default and the previous behaviour. */
export type EmptyStatePolicy = { kind: 'hide' } | { kind: 'message'; text: string };

/**
 * Whether the automatic source and filters also apply to manual picks.
 *
 *   independent the default: filters narrow the automatic query only, so an
 *               editor's explicit pick is never dropped for failing them
 *   strict      a pick must also satisfy the section's sources and filters
 *
 * Exclusions and public eligibility apply in BOTH modes, always.
 */
export const MANUAL_FILTERING = ['independent', 'strict'] as const;
export type ManualFiltering = (typeof MANUAL_FILTERING)[number];

export interface ArticleSource {
  /** manual = only the chosen articles; auto = the query; mixed = chosen first, then the query fills the rest. */
  mode: 'auto' | 'manual' | 'mixed';
  auto: AutoSource;
  articleIds: string[];
  /**
   * Several automatic sources, combined with OR. When present and non-empty it
   * REPLACES `auto` for querying; `auto` is kept so existing documents, and
   * editors that only ever set one source, keep working unchanged.
   */
  sources?: AutoSource[];
  filters?: SourceFilters;
  exclude?: SourceExclusions;
  /** Ordering of the automatic query. Absent means `newest`, the long-standing default. */
  sort?: SourceSort;
  /**
   * How many of this query's own results to skip before filling the section,
   * 0-50. The window is taken from the ordered, filtered, exclusion-applied
   * result; page-wide deduplication then applies to what remains. The
   * section's `count` stays the only content limit.
   */
  offset?: number;
  /** Interaction with the page-wide seen set. Absent means `page`. */
  dedupe?: DedupePolicy;
  /** Replacement of unavailable manual picks. Absent means `backfill`. */
  fallback?: FallbackPolicy;
  /** What an empty section does. Absent means hide. */
  emptyState?: EmptyStatePolicy;
  /** Whether filters apply to manual picks. Absent means `independent`. */
  manualFiltering?: ManualFiltering;
}

interface SectionBase { id: string; enabled: boolean }
export const INTRO_STYLES = ['editorial', 'stadium', 'bottom-caption', 'right-focus', 'glass', 'framed', 'split', 'spotlight', 'amber', 'minimal'] as const;
export interface IntroAppearance {
  mediaId: string;
  style: (typeof INTRO_STYLES)[number];
  focalX: number; focalY: number;
  mobileFocalX: number; mobileFocalY: number;
  zoom: number;
  overlay: number;
  height: 'compact' | 'standard' | 'tall';
  /** Exact banner height in px; overrides the `height` preset when set. Phones use mobileHeightPx. */
  heightPx?: number;
  mobileHeightPx?: number;
  textSize: 'compact' | 'standard' | 'large';
  align: 'preset' | 'left' | 'center' | 'right';
  vertical: 'preset' | 'top' | 'center' | 'bottom';
  width: 'narrow' | 'medium' | 'wide';
  /** Banner box on the public page: inside the site column (default) or edge to edge. */
  bannerWidth?: 'contained' | 'full';
}

/* ── SS-DEV-03B: shared section container ──────────────────────────────────
 * Appearance of the box a section sits in, shared by every section type that
 * renders its own <section> element. Deliberately named `container`, not
 * `appearance`: `intro.appearance` already holds IntroAppearance (the banner
 * interior), and the two must not collide. Every field is optional, and an
 * absent field means "whatever the renderer already does", so a document
 * saved before this existed renders byte-identically.
 *
 * Values are enumerated, never free text: the renderer turns them into
 * data-* attributes matched by SectionShell.module.css, so no CSS, class name
 * or length is ever composed from stored configuration. */
export const CONTAINER_WIDTHS = ['contained', 'wide', 'full'] as const;
export const CONTAINER_ALIGNMENTS = ['left', 'center'] as const;
export const CONTAINER_SPACES = ['none', 'tight', 'normal', 'loose'] as const;
export const CONTAINER_PADDINGS = ['none', 'compact', 'normal', 'spacious'] as const;
export const CONTAINER_BORDERS = ['none', 'hairline', 'standard'] as const;
export const CONTAINER_RADII = ['none', 'md', 'lg', 'xl'] as const;
export const CONTAINER_SHADOWS = ['none', 'sm', 'md'] as const;
/* ── SS-DEV-03D: section background and surface ────────────────────────────
 * Stored inside `container`, because it describes the same box. `kind` is the
 * one authoritative field for what the background is: a theme surface role, or
 * a Media Library image. The image controls reuse IntroAppearance's names,
 * ranges and meanings exactly, without touching its configuration contract. */
export const BACKGROUND_KINDS = ['surface', 'subtle', 'inverse', 'accent', 'image'] as const;
export const BACKGROUND_GRADIENTS = ['none', 'warm', 'cool', 'fade'] as const;
export interface SectionBackground {
  kind: (typeof BACKGROUND_KINDS)[number];
  /** A safe, enumerated gradient wash over the surface or image. */
  gradient?: (typeof BACKGROUND_GRADIENTS)[number];
  /** Required when kind is 'image'; validated against Media Library on save. */
  mediaId?: string;
  focalX?: number; focalY?: number;
  /** Scrim over an image, 25–90, as IntroAppearance.overlay. */
  overlay?: number;
  /** Image zoom, 100–160, as IntroAppearance.zoom. */
  zoom?: number;
}

export interface SectionContainer {
  /** Inside the site column (default), out to the viewport gutters, or edge to edge. */
  width?: (typeof CONTAINER_WIDTHS)[number];
  background?: SectionBackground;
  align?: (typeof CONTAINER_ALIGNMENTS)[number];
  /** Gap to the section above. Sibling margins collapse, so this never adds to the page rhythm. */
  spaceAbove?: (typeof CONTAINER_SPACES)[number];
  /** Gap to the section below. Replaces the page rhythm on the same property. */
  spaceBelow?: (typeof CONTAINER_SPACES)[number];
  padding?: (typeof CONTAINER_PADDINGS)[number];
  border?: (typeof CONTAINER_BORDERS)[number];
  radius?: (typeof CONTAINER_RADII)[number];
  shadow?: (typeof CONTAINER_SHADOWS)[number];
}
/** Container fields an intro banner accepts: IntroAppearance owns the rest. */
export const INTRO_CONTAINER_FIELDS = ['spaceAbove', 'spaceBelow'] as const;
/**
 * Section types with no container configuration at all. SS-DEV-03D: a global
 * block now takes the shared container, which wraps it without touching its
 * interior; an ad placement is deliberately left alone.
 */
export const NO_CONTAINER_TYPES = ['adSlot'] as const;

/* ── SS-DEV-03D: cards and items ───────────────────────────────────────────
 * Which card shape a section uses and which pieces of metadata it shows. The
 * fields a type accepts are exactly the ones its card can honour, so the CMS
 * never shows a control that does nothing. Absent means "as today". */
export const CARD_VARIANTS = ['auto', 'lead', 'standard', 'compact'] as const;
export const CARD_ASPECTS = ['auto', 'square', '4-3', '16-9'] as const;
/**
 * SS-DEV-04C: how an article card is dressed, not what it contains.
 *   classic   — the boxed card the site has always rendered (the default).
 *   editorial — the Signature Editorial treatment: no box, image-led, serif
 *               headline, hairline rules, semantic surfaces.
 * Absent means `classic`, so a document saved before this field renders
 * byte-identically and every non-homepage consumer is untouched.
 */
export const CARD_PRESENTATIONS = ['classic', 'editorial'] as const;
/**
 * SS-DEV-04E: how an EVENT card is dressed. A separate value list from
 * `CARD_VARIANTS`, which names the shapes an *article* card takes, because the
 * two cards have nothing in common beyond the field key.
 *   classic — the bordered information panel the site has always rendered.
 *   overlay — the premium image-led card: photography, a gradient scrim and
 *             the title over it; a typographic plate when no eligible image
 *             exists, which is the normal case today.
 * Absent means `classic`, so a stored document renders byte-identically and
 * the event cards on `/events/`, a sport hub and an event page — which pass no
 * `cards` at all — are untouched.
 */
export const EVENT_CARD_VARIANTS = ['classic', 'overlay'] as const;
export interface SectionCards {
  /** Article cards: 'auto' keeps the variant the layout already chooses.
   *  Event cards (SS-DEV-04E): `classic` or `overlay`. */
  variant?: (typeof CARD_VARIANTS)[number] | (typeof EVENT_CARD_VARIANTS)[number];
  /** Article cards (SS-DEV-04C): the dress, not the contents. Absent = classic. */
  presentation?: (typeof CARD_PRESENTATIONS)[number];
  aspect?: (typeof CARD_ASPECTS)[number];
  showImage?: boolean;
  showExcerpt?: boolean;
  showAuthor?: boolean;
  showDate?: boolean;
  showReadingTime?: boolean;
  showSport?: boolean;
  showType?: boolean;
  /** Event cards and edition cards. */
  showDescription?: boolean;
  showVenue?: boolean;
  /** Sport tiles. */
  showTagline?: boolean;
  showEventCount?: boolean;
  showArticleCount?: boolean;
  /** Edition cards. */
  showPurse?: boolean;
  showDates?: boolean;
}
export const ARTICLE_CARD_FIELDS = ['presentation', 'variant', 'aspect', 'showImage', 'showExcerpt', 'showAuthor', 'showDate', 'showReadingTime', 'showSport', 'showType'] as const;
/** SS-DEV-04E: `variant` chooses classic or overlay; `showImage` suppresses
 *  the photography inside the overlay without leaving the variant. */
export const EVENT_CARD_FIELDS = ['variant', 'showImage', 'showDescription', 'showVenue'] as const;
export const SPORT_TILE_FIELDS = ['showTagline', 'showEventCount', 'showArticleCount'] as const;
export const EDITION_CARD_FIELDS = ['showVenue', 'showPurse', 'showDates'] as const;
/** SS-DEV-04D: a timeline card is an edition card that can also carry editorial photography. */
export const TIMELINE_CARD_FIELDS = ['showImage', 'showVenue', 'showPurse', 'showDates'] as const;

/* ── SS-DEV-03D: grid and responsive ───────────────────────────────────────
 * `columns` is the desktop intent; the existing Tailwind ladder keeps tablet
 * responsive on its own. `mobile` overrides a narrow, named set below the
 * small breakpoint, through media queries only — never by changing what the
 * server renders, which would break the layout cache. */
export const GRID_COLUMNS = [2, 3, 4] as const;
export const GRID_GAPS = ['tight', 'normal', 'loose'] as const;
export interface SectionGrid {
  columns?: (typeof GRID_COLUMNS)[number];
  gap?: (typeof GRID_GAPS)[number];
}
export const MOBILE_COLUMNS = [1, 2] as const;
export interface SectionMobile {
  columns?: (typeof MOBILE_COLUMNS)[number];
  gap?: (typeof GRID_GAPS)[number];
  padding?: (typeof CONTAINER_PADDINGS)[number];
  spaceAbove?: (typeof CONTAINER_SPACES)[number];
  spaceBelow?: (typeof CONTAINER_SPACES)[number];
  align?: (typeof CONTAINER_ALIGNMENTS)[number];
  /** Background image crop on phones, as IntroAppearance.mobileFocalX/Y. */
  focalX?: number;
  focalY?: number;
  /** Hidden below the small breakpoint, by CSS: the server response is unchanged. */
  hidden?: boolean;
}
export const GRID_FIELDS = ['columns', 'gap'] as const;
export const MOBILE_FIELDS = ['columns', 'gap', 'padding', 'spaceAbove', 'spaceBelow', 'align', 'focalX', 'focalY', 'hidden'] as const;
/** An intro banner has its own mobile crop and height; it takes spacing and visibility only. */
export const INTRO_MOBILE_FIELDS = ['spaceAbove', 'spaceBelow', 'hidden'] as const;
/** A global block owns its interior, so it takes container-level mobile overrides only. */
export const BLOCK_MOBILE_FIELDS = ['padding', 'spaceAbove', 'spaceBelow', 'align', 'focalX', 'focalY', 'hidden'] as const;
/** Section types with no item grid of their own. */
export const NO_GRID_TYPES = ['intro', 'block', 'adSlot'] as const;
/** Section types with no cards of their own. */
export const NO_CARD_TYPES = ['intro', 'block', 'adSlot'] as const;

/* ── SS-DEV-03C: shared section header ─────────────────────────────────────
 * The eyebrow, heading, description and view-all link above a section's
 * content. Stored under `header`, beside `container`, with no field in both:
 * `container.align` aligns the section's content, `header.align` aligns the
 * header alone, and cards are never affected by either.
 *
 * As with the container, every field is optional and an absent field means
 * "whatever this section already does", including the labels and links that
 * used to be hardcoded in the renderer. Values are enumerated or plain text;
 * links go through the same CtaLink validation as every other site link. */
export const HEADER_LAYOUTS = ['classic', 'accent', 'centered', 'minimal'] as const;
export const HEADER_SIZES = ['sm', 'md', 'lg'] as const;
/** Only families with an existing font token; --font-mono is for tabular data and is not offered. */
export const HEADER_FONTS = ['serif', 'sans', 'display'] as const;
/** `inherit` follows container.align; the others override it for the header only. */
export const HEADER_ALIGNMENTS = ['inherit', 'left', 'center'] as const;
export const HEADER_TEXT_ROLES = ['default', 'muted', 'strong'] as const;
export const HEADER_ACCENT_ROLES = ['amber', 'neutral'] as const;
export interface SectionHeaderConfig {
  layout?: (typeof HEADER_LAYOUTS)[number];
  size?: (typeof HEADER_SIZES)[number];
  font?: (typeof HEADER_FONTS)[number];
  align?: (typeof HEADER_ALIGNMENTS)[number];
  showEyebrow?: boolean;
  /** Plain text under the heading. Upcoming editions shows it beside the heading, as it does today. */
  description?: string;
  divider?: boolean;
  textRole?: (typeof HEADER_TEXT_ROLES)[number];
  accentRole?: (typeof HEADER_ACCENT_ROLES)[number];
  /**
   * The view-all link. Absent keeps whatever the section does today (a link
   * for featured events and the sports grid, nothing elsewhere); null hides
   * it; a link replaces the label and destination. Article sections keep
   * using `moreLink` and do not accept this field.
   */
  viewAll?: CtaLink | null;
  /** Article lead-grid only: the sidebar panel heading. */
  sidebarHeading?: string;
  /** Article lead-grid only: the sidebar archive button. Null hides it. */
  archiveCta?: CtaLink | null;
}
/** Header fields common to every section type that renders a header. */
export const HEADER_FIELDS = ['layout', 'size', 'font', 'align', 'showEyebrow', 'description', 'divider', 'textRole', 'accentRole'] as const;
/** A featured section shows a label, not a heading, so heading size and family do not apply. */
export const FEATURED_HEADER_FIELDS = ['layout', 'align', 'showEyebrow', 'description', 'divider', 'textRole', 'accentRole', 'viewAll'] as const;
/** Article sections own their view-all through `moreLink`; the lead-grid layout adds two more. */
export const ARTICLES_HEADER_FIELDS = [...HEADER_FIELDS, 'sidebarHeading', 'archiveCta'] as const;
export const EVENT_HEADER_FIELDS = [...HEADER_FIELDS, 'viewAll'] as const;
/** Section types with no header configuration: the banner and the two interior-owned types. */
export const NO_HEADER_TYPES = ['intro', 'block', 'adSlot'] as const;


// ── SS-DEV-03E: content selection for the non-article sections ─────────────
//
// Featured events, the sports grid and upcoming editions each gain ONE
// optional `selection` field. Its shape is fixed by the section's type, so
// there is one authoritative field per capability and no shared field name
// means two different things.
//
// These selections deliberately do NOT reuse ArticleSource: an event is not an
// article, and forcing three entity kinds through the article resolver would
// couple them to article-only concepts (offsets, page-wide article
// deduplication, reading policies). They do reuse the principles and the two
// policy types that genuinely generalise — FallbackPolicy and
// EmptyStatePolicy — so an editor meets the same vocabulary everywhere.
//
// Every field is optional and every default is the behaviour that existed
// before this batch, so no stored document changes meaning.

/** Which entities a section shows. `mixed` puts the chosen ones first, then fills. */
export const SELECTION_MODES = ['auto', 'manual', 'mixed'] as const;
export type SelectionMode = (typeof SELECTION_MODES)[number];

/**
 * Which events an automatic query may draw on.
 *   featured  only events flagged Featured — the behaviour before this batch
 *   all       every publicly visible event
 */
export const EVENT_SCOPES = ['featured', 'all'] as const;

/**
 * Event ordering. Every mode ends with a tie-break on id, so equal sort values
 * never reorder between requests. `manual` keeps the editor's `eventIds` order
 * and appends automatic fill in the default order; it adds no second field.
 */
export const EVENT_SORTS = ['featured', 'name_az', 'sport', 'recent_edition', 'manual'] as const;
export type EventSort = (typeof EVENT_SORTS)[number];

export interface EventSelection {
  mode: SelectionMode;
  /** Chosen events, by event id, in the order they should appear. */
  eventIds?: string[];
  /** Candidate pool for the automatic query. Absent means `featured`. */
  scope?: (typeof EVENT_SCOPES)[number];
  /** Narrow the automatic query to these sports, by slug. */
  sports?: string[];
  /** Narrow the automatic query to these groups (disciplines), by slug. */
  groups?: string[];
  /** Event ids never to show, whatever else selects them. */
  exclude?: string[];
  /** Absent means `featured`, the long-standing order. */
  sort?: EventSort;
  /** Replacement of unavailable manual picks. Absent means `backfill`. */
  fallback?: FallbackPolicy;
  /** What an empty section does. Absent means hide — the previous behaviour. */
  emptyState?: EmptyStatePolicy;
}

/**
 * Sport ordering.
 *   curated       the Sports admin `order` column — the behaviour before this batch
 *   name_az       alphabetical
 *   most_articles by publicly eligible article count, then name
 *   most_events   by publicly visible event count, then name
 */
export const SPORT_SORTS = ['curated', 'name_az', 'most_articles', 'most_events'] as const;
export type SportSort = (typeof SPORT_SORTS)[number];

export interface SportSelection {
  /** The sports grid has no automatic fill to mix in, so it is auto or manual. */
  mode: 'auto' | 'manual';
  /** Chosen sports, by slug, in the order they should appear. */
  sportSlugs?: string[];
  /** Sport slugs never to show. */
  exclude?: string[];
  /** Absent means `curated`. */
  sort?: SportSort;
  /** 1-24 tiles. Absent means no limit — the previous behaviour. */
  limit?: number;
  /**
   * Hide a sport with no publicly eligible articles AND no publicly visible
   * events. Absent means false: every visible sport is shown, as before.
   */
  hideEmpty?: boolean;
  /** What an empty section does. Absent means hide. */
  emptyState?: EmptyStatePolicy;
}

/** Edition ordering. `soonest` is the long-standing order; `manual` keeps `editionIds` order. */
export const EDITION_SORTS = ['soonest', 'latest', 'manual'] as const;
export type EditionSort = (typeof EDITION_SORTS)[number];

export interface EditionSelection {
  mode: SelectionMode;
  /** Chosen editions, by edition id, in the order they should appear. */
  editionIds?: string[];
  /** Narrow the automatic query to these sports, by slug. */
  sports?: string[];
  /** Narrow the automatic query to these events, by event slug. */
  events?: string[];
  /** Edition ids never to show. */
  exclude?: string[];
  /**
   * Only editions starting within this many days, 1-730. Absent means no upper
   * bound — the previous behaviour. Relative to today, so a configuration that
   * uses it carries a cache time bucket.
   */
  withinDays?: number;
  /** Absolute window on the edition start date, `YYYY-MM-DD`. */
  fromDate?: string;
  toDate?: string;
  /** Absent means `soonest`. */
  sort?: EditionSort;
  /** Replacement of unavailable manual picks. Absent means `backfill`. */
  fallback?: FallbackPolicy;
  /** What an empty section does. Absent means hide. */
  emptyState?: EmptyStatePolicy;
}

/* ── SS-DEV-04D: the championship event timeline ───────────────────────────
 * The timeline is a calendar, not a feed: the month on screen is the window,
 * so it deliberately does NOT take `withinDays`, `fromDate`, `toDate` or
 * `sort`. Dropping the relative window keeps `hasRelativeWindow` false, and
 * dropping the sort is the honest answer to a chronological presentation —
 * a manual pick still chooses WHICH editions appear, never WHERE on the
 * calendar they sit.
 *
 * `timing` selects which editions are eligible at all, by the existing
 * `editionTimingWhere` buckets. Absent means every bucket, so the calendar
 * shows a month's editions whether they are past, running or still ahead.
 */
export const EDITION_TIMINGS = ['past', 'ongoing', 'upcoming'] as const;
export type EditionTimingChoice = (typeof EDITION_TIMINGS)[number];

export interface TimelineSelection {
  mode: SelectionMode;
  /** Chosen editions, by edition id. Order is ignored: the calendar is chronological. */
  editionIds?: string[];
  /** Narrow the automatic query to these sports, by slug. */
  sports?: string[];
  /** Narrow the automatic query to these events, by event slug. */
  events?: string[];
  /** Edition ids never to show. */
  exclude?: string[];
  /** Eligible timing buckets. Absent means all three. */
  timing?: EditionTimingChoice[];
  /** Replacement of unavailable manual picks. Absent means `backfill`. */
  fallback?: FallbackPolicy;
  /** What an empty month does. Absent means an in-place empty month notice. */
  emptyState?: EmptyStatePolicy;
}

/** The selection field names each section type accepts. Mirrored by the validator. */
export const EVENT_SELECTION_FIELDS = ['mode', 'eventIds', 'scope', 'sports', 'groups', 'exclude', 'sort', 'fallback', 'emptyState'] as const;
export const SPORT_SELECTION_FIELDS = ['mode', 'sportSlugs', 'exclude', 'sort', 'limit', 'hideEmpty', 'emptyState'] as const;
export const EDITION_SELECTION_FIELDS = ['mode', 'editionIds', 'sports', 'events', 'exclude', 'withinDays', 'fromDate', 'toDate', 'sort', 'fallback', 'emptyState'] as const;
export const TIMELINE_SELECTION_FIELDS = ['mode', 'editionIds', 'sports', 'events', 'exclude', 'timing', 'fallback', 'emptyState'] as const;
/** Section types that take a content selection of their own. */
export const SELECTION_TYPES = ['featuredEvents', 'sportsGrid', 'upcomingEditions', 'editionTimeline'] as const;

export type HomeSection =
  | (SectionBase & { type: 'intro'; eyebrow: string; title: string; text: string; primaryCta: CtaLink | null; secondaryCta: CtaLink | null; appearance?: IntroAppearance; container?: SectionContainer; mobile?: SectionMobile })
  | (SectionBase & { type: 'featured'; label: string; source: ArticleSource; count: number; layout?: 'lead-grid' | 'grid'; container?: SectionContainer; header?: SectionHeaderConfig; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile })
  | (SectionBase & { type: 'articles'; eyebrow: string; title: string; layout: 'lead-grid' | 'grid' | 'list'; source: ArticleSource; count: number; moreLink: CtaLink | null; container?: SectionContainer; header?: SectionHeaderConfig; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile })
  | (SectionBase & { type: 'featuredEvents'; eyebrow: string; title: string; count: number; selection?: EventSelection; container?: SectionContainer; header?: SectionHeaderConfig; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile })
  | (SectionBase & { type: 'sportsGrid'; eyebrow: string; title: string; selection?: SportSelection; container?: SectionContainer; header?: SectionHeaderConfig; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile })
  | (SectionBase & { type: 'upcomingEditions'; eyebrow: string; title: string; count: number; selection?: EditionSelection; container?: SectionContainer; header?: SectionHeaderConfig; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile })
  | (SectionBase & { type: 'editionTimeline'; eyebrow: string; title: string; count: number; selection?: TimelineSelection; container?: SectionContainer; header?: SectionHeaderConfig; cards?: SectionCards; grid?: SectionGrid; mobile?: SectionMobile })
  | (SectionBase & { type: 'block'; blockId: string; eyebrow?: string; presentation?: (typeof CARD_PRESENTATIONS)[number]; container?: SectionContainer; mobile?: SectionMobile })
  | (SectionBase & { type: 'adSlot'; slot: 'HOMEPAGE_TOP' | 'HOMEPAGE_MIDDLE' });

export type HomeSectionType = HomeSection['type'];
export interface HomepageConfig { sections: HomeSection[] }

export interface CtaLink { label: string; href: string }

// ── Navigation ──
export interface NavItem {
  id: string;
  kind: 'sportsMenu' | 'link';
  label: string;
  /** Shown instead of label in the mobile menu, when set. */
  mobileLabel: string;
  href: string; // ignored for sportsMenu
  icon: 'none' | 'search';
  desktop: boolean;
  mobile: boolean;
  newTab: boolean; // external links only
}
export interface NavigationConfig { items: NavItem[] }

// ── Footer ──
export interface FooterLink { id: string; label: string; href: string; enabled: boolean; kind: 'link' | 'privacyChoices'; system: boolean }
export interface FooterColumn { id: string; title: string; enabled: boolean; kind: 'links' | 'sports'; sportsCount: number; links: FooterLink[] }
export const SOCIAL_PLATFORMS = ['x', 'facebook', 'instagram', 'youtube', 'linkedin', 'bluesky', 'tiktok'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export interface SocialLink { platform: SocialPlatform; url: string; enabled: boolean }
export interface FooterConfig {
  tagline: string;
  notes: string[];
  copyright: string;
  statusText: string;
  columns: FooterColumn[];
  social: SocialLink[];
}

// ── Announcements ──
export interface Announcement {
  id: string;
  enabled: boolean;
  variant: 'breaking' | 'info';
  text: string;
  /** Internal path or https URL, or empty. */
  href: string;
  articleId: string;
  priority: number;
  startAt: string | null; // ISO
  endAt: string | null;
  /**
   * SS-DEV-04B: the short uppercase label the In Focus bar shows before the
   * text. Optional and empty by default, so a document saved before this
   * field renders exactly as it did: a `breaking` item still reads
   * "Breaking", an `info` item still shows no label at all.
   */
  label?: string;
}
export interface AnnouncementsConfig { items: Announcement[] }

// ── Global blocks ──
export const BLOCK_PLACEMENTS = ['homepage', 'article_end', 'sport_top', 'footer_top'] as const;
export type BlockPlacement = (typeof BLOCK_PLACEMENTS)[number];
export interface GlobalBlock {
  id: string;
  name: string; // internal
  type: 'message' | 'cta' | 'featuredStory';
  enabled: boolean;
  title: string;
  text: string;
  cta: CtaLink | null; // cta blocks
  articleId: string; // featuredStory blocks
  placements: BlockPlacement[];
  startAt: string | null;
  endAt: string | null;
}
export interface BlocksConfig { items: GlobalBlock[] }

export interface SiteExperienceDocs {
  homepage: HomepageConfig;
  navigation: NavigationConfig;
  footer: FooterConfig;
  announcements: AnnouncementsConfig;
  blocks: BlocksConfig;
}

/** Areas only Admins may publish/schedule (site structure); the rest Editors may publish too. */
export const ADMIN_ONLY_PUBLISH: SiteArea[] = ['navigation', 'footer'];

/** True when an item with an optional window is live at `now`. */
export const inWindow = (item: { startAt: string | null; endAt: string | null }, now = Date.now()) =>
  (!item.startAt || Date.parse(item.startAt) <= now) && (!item.endAt || Date.parse(item.endAt) > now);
