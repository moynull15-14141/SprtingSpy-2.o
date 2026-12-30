# SS-DEV-04F.03 — Homepage Assembly Readiness

**Baseline:** deployed commit `011af95c7d3b42979c8c712872a6fa203cd72857` (live on `origin/main`).
**Source of configuration:** SS-DEV-04F.01 Homepage Configuration Blueprint, **Revision A**.
**Date:** 2026-12-30.
**Nature of this document:** a consolidated, exact CMS assembly checklist plus a capability
verdict. **No production CMS document was modified, no code was written, nothing was
committed, pushed or deployed.**

---

## 0. What was checked, and how

The blueprint's configuration was re-verified **control by control against the deployed
source** — `types.ts`, `validate.ts`, `applicability.ts`, `presets.ts`, `DataFetcherEditor.tsx`,
`SectionContentEditor.tsx`, `SectionDesignEditor.tsx`, `editors.tsx`, `entitySelection.ts`,
`siteLayout.ts` — to answer one question: **does every field, option and limit the approved
structure needs actually exist, and does it carry the exact label written here?**

Previously accepted evidence (04B–04E suites, the 04F.01B deployment verification, the live
content inventory) was reused and **not re-run**. One read-only render of the live site through
a local server bound to the cloud database was used to confirm the current footer state.

**A correction register is in §3.** Nine labels in the blueprint do not match the CMS verbatim.
None changes the configuration; all are corrected in the checklist below, which is the one to
follow at the console.

---

## 1. Capability confirmation — the approved structure, field by field

| # | Approved requirement | CMS capability | Verified in |
|---|---|---|---|
| 1 | 12 sections on one homepage | `homepage.sections` accepts **up to 30**, ids must be unique | `validate.ts:604` |
| 2 | Featured Editorial, **4 manually curated** articles | `featured.count` is **1–4**; picker max = count max = 4; `source.mode: 'manual'` | `validate.ts:579`, `editors.tsx:78`, `DataFetcherEditor.tsx:307` |
| 3 | Tennis / Golf, **4 automatic**, one sport each | `articles.count` 1–12; `filters.sports` chip list, up to 20 slugs | `validate.ts:580`, `DataFetcherEditor.tsx:333` |
| 4 | **Independent sport-specific sections** | `articles` may be added any number of times; each carries its own `source`, filters, cards, grid and mobile | `editors.tsx:44`, `validate.ts:604` |
| 5 | Championship Calendar **configured but disabled** | `enabled` is a plain flag on every section; a disabled section is validated and stored in full | `types.ts:555` (`SectionBase`), `editors.tsx:177` |
| 6 | Iconic Global Events, **8 manually curated** | `featuredEvents.count` 1–12; `selection.eventIds` up to **24** | `validate.ts:581`, `validate.ts:235` |
| 7 | The Latest, **8 automatic** | `articles.count` 1–12, `mode: 'auto'`, `sort: 'newest'` | `validate.ts:580` |
| 8 | Sports Directory, **Hide Empty Sports** | `SportSelection.hideEmpty` + a dedicated toggle | `types.ts` (`SportSelection`), `SectionContentEditor.tsx:207` |
| 9 | Essential Sports Guides **configured but disabled** | as #5, with `filters.articleTypes` for the three categories | `DataFetcherEditor.tsx:340` |
| 10 | Editorial Commitment, **Signature Editorial** block | block type `Call to action (button)`; section `presentation: 'editorial'` + `eyebrow` | `editors.tsx:386`, `editors.tsx:118-126` |
| 11 | **Signature Editorial** on five article sections | `cards.presentation` is offered for **every** article layout, list included | `SectionDesignEditor.tsx:254`, `cardVisible` filter |
| 12 | Premium footer | tagline, notes, copyright, status text, social, columns and links all editable | `editors.tsx:276-305` |
| 13 | Presets before overrides | six presets; `presetFor()` narrows each to what the section type accepts | `presets.ts:83-141`, `presets.ts:165` |
| 14 | Page-level deduplication | `dedupe: 'page'` is the default; resolution is strictly top to bottom | `contentQuery.ts` |

**Every one of the fourteen is supported.** Four limits are worth stating because the approved
structure sits exactly on two of them:

