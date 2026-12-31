# SS-DEV-04X-P01 — Design Engine & Visual Corrections
## Completion Report

**Mission:** Phase 01 of the consolidated SS-DEV-04X roadmap — rendering and theme
foundation, advanced section appearance, advanced card appearance, safe custom
styling, architecture and compatibility, focused verification.

| | |
|---|---|
| Baseline | `011af95c7d3b42979c8c712872a6fa203cd72857` |
| Final HEAD | `95dd841`, plus the commit that adds this report |
| Commits | 5 (listed in §9) |
| Database used | local development only (`localhost:5432`); production never contacted |
| Production CMS | unchanged — no draft, publish, schedule or deployment |
| Verdict | **PASS** |

---

## 1. Executive summary

The two root causes identified in SS-DEV-04X.02 are resolved at the architecture
level rather than patched at the symptom.

**RC-1 — page-scoped tokens plus descendant colour patches.** The semantic ink,
line, accent and surface tokens were declared once, on `:root`, so a section that
painted a dark band could not change what its contents resolved to. Two
descendant rules in `SectionShell.module.css` stood in for that — one forcing
`color: inherit` on every heading, paragraph and span under an inverse band, one
forcing `color: initial` on every `article` and every link — and both lost the
cascade to rules that were more specific, which is why the `strong` heading role
rendered near-black on near-black (G01) and the view-all link rendered pure black
(G02). Both rules are deleted. Each surface now opens a **token scope**: a
section or card that paints a surface re-points the whole token set for its own
subtree, so every descendant resolves against the surface it actually sits on,
with no descendant selector reaching into anything.

For that to work the content had to stop hard-coding its colours. The shared
homepage cards (`ArticleCard`, `EventCard`, `UpcomingEditionCard`, `SportTile`)
and `MetadataRow` painted their text with fixed `text-stone-*` and `text-amber-*`
utilities, which no surface could influence. They now use the semantic tokens,
whose values on the page surface are the colours they had before.

**RC-2 — flex rows with no shrink floor.** The classic event card's metadata was a
flex row whose value carried `truncate max-w-[200px]`, so a long venue was cut off
and a long sport name pushed its neighbour out of the card. The metadata is now a
labelled list that wraps, with shrink floors on every flex row the homepage cards
own, and a container query that stacks each row below about 15rem of card width.
Nothing is truncated at any width tested (G05).

On top of that foundation Phase 01 adds the **advanced appearance controls** the
mission specifies — named surface and foreground roles, independent heading,
eyebrow, description and link colours, validated custom colours, controlled
gradients, bounded opacity, border colour and width, text measure, typography
roles, and a type-aware card appearance group with metadata layout — all optional,
all validated, and all behind a Basic / Advanced switch so the ordinary editing
path is unchanged.

**Accessibility is now a property of the default, not of configuration.** Three
contrast shortfalls that pre-dated this mission were found by the new sweep and
fixed: the muted ink role missed AA on the ivory and stone-100 surfaces where most
of it is read (4.40:1); a custom section or card colour had no automatic readable
foreground; and a header on a configured band with no header configuration of its
own kept the page-surface utilities. All three are closed.

**Verification.** Two new suites, 177 checks, all passing, plus every existing
section suite. The browser suite reconstructs the pre-correction cascade inside
the live page, measures the failure, removes it and measures the resolution, so
G01, G02 and G05 are demonstrated rather than asserted.

---

## 2. Implemented capabilities and affected components

### 2.1 Rendering and theme foundation

| Capability | Where |
|---|---|
| Surface token scopes for all five section surfaces, light and dark | `src/components/site/SectionShell.module.css` |
| The two defective descendant colour rules, deleted | same file |
| Card-level token scopes (`raised`, `sunken`, `inverse`, `transparent`, custom) | `src/components/editorial/CardAppearance.module.css` |
| Automatic readable foreground for a custom section or card colour | `SectionShell.tsx`, `cardAppearance.ts`, both module stylesheets |
| Header text elements always carry their module class, so an unconfigured header follows its surface | `src/components/site/SectionHeader.tsx` |
| Three new tokens: `--ss-ink-strong`, `--ss-header-eyebrow`, `--ss-header-description`, `--ss-header-muted` | `src/index.css` |
| Homepage cards and the shared metadata row converted to the semantic tokens | `ArticleCard.tsx`, `EventCard.tsx`, `UpcomingEditionCard.tsx`, `MetadataRow.tsx` |
| Muted ink role darkened to clear AA on every light surface the engine can paint | `src/index.css` |
| Shrink floors and wrapping on every homepage card flex row | `EventCard.module.css`, `SportTile.module.css` |
| Metadata as a labelled list with a container-query stack | `EventCard.tsx`, `EventCard.module.css` |

