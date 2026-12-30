# SS-DEV-04A — Implementation Blueprint

**Direction:** SportingSpy Signature Editorial V4.0 · **Phase:** 01 of 07 · **Date:** 2026-12-26
**Companion:** [Design Specification](SS-DEV-04A-DESIGN-SPECIFICATION.md)
**Foundation:** [SS-DEV-03 Section Controls Reference](SS-DEV-03-Homepage-Section-Controls-Reference.md)

> Planning only. No application code, CMS record, dependency, migration or production setting was
> changed. No commit, no push, no deployment.

---

## 1. Verified baseline

| Item | Value | Verification |
|---|---|---|
| Local `HEAD` | `329ed31d8be3b182810d148b54b1d56853bfab0c` | `git rev-parse HEAD` |
| Remote `main` | `329ed31d8be3b182810d148b54b1d56853bfab0c` | `git ls-remote` |
| **Parity** | **IDENTICAL — matches the stated mission baseline** | ✅ |
| Commit | *fix(homepage): keep the shared section renderer server-rendered*, 2026-12-24 15:38 +0600 | `git log -1` |
| Commits since SS-DEV-02 began | **14** | `git rev-list e5c3dcd..HEAD --count` |
| Working tree | clean except untracked `docs/` | `git status --porcelain` |
| Production | LIVE; homepage 496,220 bytes | `curl` |

**SS-DEV-02 / SS-DEV-03 delivery, as landed:**

```
329ed31 fix(homepage): keep the shared section renderer server-rendered
4f41978 feat(homepage): add appearance presets and unified visual preview      ← 03F
115d121 feat(homepage): add advanced entity section content selection          ← 03E
2856485 feat(homepage): add advanced section appearance and responsive controls← 03D
f8761f4 feat(homepage): add configurable section headers and typography        ← 03C
d0c66a7 feat(homepage): add shared section container controls                  ← 03B
e53ba1e fix(fetcher): finalize integration and mobile navigation
cfffb4e refactor(cache): isolate content layout cache identities
2471da7 feat(cms): add advanced data fetcher editor and live preview
d24097a feat(fetcher): add configurable content resolution policies
775fc6d feat(fetcher): add configurable sorting and content offsets
c63e4e0 feat(fetcher): add advanced content filtering and exclusions
5f797fc refactor(fetcher): extract shared content query foundation
fcdbdea fix(seo): remove blocking publication work from sitemap requests
```

---

## 2. Files and documentation inspected

**Documentation**

| File | Use |
|---|---|
| `docs/dev/SS-DEV-03-Homepage-Section-Controls-Reference.md` | Primary architecture source — 268 lines, as-shipped |
| `docs/dev/SS-DEV-03A-Homepage-Section-Controls.md` | Requirements companion |

**Configuration and schema**

`prisma/schema.prisma` (`EventEdition`, `SportEvent`, `EditionStatus`) · `src/index.css` ·
`src/config/branding.ts`

**Types, validation and policy**

`src/lib/siteExperience/types.ts` (28.5 KB) · `validate.ts` (44.5 KB) · `applicability.ts` ·
`presets.ts` · `defaults.ts` · `header.ts` · `intro.ts` · `media.ts` · `previewIdentity.ts` ·
`preview.ts` · `compare.ts`

**Server resolvers**

`server/services/public/siteLayout.ts` · `entitySelection.ts` · `content.ts`

**Renderer and components**

`src/views/HomePage.tsx` · `src/components/site/HomepageSection.tsx` · `SectionShell.tsx` +
`.module.css` · `SectionHeader.tsx` + `.module.css` · `ItemGrid.tsx` + `.module.css` ·
`IntroBanner.tsx` + `.module.css` · `AnnouncementBar.tsx` · `GlobalBlock.tsx` · `SiteLink.tsx` ·
`src/components/layout/Header.tsx` · `Footer.tsx` · `src/components/editorial/EventCard.tsx` ·
`SportTile.tsx` · `UpcomingEditionCard.tsx` · `ResponsiveImage.tsx` · `src/lib/eventDates.ts`

**Live state (read-only)**

`SiteExperience` published documents for `homepage`, `announcements`, `footer`, `blocks` ·
`EventEdition`, `SportEvent`, `Article` aggregates · live homepage HTML · `/events/` status codes

---

## 3. Capability matrix — all 12 areas

**Classification:** **A** existing CMS configuration only · **B** existing component styling
refinement · **C** new optional layout/appearance capability · **D** new functional capability ·
**E** blocked / owner decision.

### Summary

| Class | Areas | Count |
|---|---|---|
| **A** | 03, 04, 05, 08, 10, 11 | **6** |
| **A + B** | 09, 12 | **2** |
| **B (+C)** | 01, 02 | **2** |
| **C + D** | 07 | **1** |
| **D + E** | 06 | **1** |

**Nine of twelve areas need no new functional capability. Two need new development. One is blocked
on content.**

