# SS-DEV-04D — Championship Event Timeline

**Completion report · Phase 04 of 07 · SportingSpy v2.0**

Written for: the architectural reviewer of the SS-DEV-04 programme, and the
engineer who maintains the Site Experience after it.

---

## 1. Verified baseline

| Item | Value |
|---|---|
| Baseline commit | `42a6cd9574194a8fa2ac067e021b07372e2e9dd5` — *feat(homepage): add signature editorial article presentation* |
| Branch | `main`, 2 commits ahead of `origin/main`, not pushed |
| Tracked tree at start | clean (only the pre-existing untracked `docs/` material) |
| Database | `sportingspy` at `::1` (loopback), PostgreSQL 17.10. Production (Aiven) was never contacted. |
| Media storage | local |
| Node / Next / React / Prisma | 22.16.0 / 16.3.8 / 19 / 7.10.0 |

SS-DEV-04A (design specification and blueprint), 04B (masthead and hero) and
04C (editorial article presentation) are approved and closed. This phase
implements the Championship Event Timeline against that baseline.

---

## 2. Implementation and architecture summary

The timeline is a **new homepage section type, `editionTimeline`**, carried by
the existing Site Experience document. There is no second calendar entity, no
second resolver and no parallel fetching path: it reuses the Event and Event
Edition tables, the existing public-eligibility helpers, the shared
`resolveEntities` selection algorithm, the existing appearance groups, the
existing layout cache and the existing CMS panels.

### The one idea the design turns on

A feed asks *"the next N"*; a calendar asks *"this month's"*. **The month on
screen is the date window.** Everything else follows from that:

* the selection carries **no** `withinDays`, `fromDate`, `toDate` — the month
  already is the window, which also keeps `hasRelativeWindow` false, so the
  homepage gains no per-minute cache bucket;
* the selection carries **no** `sort` — a calendar is chronological by
  definition. This is the honest answer to §5's *"manual selection when it
  conflicts with the chronological presentation"*: a manual pick decides
  **which** editions may appear, never **where** on the calendar they sit, so
  there is no conflict left to resolve;
* the month is **navigation state, not configuration**, so it travels in the
  URL and in the cache key — never in the stored document.

### What was added

| Layer | File | What |
|---|---|---|
| Types | `src/lib/siteExperience/types.ts` | `EDITION_TIMINGS`, `TimelineSelection`, `TIMELINE_SELECTION_FIELDS`, `TIMELINE_CARD_FIELDS`, the `editionTimeline` union member, and the type added to `SELECTION_TYPES` |
| Validation | `src/lib/siteExperience/validate.ts` | `timelineSelection()`, the type in the `oneOf` list, the bounded `count` case arm |
| Applicability | `src/lib/siteExperience/applicability.ts` | timeline card fields; container / header / grid / mobile answer through the existing fall-through |
| Header defaults | `src/lib/siteExperience/header.ts` | the archive call to action (`/events/`) and the strapline, through the existing `DEFAULT_VIEW_ALL` / `DEFAULT_DESCRIPTION` tables |
| Queries | `server/services/public/entitySelection.ts` | month arithmetic (`shiftMonth`, `monthOf`, `monthRange`, `parseMonth`), `timelineEligibleWhere`, `timelineMonthWhere`, `timelineTrackWhere`, `timelinePickWhere`, `timelineOrder` |
| Resolver | `server/services/public/siteLayout.ts` | the `editionTimeline` plan and arm, the media fallback, the `months` parameter and the cache identity |
| Cache | `server/services/public/layoutCache.ts` | `editionTimeline` added to `hasCalendarWindow` |
| Route | `src/app/page.tsx`, `src/lib/data.ts` | `searchParams`, `timelineMonthsFromQuery`, `getHomepage(months)` |
| Renderer | `src/components/site/EditionTimeline.tsx` + `.module.css` | the section: month track, caption, grid, empty-month notice |
| Card | `src/components/editorial/TimelineEditionCard.tsx` + `.module.css` | the edition card: date plate, photograph or editorial plate, sport, title, venue, purse |
| Pure logic | `src/lib/siteExperience/timeline.ts` | month labels, the month parameter and the date-label rules, free of CSS so a Node script can import them |
| CMS | `editors.tsx`, `SectionContentEditor.tsx`, `HomepageVisualPreview.tsx` | create, configure, summarise; inert month navigation in the preview |
| Preview | `server/siteExperiencePreview.ts` | the timeline in the content preview, with the resolved month and image source |

