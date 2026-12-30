# SS-DEV-04X.02 — Proposed Implementation Plan

**Companion to:** `SS-DEV-04X.02-TECHNICAL-GAP-REGISTER.md` (correction IDs C1–C22 are defined there).
**Baseline:** `011af95c7d3b42979c8c712872a6fa203cd72857` — local HEAD, `origin/main` and production.
**Status:** proposal only. **Nothing in this plan has been implemented.** Read-only mission.
**Date:** 2026-12-30.

---

## 1. The architectural position

**Extend the existing architecture. Do not introduce a parallel design system.** Every accepted
correction fits one of four existing mechanisms:

| Existing mechanism | Where it lives | What it already guarantees |
|---|---|---|
| Semantic design tokens | `src/index.css` `:root` / `:root.dark` | Configuration names a role, never a colour |
| Applicability layer | `src/lib/siteExperience/applicability.ts` | One source of truth for "may this type carry this field?" |
| Optional-field validator | `src/lib/siteExperience/validate.ts` | Every field optional; old documents render byte-identically |
| Preset narrowing | `presets.ts` `presetFor()` | A preset can never write a field a type rejects |

The one thing the architecture is **missing** is a scope: tokens are page-scoped, so a section with
its own surface has no way to tell its descendants what "ink" means. Every colour defect in the
register is a consequence of that single absence, and the fix is to add **one** scope, not a system.

Three things are **rejected outright**, not deferred, because they would dismantle the guarantee
that makes the above work: free colour entry, arbitrary CSS, and arbitrary metadata ordering.

---

## 2. Capability specifications

Each accepted capability is specified as the directive requires: applicability, inheritance,
validation, default behaviour, dependencies, complexity, acceptance criteria.

### C1 — Surface-aware semantic colour roles  ·  **Extend existing implementation**

The keystone. Delete both descendant-patch rules in `SectionShell.module.css` and replace them with
a surface that **re-points the foreground tokens for its own subtree**.

* **Mechanism.** `.shell[data-bg='inverse']`, `[data-bg='image']` (and the C3 roles) each re-declare
  `--ss-ink`, `--ss-ink-soft`, `--ss-ink-muted`, `--ss-line`, `--ss-accent` for their subtree. The
  existing page-level `:root` / `:root.dark` declarations stay exactly as they are; a section
  becomes a second, inner scope of the **same** token contract.
* **Applicability.** Every section type that accepts a `container` — that is, all but `adSlot`
  (`NO_CONTAINER_TYPES`). Includes `block`, which accepts `container` today.
* **Inheritance.** Page → section surface → card surface (C5). Each level only re-points tokens; it
  never sets `color` on descendants. A card on its own surface therefore resolves its own ink, which
  is precisely what G02 and G04a need and what descendant patching could never express.
* **Validation.** None required — no new stored field. `data-bg` already exists and is already
  validated.
* **Default behaviour.** A section with no `background` emits no `data-bg`, declares no tokens, and
  inherits the page exactly as today. **Byte-identical output for every existing document that does
  not use an inverse or image surface.**
* **Dependencies.** None. Must land first; C2, C3, C4, C5 and C15 all build on it.
* **Complexity.** **Medium.** One stylesheet, one token block, plus converting
  `SectionHeader.module.css`'s six hard-coded hex values to the tokens.
* **Acceptance criteria.**
  1. Heading, eyebrow, description and view-all link each reach **≥ 4.5:1** against their own
     resolved surface, for **every preset × light/dark × section type**.
  2. Nested card title, description and metadata each reach **≥ 4.5:1** against the **card's**
     surface, not the section's.
  3. `.shell[data-bg='inverse'] article` and `a[href] { color: initial }` **no longer exist**.
  4. A homepage document with no appearance configuration renders byte-identical HTML and CSS.
  5. Dark Feature on `featuredEvents` with classic cards is legible in light **and** dark.

### C5 — Shared card surface role  ·  **Introduce a new shared capability**

* **Field.** `cards.surface?: 'inherit' | 'raised' | 'sunken' | 'inverse'`.
* **Applicability.** Every card-bearing type: `featured`, `articles`, `featuredEvents`, `sportsGrid`,
  `editionTimeline`, `upcomingEditions`. Added to each `*_CARD_FIELDS` list, so `cardFieldsFor()`
  gates it and `presetFor()` narrows it with no new logic.
* **Inheritance.** `inherit` (the default, stored as field-absent) means the card paints no surface
  and resolves ink from the section scope — today's behaviour. Any other value opens a third token
  scope under C1.
