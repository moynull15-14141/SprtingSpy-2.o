# SS-DEV-04E — Global Events & Sports Discovery

**Completion report · Phase 05 of 07 · SportingSpy v2.0**

Written for: the architectural reviewer of the SS-DEV-04 programme, and the
engineer who maintains the Site Experience after it.

---

## 1. Verified baseline

| Item | Value |
|---|---|
| Baseline commit | `a80be56da4b924befd71eeab5a21b5797e1d4bd2` — *feat(homepage): add championship edition timeline* |
| Branch | `main`, 3 commits ahead of `origin/main`, not pushed |
| Tracked tree at start | clean (only the pre-existing untracked `docs/` material) |
| Database | `sportingspy` at `::1` (loopback), PostgreSQL 17.10. Production (Aiven) was never contacted. |
| Media storage | local |
| Node / Next / React / Prisma | 22.16.0 / 16.3.8 / 19 / 7.10.0 |

Recovered and implemented against the approved design: SS-DEV-04A
§4.7 (Iconic Global Events), §4.9 (Sports Directory), §4.11 (Editorial
Commitment), §4.12 (Footer), the blueprint's Areas 07, 09, 11 and 12, Gap 4
(event media is not projected as a responsive asset) and the Phase 05 row of
the roadmap. SS-DEV-04A–04D are closed; no audit was repeated.

---

## 2. Implementation summary

Four pieces of work, all inside the existing architecture. No new entity, no
new resolver, no migration, no dependency, no new route.

### 2.1 Iconic Global Events — the premium overlay card

`EventCard` gained an **opt-in** second presentation, reached only when the
owning homepage section stores `cards.variant: 'overlay'`:

* a 3/4 frame (4/3 below 640 px) so a row of cards is level whether its events
  have photography or not;
* `ResponsiveImage` for the eligible Media Library asset — the derived source
  set this deployment configures (WebP; AVIF is opt-in), intrinsic width and
  height, lazy;
* a **gradient**, never an opaque caption box: the readable field is carried by
  the text block itself (`rgb(0 0 0 / .86)`, fading out across its own 2.75 rem
  top padding, so it grows with the copy), with a softer vignette over the
  artwork — see COR-04E-01 in §12;
* sport eyebrow, serif title, the configured description, the current edition
  and the venue/location/cadence line, all over the scrim;
* an **editorial plate** when no eligible image exists — the sport's name set
  large and quiet behind the same scrim. This is the normal case, not the
  exception: most events carry no media.

**One link, not three.** An anchor cannot nest another anchor, so the overlay
card *is* the event's canonical destination (`/{sport}/{event}/`) and the
current edition is named as a badge rather than as a second link. The classic
card keeps both of its links, unchanged.

`cards.variant` was chosen because the approved blueprint names it
(`C: cards.variant: 'overlay'` added to `EVENT_CARD_FIELDS`). The field key is
shared with article cards; the **vocabularies are not**, and that is enforced
in one place — `cardVariantsFor(type)` in `applicability.ts` — which the
validator, the preset narrower and the CMS editor all read.

### 2.2 Event media projection

`EventSummary` was **not** widened with a lookup of its own. Instead the
homepage resolver attaches the asset:

```ts
export type FeaturedEvent = EventSummary & { image: MediaAsset | null };
```

The ids are folded into the page's **existing single batched media lookup**
(the one SS-DEV-04D added for the timeline), filtered by the same
`copyrightReview: { not: 'restricted' }` gate as every other public image. An
id missing from the result simply leaves `image` null, which is the plate path.
`summarizeEvents` — shared with `/events/`, the sport hubs and the event pages,
none of which render imagery — is untouched, so no other route pays for a
lookup it would not use. **No query per event**, proven in §7.

No migration and no new media relationship: `SportEvent.featuredMediaId`
already existed, and it is a foreign key, which the suite now confirms both
ways (an event cannot point at artwork that is not in the Library; artwork an
event uses cannot be deleted out from under it).

