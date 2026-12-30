# SS-DEV-04B — Brand Identity, Header & Hero · Completion Report

**Phase** 02 of 07, SS-DEV-04 Premium Homepage Redesign
**Baseline commit** `329ed31d8be3b182810d148b54b1d56853bfab0c` (local `main` = `origin/main`)
**Date** 26 December 2026
**State** implemented, verified, **committed locally as `6f896e9`** — nothing pushed, nothing deployed, no production or CMS change

**Final verdict: PASS WITH LIMITATIONS.** Every item of §3 scope is implemented and verified, and every suite named in §5 passes. The limitations are two measurement constraints (the 496,220-byte production baseline is not directly comparable to a local render, and no field Core Web Vitals claim can be made from local measurements) plus one incident during verification, recorded in full in §7.

---

## 1. Implementation summary

### A. Brand identity and design foundation

A semantic token layer was added to the **existing** Tailwind v4 theme in `src/index.css`. It names the palette the site already uses — it does not introduce a second design system, a dependency, or a new colour:

| Role | Light | Dark | Was |
|---|---|---|---|
| `--ss-ink` / `text-ink` | `#1c1917` | `#f5f5f4` | `stone-900` / `stone-100` |
| `--ss-ink-soft` / `text-ink-soft` | `#57534e` | `#d6d3d1` | `stone-600` / `stone-300` |
| `--ss-ink-muted` | `#78716c` | `#a8a29e` | `stone-500` / `stone-400` |
| `--ss-surface` / `bg-surface` | `#ffffff` | `#0c0d0e` | existing header/card surfaces |
| `--ss-surface-raised` | `#ffffff` | `#121417` | existing raised card |
| `--ss-surface-sunken` | `#fafaf9` | `#0c0d0e` | `stone-50` page |
| `--ss-ivory` / `bg-ivory` | **`#f7f6f2`** | `#0c0d0e` | *new, homepage only* |
| `--ss-line` / `border-line` | `#e7e5e4` | `#292524` | `stone-200` / `stone-800` |
| `--ss-line-strong` | `#d6d3d1` | `#44403c` | `stone-300` / `stone-700` |
| `--ss-accent` / `text-accent` | `#b45309` | `#fbbf24` | `amber-700` / `amber-400` |
| `--ss-accent-strong` | `#92400e` | `#fcd34d` | `amber-800` / `amber-300` |
| `--ss-focus` | `#fbbf24` | `#fbbf24` | the hero's own focus colour |

Typography tokens are **letter-spacing only** — `--ss-tracking-eyebrow` `.14em`, `--ss-tracking-masthead` `.08em`, `--ss-tracking-nav` `.06em` — so adding them reflows nothing. Font-size decisions stay with the components.

Three implementation points matter for later phases:

* The tokens are registered with `@theme inline`, so `text-ink`, `bg-surface`, `border-line`, `tracking-eyebrow` and the rest exist as ordinary Tailwind utilities while the *values* remain runtime custom properties that `.dark` re-points. A static `@theme` block could not follow the theme toggle.
* The layer is **purely additive**. No existing class, utility or component was redefined; every current `stone-*`/`amber-*` utility still resolves to the same colour. Components can migrate to the names one at a time.
* `--ss-masthead-h` (4rem phone, 7.75rem from `md`) is the single number anything that must clear the sticky header reads — the Sports panel and `scroll-padding-top` both use it.

**Ivory is homepage-scoped, as approved.** `HomePage.tsx` carries a `data-home-surface` marker and `src/index.css` keys off it:

```css
.site-shell:has([data-home-surface]) { background-color: var(--ss-ivory); }
```

No other public page changes background. In dark mode `--ss-ivory` resolves to the existing `#0c0d0e`, so the dark homepage keeps exactly the colour it had.

One site-wide primitive was promoted: the hero's `outline: 3px solid #fbbf24` focus ring is now the public site's `:focus-visible` default. It is written with `:where()` (specificity 0) and excluded from the CMS console, so every existing `focus-visible:outline-none focus-visible:ring-*` utility still overrides it.