**No `'use client'`** on either new component: both are imported by the public
server tree and by the CMS preview's client tree, exactly as `HomepageSection`
is, so the public homepage ships no JavaScript for the calendar. There is no
carousel library, no animation library, no date library and no new dependency
of any kind; the month track is native `overflow-x: auto` with
`scroll-snap-type: x proximity`, and navigation is ordinary `<a href>`.

**No database migration.** The parent-event image fallback uses the existing
`SportEvent.featuredMediaId` relation.

---

## 3. Complete timeline configuration reference

### Section fields

| Field | Type | Bounds | Default |
|---|---|---|---|
| `id` | string | entity id grammar | assigned on create |
| `type` | `'editionTimeline'` | — | — |
| `enabled` | boolean | — | `true` |
| `eyebrow` | text | ≤ 80 chars | `''` |
| `title` | text | ≤ 120 chars, **required** | `Championship calendar` |
| `count` | integer | **1–12**, editions per month | `6` |
| `container` | group | the full nine container fields | absent |
| `header` | group | the event header group, including `viewAll` | absent |
| `cards` | group | `showImage`, `showVenue`, `showPurse`, `showDates` | absent (all shown) |
| `grid` | group | `columns`, `gap` | absent |
| `mobile` | group | the full mobile group | absent |
| `selection` | object | below | absent ⇒ `{ mode: 'auto' }` |

The **archive call to action** is `header.viewAll`, not a new field: absent it
renders *All Permanent Events → `/events/`*, `null` hides it, a `CtaLink`
replaces it. This deliberately reuses the control featured events and the
sports grid already have rather than introducing a duplicate group.

### `selection` (`TimelineSelection`)

| Field | Type | Bounds | Meaning |
|---|---|---|---|
| `mode` | `auto` \| `manual` \| `mixed` | required | as every other entity section |
| `editionIds` | string[] | ≤ 24, unique | chosen editions; required for `manual`/`mixed` |
| `sports` | slug[] | ≤ 24 | narrows the automatic query |
| `events` | slug[] | ≤ 24 | narrows the automatic query |
| `exclude` | string[] | ≤ 24 | never shown, in any mode |
| `timing` | (`past`\|`ongoing`\|`upcoming`)[] | 1–3, unique | which editions may be placed; absent ⇒ all three |
| `fallback` | `backfill` \| `leave_gap` \| `hide_section` | not with `mode: auto` | replacement of unusable picks |
| `emptyState` | `{kind:'hide'}` \| `{kind:'message',text}` | text ≤ 160 | what an empty month does |

**Rejected by the validator, with the field named:** `withinDays`, `fromDate`,
`toDate`, `sort`, an unknown timing value, a repeated timing value, an empty
timing list, `manual`/`mixed` with no `editionIds`, `fallback` with
`mode: auto`, `count` outside 1–12, an empty `title`, and any unknown key.

`upcomingEditions` cannot gain `timing`, and the timeline cannot gain the date
window — the two field lists are separate and each is both an allow-list and a
required list.

---

## 4. Date, selection and ordering semantics

Every date comparison is **string arithmetic on `YYYY-MM` and `YYYY-MM-DD`**,
which compare in calendar order. No `Date` object takes part in placement, so
no timezone can move a championship by a day, and December → January is
ordinary arithmetic rather than a special case. The only "now" is the UTC day
(`utcToday()`) the rest of the resolver already uses.

### Placement

| Case | Behaviour |
|---|---|
| Same-day edition (`start === end`, or no `end`) | one card, date plate reads `5 · Jan 2027` |
| Multi-day inside one month | date plate reads `5–9 · Jan 2027` |
| **Cross-month** (29 Jan → 3 Feb) | placed **once**, under its **start** month; the plate names both months. *This release groups by start month only* |
| **Cross-year** (29 Dec → 3 Jan) | placed under the start month; the plate names both years |
| **No `startDate`** | **excluded.** A calendar cannot place an undated edition, and the timeline never invents a date for it |
| `endDate` without `startDate` | excluded, by the same rule |
| Edition of a hidden event or hidden sport | never appears, automatically or as a pick |
| `cancelled` | **`EditionStatus` has no `cancelled` value** (it is `upcoming \| active \| completed \| archived`). "Otherwise ineligible" therefore resolves to the status/date gates of `editionTimingWhere` and the `timing` choice. No status was invented — see §12 |