---

### Area 01 — Header & Navigation · **B**, with optional **C**

| Field | Finding |
|---|---|
| Document / type | Site chrome, not a homepage section. `navigation` area of `SiteExperience` |
| Component | `src/components/layout/Header.tsx` — `'use client'` |
| Config fields | `NavItem{ id, kind: 'sportsMenu'\|'link', label, mobileLabel, href, icon: 'none'\|'search', desktop, mobile, newTab }` |
| Resolver | `siteLayout.ts` → `navigation`; sports loaded server-side |
| Visual capability | Single left-aligned row, 65px (`--site-header-h`). Zone 1 wordmark / Zone 2 4–6 links / Zone 3 1–2 actions |
| **Missing design** | Centred masthead; two-row layout; editorial tagline; quieter utility controls |
| **Missing functional** | None. Search, theme, account, Sports panel, mobile nav all present |
| Required CMS change | **None required.** Optional `C`: a header tagline field, or reuse `BRANDING.tagline` |
| Required renderer change | Markup/CSS reflow of the existing zones. Must keep `--site-header-h` a token |
| Preview | N/A — site chrome; the preview iframe resolves draft navigation already |
| Responsive | Existing mobile nav retained unchanged |
| Cache | None — not part of `layoutIdentity` |
| Complexity | **Medium** — a client component with focus management and dismissal logic |
| Paths | `src/components/layout/Header.tsx`, `src/index.css:167` |

### Area 02 — In Focus Bar · **B**, with optional **C**

| Field | Finding |
|---|---|
| Document / type | `announcements` area |
| Component | `src/components/site/AnnouncementBar.tsx` (33 lines) |
| Config fields | `Announcement{ id, enabled, variant: 'breaking'\|'info', text, href, articleId, priority, startAt, endAt }` |
| Resolver | `siteLayout.ts` → `ResolvedAnnouncement`; active, in-window, priority desc, `.slice(0, 2)` |
| Visual capability | Centre-aligned amber strip; rose fill for `breaking`; hardcoded `"Breaking"` badge |
| **Missing design** | Left-aligned hairline strip; label as accent text not a fill |
| **Missing functional** | **Configurable editorial label** — only two fixed variants exist |
| Required CMS change | Optional `C`: `label?: string` (≤24 chars), defaulting to today's behaviour |
| Required renderer change | Restyle; read `label` with a fallback |
| Preview | Resolved in the preview's draft context already |
| Responsive | Already fluid |
| Cache | Part of the site layout cache |
| Complexity | **Low** |
| **Live state** | ⚠️ **0 announcements configured** — the bar is absent from the live page |
| Paths | `src/components/site/AnnouncementBar.tsx`, `types.ts` |

### Area 03 — Hero Banner · **A — nothing to build**

| Field | Finding |
|---|---|
| Section type | `intro` |
| Component | `IntroBanner.tsx` + `IntroBanner.module.css` (7,965 B) |
| Config fields | `eyebrow, title, text, primaryCta, secondaryCta, appearance: IntroAppearance{ mediaId, style, focalX/Y, mobileFocalX/Y, zoom, overlay, height, heightPx, mobileHeightPx, textSize, align, vertical, width, bannerWidth }`, plus `container.spaceAbove/spaceBelow` and narrowed `mobile` |
| Resolver | `homepageMediaIds()` → one `mediaItem.findMany` with `copyrightReview: { not: 'restricted' }` |
| Visual capability | **10 styles. `editorial` is the base and the live configuration.** `.treatment` is a 90° side gradient; `.content` has no background |
| **Missing design** | **None.** Every §6.3 requirement is already met — verified against the live HTML and the CSS module |
| **Missing functional** | None |
| Required CMS change | **None.** Configuration only: confirm `bannerWidth: 'full'`, set focal points, tune `overlay` |
| Required renderer change | **None** |
| Preview | Supported; a newly chosen image needs one refresh (documented limitation) |
| Responsive | `mobileFocalX/Y`, `mobileHeightPx`, mobile `--inner-pad` |
| Cache | In `layoutIdentity` |
| Complexity | **None** |
| Paths | `src/components/site/IntroBanner.tsx`, `.module.css:1–19,68–84`, `src/lib/siteExperience/intro.ts` |

### Area 04 — Featured Editorial Stories · **A**

| Field | Finding |
|---|---|
| Section type | `featured`, `layout: 'lead-grid'` |
| Component | `HomepageSection.tsx` `case 'featured'` → `ArticleCard` |
| Config fields | `label, source: ArticleSource, count, layout, container, header, cards, grid, mobile` |
| Resolver | Advanced Article Data Fetcher — `queryOf`, `loadQueries`, budgets, page-wide dedup |
| Visual capability | Already asymmetric: one `lead` card + 3-up `standard` peers |
| **Missing design** | Border/shadow removal; headline ladder; image-area ratio |
| **Missing functional** | **None** |
| Required CMS change | **None** |
| Required renderer change | `ArticleCard` styling only |
| Preview | Full |
| Responsive | `mobile.columns`, `grid.gap` |
| Cache | In `layoutIdentity` |
| Complexity | **Low** |
| Paths | `HomepageSection.tsx:100–125`, `src/components/editorial/ArticleCard.tsx` |

