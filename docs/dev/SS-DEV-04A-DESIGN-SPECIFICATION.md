# SS-DEV-04A — Design Specification

**Direction:** SportingSpy Signature Editorial V4.0 · **Phase:** 01 of 07 · **Date:** 2026-12-26
**Baseline:** `329ed31d8be3b182810d148b54b1d56853bfab0c`
**Companion:** [Implementation Blueprint](SS-DEV-04A-IMPLEMENTATION-BLUEPRINT.md)
**Foundation:** [SS-DEV-03 Section Controls Reference](SS-DEV-03-Homepage-Section-Controls-Reference.md)

> Specification only. No application code, CMS record or production setting was changed.

---

## 1. Design philosophy

**Editorial Authority × Sports Intelligence × Modern Digital Experience.**

The homepage must read as an independent international sports publication, not a portal. Three
principles decide every open question below:

1. **Structure is the brand.** SportingSpy's distinctive asset is its `Sport → Event → Edition →
   Article` archive. The design should make that hierarchy legible rather than flatten it into an
   undifferentiated feed.
2. **Restraint over decoration.** Authority is signalled by typography, whitespace and hierarchy.
   Borders, shadows and accent fills are the current default and are the main thing to remove.
3. **Configuration over code.** Every piece of editorial copy, selection and ordering stays in the
   CMS. The redesign changes how sections *look*, not who decides what they *say*.

### 1.1 What this redesign removes

The current homepage renders five section types as variations of one visual object: a white or
`#121417` card with `rounded-xl`, a `stone-200/800` border and `shadow-sm hover:shadow-md`.
`ArticleCard`, `EventCard`, `SportTile` and `UpcomingEditionCard` all share it. The result is
uniform and generic — the "excessive card borders and shadows" and "repetitive grid layouts" §4
names are not hypothetical risks, they are the present state.

| Remove | Replace with |
|---|---|
| Border + shadow on every card | Hairline dividers; borders only where a card is a true panel |
| Identical grid rhythm in five consecutive sections | Deliberate alternation: asymmetric → grid → timeline → immersive → tiles |
| Text-only entity cards | Image-led cards where media exists, typographic cards where it does not |
| Amber as a surface fill | Amber as an accent only — eyebrows, links, focus, one CTA |
| Raw ISO dates (`2026-04-09`) | Formatted editorial date badges |

### 1.2 What this redesign preserves

Section order, copy, selection, counts, filters, archive links and ad placements all stay in
`SiteExperience`. The 12 areas below are **visual areas, not 12 new section types**: they map onto
the eight existing types plus one new one. Nine of the twelve need no new capability at all.

---

## 2. Brand and design system

### 2.1 Existing tokens — inspected before proposing anything

`src/index.css` defines **four typography tokens and no colour tokens**:

```css
--font-serif:   'Newsreader', Georgia, Cambria, serif;
--font-sans:    'Plus Jakarta Sans', system-ui, …;
--font-mono:    'JetBrains Mono', monospace;
--font-display: 'Cinzel', 'Newsreader', Georgia, serif;
```

Colour is expressed as Tailwind v4 utilities (`stone-*`, `amber-*`) plus literal hex in CSS modules.
There is **no semantic colour layer to extend and no parallel system to avoid** — the question is
whether to introduce one.

### 2.2 The proposed palette already exists in the codebase

| Role | Proposed | Already in use as | Verdict |
|---|---|---|---|
| Carbon | `#111315` | `#121417` (card dark), `#0c0a09` (deep) | **Adopt `#121417`** — in use across four components; `#111315` is a 2-point change with no benefit |
| Editorial Amber | `#B45309` | `#b45309` — `IntroBanner.module.css` `.primary`, `.prose-editor a` | **Exact match. Nothing to change** |
| Stone | `#D6D3D1` | Tailwind `stone-300` | **Exact match** |
| Ivory | `#F7F6F2` | — (page is `stone-50`/white) | **New.** The one genuine addition |
| White | `#FFFFFF` | white | Match |

**Recommendation: keep the palette, add no new hues.** Introduce Ivory as the light page surface;
everything else is a rename of what is already there.

### 2.3 Semantic roles — Tailwind v4 `@theme`, not a second system

Tailwind v4's `@theme` generates utilities from custom properties, so semantic names become
first-class utilities rather than a parallel convention. Values are **aliases of existing Tailwind
stone/amber**, so nothing shifts visually until a component opts in.

