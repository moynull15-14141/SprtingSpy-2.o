# Homepage Section Controls — architecture and CMS reference

**Scope:** SS-DEV-03B through SS-DEV-03F, as shipped. Companion to
`SS-DEV-03A-Homepage-Section-Controls.md` (requirements and architecture).

**Audience:** developers maintaining the homepage, and editors using
Admin → Site Experience → Homepage.

---

## 1. What a homepage section is

The homepage is an ordered list of sections stored as one validated JSON
document in `SiteExperience` (area `homepage`), with independent **draft**,
**published** and **scheduled** versions. There are eight section types:

| Type | What it shows |
| --- | --- |
| `intro` | The banner, with its own `appearance` (IntroAppearance) |
| `featured` | Hero / top stories, from the Article Data Fetcher |
| `articles` | An article list, from the Article Data Fetcher |
| `featuredEvents` | Event cards |
| `sportsGrid` | Sport tiles |
| `upcomingEditions` | Edition cards |
| `block` | A reusable Global Block |
| `adSlot` | An ad placement |

Every section carries `id`, `type` and `enabled`, plus the fields its type
defines. Everything SS-DEV-03 added is **optional**, and every absent field
means "whatever this section already did", so a document saved before any of
this existed renders byte-identically today. That property is asserted, not
assumed: each batch's suite compares rendered markup byte for byte against an
unconfigured baseline.

---

## 2. Configuration groups

One authoritative field per capability, never two names for the same thing.

| Group | Added in | Holds | Not accepted by |
| --- | --- | --- | --- |
| `container` | 03B, 03D | Width, alignment, spacing, padding, border, radius, shadow, `background` | `adSlot`; `intro` takes only `spaceAbove` / `spaceBelow` |
| `header` | 03C | Heading layout, size, font, alignment, eyebrow, divider, text and accent roles, description, view-all, sidebar heading, archive link | `intro`, `block`, `adSlot` |
| `cards` | 03D | Card variant, image shape, and which metadata each card shows | `intro`, `block`, `adSlot` |
| `grid` | 03D | Desktop column count and gap | `intro`, `block`, `adSlot` |
| `mobile` | 03D | Phone overrides: columns, gap, padding, spacing, alignment, image crop, hidden | `adSlot`; narrowed for `intro` and `block` |
| `selection` | 03E | Which events, sports or editions the section shows | Everything but the three entity types |

`intro.appearance` (IntroAppearance) is separate and older: it describes the
banner's **interior**, which is why the shared box is called `container` and not
`appearance`. The two never overlap, and nothing in 03B–03F reads or writes
IntroAppearance.

### Applicability is one table

`src/lib/siteExperience/applicability.ts` is the single source for "may this
section type carry this field?". The validator, the preset system and all four
CMS editor panels import it. Before 03F there were four copies of parts of that
table; keeping them in step was the risk, so they were merged.

A section's **item layout** narrows it further (`layoutRejects`), matching
`checkGridLayout`:

- `grid` — everything the type accepts.
- `lead-grid` — no `grid.columns`, no `cards.variant` (one lead card plus peers).
- `list` — no grid at all, and no image fields.

### How values reach the page

Enumerated values become `data-*` attributes matched by CSS-Module rules;
numeric values become typed CSS custom properties, clamped by the validator.
**No class name, length, colour or style string is ever composed from stored
configuration**, and mobile overrides are CSS media queries, never a different
server response — so the layout cache stays correct.

---

## 3. Content selection (03E)

Featured Events, Sports Grid and Upcoming Editions each take one `selection`
object, shaped by the section's type.

**Resolution order, identical for all three:**

1. **Public eligibility**, in SQL. Hidden sports, hidden events, events of a
   hidden sport, past editions and editions of a hidden event can never appear.
2. **Explicit exclusions** — absolute, and they outrank a manual pick.
3. **Manual picks**, in the editor's order.
4. **Automatic fill**, for `auto` and `mixed`. Under `manual` the pool is only
   used to *replace* a lost pick, and only when the fallback allows it.
5. **The limit** — the section's existing item count (Featured Events,
   Upcoming Editions) or the optional `limit` (Sports Grid, unlimited by default).

Ordering is deterministic, every query ending on a tie-break by `id`. A chosen
item is never also used as automatic fill, so a section never repeats an entity.

**Fallback** (`backfill` default, `leave_gap`, `hide_section`) governs
*replacement only*. The automatic filling `mixed` performs is by design and is
never suppressed by it.

**Date semantics (Upcoming Editions).** `withinDays`, `fromDate` and `toDate`
bound the **start** date and are inclusive. An edition with no start date is
inside no window, so it is excluded while a window is set and otherwise keeps
its long-standing place, last.

Sports are selected and excluded by **slug**; events and editions by **id**.

---

## 4. Appearance presets (03F)

Six presets: **Default / Original**, **Editorial Clean**, **Premium Panel**,
**Accent Section**, **Dark Feature**, **Compact News**.

**A preset is an editor action, not stored configuration.** Applying one writes
concrete values into `container`, `header`, `cards`, `grid` and `mobile`, and
stores nothing of its own. This is the whole design:

- One authoritative source per capability. A stored `preset` field beside the
  groups it sets would be a second source, and the first individual override
  would make the two disagree.
- Overrides need no machinery: after a preset is applied the section is an
  ordinary configured section, and every control below still edits it.
- No migration, no validator change, no renderer change.
- A document nobody applied a preset to carries no new key.

`appliedPreset()` reads the groups back and reports which preset they match, so
the CMS shows what is applied without storing it. Change one control and the
badge becomes **Custom**; nothing is locked or reverted.

