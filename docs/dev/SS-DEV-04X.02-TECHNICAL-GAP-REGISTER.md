# SS-DEV-04X.02 — Technical Gap Register

**Mission:** SS-DEV-04X.02 Technical Gap Reconciliation (read-only).
**Baseline:** repository `moynull15-14141/SprtingSpy-2.o`, branch `main`, HEAD and `origin/main`
both `011af95c7d3b42979c8c712872a6fa203cd72857`, 0 ahead / 0 behind, **0 tracked working-tree
changes**. This SHA is also the deployed production baseline.
**Input:** the SS-DEV-04X.01 CMS Gap Register, G01–G30, as supplied.
**Date:** 2026-12-30.

**Status of this document.** Read-only source reconciliation. No source file, database, dependency,
production CMS document, commit, push or deployment was touched. Homepage assembly remains paused
and existing production drafts are untouched: nothing in this mission opened a CMS editor.

---

## 0. How to read this register

Muse's severities are treated as **provisional**. Each finding carries a **revised severity with
justification**. Two principles from the directive govern every revision:

1. **Default rendering must be accessible and responsive without manual intervention.** A finding
   that makes the *default* output wrong outranks a finding that merely limits an editor.
2. **CMS controls provide safe advanced customization; they do not compensate for rendering bugs.**
   Where Muse rated a missing control P1 *because* it could not repair a rendering defect, the
   defect keeps the high severity and the control is re-rated on its own merit.

Every claim is marked **CONFIRMED** (source evidence cited), **CONFIRMED WITH CORRECTION** (the
finding is real but the supplied description is inaccurate or incomplete), **INTENTIONAL
CONSTRAINT** (working as designed), or **UNVERIFIED**.

Screenshot references (i-numbers) are preserved as recorded; the image files were unavailable, so
**no finding in this register rests on a screenshot** — each is re-derived from source.

### Summary of reconciliation

| | Muse | Reconciled |
|---|---|---|
| P0 | 2 | **2** (G01, G02 — one shared root cause) |
| P1 | 4 | **2** (G05, G16) |
| P2 | 15 | **11** |
| P3 | 9 | **14** |
| Unverified | 1 (G29) | 1 (G29) |
| Optional | 1 (G30) | 1 (G30, deferred) |