### The month window

`startDate >= '<month>-01' AND startDate < '<nextMonth>-01'` — half-open, so
February's length never matters.

### The month track

Twelve months: **2 back, the selected month, 9 ahead**. The default selected
month is the current UTC month unless a valid `m.<sectionId>` parameter says
otherwise. Prev/next step one month and roll over the year. A month with
content carries a dot **and** a screen-reader count, so the indicator is never
colour alone.

### Selection and ordering

1. **Public eligibility** — visible event, the `timing` buckets, and the month. In SQL.
2. **Exclusions** — removed next, so an exclusion always beats a pick.
3. **Manual picks** — judged against *exactly the same* predicate as automatic candidates, month included. A pick that starts in another month is reported `unavailable` and is not shown.
4. **Automatic fill** — `auto`/`mixed` fill to the count by design; `manual` fills only to *replace* unusable picks, and only under `backfill`.
5. **The count** caps the month.
6. **Chronological re-sort**, always: `startDate` → `endDate` → `year` → `id`. The final `id` makes two editions beginning on the same day deterministic across every request and every cache entry.

So a manual or mixed timeline chooses the **membership** of a month; the
**order** is the calendar's. That is the documented resolution of §5's
conflict question.

### Empty months

A calendar with an empty month is still a calendar: by default it keeps its
heading, its archive link and its whole month track, and says the month is
empty in place, so a visitor can move to a month that has something in it.
This is the single, deliberate departure from the shared empty-state contract,
and only for the default. `fallback: hide_section` still hides it outright, an
explicit `emptyState: { kind: 'hide' }` still drops it, and
`emptyState: { kind: 'message' }` still replaces the built-in line.

---

## 5. Media fallback strategy

Per resolved edition, in order:

1. **The edition's own `featuredMediaId`**, if the asset exists and is not
   `copyrightReview: 'restricted'`.
2. **The parent event's `featuredMediaId`**, under the same gate — used only
   when the edition has none of its own and the relationship is present.
3. **An intentional editorial plate** — a tokenised gradient panel carrying the
   sport name in the display face. Not a stock photograph, not a stretched
   logo, and marked `aria-hidden` because the sport is already in the card.

Both candidate ids for the whole page are collected and resolved in **one**
`mediaItem.findMany`, in the same style as the existing intro/background
lookup, so the fallback costs no query per edition. Delivery is the existing
`ResponsiveImage` (`<picture>` with AVIF/WebP srcsets and intrinsic width and
height), so Media Library integration, responsive delivery, image
accessibility and the restricted-media exclusion are the project's existing
ones, unchanged. `imageSource` (`edition` | `event` | `null`) is reported in
the CMS preview so an editor can see which rung was used.

**No migration and no new media relationship were created.** The feature fits
the existing schema; nothing had to be documented as unsupported.

---

## 6. Cache and preview behaviour

* `hasCalendarWindow` now answers true for `editionTimeline`, so the homepage
  identity carries the UTC date (`#YYYY-MM-DD`) and a cached entry cannot
  outlive the day it was built for.
* The selected months are folded into the identity **only when a request
  actually carries one**: `layoutIdentity('homepage', months.size ? { doc, months } : doc)`.
  A homepage without a timeline, and a timeline on its default month, keep
  exactly the key and the single shared entry they had.
* Two months are two entries; the same month is one entry. **Two timelines on
  one page do not share navigation state**: each owns `m.<its own id>`, and
  swapping their months is a different identity.
* A relative window is impossible, so no volatile minute bucket is introduced.
* Content writes invalidate through the existing public cache, unchanged.
* A staff draft preview still resolves live and neither reads nor fills the
  shared cache.