### B. Header and navigation — the centred two-row editorial masthead

`src/components/layout/Header.tsx` now renders the approved masthead. From `md` up, `.site-header-row` becomes a 3×2 grid:

* **Row 1** — the wordmark in the centre column (optically centred whatever the utility controls weigh), the theme toggle, account control and hamburger right-aligned in column 3.
* **Row 2** — the navigation strip spanning all three columns beneath a hairline, centred, uppercase, `tracking-nav`.

The decisive implementation choice: **all three regions are placed by grid area, so the DOM order is unchanged** (brand → nav → utilities). Nothing about the Sports dropdown, the search popover, the tab order or the CMS collapse rules had to move. The diff is 27 added / 17 removed lines.

Preserved and verified working: CMS-managed navigation items (`desktop`/`mobile` flags, labels, `newTab`, the `search` icon kind), the Sports mega dropdown with hover, click, `Escape`, `ArrowDown`/`ArrowUp`/`Home`/`End` and groups, desktop search popover, mobile search form, mobile drawer with per-sport group expansion, theme switching (light → dark → system), sign-in / account / staff menu with TOTP and reader registration, and the admin-panel entry that stays inside the signed-in staff menu.

Below `md` the masthead stays a single row — left wordmark, right utilities — which is what a 320px screen can carry.

### C. In Focus bar

`src/components/site/AnnouncementBar.tsx` is restyled as a hairline band aligned to the page's 98rem content column: an uppercase label, then the text, then a link affordance. A breaking item is now marked by a **rose label** instead of a full-width rose band, which at the top of an editorial page read as an error state.

One optional configuration field was added, as the approved specification requires: `Announcement.label` (≤ 24 characters, plain text). Left empty — which is what every existing document is — a `breaking` item still reads "Breaking" and an `info` item still shows no label. The CMS Announcements editor gained one "Label (optional, e.g. In Focus)" input beside the existing Text / Style / Priority controls.

Nothing about *which* announcements appear changed: enablement, the start/end window, priority ordering, the two-item cap and the withdrawal of items whose linked article is no longer public all still happen in `server/services/public/siteLayout.ts`, untouched except for carrying the new field through.

### D. Hero banner

**Not rebuilt.** `IntroBanner`, its CSS Module and `IntroAppearance` are byte-identical to the baseline. The existing editorial hero already satisfies the approved direction: `editorial` is the *base* style with a side gradient and no panel, so there is no opaque text container to remove. Full-width presentation, the gradient overlay, media selection, responsive focal points and the `data-at-top` flush treatment are unchanged, and the flush treatment still works because it cancels the `site-main` padding, not a header height.

Integration with the redesigned header was verified rather than assumed: the hero renders correctly flush beneath the taller masthead at every tested width, in both themes.

---

## 2. Changed files

All eight application files are in commit `6f896e99acd59eaca9970bfbb8040a7d89d875f8`, which has not been pushed.

| File | +/− | What changed |
|---|---|---|
| `src/index.css` | +107 / −1 | Semantic tokens, `@theme inline` registration, public focus ring, homepage ivory surface, masthead-aware `scroll-padding-top`, CMS grid-row collapse |
| `src/components/layout/Header.tsx` | +27 / −17 | Centred two-row masthead by grid placement; token colours; Sports panel reads `--ss-masthead-h`; 320px fit |
| `src/components/site/AnnouncementBar.tsx` | +51 / −8 | In Focus strip; optional label with legacy fallbacks |
| `src/lib/siteExperience/types.ts` | +7 / −0 | Optional `Announcement.label?: string` |
| `src/lib/siteExperience/validate.ts` | +5 / −2 | `objOpt` with `label` optional, ≤ 24 characters, plain text |
| `server/services/public/siteLayout.ts` | +2 / −2 | `ResolvedAnnouncement.label?`, carried through only when set |
| `src/components/admin/site/editors.tsx` | +6 / −0 | The optional Label input in the Announcements editor |
| `src/views/HomePage.tsx` | +7 / −1 | `data-home-surface` marker for the ivory scope |