### 2.2 Advanced section appearance

Basic / Advanced switch in the appearance editor; in Advanced: exact surface
colour, surface opacity (10–100), custom gradient with two stops, five gradient
directions, gradient opacity, border colour and width (1–4), text measure, and the
four independent header colour roles with exact-colour overrides plus weight, line
height and measure. Live contrast verdicts accompany every colour pair the engine
can determine.

`SectionDesignEditor.tsx`, `SectionHeaderEditor.tsx`, `fields.tsx` (`HexField`),
`types.ts`, `validate.ts`, `applicability.ts`, `contrast.ts`.

### 2.3 Advanced card appearance

One reusable, type-aware group shared by the article, event, sport and edition
presentations: surface role or exact colour, exact text colour, padding, border,
border colour, radius, shadow, internal gap, title size and weight, body size,
line height, metadata layout (`auto` | `inline` | `wrapped` | `stacked`), metadata
alignment, metadata label visibility, and image aspect where the presentation
supports one. `cardAppearance.ts` returns a shared empty result when nothing is
set, so an unconfigured card emits byte-identical markup.

### 2.4 Safe custom styling

No raw CSS or style strings reach the page. A colour is accepted only as `#` plus
six hexadecimal digits, is lower-cased on the way in, and arrives at the browser
as a custom property value — never as part of a selector or a class name. Numbers
are bounded by the validator. Gradients are two validated stops and one of five
named directions. Foregrounds are chosen automatically from the surface's own
luminance. `contrast.ts` reports `pass`, `large-only`, `fail` or `unknown`, and
says plainly when a result cannot be determined, which is always the case over a
photograph.

---

## 3. G01–G30 resolution tracking

| # | Finding | State | Note |
|---|---|---|---|
| G01 | Heading unreadable on a dark band | **Resolved** | Token scope replaces the patch rule; reproduced and demonstrated in the browser suite |
| G02 | View-all link renders black on a dark band | **Resolved** | `color: initial` rule deleted; link resolves the band's accent |
| G03 | Nested card text keeps page-surface ink | **Resolved** | Card token scopes; cards converted to tokens |
| G04 | Eyebrow and description share one accent role | **Resolved** | Four independent colour roles |
| G05 | Classic event metadata truncated and overlapping | **Resolved** | Labelled list, shrink floors, container query; five widths verified |
| G06 | Sports tiles and edition cards share the same overflow | **Resolved** | Same corrections applied |
| G07 | No exact surface colour | **Resolved** | Validated hex, with opacity |
| G08 | No controlled gradient | **Resolved** | Custom gradient, two stops, five directions, opacity |
| G09 | Border colour and width not configurable | **Resolved** | `borderColor`, `borderWidth` |
| G09b | Free per-element border sides | **Rejected** | Architectural: no benefit that the radius and width controls do not already give |
| G10 | No text measure | **Resolved** | `container.measure` and `header.measure` |
| G11 | Header typography fixed | **Resolved** | Weight, line height, measure |
| G12 | Event card image shape fixed | **Resolved** | `aspect` on the overlay presentation |
| G13 | Card padding, radius, shadow not configurable | **Resolved** | Card appearance group |
| G14 | Card typography not configurable | **Resolved** | Title size and weight, body size, line height |
| G15 | Metadata layout not configurable | **Resolved** | `metaLayout`, `metaAlign`, `showMetaLabels` |
| G16 | Five identical override stacks in the approved assembly | **Resolved** | Shared card appearance group removes the duplication |
| G17 | Card surface not configurable | **Resolved** | Surface roles and exact colour |
| G18 | No contrast feedback in the CMS | **Resolved** | Live verdict, including “not measurable” |
| G19 | Advanced controls crowd the Basic path | **Resolved** | Basic / Advanced switch |
| G20 | Section duplication | **Phase 02** | Out of Phase 01 scope by §7 |
| G21 | Appearance copy and paste | **Phase 02** | Out of Phase 01 scope by §7 |
| G22 | Overlay event cards offered panel controls that do nothing | **Resolved** | Applicability narrowed for the overlay presentation |
| G23 | Custom preset persistence | **Phase 02** | Out of Phase 01 scope by §7 |
| G24 | Two identical aspect labels writing different documents | **Resolved** | Stored `auto` relabelled; both entries remain valid |
| G25 | Validator path and message concatenated | **Not changed** | Cosmetic; the message is correct and the path is readable. Deferred |
| G26 | Tablet and mobile appearance groups | **Phase 02** | Out of Phase 01 scope by §7 |
| G27 | Viewport controls in preview | **Phase 02** | Out of Phase 01 scope by §7 |
| G28 | Header, footer and global block appearance | **Phase 02** | Out of Phase 01 scope by §7 |
| G29 | Unverified | **Not actioned** | Explicitly unverified in the register; no reproduction found |
| G30 | Optional enhancement proposal | **Deferred** | Optional by the register's own classification |

