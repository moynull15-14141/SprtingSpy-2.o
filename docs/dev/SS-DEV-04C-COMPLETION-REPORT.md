# SS-DEV-04C — Editorial Layout & Article Presentation (Phase 03 of 07)

**Completion report, final.** Status: see §11.
Prepared for the project owner, as the reviewer of this phase.

This revision folds in the two corrections required at conditional acceptance
(**COR-04C-01** and **COR-04C-02**), the revised deduplication recommendation,
the lifecycle verification of the new control through the CMS, and the
closeout. Changes from the first submission are marked ⟡.

---

## 1. Verified baseline

| Item | Value |
| --- | --- |
| Approved local baseline | `6f896e99acd59eaca9970bfbb8040a7d89d875f8` — *feat(site): introduce signature editorial masthead and design foundation* |
| Branch | `main`, 1 commit ahead of `origin/main`, not pushed |
| Working tree at the start | the eight SS-DEV-04B application files committed; only untracked documentation present |
| Database used for every check | `sportingspy` at `::1` (this machine), reached only through `.env.local-dev` |
| Production database | **never contacted.** Every harness refuses a `DATABASE_URL` that is not loopback, and the project `.env` was not used at any point |
| Node / Next / Tailwind | 22.16.0 / 16.3.8 / v4 |

No migration was created or run. No dependency was added, removed or upgraded.

---

## 2. Implementation summary

The phase is a presentation change, exactly as the directive frames it. It adds
**one** optional CMS control — `cards.presentation` — and no new layout, entity,
taxonomy, resolver, card system or data-fetching pipeline.

```
cards.presentation : 'classic' | 'editorial'      (absent ⇒ classic)
```

`classic` is the boxed card the site has always rendered. `editorial` is the
Signature Editorial treatment from the approved Design Specification. Because
the field is optional and absent means classic, a homepage document saved before
this phase renders byte-identically, and every `ArticleCard` on every
non-homepage route is untouched — this is asserted, not assumed (§7).

### A. Featured Editorial — In Focus

Rendered by the existing `featured` section on its existing `lead-grid` layout.
In the editorial presentation the lead becomes an asymmetric composition: a wide
photographic plate beside a text column set in the serif face at 2.125rem, with
the category as a true accent eyebrow, the excerpt in the soft ink tone, and the
byline row seated on a hairline that aligns with the foot of the photograph. The
three supporting articles drop to the standard card at a subordinate size
(1.1875rem desktop), so the hierarchy is unmistakable. The section label and the
archive call to action remain the existing `featured` header controls.

### B. Latest Articles

Rendered by the existing `articles` section on its existing `grid` layout. The
card loses its box, shadow and inner padding; the image proportion is the
existing `cards.aspect` control (4:3 by default, consistent across the row); the
headline keeps the serif hierarchy; metadata and excerpt stay on the existing
visibility toggles; column count and gap stay on the existing grid and
responsive controls. Surfaces come from the SS-DEV-04B semantic tokens, so the
grid sits correctly on the homepage's Ivory paper in light and dark.

### C. Sport-specific editorial sections

Rendered by the existing `articles` section on its existing `lead-grid` layout,
with the sport supplied by the **Data Fetcher** (`auto.kind: 'sport'`) or by the
`filters.sports` / `filters.groups` narrowing. **No sport is named anywhere in
the renderer or in the stylesheet** — the renderer cannot tell tennis from golf.
The lead story is prominent; the supporting articles are standard cards; the
sidebar becomes a column held apart by a single hairline rule rather than a
panel, carrying compact supporting links and the configurable hub call to
action. The section heading, description, sidebar heading and archive CTA are
the existing `articles` header controls.

### D. Essential Sports Guides

Rendered by the existing `articles` section on its existing `grid` layout, with
the existing **Article Type** filter (`filters.articleTypes`) or manual
selection choosing the guides. No Guides entity and no new taxonomy were
introduced; "guide" is a query, not a thing. Image-led cards, the same headline
hierarchy, excerpt and metadata on the existing toggles, and the section CTA on
the existing `moreLink`.

### E. Shared editorial presentation