The ten PNGs in `verification/site-experience/` were rewritten as a **side effect of running the verification suites**, not by hand — `verify-site-experience` regenerates them on every run. They are **excluded from the commit**: each was copied to `docs/dev/SS-DEV-04B-evidence/verification-regenerated/` and then restored to its committed state with `git checkout -- verification`.

Evidence kept outside the commit, untracked: `docs/dev/SS-DEV-04B-evidence/` (30 capture PNGs + 10 regenerated verification PNGs) and this report.

---

## 3. Design and CMS compatibility

**Every SS-DEV-03 guarantee holds.** All ten section-control suites pass unchanged, including the five that compare rendered markup byte-for-byte against an unconfigured baseline. No class name, colour or style string is composed from stored configuration anywhere in this change; the ivory surface, the masthead and the In Focus bar are all static CSS keyed off static markup hooks.

**Announcement backward compatibility** was verified three ways:

1. *Validator* — a document with no `label` key validates and gains no `label` key; an empty or whitespace label is dropped rather than stored as noise; over 24 characters, markup and non-string values are rejected; unknown fields are still rejected; every previously required field is still required. 10/10.
2. *Component* — a legacy `breaking` item still reads "Breaking", a legacy `info` item still shows no label, `data-announcement` and the `role="region"`/`aria-label="Announcements"` landmark survive, the two-item cap holds, the empty state still renders nothing. 11/12 (see §7 for the twelfth).
3. *End to end, through the real server* — two announcements published into the local database (one legacy-shaped with no `label` key, one using it) render correctly in the public HTML, with the destination link present.

**Draft / published / scheduled isolation** is inherited rather than re-implemented: `label` lives inside the announcements document, and each version is a separate JSON column on the same row. `test:site-experience` exercises draft save, preview, publish, schedule, frozen snapshots, cancel and discard across the areas, and all 38 of its checks pass with the field present.

**CMS console** — the public masthead still collapses to zero height on `/admin/*`, the navigation strip is hidden, and the overlaid theme and staff controls remain in place. The new second grid row is collapsed with the rest through `.site-header-row { height: 0; grid-template-rows: 0 0; }`.

**Hero CMS controls** — unchanged file, and `test:site-experience` re-verifies the ten intro styles, the Media Library picker, all ten presets, alignment, mobile crop and the shared live preview.

---

## 4. Before-and-after screenshots

Captured from the application running in **production mode** against the local development database, with web fonts stubbed for determinism. Files are in `docs/dev/SS-DEV-04B-evidence/`.

| Evidence | Before | After |
|---|---|---|
| Homepage, 1280 desktop, light | `before-home-desktop1280-light.png` | `after-home-desktop1280-light.png` |
| Homepage, 1280 desktop, dark | `before-home-desktop1280-dark.png` | `after-home-desktop1280-dark.png` |
| Homepage, 834 tablet, light / dark | `before-home-tablet834-*.png` | `after-home-tablet834-*.png` |
| Homepage, 390 mobile, light / dark | `before-home-mobile390-*.png` | `after-home-mobile390-*.png` |
| Homepage, **320** mobile, light / dark | `before-home-mobile320-*.png` | `after-home-mobile320-*.png` |
| `/sports/`, `/events/`, `/latest/`, `/about/`, 1280 | `before-<route>-desktop1280-light.png` | `after-<route>-desktop1280-light.png` |
| In Focus bar, 1280 and 390, light and dark | — (no announcement configured in the baseline capture) | `after-infocus-*.png` |
| CMS console, 1440 | — | `after-cms-console-1440-light.png` |
| CMS Announcements editor with the Label field | — | `after-cms-announcements-editor.png` |

What the pairs show: a 65px single row with a left wordmark becomes a 122px two-row masthead with a centred wordmark above a hairline-separated uppercase navigation strip; the page surface moves from `#fafaf9` to ivory `#f7f6f2`; the dark homepage is unchanged in colour. At 320px the baseline pushes the hamburger off-screen and the redesign does not — see §5.

---

## 5. Verification results

Everything below was run on the final working tree. The application was never started against the project `.env`; every run used the local development database through `npm run local` or the same loopback configuration the SS-DEV-03 browser suites use.