| Role | Light | Dark | Use |
|---|---|---|---|
| `--color-ink` | `stone-900` | `stone-100` | Primary text, headlines |
| `--color-ink-muted` | `stone-600` | `stone-400` | Excerpts, descriptions |
| `--color-ink-faint` | `stone-500` | `stone-500` | Metadata, counts |
| `--color-surface` | `#F7F6F2` Ivory | `#0c0a09` | Page |
| `--color-surface-raised` | `#FFFFFF` | `#121417` | Panels, true cards |
| `--color-surface-inverse` | `#121417` | `#121417` | Area 07's dark band |
| `--color-accent` | `#B45309` | `amber-400` | Eyebrows, links, primary CTA |
| `--color-accent-quiet` | `amber-700` | `amber-500` | Category labels |
| `--color-rule` | `stone-200` | `stone-800` | Dividers, hairlines |
| `--color-rule-strong` | `stone-300` | `stone-700` | Panel borders |

**Contrast requirements.** All body and metadata text must reach **WCAG AA 4.5:1**; headings at
24px+ and bold 18.66px+ may use 3:1. Two pairs need checking at implementation and are the only
real risks: `ink-faint` on `surface` in light mode, and `accent` (`#B45309`) on `surface-raised`
white — `#B45309` on white is ≈ 4.9:1, which passes for text but leaves no margin, so it must not be
lightened. Amber on a dark surface must use `amber-400`, never `#B45309`.

**Interactive states.** Hover changes colour or position, never size. Focus is the existing
`outline: 3px solid #fbbf24; outline-offset: 4px` from `IntroBanner.module.css`, promoted site-wide.
Every interactive element keeps a visible focus ring; `:focus-visible` only, so pointer users see
none.

### 2.4 Typography

Reuse the four existing fonts. No new asset.

| Role | Family | Size | Weight / spacing |
|---|---|---|---|
| Masthead wordmark | `--font-display` Cinzel | `clamp(1.25rem, 2vw, 1.6rem)` | 600, `.06em` |
| Masthead tagline | `--font-sans` | `.6875rem` | 500, `.14em`, uppercase |
| Hero H1 | `--font-serif` | `clamp(1.875rem, 3.4vw, 3rem)` | 700, `-.025em`, lh 1.17 *(unchanged)* |
| Section H2 | `--font-serif` | `clamp(1.5rem, 2.2vw, 2rem)` | 700, `-.02em` |
| Eyebrow / category | `--font-sans` | `.75rem` | 800, `.1em`, uppercase, `accent-quiet` |
| Lead headline | `--font-serif` | `clamp(1.5rem, 2.4vw, 2.125rem)` | 700, lh 1.2 |
| Standard headline | `--font-serif` | `1.125rem` | 700, lh 1.3 |
| Compact headline | `--font-serif` | `.9375rem` | 600, lh 1.35 |
| Event / edition title | `--font-serif` | `1.25rem` | 700 |
| Excerpt | `--font-sans` | `.875rem` | 400, lh 1.6, `ink-muted` |
| Metadata | `--font-sans` | `.75rem` | 500, `ink-faint`, `tabular-nums` for dates |
| Date badge | `--font-sans` | `.6875rem` | 800, `.08em`, uppercase, tabular |
| Nav / CTA | `--font-sans` | `.875rem` | 600 |

`h1,h2,h3` already resolve to `--font-serif` through `@layer base`, so headline work is sizing, not
family. Every size is `clamp()` — no breakpoint-specific font rules.

### 2.5 Layout and spacing

Reuse the existing primitives exactly; **the values below are already in the codebase**, recorded
here so the redesign does not drift from them.

| Property | Value | Source |
|---|---|---|
| Max content width | **98rem (1568px)** | `IntroBanner.module.css` full-bleed padding maths |
| Page gutter | `1rem` | `--page-gutter` |
| Container widths | `contained` · `wide` · `full` | `CONTAINER_WIDTHS` |
| Desktop columns | 2 · 3 · 4, from 1024px | `ItemGrid.module.css` |
| Tablet | Tailwind `sm:`/`md:` ladder — **no tablet control, by design** | `ItemGrid` header comment |
| Mobile columns | 1 · 2, below 640px | `MOBILE_COLUMNS` |
| Grid gaps | tight 1rem · normal 1.5rem · loose 2rem | `GRID_GAPS` |
| Section spacing | none · tight · normal · loose | `CONTAINER_SPACES` |
| Padding | none · compact · normal · spacious | `CONTAINER_PADDINGS` |
| Radius | none · md · lg · xl | `CONTAINER_RADII` |
| Image aspects | auto · square · 4-3 · 16-9 | `CARD_ASPECTS` |
| Breakpoints | 640 · 1024 (+ Tailwind `md:` 768) | CSS modules |