* **Validation.** `oneOf(...)`, optional, absent by default.
* **Default behaviour.** Absent ⇒ no `data-card-surface` attribute ⇒ no rule ⇒ unchanged output.
* **Dependencies.** C1. **Complexity.** Medium.
* **Acceptance.** A card set to `inverse` inside a `surface` section is legible; a card left at
  `inherit` produces byte-identical HTML; an event section never receives an article-only value.

### C7 — Card metadata layout fix  ·  **Fix (no new capability)**

* **Mechanism.** Move the classic event card's metadata into the existing `EventCard.module.css`
  (the overlay presentation already lives there) and give each row `min-width: 0` on the value, a
  `gap`, and `flex-wrap` with a label-over-value stack below a container threshold. Apply the same
  to `SportTile` and the edition cards.
* **Applicability / inheritance / validation.** None — rendering only, no stored field.
* **Default behaviour.** Metadata wraps or stacks instead of overlapping, at every width, with no
  configuration. **This is the directive's "accessible and responsive without manual intervention"
  requirement applied literally.**
* **Dependencies.** None — shippable beside C1 without interacting with it.
* **Complexity.** **Low.**
* **Acceptance.** At **320 px and 390 px with `mobile.columns: 2`**, with venue, location and cadence
  all shown and a long venue name: zero overlap, zero horizontal page overflow, every metadata value
  legible; and the same card at 1280 px is visually unchanged from today.

### C12 — Flexible preview viewport  ·  **Extend existing implementation**

* **Mechanism.** Extend `PREVIEW_WIDTHS` from three to eight presets (320, 360, 390, 430, 768, 834,
  1024, 1280) plus a custom width input. The iframe already gives every width a real viewport, so
  no new rendering path is needed.
* **Applicability.** The unified visual preview in all areas that use it.
* **Default behaviour.** Opens at Desktop, as today.
* **Dependencies.** None. **Complexity.** **Low.**
* **Acceptance.** All eight presets render; 320 px reproduces the G05 overlap **before** C7 and shows
  it resolved **after**; the automatic scale indicator remains correct at every width.

### C16 — Section duplication and appearance reuse  ·  **Introduce a new shared capability**

* **Mechanism.** `Duplicate section` deep-clones a section, mints a new `id` via the existing
  `newId()`, suffixes the title, and inserts below. `Copy appearance` / `Paste appearance` copies the
  four appearance groups only — `container`, `header`, `cards`, `grid`, `mobile` — passed through the
  **existing** `presetFor()` narrowing so a paste into another type silently drops inapplicable
  fields instead of failing validation.
* **Applicability.** Every homepage section type; paste narrowed per target type.
* **Inheritance.** Paste **replaces** the target's appearance groups wholesale, matching preset
  semantics exactly, so the behaviour an editor already understands is the behaviour they get.
* **Validation.** Unchanged — the result is an ordinary document validated as usual; the 30-section
  cap and unique-id rule already guard duplication.
* **Default behaviour.** Additive editor affordances; no document shape change.
* **Dependencies.** None. **Complexity.** **Low.**
* **Acceptance.** Duplicating a fully configured section produces an identical rendering under a new
  id; pasting article appearance onto an event section drops `presentation` and keeps `container`;
  the document still validates; 12 sections can be assembled without re-entering any override stack.

### C17 — Preset / override transparency  ·  **Extend existing implementation**

* **Mechanism.** Show each control's **resolved** value as its placeholder, mark controls that
  override the preset, and add per-control reset. `presetFor(section, preset)` already returns
  exactly what the preset would write, so the diff needs **no new computation**.
* **Applicability.** Every control in `SectionDesignEditor`, and the block section's content fields.
* **Default behaviour.** Presentational only; no stored value changes.
* **Dependencies.** None, but far more valuable after C1 (resolved colour becomes meaningful).
* **Complexity.** Medium. **Acceptance.** Applying a preset visibly marks which controls it changed;
  an editor can see that re-applying a preset will clear `cards.presentation` **before** doing it.

### C11 — Tablet responsive group  ·  **Extend existing implementation**

* **Field.** `tablet?: SectionMobile` — the **same shape** as `mobile`, reusing `MOBILE_FIELDS` and
  `mobileFieldsFor()` so nothing new is invented.
* **Applicability.** Mirrors `mobile` exactly, including the intro's and block's reduced field sets.
* **Inheritance.** Desktop → tablet → mobile, each level overriding only the fields it sets.
* **Validation.** Optional; identical rules to `mobile`; preset narrowing applies unchanged.
* **Default behaviour.** Absent ⇒ tablet continues to interpolate automatically, exactly as the
  current panel states. **This is the one structural schema addition in the plan.**