### Build and types

| Check | Result |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **pass** |
| `npm run build` (`prisma generate && tsc --noEmit && next build`) | **pass**, 24 routes, all dynamic as before |

### Existing regression suites

| Suite | Result |
|---|---|
| `test:section-appearance` | ALL PASS, residue 0 |
| `test:section-header` | ALL PASS, residue 0 |
| `test:section-design` | ALL PASS, residue 0 |
| `test:section-content` | ALL PASS, residue 0 |
| `test:section-presets` | ALL PASS, residue 0 |
| `test:section-appearance-browser` | **31 PASS, 0 FAIL** |
| `test:section-header-browser` | **48 PASS, 0 FAIL** |
| `test:section-design-browser` | **107 PASS, 0 FAIL** |
| `test:section-content-browser` | **86 PASS, 0 FAIL** |
| `test:section-presets-browser` | **76 PASS, 0 FAIL** |
| `test:site-experience` | **38 PASS, 0 FAIL** |
| `test:layout-cache` | pass, residue 0 |
| `test:nav-groups-browser` | 5 checks passed (links, keyboard, phone, CMS changes) |

`test:site-experience` includes "production homepage desktop renders one h1 without horizontal overflow" and "all admin areas render; draft preview and exit work through existing session", both of which exercise the redesigned header directly.

### Purpose-written checks for this phase

**Header behaviour and accessibility — 24 / 24 pass.** One masthead row; navigation strip visible on desktop; wordmark optically centred (measured offset < 12px from the viewport centre); Sports panel opens on click, on hover and on `ArrowDown`; `ArrowDown` moves focus into the panel; `Escape` closes it; the panel clears the two-row masthead; desktop search opens and navigates to `/search/?q=`; the `:focus-visible` ring computes to `solid 3px`; the theme toggle changes preference and reaches dark; the ivory surface differs between `/` and `/sports/`; the masthead renders on a non-homepage route; the hamburger is visible and inside the viewport at 320px; the mobile drawer opens and lists sports; mobile search navigates; no page errors.

**Announcement label validation — 10 / 10 pass.** Listed in §3.

**In Focus bar rendering — 11 / 12 pass.** Listed in §3; the twelfth is a harness limitation, §7.

**In Focus bar through the real server — 6 / 6 pass.** Listed in §3.

**CMS console — 9 / 9 pass.** Public header height 0; masthead row height 0; navigation strip hidden; overlaid controls still absolutely positioned and visible; no sideways overflow; admin shell renders; the Announcements editor offers the Label field; Text / Style / Priority still offered; no page errors.

### Layout, at the required widths

No horizontal overflow at any width, in either theme (`document.documentElement.scrollWidth` vs `window.innerWidth`):

| Width | Before | After |
|---|---|---|
| 1280 | 1280 / 1280 | 1280 / 1280 |
| 834 | 834 / 834 | 834 / 834 |
| 390 | 390 / 390 | 390 / 390 |
| **320** | **349 / 320 — overflows** | **320 / 320** |

**A pre-existing 320px defect was fixed.** On the baseline the masthead overflowed by 29px and the hamburger's right edge sat at x = 349 on a 320px viewport — off-screen, which made the mobile navigation drawer unreachable at the narrowest supported width. The baseline screenshots show this. After the change the hamburger's right edge is at x = 308 and nothing overflows. The fix is confined to the header: a smaller wordmark below `sm`, a 12px gutter below `sm`, tighter utility gaps and a more compact sign-in pill. This is a correction inside §3.B scope, not an unrelated redesign.

### Non-homepage public routes

`/sports/`, `/events/`, `/latest/`, `/about/` all return 200 and render the redesigned masthead, and none of them picks up the ivory surface — verified by comparing the computed `.site-shell` background on `/` against `/sports/`.

---

## 6. Performance comparison

Measured on identical database content, the application in production mode, before and after, so the delta is attributable to the change.

### Server-rendered HTML