* `featured.count` max is **4** — the approved Featured Editorial uses all four slots and has no headroom.
* `articles.count` max is **12** — 4 / 4 / 8 / 6 all fit.
* `featuredEvents.count` max is **12**, chosen-event picker max **24** — 8 fits.
* Sections max **30** — 12 fits.

---

## 2. Consolidated assembly checklist

Follow in this order. **Admin → sidebar Site Experience →** the area tabs
*Overview · Homepage · Header & Navigation · Footer · Announcements · Global Blocks · Preview / Publish*.
Saving is explicit: **Save draft** (greyed until something changes). Publish only from
**Preview / Publish**. **Keep everything in draft until the integrated preview is approved.**

Two rules apply throughout:

1. **Appearance preset first, individual overrides after.** A preset rewrites the whole group
   it owns and clears the rest. `cards.presentation` is an appearance field that **no preset
   sets**, so applying a preset clears it; re-applying a preset later clears it again.
2. The on/off control on a section row is labelled **Visible / Hidden**, not "Enabled".

---

### STEP 1 — Global Blocks → **Add block**

| Control | Value |
|---|---|
| Internal name | `Editorial Commitment` |
| **Type** | `Call to action (button)` |
| **Title** | `Independent. Informed. In Perspective.` |
| **Text** | `SportingSpy is committed to independent sports coverage, reliable sourcing, human editorial responsibility and transparent corrections. Our editorial policy explains how we research, review and publish information, including our use of AI-assisted tools.` |
| **Button** → Label / Link | `Read our editorial standards` / `/editorial-policy/` |
| **Placements** | tick **Homepage** (a block not placed on the homepage is offered to the section marked *(not placed on homepage)*) |
| Start / End | both empty |

Do this first: the Homepage block section cannot choose a block that does not yet exist.

---

### STEP 2 — Homepage sections, in final order

Add with **Add section** (type names: *Intro banner · Hero / top stories · Article list ·
Featured events · Explore by sport · Championship timeline · Global block · Ad placement*),
then drag the **☰** handle or use the move buttons to reach this order.

| # | Row label | Type | Visible |
|---|---|---|---|
| 1 | Ad placement | `adSlot` — Homepage top | **Visible** |
| 2 | Intro banner | `intro` | **Visible** |
| 3 | Hero / top stories — Featured Editorial | `featured` | **Visible** |
| 4 | Article list — Tennis | `articles` | **Visible** |
| 5 | Article list — Golf | `articles` | **Visible** |
| 6 | Ad placement | `adSlot` — Homepage middle | **Hidden** |
| 7 | Championship timeline — Championship Calendar | `editionTimeline` | **Hidden** |
| 8 | Featured events — Iconic Global Events | `featuredEvents` | **Visible** |
| 9 | Article list — The Latest | `articles` | **Visible** |
| 10 | Explore by sport — Explore Every Sport | `sportsGrid` | **Visible** |
| 11 | Article list — Essential Sports Guides | `articles` | **Hidden** |
| 12 | Global block — Editorial Commitment | `block` | **Visible** |

Order matters for content, not only for looks: deduplication resolves top to bottom, so the
two sport bands must sit **above** The Latest or the wire consumes their articles.

---

#### 2.1 — Position 1 · Ad placement (top)

**Ad placement** = `Homepage top`. Row toggle **Visible**. Nothing else is set here; whether the
slot shows anything, and its labelling and consent rules, stay in **Ad Placements** and are the
owner's. With the slot off, the section renders nothing and costs nothing.

#### 2.2 — Position 2 · Intro banner (Hero)

| Control | Value |
|---|---|
| **Eyebrow** | `The Global Sports Editorial` |
| **Headline** | `The World of Sport. In Perspective.` |
| **Text** | `Explore sports schedules, results, championship editions and essential event guides — independently researched and organised for sports fans worldwide.` |
| **Primary button** | `Explore Major Events` → `/events/` |
| **Secondary button** | `Browse All Sports` → `/sports/` |
| Banner media | keep the published hero (1672 × 941). Any replacement ≥ 1600 px wide, landscape, with alt text |
| Container | width `full`, **Space above** `None` so the banner meets the masthead |
| Mobile | set the mobile focal point so the subject stays centred at 390 px |
| Appearance preset | — the intro has its own appearance editor; section presets do not apply |