Resolved in Phase 01: **21**. Deferred to Phase 02 by the mission's own scope
boundary: **6** (G20, G21, G23, G26, G27, G28). Rejected on architectural
grounds: **1** (G09b). Deferred or not actioned: **3** (G25, G29, G30).

Three defects **not** in the register were found by the new verification and fixed:

* the muted ink role missed AA (4.40:1) on the ivory and stone-100 surfaces;
* a custom surface or card colour had no automatic readable foreground;
* a band configured with no header configuration kept page-surface header colours.

---

## 4. CMS control applicability matrix

`S` = section container, `H` = header, `C` = cards. A blank cell means the control
is not offered for that type, and the validator rejects it if it is written.

| Control | intro | featured | articles | featuredEvents | sportsGrid | upcomingEditions | editionTimeline | block | adSlot |
|---|---|---|---|---|---|---|---|---|---|
| Surface, gradient, image | S | S | S | S | S | S | S | S | |
| Exact surface colour, opacity | S | S | S | S | S | S | S | S | |
| Custom gradient and direction | S | S | S | S | S | S | S | S | |
| Border colour and width | S | S | S | S | S | S | S | S | |
| Text measure | S | S | S | S | S | S | S | S | |
| Heading / eyebrow / description / link colour | | H | H | H | H | H | H | | |
| Header weight, line height, measure | | H | H | H | H | H | H | | |
| Card surface and exact colour | | C | C | C¹ | C | C | C | | |
| Card padding, border, radius, shadow | | C | C | C¹ | C | C | C | | |
| Card typography and gap | | C | C | C | C | C | C | | |
| Metadata layout, alignment, labels | | C | C | C | C | C | C | | |
| Image aspect | | C | C | C² | | | C | | |

¹ Not offered on the overlay event presentation, where the card is the photograph
and a panel surface has no effect (G22).
² Overlay presentation only, and only while the image is shown.

The single source of truth is `src/lib/siteExperience/applicability.ts`; the editor
and the validator both read it, so the matrix cannot drift between them.

---

## 5. New configuration fields, validation and inheritance

### Section container

| Field | Values | Default |
|---|---|---|
| `background.surfaceColor` | `#rrggbb`; rejected on an image background | none |
| `background.opacity` | 10–100 | 100, and no underlay is emitted |
| `background.gradient` | adds `custom` | none |
| `background.gradientFrom` / `gradientTo` | `#rrggbb`; both required, and only with `custom` | none |
| `background.gradientDirection` | 5 named directions | `to-bottom` |
| `background.gradientOpacity` | 10–100 | 100 |
| `borderColor` | `#rrggbb` | the token border |
| `borderWidth` | 1–4 | 1 |
| `measure` | narrow / normal / wide / full | none |

### Section header

`headingColor`, `eyebrowColor`, `descriptionColor`, `linkColor` — `auto`,
`default`, `muted`, `strong`, `accent`, `on-dark`, `on-light`; `headingHex`,
`eyebrowHex`, `descriptionHex`, `linkHex` — `#rrggbb`; `weight`, `lineHeight`,
`measure`. **`auto` emits no attribute at all**, so the element keeps resolving
from the surface it sits on, which is the readable default.

### Cards

`surface`, `surfaceColor`, `textColor`, `padding`, `border`, `borderColor`,
`radius`, `shadow`, `gap`, `titleSize`, `titleWeight`, `bodySize`, `lineHeight`,
`metaLayout`, `metaAlign`, `showMetaLabels`, and `aspect` on the two presentations
that support it.

### Inheritance

Page tokens → section surface scope → card surface scope → explicit role →
explicit colour. Each level only re-points what it paints; nothing reaches
sideways into a sibling, and no rule selects a descendant by element name. A
custom colour at either level classifies itself by luminance and installs the
matching readable token set before any explicit role is applied, so an explicit
role is an override of a readable default rather than a repair of a broken one.

---

## 6. Verification

### 6.1 New suites

**`npm run test:design-engine`** — 120 checks, no database and no browser.
Legacy documents, optionality on every type, every value of every new vocabulary
accepted and every unknown value rejected, colour validation against ten hostile
inputs, bounded numerics at and beyond each limit, the three gradient cross-field
rules, applicability, preset narrowing against the widened vocabularies, the
contrast engine itself, the G01/G02 colours expressed as arithmetic, and a
readable automatic ink for every surface in both themes.