### Area 05 — Latest Articles · **A**

| Field | Finding |
|---|---|
| Section type | `articles`, `layout: 'grid'` |
| Config fields | `eyebrow, title, layout, source, count, moreLink, container, header, cards, grid, mobile` |
| Visual capability | 1 / sm:2 / lg:`grid.columns` grid; `cards.aspect` for proportions |
| **Missing design** | Decoration reduction only |
| **Missing functional** | **None** |
| Required CMS / renderer change | **None** / `ArticleCard` styling |
| Complexity | **Low** |
| Paths | `HomepageSection.tsx:128–190`, `ItemGrid.module.css` |

### Area 06 — Championship Calendar · **D**, gated by **E**

| Field | Finding |
|---|---|
| Nearest existing type | `upcomingEditions` |
| Component | `UpcomingEditionCard.tsx` — 3-up grid, **text only, no image, raw ISO dates** |
| Config fields | `eyebrow, title, count, selection: EditionSelection{ mode, editionIds, sports, events, exclude, withinDays, fromDate, toDate, sort, fallback, emptyState }` |
| Resolver | `editionQueryWhere()` + `editionOrder()` + `editionPickWhere()` |
| Data available | `EventEdition{ startDate: String?, endDate: String?, venue, location, title, year, status, featuredImage, featuredMediaId }` — **everything the timeline displays exists** |
| **Missing design** | Horizontal track; month rail; date badges; image cards; season indicator; prev/next |
| **Missing functional** | **(1) Month/year navigation.** `editionQueryWhere()` hardcodes `editionTimingWhere('upcoming', today)` — past months are unreachable. **(2) No horizontal-scroll primitive.** `ItemGrid` is CSS Grid only. **(3) No compact date formatter.** `editionDates()` yields long form. **(4) No edition media projection** |
| Required CMS change | **New section type `editionTimeline`** + validator + applicability + preset narrowing + CMS editor panel |
| Required renderer change | New `EditionTimeline` + `EditionTimelineCard`; a small client island for month switching |
| Preview | Must render through `HomepageSection`; `previewIdentity` must include the selected month |
| Responsive | Native `overflow-x` + `scroll-snap`; **must not create page-level horizontal overflow** |
| Cache | **Keep the `#YYYY-MM-DD` suffix.** A month selection must be part of `layoutIdentity` or two months would share a cache entry |
| Complexity | **High — the only high-complexity area** |
| **BLOCKER (E)** | **4 editions, all `completed`, all golf, 0 with images. The live section renders nothing today.** |
| Paths | `entitySelection.ts:235–278`, `content.ts:170–185`, `UpcomingEditionCard.tsx`, `ItemGrid.module.css`, `src/lib/eventDates.ts` |

### Area 07 — Iconic Global Events · **C + D**

| Field | Finding |
|---|---|
| Section type | `featuredEvents` |
| Component | `src/components/editorial/EventCard.tsx` — **renders no image** |
| Config fields | `eyebrow, title, count, selection: EventSelection{ mode, eventIds, scope, sports, groups, exclude, sort, fallback, emptyState }`, `container, header, cards, grid, mobile` |
| Resolver | `eventQueryWhere` + `summarizeEvents` → `EventSummary = SportEvent & { sportName, currentEditionUrl }` |
| Visual capability | Bordered panel: sport name, year badge, title, description, venue, location, cadence, 2 links |
| **Missing design** | Image-overlay card variant; gradient scrim; typographic fallback |
| **Missing functional** | **Media projection.** `featuredImage` is a plain URL string; responsive delivery needs the `featuredMedia` relation → `toMediaAsset()` |
| Required CMS change | **`C`: `cards.variant: 'overlay'`** added to `EVENT_CARD_FIELDS` |
| Required renderer change | `EventCard` overlay branch; resolver join |
| Preview | Works once the projection carries the asset — the preview already returns referenced media |
| Responsive | `grid.columns`, `mobile.columns` |
| Cache | Already in `layoutIdentity`; adds one join to the existing single resolve pass |
| Complexity | **Medium** |
| **Content limit** | ⚠️ **3 of 28 events have featured media.** The fallback is the normal case |
| Precedent | `siteLayout.ts:157` already does `include: { iconMedia: { select: { url, variants } } }` |
| Paths | `EventCard.tsx`, `siteLayout.ts:155–200`, `content.ts:36,250`, `src/lib/media.ts` |

### Area 08 — Sport-specific Editorial · **A**