**Confirmed rendering/responsive defects: 3** (G01, G02, G05) — all three are *default-output*
defects, all three are reachable from the approved SS-DEV-04F.03 launch configuration.
**Capability observations corrected: 6** (G03, G10, G11, G19, G24, G25).
**Intentional constraints, not gaps: 2** (part of G09, part of G14's "Tablet layout is automatic").

---

## 1. The two shared root causes

Twelve of the thirty findings trace to **two** mechanisms. Fixing those two resolves G01, G02 and
G05 outright and reduces G03, G04, G06 and G09 from repairs to enhancements.

### RC-1 — Section-scoped colour is patched by descendant selectors, not by tokens

The `--ss-*` semantic tokens are **page-scoped only**: declared on `:root` and re-pointed solely by
`:root.dark` ([`src/index.css:45-89`](src/index.css#L45-L89)). There is **no section-scoped
inversion**. An inverse section therefore has to repair its descendants' colours in CSS, which
[`SectionShell.module.css:149-154`](src/components/site/SectionShell.module.css#L149-L154) does:

```css
.shell[data-bg='inverse'] :is(h2, h3, p, span, a, strong),
.shell[data-bg='image']   :is(h2, h3, p, span, a, strong) { color: inherit; }   /* (0,2,1) */
.shell[data-bg='inverse'] article, .shell[data-bg='image'] article,
.shell[data-bg='inverse'] a[href], .shell[data-bg='image'] a[href] { color: initial; } /* (0,3,1) */
```

Because CSS Modules are **unlayered**, both rules beat every Tailwind v4 utility regardless of
specificity. Three failure paths follow, and they are the precise paths G01, G02 and part of G04
describe:

* **`color: inherit` erases a card's own text colours.** Any `h3`, `p` or `span` inside an inverse
  section loses its utility colour and inherits the shell's `#f5f5f4`. Cards whose root is **not**
  `<article>` keep a white background, so their text becomes **near-white on white**.
  `EventCard` (classic) and `SportTile` are `<div>` roots; `ArticleCard` and `EditionCard` are
  `<article>` and take the second rule instead.
* **`color: initial` is not "the inherited colour".** For `color`, `initial` is the property's
  initial value — effectively black — not the shell's light text. So `a[href]` inside an inverse
  section renders **black on `#1c1917`**.
* **A higher-specificity header rule outranks the repair.**
  `.header[data-text-role='strong'] .title` is **(0,3,0)**, which beats the `(0,2,1)` repair rule,
  so the heading keeps its light-theme ink.

### RC-2 — Card metadata rows are flex rows without a shrink floor

[`EventCard.tsx:94-107`](src/components/editorial/EventCard.tsx#L94-L107) renders each metadata row
as `flex items-center justify-between` with **no `gap`, no `min-w-0` and no `flex-wrap`**. A flex
item's automatic minimum size is its content width, so neither the label nor the value can shrink;
`truncate` cannot clamp without `min-width: 0`, and only the venue row has `truncate` at all.

The codebase already contains the correct pattern one file away —
[`SectionHeader.module.css:74`](src/components/site/SectionHeader.module.css#L74) is literally
`.title, .eyebrow, .link, .headGroup { min-width: 0; }`. The cards simply never adopted it.

### Why fixture-based testing did not detect any of this

Answered from source, not inference:

* The only inverse-surface contrast assertion is
  [`verify-section-design-browser.ts:166-184`](server/scripts/verify-section-design-browser.ts#L166-L184).
  It measures **one element** — `#news-heading`, the section `<h2>` — against the section
  background, in light and dark.
* It runs that loop against **one section type**, `news` (an `articles` section). Article cards are
  `<article>` roots, which take the one code path that happens to work. The classic event card and
  the sport tile — the two `<div>` roots — were never on an inverse surface in any test.
* It never measures **nested card text**, and never measures the **view-all link**.
* It sets `container.background.kind` directly. It never applies the **`dark-feature` preset**, so
  the interaction between `background: inverse` and `header.textRole: 'strong'` — the actual G01
  mechanism — was never exercised.
* The preset suites (`verify-section-presets*`) assert **stored values and narrowing**, not
  computed colour.
* SS-DEV-04E's event-card work measured contrast for the **overlay** presentation over photography
  (that is where the 04E corrections came from). The **classic** presentation on an inverse surface
  was outside its fixtures.
* Every suite runs on synthetic fixtures with **default backgrounds**. The production
  configuration that exposed this — Dark Feature on `featuredEvents` with classic cards — was never
  a fixture.

**Conclusion:** this is a *test-matrix* gap, not a test-quality gap. The missing axis is
**preset × theme × section type × nested element**, which is exactly what the G29 follow-up asks
for and what Batch 1's acceptance test must add.

---

## 2. Group 1 — Theme & Contrast Engine (G01, G02, G03, G09)

### G01 — Dark Feature heading contrast failure (light theme)
**Muse: Rendering defect · P0 → Reconciled: CONFIRMED · P0 (upheld)**

**Confirmed status.** Confirmed, with the **complete failure path now established** (the item the
directive asked to investigate). Three different mechanisms produce the three reported symptoms,
which is why the section looks internally inconsistent:

| Element | Winning rule | Specificity | Light-theme result |
|---|---|---|---|
| **Heading** `<h2 class=".title">` | `.header[data-text-role='strong'] .title { color: #0c0a09 }` ([`SectionHeader.module.css:60`](src/components/site/SectionHeader.module.css#L60)) | **(0,3,0)** — beats the (0,2,1) shell repair | **near-black on `#1c1917`** |
| **View-all link** `a[href]` | `.shell[data-bg='inverse'] a[href] { color: initial }` | **(0,3,1)** — beats `.header[data-accent-role] .link` at (0,3,0) | **black on `#1c1917`** |
| **Eyebrow** `<span class=".eyebrow">` | `.shell[data-bg='inverse'] :is(span) { color: inherit }` | (0,2,1), unopposed | **`#f5f5f4` — correct** |

The eyebrow is correct **because no rule claims it**: `dark-feature` sets `textRole: 'strong'` but
no `accentRole` ([`presets.ts:127`](src/lib/siteExperience/presets.ts#L127)), and
`data-accent-role` is emitted from `h.accentRole`
([`SectionHeader.tsx:50`](src/components/site/SectionHeader.tsx#L50)), so React omits the attribute
and neither accent rule matches. Muse's inference — "eyebrow is white, proving inconsistent colour
roles" — is **exactly right**, and the proof is that the one element with *no* colour role is the
only one that renders correctly.

**Root cause.** RC-1. `header.textRole` resolves against the **page** theme, never against the
**section surface**.

**Existing related capability.** `HEADER_TEXT_ROLES = ['default','muted','strong']`
([`types.ts:352`](src/lib/siteExperience/types.ts#L352)) and the `data-bg` surface attribute both
exist. What does not exist is any link between them.

**Classification.** Rendering defect. Not a control gap: no editor action is required to reach it —
selecting a shipped preset is enough.

**Recommended correction.** Make text roles **surface-aware** (see §9, C1): resolve
heading/eyebrow/description/link colour from `--ss-on-<surface>-*` roles set by the section shell,
and **delete both descendant-patch rules**. Then add the preset × theme × element contrast matrix.

**Dependencies.** `SectionShell.module.css`, `SectionHeader.module.css`, `index.css`.
**Complexity.** **Medium** — contained CSS/token work, no schema change, no migration.
**Severity justification.** **P0 upheld.** The approved SS-DEV-04F.03 configuration applies Dark
Feature to Iconic Global Events. Assembled as approved, the band ships an illegible heading and an
illegible link. It is reachable with zero editor error and there is no CMS workaround.

---

### G02 — Pale card descriptions on light card surfaces
**Muse: Rendering defect · P0 → Reconciled: CONFIRMED WITH CORRECTION · P0 (upheld)**

**Confirmed status.** Confirmed. **Correction to the description:** this is not a "description
token" problem and it is not confined to descriptions. The card's description uses
`text-stone-600 dark:text-stone-400` ([`EventCard.tsx:93`](src/components/editorial/EventCard.tsx#L93)) —
a correct value. RC-1's `color: inherit` **overrides it**, along with the sport eyebrow
(`text-amber-700`), the title (`text-stone-900`) and every metadata span. **The whole card loses
its colour**, not only the description; the description is simply the first place it is noticed,
because the title's weight keeps it faintly legible.

**Root cause.** RC-1, first failure path. The classic `EventCard` root is a `<div>` with
`bg-white dark:bg-[#121417]` ([`EventCard.tsx:79-81`](src/components/editorial/EventCard.tsx#L79-L81)),
so the card stays white while its text inherits the shell's near-white.

**Existing related capability.** `SectionCards.showDescription` exists; the Muse workaround (hide
descriptions) works but discards content, and does not help the title or metadata.

**Classification.** Rendering defect — the same defect as G01, different element set.

**Recommended correction.** The same C1 fix. A card on its own surface must resolve foreground from
**its own** surface role, not inherit the section's. Once text roles are surface-aware the two
descendant-patch rules are deleted and the card's utilities apply again.

**Dependencies.** Shared with G01. **Fixing G01 and G02 is one change, not two.**
**Complexity.** **Low**, once C1 lands (it is the same edit).
**Severity justification.** **P0 upheld**, same reasoning as G01, same configuration.

---

### G03 — Missing inverted / on-dark heading colour option
**Muse: Missing CMS capability · P1 → Reconciled: CONFIRMED WITH CORRECTION · P2**

**Confirmed status.** The core claim is confirmed: `HEADER_TEXT_ROLES` offers only
`default | muted | strong` — no inverted, on-dark, on-light or accent role.

**Correction.** "no eyebrow, description or link colour controls at all" is **inaccurate**.
`HEADER_ACCENT_ROLES = ['amber','neutral']` ([`types.ts:353`](src/lib/siteExperience/types.ts#L353))
*does* control eyebrow and link colour — jointly, through
[`SectionHeader.module.css:66-70`](src/components/site/SectionHeader.module.css#L66-L70). What is
missing is (a) independent control of the three roles, (b) any surface-aware value, and (c) any
description colour control. The accurate statement is **"two coupled roles with four values between
them, none surface-aware."**

**Root cause.** The role vocabulary predates section surfaces (SS-DEV-03C header config shipped
before SS-DEV-03D backgrounds); nothing reconciled them.

**Classification.** Missing capability — but a capability whose *stated purpose in the finding* is
to let editors repair G01/G02 by hand.

**Recommended correction.** Do **not** add an "Inverted" value an editor must select. Make the
existing roles resolve against the surface (C1), so `strong` is correct on every background
automatically. **Then** optionally split eyebrow/description/link into independent roles (C2).

**Dependencies.** C1 must land first, or this control exists only to work around a bug.
**Complexity.** Low (schema additive, validator additive, two new selects).
**Severity justification.** **P1 → P2.** Muse rated this P1 because it is the only possible repair
for a P0. Under the directive's second principle the repair belongs to the defect, not the control.
With C1 shipped, independent colour roles are a genuine but ordinary editorial enhancement.

---

### G09 — Surface/background controls insufficient
**Muse: Insufficient control · P2 → Reconciled: SPLIT — part CONFIRMED (P2), part INTENTIONAL CONSTRAINT (reject)**

**Confirmed status.** `BACKGROUND_KINDS = ['surface','subtle','inverse','accent','image']`
([`types.ts:200`](src/lib/siteExperience/types.ts#L200)) is a fixed role list; there is no custom
colour, gradient beyond three enumerated washes, opacity, or border colour/width, and no contrast
warning anywhere in the editor.

**Split.**
* **G09a — no contrast warning. CONFIRMED, P2, accept.** The editor cannot tell an editor that a
  chosen combination fails. This is the direct organisational cause of G01 surviving to production.
* **G09b — custom colour / gradient / opacity / border colour. INTENTIONAL CONSTRAINT, reject.**
  The architecture's stated rule is that *"configuration can name a role but never a colour value"*
  ([`SectionShell.module.css:131-137`](src/components/site/SectionShell.module.css#L131-L137)). The
  directive independently requires avoiding unrestricted CSS injection and unnecessary arbitrary
  styling. Free colour entry is precisely what makes contrast unguaranteeable. **Recommend extending
  the role vocabulary instead** (C3: brand-tint and on-dark surface roles as named tokens), which
  satisfies "brand surfaces creatable" without surrendering the guarantee.

**Recommended correction.** C3 (more named surface roles) + C4 (live contrast checker in the design
panel, reusing the `contrast()` helper that already exists in the verification scripts).
**Dependencies.** C4 depends on C1 for a meaningful resolved value to check.
**Complexity.** C3 Low; C4 Medium (needs resolved-token computation in the editor).
**Severity justification.** P2 held for G09a; G09b rejected on architectural grounds, not deferred.

---

## 3. Group 2 — Card & Metadata Engine (G04, G05, G06, G22)

### G04 — Insufficient card surface and text appearance controls
**Muse: Insufficient control · P1 → Reconciled: SPLIT — CONFIRMED · P2 / P3**

**Confirmed status.** Confirmed exactly. The card vocabularies are
([`types.ts:291-298`](src/lib/siteExperience/types.ts#L291-L298)):

| Section type | Card fields |
|---|---|
| `featured`, `articles` | `presentation, variant, aspect, showImage, showExcerpt, showAuthor, showDate, showReadingTime, showSport, showType` |
| `featuredEvents` | `variant, showImage, showDescription, showVenue` |
| `sportsGrid` | `showTagline, showEventCount, showArticleCount` |
| `editionTimeline` | `showImage, showVenue, showPurse, showDates` |
| `upcomingEditions` | `showVenue, showPurse, showDates` |

There is **no** card background, no card text/badge role, and **no padding, border, radius, shadow
or divider on any card** — those seven exist only on the *section container*
([`types.ts:188-194`](src/lib/siteExperience/types.ts#L188-L194)).

**Split.**
* **G04a — card surface role (so a card can sit on an inverse band). P2.** Needed for real
  editorial layouts, and it is the correct home for the "nested card surface" concern.
* **G04b — card padding/border/radius/shadow/divider and per-element colour. P3.** Ordinary styling
  breadth; no correctness consequence once C1 lands.

**Classification.** Insufficient control (G04a), optional enhancement (G04b).
**Recommended correction.** C5 — a shared `cards.surface` role (`inherit | raised | sunken |
inverse`) resolving its foreground through C1, applicable to every card-bearing type; then C6 for
the geometry fields, defaulting to `inherit` so stored documents render byte-identically.
**Dependencies.** C1. **Complexity.** C5 Medium, C6 Medium.
**Severity justification.** **P1 → P2/P3.** Same reasoning as G03: Muse's P1 rests on this being
the workaround for G02.

---

### G05 — Mobile two-column venue/location overlap
**Muse: Responsive defect · P1 → Reconciled: CONFIRMED · P1 (upheld)**

**Confirmed status.** Confirmed, with the **root cause now established** (the second item the
directive asked to investigate) — see RC-2. Precisely:

* Each metadata row is `flex items-center justify-between` with **no `gap`** and **no `min-w-0`**
  on either child ([`EventCard.tsx:95-106`](src/components/editorial/EventCard.tsx#L95-L106)).
* A flex item's automatic minimum size is its content width, so **neither child can shrink**. At
  390 px with `mobile.columns: 2` the card's inner width is roughly 150–160 px, while
  "Permanent Venue:" plus a venue name needs far more. The items therefore overflow and collide.
* `truncate` on the venue **cannot take effect**: it is `overflow:hidden; text-overflow:ellipsis;
  white-space:nowrap`, which clamps only when the item is allowed to shrink, i.e. only with
  `min-width: 0`.
* `max-w-[200px]` is **wider than the whole card** at this breakpoint, so it imposes no bound.
* **Location and Cadence rows have no `truncate` at all** — they cannot clip under any condition.

This also explains why `Mobile columns = 1` works: the card returns to ~350 px and the content fits.

**Existing related capability.** The correct pattern already exists in the repository at
[`SectionHeader.module.css:74`](src/components/site/SectionHeader.module.css#L74). The 04E
`EventCard.module.css` work also established the precedent that a card's own stylesheet is the right
place for this.

**Classification.** Responsive rendering defect. **Not** a missing control: no configuration can
add `min-width: 0`.

**Recommended correction.** C7 — give each metadata row `min-width: 0` on the value, a `gap`, and
`flex-wrap` with a label/value stack below a threshold; apply `truncate` consistently or drop it in
favour of wrapping. Move the classic card's metadata into the existing `EventCard.module.css` so the
rules are unlayered and survive utility conflicts, exactly as the overlay presentation already does.
**Dependencies.** None — independent of C1 and shippable in the same batch.
**Complexity.** **Low.**
**Severity justification.** **P1 upheld.** Reachable from the approved configuration (Iconic Global
Events specifies `Mobile columns: 2` with **Venue on**), it degrades a default rendering, and it
affects the most common viewport. It is below P0 only because the text remains partially legible
and two in-CMS workarounds exist.

---

### G06 — Missing metadata wrapping and stacking controls
**Muse: Missing capability · P1 → Reconciled: CONFIRMED · P3**

**Confirmed status.** Confirmed: the card vocabularies (G04) carry only `show*` booleans. No wrap,
stack, alignment, order, separator, clamp or label-visibility control exists for metadata.

**Classification.** Missing capability — stated in the finding as the repair for G05.

**Recommended correction.** Fix the layout by default (C7). Then, if still wanted, C8: a
`cards.metaLayout` enum (`inline | stacked | auto`) plus `showMetaLabels`. **Reject** free ordering
and custom separators as arbitrary styling with no editorial payoff.

**Dependencies.** C7 first. **Complexity.** Low.
**Severity justification.** **P1 → P3.** Once metadata wraps correctly by default, per-section
metadata layout is a refinement, not a need. Directive principle 2 applies directly.

---

### G22 — Explore tiles least controllable
**Muse: Insufficient control · P3 → Reconciled: CONFIRMED · P3**

**Confirmed status.** Confirmed and, if anything, understated: `SPORT_TILE_FIELDS` is three
booleans, the smallest vocabulary of any card-bearing type, and `SportTile`'s root is a `<div>`, so
it is **also exposed to RC-1** on an inverse surface — a defect Muse did not record and which the
C1 fix resolves.

**Recommended correction.** Fold into C5/C6 — the shared card surface and geometry controls — rather
than building tile-specific controls. A `presentation` enum for tiles is deferred: the 04E
typographic tile is the approved design and no second variant has been specified.
**Dependencies.** C1, C5. **Complexity.** Low once C5 exists.
**Severity justification.** P3 held. No correctness impact after C1.

---

## 4. Group 3 — Advanced Visual Controls (G10–G15, G23)

### G10 — Spacing/typography controls coarse
**Muse: P2 → Reconciled: CONFIRMED WITH CORRECTION · P3**

Named steps confirmed: `CONTAINER_SPACES` and `CONTAINER_PADDINGS` are four-value enums
([`types.ts:190-191`](src/lib/siteExperience/types.ts#L190-L191)); no exact values anywhere.
**Correction:** "no heading font size" is inaccurate — `HEADER_SIZES = ['sm','md','lg']` and
`HEADER_FONTS = ['serif','sans','display']` exist ([`types.ts:347-349`](src/lib/siteExperience/types.ts#L347-L349)).
The observation is accurate **only for the section Muse inspected**: `FEATURED_HEADER_FIELDS`
deliberately omits `size` and `font` ([`types.ts:380`](src/lib/siteExperience/types.ts#L380))
because a `featured` section shows a *label*, not a heading. On an `articles` section both controls
are present. True gaps: no line-height, letter-spacing, weight or text max-width per role.
**Correction C9** (typography roles) — **defer**: exact values invite incoherent pages, and the
display/serif/sans tokens already encode the editorial hierarchy. Recommend adding **line-height
and measure as named steps only**, if at all. **P2 → P3.**

### G11 — Heading alignment/layout limited
**Muse: P2 → Reconciled: CONFIRMED WITH CORRECTION · P3**

`HEADER_ALIGNMENTS = ['inherit','left','center']` — no `right`, confirmed. `HEADER_ACCENT_ROLES`
is two values, confirmed. `divider` is a boolean, so there is no divider *style*, confirmed.
**Correction:** "no heading size" is wrong for article sections (see G10); `HEADER_LAYOUTS` offers
four layouts (`classic | accent | centered | minimal`), which is more than "layout presets" implies.
**Recommended:** add `right` to `HEADER_ALIGNMENTS` (trivial, additive) with C2; **defer** divider
styles and link/button styling as arbitrary styling. **P2 → P3.**

### G12 — Image presentation controls inconsistent
**Muse: P2 → Reconciled: CONFIRMED · P2**

Confirmed and significant: `aspect` exists **only** on article cards. `EVENT_CARD_FIELDS` and
`TIMELINE_CARD_FIELDS` have no `aspect`, so an event or timeline card's image shape is fixed in CSS
and cannot be matched to a layout. No per-card focal point and no per-breakpoint aspect exist
anywhere; section **backgrounds** do have focal points (`MOBILE_FIELDS` includes `focalX/focalY`)
and the intro has its own crop controls, so the capability exists in the codebase but not on cards.
**Correction C10:** extend `aspect` to the event and timeline vocabularies, reusing
`CARD_ASPECTS` and the existing `cardFieldsFor()` applicability gate — a genuine **extend**, not a
new system. **Defer** per-card focal points (needs a per-entity media UI, not a section control).
**Complexity** Low–Medium. **P2 held** — real inconsistency with editorial consequences.

### G13 — Intro banner remaining gaps
**Muse: P2 → Reconciled: CONFIRMED · P3**

Confirmed: `IntroAppearance` has `heightPx` and `mobileHeightPx` but **no tablet height**,
`textSize` has three steps, and there are no colour roles for eyebrow/headline/subheading/buttons
and no button style ([`types.ts:158-175`](src/lib/siteExperience/types.ts#L158-L175)). The intro
already has the richest control set in the CMS (10 styles, overlay, zoom, dual focal points).
**Recommended:** fold tablet into the shared breakpoint work (C11) rather than intro-specific
fields; take intro text colour from C1's surface roles. **Defer** button styling. **P2 → P3** —
the intro is the one section with no reported correctness defect.

### G14 — No tablet responsive overrides
**Muse: P2 → Reconciled: SPLIT — CONFIRMED (P2) + INTENTIONAL CONSTRAINT**

Confirmed: `MOBILE_FIELDS` is the only breakpoint vocabulary
([`types.ts:326`](src/lib/siteExperience/types.ts#L326)); there is no tablet group, no
hide-on-tablet/desktop, and no per-breakpoint typography or metadata.
**Intentional constraint:** the panel's "Tablet layout is automatic" is a true statement of the
design — the grid interpolates between desktop columns and mobile columns — not an oversight.
**Correction C11:** add a `tablet` group **mirroring `MOBILE_FIELDS` exactly**, resolved as
desktop → tablet → mobile, every field optional and absent by default so existing documents are
untouched. This is the one structural schema addition in the whole register. **Complexity Medium**
(schema, validator, applicability, presets narrowing, renderer, editor panel, preview).
**P2 held** — it blocks nothing today but every later per-breakpoint request depends on it.

### G15 — Grid controls limited
**Muse: P2 → Reconciled: CONFIRMED · P3**

Confirmed: `GRID_COLUMNS = [2,3,4]`, `GRID_GAPS` three named steps, one `gap` for both axes, no
equal-height or alignment ([`types.ts:305-325`](src/lib/siteExperience/types.ts#L305-L325)); and
`layoutRejects('lead-grid')` removes `columns` by design.
**Recommended:** widening the column range (to 5–6) is cheap but risks unreadable cards at
contained widths; recommend **1 column** instead (a genuine editorial layout today impossible) and
**defer** split row/column gap and equal-height as low-value. **P2 → P3.**

### G23 — Championship timeline presentation not configurable
**Muse: P3 → Reconciled: CONFIRMED · P3**

Confirmed: `TIMELINE_CARD_FIELDS` is four booleans; there is no orientation, month-navigation style
or date-badge style. The timeline's horizontal swipe is a built-in behaviour, not a setting.
**Recommended:** **defer** entirely. The section is **disabled in the approved configuration** until
edition content exists (04F.03 §2.7), so no editor can exercise these controls yet. Revisit when the
calendar is enabled. **P3 held, deferred.**

---

## 5. Group 4 — Unified Preview Engine (G07, G08, G29)

### G07 — Missing 320 px and 430 px preview widths
**Muse: P2 → Reconciled: CONFIRMED · P2**

Confirmed exactly: `PREVIEW_WIDTHS = { desktop: 1280, tablet: 834, mobile: 390 }`
([`HomepageVisualPreview.tsx:51`](src/components/admin/site/HomepageVisualPreview.tsx#L51)) —
three widths, no custom width, no landscape, no zoom control (a `scale` exists but is automatic).
**Material, not cosmetic:** SS-DEV-04E's accepted evidence found the overlay card clipped by
**114 px at 320 px** versus 40 px at 390 px. 320 px is where card defects appear first, and it is the
one width the CMS cannot show. G05 would likely have been caught pre-production at 320 px.
**Correction C12:** extend `PREVIEW_WIDTHS` to the eight requested presets plus a custom width.
Pure addition to one constant and its toolbar; the iframe already gives each width a real viewport.
**Complexity Low. P2 held** — highest value-per-unit-effort item in the register.

### G08 — Preview coverage gaps (ads, hidden sections, header/footer)
**Muse: P2 → Reconciled: CONFIRMED · P2 (ads/hidden) · P3 (header/footer)**

Confirmed: the toolbar states "Ad placements are not rendered"
([`HomepageVisualPreview.tsx:268`](src/components/admin/site/HomepageVisualPreview.tsx#L268)); hidden
sections are omitted by the resolver with no ghost; the iframe renders homepage sections only.
**Split:** ad placeholders at true size and optional hidden-section ghosts are **P2** (they change
the editor's judgement of page rhythm — and G18 notes an Ad placement section previews as nothing
at all). Including Header and Footer is **P3**: the Preview/Publish draft link already covers
full-page composition, so this is convenience, not capability.
**Correction C13** (ad placeholder + ghost toggle), **C14** (header/footer toggle, deferred).
**Dependencies.** C13 touches the preview resolver's section filter. **Complexity** Low / Medium.

### G29 — Light/dark accuracy beyond Featured unverified
**Status: UNVERIFIED — upheld as unverified · P3**

Correctly flagged. Nothing in this reconciliation verified the full preset × theme × section matrix
either, and nothing should claim to: it needs execution, not reading.
**However — G29 is the register's most important process finding.** §1 establishes that this exact
matrix is the axis every existing suite omits, and that its absence is why two P0s reached
production. **Recommendation: do not treat G29 as a finding to fix; treat it as Batch 1's acceptance
test.** C15: a contrast-matrix suite over every preset × every theme × every section type,
asserting heading, eyebrow, description, link **and nested card text** against their *own* resolved
surface. That single suite is the regression gate for G01, G02, G03, G04a and G09a.
**Complexity Medium. Severity: P3 as a finding, but its remedy is Batch 1 scope.**

---

## 6. Group 5 — Design Reuse & Management (G16, G17, G30)

### G16 — No section duplication / appearance reuse
**Muse: P2 → Reconciled: CONFIRMED · P1 (raised)**

Confirmed: a section row offers a visibility `Toggle` and `RowControls` (move/remove) only
([`editors.tsx:177-179`](src/components/admin/site/editors.tsx#L177-L179)); there is no Duplicate,
no copy/paste appearance, and `SectionPresetPicker` cannot save a custom preset.

**Severity raised, with justification.** This is the one finding whose cost is **measured and
immediate**. The approved SS-DEV-04F.03 configuration requires **twelve sections**, of which
**five** carry an identical override stack (Editorial Clean → Presentation `Signature Editorial` →
image shape → grid gap → mobile columns). Every one must be entered by hand, and §5.0 of the
blueprint records that **re-applying a preset silently clears `cards.presentation`**, so the manual
stack must be re-entered after any preset change. Duplication is therefore not a convenience: it is
the difference between a reliable assembly and a hand-copied one with five chances to diverge.
Muse rated it P2 among usability items; against the actual assembly task it is **P1**.

**Correction C16:** `Duplicate section` (deep-clone the section, mint a new `id`, suffix the title)
and `Copy appearance` / `Paste appearance` (copy the four appearance groups only, narrowed through
`presetFor()`'s existing applicability so an event section never receives article values).
**Dependencies.** None. Reuses `newId()`, `move()` and the applicability layer that already exists.
**Complexity.** **Low** — client-side editor work on an existing schema; no document shape change.

### G17 — Preset/override inheritance opaque
**Muse: P2 → Reconciled: CONFIRMED · P2**

Confirmed: the picker shows names, descriptions and a per-group Reset, but nothing marks which
controls a preset changed, no control shows its inherited value, and reset is group-wide only.
**This is the direct cause of the 04F.03 operating hazard** ("presets first, overrides after",
re-applying clears `presentation`) — an editor cannot see that a preset cleared a field.
**Correction C17:** show the resolved value as each control's placeholder, mark overridden controls,
add per-control reset. `presetFor()` already computes exactly what a preset would write, so the diff
is **available without new logic** — this is a presentation of existing data.
**Dependencies.** None. **Complexity.** Medium (touches every control in `SectionDesignEditor`).
**P2 held** — raises correctness of editor action without changing rendering.

### G30 — No change history / visual diff / bulk edit
**Status: Optional enhancement proposal → DEFER · P3**

Confirmed as absent. **Deferred in full.** Change history and visual draft-vs-published diff are a
platform capability (versioned documents already exist in `SiteExperience`, so the data is there),
but they are a mission of their own, not a batch item. Bulk appearance apply is **already covered**
by C16's Paste appearance, which achieves the practical goal at a fraction of the cost. Keyboard
reorder is **not missing**: `RowControls` exposes move buttons described as supporting keyboard
ordering ([`editors.tsx:174`](src/components/admin/site/editors.tsx#L174)) — the finding's wording
("no documented keyboard reorder alternative") is a **documentation** gap, not a capability gap.

---

## 7. Group 6 — Global Component Appearance (G18–G21)

### G18 — Ad placement has no appearance controls
**Muse: P2 → Reconciled: CONFIRMED · P3**

Confirmed at the schema level, and more strongly than stated: `adSlot` is the sole member of
`NO_CONTAINER_TYPES` ([`types.ts:236`](src/lib/siteExperience/types.ts#L236)) and appears in
`NO_GRID_TYPES`, `NO_CARD_TYPES` and `NO_HEADER_TYPES`. It accepts **`slot` and `enabled`, nothing
else** — by deliberate design, so that advertising presentation stays in Ad Placements with its
labelling and consent rules, as the editor's own note says
([`editors.tsx:134`](src/components/admin/site/editors.tsx#L134)).
**Recommended:** accept only the **preview placeholder** (part of C13); **reject** section-level ad
styling as a deliberate separation of concerns that also protects the consent boundary. The approved
configuration sets the middle slot Hidden and leaves the top slot's state to the owner, so nothing
is blocked. **P2 → P3.**

### G19 — Global Block appearance controls missing
**Muse: P2 → Reconciled: CONFIRMED WITH CORRECTION · P3**

**The core claim is confirmed:** `GlobalBlock` is
`{ id, name, type, enabled, title, text, cta, articleId, placements, startAt, endAt }` — zero
appearance fields. Per-instance control is `presentation` + `eyebrow` only
([`editors.tsx:118-126`](src/components/admin/site/editors.tsx#L118-L126)).

**Correction — important.** The register's "existing capability" list credits Global Blocks with
*"type, placement, dates, priority, audience/device, UTM."* **`priority`, audience, device and UTM
do not exist on `GlobalBlock`.** `priority` exists on **announcements**
([`editors.tsx:365`](src/components/admin/site/editors.tsx#L365)); audience, device targeting and UTM
exist nowhere in the Site Experience schema. Any plan assuming them would be built on a capability
that is not there. This is flagged because the directive asks for potentially inaccurate capability
observations to be verified.

**Recommended:** blocks already inherit the full section container, background and responsive groups
through their placement, which covers most of the need. Add only **block-definition text/button
roles** resolved through C1, so a block is legible on whatever surface places it; **defer**
per-definition width/padding/image as duplicative of the placement's own container. **P2 → P3.**

### G20 — Header appearance hard-coded · G21 — Footer appearance hard-coded
**Muse: P2 each → Reconciled: CONFIRMED · P3 each, DEFER**

Both confirmed at the schema level: `NavigationConfig` is `{ items: NavItem[] }` and `FooterConfig`
is `{ tagline, notes, copyright, statusText, columns, social }`
([`types.ts`](src/lib/siteExperience/types.ts)) — **content only, no appearance field of any kind**.

**Deferred, with justification.** The masthead and footer presentation shipped **four weeks ago** as
SS-DEV-04B and 04E and is the approved Signature Editorial design; it is deliberately
token-driven, not configurable. Making it configurable is a larger change than any other item here
(two new appearance schemas, two validators, two renderers, sticky/breakpoint behaviour, and an
Admin-role publishing path) with no reported defect behind it. **Recommend: after C1 lands, re-ask
whether any header/footer appearance control is still wanted** — several of the listed wishes
(nav colour, hover, link colour) become automatic once surfaces carry their own foreground roles.
**P2 → P3, deferred to a later mission.**

---

## 8. Group 7 — CMS Editing Experience (G24–G28)

### G24 — Duplicate image-shape dropdown options
**Muse: Usability · P3 → Reconciled: CONFIRMED WITH CORRECTION · P2 (raised)**

**Root cause established and Muse's open question answered.**
[`SectionDesignEditor.tsx:60`](src/components/admin/site/SectionDesignEditor.tsx#L60) is
`opts(CARD_ASPECTS, { auto: 'Default for the card', … }, 'Default for the card')`. The `opts` helper
**prepends an inherit option** `['', 'Default for the card']`, while `CARD_ASPECTS` **also** contains
`'auto'`, whose label is **also** `'Default for the card'`. Two options, one label, twice.

**Correction to the finding:** Muse recorded "both presumably identical (unverified which value each
stores)". **They are not identical.** `''` **removes the field** from the document; `'auto'`
**stores `aspect: 'auto'`**. A stored `'auto'` is a present value, so it survives where an absent
field would inherit — and it interacts with preset narrowing differently. An editor choosing the
"wrong" identical-looking option silently changes document shape.

**Severity raised to P2.** This is not cosmetic: it is an ambiguous control that writes two different
documents, in the same panel whose inheritance is already opaque (G17).
**Correction C18:** relabel `auto` to `Default for this card type` (or drop `'auto'` from the
offered options and keep it valid for legacy documents). **Complexity Trivial.**
**Backward compatibility:** `'auto'` must remain **valid** in the validator — documents may already
store it.

### G25 — Validation exposes internal field path
**Muse: Usability · P3 → Reconciled: CONFIRMED WITH CORRECTION · P3**

Confirmed, and the cause is structural:
[`validate.ts:26`](src/lib/siteExperience/validate.ts#L26) is
`fail = (path, message) => { throw new ConfigError(`${path}: ${message}`); }` and
[`validate.ts:690`](src/lib/siteExperience/validate.ts#L690) returns `{ ok: false, error: e.message }`.
The path and the message are **one concatenated string**; the editor cannot separate them.
**Correction to the finding:** the quoted path `homepage.sections[2].appearance.backgroundImage` does
not match the schema — background lives at `container.background` and the image at
`container.background.mediaId`. The *behaviour* is confirmed; the quoted string is inaccurate.
**Correction C19:** make `ConfigError` carry `path` and `message` as separate fields and return both,
so the banner can show the friendly text and put the path behind a details toggle.
**Complexity Low–Medium** — the error shape is public API for the admin routes, so every consumer
must be updated together. **P3 held.**

### G26 — Search-icon checkbox on every header link
**Muse: Usability · P3 → Reconciled: CONFIRMED · P3**

Confirmed: `NavItem.icon` is `'none' | 'search'` on every item
([`types.ts`](src/lib/siteExperience/types.ts)) and the validator accepts it per item with **no
uniqueness rule and no link-kind gate** ([`validate.ts:616`](src/lib/siteExperience/validate.ts#L616)) —
unlike the sports menu, which *is* constrained to one ([`validate.ts:618`](src/lib/siteExperience/validate.ts#L618)).
**Correction C20:** validate at most one `icon: 'search'` per navigation document, and add help text.
**Complexity Trivial.** **P3 held.**

### G27 — Expired global block status contradictory
**Muse: Usability · P3 → Reconciled: CONFIRMED · P3**

Confirmed: the Global Blocks row renders `<Pill>{b.type}</Pill>` only
([`editors.tsx:381`](src/components/admin/site/editors.tsx#L381)) — no Expired or Scheduled badge —
while `enabled` is independent of the `startAt`/`endAt` window, so "On" and "expired" are both true
at once and the Overview's effective count correctly reports 0. **Announcements have the identical
model but their editor explains it in prose** ([`editors.tsx:337`](src/components/admin/site/editors.tsx#L337));
blocks do not. So the data is right and only the presentation misleads.
**Correction C21:** derive and show `Expired` / `Scheduled` / `Live` badges from the dates in both
lists. **Complexity Trivial** — pure presentation, no schema change. **P3 held, but cheapest fix in
the register.**

### G28 — Editor navigation slow for 12 sections
**Muse: Usability · P3 → Reconciled: CONFIRMED · P3**

Confirmed: the editor is one `<ol>` of rows with no outline, search, collapse-all or
preview-to-editor link; rows are distinguished by `SECTION_LABEL[type]` plus the title
([`editors.tsx:174`](src/components/admin/site/editors.tsx#L174)), and the approved configuration has
**three `Article list` rows**, telling them apart by title alone.
**Correction C22:** a sticky section outline with jump-to and collapse-all. **Defer**
click-preview-to-edit (needs a message channel into the iframe). **Complexity Low.**
**P3 held** — real friction, no correctness consequence.

---

## 9. Consolidated correction index

| ID | Correction | Serves | Type | Complexity |
|---|---|---|---|---|
| **C1** | Surface-aware semantic colour roles; delete both descendant-patch rules | G01, G02, G03, G04a, G13, G19, G22 | **Extend** | Medium |
| C2 | Independent eyebrow / description / link colour roles; add `right` alignment | G03, G11 | Extend | Low |
| C3 | Additional named surface roles (brand tint, on-dark) | G09a | Extend | Low |
| C4 | Live contrast checker with warnings in the design panel | G09a | New | Medium |
| C5 | Shared `cards.surface` role, foreground via C1 | G04a, G22 | New (shared) | Medium |
| C6 | Card padding / border / radius / shadow / divider, default inherit | G04b | Extend | Medium |
| **C7** | Metadata row shrink floor, gap and wrap/stack | G05, G06 | **Fix** | Low |
| C8 | `cards.metaLayout` + `showMetaLabels` | G06 | Extend | Low |
| C9 | Typography roles (line-height, measure) — named steps only | G10 | Extend | Medium |
| C10 | `aspect` on event and timeline card vocabularies | G12 | Extend | Low |
| C11 | `tablet` responsive group mirroring `MOBILE_FIELDS` | G13, G14 | Extend | Medium |
| **C12** | Preview widths 320–1280 + custom width | G07 | **Extend** | Low |
| C13 | Ad placeholders at true size + hidden-section ghosts | G08, G18 | Extend | Low |
| C14 | Header/Footer in preview | G08 | Extend | Medium |
| **C15** | Preset × theme × section × element contrast matrix suite | G01, G02, G29 | **New test** | Medium |
| **C16** | Duplicate section · Copy / Paste appearance | G16, G30 | **New** | Low |
| C17 | Resolved values, modified markers, per-control reset | G17, G24 | Extend | Medium |
| C18 | De-duplicate the image-shape options | G24 | Fix | Trivial |
| C19 | Structured validation errors (path separate from message) | G25 | Extend | Low–Med |
| C20 | Validate a single search icon; add help text | G26 | Extend | Trivial |
| C21 | Expired / Scheduled / Live badges | G27 | Fix | Trivial |
| C22 | Section outline, jump-to, collapse-all | G28 | New | Low |

**Rejected on architectural grounds (not deferred):** custom colour / gradient / opacity / border
colour (G09b) and arbitrary metadata ordering and separators (G06) — both are unrestricted styling
that would make contrast unguaranteeable, which the directive forbids and which the existing
architecture explicitly refuses ("configuration can name a role but never a colour value").

**Deferred to a later mission:** G20, G21 (header/footer appearance), G23 (timeline presentation —
section is disabled), G30 (change history / visual diff), per-card focal points (G12), split
row/column gap and equal-height (G15), block width/padding/image (G19), click-preview-to-edit (G28).

---

## 10. Backward compatibility and migration

**No migration is required by any accepted correction.** Every schema addition (C2, C3, C5, C6, C8,
C9, C10, C11) follows the governing property established at SS-DEV-03/04: **every field is
optional, and a document saved before the field existed renders byte-identically.** Enumerated
values become `data-*` attributes matched by CSS-Module rules, so an absent field emits no attribute
and no rule applies.

Three compatibility obligations are called out because they are easy to get wrong:

1. **C1 changes rendered colour for existing documents — by design.** Any section already stored
   with `background.kind: 'inverse'` or `'image'` currently renders the three broken paths; after C1
   it renders correctly. That is the intended fix, but it **is** a visual change to published output
   and must be stated in the deployment note. **No document changes.**
2. **C18 must keep `'auto'` valid.** Removing it from the offered options is safe; removing it from
   `CARD_ASPECTS` would invalidate documents that already store it.
3. **C19 changes the shape of a validation result** consumed by the admin routes. Producer and
   consumers must change together or saving breaks.

Publishing behaviour, draft/published/scheduled isolation, the Admin-role requirement for navigation
and footer, and public content eligibility are untouched by every accepted correction. **No accepted
correction reads or writes content, taxonomy, media or advertisement state.**

---

## 11. Restrictions honoured

Read-only source investigation. No implementation, no source modification, no database mutation, no
dependency installation, no commit, push or deployment, no production CMS change, no platform-wide
audit beyond the supplied register. Existing production drafts preserved — no CMS editor was opened.
No finding was invented, and G29 is reported as unverified.