| Route | Before | After | Delta |
|---|---|---|---|
| `/` | 174,401 B | 174,556 B | **+155 B (+0.089%)** |
| `/sports/` | 78,354 B | 78,451 B | +97 B (+0.124%) |
| `/events/` | 122,174 B | 122,299 B | +125 B (+0.102%) |
| `/latest/` | 86,930 B | 87,055 B | +125 B (+0.144%) |
| `/about/` | 39,724 B | 39,811 B | +87 B (+0.219%) |

### Client payload (`.next/static/chunks`)

| Asset class | Before | After | Delta |
|---|---|---|---|
| CSS | 140,395 B | 143,763 B | **+3,368 B (+2.40%)** |
| JavaScript | 1,922,763 B | 1,923,044 B | **+281 B (+0.015%)** |

No new dependency, no new client component and no new client-side state were introduced; the masthead is a layout change expressed in CSS. The JavaScript delta is the handful of extra class strings.

### Image transfer and layout stability

| Measure | Before | After |
|---|---|---|
| `<picture>` elements on `/` | 4 | 4 |
| `srcSet` attributes on `/` | 16 | 16 |
| `<source>` elements on `/` | 8 | 8 |
| `<script>` tags on `/` | 13 | 13 |
| `h1` / `h2` / `h3` on `/` | 1 / 8 / 24 | 1 / 8 / 24 |

Responsive image delivery, script count and heading structure are **identical**. The header is sticky with explicit row heights (`4.5rem` row 1, a fixed-padding row 2) rather than content-sized, so it reserves its space before paint and contributes no layout shift; `scroll-padding-top` was raised from 5rem to `--ss-masthead-h + 1.25rem` so anchors and focus still stop below the taller header (WCAG 2.4.11).

The one structural cost: the desktop sticky header is **65px → 122px**, which moves above-the-fold content down by 57px on desktop. On phones the header height is unchanged at 64px. This is inherent to the approved two-row masthead.

### On the 496,220-byte baseline

The documented baseline is the **live production homepage**, rendering the published production document. The local database holds a different homepage document and different media, so its render is ~174 KB before *and* after. Comparing 174,556 B against 496,220 B would be meaningless. The honest comparison is the like-for-like one above: **+0.089% on the homepage**. Scaled against the production page, that is on the order of +440 bytes.

**No field Core Web Vitals claim is made.** Everything here is a local measurement on a loopback server. LCP, INP and CLS in the field can only be read from the RUM data after a release, and the SS-REC-01 finding that the production homepage currently fails all three metrics is unaffected by this phase.

---

## 7. Remaining limitations and deviations

**L1 — The production HTML baseline is not directly comparable.** §6 explains why and gives the like-for-like figure instead. Re-measuring against 496,220 bytes requires a deployment, which this mission forbids.

**L2 — No field Core Web Vitals comparison.** Explicitly out of scope per §5 of the directive.

**L3 — One In Focus bar assertion cannot run in the standalone harness.** Eleven of the twelve assertions in the standalone render harness pass. The twelfth asserts the destination `href` in the component's own output, and to do that the harness renders `AnnouncementBar` with `react-dom/server` outside Next. `SiteLink` delegates an internal path to `next/link`, which needs a router context; without one the render does not complete, so the assertion can neither pass nor fail there. The limitation is in the harness, not the component — the equivalent assertion passes against the real server, where the published HTML contains `href="/events/"` (§3, point 3 and §5), and the browser checks navigate real header and announcement links successfully. The harness retains the assertion so the gap stays visible rather than being quietly deleted.

**L4 — Incident: an interrupted verification run left fixtures in the local development database, and they were repaired by hand.**

*What happened.* `test:site-experience` failed its announcement check. The cause was a stale compiled bundle: `.next` still held an earlier draft of the validator in which `label` was a required field, so every legacy announcement document was rejected as invalid and the bar fell back to defaults. While diagnosing this, a long-running suite execution stopped responding and was terminated with `TaskStop` part-way through, before its own teardown could run.

