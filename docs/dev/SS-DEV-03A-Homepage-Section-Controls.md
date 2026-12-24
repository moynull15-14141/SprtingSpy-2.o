# SS-DEV-03A — Advanced Homepage Section Controls
## Requirements & Architecture (no implementation)

- **Repository:** SportingSpy v2 (`sportingspy-v2@2.0.0`)
- **Production baseline reviewed:** `e53ba1e967a69f6e0b8f56886920769acefcc664`
- **Status:** requirements and architecture only. No code was written, no configuration changed, no migration proposed as mandatory.
- **Decision required:** owner approval of the batch plan in Deliverable 7 before any implementation.

---

## 0. What the review established

Eight homepage section types exist. Exactly **one** of them (`intro`) has appearance configuration. The other seven are styled by hardcoded Tailwind classes inside `src/views/HomePage.tsx`, and the page's vertical rhythm is a single literal — `<div className="space-y-12">` — shared by every section.

The `intro` banner, however, already demonstrates the complete architecture this work needs, and it is safe:

| Concern | How `intro` solves it | File |
|---|---|---|
| Enumerated appearance (style, align, width) | `data-*` attributes on the `<section>`, styled by a CSS Module | `IntroBanner.tsx` → `IntroBanner.module.css` |
| Numeric appearance (focal point, zoom, overlay, height) | typed CSS custom properties in a `style` object, clamped by the validator | `IntroBanner.tsx:20-25` |
| No arbitrary CSS | every value is `oneOf(...)` or `int(..., min, max)` | `validate.ts:213-233` |
| Forward-compatible storage | `appearance?:` optional on the union member; validator uses `Object.hasOwn` to tolerate documents saved before the field existed | `types.ts:177`, `validate.ts:215-217, 240` |
| Cache participation | `layoutIdentity` hashes the whole homepage document | `layoutCache.ts` |

**The central architectural recommendation is therefore: generalize the `intro` pattern rather than invent a second one.** Promote it from one section type to `SectionBase`, render it through one shared shell component, and keep every value typed and clamped.

### Constraints the review confirmed

1. **`"strict": false`** in `tsconfig` — discriminated-union narrowing does not work. Any new result or resolver type must use nullable fields, not `{ok:true}|{ok:false}`.
2. **Design tokens are thin.** `src/index.css` defines four font families (`--font-serif`, `--font-sans`, `--font-mono`, `--font-display`) and `--site-header-h`. There is no spacing or colour token layer; colour comes from Tailwind's `stone` and `amber` scales applied **in pairs** (`text-stone-900 dark:text-stone-100`). Any colour control that accepts a raw hex value will break dark mode. Colour must be exposed as **named roles**, not values.
3. **Validation is an allow-list.** `obj(v, path, keys)` rejects unknown keys *and requires all listed keys*; a document that fails validation is **silently replaced by built-in defaults**. Adding a required key to an existing section type would blank the live homepage. Every new field must be added through `objOpt` / the `Object.hasOwn` legacy path.
4. **Cards are not uniformly extractable.** `ArticleCard` has three real variants (`lead`, `standard`, `compact`) and `EventCard` one. The `sportsGrid` tile and the `upcomingEditions` edition card are **inline JSX inside `HomePage.tsx`**, not components.
5. **Only `upcomingEditions` has a container treatment today** (`rounded-2xl bg-stone-100 dark:bg-stone-900/60 p-6 sm:p-8 border …`), hardcoded. Preserving current appearance by default means that literal becomes that section's default preset, not a global default.
6. **A staff visual preview already exists** in two places: `IntroAppearanceEditor` renders a live `IntroBanner` with a desktop/mobile toggle, and `SectionPreview` (Batch 4 of the Data Fetcher programme) calls `POST /site-experience/homepage/resolve` for data outcomes. These are complementary, not duplicates — the first previews *appearance*, the second previews *selection*.

---

## 1. Capability analysis (the twelve required capabilities)

### C1 — Shared section appearance and container controls
- **Exists:** nothing shared. `intro` has `IntroAppearance`; `upcomingEditions` has one hardcoded container.
- **Missing:** a `SectionAppearance` object on `SectionBase`, and a shared shell that applies it.
- **Applies to:** all eight types (`adSlot` and `block` container-only).
- **Proposed fields:** `appearance?: SectionAppearance` on `SectionBase` (see Deliverable 2).
- **Renderer change:** new `SectionShell` component wrapping each `case` arm's `<section>`; `HomePage.tsx` keeps the per-type *content* and delegates the *container*.
- **CMS change:** a shared `SectionAppearanceEditor`, collapsed by default, rendered for every section type.
- **Reuse:** `IntroBanner`'s data-attribute + CSS-variable mechanism verbatim.
- **Risk:** `SectionShell` must emit exactly the current `data-section` and `aria-label`/`aria-labelledby` attributes. `verify-site-experience.ts` and the production checks assert on `data-section`.