| Field | Finding |
|---|---|
| Section type | `articles` × N |
| Config fields | `AutoSource.sports[]`, `AutoSource.groups[]`, `SourceFilters.sports[]`, `SourceFilters.groups[]` |
| **Missing design / functional** | Styling only / **none** |
| Required CMS change | **None.** Per-sport sections are configuration; `enabled` + order give reorder/disable |
| **No sport is hardcoded** | Confirmed — `HomepageSection.tsx` contains no sport name |
| Content limit | Tennis 8 published, Golf 5; every other sport < 4 |
| Complexity | **None** |
| Paths | `types.ts:36,61,403–404` |

### Area 09 — Sports Directory · **A + B**

| Field | Finding |
|---|---|
| Section type | `sportsGrid` → `SportTile` |
| Config fields | `SportSelection{ mode, sportSlugs, exclude, sort, limit, fallback, emptyState }`, `cards.showEventCount/showArticleCount/showTagline` |
| Visual capability | Icon, name, event count, tagline, article count, hub link — **complete** |
| **Missing design / functional** | Decoration reduction / **none** |
| Hide-empty | Enforced in SQL via `isVisible`. ⚠️ **All 11 empty sports are currently `isVisible = true`** |
| Complexity | **Low** |
| Paths | `SportTile.tsx`, `siteLayout.ts:157` |

### Area 10 — Essential Sports Guides · **A**

| Field | Finding |
|---|---|
| Section type | `articles`, `layout: 'grid'` |
| Config fields | **`articleTypes?: string[]`** on `AutoSource` **and** `SourceFilters` |
| **Missing functional** | **None. No new taxonomy needed** |
| Content | Event Guide 15 · General Information 3 · How to Watch 2 · Update 2 · History 1 · Results 1 |
| Complexity | **None** |
| Paths | `types.ts:42,61` |

### Area 11 — Editorial Commitment · **A**

| Field | Finding |
|---|---|
| Section type | `block` → `GlobalBlock` |
| Config fields | `GlobalBlock{ name, type: 'message'\|'cta'\|'featuredStory', enabled, title, text, cta, articleId, placements, startAt, endAt }` + section `container`, `mobile` |
| Visual capability | A block with no container config renders byte-identically; with config it gains the shared shell |
| **Missing design / functional** | Styling / **none** |
| Required CMS change | **None.** Global Blocks architecture is **not** expanded |
| **Live state** | One `cta` block named "New block" → `homepage`, `footer_top` — a placeholder |
| Complexity | **None** |
| Paths | `HomepageSection.tsx:85–98`, `GlobalBlock.tsx` |

### Area 12 — Footer · **A + B**

| Field | Finding |
|---|---|
| Document | `footer` area |
| Config fields | `FooterConfig{ tagline, notes[], copyright, statusText, columns[]{ title, enabled, kind: 'links'\|'sports', sportsCount, links[]{ label, href, enabled, kind: 'link'\|'privacyChoices', system } }, socials[7] }` |
| **Missing design / functional** | Column rhythm, hairline treatment / **none** |
| **Live state** | 3 columns (Sports Hubs/sports·1, Editorial·6, Legal & Standards·4); tagline set; ⚠️ **no social enabled**; copy typo in the tagline |
| Legal/privacy | `privacyChoices` is `system: true` — cannot be removed |
| Complexity | **Low** |
| Paths | `src/components/layout/Footer.tsx`, `types.ts` |

---

## 4. Capability gaps and recommended solutions

### Gap 1 — Edition timing is pinned to `upcoming` *(Area 06, blocking)*

**Evidence:** `entitySelection.ts:248`.

**Recommended:** add an optional `timing?: 'upcoming' | 'current' | 'past' | 'any'` to the **new**
`editionTimeline` selection shape only, resolved through the existing
`editionTimingWhere(timing, today)`. **Do not add it to `EditionSelection`.** The `upcomingEditions`
section keeps its hardcoded `'upcoming'` and its byte-identical behaviour, satisfying §6.6's
"without changing its default upcoming-edition behaviour" literally rather than by convention.

**Rejected:** adding `timing` to `EditionSelection` with a default — it would make the existing
section's behaviour depend on a defaulted field, which is exactly the "second source of truth"
SS-DEV-03F was built to avoid.

**No migration.** `editionTimingWhere` already exists and is already used by `/events/`.

### Gap 2 — No horizontal-scroll layout primitive *(Area 06)*

`ItemGrid.module.css` is CSS Grid with no overflow mode.

**Recommended:** a dedicated `EditionTimeline.module.css` with
`display: flex; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain`,
and `scroll-behavior: smooth` disabled under `prefers-reduced-motion`. **Do not extend `ItemGrid`** —
every other section would gain an overflow mode it never uses, and `GRID_FIELDS` would need a value
that `layoutRejects` has no opinion about.

### Gap 3 — No compact date formatter *(Area 06)*