**Spacing rhythm for V4.0.** Adjacent vertical margins collapse, so the gap between two sections is
the *larger* of the pair — set `spaceAbove`/`spaceBelow` as a pair, never one side. Target rhythm:
`normal` between editorial sections, `loose` before and after the two full-bleed bands (areas 06 and
07), so the immersive areas read as deliberate breaks.

**Divider treatment.** Replace per-card borders with `1px solid var(--color-rule)` between items in
list and compact contexts; no divider in image-led grids, where the image edge is the boundary.

### 2.6 Interaction and accessibility

| Requirement | Specification |
|---|---|
| Hover | Colour or 2–4px transform only. No shadow growth, no scale on cards |
| Focus | `3px solid #fbbf24`, `offset 4px`, `:focus-visible` only |
| Keyboard | Every control reachable in DOM order. The timeline's month controls are real `<button>`s; its track is an `aria-label`led scroll region |
| Touch | Minimum 44×44px targets; the timeline scrolls by native overflow with `scroll-snap`, never a JS carousel |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` sets `scroll-behavior: auto` and removes every transition |
| Headings | One `<h1>` (the hero). Every section header is `<h2>`; card titles `<h3>`. **Verified today: 1 h1, 6 h2, 35 h3** |
| Images | `<picture>` with AVIF/WebP `<source>` + `srcSet` at 400/800/1600 and explicit `width`/`height`. **Verified live: 13 `<picture>`, 28 `srcSet`, 14 `<source>`** |
| Contrast | AA 4.5:1 body, 3:1 large. Overlay text requires a gradient scrim, never bare text on photography |
| Layout stability | Every image carries intrinsic dimensions; the timeline reserves its track height before content loads |

---

## 3. Homepage architecture — 12 areas over 9 section types

| # | Area | Section type | Container | New capability? |
|---|---|---|---|---|
| 01 | Header & Navigation | `Header` (site chrome) | — | Styling + optional tagline |
| 02 | In Focus Bar | `AnnouncementBar` (site chrome) | — | Optional custom label |
| 03 | Hero Banner | `intro` | `full`, at top | **None** |
| 04 | Featured Editorial Stories | `featured`, `lead-grid` | `contained` | **None** |
| 05 | Latest Articles | `articles`, `grid` | `contained` | **None** |
| 06 | Championship Calendar | **`editionTimeline`** *(new)* | `full` | **New section type** |
| 07 | Iconic Global Events | `featuredEvents` | `full`, `inverse` | Media projection + overlay variant |
| 08 | Sport-specific Editorial | `articles` × N, `lead-grid`/`list` | `contained` | **None** |
| 09 | Sports Directory | `sportsGrid` | `contained` | **None** |
| 10 | Essential Sports Guides | `articles`, `grid` | `contained` | **None** |
| 11 | Editorial Commitment | `block` (`message`) | `contained`, `subtle` | **None** |
| 12 | Footer | `Footer` (site chrome) | — | Styling only |

Ad placements keep their existing positions: `HOMEPAGE_TOP` between areas 02 and 03,
`HOMEPAGE_MIDDLE` between areas 05 and 06. Both remain `adSlot` sections the owner can enable,
disable and reorder exactly as now.

---

## 4. Section-by-section specification

### 4.1 Header & Navigation — premium editorial masthead

**Current.** `src/components/layout/Header.tsx`, a client component implementing a "strict Top Bar
Contract": Zone 1 single-text wordmark, Zone 2 four to six nav links, Zone 3 one to two actions —
all on one left-aligned row, 65px tall (`--site-header-h`).

**Target.** A two-row masthead on desktop, collapsing to the present single row on mobile:

- **Row 1** — centred `--font-display` wordmark with an optional uppercase tagline beneath; utility
  controls (search, theme, account) right-aligned and visually quiet.
- **Row 2** — a hairline-separated navigation strip, centred, carrying the existing `navigation`
  items including the dynamic Sports menu.

**Must not change:** the navigation configuration contract, search behaviour, the authentication
links, the Sports panel's hover/click/Escape semantics, mobile navigation, or the staff CMS entry.
Header height must stay a token (`--site-header-h`) because the full-bleed hero's `margin-top: -2rem`
flush treatment depends on it.

**Acceptance.** Masthead centred ≥1024px; tagline optional and absent by default; all existing nav
items render; keyboard traversal and Escape dismissal unchanged; no new client JavaScript.

### 4.2 In Focus Bar — minimal editorial strip

**Reuse `AnnouncementBar` entirely. Do not build a second announcement system.** It already
provides every §6.2 requirement but one:

| Requirement | Status |
|---|---|
| Configurable text · optional link · priority · visibility · scheduling | ✅ `Announcement` type |
| Empty-state behaviour | ✅ returns `null` when no items |
| At most two items so the page is not pushed down | ✅ `.slice(0, 2)` |
| No animation | ✅ none present |
| **Editorial labels** | ⚠️ `variant: 'breaking' \| 'info'`; the badge text is hardcoded `"Breaking"` |

**Target.** Keep the two variants. Restyle from a centre-aligned amber fill to a left-aligned
hairline strip: `surface` background, a `1px` bottom rule, an `accent-quiet` uppercase label, body
text in `ink`, and `breaking` distinguished by a rose label rather than a full rose background.

**Optional addition:** `Announcement.label?: string`, max 24 characters, defaulting to "Breaking" for
`breaking` and nothing for `info`. Additive and absent-by-default.

**Acceptance.** Zero announcements renders nothing (today's state). Scheduling and priority
unchanged. No scrolling, no animation. Label falls back correctly when unset.

### 4.3 Hero Banner — **already correct; styling only**

**Owner-approved: retain the Editorial Gradient style. Verified: the live page already uses it.**

```
data-intro-style="editorial"   ← live homepage, 2026-12-26
.treatment { background: linear-gradient(90deg, rgb(0 0 0 / .72), transparent); }
.content   { /* no background — text-shadow only */ }
```

`editorial` is the **base** style: `IntroBanner.module.css` has override blocks for nine styles and
**none for `editorial`**, so it inherits the bare side gradient. Of all ten presets only `glass`
(translucent) and `split` (`rgb(12 10 9 / .92)`) draw a panel.

| §6.3 requirement | Satisfied by | Status |
|---|---|---|
| No floating solid black text box | `.content` has no background | ✅ |
| No visible rectangular container | — | ✅ |
| Text integrated with photography | `text-shadow: 0 1px 8px rgb(0 0 0 / .45)` | ✅ |
| Left-aligned editorial typography | base `.banner` flex start | ✅ |
| Smooth dark-to-transparent gradient | `.treatment` 90deg | ✅ |
| Full-width cinematic | `bannerWidth: 'full'` + `atTop` → `100vw`, radius 0, no side/top border, flush under header | ✅ |
| Configurable desktop **and mobile** crop | `focalX/Y` + `mobileFocalX/Y` + `zoom` | ✅ |
| Primary and secondary CTAs | `primaryCta`, `secondaryCta` | ✅ |
| Media Library integration | `appearance.mediaId`, validated on save | ✅ |
| Headline and tagline configurable, not hardcoded | `eyebrow`, `title`, `text` | ✅ |

**Nothing to build.** The only work is CMS configuration: confirm `bannerWidth: 'full'`, set the
desktop and mobile focal points, and tune `overlay` (25–90) for the chosen photograph. Typography
may be refined under §2.4 but the current hero already matches the approved direction.

### 4.4 Featured Editorial Stories — asymmetric editorial

**Reuse `featured` with `layout: 'lead-grid'`.** That layout is already asymmetric: one `lead`
`ArticleCard` above a 3-up row of `standard` peers.

| Requirement | Mechanism |
|---|---|
| One prominent lead + two or more supporting | `lead-grid`, `count: 4`–`5` |
| Strong image hierarchy | `lead` variant image + `cards.aspect: '16-9'` |
| Editorial category labels | `ArticleCard` article-type label |
| Configurable excerpts and metadata | `cards.showExcerpt`, `showAuthor`, `showDate` |
| Restrained dividers | Styling: remove card border/shadow |
| Section archive link | `header.viewAll` |
| Selection, ordering, filtering, fallback, dedup | **Advanced Data Fetcher, unchanged** |

`layoutRejects('lead-grid')` removes `grid.columns` and `cards.variant` — the lead/peer split is the
layout's definition. That is correct and must not be worked around.

**Acceptance.** Lead image ≥ 2× the area of a peer image. No card borders. Fetcher semantics —
`mode`, `sources`, `filters`, `exclude`, `sort`, `offset`, `dedupe`, `fallback`, `emptyState`,
`manualFiltering` — byte-identical in behaviour.

### 4.5 Latest Articles — magazine grid

**Reuse `articles` with `layout: 'grid'`.** Every requirement is an existing control:
configurable `count`; `cards.aspect` for consistent proportions; `grid.columns` 2–4 and
`grid.gap`; `mobile.columns` 1–2; `cards.showExcerpt`/`showDate`/`showAuthor`; `moreLink` for the
archive; `header.*` for hierarchy.

**Styling only:** remove the border and shadow, let the image define the card edge, and set the
headline ladder from §2.4.

**Acceptance.** Identical image proportions across the row; one h2; crawlable links; no horizontal
overflow at 320px; the archive link reflects `section.total` as it does now.

### 4.6 Championship Calendar — Horizontal Event Timeline

**Owner-approved visual direction. This is the one area requiring new development, and it has two
hard constraints that must be settled before Phase 04 begins.**

#### Constraint 1 — the existing resolver cannot do month navigation

`editionQueryWhere()` in `server/services/public/entitySelection.ts:248` opens with:

```ts
const and = [{ event: visibleEventWhere() }, editionTimingWhere('upcoming', today)];
```

`'upcoming'` is **hardcoded**. The `upcomingEditions` section can therefore only ever return future
editions. A calendar that navigates to January while the date is December, or shows a completed
March edition inside the current season, is **outside what the existing resolver can express** —
without changing its default behaviour, which §6.6 forbids.

The primitive itself is fine: `editionTimingWhere(timing, today)` in `content.ts:170` already
supports `past | current | upcoming`, and `getEventsDirectory()` already uses all three. Only the
*selection* path pins it.

#### Constraint 2 — there is no eligible content

| Fact | Evidence |
|---|---|
| 4 editions exist, **all `status = 'completed'`** | `EventEdition` query, 2026-12-26 |
| All 4 are **golf**; no tennis, athletics or triathlon edition exists | same |
| **0 editions have a featured image** | `featuredMediaId IS NULL` on all 4 |
| The live `upcoming` section renders **nothing** | no `upcoming-heading` in the live HTML |

So the timeline would ship empty, with no images, and one sport. **This is an owner decision before
it is an engineering task.**

#### Specified behaviour

| Requirement | Specification |
|---|---|
| Section heading + season indicator | `header.*` plus a `<span>` carrying the resolved year |
| Horizontal month timeline, Jan–Dec | Twelve `<button>`s; a month with no eligible edition is rendered disabled, not hidden, so the row is stable |
| Active month indication | `aria-current="true"` + an accent underline |
| Previous / next navigation | Two `<button>`s stepping one month, crossing the year boundary into the adjacent eligible year and disabled at the ends |
| Initial month selection | The **current UTC month** when it holds an eligible edition; otherwise the nearest later eligible month; otherwise the nearest earlier one |
| Year navigation | Derived from `DISTINCT substring(startDate,1,4)` over eligible editions — never a fixed range |
| Chronological ordering | `startDate ASC, endDate ASC, year ASC, id ASC` — the existing `editionTimingOrder('upcoming')` tie-break chain |
| Image-based edition cards | `ResponsiveImage` from `featuredMedia`; **gradient fallback when absent, which is the current normal case** |
| Prominent date badge | `APR 9–12` / `NOV 13–16` — compact UTC formatter, new, beside existing `editionDates()` |
| Sport classification | `sportName`, already on the resolved item |
| Championship / edition title | `title` |
| Location where available | `venue`, `location` — both present on all 4 editions |
| Dedicated edition link | `url`, already resolved |
| Desktop card navigation | Native `overflow-x: auto` + `scroll-snap-type: x mandatory`; arrow buttons call `scrollBy` |
| Mobile horizontal swipe | The same native overflow — **no carousel library, no touch handler** |
| Empty month | The month button is disabled and the track shows the configured empty message |
| Missing dates | An edition with no `startDate` belongs to no month, exactly as the existing date-window rule states, and is excluded |
| Multi-day events | The badge shows the range; the edition appears in its **start** month |
| Cross-month and year-boundary events | **Appears in its start month only.** Appearing in both months would require bounding `endDate` too, which changes existing window semantics. Documented limitation, not a defect |
| Timezone / calendar-day semantics | UTC throughout. `utcToday()` already governs eligibility and the cache key already carries `#YYYY-MM-DD` |
| Accessible keyboard navigation | Month buttons in a `role="tablist"`; Left/Right move months; the track is `tabindex="0"` with `aria-label`; `scroll-behavior` respects reduced motion |
| Server-rendered initial content | The initially selected month's cards are in the HTML. Crawlers and no-JS visitors see real, linked content |
| Progressive enhancement | Without JS the month buttons are links (`?calendarMonth=YYYY-MM`) that re-render server-side; with JS they swap client-side |