### 2.3 Sports Discovery Directory

`SportTile` was refined to the approved hairline directory: no box, no shadow,
a `--ss-line-strong` top rule that turns accent on hover, the sport's name in
the serif, tagline, event count and article count. Every field, every link and
every `cards` visibility toggle is unchanged; the selection, ordering,
exclusions, limit, Hide Empty Sports and empty-state behaviour are untouched.
No new configuration capability was added, because the approved design did not
need one. The tile is rendered by the homepage `sportsGrid` section **and
nowhere else**, so this is that section's presentation and not a sitewide card
redesign.

### 2.4 Editorial Commitment

Prepared through the **existing** Global Block architecture. A `cta` or
`message` block already carries the heading, the statement and the call to
action; the block *section* gained two optional, bounded presentation fields:

| Field | Values | Absent means |
|---|---|---|
| `presentation` | `classic` \| `editorial` | `classic` — the amber panel, byte for byte |
| `eyebrow` | text ≤ 80 | no eyebrow |

The editorial dress is hairline-ruled, display-serif and token-only. **No copy
is in the renderer**: the eyebrow comes from the section, the heading, statement
and CTA from the Global Block the owner configures. Global Blocks themselves
were not extended, and the renderer is shared with the other placements and
routes, which keep the classic panel.

### 2.5 Premium Footer

Presentation only: a single top hairline, eyebrow column titles, a serif
identity with the accent dot, a level desktop rhythm (identity plus four
columns at ≥1024 px, two at ≥640 px, stacked below), quieter notes and a ruled
base line. Every string, link, social profile, privacy control, legal
destination and copyright still comes from the CMS footer document, in the
order it configures; the FAQ-visibility rule (PHASE R) still applies. The
refinement is sitewide, as §6 of the directive authorises.

---

## 3. Changed-file inventory

### Modified (15)

```
package.json                                       +3/-1     (2 new scripts)
server/services/public/siteLayout.ts               +28/-9
server/siteExperiencePreview.ts                    +4/-1
server/scripts/verify-section-design.ts            +5/-2     (contract update, §6)
src/components/admin/site/SectionDesignEditor.tsx  +17/-4
src/components/admin/site/editors.tsx              +15/-2
src/components/editorial/EventCard.tsx             +54/-1
src/components/editorial/SportTile.tsx             +18/-12
src/components/layout/Footer.tsx                   +31/-32
src/components/site/GlobalBlock.tsx                +36/-1
src/components/site/HomepageSection.tsx            +8/-2
src/lib/siteExperience/applicability.ts            +11/-1
src/lib/siteExperience/presets.ts                  +18/-3
src/lib/siteExperience/types.ts                    +20/-4
src/lib/siteExperience/validate.ts                 +18/-5
```

### Added (6)

```
src/components/editorial/EventCard.module.css      200 lines / 5,672 B
src/components/editorial/SportTile.module.css       93 lines / 2,063 B
src/components/layout/Footer.module.css            200 lines / 4,157 B
src/components/site/GlobalBlock.module.css          86 lines / 1,946 B
server/scripts/verify-global-events.ts             147 lines
server/scripts/verify-global-events-browser.ts     915 lines
```

**Total: 21 files, +1,927 / −80.** Plus this report and
`docs/dev/SS-DEV-04E-evidence/` (41 PNGs, excluded from the commit).

No migration, no dependency change, no external service, no unrelated
refactoring, no production change. Accepted and committed at final acceptance
as **`011af95c7d3b42979c8c712872a6fa203cd72857`** —
*feat(homepage): enhance global events and sports discovery*. Not pushed:
`origin/main` remains at `329ed31`. Screenshots, generated artifacts, fixture
output and documentation are excluded from the commit.

---

## 4. New and reused CMS capabilities

### New (four optional fields, all backward-compatible)