**Change from live: copy only.** The published text names motorsport, rugby and football, none
of which has live content. The approved text names no sport, so it cannot go stale.

#### 2.3 — Position 3 · Hero / top stories — **Featured Editorial**

| Control | Value |
|---|---|
| **Label (optional)** | `Featured Editorial` |
| **Hero layout** | `Lead story with secondary stories` |
| **How articles are chosen** | `I choose every article` |
| **Stories (1 main + up to 3)** | `4` |
| **Chosen articles**, in this order | 1. *French Open 2026: Roland-Garros Schedule, Players, Results & Viewing Guide* · 2. *Melbourne Cup 2025 Results: Half Yours Wins as Jamie Melham Makes History* · 3. *The Masters 2026: Rory McIlroy Wins Again, Final Results & Augusta National Recap* · 4. *World Athletics Championships Tokyo 2025: Schedule, Highlights & JAA Guide* |
| **Source used if a chosen article is unavailable** → **Source** | `Latest articles` |
| **Order** | `Newest first` |
| **Skip the first** | leave empty |
| Advanced → **Repeats elsewhere on the page** | `Never repeat anything already on the page` |
| Advanced → **When the section cannot be filled** | `Fill the gap automatically` |
| Advanced → **Do filters apply to my chosen articles?** | `Always show my chosen articles` |
| Advanced → **Empty section** | `Leave the section out of the page` |
| **'View all' link** | `View All Articles` → `/latest/` |
| **Appearance preset** | `Editorial Clean` |
| → then **Cards and items** | **Presentation** `Signature Editorial` · **Image shape** `Widescreen (16:9)` · **Summary text** on |
| → then **Grid layout** | **Grid gap** `Normal` (note: `Desktop columns` is not offered on a lead grid, by design) |
| → then **Responsive overrides** | **Mobile columns** `1 column` |

One sport each — Tennis, Racing, Golf, Athletics — so the opening block alone shows the
publication's breadth. **A manual block does not refresh itself:** re-curate when a stronger
piece publishes.

#### 2.4 — Position 4 · Article list — **Tennis Editorial**

| Control | Value |
|---|---|
| **Eyebrow** / **Title** | `Sport Focus` / `Tennis` |
| **Layout** | `Lead story + grid + list` |
| **How articles are chosen** | `Automatically` |
| **Articles** | `4` |
| **Automatic source** → **Source** | `Latest articles` |
| **Order** | `Newest first` · **Skip the first** empty |
| Advanced → **Narrow the automatic source** → **Sports** | tick `Tennis` only |
| Advanced → **Repeats elsewhere on the page** | `Never repeat anything already on the page` |
| Advanced → **When the section cannot be filled** | `Fill the gap automatically` |
| Advanced → **Empty section** | `Leave the section out of the page` |
| **'View all' link** | `All Tennis Coverage` → `/tennis/` |
| **Appearance preset** | `Editorial Clean` |
| → then **Cards and items** | **Presentation** `Signature Editorial` · **Image shape** `Widescreen (16:9)` |
| → then **Grid layout** | **Grid gap** `Normal` |
| → then **Responsive overrides** | **Mobile columns** `1 column` |

Do **not** use **Groups**: no live article is classified into a tennis group, so a group filter
returns nothing. Fills with 4 of the 8 live tennis articles.

#### 2.5 — Position 5 · Article list — **Golf Editorial**

Identical to 2.4 with these differences:

| Control | Value |
|---|---|
| **Eyebrow** / **Title** | `Sport Focus` / `Golf` |
| Advanced → **Sports** | tick `Golf` only |
| **'View all' link** | `All Golf Coverage` → `/golf/` |

**Articles = 4**, an exact fill of the five live golf articles minus the one Featured takes.

#### 2.6 — Position 6 · Ad placement (middle)

**Ad placement** = `Homepage middle`. Row toggle **Hidden**. No creative is attached; an empty
enabled slot would open a gap between the two sport bands.

#### 2.7 — Position 7 · Championship timeline — **Championship Calendar** (configured, Hidden)