#### Homepage timeline versus a dedicated calendar page

| | Homepage timeline (this phase) | Dedicated calendar page (**not** this phase) |
|---|---|---|
| Scope | One year, month navigation, N cards per month | Full multi-year calendar, filters, sport and status facets |
| Content | Eligible editions only | Same |
| Route | `/` | Would be new |
| Build | New section type | **Out of scope** |

**CTA destination — no route needs inventing.** `/events/` exists and returns **200**, and
`/events/?when=past` returns **200** too: the Events directory already provides timing-filtered
edition discovery. **Specified destination: `/events/`**, configured through `header.viewAll`.

### 4.7 Iconic Global Events — immersive discovery

**Current `EventCard` renders no image at all** — it is a bordered panel of sport name, title,
description, venue, location, cadence and two links. §6.7's "image-based event cards" and
"readable image-overlay typography" cannot be reached by styling alone.

| Requirement | Mechanism | Class |
|---|---|---|
| Dark editorial surface | `container.background.kind: 'inverse'` | **Existing** |
| Image-based event cards | New `EventCard` overlay variant | New |
| Event title · sport classification | Already on `EventSummary` | Existing |
| Readable overlay typography | `linear-gradient(0deg, rgb(0 0 0 / .85), transparent 70%)` scrim | New styling |
| **Gradient, not opaque caption boxes** | As above — explicitly no panel | New styling |
| Event hub links | `eventPath()` | Existing |
| Configurable selection and ordering | `EventSelection` — scope, sports, groups, exclude, sort, fallback | **Existing** |
| Responsive presentation | `grid.columns`, `mobile.columns` | Existing |
| **Graceful missing-image fallback** | Typographic card on a gradient — **the normal case: only 3 of 28 events have media** | New |