* The Unified Visual Preview renders the calendar through the **same**
  `HomepageSection` → `EditionTimeline` components as the public page. Month
  navigation there is **inert**: the links are rendered as `<span>`s with no
  `href` at all (`linkMonths={false}`), on top of the preview body's existing
  capture-phase click cancellation. A click can therefore neither leave the
  console nor discard unsaved work.

Three bounded queries per distinct (month, filters) group, never per edition:
(A) the month's rows, `take = count`, with the parent event's artwork fields
included in the same row; (B) a **`groupBy({ by: ['startDate'], _count })`
aggregate** across the twelve visible months for the indicators — see
COR-04D-01 in §9.5, which replaced an earlier capped row scan; (C) the chosen
editions, when a selection has any.

---

## 7. Recommended CMS configuration

For the first homepage placement, once suitable edition content exists:

| Setting | Recommendation | Why |
|---|---|---|
| Position | below *In Focus* and *Latest Articles*, above the sport desks | the calendar is reference, not news |
| `title` | `Championship Calendar` | plain, scannable |
| `eyebrow` | `Fixtures` | |
| `count` | **6** | three across on desktop, two clean rows |
| `selection.mode` | **`auto`** | the calendar should not need curating every month |
| `selection.timing` | **leave unset** (all three) | a calendar that hides last month's results is not a calendar |
| `selection.sports` / `events` | leave unset | let the month decide |
| `selection.emptyState` | leave unset | keep the navigation in an empty month |
| `header.viewAll` | leave unset | `/events/` is correct |
| `cards` | leave unset | image, dates, venue and purse all shown |
| `grid`, `mobile`, `container` | leave unset | the section's own responsive rules are tuned |

Use `mode: 'mixed'` with one or two `editionIds` only to **guarantee** a
marquee championship a place in a crowded month; it will still sit in date
order. Use `timing: ['upcoming']` only if the owner decides past months should
be blank.

**Activation is deliberately not performed.** Per §10 of the directive the
timeline must not appear on the production homepage until verified, suitable
edition content exists and the owner approves. No production CMS change was
made, and the local stored homepage document still contains no
`editionTimeline` section (verified after every run).

---

## 8. Responsive visual evidence

`docs/dev/SS-DEV-04D-evidence/` (16 PNGs, regenerated by
`npm run test:edition-timeline-browser`, which also writes them to the
git-ignored `verification/edition-timeline/`).

| File | What |
|---|---|
| `calendar-1280-light.png`, `calendar-1280-dark.png` | desktop, both themes |
| `calendar-834-light.png`, `calendar-834-dark.png` | tablet |
| `calendar-390-light.png`, `calendar-390-dark.png` | phone |
| `calendar-320-light.png`, `calendar-320-dark.png` | narrow phone |
| `empty-month-1280-*.png`, `empty-month-390-*.png` | an empty month keeping its navigation |
| `homepage-1280-light.png`, `homepage-1280-dark.png` | the whole page in context |
| `cms-content-panel.png` | the content selection panel for the new type |
| `cms-visual-preview.png` | the Unified Visual Preview rendering the calendar |

The captures show the same-day plate (`5 · Jan 2027`), the span plate
(`5–9 · Jan 2027`), the cross-month plate (`28 · Jan 28 – Feb 4, 2027`), the
editorial plate where no eligible image exists, the selected-month indicator,
and the month track scrolling inside itself at 320 px.

---

## 9. Verification results

### 9.1 Types and build

* `npm run lint` (`tsc --noEmit`) — **clean**.
* `npm run build` — **exit 0**, compiled successfully.

### 9.2 New, durable, repeatable suites

Both registered in `package.json` beside the existing SS-DEV-03/04 suites.

| Suite | Result |
|---|---|
| `npm run test:edition-timeline` (pure; no database, no fixtures) | **99 PASS, 0 FAIL**, residue 0 |
| `npm run test:edition-timeline-browser` (database + Chromium) | **158 PASS, 0 FAIL**, residue 0, field mismatches 0 |

These are the counts **after** the closeout extensions of §9.5 (84 and 127
before them).

The pure suite covers backward compatibility, the validation contract (every
accepted and every rejected field), applicability, month arithmetic across
December and January, the SQL the three queries build, `resolveEntities`
behaviour and tie-breaking, cache identity, the month parameter and the date
labels.

