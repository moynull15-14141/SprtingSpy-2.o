# SS-DEV-04X-P02 — Advanced CMS & Design Management
## Completion Report

**Verdict: PASS WITH LIMITATIONS**

| | |
|---|---|
| Mission | SS-DEV-04X Phase 02 of the approved three-phase roadmap |
| Starting HEAD | `e823d19` |
| Final HEAD | `abf256b1aeb1cbb5456c5b3d353ce75586e0ab12` (this report's own commit; `da87070` was the tip while it was being written) |
| Production baseline | `011af95c7d3b42979c8c712872a6fa203cd72857` (untouched) |
| Database touched | local development only; production never opened |
| Published, scheduled or deployed | nothing |
| Change size | 57 files, +8024 / −3803 |

Phase 02 is complete and verified locally. It is **not** deployed. Every
production draft, published version and schedule is exactly as it was.

---

## 1. Implemented capability inventory

### §2 Responsive design engine
An independent **tablet** breakpoint joins the existing phone one, with the
same shape and the same validator. Seventeen controls can now be overridden
per breakpoint on a content section: `columns`, `gap`, `padding`,
`spaceAbove`, `spaceBelow`, `align`, `focalX`, `focalY`, `hidden`, `width`,
`cardPadding`, `cardGap`, `titleSize`, `bodySize`, `lineHeight`,
`metaLayout`, `metaAlign`. A global block placement carries eight of them, an
advertisement frame three. Desktop remains the base; a tablet override never
reaches the phone and a phone override never reaches the tablet (§5 below
states the contract and the suite proves it at every preset width).

### §3 Unified visual preview
Eight viewport presets — **320, 360, 390, 430, 768, 834, 1024, 1280** — plus a
validated custom width between 280 and 2560, with an out-of-range value
refused, explained in an alert and the last valid width left standing. The
frame reports its width, preset, device class and scale. Light and dark both
switch inside the frame. A **hidden-section mode** resolves the page as if
every section were enabled and labels each section the stored document hides,
without touching what gets saved. Advertisements render as a placeholder and
are never loaded. The draft **header and footer** can be shown around the
page. A state row says, in words, whether what is on screen is unsaved, a
saved draft, or the published page, which published version it is, and
whether a schedule is pending. Global blocks have a preview of their own, in
both presentations, at three widths and both themes.

### §4 Design reuse, duplication and custom presets
Duplicate a section (new unique id, everything else carried); copy an
appearance; paste it, including **across section types**, with anything the
target cannot carry dropped and reported rather than silently stored. Save,
rename, update and delete **custom presets**, applied with a change summary
written before anything moves. Every control that is set shows as a chip with
a one-click reset; each group resets on its own; the whole appearance resets
behind a confirmation. Content, section ids, article and entity selections,
CTA destinations, filters and publishing state are structurally outside the
appearance object and cannot be copied by any of it.

### §5 / §6 Header, navigation and footer appearance
See §7 of this report.

### §7 Global blocks and component appearance
See §7 of this report.

### §8 CMS editing experience
A section outline with a live count, free-text **search**, collapse-all,
per-row jump-to, and a status badge (**Live / Scheduled / Expired /
Disabled**) computed from one shared rule. Destructive removals — sections,
blocks, announcements, navigation links — ask first. A validation failure is
reported as `Homepage → Section 3 → Cards → surface: …` with the raw path
kept behind a “Technical detail” disclosure. The search-icon control now
appears only on a link that is actually a search link.

### §9 Contrast and visual reliability
Contrast is judged against what is **actually painted**: a translucent
surface is composited over the backdrop before it is measured, and a
supported gradient wash is judged at both ends with the worse end reported.
A custom gradient, an unrecognised wash, an image backdrop or an impossible
alpha all return **unknown** — never PASS. Automatic readable foreground
selection is unchanged, and an explicit override still gets a live verdict.
Per-card image **focal point** controls (`focalX`, `focalY`) are offered only
where a card actually renders an image.

### §1 Phase 01 completion
The third heading alignment (**right**) the register asked for and Phase 01
did not ship.

---

## 2. Corrected G01–G30 resolution register

The Phase 01 completion report reassigned several finding IDs and counted 21
findings resolved. The identities below are the original ones from
`SS-DEV-04X.02-TECHNICAL-GAP-REGISTER.md` and its C1–C22 correction index.
Measured against those identities, **Phase 01 genuinely resolved 11**;
Phase 02 brings the total to **26 resolved, 4 partially resolved**.

| ID | Finding | Severity | Status | Where |
|---|---|---|---|---|
| G01 | Dark Feature heading contrast | P0 | Resolved | P01 |
| G02 | Pale card descriptions | P0 | Resolved | P01 |
| G03 | No inverted heading colour | P2 | Resolved | P01 |
| G04 | Card surface and text controls insufficient | P2/P3 | Resolved | P01 |
| G05 | Mobile two-column venue/location overlap | P1 | Resolved | P01 |
| G06 | Metadata cannot wrap or stack | P3 | Resolved | P01 + §2 |
| G07 | Preview missing 320px and 430px | P2 | Resolved | §3 |
| G08 | Preview gaps: ads, hidden sections, chrome | P2/P3 | Resolved | §3 |
| G09a | Section surface and background controls | P2 | Resolved | P01 |
| G09b | Custom colour, gradient, opacity, border colour | — | **Rejected by the register; implemented under the P01 directive** | P01 |
| G10 | Spacing and typography too coarse | P3 | Resolved | P01 + §2 |
| G11 | Heading alignment limited to left and centre | P3 | Resolved | **§1 (this phase)** |
| G12 | Image presentation inconsistent | P2 | Resolved | P01 (aspect) + §9 (focal) |
| G13 | Intro banner control gaps | P3 | **Partially resolved** | P01 + §2 |
| G14 | No tablet overrides | P2 | Resolved | §2 |
| G15 | Grid controls limited | P3 | **Partially resolved** | §2 |
| G16 | No duplication or appearance reuse | P1 | Resolved | §4 |
| G17 | Preset and override inheritance opaque | P2 | Resolved | §4 + §8 |
| G18 | Ad placement has no appearance controls | P2 | Resolved | §2 + §7 |
| G19 | Global Block appearance missing | P3 | Resolved | §7 |
| G20 | Header appearance hard-coded | P3 | Resolved | §5 |
| G21 | Footer appearance hard-coded | P3 | Resolved | §6 |
| G22 | Explore tiles least controllable | P3 | Resolved | P01 |
| G23 | Championship timeline presentation | P3 | **Partially resolved** | P01 + §2 |
| G24 | Duplicate image-shape options | P2 | Resolved | P01 |
| G25 | Validation exposes the internal path | P3 | Resolved | §8 |
| G26 | Search-icon checkbox on every header link | P3 | Resolved | §8 |
| G27 | Expired global block status contradictory | P3 | Resolved | §8 |
| G28 | Editor navigation slow at 12 sections | P3 | Resolved | §8 |
| G29 | Light/dark accuracy beyond Featured | P2 | Resolved | P01, re-verified |
| G30 | No change history, visual diff or bulk edit | P3 | **Partially resolved** | §4 |

**Note on G09b.** The register rejected it; the Phase 01 directive required
it; Phase 01 built it. The Phase 01 report recorded it as *rejected*, which
is wrong — the capability is in the product. It is recorded here as built
under directive, overriding the register.

**Shared controls are not appearance reuse.** Where a control reaches several
section types through the one applicability table, that is one capability
offered in several places, counted once.

---

## 3. Phase 01 remaining corrections

| Correction | Action |
|---|---|
| C2 — right heading alignment (G11) | **Implemented** in this phase: vocabulary, validator, editor option and stylesheet, with the eyebrow and description carried along; proved not to overflow its container at 390px and 1280px. |
| Phase 01 report's G-ID reassignment | Corrected in §2 above. The Phase 01 report itself is left as written, as the record of what was claimed. |
| Phase 01 report's resolution count (21) | Corrected to 11 at the end of Phase 01. |
| G09b recorded as rejected | Corrected above. |

Two defects found while verifying this phase were fixed here (`c869b1c`):

- The homepage ivory tint is painted by two global rules that outranked the
  masthead's own stylesheet, so a **configured header surface reached the
  page as an attribute and then lost the cascade — on the homepage only**.
  Those rules now stand aside for a masthead or announcement bar carrying a
  surface of its own. With nothing configured the page is unchanged.
- The hidden-section preview resolves the page with every section enabled, so
  the note marking a section as hidden read a flag that mode had just set to
  true and **never rendered**. The ids come from the stored document now.

---

## 4. CMS control applicability matrix

Counts are the live output of `src/lib/siteExperience/applicability.ts` — the
single source for “may this section type carry this field?”.

| Section type | Container | Heading | Cards | Grid | Tablet | Phone |
|---|---|---|---|---|---|---|
| intro | 2 | 0 | 0 | 0 | 6 | 6 |
| featured | 12 | 19 | 28 | 2 | 17 | 17 |
| articles | 12 | 22 | 28 | 2 | 17 | 17 |
| featuredEvents | 12 | 21 | 23 | 2 | 17 | 17 |
| sportsGrid | 12 | 21 | 19 | 2 | 17 | 17 |
| upcomingEditions | 12 | 21 | 19 | 2 | 17 | 17 |
| editionTimeline | 12 | 21 | 23 | 2 | 17 | 17 |
| block (placement) | 12 | 0 | 0 | 0 | 8 | 8 |
| adSlot | 11 | 0 | 0 | 0 | 3 | 3 |

An advertisement placement is dressed as a **frame** — background, width,
alignment, spacing, padding, border, radius, shadow — and is offered no card,
grid or heading control, and no text measure, because it has no text of its
own. Its responsive group is spacing and visibility only. **No appearance
control changes advertisement delivery, provider configuration or tracking:
the frame wraps the slot, and the slot is untouched.**

A control that would have no effect is not offered: an intro banner gets no
card controls, a sport tile no crop focal point, a block placement no grid.

---

## 5. Responsive inheritance contract

```
desktop  = base
tablet   = base + section.tablet     (640px … 1023px)
phone    = base + section.mobile     (… 639px)
```

- **Desktop is the base.** There is no desktop override object; the section's
  own fields are the desktop values.
- **Tablet and phone are siblings, not a chain.** `tablet` is read only in the
  tablet media query and `mobile` only in the phone one, so a tablet change
  cannot reach the phone and a phone change cannot reach the tablet.
- **An absent override inherits.** A field the breakpoint does not set keeps
  the base value, and with no override object at all the section renders with
  the automatic responsive behaviour it always had.
- **Header and footer** carry their own `mobile` group on the same terms,
  against the header's own 768px breakpoint.
- **Block appearance precedence** is: placement override → block's own
  appearance → default. Per control, not per group: a control the placement
  leaves unset keeps the block's value, and a control only the placement sets
  is applied. Proved in the suite in all three directions.
- Every override is an enumerated value or a bounded integer; none composes a
  class name, and none reaches the page as raw CSS.

---

## 6. Custom preset storage architecture

**No schema change and no migration.** Custom presets live in the existing
`SiteExperience` table as one row with `area = 'presets'`, validated by the
same validator family as every other site document.

```
GET  /api/site-experience/custom-presets   → { items: [...] }   staff only
PUT  /api/site-experience/custom-presets   ← { items: [...] }   staff only
```

- `server/customPresets.ts` reads the row, returning an empty list if it is
  missing or no longer valid, and writes it back after validating and
  stamping `updatedBy` and `updatedAt` on the server. The client never
  supplies either.
- Both routes sit behind the **existing `staff` guard** (Admin, Editor),
  registered before the `/:area/...` routes. An unauthenticated request is
  refused; a signed-in Editor can read and write. Verified both ways.
- Presets are **not** in browser local storage and are available to every
  authorized editor. The appearance *clipboard* — a deliberate single-editor,
  single-session scratch — is the only thing in `sessionStorage`.
- Maximum `MAX_CUSTOM_PRESETS` entries, each `{ id, name, appearance }`.
- **Rollback:** delete the `area = 'presets'` row. Nothing else refers to it.

---

## 7. Header, footer and global block capabilities

### Header and navigation (§5)
Masthead surface role (surface / subtle / accent / inverse) and validated
custom colour; custom ink, accent and border colours; masthead height and
padding; brand size; navigation size, spacing, weight and case; active and
hover treatments; divider style; dropdown panel surface and ink; announcement
bar surface and text; and a phone override group of its own. The **Signature
Editorial masthead remains the default** — an unconfigured document emits no
header attribute at all — and resetting restores it. Keyboard access, links,
search, account controls, theme switching, the sports dropdown and the mobile
menu all survive a full appearance, verified in the browser. The masthead
height a document asks for is the height the page reserves, per breakpoint,
with no JavaScript. There is no free-form header builder.

### Footer (§6)
Surface role and validated custom colours; column count and gap; heading and
link typography; brand and tagline sizing; divider and padding; social icon
size and style; and a phone override group. **All existing content, privacy
controls, legal links and social visibility settings are untouched**, and the
production footer configuration was not changed.

### Global blocks (§7)
Reusable appearance on the block itself — surface role, custom surface, text,
accent and border colours, title and body typography, alignment and measure,
padding, border, radius, shadow, CTA style and size, and a phone group —
carried by **both** presentations wherever the block is placed, plus a
placement-level override with the precedence stated in §5. The four listed
section types (Explore by Sport, Championship Timeline, Upcoming Editions,
Featured Events) carry the full container, heading, card and responsive
groups per the matrix in §4. Advertisement placement containers are dressed
as frames only.

---

## 8. Before / after visual evidence

`npm run capture:cms-advanced` writes 18 screenshots to
`verification/ss-dev-04x-p02/` (the `verification/` folder is git-ignored, as
it has been since before this phase, so the images live on disk beside the
repository rather than in it):

| File | Shows |
|---|---|
| `before-{390,834,1280}-{light,dark}.png` | the page with no Phase 02 configuration at all |
| `after-{390,834,1280}-{light,dark}.png` | the same page with a configured masthead, footer, global block and per-breakpoint section overrides |
| `responsive-{390,834,1280}.png` | the one section whose tablet and phone overrides differ, at the three widths |
| `heading-{left,center,right}.png` | the three heading alignments, the third completed in this phase |

---

## 9. Test and build results

| Suite | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run build` | ✓ compiled successfully |
| **`test:cms-advanced-browser`** (new, Phase 02) | **71 PASS, 0 FAIL** |
| `test:design-engine` | 346 PASS, 0 FAIL |
| `test:design-engine-browser` | 57 PASS, 0 FAIL (×3 consecutive runs) |
| `test:site-experience` | 38 PASS, 0 FAIL |
| `test:section-appearance` / `-browser` | ALL PASS / 31 PASS, 0 FAIL |
| `test:section-header` / `-browser` | ALL PASS / 48 PASS, 0 FAIL |
| `test:section-design` / `-browser` | ALL PASS / 107 PASS, 0 FAIL |
| `test:section-content` / `-browser` | ALL PASS / 86 PASS, 0 FAIL |
| `test:section-presets` / `-browser` | ALL PASS / 78 PASS, 0 FAIL |
| `test:global-events` / `-browser` | ALL PASS / 199 PASS, 0 FAIL |
| `test:edition-timeline` / `-browser` | ALL PASS / 158 PASS, 0 FAIL |
| `test:layout-cache` | ALL PASS |
| `test:sport-hero-browser` | 3 PASS |
| `test:disciplines-browser` | 7 PASS |
| `test:nav-groups-browser` | 5 PASS |

Every browser suite reported `residue=0` and its documents restored.

**What the new suite proves**, against a real server and a real local
database: legacy documents emit no new attributes; header, footer and block
appearance reach the page and are actually painted; placement precedence in
all three directions; navigation keeps its links, search, account control,
theme switch, keyboard dropdown and mobile menu, and a phone override moves
the phone only; the outline, search, status, duplication with a unique id,
appearance copy and paste, server-side preset persistence and the reset
controls; every one of the eight preview presets, a valid custom width, an
out-of-range one refused, the ad placeholder, the hidden-section mode and its
label, and the header and footer drafts; presets refused to an anonymous
request and allowed to a signed-in Editor; the right alignment inside its
container at two widths; **and that the resolved content and every publishing
state are byte-identical before and after every appearance change.**

**One honest correction to an older test.** The design engine's “nothing
outside the homepage changed” check compared two renders of the same page as
raw text, and failed about one run in three on differences that are not
visual — the nonce, React's boundary ids, the flight payload's row labels and
row order, and the order the head's elements are emitted. It now compares the
body markup plus the head's elements as a sorted set, and passed three
consecutive runs. This was a flaky assertion, not a product defect.

---

## 10. Configuration compatibility and rollback

- **Every field added in this phase is optional.** A document saved before
  Phase 02 validates unchanged and renders byte-identically — asserted in the
  logic suite and measured in the browser for the header, the footer and the
  global block.
- **No class name is composed from stored configuration.** Enumerated values
  become `data-*` attributes matched by stylesheet rules; numbers become
  bounded custom properties. There is no raw-CSS path.
- **No migration.** The only new storage is one row in a table that already
  exists.
- **Draft, published and scheduled versions stay isolated**; publishing
  permissions are unchanged; content eligibility, ordering, deduplication,
  links and SEO are untouched.
- **Rollback procedure:**
  1. `git revert` the Phase 02 commits listed in §12, or deploy
     `011af95c7d3b42979c8c712872a6fa203cd72857`.
  2. Delete the `SiteExperience` row with `area = 'presets'` if custom presets
     were used.
  3. ~~Existing documents need no edit: the reverted code ignores the optional
     keys it no longer knows, and the validator drops them on the next save.
     No document is made invalid by the rollback.~~

     **CORRECTED IN SS-DEV-04X-P03 — this was wrong.** Measured against the
     baseline's own validator, an older build **rejects** a document carrying
     a field it does not know, and `effectiveDocuments` answers an invalid
     stored document by serving the built-in **defaults for that whole area**.
     Rolling the code back with new fields still stored therefore replaces the
     live homepage, header, footer or blocks with the default — it does not
     ignore the new keys. A rollback needs a data step: restore the pre-release
     backup, or run `npm run site:rollback -- strip --baseline <ref>`. See
     `SS-DEV-04X-P03-RELEASE-READINESS-REPORT.md` §2 and §8 for the verified
     procedure.

---

## 11. Performance impact

- **No new dependency**, and none upgraded.
- **No new client-side JavaScript on the public page.** The header was
  already a client component; the footer and the global block remain server
  components. All new dress is server-rendered attributes plus CSS-Module
  rules — the appearance helpers (`headerAppearance.ts`, `appearance.ts`) are
  pure functions with no runtime cost beyond building an attribute object.
- **No extra request, query or round trip on the public page.** Appearance
  travels inside documents the page already loads. Custom presets are fetched
  once per CMS editor session, by staff only, and never by a visitor.
- **No change to caching.** `layout-cache` passes unchanged.
- The cost is stylesheet bytes: the production CSS chunks total ≈ 200 KB
  across the two public chunks, the growth being static rules that compress
  well and are shared by every page.
- The CMS grew: new editor panels and the preview frame are admin-only code,
  behind `details` elements that do not render until opened, and the preview
  still costs no resolve request and no frame until it is opened.

---

## 12. Commits and final HEAD

| Commit | Scope |
|---|---|
| `4fc4101` | §2 — an independent tablet breakpoint for the design engine |
| `0ea0577` | §4 — design reuse, duplication and custom design presets |
| `14283d1` | §3 — preview at every viewport, hidden sections and chrome |
| `2ac9e95` | §5/§6 — configurable header, navigation and footer |
| `8413b9c` | §7 — global block dress with clear precedence |
| `634f2f6` | §8 — a navigable homepage editor with unambiguous state |
| `c053dfc` | §9 — contrast against what is painted, and card crop |
| `c869b1c` | §1/§11 — two defects found in verification |
| `8aaf1d0` | §1 — the third heading alignment (G11 / C2) |
| `da87070` | §11 — the Phase 02 verification suite and evidence capture |
| `abf256b` | §12 — this report |

**Final HEAD: `abf256b1aeb1cbb5456c5b3d353ce75586e0ab12`** — local only.
Nothing pushed, nothing deployed.

*(Corrected in SS-DEV-04X-P03. The §12 table was written while `da87070` was
the tip; committing this report advanced it to `abf256b`, which is the real
final commit of Phase 02.)*

---

## 13. Remaining limitations and justified deferrals

| Item | Why it is not in this phase |
|---|---|
| **G15** — split row/column gap, equal-height cards | The grid group deliberately exposes one `gap`. Splitting it changes a stored field's meaning for every existing section, which is a migration-shaped change the directive asked to avoid; equal-height cards alter layout behaviour rather than appearance. Both belong with a grid revision, not a dress phase. |
| **G23** — Championship Timeline month-track styling | The timeline's cards and container are fully controllable. The month track is structural chrome whose styling is entangled with its scroll and month-navigation behaviour; dressing it safely needs that behaviour revisited first. |
| **G30** — change history and visual diff | Copy, paste, presets and the change summary are delivered. History and a visual diff need version storage beyond the existing draft/published/scheduled triple — a storage design decision of its own, and explicitly more than appearance management. |
| **G13** — intro banner | The intro banner carries its own media-led appearance model from SS-DEV-04B; this phase gave it the responsive group but did not rebuild its control set. Marked partially resolved rather than resolved. |
| Live advertisement preview | By design: the preview renders a placeholder and never loads an advertisement, so the console cannot generate impressions. |
| Visual evidence not in git | `verification/` has been git-ignored since before this phase; the 18 screenshots are on disk. |

Nothing approved for Phase 02 was silently deferred, and no further
development phase is proposed here.

---

## Verdict

**PASS WITH LIMITATIONS.** Every section of the Phase 02 directive is
implemented and verified locally; four register findings (G13, G15, G23, G30)
remain partially resolved for the stated reasons.

**STOP for Phase 02 acceptance before production deployment.**