| Control | Value |
|---|---|
| Row toggle | **Hidden** |
| **Eyebrow** / **Title** | `Calendar & Timetables` / `Championship Calendar` |
| **Editions per month** | `3` |
| **Selection mode** | `Automatic — fill from the query` |
| Timing tickboxes | tick **Still ahead** and **Running now**; untick **Finished** |
| **If a month has nothing in it** | `Keep the calendar and say the month is empty (default)` |
| **'View all' link** | `All Event Editions` → `/events/` |
| **Appearance preset** | `Premium Panel` |
| → then **Background and surface** | width `full`, spacing `Loose` |

**Why hidden.** `/events/` reports Upcoming **0** · Happening now **0**; all four live editions
are finished golf editions. A timeline restricted to upcoming and running resolves to nothing.

**Enable when** ≥ 3 editions are `upcoming` or `active`, each with a complete start and end
date, across ≥ 2 months — then set the row to **Visible** and check the Unified Visual Preview
before publishing.

#### 2.8 — Position 8 · Featured events — **Iconic Global Events**

| Control | Value |
|---|---|
| **Eyebrow** / **Title** | `Permanent Sporting Institutions` / `Iconic Global Events` |
| **Items** | `8` |
| **Selection mode** | `Manual — only the items I choose` |
| **Event pool** | `Any visible event` |
| **Chosen events**, in this order | 1. The Masters Tournament · 2. French Open · 3. IRONMAN World Championship · 4. World Athletics Championships · 5. The Open Championship · 6. Australian Open · 7. IRONMAN 70.3 World Championship · 8. BMW Berlin Marathon |
| **Order** | **not offered in manual mode** — the picker's order *is* the page order (see §3, C2) |
| **Never show these events** | leave empty |
| **If a chosen event cannot be shown** | `Replace it from the query (default)` |
| **If the section ends up empty** | `Hide the section (default)` |
| **'View all' link** | `All Permanent Events` → `/events/` |
| **Appearance preset** | `Dark Feature` |
| → then **Cards and items** | **Presentation** `Classic information cards` · **Description** on · **Venue** on |
| → then **Grid layout** | **Desktop columns** `4 columns` · **Grid gap** `Normal` |
| → then **Responsive overrides** | **Mobile columns** `2 columns` |

**The unverified `featured` flag cannot affect this.** Chosen events are looked up through
`eventPickWhere(ids)` = `visibleEventWhere({ id: { in: ids } })` — **public visibility only**.
The `featured` scope applies solely to the automatic candidate query. Setting **Event pool** to
`Any visible event` removes the flag from the replacement path too, so a pick that is later
unpublished is replaced from the full pool of 28.

**Classic cards at launch, as approved.** Exactly 1 of 28 live events has Media Library artwork;
an overlay band would be one photograph and seven typographic plates.

**Preset caution.** `Dark Feature` carries `cards.variant: 'standard'`, an article value. On an
event section the preset system narrows it away, leaving no Presentation, which resolves to
classic — the wanted result. **Confirm Presentation after the preset, never before.**

#### 2.9 — Position 9 · Article list — **The Latest**

| Control | Value |
|---|---|
| **Eyebrow** / **Title** | `Editorial Wire` / `The Latest` |
| **Layout** | `Card grid` |
| **How articles are chosen** | `Automatically` |
| **Articles** | `8` |
| **Automatic source** → **Source** | `Latest articles` · **Order** `Newest first` |
| **Skip the first** | **leave empty** |
| Advanced → **Repeats elsewhere on the page** | `Never repeat anything already on the page` |
| Advanced → **When the section cannot be filled** | `Fill the gap automatically` |
| Advanced → **Empty section** | `Leave the section out of the page` |
| **'View all' link** | `View All Articles` → `/latest/` |
| **Appearance preset** | `Editorial Clean` |
| → then **Cards and items** | **Presentation** `Signature Editorial` · **Image shape** `Landscape (4:3)` · **Summary text** **off** |
| → then **Grid layout** | **Desktop columns** `4 columns` · **Grid gap** `Normal` |
| → then **Responsive overrides** | **Mobile columns** `2 columns` |

**This is the live "New section" renamed — do not add a second article list.**
**Do not set "Skip the first".** The resolver applies the offset to this section's own query
*before* deduplication by design, so the two never compound; the offset would simply become
wrong the moment a section above changed its count. Deduplication alone does the work.

#### 2.10 — Position 10 · Explore by sport — **Sports Discovery Directory**