**What a preset never touches:** headings, eyebrows, descriptions, view-all
links, sidebar headings, archive links, item counts, layouts, article sources,
entity selections, block references, or IntroAppearance. Editorial copy stored
*inside* the `header` group survives a preset rewriting that group.

**Per-section applicability.** A preset's values are narrowed to what the
section's type and layout accept, and a preset whose whole effect is narrowed
away is not offered. So an ad placement gets none; an intro banner gets only the
ones that set spacing; a global block gets only box and mobile overrides.

**Reset.** "Default / Original", and the "Reset appearance to default" button,
both remove every appearance group and restore the original rendering exactly.
Content selection and the Data Fetcher are untouched by either.

---

## 5. Unified visual preview (03F)

Admin → Site Experience → Homepage shows an **Appearance preview** at the top of
the section list.

- It renders the editor's **unsaved** document through the same components the
  public page uses — `HomepageSection`, and therefore `SectionShell`,
  `SectionHeader`, `ItemGrid`, `ArticleCard`, `EventCard`, `SportTile`,
  `UpcomingEditionCard` and `IntroBanner`. There is no second rendering engine.
- The API returns **resolved content only** (`HomepagePreview.content`) plus the
  usable media it references. No executable HTML is returned, and the
  configuration comes from the editor's own state, so there is one source for it.
- It runs **inside an iframe**. The responsive overrides are media queries,
  which answer to a viewport and not to a container, so each preview width is a
  real viewport: Desktop 1280px, Tablet 834px, Mobile 390px. The app's own
  stylesheets are cloned in; there is no second copy of any style.
- Light and dark, surfaces, gradients, background images and overlays,
  typography, cards, columns, spacing, responsive overrides and empty states all
  render as they would publicly.
- **Requests are bounded.** Content is fetched on demand, never per keystroke.
  Appearance edits — and heading, link and empty-message copy — re-render
  locally with no request, because only the *content identity*
  (`src/lib/siteExperience/previewIdentity.ts`) decides staleness.
- It is authenticated and read-only: one POST to the existing resolve endpoint,
  which writes nothing and can neither publish nor schedule.

### Known preview limitations

- **Ad placements are not rendered.** `AdSlot` is a server component and depends
  on the visitor's consent and the live slot configuration. The preview shows a
  labelled placeholder.
- **A newly chosen image needs a refresh.** Until the next resolve the preview
  renders the section *without* that image and says so, rather than guessing.
- Links inside the preview are real links; the frame is for looking at, not for
  navigating.
- The preview resolves the editor's **draft** context for the other areas
  (navigation, footer, announcements, blocks), as the staff preview of the
  public site does.

---

## 6. CMS usage notes

**Spacing.** The gap between two sections is the **larger** of the upper
section's "space below" and the lower one's "space above" — the two never add
up (adjacent vertical margins collapse). Setting one side to "None" therefore
does not close a gap on its own; the other side still applies its own value or
the default page spacing. To close a gap, set "None" on **both** sides of it.
Each control replaces the default page spacing on its own edge and nothing else.

**Reset buttons, from narrow to wide:**

| Button | Clears |
| --- | --- |
| Reset background and surface / cards and items / grid / responsive | That one group |
| Reset section header | The header styling, keeping its copy |
| Reset appearance | Every container field |
| **Reset appearance to default** (preset panel) | Every appearance group |
| Reset content selection | The whole `selection` object |

**Draft, published and scheduled stay isolated.** Every new group follows the
same rule as the rest of the document: a draft never reaches visitors, a future
scheduled document never reaches visitors, and a due scheduled document never
overwrites the editor's draft.

**Media protection.** A background image referenced by the draft, the published
document *or* the scheduled document is reported as in use and cannot be
deleted. Missing and copyright-restricted images are rejected server-side on
save and on schedule, not only by the CMS picker. An image that becomes
unusable later does not break the page: the section falls back to its surface.

---

## 7. Caching

`layoutIdentity(consumer, config, now)` hashes the **whole** homepage document,
so every field added by 03B–03F participates automatically — appearance,
selection and presets all produce a distinct cache identity, and applying then
resetting a preset returns the identity to its original value. Two further
inputs:

- A **relative window** (`publishedWithinDays`, `withinDays`) adds a 60-second
  volatile bucket.
- An **`upcomingEditions` section** adds a `#YYYY-MM-DD` suffix, because
  upcoming-edition eligibility is measured against today's UTC date and an entry
  must not outlive the day it was built for.

Content changes invalidate through the existing public cache, as before.

---

## 8. Verification

| Suite | Covers |
| --- | --- |
| `test:section-appearance` / `-browser` | 03B container |
| `test:section-header` / `-browser` | 03C header and typography |
| `test:section-design` / `-browser` | 03D background, cards, grid, responsive, media integrity |
| `test:section-content` / `-browser` | 03E selection, eligibility, dates, empty sports, cache |
| `test:section-presets` / `-browser` | 03F presets, preview identity, final integration |

Browser suites need `npm run build` first and a local development database.
Each restores the site documents and removes its own fixtures, and reports
`residue=0`.

---

## 9. Known limitations carried forward

- `most_read` sorting and tag / athlete / team / organization filters need
  database migrations and are out of scope.
- No publish-time blocker for chosen events or editions that later stop
  qualifying: the resolver skips them and the CMS marks them "no longer
  available". A blocker would make a document progressively unpublishable as
  editions naturally become past.
- Sports are selected by slug, so a slug rename needs the selection re-picking.
- The premium homepage **visual redesign** is deliberately not part of
  SS-DEV-03; these controls are what a redesign would be built from.
- Full Page Builder behaviour (arbitrary blocks, free-form styling) remains out
  of scope by design. This is a structured news CMS: only the enumerated section
  types, sources, layouts and link kinds exist.