The browser suite covers, against ten isolated fixture editions (same-day,
multi-day, cross-month, cross-year track, past, ongoing, undated, outside the
track, restricted image, hidden event):

* default navigation state, the twelve-month track, December and January tracks;
* placement by start month, a cross-month edition **not** repeated, undated and
  hidden-event editions never placed, correct per-month counts;
* deterministic order and same-start-day tie-breaking;
* all four timing combinations;
* automatic, manual and mixed selection, picks outside the month, exclusions
  beating picks, the count as the cap, sport filters;
* the whole media fallback chain, including restricting an asset live and
  clearing it again;
* empty months, a configured message, an explicit `hide`, and `hide_section`;
* cache identity per month and per instance, the day boundary, and content
  invalidation by hiding and restoring the parent event;
* the rendered page: one H1, crawlable canonical `/{sport}/{event}/{year}/`
  links, `rel="nofollow"` month links, a canonical URL with no month parameter,
  five invalid month parameters ignored rather than rejected, a repeated
  parameter treated as absent, an unknown section's parameter changing nothing;
* **no page-level horizontal overflow at 1280 / 834 / 390 / 320 px**;
* light and dark themes resolving ink from the shared tokens;
* keyboard focus on a month link with no `tabindex` anywhere;
* **JavaScript disabled**: the calendar renders and a month link navigates;
* the legacy `upcomingEditions` panel **byte-identical** whatever month the
  calendar shows, with no month parameter leaking into it;