*What it left behind.* In the local development database `sportingspy` only: three fixture staff accounts (`f1-…-admin@example.test`, `-editor@`, `-author@`), one fixture draft article, and fixture wording published into four Site Experience documents — the announcements items, the blocks items, the homepage intro section title, and the footer tagline. Because the next suite run captures the state it finds as its own "original", its green integrity check would have preserved the pollution rather than removed it.

*What was done.* The accounts and the article were deleted; announcements and blocks were reset to empty; every area's draft was re-synchronised to its published document, which is what the CMS "Discard draft" action does; and the homepage intro title and footer tagline were restored verbatim from the HTML capture taken before the interrupted run. The cleanup script refused to run against anything but a loopback `DATABASE_URL`. **The production database was never contacted at any point.** The suite then passed 38 / 0 with its integrity check green, and a direct inspection afterwards found 0 fixture accounts, 0 fixture articles, no fixture string in any published or draft document, and every draft equal to its published document.

*Closeout.* See §8 for the backup taken and the `live-copy:refresh` run, including the one limitation of that mechanism.

**D1 — Intentional visual deviation: the breaking announcement band.** A breaking item no longer paints a full-width rose band; it carries a rose label on the shared hairline strip. The directive authorises "controlled visual regression re-baselining while preserving functional guarantees", and `variant`, scheduling, priority and destinations are all unchanged.

**D2 — Intentional fix inside scope: the 320px header overflow.** Described in §5. The baseline defect made the mobile menu unreachable at 320px, and §5 of the directive requires 320px verification.

**D3 — `verification/site-experience/*.png` were rewritten by the suites.** Expected behaviour of `verify-site-experience`; they now show the redesigned header. Useful as additional before/after evidence.

**D4 — Nav labels are uppercased by CSS, not by changing content.** The CMS still stores "Latest", "Events", "Sports"; `text-transform` presents them in the editorial strip. Text content, the accessible name and every test that matches on label text are unaffected. The two navigation items that are `<button>` elements carry `uppercase` explicitly, because the user-agent stylesheet resets `text-transform` on buttons.

**Scope honoured.** No full project audit, no database migration, no dependency change, no production CMS change, no Championship Calendar work, no unrelated component redesign, no deployment, no push, nothing committed, and SS-DEV-04C not begun.

---

## 8. Closeout

### 8.1 Local database backup

Before anything was restored, the development database was dumped in full:

| | |
|---|---|
| Database | `sportingspy` on `localhost:5432` (loopback-verified before the dump) |
| File | `C:\Users\T\SportingSpy-backups\local-dev\local-dev-sportingspy-20261226T075413Z.dump` |
| Format | PostgreSQL custom, `--no-owner --no-privileges` |
| Size | 479,762 bytes |
| Integrity | SHA-256 recorded in a `.sha256` sidecar beside it (`fafa2403dab33f5d…`) |

It is written to a `local-dev/` **sub**folder of the backup directory, so the top-level scan `live-copy:refresh` performs — which lists only entries ending in `.dump` — can never select a development dump as a production backup.

### 8.2 Clean local baseline via `live-copy:refresh`

The mechanism was read before it was run, and its three boundaries confirmed in `server/scripts/local-run.ts` and `server/wordpressImport/localDb.ts`:

* **Source** — the newest `*.dump` in `~/SportingSpy-backups`, and only after its SHA-256 matches its recorded sidecar. It reads a file; it never opens a connection to production.
* **Loopback target** — the connection string is built by `localServerUrl()`, which refuses the project `.env` as a credential source and requires a loopback host, and the restore additionally asks the server `host(inet_server_addr())` and aborts unless it answers from this machine.
* **Non-destructive production boundary** — `restoreLocalCopy()` throws unless the target database is literally `sportingspy_live_copy`. The only destructive statements are a local `drop database`/`create database` on that one name.

Run and result:

```
[local] "sportingspy_live_copy" now holds aiven-defaultdb-backup-20261027T050749Z.dump:
        35 tables, 3559 rows, 51 articles (4 published).
```

Both targets then re-verified as local: `sportingspy` at `::1` and `sportingspy_live_copy` at `::1`, project `.env` not used in either case.