**Projection change required.** `EventSummary` carries `featuredImage` as a plain URL string, which
would render a bare `<img>` and fail §10's responsive-delivery criterion. The resolver must join the
media relation and build a `MediaAsset`, exactly as it already does for sport icons:

```ts
// siteLayout.ts:157 — the existing precedent
include: { iconMedia: { select: { url: true, variants: true } } }
```

The join must filter `copyrightReview: { not: 'restricted' }`, as the intro/background lookup
already does, so Media Library copyright restrictions are preserved.

**Acceptance.** Overlay text ≥ 4.5:1 over the scrim at every image. An event with no media renders a
complete, linked card. No layout shift. Public eligibility (hidden sports and events excluded)
unchanged. AVIF/WebP `srcSet` present on every event image.

### 4.8 Sport-specific Editorial

**Reuse `articles` sections, one per sport, configured by the owner. No sport is hardcoded.**

`AutoSource` and `SourceFilters` both carry `sports?: string[]` and `groups?: string[]`
(disciplines), so a per-sport section is pure configuration. Presentation: `layout: 'lead-grid'` for
a lead plus compact peers; `header.title` for the sport heading; `header.viewAll` → `/{sport}/`;
`header.description` optional.

**Reordering, enabling and disabling** are the section list's existing behaviour — `enabled` plus
order. Nothing is special-cased.