| Control | Value |
|---|---|
| **Eyebrow** / **Title** | `Comprehensive Coverage` / `Explore Every Sport` |
| **Selection mode** | `Automatic — fill from the query` |
| **Order** | `Most articles first` |
| **Maximum tiles** | leave empty (No limit) |
| **Hide sports with no published articles and no visible events** | **ON** |
| **Never show these sports** | leave empty |
| **If the section ends up empty** | `Hide the section (default)` |
| **'View all' link** | `Full Sports Directory` → `/sports/` |
| **Appearance preset** | `Editorial Clean` |
| → then **Cards and items** | **Tagline** on · **Event count** on · **Article count** on |
| → then **Grid layout** | **Desktop columns** `4 columns` · **Grid gap** `Tight (16px)` |
| → then **Responsive overrides** | **Mobile columns** `2 columns` |

Renders **5 tiles**: Tennis (14 events / 8 articles), Golf (5/5), Athletics (5/5), Triathlon
(4/4), Racing (0/2).

**This is COR-04E-02 applied as approved, and it is a presentation choice affecting this
section only.** All 15 sports keep `isVisible: true`. Nothing is hidden through Sports
administration. Sitemap, indexing and public eligibility are unchanged: a sport left out of this
grid keeps its hub at `/{sport}/`, stays crawlable and stays reachable from `/sports/`.

Do **not** use `Compact News` here — it switches the tagline off.

#### 2.11 — Position 11 · Article list — **Essential Sports Guides** (configured, Hidden)

| Control | Value |
|---|---|
| Row toggle | **Hidden** |
| **Eyebrow** / **Title** | `Reference Library` / `Essential Sports Guides` |
| **Layout** | `Card grid` · **Articles** `6` |
| **How articles are chosen** | `Automatically` · **Source** `Latest articles` |
| Advanced → **Categories** | `Event Guide`, `How to Watch`, `History` |
| Advanced → policies | `Never repeat anything already on the page` · `Fill the gap automatically` · `Leave the section out of the page` |
| **'View all' link** | `All Articles` → `/latest/` |
| **Appearance preset** | `Editorial Clean` |
| → then **Cards and items** | **Presentation** `Signature Editorial` (stored now, so the section is complete the day it is shown) |
| → then **Grid layout** | **Desktop columns** `3 columns` |

**Why hidden.** 18 of 24 live articles sit in these three categories and the four visible article
sections consume 20 articles; only three guide-category articles would remain, all triathlon.
**Show it when** ≥ 6 guide-category articles sit outside the sections above it — in practice
around 32+ published articles.

#### 2.12 — Position 12 · Global block — **Editorial Commitment**

| Control | Value |
|---|---|
| **Block (only blocks placed on the homepage appear)** | `Editorial Commitment` |
| **Presentation** | `Signature Editorial statement` |
| **Eyebrow (optional)** | `Our Editorial Commitment` |
| **Appearance preset** | `Premium Panel` |
| → then **Background and surface** | **Surface** `Subtle` · **Padding** `Spacious` · width `contained` |
| → then **Responsive overrides** | **Mobile inner padding** `Compact` |

**Presentation and Eyebrow are content fields on the section, not appearance** — a preset and a
reset both leave them alone (verified for every preset at 04E). A block section has no Cards or
Grid panel, by design. No copy is hardcoded: the heading, statement and button come from the
block; the eyebrow and the dress come from the section.

---

### STEP 3 — Footer area

| Control | Value |
|---|---|
| **Sports Hubs column** | **Remove** the existing automatic column (removable — its only link, *All 12+ Sports →*, is not a system link), then **Add column** → **Column title** `Sports Hubs` → **Add link** six times: `Tennis` → `/tennis/` · `Golf` → `/golf/` · `Athletics` → `/athletics/` · `Triathlon` → `/triathlon/` · `Racing` → `/racing/` · `All Sports` → `/sports/`. Move it back to first position |
| Column 2 — **Editorial** | unchanged: Permanent Events Index · Latest Editorial Articles · Search & Reference · About SportingSpy · Contact Editorial Bureau. **Add nothing for FAQ** — `/faq/` is 404 and is already absent from the live footer |
| Column 3 — **Legal & Standards** | unchanged, including the **Privacy choices** control |
| **Tagline** | `SportingSpy is an independent multi-sport editorial publication covering major sporting events, championship editions, schedules, results and essential guides.` |
| Notes | keep both: `Independent multi-sport editorial publication.` · `Manual journalistic curation · No automated live score feeds.` |
| **Copyright line** | `© 2026 SportingSpy. All rights reserved.` |
| **Status text** | `Editorial System Online` — keep |
| Social — **Show** | **Set Show OFF on all four profiles** (Twitter/X, Bluesky, YouTube, Instagram), per the owner decision at closeout. Keep the stored **Profile URL** values; do not delete them and do not add a profile that does not exist. Show may be switched back on per profile once that account is confirmed |