`editionDates()` produces *"9 April 2026 – 12 April 2026"*. A badge needs `APR 9–12`.

**Recommended:** add `editionDateBadge()` **beside** `editionDates()` in `src/lib/eventDates.ts`,
using the same `T00:00:00Z` + `timeZone: 'UTC'` discipline. Roughly 12 lines, no dependency.

### Gap 4 — Event media is not projected as a responsive asset *(Area 07)*

**Recommended:** extend the event query with
`include: { featuredMedia: { select: { url: true, variants: true, copyrightReview: true } } }`,
filter `copyrightReview !== 'restricted'`, and map through `toMediaAsset()`. Follows
`siteLayout.ts:157` exactly. `EventSummary` gains one optional `image?: MediaAsset`, so existing
consumers are unaffected.

### Gap 5 — No semantic colour tokens *(design system)*

**Recommended:** one `@theme` block in `src/index.css` whose values are **aliases of existing
Tailwind stone/amber**. Additive; no component changes until one opts in; no parallel system.

### Gap 6 — Centred masthead *(Area 01)*

Markup and CSS reflow of the existing three zones. **No new state, no new client code.** Keep
`--site-header-h` as the single source for header height.

### What is explicitly NOT recommended

| Not recommended | Why |
|---|---|
| **Any database migration** | Every field the 12 areas display already exists. `startDate`/`endDate`/`venue`/`location`/`featuredMediaId` are all present on `EventEdition` |
| **Any new dependency** | Native scroll + snap replaces every carousel library. Date formatting is `Intl` |
| **Any new service** | — |
| **A `most_read` sort or tag/athlete/team filters** | Would need migrations; already recorded as out of scope by SS-DEV-03 |
| **A dedicated calendar route** | §6.6 forbids expanding into a calendar platform; `/events/` already serves the CTA |
| **Changing `EditionSelection`** | See Gap 1 |
| **A second announcement system** | §6.2 forbids it; `AnnouncementBar` suffices |
| **Expanding Global Blocks** | §6.11 forbids it; `message` suffices |
| **Full Page Builder behaviour** | Out of scope by design |

---

## 5. Data and CMS architecture

### 5.1 The one new section type

```ts
| (SectionBase & {
    type: 'editionTimeline';
    eyebrow: string;
    title: string;
    count: number;                       // cards per month
    selection?: EditionTimelineSelection; // EditionSelection + timing + initialMonth
    container?: SectionContainer;
    header?: SectionHeaderConfig;
    cards?: SectionCards;
    mobile?: SectionMobile;              // no `grid` — the track is not a grid
  })
```

**Registration checklist — every one of these is required for consistency:**

| Place | Change |
|---|---|
| `types.ts` | The union member; `EDITION_TIMELINE_CARD_FIELDS`; add to `NO_GRID_TYPES` |
| `applicability.ts` | `containerFieldsFor`, `headerFieldsFor`, `cardFieldsFor`, `mobileFieldsFor`, `gridFieldsFor` |
| `validate.ts` | Section validator + selection validator, following `editionSelection()` at line 288 |
| `presets.ts` | Narrowing, so presets offer only what the type accepts |
| `defaults.ts` | **Absent from the default document** — a pre-V4.0 document must not gain a section |
| `siteLayout.ts` | `ResolvedSection` member + resolver arm |
| `HomepageSection.tsx` | New `case` |
| `previewIdentity.ts` | Selected month must affect content identity |
| CMS editor | A new panel beside the Upcoming Editions one |

### 5.2 Cache correctness

`layoutIdentity(consumer, config, now)` hashes the whole document, so new fields participate
automatically. Two things must be explicit:

1. **Keep the `#YYYY-MM-DD` suffix** for `editionTimeline` as it exists for `upcomingEditions` —
   eligibility is measured against today's UTC date.
2. **The selected month must be part of the cache key** when server-rendered via
   `?calendarMonth=`, or two months share an entry. Treat `calendarMonth` as a route-level cache
   dimension, not a layout field.

### 5.3 Backward compatibility

SS-DEV-03's governing property is that **a document saved before any of this existed renders
byte-identically, asserted rather than assumed**. V4.0 must preserve it:

- `editionTimeline` is absent from defaults, so no existing document gains it.
- `cards.variant: 'overlay'` is an added enum value; absent means today's behaviour.
- `Announcement.label` is optional; absent falls back to today's behaviour.
- The event media join adds an optional field; absent renders the typographic card.
- Styling changes to `ArticleCard`, `EventCard`, `SportTile`, `UpcomingEditionCard` and `Footer`
  **do change rendered markup**, so **F1's byte-identity assertion must be re-baselined** for the
  styling phases and re-asserted thereafter. This is the one place where the existing guarantee
  changes shape, and it should be stated in each phase's suite rather than discovered.

---

## 6. Refined seven-phase roadmap