| Capability | Where | Values | Absent means |
|---|---|---|---|
| `cards.variant` on `featuredEvents` | Cards and items | `classic` \| `overlay` | classic |
| `cards.showImage` on `featuredEvents` | Cards and items, **only in the overlay** | boolean | shown |
| `presentation` on a `block` section | Section fields | `classic` \| `editorial` | classic |
| `eyebrow` on a `block` section | Section fields | text ≤ 80 | nothing rendered |

The CMS offers the event vocabulary by name — *Classic information cards* /
*Premium image overlay* — and **never** offers an article card shape for an
event section, nor an article-only toggle. The image toggle appears only when
the overlay is chosen, with a plain note that most events have no eligible
image today.

### Reused, unchanged

`EventSelection` entirely (mode, `eventIds`, scope, sports, groups, exclusions,
sort, fallback, empty state); `SportSelection` entirely (mode, `sportSlugs`,
exclusions, sort, limit, Hide Empty Sports, empty state); the container,
header, grid and mobile groups; the appearance presets and their reset; the
Media Library and its usage and deletion protections; responsive image
delivery; the Unified Visual Preview; and the draft / published / scheduled
lifecycle.

**The preset replacement contract was not altered.** One correction was needed
inside it, not to it: see §6.

---

## 5. Media integration and fallback behaviour

| Case | Behaviour | Verified |
|---|---|---|
| Event with a cleared Media Library asset | AVIF + WebP source sets, alt text from the Library, intrinsic 1600×900, lazy | ✅ |
| Event with no `featuredMediaId` | editorial plate; card complete and linked | ✅ |
| Event whose asset is `copyrightReview: 'restricted'` | asset excluded by the same gate as every other public image; plate | ✅ |
| Event referencing an asset that is not in the Library | **impossible** — the relation is a foreign key; the attempt is refused | ✅ |
| Deleting artwork an event uses | refused | ✅ |
| Photography turned off (`showImage: false`) | every card uses the plate | ✅ |
| Resolution cost | one batched `mediaItem.findMany` for the whole page, shared with the timeline; **none at all** when no shown event has artwork | ✅ |

Nothing is fabricated: no stock photography, no placeholder, no broken image
container. The plate is a deliberate typographic treatment, and it carries the
sport, the title, the metadata and the link.

---

## 6. Backward compatibility

* Every section type stored before this phase round-trips **byte for byte**
  through the validator (checked for `featuredEvents`, `sportsGrid`, `block`
  and `articles`).
* A document with no `cards` group stores none; a block with no `presentation`
  and no `eyebrow` stores neither. The two new block fields are accepted as
  keys **only when the stored document carries them**.
* The classic event card, the classic block panel and the existing grids render
  exactly as before — confirmed on the homepage and on `/events/`, a sport hub
  and an event page, none of which pass a `cards` group at all.
* An article section still rejects `overlay`; an event section still rejects
  every article shape (`auto`, `lead`, `standard`, `compact`) and every
  article-only toggle.

### One correction, inside the preset system

Adding `variant` to `EVENT_CARD_FIELDS` exposed a real gap: `presetFor` narrowed
a preset's appearance **by field name only**, so three presets would have
written an article shape (`standard`, `compact`) onto an event card and
produced a document the validator refuses. `presetFor` now narrows a value the
type's vocabulary cannot accept exactly as it narrows an unsupported field. The
replacement contract itself is unchanged — a preset still replaces the whole
group it owns — and `presentation` was added to `EDITORIAL_FIELDS` so the
existing preset suite guards it as it already guarded `eyebrow`.

`server/scripts/verify-section-design.ts` asserted that `featuredEvents` does
*not* accept `variant`. That assertion was this phase's contract change, so the
durable suite was updated to the new contract (the event vocabulary is accepted,
the article shapes are still refused) rather than worked around.

---

## 7. Verification results

### 7.1 Types and build

* `npx tsc --noEmit` — **clean**.
* `npm run build` — **compiled successfully**.

### 7.2 New durable suites