**Why the column is rebuilt rather than retuned.** The automatic column renders
`sports.slice(0, sportsCount)` over `getNavSports()` — visible sports in admin order. The live
six are **AFL, Combat Sports, Tennis, Football, Golf, Basketball**; four are empty. The validator
requires `sportsCount` to be **1–20**, so 0 is not a way to switch it off, and **the CMS offers
no control to change a column's `kind`** — a column added with **Add column** is always a links
column. All six approved destinations return 200 and five are in the sitemap.

**What it costs, stated:** the column stops updating itself. When a sport publishes its first
article, someone must add its link. The alternative — reordering sports in Sports administration
— is a **global** change that would also reorder `/sports/`, the header sports menu and the
directory. **Global visibility and global order are both preserved by this route.**

Publishing navigation and footer requires the **Admin** role.

### STEP 4 — Header & Navigation, Announcements

**No change in either.** Navigation stays as published (Latest · Events · Sports · Search, all
200). No announcement is authored, and none should be invented; author one when a real, dated,
verified moment exists.

### STEP 5 — Preview / Publish

Open the Unified Visual Preview at desktop and at 390 px, confirm the section order, that all
four Signature Editorial sections carry the dress, that the events band is the dark full-bleed
row, that the directory shows five tiles, and that the two hidden sections are absent. **Then
hand it to the owner. Do not publish without approval.**

---

## 3. Correction register — blueprint wording vs the CMS verbatim

None of these changes the configuration; each changes what you look for on screen. The checklist
above already uses the verified wording.

| # | Blueprint wrote | The CMS shows | Where |
|---|---|---|---|
| C1 | "Enabled / disabled" | **Visible / Hidden** on the section row | `editors.tsx:177` |
| C2 | Events: Order = `My chosen order` | **The Order control is not rendered in manual mode at all.** It is unnecessary: manual picks are placed in the stored order, so the picker's order *is* the page order | `SectionContentEditor.tsx:150`, `entitySelection.ts:105-112` |
| C3 | Events: `I choose every event` | **`Manual — only the items I choose`** | `SectionContentEditor.tsx:40` |
| C4 | Featured: "Count" | **`Stories (1 main + up to 3)`** | `editors.tsx:79` |
| C5 | Article list: "Items" | **`Articles`** ("Items" is the Featured events label) | `editors.tsx:88`, `editors.tsx:97` |
| C6 | Articles: fallback `Replace it from the query` | **`Fill the gap automatically`**. (`Replace it from the query (default)` is the *events / editions* wording) | `DataFetcherEditor.tsx:240`, `SectionContentEditor.tsx:60` |
| C7 | Articles: dedupe `page` | **`Never repeat anything already on the page`** | `DataFetcherEditor.tsx:235` |
| C8 | Articles: manual filtering `independent` | **`Always show my chosen articles`** | `DataFetcherEditor.tsx:245` |
| C9 | Events / sports: empty `leave unset` | **`Hide the section (default)`**; articles use **`Leave the section out of the page`** | `SectionContentEditor.tsx:281`, `DataFetcherEditor.tsx:377` |

One further clarification, not an error: on an **event** section the control labelled
**Presentation** is `cards.variant` (`Classic information cards` / `Premium image overlay`); on
an **article** section **Presentation** is `cards.presentation` (`Classic cards` /
`Signature Editorial`) and `cards.variant` appears separately as **Card style**, offered only on
a card grid. The approved configuration uses each correctly.

---

## 4. Genuine gaps, defects and owner decisions

Only items that are real are listed. Nothing here blocks assembly.