- `ArticleCard` gains the presentation hook for all three variants.
- `HomepageSection` dresses the two containers it owns — the lead-grid sidebar
  and the list wrapper — and only when the section asks for it.
- A deliberate **missing-image treatment**: an article with no picture gets a
  plate in the paper tone with a hairline and its sport set in the display face,
  the same silhouette as a photograph, so a mixed grid keeps its rhythm and
  nothing looks broken or failed-to-load.

⟡ **COR-04C-01 — balanced lead alignment.** The classic lead pins its byline to
the foot of the text column. Against a tall photograph and a two-line excerpt
that reads as a hole. The editorial lead now centres its text column against the
image from the lead breakpoint up: headline, excerpt and byline keep their order,
their sizes and their hierarchy, the image proportion is untouched, and the air
is shared above and below instead of collected in the middle. Below that
breakpoint the column is no longer beside an image, so the rule does not apply.

⟡ **COR-04C-02 — adaptive empty sidebar.** A lead grid with one to three
supporting articles has nothing left for the sidebar's compact rows. Rather than
hold open a quarter of the page, the editorial presentation lets the secondary
grid take the full measure and lays the sidebar's remaining content out as a
strip beneath it. **Nothing is dropped**: the configured archive call to action,
the sidebar heading and the empty-state line keep their markup, their order and
their behaviour; only their arrangement changes. Where three supporting articles
take the full measure they are arranged three-up, so no hole is opened beside an
odd third card. The column count is a property of the content and is written as
an enumerated attribute, so each arrangement is a rule of its own and nothing is
composed at runtime; the lead-grid layout rejects a configured column count, so
no editor setting is overridden.

Both corrections are reached only through the editorial presentation. A classic
card and a classic section emit exactly the class strings they emitted before,
and no non-homepage consumer is touched — measured in §7.5 and §8.1.

Everything else was reused rather than rebuilt (§3).

---

## 3. Existing capabilities reused

| Capability | Reused as-is |
| --- | --- |
| SS-DEV-02 Article Data Fetcher | sources, `sources[]` OR, filters, exclusions, sort, offset, dedupe, fallback, empty state, manual filtering — untouched |
| Manual / automatic / mixed selection | untouched; In Focus uses manual picks, the sport and guides sections use automatic queries |
| `ArticleCard` | the one card component; no second card system |
| `HomepageSection` | the one section renderer; still carries no `'use client'`, so homepage cards stay server-rendered |
| `SectionShell`, `SectionHeader`, `ItemGrid` | containers, headings, eyebrows, dividers, columns and gaps all unchanged |
| `SectionCards` / `SectionGrid` / `SectionMobile` | all existing card, grid and responsive controls honoured |
| Appearance presets and the unified visual preview | unchanged; the preview renders through the same components, so parity is structural |
| `applicability.ts` | the single applicability table; the new field is picked up through `ARTICLE_CARD_FIELDS` and needs no new rule |
| Media Library and `ResponsiveImage` | unchanged; `<picture>`/`srcset` delivery is identical |

No new resolver, no new query path, no duplicated pipeline.

---

## 4. Changed files and the one configuration addition

| File | Change |
| --- | --- |
| `src/lib/siteExperience/types.ts` | `CARD_PRESENTATIONS`; optional `presentation` on `SectionCards`; `'presentation'` added to `ARTICLE_CARD_FIELDS` |
| `src/lib/siteExperience/validate.ts` | narrows `presentation` through the existing `oneOf`, only when present |
| `src/components/editorial/ArticleCard.tsx` | appends the CSS-Module hooks and `data-presentation` / `data-variant` **only** in the editorial presentation |
| `src/components/editorial/ArticleCard.module.css` | **new.** The editorial dress for the lead, standard and compact variants, the missing-image plate, and ⟡ the COR-04C-01 balanced lead column |
| `src/components/site/HomepageSection.tsx` | dresses the lead-grid sidebar and the list wrapper, only when the section asks; ⟡ writes the COR-04C-02 `data-empty-sidebar` / `data-secondary` attributes, editorial only |
| `src/components/site/HomepageSection.module.css` | **new.** The furniture for those two containers, and ⟡ the COR-04C-02 adaptive strip |
| `src/components/admin/site/SectionDesignEditor.tsx` | one `Select`, "Presentation", inside the existing *Cards and items* panel |
| `server/scripts/verify-section-design.ts` | eight new checks for the field; the per-type allow-list loop taught the new enum |