Both registered in `package.json` beside the existing SS-DEV-03/04 suites.

| Suite | Result |
|---|---|
| `npm run test:global-events` (pure; no database, no fixtures) | **71 PASS, 0 FAIL**, residue 0 |
| `npm run test:global-events-browser` (database + Chromium) | **199 PASS, 0 FAIL**, `residue=0 areas=5 fieldMismatches=0` |

The pure suite covers backward compatibility, both variant vocabularies and
their mutual rejection, applicability, the event visibility toggles, the block
section's presentation and eyebrow (including bounds and the groups a block
still refuses), preset narrowing across every preset, and the untouched
selection contracts.

The browser suite covers, with isolated fixtures (3 sports — one hidden, one
deliberately empty; 7 events — bright-artwork, dark-artwork, long-copy,
unillustrated, restricted-artwork, foreign-key-refused and hidden; **3 real
media items produced through `createMediaFromUpload`**, so the pipeline derives
and stores actual bytes; 1 global block; 2 editions):

1. the media chain at the resolver, in the DOM and **over the wire** — the
   derived source set this deployment configures, `sizes`, the width actually
   selected at 1280 px and at 390 px, alt text, intrinsic dimensions, lazy
   loading, and that **no `/media/` response failed**;
2. restricted, absent and foreign-key-protected artwork;
3. automatic, manual and mixed event selection, exclusions, `backfill`,
   `leave_gap`, `hide_section` and the configured empty-state message;
4. the sports directory: visibility, Hide Empty Sports, exclusions, limit,
   manual order and the public article/event counts;
5. the Editorial Commitment's eyebrow, heading, statement and CTA target;
6. the footer's configured columns and **every** configured link, the sports
   group within its count, the privacy control, the tagline and the copyright,
   with the existing FAQ-visibility rule honoured;
7. `/events/`, a sport hub and an event page rendering no overlay and keeping
   the classic card;
8. 1280 / 834 / 390 / 320 px in **both** themes — no page-level horizontal
   overflow, the band and the directory visible at every width;
9. one H1, a single focusable link per card, keyboard reachability, and the
   whole page working with **JavaScript disabled**;
10. the CMS: the overlay offered by name, article controls not offered, the
    default-to-overlay change saved, reloaded and shown, the block's editorial
    presentation and eyebrow saved on the section (the block document
    untouched), and the Unified Visual Preview rendering both through the
    shared public components;
11. draft / published / scheduled isolation, including a scheduled overlay
    before and after its time;
12. the SS-DEV-04D timeline still resolving and rendering beside all of it;
13. **photometric contrast** (COR-04E-01): every visible text run in the
    overlay — eyebrow, title, standfirst, edition badge and each metadata item
    — measured against the *rendered* background, read back out of a PNG of the
    card with the text hidden, over bright and over dark artwork, at WCAG AA
    (4.5:1, or 3:1 for large text);
14. **content resilience** (COR-04E-03): a long title, a long standfirst, an
    edition badge and venue information at 1280 / 390 / 320 px — no card-level
    or page-level horizontal overflow, no run escaping the card vertically, no
    overlapping runs, the title never clipped, and the standfirst clipped only
    by its deliberate two-line clamp.

### 7.3 Existing suites re-run, by changed-file scope

| Suite | Result |
|---|---|
| `test:section-design` | ALL PASS (after the contract update of §6) |
| `test:section-content` | ALL PASS, residue 0 |
| `test:section-header` | ALL PASS, residue 0 |
| `test:section-presets` | ALL PASS, residue 0 |
| `test:edition-timeline` | ALL PASS, residue 0 |
| `test:layout-cache` | all Batch 5 cache checks passed |
| `test:content-query` | all checks passed |
| `test:data-fetcher-integration` | all checks passed, `homepageRestored=true` |
| `test:site-experience` | **38 PASS, 0 FAIL** |
| `test:section-design-browser` | **107 PASS, 0 FAIL** |
| `test:section-content-browser` | **86 PASS, 0 FAIL** |
| `test:section-presets-browser` | **76 PASS, 0 FAIL** |
| `test:edition-timeline-browser` | **158 PASS, 0 FAIL** (04D regression) |
| `test:pages` | 18 checks passed (the footer-link contract) |
| `test:phase-f` | all 11 groups passed (footer, privacy, consent, blocks) |