**`npm run test:design-engine-browser`** — 57 checks, a real production server and
Chromium against isolated local fixtures.

| Requirement (mission §6) | Result |
|---|---|
| Reproduce G01/G02 before correction | **102 elements** fail AA under the reconstructed pre-correction cascade; the heading measures `rgb(12,10,9)` on the dark band and the link `rgb(0,0,0)` |
| Demonstrate resolution | 0 failures; heading `rgb(255,255,255)`, link `rgb(251,191,36)` |
| Preset × applicable section type × light/dark | All 6 presets across 7 sections, both themes: 0 failures |
| Nested card surface contrast | Card paints its own surface; all text clears AA |
| Normal text ≥ 4.5:1 on solid surfaces | Whole-page sweep of every text-owning element against the surface actually painted above it, large-text threshold applied only where the computed font qualifies |
| Long metadata at 320/390/430/834/1280 | No clipping, no truncation, no overlap, no horizontal overflow at any width |
| Basic and Advanced control behaviour | Opens Basic, reveals and hides the advanced block, returns to Basic |
| Invalid-value rejection | Refused with a visible message, and never written to the document |
| Save, reopen, reset, preview | Group reset clears the advanced fields and leaves the other groups untouched |
| Legacy configuration compatibility | Removing every new key restores byte-identical section markup |
| No non-homepage regressions | `/events/` unchanged by every homepage configuration in the run |

### 6.2 Existing suites

| Suite | Result |
|---|---|
| `test:site-experience` | 38 PASS, 0 FAIL |
| `test:section-appearance` / `-browser` | ALL PASS / 31 PASS, 0 FAIL |
| `test:section-header` / `-browser` | ALL PASS / 48 PASS, 0 FAIL |
| `test:section-design` / `-browser` | ALL PASS / 107 PASS, 0 FAIL |
| `test:section-content` / `-browser` | ALL PASS / 86 PASS, 0 FAIL |
| `test:section-presets` / `-browser` | ALL PASS / 76 PASS, 0 FAIL |
| `test:edition-timeline` | ALL PASS |
| `test:global-events` | ALL PASS |
| `test:layout-cache` | ALL PASS |
| `test:sport-hero-browser` | 3 PASS |
| `test:disciplines-browser` | 7 PASS |

Four existing assertions were updated, each because Phase 01 deliberately widened
what they enumerated, not because behaviour regressed:

* `verify-section-design.ts` — the gradient loop now excludes `custom`, which
  carries its own two stops and is checked separately; the per-type card-field
  test needed a sample value per field once the fields stopped being booleans.
* `verify-edition-timeline.ts` — the container group is compared with the shared
  group rather than a fixed count of nine.
* `verify-global-events.ts` — the sport tile is asserted to keep its own three
  toggles and to take no other type's, rather than to have exactly three fields.

One existing assertion caught a real regression I had introduced: the `muted`
heading role had been pointed at `--ss-ink-muted`, whose light/dark pair is not the
pair that role rendered. `--ss-header-muted` was added and the suite passes.

### 6.3 Type checking and build

`npx tsc --noEmit` — clean. `npm run build` — ✓ Compiled successfully.

### 6.4 Visual evidence

`docs/dev/SS-DEV-04X-P01-evidence/`

| File | Shows |
|---|---|
| `g01-g02-before-dark-band.png` | Heading near-black on near-black, view-all link black, white cards on the band |
| `g01-g02-after-dark-band.png` | Heading white, link amber, cards on the band's own raised surface |
| `g05-before-320.png` | Venue, location and cadence cut off with ellipses at 320px |
| `g05-after-320.png` | The same values wrapped in full, nothing clipped |
| `advanced-custom-surface.png` | Custom surface colour, custom border, exact eyebrow colour, custom card colour |
| `advanced-custom-surface-dark.png` | The same configuration in the dark theme |
| `advanced-card-surface-and-metadata.png` | Inverse card surface with stacked metadata and labels hidden |

---

## 7. Backward compatibility and rollback

**Compatibility.** Every field added is optional. A document saved before this
mission validates to itself — asserted directly — and renders byte-identical
section markup, asserted in the browser against a live baseline. Content
selection, deduplication, eligibility, ordering, links and SEO are untouched: no
file under `contentQuery`, `entitySelection` or the SEO modules changed. Presets,
publishing, scheduling and draft behaviour are untouched; no preset writes any new
field, so applying one clears them with the rest of its group exactly as before.
No migration, no dependency change, no new client-side JavaScript.