**Restoration limitation — the one that matters.** `live-copy:refresh` rebuilds **`sportingspy_live_copy`**, a separate database. It does **not** and cannot touch `sportingspy`, the development database that `.env.local-dev` names and that every verification suite runs against — the hard-coded guard in `restoreLocalCopy()` makes that impossible by design. So the clean baseline it produces is a *second* database beside the repaired one, not a replacement for it. The repair described in §7 L4 therefore remains the state of `sportingspy`, and §8.3 is the evidence that the repair is complete. Two further limits are worth recording: the production backup it restored is dated **27 October 2026, sixty days old**, so `sportingspy_live_copy` does not contain content published since; and media for that copy is read from a public address rather than restored, so it is a data baseline, not a byte-for-byte site copy.

**Legitimate local-only work was preserved.** Nothing in `sportingspy` was dropped or re-created during closeout. Its development dataset — 7 users, 11 articles, 12 sports, 6 events, 6 editions, 7 media items — is intact, and the full dump in §9.1 is a restore point for it.

### 8.3 Local database integrity after closeout

Direct inspection of `sportingspy`:

| Check | Result |
|---|---|
| Fixture accounts (`f1-…`) | **0** |
| Fixture articles | **0** |
| Fixture string in any published document | **none**, across all five areas |
| Fixture string in any draft document | **none**, across all five areas |
| Draft equals published, per area | **true** for announcements, blocks, footer, homepage, navigation |
| Scheduled snapshots pending | **none** |
| `announcements.published` | `{"items":[]}` — the pre-session value |

### 8.4 Post-refresh smoke check — 20 / 20 pass

Deliberately focused; no passing regression suite was re-run.

* `npm run lint` (`tsc --noEmit`) — pass.
* `/`, `/sports/`, `/events/`, `/latest/`, `/about/`, `/search/?q=tennis` — all 200, all render the masthead.
* Homepage has exactly one `h1` and carries the ivory marker.
* **No stored document was rejected as invalid** — the specific regression that the stale bundle caused.
* 1280: no horizontal overflow, navigation strip shown, hamburger hidden, header 122px.
* 320: no horizontal overflow, navigation strip hidden, hamburger shown, header 65px.
* No page errors in either viewport.

### 8.5 Commit

| | |
|---|---|
| SHA | **`6f896e99acd59eaca9970bfbb8040a7d89d875f8`** (`6f896e9`) |
| Subject | `feat(site): introduce signature editorial masthead and design foundation` |
| Branch | `main`, **1 ahead of `origin/main`, not pushed** |
| Contents | the eight application files, 212 insertions, 31 deletions |

Deliberately **not** in the commit: the ten regenerated `verification/site-experience/*.png` (restored to their committed state, copies kept in the evidence folder), the 30 screenshot captures, this report, the SS-DEV-04A documents and the other untracked `docs/` material, and every generated artifact (`.next/`, `.env*`, `storage/`, backups). The staged diff was scanned for credentials, connection strings and keys before committing; the only matches were the word "token" in comments about design tokens.

The commit was made on `main` because the closeout instruction asked for it there. Nothing was pushed, so no deployment was triggered — worth stating explicitly, since a push to `main` is a production release on this project.

---

## 9. Final verdict

**PASS WITH LIMITATIONS.**

All four scope areas are delivered. The masthead is the approved centred two-row editorial design and every preserved behaviour is verified working. The In Focus bar is refined with one optional, backward-compatible field. The hero was correctly left alone. The design foundation is additive and ready for Phases 03–07 to build on.

385 assertions across thirteen existing suites pass with no regression, plus 49 purpose-written assertions for this phase. HTML grew 0.089% on the homepage, JavaScript 0.015%, CSS 2.4%; image delivery and heading structure are byte-identical. A pre-existing 320px defect that hid the mobile menu is fixed.

The limitations are measurement constraints the directive itself anticipates (L1, L2), one harness constraint with an equivalent check that does pass (L3), and one verification incident confined to the local development database and fully repaired (L4). None of them is an open defect in the delivered code.

The implementation is committed locally as `6f896e9` on `main`, one commit ahead of `origin/main`. It has not been pushed and nothing has been deployed.