### C2 — Width, layout variants, alignment, columns
- **Exists:** `intro.width` (narrow/medium/wide) and `intro.bannerWidth` (contained/full); `featured.layout` and `articles.layout` as content layouts. Column counts are hardcoded per type (`lg:grid-cols-4`, `md:grid-cols-3`, `sm:grid-cols-3 lg:grid-cols-4`).
- **Missing:** container width for non-intro sections; configurable column counts; content alignment.
- **Applies to:** all article/grid sections; width to all.
- **Proposed fields:** `width: 'contained' | 'wide' | 'full'`, `columns: 'auto' | 2 | 3 | 4` (desktop intent only — see Deliverable 5), `align: 'left' | 'center'`.
- **Renderer change:** column counts move from literal class strings to `data-columns` on a CSS Module grid. **Tailwind arbitrary class names cannot be composed at runtime** (`grid-cols-${n}` is not generated) — this is why the CSS Module is required, not optional.
- **Risk:** the `articles` `lead-grid` layout uses a 12-column split (`lg:col-span-8` / `lg:col-span-4`); `columns` must be declared **not applicable** there rather than silently ignored.

### C3 — Margin, padding, gaps, dimensions
- **Exists:** `intro.heightPx` / `mobileHeightPx` only. Everything else: global `space-y-12`, per-type `gap-4`/`gap-6`/`gap-8`, `p-6 sm:p-8` on `upcomingEditions`.
- **Missing:** per-section spacing above/below, inner padding, grid gap.
- **Applies to:** all eight.
- **Proposed fields:** `spaceAbove` / `spaceBelow`: `'none'|'tight'|'normal'|'loose'`; `padding`: `'none'|'compact'|'normal'|'spacious'`; `gap`: `'tight'|'normal'|'loose'`.
- **Why scales, not pixels:** pixel margins in a Tailwind codebase with no spacing token layer invite inconsistency and break the responsive ladder. Enumerated scales map to one CSS Module rule each and stay consistent. (`intro`'s pixel heights are the justified exception — a hero's height is a compositional decision, not rhythm.)
- **Renderer change:** `space-y-12` on the page wrapper must become per-section margin, or the two will compound. Recommend the wrapper keeps `space-y-12` as the **default** and `SectionShell` overrides it only when `spaceAbove`/`spaceBelow` is set — preserving current output byte-for-byte for unconfigured sections.
- **Risk:** this is the single highest-regression item on the page. It must land with a rendered-output comparison against the current homepage.