* **Dependencies.** None, but should follow C12 so tablet widths are previewable.
* **Complexity.** **Medium** — schema, validator, applicability, presets, renderer, editor, preview.
* **Acceptance.** A tablet override changes 834 px only; 1280 px and 390 px are unaffected; a
  document without the field renders byte-identically.

### C15 — Contrast matrix acceptance suite  ·  **Introduce a new shared capability (test)**

* **Mechanism.** A browser suite iterating **every preset × light/dark × every section type**,
  asserting computed contrast for heading, eyebrow, description, view-all link **and nested card
  title/description/metadata**, each against its **own** resolved surface. Reuses the `contrast()`
  helper the existing verification scripts already carry.
* **Why it is scope, not a nicety.** §1 of the register establishes that this exact axis is the one
  every current suite omits, and that its absence is why two P0 defects reached production. It is
  also the remedy for G29, which must otherwise stay unverified.
* **Dependencies.** C1. **Complexity.** Medium.
* **Acceptance.** The suite **fails** on the pre-C1 code at the known G01/G02 paths and **passes**
  after; it is added to the standard suite list so no future preset can regress contrast.

### Remaining accepted capabilities, in brief

| ID | Verdict | Applicability | Default | Complexity |
|---|---|---|---|---|
| C2 eyebrow/description/link roles, `right` align | Extend | header-bearing types | absent ⇒ today's coupled accent role | Low |
| C3 extra named surface roles | Extend | container-bearing types | absent ⇒ unchanged | Low |
| C4 live contrast checker | New | design panel | advisory only, never blocks saving | Medium |
| C6 card padding/border/radius/shadow | Extend | card-bearing types | absent ⇒ inherit | Medium |
| C8 `metaLayout`, `showMetaLabels` | Extend | metadata-bearing types | absent ⇒ C7's responsive default | Low |
| C9 line-height / measure, named steps | Extend | header-bearing types | absent ⇒ token default | Medium |
| C10 `aspect` on event + timeline cards | Extend | `featuredEvents`, `editionTimeline` | absent ⇒ CSS default | Low |
| C13 ad placeholder + hidden ghosts | Extend | preview | placeholders on, ghosts off | Low |
| C18 de-duplicate image shape | Fix | article cards | `'auto'` stays valid for stored documents | Trivial |
| C19 structured validation errors | Extend | all areas | friendly text shown, path behind a toggle | Low–Med |
| C20 single search icon validation | Extend | navigation | existing documents with one icon unaffected | Trivial |
| C21 Expired/Scheduled/Live badges | Fix | blocks + announcements | derived, nothing stored | Trivial |
| C22 section outline / jump-to | New | homepage editor | additive | Low |

---

## 3. Proposed batches

Ordered by the directive's priority sequence. **Each batch is independently shippable and
independently revertible.**

### Batch 1 — Rendering correctness and accessibility  ·  **C1, C7, C15** *(+ C18, C21 as trivial riders)*
**Clears:** G01, G02, G05 (and the latent `SportTile` exposure recorded under G22).
**Why together:** C1 and C7 are the only *default-output* defects in the register, both are reachable
from the approved launch configuration, and C15 is the gate that keeps them fixed.
**Schema change:** none. **Migration:** none. **Document changes:** none.
**Risk:** **Medium — the only batch that changes published rendering.** Sections already stored with
an inverse or image surface will *change appearance*, because they are currently broken. This is the
intended fix and must be stated in the release note.
**Rollback:** code-only revert; no data consequence.
**Acceptance:** C1 criteria 1–5, C7's 320/390 px criteria, C15 red-then-green, plus the existing
`test:section-design`, `test:section-presets`, `test:global-events`, `test:edition-timeline` suites
unchanged, and a byte-identical render of an unconfigured document.

### Batch 2 — Essential CMS appearance controls  ·  **C2, C3, C5, C10, C4**
**Clears:** G03, G04a, G09a, G12, part of G19, part of G22.
**Schema change:** additive, all optional — `header` colour roles, `BACKGROUND_KINDS` additions,
`cards.surface`, `aspect` on two more vocabularies.
**Migration:** none. **Risk:** Low — absent fields emit no attributes.
**Depends on:** Batch 1 (C1). **Acceptance:** every new control is narrowed correctly per type,
every preset still applies cleanly, every pre-existing document renders byte-identically, and C15
still passes with the new surface roles in the matrix.