### Phase 01 — SS-DEV-04A · Design Specification & Capability Mapping ✅ **complete**

Deliverables: these two documents. No code.

### Phase 02 — SS-DEV-04B · Brand Identity, Header & Hero

| | |
|---|---|
| **Objective** | Establish the design system and the masthead. Confirm the hero needs no code. |
| **Scope** | `@theme` semantic tokens; site-wide focus ring; centred two-row masthead; In Focus Bar restyle + optional `label`; hero **configuration only** |
| **Reuse** | `IntroBanner` entirely; `AnnouncementBar` entirely; all four font tokens; existing nav contract |
| **Files** | `src/index.css`, `layout/Header.tsx`, `site/AnnouncementBar.tsx`, `siteExperience/types.ts` (label) |
| **New CMS fields** | `Announcement.label?` (optional); optionally a header tagline |
| **Dependencies** | None. **Start here** |
| **Acceptance** | V7, V6, V2; masthead centred ≥1024px; nav/search/account/mobile unchanged; 0 announcements renders nothing; `--site-header-h` still a token; **no new client JS** |
| **Verification** | Extend `test:section-appearance`; a header/announcement browser check at 390/834/1280 |
| **Risks** | `Header.tsx` is a client component with focus management — regression risk in the Sports panel. The hero's flush treatment depends on header height |
| **Deliverables** | Tokens, masthead, strip; a note confirming the hero required no code |

### Phase 03 — SS-DEV-04C · Editorial Layout & Article Presentation

| | |
|---|---|
| **Objective** | Remove generic card decoration; establish the editorial type ladder. |
| **Scope** | `ArticleCard` all three variants; `SportTile`; `UpcomingEditionCard`; `Footer`; divider treatment. **Areas 04, 05, 08, 09, 10, 11, 12** |
| **Reuse** | Every Data Fetcher and selection semantic; `SectionShell`, `SectionHeader`, `ItemGrid` unchanged |
| **Files** | `editorial/ArticleCard.tsx`, `SportTile.tsx`, `UpcomingEditionCard.tsx`, `layout/Footer.tsx`, CSS modules |
| **New CMS fields** | **None** |
| **Dependencies** | Phase 02 tokens |
| **Acceptance** | V1, V2, V4, V8; F2 and F3 unchanged; P2, P3, P4, P9 hold; **P10 — HTML must not grow** |
| **Verification** | `test:section-appearance`, `-header`, `-design` re-baselined and re-asserted; contrast audit on every text role |
| **Risks** | **Highest blast radius of any phase** — these four components render on every public page, not just the homepage. Article, sport, event and search pages must all be re-checked |
| **Deliverables** | Restyled card family; re-baselined markup assertions |

### Phase 04 — SS-DEV-04D · Championship Event Timeline

| | |
|---|---|
| **Objective** | The `editionTimeline` section type. |
| **Scope** | Gaps 1–3: timeline selection with `timing`; `EditionTimeline` + card; `editionDateBadge()`; month rail; progressive-enhancement month switching; CMS panel; preview identity; cache dimension |
| **Reuse** | `editionTimingWhere`, `editionTimingOrder`, `visibleEventWhere`, `editionPickWhere`, `utcToday`, `SectionShell`, `SectionHeader`, `ResponsiveImage` |
| **Files** | `types.ts`, `applicability.ts`, `validate.ts`, `presets.ts`, `siteLayout.ts`, `entitySelection.ts`, `HomepageSection.tsx`, new `EditionTimeline.tsx` + `.module.css`, `eventDates.ts`, `previewIdentity.ts`, new admin panel |
| **New CMS fields** | **The `editionTimeline` section type** (absent from defaults) |
| **Dependencies** | Phase 02 tokens. **Gated by owner decisions D1 and D2** |
| **Acceptance** | All §4.6 behaviours; `upcomingEditions` byte-identical; initial month server-rendered; month buttons work without JS; no page-level horizontal overflow at 320px; keyboard month navigation; reduced-motion honoured; cache identity distinct per month |
| **Verification** | New `test:edition-timeline` + `-browser`: month boundaries, year boundaries, missing dates, multi-day, empty months, eligibility, cache identity, no-JS fallback, `residue=0` |
| **Risks** | **Highest complexity.** No eligible content to verify against — fixtures must supply `upcoming`/`active` editions, and fixture-only verification is weaker evidence than production data. Horizontal overflow is the classic mobile regression |
| **Deliverables** | Section type, renderer, CMS panel, suite, reference update |

### Phase 05 — SS-DEV-04E · Global Events & Sports Discovery