Suites unrelated to the changed files were not re-run.

---

## 8. Database restoration evidence

* Every mutating run asserted `checkDatabaseUrlIsLocalDev` before touching
  anything. **Production was never contacted.**
* All five `SiteExperience` rows were snapshotted before any write and restored
  in `finally`, then compared **field by field**, with documents compared
  canonically because Postgres `jsonb` does not preserve key order:
  `areas=5 fieldMismatches=0` on every run.
* The `blocks` document was mutated (one fixture block added) and restored from
  the same snapshot. `scheduled` and `scheduledFor` were cleared back to their
  snapshot values. **No draft was synchronised to published as a cleanup
  shortcut.**
* Fixtures (1 user, 3 sports, 4 events, 1 edition, 2 media items, 1 block) were
  removed and counted: `residue=0` on every run.
* Tracked PNGs under `verification/site-experience/` regenerated by
  `test:site-experience` were restored with `git checkout -- verification`;
  `git status verification` is empty. The new `verification/global-events/`
  folder is inside the git-ignored `/verification/` path.

---

## 9. Performance measurements

Route-level, local, uncompressed, measured through the production build with
`PUBLIC_CACHE_TTL_SECONDS=0` and `PRISMA_QUERY_LOG=true`. **These are actual
local route measurements, not build assets and not production or field Core Web
Vitals.**

| Measurement | Classic events | Premium overlay |
|---|---|---|
| `GET /` HTML (events band alone) | 60,195 B | **50,823 B** |
| `GET /` database round trips | 14 | 14 |

The overlay is **smaller**, not larger: the classic card prints a labelled
venue / location / cadence table and two links, while the overlay prints the
same facts as one compact line. The same fixture events and the same
selection on both sides.

| Measurement | Value |
|---|---|
| `GET /` with events + directory + commitment | 82,965 B / 19 queries |
| `GET /` route assets | 163,230 B CSS + 639,903 B JS across 13 files |
| Band capped at 1 event vs 4 | **the same** number of queries, more bytes |
| Band whose shown events have no artwork | no media lookup at all |
| Extra queries for the overlay over the classic card | **≤ 1** (the one batched media lookup) |

**No N+1.** The same selection resolved with a cap of one event and of four
costs the same number of queries while rendering demonstrably more cards —
which is exactly what an N+1 would make visible.

**Client JavaScript: none added.** All four refinements are server-rendered
markup plus CSS Modules; no `'use client'` directive was added and no component
moved into the client graph. The whole page works with JavaScript disabled,
which the suite checks.

**CSS:** the four new modules are 13,838 B of source in total (5,672 + 2,063 +
4,157 + 1,946), folded into the route's existing stylesheet. The classic and
overlay presentations load the same stylesheet, because the choice is made per
request from the stored document, not at build time.

**Image delivery and layout stability:** every event image ships the derived
source set this deployment configures — `variantFormats()` defaults to **WebP
only**; AVIF is opt-in through `MEDIA_VARIANT_FORMATS` and is not enabled here
— with `sizes`, intrinsic `width`/`height` from the stored dimensions,
`loading="lazy"` and `decoding="async"`, plus the original as the `src`
fallback. Measured against real pipeline artwork, the browser selected the
**400w** derivative at both 1280 px and 390 px for this `sizes` contract. The
card frame carries its aspect ratio as a *minimum* whether or not an image
arrives, so a row of cards does not reflow when one event has no artwork, and a
card with long copy grows instead of clipping.

Retained for SS-DEV-04G, alongside the 04C figure (+7.77 % for the editorial
article presentation) and the 04D figures.