### Batch 3 — Responsive and preview  ·  **C12, C11, C13**
**Clears:** G07, G08 (ads/hidden), G14, G13's tablet element, G18's preview element.
**Schema change:** `tablet` group — **the one structural addition**, optional and absent by default.
**Migration:** none. **Risk:** Low–Medium (touches the preview resolver's section filter; a mistake
there affects the editor only, never the public page).
**Sequence note:** ship **C12 first** — the wider viewports are how C11 and C7 get verified.
**Acceptance:** eight preview widths, tablet overrides affecting 834 px only, ad placeholders at true
size, and no change to public rendering from the preview work.

### Batch 4 — Design reuse and editing efficiency  ·  **C16, C17, C22, C19, C20**
**Clears:** G16, G17, G24's ambiguity, G25, G26, G28, G30's practical need.
**Schema change:** none, except C19's error shape (producer and consumers together).
**Migration:** none. **Risk:** **Lowest of the four** — editor-only; no renderer and no public output
touched. C16 alone removes the five-fold manual override entry the approved assembly requires.
**Acceptance:** a 12-section configuration assembled with no manual override repetition; preset
effects visible before application; validation banners free of raw field paths.

### Batch 5 — Remaining optional enhancements  ·  **C6, C8, C9, C14**
**Clears:** G04b, G06, G10, G11, G08's header/footer element.
**Risk:** Low. **Recommendation:** schedule only after Batches 1–4 are accepted and the owner has
re-confirmed each is still wanted. Several become unnecessary once C1 ships.

### Not scheduled
G20, G21 (header/footer appearance — a mission of their own), G23 (timeline — section disabled),
G30 (change history / visual diff), per-card focal points, split row/column gap, equal-height,
block width/padding/image, click-preview-to-edit. **Rejected outright:** custom colour/gradient/
opacity/border colour, arbitrary metadata ordering and separators.

---

## 4. Cross-cutting requirements

**Backward compatibility — the governing property is unchanged.** Every field added in this plan is
optional, and a document saved before it existed must render byte-identically. This is testable and
must be an assertion in every batch, not a claim.

**Drafts, published and scheduled versions.** Independent draft/published/scheduled storage is
untouched. No batch reads or writes a stored document. Existing production drafts — **2 draft
changes, 0 scheduled, as recorded at SS-DEV-04X.01** — survive every batch, because no batch migrates
or rewrites documents.

**Publishing behaviour and eligibility.** Unchanged throughout: the Admin-role requirement for
navigation and footer, the explicit Save-draft/Publish split, sitemap, indexing and public content
eligibility. No batch touches content, taxonomy, media or advertisement state.

**Migration.** **None required by any batch.** If a future owner decision ever wants stored documents
normalised (for example dropping `aspect: 'auto'`), that is a separate, optional, reversible task and
is explicitly out of this plan.

**Deployment risks, ranked.**
1. **Batch 1 changes published appearance** for inverse/image sections — intended, but it is the one
   user-visible change and needs the release note and a post-deploy visual check.
2. **Batch 3's preview resolver edit** could omit or duplicate a section in the editor; public
   rendering is unaffected, and C15 plus the existing suites catch it.
3. **C19's error-shape change** breaks saving if producer and consumers are not deployed together.
4. **Batches 2, 4, 5 carry no public-rendering risk**; a revert is code-only in every case.

**Verification posture.** Reuse the existing suites — `test:section-design`, `test:section-presets`,
`test:global-events`, `test:edition-timeline` — unchanged as the regression floor, and add **C15** as
the new gate. Run focused suites only; do not repeat the full development audit.

---

## 5. Recommended decision for SS-DEV-04X.03

**Approve Batch 1 for implementation; approve Batches 2–4 in principle; defer Batch 5 and the
unscheduled set pending re-confirmation after Batch 1.**

Reasoning: Batch 1 is the only batch that fixes defects the public can see, it carries no schema
change and no migration, and it unblocks homepage assembly — the approved SS-DEV-04F.03
configuration cannot be published as approved until G01, G02 and G05 are fixed, because it specifies
Dark Feature on Iconic Global Events with classic cards, venue shown, and two mobile columns. Batch 4
is the cheapest and least risky, and it is what makes a twelve-section assembly reliable rather than
hand-copied.

**Homepage assembly should remain paused until Batch 1 is deployed and verified.**

---

## 6. Restrictions honoured

Proposal only. No implementation, source modification, database mutation, dependency installation,
production CMS change, commit, push or deployment. Existing production drafts preserved; no CMS
editor was opened during this mission.

**STOP — awaiting SS-DEV-04X.03 architecture and owner approval.**