| | |
|---|---|
| **Objective** | Image-led event discovery. **Areas 07 and 09.** |
| **Scope** | Gap 4 media projection; `cards.variant: 'overlay'`; gradient scrim; typographic fallback; `inverse` full-bleed band; sports tile grid finish |
| **Reuse** | `EventSelection` entirely; `toMediaAsset`, `ResponsiveImage`, `SectionShell` `inverse` background |
| **Files** | `EventCard.tsx` + new CSS module, `siteLayout.ts`, `content.ts`, `types.ts` (`EVENT_CARD_FIELDS`), `applicability.ts`, `validate.ts` |
| **New CMS fields** | `cards.variant: 'overlay'` for `featuredEvents` |
| **Dependencies** | Phases 02 and 03 |
| **Acceptance** | V3; overlay text ≥4.5:1; **an event with no media renders a complete linked card**; copyright-restricted media excluded; media deletion protection extended; `srcSet` on every event image; no layout shift; one resolve pass |
| **Verification** | Extend `test:section-content` with event media eligibility, restriction and fallback; browser contrast check |
| **Risks** | **3 of 28 events have images** — the fallback is the main path and must be designed first, not last. Adding 8 images to the homepage works against P10 |
| **Deliverables** | Overlay variant, projection, fallback, suite extension |

### Phase 06 — SS-DEV-04F · CMS Configuration & Homepage Assembly

| | |
|---|---|
| **Objective** | Assemble the V4.0 homepage through the CMS alone. |
| **Scope** | Apply the §5.1 matrix as a **draft**; preview at three widths in both themes; publish on approval |
| **Reuse** | Everything. **No code is written in this phase** |
| **Files** | **None** — CMS records only |
| **New CMS fields** | None |
| **Dependencies** | Phases 02–05 |
| **Acceptance** | The whole page assembles with no code change; preview matches the published result; `dedupe: 'page'` prevents repetition across areas 04/05/10; thin sections stay hidden rather than padded; ad placements still enabled and positioned |
| **Verification** | Preview at 1280/834/390, light and dark; draft/published/scheduled isolation; a live comparison against the pre-change page |
| **Risks** | **Content, not code.** 22 published articles across 18 slots. Without `dedupe` the page visibly repeats. The owner must also hide the 11 empty sports and fix the footer tagline typo |
| **Deliverables** | Published homepage document; a configuration record |

### Phase 07 — SS-DEV-04G · Final Verification & Production Release

| | |
|---|---|
| **Objective** | Verify and release. |
| **Scope** | Full suite run; accessibility and contrast audit; responsive sweep; performance comparison against the documented baseline; release |
| **Dependencies** | All prior phases |
| **Acceptance** | Every V, F and P criterion; **P10 measured against 496,220 bytes**; one h1; no horizontal overflow at 320px; keyboard and touch verified; light and dark verified |
| **Verification** | All five SS-DEV-03 suites plus `test:edition-timeline`, browser variants, `npm run lint` |
| **Risks** | The homepage already fails field LCP, INP and CLS. **A lab comparison cannot prove field improvement** — field data needs weeks. Release on "no material regression", not on "improved" |
| **Deliverables** | Verification report; release; reference documentation update |

### Sequencing conflicts and shared dependencies

| Item | Shared by | Resolution |
|---|---|---|
| Semantic tokens | 02 → 03, 04, 05 | **Phase 02 must land first.** Everything else consumes them |
| `ArticleCard`/`SportTile` restyle | 03, 06 | Phase 03 before any CMS assembly, or the preview shows old styling |
| `types.ts` + `applicability.ts` + `validate.ts` | **04 and 05 both touch all three** | **Sequence 04 → 05, do not parallelise.** Concurrent edits to the applicability table are exactly the conflict SS-DEV-03F consolidated it to prevent |
| `siteLayout.ts` resolver | 04 (timeline arm), 05 (event join) | Same file, same `Promise.all`. Sequential |
| Media projection | 05 only; 04 reuses the pattern | If 04 lands first, 05 follows its precedent; otherwise 04 waits |
| Byte-identity re-baseline | 03, 05 | Re-baseline **once**, in Phase 03; Phase 05 extends it |
| Content availability | **04 blocked, 05 degraded, 06 constrained** | Owner decisions D1–D3 |

**No additional phase is needed.** The seven-phase structure holds: 02 is foundation, 03 is the
broad low-risk restyle, 04 and 05 are the two builds in dependency order, 06 is configuration, 07 is
release.

---