---

## 10. Visual evidence inventory

`docs/dev/SS-DEV-04E-evidence/` — 41 PNGs, copied from
`verification/global-events/`, all with **actual loaded photography**:

| Files | What they show |
|---|---|
| `events-{1280,834,390,320}-{light,dark}.png` | Iconic Global Events: bright and dark photography under the overlay beside the editorial fallbacks — desktop, tablet and both mobile widths |
| `sports-{1280,834,390,320}-{light,dark}.png` | the Sports Discovery Directory |
| `commitment-{1280,834,390,320}-{light,dark}.png` | the Editorial Commitment |
| `footer-{1280,834,390,320}-{light,dark}.png` | the refined footer |
| `homepage-{1280,390}-{light,dark}.png` | the whole page in context, full height |
| `cms-controls.png` | the Site Experience controls for the new capabilities |
| `cms-visual-preview.png` | the Unified Visual Preview rendering both through the shared components |
| `long-copy-{1280,390,320}.png` | COR-04E-03: the long-title, long-standfirst, badge-and-venue card at desktop and both narrow mobile widths |

The artwork is generated locally with `sharp` — a bright, grainy off-white
photograph and a dark one — and is put through the real media pipeline
(`createMediaFromUpload`), so the stored records, derived variants and served
bytes are all genuine. **No production media was used and no dependency was
added**; `sharp` is already the pipeline's own dependency. The fixtures, their
derived files and their stored objects are removed at the end of every run.

---

## 11. Recommended CMS configuration, for SS-DEV-04F

**Launch-ready** — safe to apply whatever the content situation:

| Section | Setting | Value | Why |
|---|---|---|---|
| Iconic Global Events | `title` / `eyebrow` | `Iconic Global Events` / `Discover` | |
| | `count` | **4** | one level row at four columns |
| | `cards.variant` | see *content-dependent* below | |
| | `selection.mode` | `auto`, `scope: featured` | the existing behaviour |
| | `selection.sort` | leave unset (`featured`) | |
| | `grid.columns` / `mobile.columns` | leave unset / `1` | the band's own rules are tuned |
| | `container.background.kind` | `inverse` | the approved full-bleed dark band (§4.7) |
| Sports Directory | `title` / `eyebrow` | `Explore Every Sport` / `Directory` | |
| | `selection.sort` | `curated` or `most_articles` | owner's call |
| | `selection.hideEmpty` | **true** | the homepage directory should show sports a reader can actually read; this is a per-section presentation choice and changes nothing outside the homepage |
| | `grid.columns` / `grid.gap` / `mobile.columns` | `4` / `tight` / `2` | §4.9 |
| | `cards` | leave unset | icon, counts and tagline all shown |
| Editorial Commitment | `blockId` | the `cta` block below | |
| | `presentation` | **`editorial`** | |
| | `eyebrow` | `Our Editorial Commitment` | |
| | `container.background.kind` / `padding` | `subtle` / `spacious` | §4.11 |
| Global Block (`cta`) | `title` | `Independent. Informed. In Perspective.` | |
| | `text` | a process statement only — sourcing, correction, fact-checking, AI disclosure | every claim has a published policy |
| | `cta` | `Read our editorial standards` → `/editorial-policy/` | |
| | `placements` | `homepage` | |
| Footer | — | **no configuration change required** | the refinement is presentation only |

**Content-dependent** — decide against the real inventory at 04F:

| Decision | Depends on |
|---|---|
| `cards.variant: 'overlay'` for the events band | how many of the chosen events have eligible Media Library artwork. With few images the band is mostly editorial plates, which is a deliberate design but is an owner's aesthetic call. **Preview before publishing.** |
| `selection.eventIds` / `mode: manual` | whether the owner wants to curate the four events rather than take the featured ones |
| Enabling social profiles in the footer | none are configured today; the refinement renders them the moment they are |
| Fixing the footer tagline copy | a CMS edit, noted in 04A §4.12 |