**Rollback.** The new fields are stored inside the existing `SiteExperience` JSON
document; there is no schema change to reverse. Reverting the code leaves any
stored new field unread — the validator of the earlier build would reject a
document containing one, and the renderer falls back to the shipped default. The
practical implication: **if a Phase 01 field has been saved into a draft or a
published homepage, that document must have those fields removed before the code
is rolled back**, which the per-group reset buttons do in the CMS. Until an editor
saves one of the new fields, rollback is a code revert with no data step. This is
the same contract SS-DEV-03D established and the same remedy.

**Confirmed and completed in SS-DEV-04X-P03.** The rejection described above was
measured against the baseline's own validator and is correct; what this report
does not say is the consequence — `effectiveDocuments` answers an invalid stored
document by serving the built-in **defaults for that whole area**, so the live
page silently loses all of its configuration, not just the new fields. The CMS
reset buttons are not a sufficient remedy, because they do not cover the header,
footer, global block or per-breakpoint fields. The verified remedy is a
pre-release backup plus `npm run site:rollback`; see
`SS-DEV-04X-P03-RELEASE-READINESS-REPORT.md` §2 and §8.

Two changes alter rendering for documents that configure nothing, by design, and
would not be reversed by removing configuration:

1. the muted ink role is three steps darker on light surfaces;
2. the four header text elements always carry their module class.

Both are colour-preserving on the page surface — the tokens hold the values the
utilities held — and both exist so that default rendering is accessible without
configuration, which the mission requires.

---

## 8. Performance

No new dependency, no new client-side JavaScript, no new network request and no
new query. The appearance work is attribute matching in CSS Modules, which the
browser resolves during the style pass it already performs. The built CSS totals
179,418 bytes across the chunks; the stylesheet sources grew by 1,173 lines and
shrank by 727, so the added rules are a small fraction of a bundle that is itself
a small fraction of a page's weight. `cardAppearance()` returns a single shared frozen result when nothing is
configured, so an unconfigured card allocates nothing and emits no extra
attribute. `contrast.ts` runs in the CMS editor and, for the automatic foreground
decision, once per configured surface during server rendering: a handful of
arithmetic operations.

---

## 9. Commits

| Commit | Subject |
|---|---|
| `d788a8f` | fix(site): resolve section and card colours against their own surface |
| `3c3c208` | feat(site): add independent header colour roles and card image shape |
| `b3d31b5` | fix(site): resolve card and metadata colours against their own surface |
| `95dd841` | test(site): pin the long-metadata fixture into the classic event section |
| (this commit) | docs(dev): add the SS-DEV-04X-P01 completion report and visual evidence |

Last implementation commit: `95dd841`, followed by this documentation commit.
Not pushed; `origin/main` remains at the baseline
`011af95`.

---

## 10. Remaining limitations and technical decisions

1. **Contrast over a photograph cannot be determined.** The engine says so
   explicitly rather than guessing, in the CMS and in the verification sweep. An
   image background still installs the dark-surface token set, which is the
   readable assumption for the overlay treatments in use.
2. **The automatic foreground is a two-way classification.** A custom colour takes
   either the light or the dark token set; it does not generate a bespoke palette.
   This keeps the result predictable and keeps every role in proportion to the
   others. An editor who wants something else sets the roles explicitly.
3. **Opacity moves the surface to an underlay.** With an opacity set, the surface
   colour is painted on a pseudo-element so the text is not faded with it. Tools
   that read `background-color` off the section element will see `transparent`;
   the colour is on `--ss-surface-local`.
4. **G25 (validator path and message concatenation) was not changed.** It is
   cosmetic, the message is correct, and changing the error shape would touch
   every suite that matches on it for no reader-visible gain.
5. **G29 remains unverified.** The register classified it so, and nothing in this
   mission's reproduction work surfaced it.
6. **Phase 02 scope was not entered.** Tablet and mobile appearance groups,
   viewport controls, section duplication, appearance copy and paste, custom preset
   persistence and header/footer/global block appearance are untouched, per §7.
7. **The sweep measures what the browser computes**, not what a human perceives
   through a translucent overlay or a gradient. A gradient's own stops are
   validated, but a gradient drawn over a surface is not contrast-checked; that is
   a candidate for Phase 02 if gradients are used behind body text.

---

**Verdict: PASS.** Every feasible Phase 01 requirement is implemented and verified
against isolated local fixtures. No production data, CMS document, environment or
infrastructure was touched, and nothing was pushed or deployed.

**Stopping for Phase 01 acceptance.**