* the CMS: the new type offered, the controls it must and must not show, the
  timing choice saved and reloaded, no unsupported field ever written, the
  Unified Visual Preview rendering through the shared component with inert
  months, publish, draft/published/**scheduled** isolation, and reset;
* query and payload measurement (§10).

### 9.3 Existing suites re-run (regression)

| Suite | Result |
|---|---|
| `test:section-content` | ALL PASS, residue 0 |
| `test:section-design` | ALL PASS, residue 0 |
| `test:section-appearance` | ALL PASS, residue 0 |
| `test:section-header` | ALL PASS, residue 0 |
| `test:section-presets` | ALL PASS, residue 0 |
| `test:layout-cache` | all Batch 5 cache checks passed, residue 0 |
| `test:site-experience` | **38 PASS, 0 FAIL**, documents and rows restored |
| `test:content-query` | all checks passed |
| `test:data-fetcher-integration` | all checks passed, `homepageRestored=true` |
| `test:section-appearance-browser` | **31 PASS, 0 FAIL** |
| `test:section-design-browser` | **107 PASS, 0 FAIL** |
| `test:section-content-browser` | **86 PASS, 0 FAIL** |
| `test:section-presets-browser` | **76 PASS, 0 FAIL** |

Unrelated suites that passed in earlier phases were not repeated, per §8.

### 9.4 One defect found and fixed during verification

The overflow check failed at 390 px and 320 px with a constant 710 px document
width. Cause: the month links' `.sr-only` labels are absolutely positioned, and
with no positioned ancestor their containing block was the page itself, so they
escaped the scroller and widened the document on a phone. Fixed by giving
`.month` and `.step` `position: relative`. Re-verified: overflow 0 at all four
widths. The suite's probe now names the offending element, ignoring anything
with a clipping ancestor.

### 9.5 Final architectural closeout checks

Three focused checks were run after conditional acceptance. Two found real
gaps and were corrected; one found none and was proven instead.

#### COR-04D-01 — month indicator accuracy · **gap found, corrected**

The twelve-month indicator query was a row scan capped at `take = 288`
(`TIMELINE_TRACK_MONTHS * 24`). A window holding more eligible editions than
that would have under-counted the later months — the cap is reached in start-date
order, so the months at the end of the track go dark while still holding
content. Demonstrated with a 300-edition fixture month.

Corrected in `server/services/public/entitySelection.ts` and
`server/services/public/siteLayout.ts`:

* the capped scan is replaced by one
  `prisma.eventEdition.groupBy({ by: ['startDate'], where: timelineTrackWhere(…), _count: { _all: true } })`
  for the whole track. It is bounded by the number of **distinct start dates**
  in twelve months (≈366 rows at most), not by the number of editions, and it is
  **one** query — no per-month and no per-edition round trip. Verified: a
  crowded month costs no extra query.
* the indicators are now **mode-aware**. `timelineTrackWhere` restricts to the
  chosen ids under `mode: 'manual'`, and the new `timelineTrackKey` keeps an
  automatic and a manual timeline over the same filters from sharing one
  answer.

**Indicator semantics, stated:** an indicator reports **eligible inventory** for
that month — public eligibility, `timing`, sport and event filters, exclusions
and (under `manual`) the chosen ids all apply — **not** the resolved displayed
page. A month whose dot says five while `count: 3` is honest: three are shown,
five could be. The `count` cap is a presentation limit on the month in view, and
deliberately does not shrink the dots, because a dot's job is to say *where to
navigate*. `fallback` and `emptyState` are resolution policies for the month in
view and do not alter the indicators.

#### COR-04D-02 — URL and cache safety · **two gaps found, corrected**

| Check | Result |
|---|---|
| Unknown section parameter (`m.nope`) | already ignored — the route maps only enabled `editionTimeline` ids |
| A parameter naming a non-timeline section | already ignored, same mechanism |
| A parameter naming a **disabled** timeline | already ignored; verified it cannot fragment the cache |
| An unrelated query string (`?utm_source=…`) | already ignored — never read |
| Month/year bounds | **gap**: `MONTH_RE` alone admitted `0000-01` … `9999-12`, ≈120,000 mintable keys per timeline |
| Explicit default month | **gap**: `?m.x=<current month>` minted a second entry holding a byte-identical page |
| Unbounded growth | existing safeguard reused: `server/publicCache.ts` `MAX_ENTRIES = 2000`, oldest-first eviction |
| Independent timelines | each owns `m.<its own id>`; swapping months is a different identity — unchanged and verified |
| Canonical, sitemap, indexing | unchanged — see below |

Corrections, both minimal:

* `parseMonthInRange` bounds an accepted month to **±10 years** of today
  (`TIMELINE_RANGE_YEARS = 10`, `TIMELINE_RANGE_MONTHS = 241`). Anything outside
  falls back to the default month rather than being honoured. Verified at both
  edges and one month past each.
* `timelineMonthsFromQuery` drops a month equal to the current month, so an
  explicit default-month URL collapses onto the shared default entry.

Indexing behaviour is unchanged and was re-verified: `generateMetadata` for `/`
was not touched, so the canonical stays `/`; month links carry
`rel="nofollow"`; the sitemaps contain no month parameter and the homepage
appears at most once across them.

#### COR-04D-03 — activation safety · **no gap; proven**

* A timeline created in the **draft** does not appear on the published homepage,
  and the published document is left untouched field for field.
* Both draft timelines are visible to a **staff draft preview**, as intended.
* A timeline that is **published while `enabled: false`** still renders nothing.

Existing section creation and publication contracts were not altered.

**Launch policy, recorded.** The timeline must remain **disabled** during final
homepage assembly, and stays disabled until suitable, verified edition content
exists *and* the owner approves activation. It is not active in any stored
homepage document — local draft, published or scheduled — and no production CMS
change was made. The last check above establishes that the `enabled` flag alone
is a sufficient and safe gate: a disabled section can be assembled, saved and
even published without reaching a visitor.

#### Re-verification after the corrections

| Step | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run build` | compiled successfully |
| `npm run test:edition-timeline` | **99 PASS, 0 FAIL**, residue 0 |
| `npm run test:edition-timeline-browser` | **158 PASS, 0 FAIL**, `residue=0 areas=5 fieldMismatches=0` |
| `npm run test:layout-cache` (cache behaviour changed, so re-run) | all Batch 5 cache checks passed, residue 0 |
| `git status verification` | empty |

Unrelated suites already green were **not** re-run. The 300-edition bulk
fixture is created and removed inside its own block and swept again in the
`finally` handler; it is counted in the residue assertion.

---

## 10. Performance and query measurements

Route-level, local, uncompressed, measured through the production build with
`PUBLIC_CACHE_TTL_SECONDS=0` and `PRISMA_QUERY_LOG=true` — these are **actual
route measurements, not build assets**.

| Measurement | Without the calendar | With the calendar |
|---|---|---|
| `GET /` HTML | 44,769 B | 59,724 B |
| `GET /` database round trips | 13 | 16 |

| Month | HTML | Queries |
|---|---|---|
| A month with four editions (`count: 6`) | 65,519 B | 17 |
| The **same month** capped at one edition | 59,967 B | 17 |
| An empty month | 57,617 B | 16 |

**No N+1.** The same month resolved with a cap of one edition and with a cap of
six costs the *same* number of queries while rendering demonstrably more cards
— which is exactly what an N+1 would make visible. The calendar adds **three**
bounded queries (the month, the track counts, the chosen editions when any),
plus **one** batched media lookup when any resolved edition or parent event has
artwork; an empty month skips the media lookup, hence 16 rather than 17.

The fixture page is two sections; the +14,955 B on `/` is the calendar section
itself on a month with one edition, including the twelve-month track. This is a
**local reference point for the SS-DEV-04G review, not a production
measurement**, and it is recorded here alongside the 04C figure (+7.77 % for
the editorial article presentation) for that review.

---

## 11. Database restoration evidence

* Every mutating run asserted `checkDatabaseUrlIsLocalDev` before touching
  anything. **Production was never contacted.**
* All five `SiteExperience` rows were snapshotted before any write and restored
  in `finally`, then compared **field by field** (nine columns × five areas,
  dates normalised to ISO): `areas=5 fieldMismatches=0` on every run.
* `scheduled` and `scheduledFor` were cleared back to their snapshot values
  after the scheduling checks. **No draft was synchronised to published as a
  cleanup shortcut**; the published column was restored from the snapshot.
* Fixtures (1 user, 2 sports, 3 events, 10 editions, 3 media items, plus the
  300-edition crowded-month batch added for COR-04D-01) were removed and
  counted: `residue=0` on every run.
* The local stored homepage document was re-read afterwards and contains **no**
  `editionTimeline` section in draft, published or scheduled, and
  `scheduledFor` is null for all five areas.
* Tracked PNGs under `verification/site-experience/` regenerated by
  `test:site-experience` were restored with `git checkout -- verification`;
  `git status verification` is empty. The new
  `verification/edition-timeline/` folder is inside the git-ignored
  `/verification/` path.

---

## 12. Changed files, deviations, blockers and limitations

### Changed (15 files)

```
package.json                                        (2 new scripts)
server/services/public/entitySelection.ts           +146/-6
server/services/public/layoutCache.ts               +4/-2
server/services/public/siteLayout.ts                +195/-11
server/siteExperiencePreview.ts                     +11/-4
src/app/page.tsx                                    +15/-4
src/components/admin/site/HomepageVisualPreview.tsx +5/-2
src/components/admin/site/SectionContentEditor.tsx  +89/-21
src/components/admin/site/editors.tsx               +21/-3
src/components/site/HomepageSection.tsx             +15/-4
src/lib/data.ts                                     +44/-4
src/lib/siteExperience/applicability.ts             +4/-1
src/lib/siteExperience/header.ts                    +3
src/lib/siteExperience/types.ts                     +39/-3
src/lib/siteExperience/validate.ts                  +41/-5
```

### Added (7 files)

```
src/components/site/EditionTimeline.tsx              100
src/components/site/EditionTimeline.module.css       106
src/components/editorial/TimelineEditionCard.tsx      53
src/components/editorial/TimelineEditionCard.module.css 88
src/lib/siteExperience/timeline.ts                    54
server/scripts/verify-edition-timeline.ts            247
server/scripts/verify-edition-timeline-browser.ts    776
```

**Committed total: 22 files, +2,018 / −42**, including both durable
verification scripts and their two `package.json` registrations.

Not committed, and deliberately excluded: `docs/dev/SS-DEV-04D-COMPLETION-REPORT.md`
and the 16 PNGs of `docs/dev/SS-DEV-04D-evidence/`, the regenerated
`verification/` output, build output, the pre-existing untracked `docs/`
material from earlier phases, and the temporary probe scripts used while
diagnosing the overflow defect (deleted).

### Commit

| Item | Value |
|---|---|
| Commit | **`a80be56da4b924befd71eeab5a21b5797e1d4bd2`** |
| Message | `feat(homepage): add championship edition timeline` |
| Scope | the 22 files above, nothing else |
| Credential scan of the staged diff | clean — the only two matches are a per-run `crypto.randomUUID()` fixture password and an **empty** `GEMINI_API_KEY: ''` override in the suite's spawn env. No connection string, no key, no token. |
| Pushed / deployed | **no** |

No migration, no new dependency, no new external service, no production change,
no unrelated route touched, no Iconic Global Events, no Sports Directory or
Footer work, no unrelated refactoring.

### Deviations from the directive, stated

* **D1 — the archive CTA is `header.viewAll`, not a new `archiveCta` field.**
  §3 asks for "a configurable archive CTA defaulting to `/events/`"; §5 asks to
  "expose applicable existing section appearance controls rather than
  introducing duplicate configuration groups". A section-level `archiveCta`
  would have duplicated `header.viewAll`, so the existing control was extended
  with the `/events/` default instead. Behaviour is as specified.
* **D2 — a default empty month keeps the calendar** rather than being dropped
  as an empty section. Reasoned in §4; both explicit empty-state policies still
  behave as the shared contract says.
* **D3 — scheduling was verified at the document layer**
  (`effectiveDocuments` with a future and then a past `scheduledFor`) rather
  than by driving the *Schedule Homepage* dialog, which needs a date-picker
  interaction that adds flakiness without adding coverage. Save, reload,
  preview, publish and reset **are** driven through the console.

### Limitations

* **L1 — cross-month editions are grouped by start month only**, as §4
  instructs "for this release". A championship running 29 Jan → 3 Feb does not
  appear under February. If the owner later wants it in both, that is a
  deliberate follow-up, not a bug.
* **L2 — an edition with no `startDate` never appears on the timeline.** It
  still appears in *Upcoming Editions*, which has an undated-last ordering.
  This is stated in the CMS panel ("only editions that have a start date to
  place them on") and in the picker, which does not offer undated editions.
* **L3 — there is no `cancelled` status in the schema.** §4 asks for defined
  behaviour for "cancelled or otherwise ineligible editions"; the closest
  existing states are `completed`/`archived` plus the date gates, and these are
  covered. No status was invented and no migration was proposed.
* **L4 — the figures in §10 are local and from a two-section fixture page**,
  with no compression and no field data. They are a reference point for
  SS-DEV-04G, not a production claim.
* **L5 — applying an appearance preset writes the whole group it owns.** The
  same contract recorded as L6 in the 04C report applies to a timeline's
  `cards` group; it is existing behaviour, reported rather than changed.
* **L6 — the timeline is not active anywhere.** It has never been placed on the
  local or production homepage. Activation is an owner decision under §10.
* **L7 — month navigation is a full page load.** This is deliberate: it is what
  makes the calendar work without JavaScript and keeps the section out of the
  client bundle. A visitor on a slow connection pays one navigation per month.

### Blockers

None.

---

## 13. Final verdict

**PASS WITH LIMITATIONS.**

Every §2–§7 requirement is implemented against the existing architecture, with
no new entity, resolver, dependency, migration or production change. §8's
verification is complete and green: **99 + 158** new checks, 0 failures, plus 13
existing suites re-run clean. §9's database safety held on every run, with
field-by-field restoration proven and zero residue. One real defect (a phone
overflow caused by absolutely-positioned screen-reader labels escaping the
month scroller) was found by the new checks and fixed.

The limitations are L1–L7 above: all are scope statements or recorded existing
contracts, none is a defect, and two (L1, L3) are explicitly what the directive
asked for in this release.

The three closeout checks of §9.5 are complete: COR-04D-01 and COR-04D-02 each
found a real gap and were corrected inside the existing architecture, with no
migration, no new dependency and no new query per month or per edition;
COR-04D-03 found no gap and the launch policy is recorded.

**Accepted and committed as `a80be56da4b924befd71eeab5a21b5797e1d4bd2`.
Nothing was pushed or deployed, no production CMS change was made, no migration
or dependency change was introduced, the timeline is active nowhere, and
SS-DEV-04E has not been begun.**