**Global sports visibility is preserved.** `selection.hideEmpty` filters *this
section's* rendering only. Every sport remains `isVisible: true`; nothing here
recommends or performs hiding a sport through Sports administration, and the
existing sitemap, indexing and public eligibility rules are unchanged — a sport
omitted from the homepage directory is still published, still crawlable and
still reachable at its canonical URL.

**No configuration was applied to any stored document.** These are
recommendations for SS-DEV-04F. The local draft, published and scheduled
documents were restored to their original state and verified field by field.

---

## 12. Corrections, deviations, limitations, blockers and final verdict

### Corrections applied at final acceptance

**COR-04E-01 — actual image delivery and contrast.** The missing-byte fixture
was replaced with real local artwork put through the existing media pipeline,
and contrast was then measured from rendered pixels rather than asserted
structurally. **That measurement found real defects**, because the scrim was
pinned to the frame while the text block's height varied with its content:

| Run | Before | After |
|---|---|---|
| Sport eyebrow, bright artwork | **2.9:1** | pass |
| Sport eyebrow, long copy | **1.0:1** | pass |
| Title, long copy | **1.6:1** | pass |
| Standfirst, long copy | **2.2:1** | pass |
| Edition badge, long copy | **3.9:1** | pass |
| Venue, long copy | **3.3:1** | pass |

Fixed by moving readability onto the text block itself — `.body` carries a
constant 86 % black that fades out only across its own 2.75 rem top padding, so
it grows with the copy — softening `.scrim` to a vignette over the artwork, and
lifting the eyebrow to `#fde68a` and the metadata to `#e7e5e4`. Every text run
now meets WCAG AA against the composited background over both bright and dark
photography, measured at the 95th percentile of the background luminance behind
each run, with the single worst pixel also reported. Responsive selection,
cropping and the editorial fallback for absent and restricted artwork are
asserted in the same run, and no `/media/` request failed.

**COR-04E-02 — configuration policy.** §11 now recommends
`selection.hideEmpty: true` for the homepage Sports Directory, states that
global sports visibility is preserved, no longer recommends hiding sports
through Sports administration, and records that sitemap, indexing and public
eligibility rules are unchanged. Nothing was applied to a stored document.

**COR-04E-03 — overlay content resilience.** Long title, long standfirst,
edition badge and venue at 1280 / 390 / 320 px. **This found a real clipping
defect**: the overlay body overflowed the top of the card by **40 px at 390 px**
and **114 px at 320 px**. The root cause was `overflow: hidden` on the card: on
a grid item, any `overflow` other than `visible` resolves the automatic minimum
size to zero, so the aspect ratio became a hard ceiling instead of a floor and
the content was pushed out. Fixed by moving `overflow` onto the absolutely
positioned `.frame` (which is what actually needs to clip the photograph) and
giving `.body` the card's bottom radii. Overflow is now **0 px at all three
widths**, no run escapes the card, no runs overlap, the title is never clipped,
and the only clipped run is the standfirst's deliberate two-line clamp.

### Deviations from the directive, stated

* **D1 — the Editorial Commitment needed two new section-level fields.** §5 asks
  for an eyebrow *and* a heading; a Global Block carries one `title`, and
  expanding Global Blocks is forbidden. The eyebrow therefore lives on the
  block **section** (the placement), not on the block, exactly as every other
  section type already carries an `eyebrow`. The editorial dress had to be
  opt-in because the same renderer serves the other placements and routes,
  which §6 requires to keep their approved presentation — hence
  `presentation`. Both are optional, bounded and backward-compatible, and
  neither touches the Global Blocks architecture.