**Insufficient content.** `emptyState` decides: hide (default) or show a message. With `count: 4` and
only Tennis (8 published) and Golf (5) at usable volume, launch should enable **two** sport sections
and leave the rest for later. See §5.3.

### 4.9 Sports Directory

**`sportsGrid` + `SportTile` already satisfy every data requirement:** `SportIcon` with custom
`iconImage` support, name, `eventCount`, `articleCount`, tagline, hub link, and
`cards.showEventCount`/`showArticleCount`/`showTagline` toggles. `SportSelection` gives ordering,
manual picks, exclusions and an optional `limit`.

**Hide-empty behaviour.** Eligibility excludes hidden sports in SQL. Note that **all 11 empty sports
currently have `isVisible = true`**, so they appear as zero-content tiles. Setting them hidden is a
CMS action, not development work.

**Styling only:** drop border and shadow to a hairline grid; `grid.columns: 4`, `mobile.columns: 2`,
`gap: tight`.

### 4.10 Essential Sports Guides

**No new taxonomy is needed.** `articleTypes?: string[]` already exists on both `AutoSource` and
`SourceFilters`, and the published corpus supports the section today:

| Article type | Published |
|---|---|
| Event Guide | **15** |
| General Information | 3 |
| How to Watch | 2 |
| Update | 2 |
| History | 1 |
| Results | 1 |

Configure `articleTypes: ['Event Guide', 'How to Watch', 'History']`, `sort: 'newest'`,
`layout: 'grid'`, `cards.aspect: '4-3'`, `dedupe: 'page'` so guides already shown above are not
repeated, and `moreLink` → `/latest/`.

### 4.11 Editorial Commitment