**The only new optional presentation control is `cards.presentation`.** It is an
enumeration, so no class name, colour, length or style string is ever composed
from stored configuration — the stored value selects a class, nothing more.
Scoping is by that explicit variant, not by route, which is what keeps
non-homepage consumers out of it.

---

## 5. Recommended CMS configuration matrix

Temporary local test configurations only. **Final homepage assembly, real
content selection, section ordering and production configuration remain
reserved for SS-DEV-04F.**

| | **A. In Focus** | **B. Latest Articles** | **C. Sport editorial** | **D. Essential Guides** |
| --- | --- | --- | --- | --- |
| Section type | `featured` | `articles` | `articles` | `articles` |
| Layout | `lead-grid` | `grid` | `lead-grid` | `grid` |
| Count | 4 (the type's maximum) | 6–8 | 5–6 | 6 |
| Presentation | `editorial` | `editorial` | `editorial` | `editorial` |
| Card settings | defaults; image shown | `aspect: 4-3`; excerpt on | defaults | `showExcerpt: false` (image-led) |
| Grid settings | n/a (layout-defined) | `columns: 3`, `gap: loose` | n/a (layout-defined) | `columns: 3` |
| Responsive | `mobile.columns: 1` | `mobile.columns: 1` | default stack | default stack |
| Data Fetcher | `mode: manual`, 4 `articleIds` | `mode: auto`, `auto.kind: latest` | `mode: auto`, `auto.kind: sport`, `value: <sportSlug>` | `mode: auto` + `filters.articleTypes: ["How to Watch", "Rules & Format", "Schedule"]` |
| Heading | `label` + header `viewAll` | `eyebrow` + `title` + `moreLink` | `eyebrow` + `title` + `header.description` | `eyebrow` + `title` + `moreLink` |
| Archive / hub CTA | `header.viewAll` | `moreLink` | `header.archiveCta` → the sport hub | `moreLink` |
| Sidebar heading | n/a | n/a | `header.sidebarHeading` | n/a |
| ⟡ Dedupe | `page` (the default) | `page` (the default) | `page` (the default) | `page` (the default) |
| Fallback | `backfill` (the default) — an unavailable pick is replaced | `backfill` | `backfill` | `backfill` |
| Empty state | `hide` (the default) | `hide` | `hide`, or `message` for a desk that must keep its slot | `hide` |

⟡ **Deduplication: start all four areas on `page`, the existing default.** A
story used higher up the page is then not repeated below, which is the right
starting behaviour and leaves stored documents and Data Fetcher defaults
untouched. Whether any area needs an exception — a sport desk that must be
complete in itself, say — is a judgement about real content availability, and is
**deferred to SS-DEV-04F**.

⟡ *Why the local test rig differs:* the development dataset holds ten published
articles across five sports. Under `page` deduplication the first two sections
consume almost all of them and the lower areas cannot be photographed at all.
The local fixture therefore sets `dedupe: 'none'` on the lower sections purely so
each composition can be seen and measured. That is a property of the test rig,
not a recommendation, and it is why the two policies appear side by side here.
Page-level deduplication itself is verified on the two sections that do use the
default (§7.5).

Two other things that matter when this is assembled for real:

- **The sport is configuration.** Point the Data Fetcher at a different sport
  and the same section renders that desk. Nothing in the renderer knows the
  sport's name.
- **Guides are a filter, not a type of thing.** Change `filters.articleTypes`
  and the shelf changes with it.

---

## 6. Visual evidence

Under `docs/dev/SS-DEV-04C-evidence/`:

- `editorial/` — each of the eight fixture sections at **1280 px light and
  dark**, **834 px**, **390 px**, two at **320 px**, plus the full homepage at
  1280 px.
- `classic/` — the same sections and homepage rendered from the **same database
  content** with the presentation absent, for a true like-for-like comparison.
- `consumers/` — `/latest/` and `/tennis/` at 1280 px, the representative
  non-homepage `ArticleCard` consumers, showing the classic card untouched.

⟡ The eight fixture sections are:

| | Section | What it is there to show |
| --- | --- | --- |
| **A** | In Focus | the asymmetric featured composition |
| **B** | Latest Articles | the magazine grid |
| **C** | a sport desk (tennis, by configuration) | a **populated** sidebar |
| **D** | Essential Sports Guides | the Article Type shelf, image-led |
| **E** | an under-supplied desk (golf: one real article plus the no-image fixture) | **short excerpt**, **missing image**, **insufficient content**, and the adaptive sidebar with one supporting article |
| **F** | the list layout | the compact row treatment |
| **G** | an empty desk | an **explicit empty-state message** |
| **H** | a three-up desk | the adaptive sidebar with **three** supporting articles |

⟡ `cms/` holds the console evidence: the *Cards and items* panel with the new
control, the unified visual preview showing editorial cards, and the panel after
the reset.

The complete capture set — every area at every width in both themes, 150 images
in all, plus the saved HTML of every route — is in the session scratchpad at
`C:\Users\T\AppData\Local\Temp\claude\s\659303436523\scratchpad\ss04c\shots\`.

*Capture artefact:* a per-section screenshot scrolls the section to the top of
the viewport, where the sticky masthead overlays its first few rows. The
full-page homepage captures show those headings unobstructed. This is an
artefact of the capture, not of the layout.

---

## 7. Functional and regression results

### 7.1 Build and types

| Check | Result |
| --- | --- |
| `npm run lint` (`tsc --noEmit`) | **pass**, no diagnostics |
| `npm run build` | **pass**, 24 dynamic routes, exit 0 |

The production build was rebuilt **before** every browser and production-mode
check, as the directive requires.

### 7.2 Static suites (local database, loopback-verified)

| Suite | Result |
| --- | --- |
| `test:content-query` | pass, residue 0 |
| `test:content-query-filters` | pass, residue 0 |
| `test:content-query-sorting` | pass, residue 0 |
| `test:content-query-policies` | pass, residue 0 |
| `test:data-fetcher-integration` | pass, residue 0, `homepageRestored=true` |
| `test:layout-cache` | pass, residue 0 |
| `test:section-appearance` | **ALL PASS**, residue 0 |
| `test:section-header` | **ALL PASS**, residue 0 |
| `test:section-design` | **ALL PASS** (164 checks), residue 0 — including the **eight new presentation checks** |
| `test:section-content` | **ALL PASS**, residue 0 |
| `test:section-presets` | **ALL PASS**, residue 0 |
| `test:site-experience` | **38 PASS, 0 FAIL** |

543 passing assertions across the eleven suites, **zero failures**.

The eight new checks in `test:section-design`:

```
PASS  card presentation classic   is accepted on the grid      layout
PASS  card presentation classic   is accepted on the lead-grid layout
PASS  card presentation classic   is accepted on the list      layout
PASS  card presentation editorial is accepted on the grid      layout
PASS  card presentation editorial is accepted on the lead-grid layout
PASS  card presentation editorial is accepted on the list      layout
PASS  an unknown card presentation is rejected
PASS  a section with no cards configuration has no presentation
```

### 7.3 Browser suites (production mode, local database)

Each boots the application in production mode against the local database and
drives a real Chromium. Together they are the unified-visual-preview parity and
legacy-configuration-compatibility evidence, because the preview and the public
page render through the same components and the suites compare rendered markup
byte-for-byte against unconfigured baselines.

| Suite | Checks | Result |
| --- | ---: | --- |
| `test:section-appearance-browser` | 31 | **all pass**, 0 fail |
| `test:section-header-browser` | 48 | **all pass**, 0 fail |
| `test:section-design-browser` | 107 | **all pass**, 0 fail |
| `test:section-content-browser` | 86 | **all pass**, 0 fail |
| `test:section-presets-browser` | 76 | **all pass**, 0 fail |
| **Total** | **348** | **0 failures** |

These counts are identical to the SS-DEV-04B baseline, so nothing was lost or
skipped.

⟡ **Re-run after the two corrections.** The corrections change markup inside the
editorial presentation only, so the suites that compare rendered markup
byte-for-byte were run again, together with the static design suite. The
unrelated suites that had already passed — the Data Fetcher family, the layout
cache, `test:section-header-browser` — were **not** repeated.

| Suite | Checks | Result |
| --- | ---: | --- |
| `test:section-design` | 164 | **all pass**, 0 fail |
| `test:section-appearance-browser` | 31 | **all pass**, 0 fail |
| `test:section-design-browser` | 107 | **all pass**, 0 fail |
| `test:section-content-browser` | 86 | **all pass**, 0 fail |
| `test:section-presets-browser` | 76 | **all pass**, 0 fail |
| **Total** | **464** | **0 failures**, residue 0 |

### 7.4 CMS console

A real Chromium signed into the local console with the documented development
account and opened **Site Experience → Homepage →** an article section **→ Cards
and items**.

| Check | Result |
| --- | --- |
| The console renders; no page errors | **pass** |
| The *Cards and items* panel is offered | **pass** |
| It offers the new **Presentation** control | **pass** |
| Its options are *Default (classic cards)*, *Classic cards*, *Signature Editorial* | **pass** |
| *Card style* stays hidden on the lead-grid layout, exactly as before | **pass** |
| *Image shape, Image, Summary text, Author, Date, Reading time, Sport and event, Article type* are all still offered | **pass** (8 checks) |
| **Total** | **14 pass, 0 fail** |

Screenshot: `SS-DEV-04C-evidence/cms/cms-cards-panel.png`.

⟡ **Full lifecycle through the console.** A second harness drove the field
end to end in a real browser and checked the database and the public page after
each step.

| Step | Check | Result |
| --- | --- | --- |
| start | the stored draft carries no presentation | **pass** |
| **save** | choosing *Signature Editorial* and pressing **Save draft** writes `presentation: "editorial"` into the draft | **pass** |
| **preview** | the unified visual preview (an iframe, so media queries answer to its own width) renders `data-presentation="editorial"` | **pass** |
| **reload** | after a full page reload the control still reads *Signature Editorial* | **pass** |
| **publish** | **Publish Homepage** carries the field into the published document | **pass** |
| **publish** | the public homepage then renders the editorial cards | **pass** |
| **preset** | applying the *Editorial Clean* preset leaves the document valid and the field in a defined state | **pass** (see L6) |
| **preset** | the preview still renders afterwards, and the card panel is reachable | **pass** (2 checks) |
| **reset** | **Reset cards and items** clears the presentation with the rest of the card settings | **pass** |
| **reset** | the control returns to its default | **pass** |
| | no page errors at any point | **pass** |
| **Total** | | **13 pass, 0 fail** |

Screenshots: `cms/lifecycle-preview.png`, `cms/lifecycle-after-reset.png`.
Everything written during this run was rolled back (§9).

### 7.5 Dedicated SS-DEV-04C harness

Run twice over the same database content — once with the presentation set to
`editorial`, once with it absent — in production mode against the local
database.

| | editorial | classic |
| --- | --- | --- |
| Checks | ⟡ **43 pass, 0 fail** | ⟡ **43 pass, 0 fail** |

What it asserts, in both runs:

- The stored homepage document validates; the server never falls back to defaults.
- `/`, `/latest/`, `/sports/`, `/tennis/` and a real article page all return 200.
- The editorial run emits 31 `data-presentation="editorial"` cards; the classic
  run emits **none**.
- `/latest/`, `/sports/`, `/tennis/` and the article page contain **no**
  `data-presentation` at all — the non-homepage consumers are untouched.
- Exactly **one `<h1>`** on the homepage.
- All eight sections render.
- All 31 cards carry a crawlable `href` and `data-content-type="article"`;
  the archive and hub links (`/latest/`, `/tennis/`) are present in the HTML.
- **Deduplication:** In Focus (4 articles) and Latest Articles (6 articles),
  both on the default `page` policy, are disjoint.
- **Ordering:** the first In Focus card is the first manual pick.
- **Insufficient content:** a desk asking for 6 articles with 2 available
  renders 2 — no filler, no broken layout.
- **Missing images:** the no-image fixture renders the deliberate plate, in a
  lead card and again in a standard card.
- ⟡ **COR-04C-02, four checks:** a desk with no sidebar rows carries
  `data-empty-sidebar` in the editorial run and **not** in the classic run; a
  desk that *has* sidebar rows keeps its column; the adapted strip still carries
  its **archive call to action**; the adapted strip still carries its
  **empty-state line**.
- ⟡ **Three supporting articles** take the full measure in three columns in the
  editorial run and keep the classic split otherwise, and the desk renders its
  lead plus exactly three supporting articles.
- ⟡ **Explicit empty state:** a section whose query can match nothing renders its
  configured message and **no** cards, identically in both runs.
- **No horizontal overflow** at 1280 / 834 / 390 / **320** px, in **light and
  dark**, in both runs (`scrollWidth === innerWidth` at every width).

---

## 8. Performance comparison

**Route-level measurements are reported separately from total build asset
sizes.** These are local measurements on a local database. **No claim is made
about production performance or about field Core Web Vitals**; nothing here was
measured in the field.

### 8.1 Route-level HTML, like-for-like

Identical database content, identical build, the presentation the only variable.

| Route | classic | editorial | Δ |
| --- | ---: | ---: | ---: |
| ⟡ `/` (8 sections, 31 cards) | 250,398 B | 269,846 B | **+19,448 B (+7.77 %)** |
| `/latest/` | 86,181 B | 86,181 B | **0** |
| `/sports/` | 79,093 B | 79,093 B | **0** |
| `/tennis/` | 119,333 B | 119,333 B | **0** |
| article page | 111,983 B | 111,983 B | **0** |

The homepage grows by roughly 627 bytes per dressed card: each card gains the
hashed CSS-Module class names and the two data attributes that select its rules.
Every other route is **byte-identical**, which is the scoping claim measured
rather than asserted.

⟡ **Carried forward to SS-DEV-04G.** The editorial homepage HTML increase is
**+7.77 % (+19,448 B) over the classic rendering of the same content**, measured
locally, uncompressed, on a fixture page of eight sections and thirty-one cards.
The increase is entirely attribute and class-name text, which compresses well
and is not a request, a round trip or a script; the real homepage will carry a
different number of sections and cards, so **this figure is a local reference
point for the SS-DEV-04G review, not a production measurement**.

### 8.2 Build asset totals

| Asset group | SS-DEV-04B baseline | SS-DEV-04C | Δ |
| --- | ---: | ---: | ---: |
| CSS chunks (2 files) | 143,763 B | ⟡ 149,686 B | +5,923 B (+4.12 %) |
| JS chunks (26 files) | 1,923,044 B | ⟡ 1,925,237 B | +2,193 B (+0.114 %) |

The CSS growth is the two new modules. The JS growth is the class-name maps
Next emits for them; **no component became a client component**, and
`HomepageSection` still carries no `'use client'`, so homepage article cards are
still server-rendered HTML.

### 8.3 Legacy configuration compatibility, measured

The real stored homepage document — written long before this phase and carrying
no `presentation` field — was rendered under the SS-DEV-04C build and compared
against the SS-DEV-04B capture of the same document.

| | SS-DEV-04B | SS-DEV-04C |
| --- | ---: | ---: |
| `/` HTML | 174,556 B | 174,753 B |
| Element (tag) stream | 1,284 tags | 1,284 tags |
| **Tag-stream differences** | — | **0** |

Normalising only the nonce, the ephemeral port and the two CSS chunk filenames,
the two documents produce an **identical element stream**. The 197-byte delta is
entirely the CSS chunk filenames, which appear in the `<link>` tags and again in
the RSC payload. No element, attribute, class string or text node of the legacy
document changed.

---

## 9. Local database restoration and fixture integrity

The directive's §5 requirements were followed in order.

1. **Loopback confirmed before any write.** Every harness loads
   `.env.local-dev`, calls the project's own `verifyLocalDatabase`, and refuses
   to continue unless the server answers from `::1` / `127.0.0.1`. The project
   `.env`, which points at Aiven, was never read. **The production database was
   never contacted.**
2. **Originals captured first.** Before the first write, all five
   `SiteExperience` areas were snapshotted in full — `draft`, `published`,
   `scheduled`, `scheduledFor`, `version`, `draftUpdatedAt`, `draftUpdatedBy`,
   `publishedAt`, `publishedBy` — to
   `…\scratchpad\ss04c\snapshot-siteexperience.json`. The article table's full
   id-and-status list was captured before the fixture article was created.
3. **Isolated fixtures.** One fixture article, `ss04c-fixture-no-image`, created
   solely to exercise the missing-image treatment. The homepage document was the
   only other thing written, and only ever for `area = 'homepage'`.
   ⟡ The lifecycle run (§7.4) also **published** a homepage document through the
   console, by design — that is the step being verified. Its draft, published
   document, version and publication stamps were all rolled back from the same
   snapshot afterwards.
4. **Restoration verified field by field, not by searching for fixture
   strings.** The restore harness writes the snapshot back and then compares all
   nine columns of **all five areas** against it:

   ```
   RESTORE VERIFIED      (45 field comparisons, 0 mismatches)
   PASS  article table restored (11 rows, expected 11)
   ```

   ⟡ This was run again after the correction passes and again after the console
   lifecycle run, each time with the same result.

   The original draft, published and scheduled states are each confirmed
   individually. `scheduled` was null before and is null after; `version` is
   unchanged at 2.
5. **No shortcuts.** Nothing was reset, and **no draft was synchronised to its
   published document** — the error made during the SS-DEV-04B incident was not
   repeated. Unrelated areas (`announcements`, `blocks`, `footer`,
   `navigation`) were never written at all, and are byte-identical to the
   snapshot.
6. **No interrupted run.** Every mutating harness in this phase ran to
   completion; no reconciliation was needed.
7. **Build currency.** `npm run build` was completed before every
   production-mode and browser check.

### Tracked verification images

`test:site-experience` regenerates ten PNGs under `verification/site-experience/`
as a side effect, as it did in SS-DEV-04B. They were copied to
`docs/dev/SS-DEV-04C-evidence/verification-regenerated/` and the tracked files
restored with `git checkout -- verification`, so the working tree — and the
commit — holds only the intended source changes.

---

## 10. Deviations, blockers and limitations

**Deviations**

- **D1 — one new CMS field.** §2.E permits "the smallest justified optional
  presentation variant" where existing controls cannot express an approved
  requirement. Existing controls can change what a card *shows* and how cards
  are *arranged*, but nothing in the stored vocabulary can say "render this card
  unboxed, image-led and serif". One enumerated field, absent by default, was
  the smallest thing that could. The alternative — restyling `ArticleCard`
  globally — is explicitly forbidden by §7.
- **D2 — one test script changed.** `verify-section-design.ts` enumerates
  `ARTICLE_CARD_FIELDS` to prove per-type allow-lists; a new member of that list
  had to be taught to the loop. Eight positive and negative checks for the field
  were added at the same time.
- **D3 — regenerated verification PNGs.** As in SS-DEV-04B; preserved as
  evidence and restored in the working tree (§9).

**Limitations**

- **L1 — the evidence is from a local fixture configuration, not the real
  homepage.** The directive reserves real content selection and homepage
  assembly for SS-DEV-04F, so the four areas were proved on temporary local
  configurations over the development dataset (9 published articles across five
  sports). The compositions are therefore shown with less content than
  production will supply.
- **L2 — no production or field performance claim.** §8 is local HTML and local
  build output. Nothing here measures production, and no Core Web Vitals claim
  is made.
- **L3 — a per-section screenshot is overlaid at its top edge by the sticky
  masthead** (§6). A capture artefact; the full-page images show the headings.
- ⟡ **L4 and L5 of the first submission are resolved** by COR-04C-01 and
  COR-04C-02 respectively. See `editorial/editorial-E-thin-desktop1280-light.png`
  for the balanced lead and the adapted strip, and
  `editorial/editorial-H-three-desktop1280-light.png` for the three-up case.
- ⟡ **L6 — applying an appearance preset clears the presentation.** A preset
  writes the whole `cards` group, so *Editorial Clean* and the rest replace
  `presentation` along with every other card setting; the editor has to choose
  *Signature Editorial* again afterwards. This is the existing preset contract,
  which already behaves this way for the card style, the image shape and every
  visibility toggle — not a defect introduced here. Verified, not changed:
  teaching presets to carry a presentation is a change to preset semantics and
  belongs to whoever owns that decision.
- ⟡ **L7 — one supporting article beside an adapted sidebar leaves half a row
  empty.** With the sidebar laid out as a strip, a lone supporting card sits in
  the first cell of a two-up grid and the second cell is white space (see
  `editorial/editorial-E-thin-desktop1280-light.png`). Two and three supporting
  articles fill their rows exactly. Stretching a single card across the full
  measure would give it a photograph roughly 900 px tall, which is worse; the
  honest options are a different arrangement for the single-card case or leaving
  the white space, and that is a design decision rather than a correction.

**Blockers:** none.

**Not done, by instruction:** no push, no deployment, no migration,
no dependency change, no production CMS change, no new taxonomy or entity, no
global `ArticleCard` redesign, no Championship Event Timeline, no Iconic Global
Events, no Sports Directory or Footer redesign, no full project audit, no
unrelated refactoring. SS-DEV-04D was not begun.

---

## 11. ⟡ Closeout

| Item | Value |
| --- | --- |
| Commit | **`42a6cd9574194a8fa2ac067e021b07372e2e9dd5`** |
| Message | `feat(homepage): add signature editorial article presentation` |
| Branch | `main`, **2 commits ahead of `origin/main`, not pushed** |
| Contents | 8 files, 393 insertions, 37 deletions |

Committed:

```
server/scripts/verify-section-design.ts             +15 -4
src/components/admin/site/SectionDesignEditor.tsx   +10 -3
src/components/editorial/ArticleCard.module.css    +155      (new)
src/components/editorial/ArticleCard.tsx            +79 -24
src/components/site/HomepageSection.module.css     +117      (new)
src/components/site/HomepageSection.tsx             +38 -5
src/lib/siteExperience/types.ts                     +13 -2
src/lib/siteExperience/validate.ts                   +3 -1
```

**Deliberately excluded**, as instructed: the regenerated
`verification/site-experience/*.png` (preserved under
`SS-DEV-04C-evidence/verification-regenerated/`, with the tracked files
restored), every screenshot and captured HTML file, the build output, the local
test harnesses, this report, its evidence folder, and all unrelated
documentation already untracked in `docs/`.

**Credential scan.** The staged diff was searched for passwords, secrets, API
keys, connection strings, bearer tokens, authorization headers, the hosted
database's name and the local account address. **No match.** The only
occurrences of the word "token" anywhere in the change are the design-token
comments in the two stylesheets.

After the commit the working tree holds no modified tracked file. What remains
untracked is this report, its evidence folder, and the documentation that was
already untracked before the phase began.

---

## 12. Final verdict

**PASS WITH LIMITATIONS.**

All four approved editorial areas are implemented, configurable through the
existing CMS, and verified; both conditional-acceptance corrections are
delivered and measured.

| Evidence | Assertions | Failures |
| --- | ---: | ---: |
| Static suites | 543 | 0 |
| Browser suites (first pass) | 348 | 0 |
| Suites re-run after the corrections | 464 | 0 |
| CMS console — the control | 14 | 0 |
| CMS console — save, preview, reload, publish, preset, reset | 13 | 0 |
| Dedicated harness, editorial and classic | 86 | 0 |
| **Total** | **1,468** | **0** |

The legacy homepage document renders an identical element stream; every
non-homepage route is byte-identical; the local database was restored and
verified field by field across all five areas after every mutating run; and the
production database was never contacted. TypeScript and the production build
both pass.

The remaining limitations are L1, L2, L3, L6 and L7 in §10 — L4 and L5 of the
first submission are resolved. None of the rest is a defect in the delivered
work: L1 and L2 are the scope and honesty boundaries the directive itself sets,
L3 is a capture artefact, L6 is the existing preset contract reported rather
than altered, and L7 is a single-card composition judgement that belongs to the
owner.

The accepted implementation is **committed as `42a6cd9`**. Nothing was pushed,
deployed or migrated; no production change of any kind was made. SS-DEV-04D was
not begun.