* **D2 — `cards.showImage` was added to `EVENT_CARD_FIELDS`** beside `variant`,
  so an editor can keep the overlay presentation while suppressing photography
  (for instance while a sport's artwork is still being cleared). It is offered
  only in the overlay.
* **D3 — the sports directory was refined unconditionally**, with no new
  presentation field. §4 asks for a new capability "only if the approved design
  cannot otherwise be achieved", and `SportTile` is rendered by the homepage
  `sportsGrid` section and nowhere else, so a styling refinement reaches
  nothing beyond that section.
* **D4 — one durable assertion was changed, not worked around.**
  `verify-section-design.ts` asserted that an event card accepts no `variant`;
  that was precisely this phase's authorised contract change. See §6.

### Limitations

* **L1 — contrast is measured against fixture photography, not every real
  photograph.** The measurement is photometric and is taken from the rendered
  card over both a bright and a dark image, which brackets the range the
  gradient has to survive; it is not a guarantee about an arbitrary future
  upload. Because readability now comes from the body's own gradient rather
  than from the image, the result is a property of the component, not of the
  fixture — but an editor who uploads artwork with a bright detail directly
  behind the eyebrow should still preview it.
* **L2 — one non-structural sub-resource failure remains per run:** `401
  /api/auth/me`, from the suite's own Admin probe before sign-in. It is not a
  public-page failure and not fixture-related. No `/media/` request fails, and
  structural responses (pages, CSS, JS) are asserted separately.
* **L3 — `/editorial-policy/` is not present in this local database**, so that
  assertion is reported as content-dependent rather than asserted. The link
  target is configuration, and 04A recorded that it resolves on the live site.
  Its `noIndex` state remains `SS-GAP-004`, out of scope.
* **L4 — the figures in §9 are local, uncompressed and from a fixture page.**
  They are a reference point for SS-DEV-04G, not a production or field claim.
* **L5 — most real events have no eligible artwork.** 04A measured 3 of 28. The
  plate is the main path by design, and that is an owner-visible aesthetic
  decision at 04F, not a defect.
* **L6 — applying an appearance preset writes the whole group it owns.** The
  contract recorded as L6 in the 04C report and L5 in the 04D report applies to
  an event section's `cards` group too: a preset clears `variant`. Existing
  behaviour, reported rather than changed. The block section's `presentation`
  and `eyebrow` are **not** appearance groups, so a preset and a reset both
  leave them alone, which the suite checks for every preset.
* **L7 — the overlay card has one link, not two.** The classic card's separate
  "Event History" and "{year} Guide" links cannot both survive inside a single
  card-wide anchor. The edition year is still named. The classic presentation,
  and every other route, keep both links.
* **L8 — Hide Empty Sports is per-section, and deliberately so.** §4 forbids
  hiding sports globally and nothing here does: the 11 empty sports remain
  `isVisible: true`, published, crawlable and in the sitemap. §11 recommends
  turning the section filter on for the homepage directory only.

### Blockers

None.

### Final verdict

**PASS WITH LIMITATIONS.**

Every §2–§7 requirement is implemented against the existing architecture: one
opt-in event presentation, one batched media projection with a deliberate
editorial fallback, a refined sports directory with no new configuration, the
Editorial Commitment through an existing Global Block with no hardcoded copy,
and a presentation-only footer refinement. The three acceptance corrections are
applied; two of them found genuine defects, which are fixed and now regression-
covered. No parallel resolver, no new entity,
no migration, no dependency, no client JavaScript, no global sports visibility
change, no sitewide card redesign, no production change, and no regression to
the Championship Event Timeline — which still passes its 158 checks and is
still activated nowhere.

Verification is complete and green: **71 + 138** new checks, 0 failures, plus
15 existing suites re-run clean by changed-file scope. One real gap was found
by the new checks (a preset could write an article card shape onto an event
card) and corrected inside the existing preset system without altering its
replacement contract.

The limitations are L1–L8: scope statements, recorded existing contracts and
local-content gaps. None is a defect.

**All implementation changes are left uncommitted for architectural review.
Nothing was pushed or deployed, no production CMS change was made, no stored
homepage document was configured, and SS-DEV-04F has not been begun.**