**Reuse a `block` section with a `message` Global Block.** `GlobalBlock` supports
`type: 'message' | 'cta' | 'featuredStory'`, `title`, `text`, `cta`, scheduling and the `homepage`
placement; the `block` section type accepts `container` and `mobile`, so background and spacing are
configurable. **The Global Blocks architecture is not expanded.**

Proposed copy — **owner-configurable, not application content**:

> **Independent. Informed. In Perspective.**

| Element | Source |
|---|---|
| Eyebrow | Block `title`, or the section's `container` styling |
| Heading | Block `title` |
| Editorial statement | Block `text` |
| Link to editorial standards | Block `cta` → `/editorial-policy/` |
| Background and spacing | `container.background.kind: 'subtle'`, `padding: 'spacious'` |
| Light and dark compatibility | Existing `subtle` surface roles |

**No unsupported editorial claims.** The statement must describe process — sourcing, correction,
fact-checking, AI disclosure — all of which have published policies. It must not assert awards,
accreditation, team size or readership.

> **Dependency:** the linked policy pages are all `noIndex` today. That is `SS-GAP-004` and is
> **explicitly out of scope** per §13 — but the link target must still resolve, and it does.

### 4.12 Footer

**`FooterConfig` is already complete:** `tagline`, `notes[]`, `copyright`, `statusText`, `columns[]`
(each `links` or `sports`, with `sportsCount`), `socials[]` across seven platforms, and a `system`
`privacyChoices` link that cannot be removed.

Live configuration: 3 columns — Sports Hubs (`sports`, 1), Editorial (6 links), Legal & Standards
(4 links) — tagline present, **no social platform enabled**.

| §6.12 requirement | Status |
|---|---|
| Identity · tagline · discovery · editorial · trust & legal links · copyright | ✅ configured |
| Configured social links | ⚠️ **none enabled** — CMS action |
| Privacy and consent controls | ✅ `privacyChoices`, `system: true` |
| Responsive columns | ✅ |

**Styling only:** four columns on desktop, two on tablet, stacked on mobile; column titles as
eyebrows; a single top hairline instead of boxed groups.

> Content note, for the owner, not for code: the configured tagline reads *"we keep fans try to
> informed"*. A copy fix in the CMS.

---

## 5. Proposed CMS configuration

### 5.1 Launch configuration

| # | id | Type | Layout | Selection / source | Count | Container | Header | Cards | Grid | Mobile | CTA |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `ad-top` | `adSlot` | — | `HOMEPAGE_TOP` | — | — | — | — | — | — | — |
| 2 | `intro` | `intro` | — | `appearance.mediaId` | — | `full`, spaceAbove none | — | — | — | focal override | 2 CTAs |
| 3 | `featured` | `featured` | `lead-grid` | auto · newest · `publishedWithinDays: 90` | 4 | `contained`, normal | eyebrow + viewAll | `16-9`, excerpt on | gap normal | 1 col | `/latest/` |
| 4 | `latest` | `articles` | `grid` | auto · newest · `offset: 4` · `dedupe: page` | 8 | `contained`, normal | title + description | `4-3`, excerpt off | 4 / normal | 2 col | `/latest/` |
| 5 | `ad-middle` | `adSlot` | — | `HOMEPAGE_MIDDLE` | — | — | — | — | — | — | — |
| 6 | `calendar` | **`editionTimeline`** | — | eligible editions, by month | 12/mo | `full`, loose | title + season | date badge, image | — | swipe | **`/events/`** |
| 7 | `events` | `featuredEvents` | — | `scope: featured`, `sort: name` | 8 | `full`, `inverse`, loose | title + viewAll | **overlay** | 4 / normal | 2 col | `/events/` |
| 8 | `sport-tennis` | `articles` | `lead-grid` | `sports: ['tennis']` | 4 | `contained`, normal | "Tennis" + viewAll | `16-9` | gap normal | 1 col | `/tennis/` |
| 9 | `sport-golf` | `articles` | `lead-grid` | `sports: ['golf']` | 4 | `contained`, normal | "Golf" + viewAll | `16-9` | gap normal | 1 col | `/golf/` |
| 10 | `sports` | `sportsGrid` | — | auto, visible only | — | `contained`, normal | title + viewAll | counts on | 4 / tight | 2 col | `/sports/` |
| 11 | `guides` | `articles` | `grid` | `articleTypes: ['Event Guide','How to Watch','History']` · `dedupe: page` | 6 | `contained`, normal | title + description | `4-3` | 3 / normal | 1 col | `/latest/` |
| 12 | `commitment` | `block` | — | `message` block | — | `contained`, `subtle`, spacious | — | — | — | — | policy link |