**G1 — CMS limitation, workaround verified. Footer column `kind` cannot be changed.**
There is no control to turn a `sports` column into a `links` column, and `sportsCount` cannot
select by content. The approved outcome is reachable in the CMS: remove the automatic column
(permitted — no system link) and add an explicit six-link column. The cost is the manual
maintenance step recorded in STEP 3. **Not a blocker. No code change is required.**

**G2 — Cosmetic only. The events "Order" control disappears in manual mode.**
Correct behaviour, not a defect: chosen order is honoured by the resolver. The blueprint's
instruction to set "My chosen order" is withdrawn as unreachable and unnecessary.

**D1 — DECIDED at closeout. Unverified social profiles are switched off.**
The live footer renders anchors to `twitter.com/SportingSpy`, `bsky.app/profile/sportingspy.com`,
`youtube.com/@SportingSpy` and `instagram.com/SportingSpyOfficial`. Blueprint §5.13 assumed
**Show** was already off on all four — that assumption was wrong about the current state.
**Owner decision: disable all four in the proposed launch configuration.** STEP 3 now specifies
**Show OFF** on each, with the stored Profile URLs kept intact, so any profile can be switched
back on individually once that account is confirmed. No profile has been added or invented, and
nothing was changed in production — this is the proposed configuration, to be applied during
assembly. **No longer an open item.**

**D2 — Optional, not required. `/editorial-policy/` is not linked from the footer.**
It returns 200 with `noindex, follow`, and after assembly the Editorial Commitment block is the
only route to it from the homepage. Adding an `Editorial Policy` → `/editorial-policy/` link to
the **Legal & Standards** column is a one-line config change if the owner wants it.

**D3 — Unchanged from the blueprint.** `/faq/` is 404 and is already absent from the live
footer; no FAQ link is to be added. Advertisement slot states, consent and privacy controls are
untouched, and the footer's **Privacy choices** control is preserved exactly.

**Still unverified, and still outside what read-only access can settle:** the live state of the
`HOMEPAGE_TOP` advertisement slot, `SportEvent.featured` flags (made irrelevant by the manual
event selection), and the stored draft/scheduled CMS versions. These were unverified at 04F.01
and remain so; none of them blocks assembly.

---

## 5. Verdict

### **READY FOR CMS ASSEMBLY**

The deployed CMS supports the complete approved Signature Editorial V4.0 structure, including
the independent sport-specific editorial sections. All fourteen structural requirements are
supported by existing controls, every count sits inside its validator range, and every option
the checklist names exists in the deployed build.

* **Blocking defects: none.**
* **Missing capabilities: none that prevent the approved outcome.** One limitation — the footer
  column `kind` is not editable — has a verified in-CMS workaround with a stated maintenance cost.
* **Development required: none.**
* **Before publishing:** settle **D1** (social profiles) and approve the integrated preview.

Nine blueprint labels have been corrected to the CMS verbatim (§3) and one blueprint instruction
withdrawn as unreachable and unnecessary (§3 C2 / §4 G2). The configuration itself is unchanged
from the approved Revision A.

**Stopped for owner approval.** No production CMS document was modified, no code was written,
nothing was committed, pushed or deployed. SS-DEV-04F.04 has not been started.

---

## 6. Closeout — owner decisions recorded

**Owner review: ACCEPTED — READY FOR CMS ASSEMBLY** (2026-12-30).

| Decision | Status in this document |
|---|---|
| Local development server stopped gracefully | Done. Nothing listens on port 3000 |
| Retain the completed configuration checklist | This document is retained, uncommitted and untracked |
| Disable unverified social profiles in the proposed launch configuration | Applied — STEP 3 and §4 D1; **Show OFF** on all four, Profile URLs kept |
| Retain the approved explicit-link footer strategy | Unchanged — STEP 3 and §4 G1 stand as written |
| Keep Championship Timeline disabled until suitable content exists | Unchanged — §2.7, with its documented enable condition |
| Keep Essential Sports Guides disabled until suitable content exists | Unchanged — §2.11, with its documented enable condition |

Production data, CMS documents, source code, environment configuration and infrastructure were
not modified. No further audit, testing, development, commit, push or deployment was performed.

**SS-DEV-04F.03 is closed.** The next mission is not started.