## 7. Risks and limitations

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| R1 | **The Championship Calendar has no eligible content** — 4 editions, all `completed`, all golf | **High** | D1. Ship disabled, or with `emptyState`, until an `upcoming` edition exists |
| R2 | **Area 07 has images for 3 of 28 events** | **High** | Design the typographic fallback as the primary path |
| R3 | **Phase 03 touches components used on every public page** | **High** | Re-baseline markup assertions; re-check article, sport, event and search pages |
| R4 | **Adding images works against the homepage's existing CWV failures** | **High** | P10 as a hard gate; accurate `sizes`; `loading="lazy"` below the fold |
| R5 | Timeline verified only against fixtures | Medium | Explicit fixture matrix: cross-month, cross-year, undated, multi-day, empty month |
| R6 | Horizontal overflow from the timeline track | Medium | `overscroll-behavior-x: contain`; test at 320px |
| R7 | Phases 04 and 05 share three validation files | Medium | Strict sequencing |
| R8 | Masthead regression in the Sports panel | Medium | Keyboard and dismissal tests before merge |
| R9 | Month selection could collide in the layout cache | Medium | Treat `calendarMonth` as a route cache dimension |
| R10 | Preset narrowing missed for the new type | Low | Registration checklist, §5.1 |
| R11 | 22 published articles across 18 slots | Medium | `dedupe: 'page'`; launch with fewer sections |
| R12 | `#B45309` on white is ≈4.9:1 — little margin | Low | Never lighten; use `amber-400` on dark |
| R13 | Tablet has no control, by design | Low | Accept; `clamp()` and the `sm:`/`md:` ladder cover it |

### Out of scope, confirmed

Per §13: GSC activation, trust-page indexing (`SS-GAP-004`), dependency vulnerabilities
(`SS-GAP-001`), Render reliability, Full Page Builder, future entity modules — and the existing
homepage Core Web Vitals failures, which this redesign must not worsen but is not chartered to fix.

---

## 8. Owner decisions required

| # | Decision | Blocks | Why it cannot be decided here |
|---|---|---|---|
| **D1** | **Championship Calendar: ship disabled, ship with an empty-state message, or create `upcoming` editions first?** All 4 editions are `completed`, so the section renders nothing today | **Phase 04** | Editorial, not technical. Building a timeline for an empty dataset may be the wrong order of work |
| **D2** | **Will edition featured images be supplied?** 0 of 4 editions have one | Phase 04 design | Without images the "image-based cards" direction becomes a typographic timeline |
| **D3** | **Will event featured images be supplied?** 3 of 28 | Phase 05 | Determines whether area 07 is "immersive" or "mostly fallback" |
| **D4** | **Confirm `editionTimeline` as a new section type** rather than extending `upcomingEditions` | Phase 04 | Adds a ninth type permanently; the alternative changes existing behaviour, which §6.6 forbids |
| **D5** | **Approve the `@theme` semantic token layer** | Phase 02 | §5.1 says not to introduce a parallel system; this is additive, but it is a system-level choice |
| **D6** | **Approve `Ivory #F7F6F2` as the light page surface** — the one genuinely new colour | Phase 02 | Changes every public page's background |
| **D7** | **Confirm the centred two-row masthead** against the documented "strict Top Bar Contract" | Phase 02 | The contract is written into the component; this supersedes it |
| **D8** | **Approve the Editorial Commitment copy** and confirm `/editorial-policy/` as its destination | Phase 06 | Editorial claims are the owner's |
| **D9** | **Confirm `/events/` as the Calendar CTA destination** | Phase 04 | Verified to exist and return 200; confirm no dedicated calendar page is wanted later |
| **D10** | **Accept that cross-month events appear in their start month only** | Phase 04 | The alternative changes existing date-window semantics |
| **D11** | **Approve re-baselining the byte-identity assertion in Phase 03** | Phase 03 | The strongest regression guarantee in the codebase; changing its baseline is a deliberate act |
| **D12** | **Approve launching with Tennis and Golf sport sections only** | Phase 06 | Content judgement |

### Owner actions that need no development

| Action | Effect |
|---|---|
| Hide the 11 empty sports (`isVisible = false`) | Area 09 stops showing zero-content tiles |
| Enable at least one social platform | Completes area 12 |
| Fix the footer tagline (*"we keep fans try to informed"*) | Copy quality |
| Replace the `articles-1rkg5` heading *"New section"* | A placeholder is live on the homepage today |
| Rename or configure the *"New block"* Global Block | It is placed on `homepage` and `footer_top` |

---

## 9. Verdict

**PASS WITH LIMITATIONS — OWNER DECISIONS REQUIRED**

The SS-DEV-02 and SS-DEV-03 foundation is strong enough that **nine of the twelve V4.0 areas need no
new functional capability** — six are pure CMS configuration, two add only styling, and area 03's
hero already matches the owner-approved direction exactly, verified against the live page.

Two areas need development, both small and well-patterned: an event media projection following an
existing precedent in the same file, and one new section type for the timeline. **No migration, no
dependency and no new service is required** — every field the design displays already exists in the
schema.

The limitations are not architectural. They are content: the Championship Calendar has **no eligible
editions**, and image-led event discovery has images for **3 of 28 events**. Those are D1–D3, and
they decide the order of the remaining work rather than its feasibility.

No capability above is claimed as verified without inspected source, a database query or a live
response behind it.

---

**Documents:** [Design Specification](SS-DEV-04A-DESIGN-SPECIFICATION.md) · this blueprint
**Phase 01 complete. Awaiting owner approval. SS-DEV-04B not begun.**