**Every value above is an existing field except `editionTimeline` (row 6) and `cards.variant:
'overlay'` (row 7).**

`dedupe: 'page'` on rows 4 and 11 prevents the same article appearing in Featured, Latest and Guides
— with 22 published articles and 4 + 8 + 6 = 18 article slots, **deduplication is what prevents
visible repetition at launch.**

### 5.2 Why this order

Areas 06 and 07 are the two full-bleed bands and sit adjacent, separated by `loose` spacing, so the
page has one immersive centre rather than two scattered interruptions. The three editorial grids
(3, 4, 11) are `contained`; the per-sport sections (8, 9) break the rhythm between them. Area 09
(tiles) follows the immersive band as a quiet recovery before the final guides and the commitment
statement.

### 5.3 Launch versus expansion

**Do not require every area to be populated.** With 22 published articles and 4 completed editions:

| Section | Launch | Expansion trigger |
|---|---|---|
| `calendar` | **Disabled, or `emptyState: message`** | ≥ 1 edition with `status` `upcoming`/`active` |
| `sport-*` | **Tennis and Golf only** | ≥ 4 published articles in another sport |
| `events` overlay | **Enabled; 25 of 28 use the typographic fallback** | Event featured images uploaded |
| `guides` | Enabled — 15 Event Guides support it | — |
| `sports` | Enabled | Hide the 11 empty sports first |
| `commitment` | Enabled | — |

**Avoid filler.** `emptyState` defaults to hide; prefer that to a padded section. Three well-filled
sections read as editorial; eight thin ones read as abandoned.

### 5.4 Not modified

No CMS record was changed by this phase. The matrix above is a specification for Phase 06
(SS-DEV-04F) to apply through the CMS.

---

## 6. Acceptance criteria

### 6.1 Visual

| # | Criterion |
|---|---|
| V1 | No card carries both a border and a shadow |
| V2 | Amber appears only as an accent — eyebrows, links, focus, one CTA — never as a section fill |
| V3 | No opaque caption box over any photograph; overlays are gradients |
| V4 | Five consecutive sections do not share one grid rhythm |
| V5 | The hero shows no rectangular text container *(already true)* |
| V6 | Light and dark both readable in all 12 areas |
| V7 | The masthead is centred at ≥1024px |
| V8 | Date badges are formatted, never raw ISO strings |

### 6.2 Functional

| # | Criterion |
|---|---|
| F1 | A homepage document saved before V4.0 renders **byte-identically** — asserted, as every SS-DEV-03 batch asserts it |
| F2 | Data Fetcher semantics unchanged: mode, sources, filters, exclusions, sort, offset, dedupe, fallback, emptyState, manualFiltering |
| F3 | Entity selection semantics unchanged; `upcomingEditions` default behaviour identical |
| F4 | Public eligibility unchanged — hidden sports, hidden events, past editions never appear |
| F5 | Draft / published / scheduled isolation preserved |
| F6 | Unified visual preview renders every area through the same components |
| F7 | `layoutIdentity()` covers every new field; the timeline keeps the `#YYYY-MM-DD` suffix |
| F8 | Media deletion protection and copyright restrictions extend to event images |
| F9 | Ad placements and consent behaviour unchanged |
| F10 | Preview navigation never discards unsaved edits |

### 6.3 Performance, SEO and quality

| # | Criterion | Baseline |
|---|---|---|
| P1 | Public content server-rendered | current |
| P2 | Exactly one `<h1>` | **1 today** |
| P3 | Semantic `h2` section / `h3` card hierarchy | **6 h2 / 35 h3** |
| P4 | Every card title is a crawlable `<a href>` | current |
| P5 | **No new client bundle** beyond the timeline's month control | — |
| P6 | No duplicate data requests; one resolve pass | current |
| P7 | Layout-cache identity correct for every new field | current |
| P8 | No horizontal overflow at 320px — including the timeline, which must scroll its own track, not the page | — |
| P9 | AVIF/WebP `srcSet` on every image | **13 `<picture>`, 28 `srcSet`** |
| P10 | Homepage HTML must **not** grow materially | **496,220 bytes, 2026-12-26** |

> **P10 matters.** The homepage already fails field LCP, INP and CLS on real traffic. The redesign
> must not add weight. Replacing bordered panels with image-led cards **adds images** — so image
> count, `sizes` accuracy and `loading="lazy"` below the fold are acceptance items, not polish.
> Remediating the existing failures is outside this mission.

---

**Continue to:** [Implementation Blueprint](SS-DEV-04A-IMPLEMENTATION-BLUEPRINT.md)