### C4 — Backgrounds: colours, gradients, images, overlays
- **Exists:** `intro` has a full implementation (Media Library image, `focalX/Y`, `mobileFocalX/Y`, `zoom` 100–160, `overlay` 25–90, plus ten presets that supply gradients). `upcomingEditions` has one hardcoded tint.
- **Missing:** any background for the other six types.
- **Applies to:** all except `adSlot`.
- **Proposed fields:** `background: { kind: 'none'|'surface'|'subtle'|'inverse'|'accent'|'image'; mediaId?: string; focalX?, focalY?, mobileFocalX?, mobileFocalY?, overlay?, zoom? }` — the image sub-fields reusing `IntroAppearance`'s exact names, ranges and semantics.
- **Named roles, not colour values.** `surface` → white / `#121417`; `subtle` → `stone-100` / `stone-900/60` (i.e. today's `upcomingEditions`); `inverse` → `stone-900` / `stone-950`; `accent` → the amber wash. Each role is one CSS Module rule holding **both** light and dark values, so dark mode cannot be broken by configuration. A free hex field would require the editor to pick a dark-mode pair as well, and the CMS has no good way to validate contrast — recommend **not** offering raw colour in this programme.
- **Reuse:** `MediaPicker` / `thumbnailUrl` from `media/MediaShared`, `toMediaAsset`, `ResponsiveImage`, and `introMediaReferences` — **note:** `introMediaReferences` (`intro.ts:22`) only walks `type === 'intro'`. Media usage tracking will under-report once other sections can hold a `mediaId`; that function must be generalized in the same batch as C4, or the Media Library will offer to delete images still in use. **This is a real data-integrity dependency, not a nicety.**
- **Risk:** restricted-copyright images. `IntroAppearanceEditor` checks `copyrightReview !== 'restricted'`; the shared editor must apply the same check.

### C5 — Borders, radius, shadows, dividers
- **Exists:** hardcoded per type. `SectionHeader` always draws `border-b border-stone-200 dark:border-stone-800`.
- **Missing:** configuration.
- **Applies to:** all except `adSlot`.
- **Proposed fields:** `border: 'none'|'hairline'|'standard'`, `radius: 'none'|'md'|'lg'|'xl'`, `shadow: 'none'|'sm'|'md'`, `headerDivider: boolean`.
- **Renderer change:** `SectionShell` for the container; `SectionHeader` gains a `divider` prop defaulting to `true`.
- **Risk:** low. Good first batch material.

### C6 — Typography and section heading controls
- **Exists:** two module constants in `HomePage.tsx` — `eyebrowClass` and `titleClass` — shared by four section types; `upcomingEditions` duplicates a near-copy of `titleClass` inline. `intro` has `textSize: compact|standard|large`.
- **Missing:** heading size, font family, eyebrow visibility for non-intro sections.
- **Applies to:** `intro`, `articles`, `featuredEvents`, `sportsGrid`, `upcomingEditions`.
- **Proposed fields:** `headingSize: 'sm'|'md'|'lg'`, `headingFont: 'serif'|'sans'|'display'`, `showEyebrow: boolean`.
- **Why those three fonts:** they are the only ones with tokens (`--font-serif`, `--font-sans`, `--font-display`; `--font-mono` is for tabular data and should not be offered). An open font field would need new `next/font` loaders and defeats the self-hosting work done in a previous programme.
- **Renderer change:** `eyebrowClass` / `titleClass` become `data-*`-driven CSS Module rules; the `upcomingEditions` inline duplicate is folded into `SectionHeader`. That consolidation is worth doing on its own merits.

### C7 — Header, description, CTA and view-all controls
- **Exists:** `SectionHeader({ id, eyebrow, title, link })`. The `link` is **hardcoded** for three types: `featuredEvents` → "All Permanent Events" `/events/`; `sportsGrid` → "Full Sports Directory" `/sports/`; `upcomingEditions` → no link but a hardcoded strapline *"Official tournament dates & session matrices"*. Only `articles` has a configurable `moreLink`. `articles` + `lead-grid` additionally hardcodes a sidebar heading ("Quick Editorial Reference"), an empty-state sentence, and a second CTA ("Browse Full Editorial Archive →").
- **Missing:** a configurable description/strapline, and configurable view-all links for `featuredEvents`, `sportsGrid`, `upcomingEditions`.
- **Proposed fields:** `description?: string` (≤200 chars, plain text), and per-type `moreLink: CtaLink | null` extended to the three types that lack it, defaulting to today's hardcoded values.
- **Reuse:** `LinkFields` and `Text` from `fields.tsx` already cover this; `CtaLink` and `cta()` validation already exist.
- **Risk:** the hardcoded strings must become **defaults**, not blanks, or publishing an untouched section silently removes a working link.
- **Note:** description text must be plain text through `text(...)` — no HTML. The brief forbids executable HTML and the existing validator has no sanitizer.

### C8 — Article card variants and metadata visibility
- **Exists:** `ArticleCard` with `lead | standard | compact`; which variant appears is decided by the layout literal in `HomePage.tsx`. Metadata is fixed: `MetadataRow items={[authorName, formattedDate, readingTimeMinutes]}` in all three variants, plus a sport/event/type kicker.
- **Missing:** choosing a card variant independently of layout; hiding metadata; hiding excerpts or images.
- **Applies to:** `featured`, `articles`.
- **Proposed fields:** `card: { variant: 'auto'|'lead'|'standard'|'compact'; showImage: boolean; showExcerpt: boolean; showAuthor: boolean; showDate: boolean; showReadingTime: boolean; showSport: boolean; showType: boolean }` — `'auto'` reproducing today's layout-derived choice exactly.
- **Renderer change:** `ArticleCard` gains an optional `card` prop; each variant's metadata array is filtered rather than rebuilt. `MetadataRow` already accepts an arbitrary item list, so this is additive.
- **Risk:** `showImage: false` on the `lead` variant collapses a 12-column grid — the variant needs a no-image arrangement, not an empty cell. Scope this as a defined case, not an emergent one.
- **Out of scope here:** the `sportsGrid` tile and `upcomingEditions` edition card are inline JSX. They must be **extracted to components first** (`SportTile`, `EditionCard`) before any card-level control applies to them. That extraction is behaviour-preserving and is scheduled in Batch 1.

### C9 — Desktop, tablet and mobile overrides
- **Exists:** `intro` has a two-device model — paired fields (`focalX`/`mobileFocalX`, `heightPx`/`mobileHeightPx`) — plus a `data-device="mobile"` preview flag.
- **Missing:** anything for other sections; no tablet tier anywhere.
- **Recommendation:** see Deliverable 5. In short — **do not add a tablet tier, and do not build a generic override map.** Offer mobile overrides for a named, small subset of fields, using the existing paired-field convention.

### C10 — Section-specific properties for all eight types
- See Deliverable 3.

### C11 — Presets, theme inheritance, reset
- **Exists:** `INTRO_PRESETS` (ten, with names and descriptions) and `DEFAULT_INTRO_APPEARANCE`. Choosing a preset resets `align` and `vertical` to `'preset'`, so presets and overrides coexist cleanly — a pattern worth copying.
- **Missing:** presets for other sections; any reset affordance beyond re-picking a preset.
- **Proposed:** `SECTION_PRESETS` — a small set (`plain`, `panel`, `tinted`, `feature`) where `plain` is *exactly today's appearance* for every type and `panel` is today's `upcomingEditions` treatment. Plus an explicit **"Reset appearance"** control that deletes the `appearance` key entirely (`patch()` in `DataFetcherEditor` already deletes keys set to `undefined` — reuse that).
- **Theme inheritance:** there is no theme object to inherit from. "Inheritance" here means *absence*: a missing `appearance` key, or a field left at its default, renders from the component's own classes. Recommend **not** introducing a site-wide appearance default in this programme — it would add a second source of truth for the homepage's look and make "preserve existing appearance by default" much harder to prove.

### C12 — CMS properties editor and visual preview
- **Exists:** `HomepageEditor` → per-section `<details>` panels → `SectionFields` switch → `IntroAppearanceEditor` (live `IntroBanner`, desktop/mobile toggle) and `SectionPreview` (server `resolve` call, stale/unsaved notices, `seq` guard against out-of-order responses).
- **Missing:** an appearance editor for non-intro sections; an appearance-aware preview for them.
- **Proposed:** see Deliverable 4.
- **Recommendation on preview:** render the real `SectionShell` client-side with the editor's draft appearance and **placeholder cards**, rather than extending `POST /homepage/resolve` to return rendered HTML. Returning markup from an API is a larger surface to secure and to cache, and the appearance questions a previewer actually answers (spacing, background, columns, heading) do not need real article data.
- **Risk:** `IntroAppearanceEditor` is 80 dense lines. The shared editor must be a sibling, not a rewrite of it, until C4 lands and the image sub-editor can genuinely be shared.

---

## Deliverable 1 — Existing section capability matrix

`Y` = configurable today · `H` = hardcoded in the renderer · `—` = not applicable

| Capability | intro | featured | articles | featuredEvents | sportsGrid | upcomingEditions | block | adSlot |
|---|---|---|---|---|---|---|---|---|
| Enable / disable | Y | Y | Y | Y | Y | Y | Y | Y |
| Content selection (Data Fetcher) | — | Y | Y | H (count) | H | H (count) | — | — |
| Item count | — | Y (1–4) | Y | Y | — | Y | — | — |
| Content layout variant | — | Y | Y | H | H | H | — | — |
| Eyebrow / title text | Y | Y (label) | Y | Y | Y | Y | — | — |
| Body / description text | Y | — | — | — | — | H | — | — |
| CTA links | Y (×2) | — | Y (moreLink) | H | H | — | — | — |
| View-all link | — | — | Y | H | H | — | — | — |
| **Container width** | Y | H | H | H | H | H | H | H |
| **Spacing above / below** | H | H | H | H | H | H | H | H |
| **Inner padding** | — | H | H | H | H | H | H | H |
| **Grid gap** | — | H | H | H | H | H | — | — |
| **Columns** | — | H | H | H | H | H | — | — |
| **Background colour / tint** | Y (presets) | H | H | H | H | H | H | — |
| **Background image** | Y | — | — | — | — | — | — | — |
| **Overlay / focal / zoom** | Y | — | — | — | — | — | — | — |
| **Border / radius / shadow** | Y (presets) | H | H | H | H | H | H | — |
| **Heading size / font** | Y (textSize) | H | H | H | H | H | — | — |
| **Text alignment** | Y | H | H | H | H | H | — | — |
| **Height** | Y (px) | — | — | — | — | — | — | — |
| **Card variant** | — | H | H | H (EventCard) | H (inline) | H (inline) | — | — |
| **Metadata visibility** | — | H | H | H | H | H | — | — |
| **Mobile overrides** | Y (partial) | — | — | — | — | — | — | — |
| **Presets** | Y (10) | — | — | — | — | — | — | — |

Bold rows are the gap this programme addresses. Of 24 capability rows across 8 types, **17 rows are hardcoded for 7 of the 8 types**.

---

## Deliverable 2 — Shared appearance configuration model

Stored as an **optional JSON extension of the existing homepage document**. No Prisma migration: `SiteExperience` already stores the whole document as validated JSON, and the brief prefers JSON extension where practical. This qualifies.

```
SectionBase {
  id: string
  enabled: boolean
  appearance?: SectionAppearance      // NEW — optional, absent means "render exactly as today"
}

SectionAppearance {                   // every field optional; absence = current hardcoded value
  preset?:      'plain' | 'panel' | 'tinted' | 'feature'

  // Container
  width?:       'contained' | 'wide' | 'full'
  align?:       'left' | 'center'
  spaceAbove?:  'none' | 'tight' | 'normal' | 'loose'
  spaceBelow?:  'none' | 'tight' | 'normal' | 'loose'
  padding?:     'none' | 'compact' | 'normal' | 'spacious'

  // Surface
  background?:  SectionBackground
  border?:      'none' | 'hairline' | 'standard'
  radius?:      'none' | 'md' | 'lg' | 'xl'
  shadow?:      'none' | 'sm' | 'md'

  // Header
  showEyebrow?:    boolean
  headingSize?:    'sm' | 'md' | 'lg'
  headingFont?:    'serif' | 'sans' | 'display'
  headerDivider?:  boolean
  description?:    string              // <= 200 chars, plain text

  // Items
  columns?:     'auto' | 2 | 3 | 4
  gap?:         'tight' | 'normal' | 'loose'
  card?:        CardAppearance

  // Mobile
  mobile?:      SectionMobileOverrides
}

SectionBackground {
  kind: 'none' | 'surface' | 'subtle' | 'inverse' | 'accent' | 'image'
  mediaId?: string                     // required when kind === 'image'
  focalX?: 0-100   focalY?: 0-100
  overlay?: 25-90                      // same range and meaning as IntroAppearance.overlay
  zoom?: 100-160                       // same range and meaning as IntroAppearance.zoom
}

CardAppearance {
  variant?: 'auto' | 'lead' | 'standard' | 'compact'
  showImage?, showExcerpt?, showAuthor?, showDate?,
  showReadingTime?, showSport?, showType?: boolean
}

SectionMobileOverrides {               // deliberately narrow — see Deliverable 5
  columns?: 1 | 2
  padding?: 'none' | 'compact' | 'normal' | 'spacious'
  background?: { focalX?: 0-100; focalY?: 0-100 }
  hidden?: boolean
}
```

### Relationship to `IntroAppearance`

`IntroAppearance` is **not** replaced, merged, or deprecated. It stays exactly as it is, because it encodes genuine hero-specific composition (ten art-directed presets, pixel heights, vertical text position) that no other section needs, and because touching it risks the one appearance feature already in production.

The reuse is of **mechanism, not shape**:
- the `data-*` + CSS-custom-property rendering contract,
- the `oneOf` / `int(min,max)` validation discipline,
- the `Object.hasOwn` legacy tolerance,
- the field names, ranges and units for image treatment (`focalX`, `overlay`, `zoom`) so an editor who has learned one has learned both,
- the preset-plus-override interaction from `INTRO_PRESETS`.

Where `intro` carries both, `SectionAppearance` governs the container and `IntroAppearance` governs the banner interior. The shell applies `spaceAbove`/`spaceBelow`/`width`; the banner keeps its own height and background. No field is defined in both.

### Rendering contract

One new component, `SectionShell`, is the only consumer:

```
<SectionShell section={s} appearance={s.appearance} labelledBy={`${s.id}-heading`}>
  … existing per-type content, unchanged …
</SectionShell>
```

It emits the `<section data-section={s.id}>` element with:
- **enumerated values as `data-*` attributes** (`data-width`, `data-padding`, `data-bg`, `data-columns`, …), matched by rules in a new `SectionShell.module.css`;
- **numeric values as CSS custom properties** (`--focal-x`, `--scrim`, `--zoom`) in the `style` object, each already clamped by the validator.

No class string is ever composed from configuration, no `style` property is ever set from a string value, and no colour, length or font is accepted as free text. This satisfies "avoid arbitrary CSS, executable HTML and unsafe styling input" structurally rather than by review.

It also preserves the accessibility contract: `data-section`, and exactly one of `aria-label` or `aria-labelledby`, exactly as each case arm emits today.

### Cache identity

`layoutIdentity(consumer, config, now)` hashes the **whole** homepage document through `canonicalJson`, so every new appearance field participates in layout cache identity automatically, with no change to `layoutCache.ts`. Two consequences the owner should know:

1. **Correct by construction** — an appearance-only publish produces a new layout key and cannot serve stale markup. This was the defect found and fixed in Data Fetcher Batch 5, and the fix covers this work for free.
2. **A bounded cost** — an appearance-only edit also invalidates the cached *resolved sections*, so articles are re-queried even though the selection did not change. The cost is bounded because `queryKey` is computed per source and shared, and because this happens only on publish, not per request. **Recommendation: accept it.** Splitting appearance out of the layout identity would reintroduce exactly the class of bug Batch 5 eliminated.

---

## Deliverable 3 — Section-specific properties matrix

Beyond the shared model, each type needs its own properties. `(new)` marks a proposed addition; everything else exists.

| Type | Existing | Proposed additions | Shared fields **not** applicable |
|---|---|---|---|
| `intro` | eyebrow, title, text, primaryCta, secondaryCta, `IntroAppearance` (17 fields, 10 presets) | *none* — already complete | background.*, padding, columns, gap, card, headingSize/Font (owned by `IntroAppearance`) |
| `featured` | label, source, count (1–4), layout (`lead-grid`/`grid`) | `moreLink` (new), `card` (new), `showEyebrow` (new) | columns when `layout === 'lead-grid'` |
| `articles` | eyebrow, title, layout (`lead-grid`/`grid`/`list`), source, count, moreLink | `card` (new), `sidebarHeading` (new, `lead-grid` only — replaces the hardcoded "Quick Editorial Reference"), `emptyMessage` (exists on `ResolvedSection`, not yet editable) | columns when `layout` is `lead-grid` or `list` |
| `featuredEvents` | eyebrow, title, count | `moreLink` (new, default "All Permanent Events" → `/events/`), `columns` (new), `card.showDescription`/`showVenue` (new) | card.variant (one EventCard variant exists) |
| `sportsGrid` | eyebrow, title | `moreLink` (new, default "Full Sports Directory" → `/sports/`), `columns` (new), `limit` (new — the grid is currently unbounded), `showEventCount`/`showArticleCount`/`showTagline` (new) | card.variant |
| `upcomingEditions` | eyebrow, title, count | `description` (new — replaces the hardcoded strapline), `moreLink` (new), `columns` (new), `showVenue`/`showPurse`/`showDates` (new) | card.variant |
| `block` | blockId | *none* — a Global Block owns its own interior | everything but container fields; appearance limited to width / space / padding / background / border |
| `adSlot` | slot | *none* | all appearance. **Recommendation: do not apply `SectionAppearance` to `adSlot` at all** — backgrounds and padding around ad units risk AdSense policy issues around placement and labelling, and the value is near zero |

**Prerequisite:** `sportsGrid` and `upcomingEditions` cannot receive card-level controls until their inline JSX is extracted into `SportTile` and `EditionCard` components. Behaviour-preserving extraction; scheduled Batch 1.

---

## Deliverable 4 — Proposed CMS properties editor structure

Extends the existing `HomepageEditor` → `<details>` panel → `SectionFields` structure. No new desk, no new route, no new navigation.

Inside each section panel, three groups in a fixed order:

```
▸ Section: "Latest from the circuit"            [enabled] [up/down] [remove]
  ┌ Content ─────────────────────────────────────────────┐   <- existing, unchanged
  │ Eyebrow · Title · Layout · Count · View-all link      │
  │ ▸ Data Fetcher (Basic / Advanced)                     │   <- existing, unchanged
  │ ▸ Live preview — what this section will show          │   <- existing SectionPreview
  └───────────────────────────────────────────────────────┘
  ┌ Appearance ──────────────────────── [Reset appearance]┐   <- NEW, collapsed by default
  │ Preset:  ( Plain ) ( Panel ) ( Tinted ) ( Feature )    │
  │ ▸ Spacing & width      width, space above/below,       │
  │                        padding, alignment              │
  │ ▸ Background & surface kind, image (MediaPicker),      │
  │                        overlay, focal, border,         │
  │                        radius, shadow                  │
  │ ▸ Heading & text       show eyebrow, heading size,     │
  │                        font, divider, description      │
  │ ▸ Items & cards        columns, gap, card variant,     │
  │                        metadata toggles                │
  │ ▸ Mobile               columns, padding, focal, hide   │
  │ ▸ Appearance preview   [Desktop] [Mobile]              │
  └───────────────────────────────────────────────────────┘
```

Design rules:

1. **Collapsed by default.** The Appearance group is a `<details>` that starts closed, so the editor an author sees today is unchanged until they open it. `sectionSummary` gains a short suffix (e.g. *"· custom appearance"*) only when `appearance` is present.
2. **Preset first, overrides under it.** Copies `IntroAppearanceEditor`'s preset-button grid with `aria-pressed`, `title` descriptions, and a description line below. Choosing a preset resets the fields it owns, exactly as choosing an intro style resets `align`/`vertical`.
3. **"Reset appearance" deletes the key.** Reuse the `patch()`-sets-`undefined`-deletes-key convention from `DataFetcherEditor`, so a reset section is byte-identical to one that never had appearance.
4. **Reuse `fields.tsx` wholesale** — `Select`, `Toggle`, `Text`, `LinkFields`, `labelClass`, `inputClass`. **Important:** `Select` was fixed in a previous batch to associate by `htmlFor`/`id` rather than wrapping the control; a wrapping `<label>` absorbs every option's text into the accessible name. Any new field component must follow `Select`'s pattern, not the older one.
5. **Only applicable fields are shown.** `SectionFields` already switches on `type`; the appearance group takes an applicability map from Deliverable 3 and renders nothing for fields the type does not support, rather than showing a disabled control.
6. **Grid classes:** use `grid grid-cols-1 gap-3` and `min-w-0` on selects. A bare `grid gap-3` leaves the implicit column at `auto`, whose floor is min-content, and a `<select>`'s min-content is its longest option — that is what caused the 593px-at-390px mobile overflow found in Data Fetcher Batch 4.
7. **Appearance preview** renders the real `SectionShell` with the draft appearance and placeholder cards, with the same Desktop/Mobile toggle as `IntroAppearanceEditor`. It is independent of `SectionPreview`, which stays as the *selection* preview.

---

## Deliverable 5 — Responsive configuration strategy

**Recommendation: a two-tier model with a narrow override set. No tablet tier. No generic override map.**

### Why

- **The codebase is already two-tier in practice.** `IntroAppearance` pairs desktop with mobile (`focalX`/`mobileFocalX`, `heightPx`/`mobileHeightPx`) and has no tablet concept. Introducing a third tier here would make `intro` the odd one out and double the editor surface for a device class that currently renders correctly everywhere.
- **Tailwind's `sm:`/`md:`/`lg:` ladder already handles tablet** in every existing section (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`). Configuration should set the *desktop intent* and let the existing ladder interpolate — this is what the brief's "support responsive controls without conflicting overrides" requires.
- **A generic `{ desktop, tablet, mobile }` map for every field** multiplies the configuration surface roughly threefold, triples the validation code, and creates exactly the conflicting-override problem the brief forbids.

### The model

1. **Base values are the desktop intent.** `columns: 4` means "up to four across at `lg` and above", resolved down the existing ladder (`4 → 2 at sm → 1 at base`).
2. **`mobile` overrides a named subset only:** `columns` (1 or 2), `padding`, background `focalX`/`focalY`, and `hidden`. These are the four things that genuinely cannot be derived — a crop that works on a wide image does not work on a tall one, and a section worth showing on desktop is sometimes not worth the scroll on a phone.
3. **Resolution is a simple fallback, not a cascade.** `mobile.X ?? X ?? component default` — one lookup, no precedence rules to get wrong.
4. **Mechanism:** media queries in `SectionShell.module.css` read the mobile custom properties (`--mobile-focal-x`) and `data-*` attributes, exactly as `IntroBanner.module.css` does today. No JavaScript viewport detection, so server rendering stays correct and there is no layout shift.
5. **`mobile.hidden`** renders nothing below the `sm` breakpoint **via CSS, not by omitting the markup** — omitting it would make the server response viewport-dependent and break the layout cache, whose identity has no viewport component.

### Preview

The existing Desktop/Mobile toggle pattern (`data-device="mobile"` plus a `max-w-[390px]` wrapper) carries over unchanged. 390px is already the project's mobile reference width in both the editor preview and the Playwright suites.

---

## Deliverable 6 — Backward compatibility strategy

The brief's first architecture requirement is "preserve all existing homepage configurations and appearance by default". Four mechanisms, in order of importance:

**1. `appearance` is optional and absence means "today".**
Every field is optional, and every default equals the current hardcoded value. A section with no `appearance` key renders byte-identical markup. The production homepage document — four sections, `['intro','articles-1rkg5','events','sports']` — is unaffected until an author opens the Appearance group and changes something.

**2. The validator must use the legacy-tolerance path, not `obj`.**
This is the load-bearing detail. `obj(v, path, keys)` **requires every listed key**, and a document that fails validation is **silently replaced by built-in defaults** — i.e. adding `appearance` as a required key would blank the live homepage on the next read, with no error surfaced. New fields must go through `objOpt(v, path, required, optional)` or the `Object.hasOwn(probe, 'field')` pattern already used for `heightPx`, `mobileHeightPx` and `bannerWidth`, so that a document saved before the field existed still validates and a document saved after it round-trips.

**3. Defaults are per type, not global.**
`preset: 'plain'` must mean *that type's* current look. `upcomingEditions` "plain" includes its `rounded-2xl bg-stone-100 … p-6 sm:p-8 border` container; `articles` "plain" has no container at all. A single global default would visibly change `upcomingEditions`.

**4. Page rhythm is preserved by making overrides additive.**
The wrapper keeps `space-y-12`; `SectionShell` emits spacing attributes **only** when `spaceAbove`/`spaceBelow` are set. Unconfigured sections therefore keep today's exact rhythm, and configured ones do not compound margins with the wrapper's gap.

**Draft / published / scheduled isolation** needs no new work: `appearance` lives inside the same document that `SiteExperience` already versions per state, and `resolveHomepageSections` bypasses the cache when `layout.preview` is true. A drafted appearance cannot leak to production, and a scheduled one goes live with its document.

**Verification required before each batch is considered done** (acceptance evidence, not a nicety):
- a rendered-output comparison of the homepage before and after, with no `appearance` configured, showing no markup difference;
- `test:site-experience` at 38 PASS / 0 FAIL, including the `data-section` assertions;
- a round-trip of the current production homepage document through the validator, asserting it is returned unchanged rather than replaced by defaults.

---

## Deliverable 7 — Prioritized implementation batch plan

Four batches, consolidated as the brief asks. Batches 1–3 are the **essential** homepage customization; Batch 4 is **optional**. Each ends uncommitted and pending owner review, per the convention used throughout the Data Fetcher programme.

### Batch 1 — Shell, container controls and component extraction *(essential — foundation)*

Establishes the mechanism with the lowest-risk capabilities (C1, C2 width/align, C3, C5, C11 reset).

- `SectionAppearance` type and `objOpt`-based validation for the container fields only.
- `SectionShell` + `SectionShell.module.css`; `HomePage.tsx` case arms wrapped, content untouched.
- Extract `SportTile` and `EditionCard` from inline JSX — behaviour-preserving, no visual change.
- `SectionAppearanceEditor` with Spacing & width and Border & surface groups, plus "Reset appearance".
- New `server/scripts/verify-section-appearance.ts` + `npm run test:section-appearance`.

**Acceptance:** homepage markup identical with no appearance configured · production document round-trips through the validator unchanged · `data-section` and `aria-*` attributes unchanged for all eight types · unknown appearance keys rejected · out-of-range numerics rejected · `tsc --noEmit` exit 0 · `npm run build` succeeds · `test:site-experience` 38/0 · all eight Data Fetcher suites pass with `residue=0`.

### Batch 2 — Header, typography and view-all controls *(essential — highest editorial value, lowest risk)*

C6, C7, and the `showEyebrow` part of C1.

- `SectionHeader` gains `size`, `font`, `divider`, `description`; `eyebrowClass`/`titleClass` become data-attribute rules; the `upcomingEditions` inline header duplicate is folded in.
- Configurable `moreLink` for `featuredEvents`, `sportsGrid`, `upcomingEditions`, each **defaulting to today's hardcoded label and href**.
- `description` replaces the hardcoded `upcomingEditions` strapline as its default value.
- Heading & text editor group.

**Acceptance:** all previously hardcoded links and straplines render unchanged when unconfigured · heading levels and `id` attributes unchanged (`h2 id="${s.id}-heading"`, the `sr-only h1` fallback intact) · `description` rejects HTML and enforces <= 200 chars · exactly one `<h1>` on the homepage · Batch 1 criteria still hold.

### Batch 3 — Backgrounds, cards, columns and mobile *(essential — the visible payoff; highest risk)*

C4, C8, C9, and the `columns`/`gap` part of C2.

- `SectionBackground` including Media Library images, reusing `MediaPicker`, `ResponsiveImage`, `toMediaAsset` and the `copyrightReview !== 'restricted'` guard.
- **Generalize `introMediaReferences` to all section types** — without this, Media Library usage tracking under-reports and can offer to delete an image a section is using.
- `CardAppearance` on `ArticleCard` (and the metadata toggles on `EventCard`, `SportTile`, `EditionCard`); `'auto'` reproduces today's layout-derived variant exactly.
- `columns` and `gap` via CSS Module grid rules; `mobile` overrides (`columns`, `padding`, focal, `hidden`).
- Appearance preview panel with the Desktop/Mobile toggle.

**Acceptance:** `showImage: false` on the `lead` variant produces a defined no-image arrangement, not an empty grid cell · a restricted or missing image cannot be saved · media usage tracking reports a background image on every section type · no horizontal overflow at 390px on the public homepage **or** in the CMS editor · `mobile.hidden` is CSS-only, with the server response byte-identical across viewports · an appearance-only publish produces a new layout cache key · Batch 1–2 criteria still hold.

### Batch 4 — Presets and polish *(optional — defer if time or budget is short)*

C11 beyond reset, plus C12 refinements.

- `SECTION_PRESETS` (`plain`, `panel`, `tinted`, `feature`) with per-type resolution and the preset-button grid.
- `sectionSummary` appearance suffix; copy and help-text pass over the editor.

**Acceptance:** `plain` is byte-identical to no appearance for all eight types · picking a preset resets only the fields it owns · Batch 1–3 criteria still hold.

### Essential vs. optional

| | Capabilities | Batch |
|---|---|---|
| **Essential** | C1, C2, C3, C5, C6, C7, C8, C9, C10, C12 (editor) | 1–3 |
| **Optional / future** | C11 presets, C12 polish | 4 |
| **Explicitly deferred** | raw colour values; a tablet tier; a generic per-breakpoint override map; a site-wide appearance theme; `adSlot` appearance; returning rendered HTML from `/homepage/resolve` | — |

### Future reuse without building a Page Builder

Nothing in this design is homepage-specific. `SectionAppearance`, `SectionShell` and `SectionAppearanceEditor` sit beside `SiteExperience`'s existing five areas, and a future Page Builder or Global Block appearance would adopt them by adding `appearance?` to its own section base and rendering through the same shell. The `blocks` area already exists as a `SiteExperience` area, so Global Blocks are the natural second consumer — but, per the brief, **no second consumer is built now**.

### Risk register

| Risk | Severity | Mitigation |
|---|---|---|
| A required key added to validation blanks the live homepage | **High** | `objOpt` / `Object.hasOwn` only; production-document round-trip test in every batch |
| `space-y-12` compounds with per-section margins | **High** | Overrides are additive; wrapper keeps its default; rendered-output comparison |
| `introMediaReferences` misses non-intro images → Media Library offers to delete images in use | **High** | Generalize it in the same batch as C4 (Batch 3) |
| Tailwind cannot compose `grid-cols-${n}` at runtime | Medium | CSS Module `data-columns` rules, not composed class names |
| Raw colour input breaks dark mode | Medium | Named roles only; each role is one rule carrying both light and dark values |
| `showImage: false` collapses the `lead` grid | Medium | Defined no-image arrangement, in acceptance criteria |
| Discriminated unions do not narrow (`"strict": false`) | Medium | Nullable-field result types, as `previewHomepage` already does |
| CMS editor overflow at 390px | Medium | `grid-cols-1`, `min-w-0` on selects, 390px assertion in the UI suite |
| Appearance edits invalidate resolved-section cache | Low | Accepted deliberately; `queryKey` keeps the re-resolution bounded |
| A `<label>` wrapping a control corrupts its accessible name | Low | Follow `Select`'s `htmlFor`/`id` pattern |

---

## Stop point

This document is requirements and architecture only. No code was written, no file in `src/` or `server/` was modified, no migration was created, and nothing was committed. The working tree is clean; `main` is at `e53ba1e967a69f6e0b8f56886920769acefcc664` locally and on `origin`.

**Awaiting owner approval of the Deliverable 7 batch plan before implementation begins.**
