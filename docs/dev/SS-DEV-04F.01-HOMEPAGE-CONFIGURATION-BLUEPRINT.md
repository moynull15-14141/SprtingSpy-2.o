# SS-DEV-04F.01 — Actual Content Inventory & Homepage Configuration Blueprint

**Project:** SportingSpy v2.0
**Programme:** Signature Editorial V4.0 — Phase 06 of 07
**Approved baseline:** `011af95c7d3b42979c8c712872a6fa203cd72857`
**Prepared:** 2026-12-27 · **Revision A (SS-DEV-04F.01A corrections applied):** 2026-12-27
**Status:** read-only planning. No code, no stored document, no production change.

---

## 0A. Revision A — correction summary

Six corrections were required at conditional approval. All six are applied. The verified
inventory of §2 is reused unchanged; no research was repeated.

| # | Correction | What changed |
|---|---|---|
| **C1** | Configure `cards.presentation: 'editorial'` explicitly | **Presentation = `Signature Editorial`** is now specified for Featured, The Latest, Tennis, Golf **and** the disabled Guides section, each stated as an override applied **after** its appearance preset (§5.4, §5.5, §5.8, §5.9, §5.11, §5.0) |
| **C2** | Four manually curated Featured articles, automatic Latest | Featured becomes **manual, 4 named articles**; The Latest stays automatic. Allocation fully recomputed — **Golf rises from 3 to 4** because Featured now takes only one golf article. 20 of 24 placed, zero repeats, no underfilled section (§5.4, §7) |
| **C3** | Eight manually curated events, no dependence on featured flags | Events becomes **manual, 8 named events — 2 each from Tennis, Golf, Athletics, Triathlon**. Verified in code: chosen events pass through `eventPickWhere`, which gates on public visibility only, so the unverified `featured` flag is bypassed. Classic cards retained (§5.7) |
| **C4** | Footer sports recommendation was wrong | **Withdrawn.** Reducing `sportsCount` 6 → 5 selects the first five sports in admin order — AFL, Combat Sports, Tennis, Football, Golf — four of which are empty. Replaced with explicit links, after verifying the column model and the CMS controls (§5.13, D10) |
| **C5** | Totals, percentages and contradictions | Allocation totals and sport percentages recomputed and reconciled; a consolidated **unverified register** added (§0B); edition artwork, advertisement, announcement, social and stored-document claims corrected to what was actually observed |
| **C6** | Editorial copy | Hero, Editorial Commitment, footer tagline and copyright replaced with the approved wording. **The speculative French Open 2027 announcement is removed** and no announcement is authored (§5.2, §6) |

Additions required with the corrections:

* **§11A — SS-DEV-04F.01B controlled deployment gate**, inserted before any production CMS
  assembly. Deployment requires separate explicit owner authorization.
* **All configuration stays in draft** until an integrated preview is reviewed and the owner
  approves. The 04F.02–04F.05 responsibilities are otherwise unchanged (§11).

Preserved exactly as approved: the disabled Championship Calendar, the disabled Essential
Sports Guides, the four unconfirmed social profiles (all left hidden), and every existing
advertisement and privacy control.

---

## 0. How this was prepared, and what it is allowed to claim

| Source | Access used | Trust |
|---|---|---|
| Approved design specification and blueprint | `docs/dev/SS-DEV-04A-*` | authoritative for design intent |
| Completion reports 04B–04E | `docs/dev/SS-DEV-04{B,C,D,E}-COMPLETION-REPORT.md` | authoritative for implemented capability |
| Field, validator and resolver behaviour | the repository at the approved baseline | authoritative |
| **Local** content | read-only Prisma reads against the local development database | authoritative for *local* only |
| **Live** content | public pages and sitemaps on `https://sportingspy.com` | authoritative for what the public can see |
| Live *stored* CMS documents and private fields | **not accessed** | **unverified** |

The production database was not contacted and no admin session was opened. The temporary
read-only inventory scripts were deleted after the run; the working tree carries no change
from this mission.

### 0B. Unverified register — what this blueprint does **not** know

Every item below is unknown because it lives in a stored document or a private field that
no public surface exposes. **No recommendation in §5 depends on any of them being a
particular value**, and each is paired with the decision that removes the dependency.

| Unverified | Why it cannot be read | How the blueprint avoids depending on it |
|---|---|---|
| `Article.featured` flags | no public surface; no `featured` section renders live | Featured is **manual** — four articles named by title (C2) |
| `SportEvent.featured` flags | same | Events is **manual** — eight events named; chosen picks bypass scope (C3) |
| Live stored homepage / footer / navigation / announcements / blocks documents | not public | every row of §5 states its own target value and the observable live behaviour it changes, not a diff against an unseen document |
| Whether any announcement exists, disabled or out of window | none renders | **no announcement is authored** (C6); the area is left as published |
| Whether any Global Block exists | none renders | the Editorial Commitment block is authored fresh |
| Live `AdSlotConfig.enabled` / creative per slot | no ad markup renders on the homepage | `ad-top` section enabled, the **slot's own flag left to the owner**; `ad-middle` disabled (D9) |
| Live social `enabled` flags | the four URLs appear in the page's serialized payload but **no social row renders**, so they are configured and not shown | all four stay hidden until the accounts are confirmed (D5) |
| **Live edition featured images** | the four editions are not individually probed; the local figure does not transfer | the Championship Calendar is disabled, so no recommendation needs them (§8) |
| Butterfield Bermuda 2025 edition dates | not shown in the public "Recently completed" block | not needed while the calendar is disabled |
| Live Media Library totals and `copyrightReview` states | not public | only the **event-level** artwork question matters, and that was probed directly (§2.3) |
| Live event and article **ids** | not public | every manual pick is named by **title or slug**; the picker stores the id (§5.4, §5.7) |

---

## 1. The finding that governs the whole of 04F

**Production is four commits behind `main`. SS-DEV-04B, 04C, 04D and 04E are not deployed.**

```
main        011af95  feat(homepage): enhance global events and sports discovery   (04E)
            a80be56  feat(homepage): add championship edition timeline             (04D)
            42a6cd9  feat(homepage): add signature editorial article presentation  (04C)
            6f896e9  feat(site): introduce signature editorial masthead …          (04B)
origin/main 329ed31  fix(homepage): keep the shared section renderer server-rendered
```

The live homepage confirms it: not one `data-presentation`, `data-variant` or
`editionTimeline` attribute appears in the served HTML, and the masthead is pre-04B chrome.

**Consequence.** Every capability this blueprint configures — the signature masthead, the
editorial article presentation (**now used by five sections**, C1), the Championship
timeline section type, the event overlay, the editorial Global Block presentation and
eyebrow, the refined directory and footer — exists only in code production does not run. A
production CMS that does not know these fields will not offer the controls, and a document
carrying them would be rejected by the deployed validator.

**Therefore the configuration in §5 cannot be applied to production before `main` is
deployed.** Revision A formalises this as the **SS-DEV-04F.01B controlled deployment
gate** (§11A). Deployment is a separate owner authorization and is not requested here.

---

## 2. Verified content inventory — LIVE (authoritative)

Read 2026-12-27 from `sportingspy.com` public pages and sitemaps. Unchanged by Revision A
except where a claim was corrected for accuracy.

### 2.1 Published articles — 24

`/sitemaps/articles-1.xml` lists 24 URLs; `/latest/` paginates to exactly the same 24.

| Sport | Published | Share of inventory |
|---|---|---|
| Tennis | 8 | 33.3 % |
| Golf | 5 | 20.8 % |
| Athletics | 5 | 20.8 % |
| Triathlon | 4 | 16.7 % |
| Racing | 2 | 8.3 % |
| **Total** | **24** | **100 %** |

| Article type (category) | Count |
|---|---|
| Event Guide | 15 |
| General Information | 3 |
| Update | 2 |
| How to Watch | 2 |
| Results | 1 |
| History | 1 |

**No article is assigned to a discipline/group** in any public listing. Groups exist as
destinations (§2.5) but carry no editorial, so a group-filtered section would be empty.

**All 24 have a featured image that renders** — 24 of 24 with a derived WebP source set
(§2.6). None is broken or missing.

**Publication dates** run 26 Oct 2026 → 24 Dec 2026. All 24 fall inside 90 days of today, so
a `publishedWithinDays: 90` filter would not reduce the pool now — but it would silently
empty sections in February. §5 leaves it unset.

Newest-first order, which is what every automatic section resolves against:

| # | Date | Sport | Category | Article | Read |
|---|---|---|---|---|---|
| 1 | 24 Dec 2026 | Racing | Update | Melbourne Cup 2025 Results | 26 min |
| 2 | 23 Dec 2026 | Racing | Update | Japan Cup 2025 Results | 28 min |
| 3 | 8 Nov 2026 | Golf | Event Guide | Butterfield Bermuda 2025 | 8 min |
| 4 | 8 Nov 2026 | Golf | Event Guide | Presidents Cup 2026 | 10 min |
| 5 | 8 Nov 2026 | Golf | How to Watch | The Open Championship 2026 | 10 min |
| 6 | 8 Nov 2026 | Golf | How to Watch | The Masters 2026 TV Schedule | 10 min |
| 7 | 8 Nov 2026 | Golf | Results | The Masters 2026 Final Results | 10 min |
| 8 | 5 Nov 2026 | Tennis | Event Guide | Nordic Open 2025 | 8 min |
| 9 | 5 Nov 2026 | Tennis | Event Guide | Davis Cup Finals 2024 | 9 min |
| 10 | 5 Nov 2026 | Tennis | Event Guide | Australian Open 2025 | 10 min |
| 11 | 5 Nov 2026 | Tennis | Event Guide | Paris Masters 2025 | 10 min |
| 12 | 4 Nov 2026 | Tennis | Event Guide | Miami Open 2026 | 9 min |
| 13 | 4 Nov 2026 | Tennis | Event Guide | BNP Paribas Open 2026 | 10 min |
| 14 | 4 Nov 2026 | Tennis | Event Guide | US Open Tennis 2026 | 11 min |
| 15 | 30 Oct 2026 | Tennis | Event Guide | French Open 2026 | **17 min** |
| 16 | 30 Oct 2026 | Athletics | Event Guide | World Athletics Championships Tokyo 2025 | 11 min |
| 17 | 30 Oct 2026 | Athletics | Event Guide | Sydney Marathon 2026 | 13 min |
| 18 | 29 Oct 2026 | Athletics | History | Chicago Marathon 2025 | 11 min |
| 19 | 29 Oct 2026 | Triathlon | Event Guide | IRONMAN 70.3 World Championship 2025 (Marbella) | 9 min |
| 20 | 28 Oct 2026 | Athletics | General Information | TCS New York City Marathon 2025 | 9 min |
| 21 | 26 Oct 2026 | Athletics | General Information | BMW Berlin Marathon 2025 | 7 min |
| 22 | 26 Oct 2026 | Triathlon | Event Guide | World Triathlon Championship Finals 2025 | 11 min |
| 23 | 26 Oct 2026 | Triathlon | Event Guide | IRONMAN World Championship 2025 (Nice) | 10 min |
| 24 | 26 Oct 2026 | Triathlon | Event Guide | IRONMAN 70.3 World Championship 2024 (Taupō) | 10 min |

**Lead editorial candidates**, by depth, subject and sport spread: **#15** French Open 2026
(17 min, the deepest piece on the site), **#1** Melbourne Cup 2025 Results (26 min, newest,
a result story), **#7** The Masters 2026 Final Results (a major's result), **#16** World
Athletics Championships Tokyo 2025 (the flagship athletics event). Revision A curates
exactly these four into Featured (§5.4) — four sports, four different reasons to lead.

**Evergreen guides.** 15 Event Guides + 2 How to Watch + 1 History = **18** guide-shaped
articles; 15 are Event Guides, which is the duplication pressure analysed in §7.4.

### 2.2 Publicly eligible events — 28

`/events/` reports **"All Sports (28)"** and paginates to 28 distinct event hubs.

| Sport | Events |
|---|---|
| Tennis | 14 |
| Athletics | 5 |
| Golf | 5 |
| Triathlon | 4 |
| **Total** | **28** |

**Racing has 0 events** despite 2 articles. Every other sport has 0.

The live band renders the alphabetically first eight of all 28 (ATP Finals → Davis Cup),
consistent with an unnarrowed pool. The `featured` flag itself is **unverified** (§0B) and
Revision A removes all dependence on it (§5.7).

### 2.3 Events with eligible, deliverable artwork — **1 of 28**

Probed by reading each of the 28 event hubs' `og:image`, which the event page derives from
the event's own featured image.

| Artwork state | Events | Overlay photography? |
|---|---|---|
| Media Library item with stored bytes (R2) | **1** — `triathlon/ironman-70-3-world-championship` | **yes** |
| Legacy URL-only image (`/src/assets/images/…`, HTTP 200, real JPEG) | **2** — `golf/the-masters`, `tennis/french-open` | **no** |
| No featured image at all | **25** | no |

The overlay resolves its photograph from `SportEvent.featuredMediaId` — a Media Library
relation — and nothing else. A legacy URL in `featuredImage` is not a Media Library item,
so those two fall back to the editorial plate exactly like the 25 with none.

**An eight-card overlay band today would render 1 photograph and 7 editorial plates.** Two
of the eight events Revision A curates are among the three with any artwork, which does not
change the conclusion.

### 2.4 Event editions — 4, all finished

`/events/` reports **Upcoming (0) · Happening now (0) · Past (4)**.

| Edition | Sport | Status | Start | End | Venue | Dates complete? |
|---|---|---|---|---|---|---|
| Presidents Cup 2026 | Golf | Past | 22 Sep 2026 | 27 Sep 2026 | Medinah Country Club, Course No. 3 | yes |
| The 154th Open Championship (2026) | Golf | Past | 16 Jul 2026 | 19 Jul 2026 | Royal Birkdale Golf Club | yes |
| The Masters 2026 | Golf | Past | 9 Apr 2026 | 12 Apr 2026 | Augusta National Golf Club | yes |
| Butterfield Bermuda Championship 2025 | Golf | Past | not published in the public recent block | — | — | **unverified** |

All four are **golf**, and **there is not one upcoming or running edition anywhere on the
site**.

**Corrected (C5):** whether these editions carry featured images is **unverified**. The
earlier statement that "4 editions carry images" was a local-database figure and does not
transfer to production. Nothing in the recommended configuration depends on it, because the
Championship Calendar is disabled.

### 2.5 Sports — 15 visible, 5 with content

From the live homepage directory, in its current order, with the counts the tiles print:

| # | Sport | Events | Articles | Has content |
|---|---|---|---|---|
| 1 | AFL | 0 | 0 | — |
| 2 | Combat Sports | 0 | 0 | — |
| 3 | **Tennis** | 14 | 8 | ✔ |
| 4 | Football | 0 | 0 | — |
| 5 | **Golf** | 5 | 5 | ✔ |
| 6 | Basketball | 0 | 0 | — |
| 7 | **Athletics** | 5 | 5 | ✔ |
| 8 | Rugby | 0 | 0 | — |
| 9 | Hockey | 0 | 0 | — |
| 10 | Netball | 0 | 0 | — |
| 11 | Rodeo | 0 | 0 | — |
| 12 | Curling | 0 | 0 | — |
| 13 | **Triathlon** | 4 | 4 | ✔ |
| 14 | American Football | 0 | 0 | — |
| 15 | **Racing** | 0 | 2 | ✔ |

Counts reconcile exactly: 28 events, 24 articles. **Ten of fifteen tiles are entirely
empty**, and the first two a reader meets — AFL and Combat Sports — are among them. Every
sport carries a tagline.

**This order is `Sport.order` and it is what the footer's automatic sports column also
reads** (`getNavSports()` → `isVisible: true`, `orderBy: { order: 'asc' }`). That is the
fact behind correction C4.

The sitemap lists only the five sports with content, so empty sports are already outside
the submitted surface; they remain visible and reachable.

**Groups (disciplines) — 11 live destinations** from the pages sitemap:
`athletics/road-running`, `athletics/track-field`, `racing/horse-racing`,
`tennis/grand-slam`, `tennis/team-tennis`, `tennis/atp-wta-tour`, `tennis/olympic-tennis`,
`tennis/atp-finals`-adjacent group routes, `triathlon/ironman`, `triathlon/ironman-70-3`,
`triathlon/world-triathlon`. **No published article is classified into any of them.**

### 2.6 Homepage hero media, and the media pipeline in production

The live hero renders a stored Media Library image, `1672 × 941`, from Cloudflare R2 with a
full derived set:

```
…/2026/10/b42489eb-…/w400.webp 400w, w800.webp 800w, w1600.webp 1600w, w1672.webp 1672w
src fallback: …/original.png        sizes="100vw"   loading="eager" fetchPriority="high"
```

**Production does derive WebP variants.** The overlay's responsive delivery will therefore
work the moment artwork exists — the constraint in §2.3 is artwork, not plumbing.

Media host: `https://pub-a665cc83c25448ac8fbbef32d3204a7f.r2.dev`. Local serves `/media`
from disk; the difference is environmental and needs no action.

### 2.7 Announcements and Global Blocks — nothing in use

The live homepage renders **no announcement bar** and **no Global Block**. Whether any exist
disabled or out of window is **unverified** (§0B).

**Corrected (C6):** Revision A authors **no announcement at all**. The earlier draft
proposed a French Open 2027 strip; no 2027 edition, date or article exists to support it, so
it was speculative and is withdrawn. The Announcements area is left exactly as published.

### 2.8 Navigation and footer, as published

**Header navigation** — four items: `Search` (icon, mobile), `Latest`, `Events`, `Sports`
(sports menu), plus the Phase U reader `Sign in` control.

**Footer** — three enabled columns, rendering:

| Column | `kind` | Title | Contents |
|---|---|---|---|
| `sports` | **`sports`, `sportsCount: 6`** | Sports Hubs | the first **6** sports in `Sport.order` — AFL, Combat Sports, Tennis, Football, Golf, Basketball — then the explicit link `All 12+ Sports →` |
| `editorial` | `links` | Editorial | Permanent Events Index · Latest Editorial Articles · Search & Reference · About SportingSpy · Contact Editorial Bureau |
| `legal` | `links` | Legal & Standards | Privacy Policy · Privacy choices · Terms of Service · DMCA & Copyright |

Brand block: wordmark `SportingSpy`, the long tagline, and two notes — *"Independent
multi-sport editorial publication."* and *"Manual journalistic curation · No automated live
score feeds."* Copyright line: `Copyright © 2026 Sporting Spy`. Status text: `Editorial
System Online`.

**Social profiles — configured, none rendered.** Four URLs appear in the page's serialized
payload — `twitter.com/SportingSpy`, `bsky.app/profile/sportingspy.com`,
`youtube.com/@SportingSpy`, `instagram.com/SportingSpyOfficial` — and **no social row
renders**, so they are configured and hidden. Their stored `enabled` flags are
**unverified** (§0B); the observable fact is that nothing shows, and Revision A keeps it
that way.

No FAQ link renders, because the global FAQ page is off (`/faq/` is **404**) and the layout
strips `/faq/` links while it is.

Three defects are visible in the published footer, all copy:

1. the tagline contains a grammatical error — *"we keep fans try to informed"*;
2. the tagline advertises *"Rugby, Golf, football, marathon, tennis"* — rugby and football
   have **no content at all**;
3. `All 12+ Sports →` understates the 15 sports now visible.

### 2.9 Editorial policy and trust destinations

| Destination | HTTP | Indexing | Fit for a homepage CTA |
|---|---|---|---|
| `/editorial-policy/` | **200** | **`noindex, follow`** | yes — the Editorial Commitment target |
| `/about/` | 200 | indexable | yes |
| `/contact/` | 200 | indexable | yes |
| `/privacy-policy/` | 200 | indexable | yes (footer) |
| `/terms-and-conditions/` | 200 | indexable | yes (footer) |
| `/dmca/` | 200 | indexable | yes (footer) |
| `/sports/`, `/events/`, `/latest/`, `/search/` | 200 | indexable | yes |
| `/tennis/`, `/golf/`, `/athletics/`, `/triathlon/`, `/racing/` | 200 | indexable (all five in the sitemap) | yes — the footer links of §5.13 |
| `/faq/` | **404** | — | **no** |
| `/editorial-standards/`, `/corrections/`, `/ethics/` | 404 | — | no |

`/editorial-policy/` resolves live, closing limitation **L3** of the 04E report. Its
sections: Editorial Mission · Human Editorial Responsibility · a six-step prepare-and-review
process · Use of Artificial Intelligence · Source Standards and Attribution · Primary and
Secondary Sources · Unconfirmed or Changing Information · accuracy by coverage type ·
Editorial Independence and Commercial Relationships · Images, Copyright and Fair
Representation · Corrections, Clarifications and Updates · Transparency · Reader Feedback
and Accountability · Policy Review.

**Every trust claim in §6 maps to one of those sections.** The page's `noindex` state is
`SS-GAP-004`, carried forward; because it is `follow`, the link works and passes authority
(D6).

### 2.10 Advertisement placements

No ad markup renders on the live homepage and the live document contains no `adSlot`
section, so **nothing is served there today**. The live `AdSlotConfig` state is
**unverified** (§0B). Locally nine slots exist, `HOMEPAGE_TOP` enabled with a house creative
and `HOMEPAGE_MIDDLE` disabled with no creative — a local figure, not a production claim.

---

## 3. Local inventory, and how far it diverges

The local database is **not** a subset or an older copy of production. No number from it may
be used as a production planning figure.

| Measure | Live | Local | Same? |
|---|---|---|---|
| Published articles | 24 | 9 | no |
| Sports with content | tennis, golf, athletics, triathlon, racing | tennis, golf, football, motorsport, rugby | **disjoint in 3 of 5** |
| Visible sports | 15 | 12 | no |
| Publicly eligible events | 28 | 6 | no |
| Event editions | 4, all `completed` | 6 — 3 `completed`, 3 `upcoming` | no |
| Events with Library artwork | 1 of 28 | 6 of 6 | **inverted** |
| Edition featured images | **unverified** | all 6 carry one | not comparable |
| `/editorial-policy/` | 200 | absent | no |
| `/faq/` | 404 (global FAQ off) | no `siteSetting` rows; FAQ defaults off | consistent |
| Homepage sections published | intro · articles ("New section") · featuredEvents · sportsGrid | adSlot · intro · articles · adSlot · featuredEvents · sportsGrid · upcomingEditions | no |
| Informational pages | editorial-policy, about, contact, privacy, terms, dmca | about, contact, privacy, terms, dmca | editorial-policy missing locally |

Two divergences change decisions, and both flatter local:

* **Editions.** Local has three `upcoming`; live has **none**. Rehearsing the Championship
  Calendar against local will look populated and will be empty in production.
* **Event artwork.** Locally every event has Library artwork; live, one in twenty-eight.

A third is cosmetic but must not reach production: the live published homepage carries an
article section titled literally **"New section"**, rendered as an `<h2>`.

---

## 4. Recommended launch section order

Twelve rows. Two are disabled on content grounds and kept in position, so enabling them
later is one toggle.

| # | id | Area | Type | State | Presentation |
|---|---|---|---|---|---|
| 1 | `ad-top` | Advertisement — homepage top | `adSlot` | enabled (slot flag owner-controlled) | — |
| 2 | `intro` | Hero | `intro` | enabled | — |
| 3 | `featured` | Featured Editorial | `featured` | enabled · **manual, 4** | **Signature Editorial** |
| 4 | `sport-tennis` | Tennis Editorial | `articles` | enabled · auto, **4** | **Signature Editorial** |
| 5 | `sport-golf` | Golf Editorial | `articles` | enabled · auto, **4** | **Signature Editorial** |
| 6 | `ad-middle` | Advertisement — homepage middle | `adSlot` | **disabled** (no creative) | — |
| 7 | `calendar` | Championship Calendar | `editionTimeline` | **disabled** (0 upcoming/running editions) | — |
| 8 | `events` | Iconic Global Events | `featuredEvents` | enabled · **manual, 8** | Classic information cards |
| 9 | `latest` | The Latest | `articles` | enabled · auto, 8 | **Signature Editorial** |
| 10 | `sports` | Sports Discovery Directory | `sportsGrid` | enabled · `hideEmpty` on | — (typographic) |
| 11 | `guides` | Essential Sports Guides | `articles` | **disabled** (would repeat) | **Signature Editorial** (stored) |
| 12 | `commitment` | Editorial Commitment | `block` | enabled | Signature Editorial (block) |

**Why this differs from 04A §5.1.** 04A placed The Latest at position 4 and the sport
sections at 8–9, correct for the inventory 04A measured. Against the live 24 it starves
them: page-level deduplication resolves strictly top to bottom (`contentQuery.ts` —
*"Sections resolve top to bottom, so 'already shown' means shown higher up"*). A Latest band
of 8 above the sport sections consumes golf and most of tennis. Moving both sport sections
**above** The Latest fills all four from one pool with no repetition (§7).

The page still reads as 04A intended: a contained editorial opening, two sport bands, the
one immersive full-bleed band, the wire, the directory as a quiet recovery, and the
commitment statement to close.

---

## 5. Complete CMS configuration matrix

**Navigation to every control:** Admin → sidebar **Site Experience** → the area tabs in
*Site Experience areas* — **Overview · Homepage · Header & Navigation · Footer ·
Announcements · Global Blocks · Preview / Publish**. In **Homepage** each section is a row;
clicking its label button opens its fields. Appearance lives in four collapsible panels —
**Background and surface**, **Cards and items**, **Grid layout**, **Responsive overrides** —
with **Appearance preset** above them. Saving is explicit: **Save draft** (disabled until
something changes), then the **Preview / Publish** tab.

### 5.0 The order of operations, and why C1 depends on it

For every section: **choose the Appearance preset first, then make individual overrides.**

A preset rewrites the whole appearance group it owns and clears the rest, so an override
made first is lost. Two consequences carry through the matrix:

* **`cards.presentation` is an appearance field.** It lives in the **Cards and items**
  panel, and **no preset sets it**. Applying a preset therefore *clears* it. Every
  `Signature Editorial` instruction in this matrix is an override applied **after** the
  preset, and re-applying a preset later clears it again and must be redone.
* **A Global Block section's `Presentation` and `Eyebrow` are content fields, not
  appearance.** A preset and a reset both leave them alone — verified for every preset at
  04E. They are set in the section's content fields, not in a panel.

The **Presentation** control is offered for every article layout, including the list, so
`lead-grid` and `grid` both accept it (`SectionDesignEditor.tsx` — *"presentation is the
card's dress, so every article layout can carry it"*).

### 5.1 Masthead and navigation — area **Header & Navigation**

| Attribute | Value |
|---|---|
| Enabled / order | all four items enabled, order: Latest · Events · Sports · Search |
| Section type | site chrome (`navigation` document), not a homepage section |
| Copy | **Label** / **Mobile label (optional)**: `Latest` / `Latest Articles`; `Events` / `Major Events`; `Sports` / `All Sports Directory`; `Search` / `Search Database` |
| Appearance preset | — (no presets in this area) |
| Overrides | `Search icon` **on** for Search; `Desktop` off + `Mobile` on for Search, as published |
| Cards / layout | — |
| Selection | `Sports` keeps kind **sports menu** (built from visible sports) |
| CTA / destination | `/latest/` · `/events/` · `/sports/` · `/search/` — all 200 |
| Media | none |
| **Change from live** | **none.** Keep as published |
| Publishing | **Admin** role required |

The 04B masthead refinement is styling: it needs deployment, not configuration.

### 5.2 In Focus announcement — area **Announcements**

| Attribute | Value |
|---|---|
| **Enabled** | **No announcement is authored.** Leave the area exactly as published |
| Order / copy / style / link / window | — |
| Media | none |
| **Change from live** | **none** |

**Corrected (C6).** The earlier draft authored a switched-off *"French Open 2027 coverage
begins"* row. No 2027 edition, date or article exists to support it, so the copy was
speculative and is withdrawn. An In Focus strip is a promise of currency; it should be
authored when a real, dated, verified moment exists — with **Text**, **Label (optional, e.g.
In Focus)** `In Focus`, **Style** `Information`, and a **Start**/**End** window — and not
before. This is owner decision D11.

### 5.3 Hero — Homepage section `intro` ("Intro banner")

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 2 |
| Section type | `intro` — existing |
| **Eyebrow** (use ` · ` to split into two parts) | `The Global Sports Editorial` |
| **Headline** | `The World of Sport. In Perspective.` |
| **Text** | `Explore sports schedules, results, championship editions and essential event guides — independently researched and organised for sports fans worldwide.` |
| **Primary button** | label `Explore Major Events`, link `/events/` |
| **Secondary button** | label `Browse All Sports`, link `/sports/` |
| Appearance preset | — (the intro has its own appearance editor; presets do not apply) |
| Container | width `full`, **space above** `None` so it meets the masthead |
| Cards / grid | — (not applicable) |
| Mobile | **Mobile space above/below** inherit; focal point set to keep the subject centred at 390 px |
| Media | keep the published hero (`1672 × 941`, WebP set derived). Any replacement ≥ 1600 px wide, landscape, with alt text |
| CTA destinations | `/events/` 200 · `/sports/` 200 |
| **Change from live** | **copy only** (C6). The published text advertises *"tennis, motorsport, golf, rugby, football"*; motorsport, rugby and football have no live content. The approved replacement names no sport at all, so it cannot go stale as coverage changes |

### 5.4 Featured Editorial — Homepage section `featured` ("Hero / top stories")

**Corrected (C2): manual curation of four named articles.**

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 3 |
| Section type | `featured` |
| **Label (optional)** | `Featured Editorial` |
| **Hero layout** | `Lead story with secondary stories` (`lead-grid`) |
| Count | **4** |
| Selection | **How articles are chosen**: `I choose every article`; **Chosen articles** (in this order): 1. *French Open 2026: Roland-Garros Schedule, Players, Results & Viewing Guide* · 2. *Melbourne Cup 2025 Results: Half Yours Wins as Jamie Melham Makes History* · 3. *The Masters 2026: Rory McIlroy Wins Again, Final Results & Augusta National Recap* · 4. *World Athletics Championships Tokyo 2025: Schedule, Highlights & JAA Guide* |
| Fallback source | **Source used if a chosen article is unavailable**: `Latest articles`, **Order** `Newest first` |
| Behaviour | **Repeats elsewhere on the page**: `page`; **When the section cannot be filled**: `Replace it from the query`; **Do filters apply to my chosen articles?**: `independent` (default); **Empty section**: `Leave the section out of the page` |
| Appearance preset | **Editorial Clean** |
| Overrides **after** the preset | **Cards and items** → **Presentation** = **`Signature Editorial`** (C1), `Image shape` = `Widescreen (16:9)`, `Summary text` on. **Grid layout** → `Grid gap` = `Normal` |
| Mobile | **Mobile columns** `1 column` |
| Media | each card uses its article's featured image — all four have one |
| CTA | **'View all' link**: `View All Articles` → `/latest/` (200) |
| **Change from live** | **new section** |
| Fills with | #15, #1, #7, #16 — **four sports, four lead reasons** (§7.1) |

**Why manual.** The lead block is the one place where editorial judgement beats recency.
Automatic newest-first would currently lead with two Racing result stories back to back
(#1, #2) and give the deepest article on the site (#15, 17 min) no prominence. The picks
name one sport each — Tennis, Racing, Golf, Athletics — so the opening block alone shows the
breadth of the publication. The ids are stored by the picker; the articles are named here
because live ids are not public (§0B).

**Maintenance cost, stated:** a manual block does not refresh itself. Re-curate when a
stronger piece publishes; the fallback source only stands in if a pick is unpublished or
deleted.

### 5.5 The Latest — Homepage section `latest` ("Article list")

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 9 |
| Section type | `articles` |
| **Eyebrow** / **Title** | `Editorial Wire` / `The Latest` |
| **Layout** | `Card grid` (`grid`) |
| Count (**Items**) | **8** |
| Selection | **How articles are chosen**: `Automatically` · **Automatic source** `Latest articles` · **Order** `Newest first` · **Skip the first** **empty** |
| Behaviour | **Repeats elsewhere on the page**: `page` — this is what keeps it clear of the three sections above it; **When the section cannot be filled**: `Replace it from the query`; **Empty section**: `Leave the section out of the page` |
| Appearance preset | **Editorial Clean** |
| Overrides **after** the preset | **Cards and items** → **Presentation** = **`Signature Editorial`** (C1), `Image shape` = `Landscape (4:3)`, `Summary text` **off**. **Grid layout** → `Desktop columns` = `4 columns`, `Grid gap` = `Normal` |
| Mobile | **Mobile columns** `2 columns` |
| Media | article featured images |
| CTA | **'View all' link**: `View All Articles` → `/latest/` (200) |
| **Change from live** | **rename** the published section titled **"New section"** — do not add a second one |
| Fills with | #2, #12, #13, #14, #17, #18, #19, #20 (§7.1) |

**Automatic, as required (C2).** The wire is the one section that must never need an
editor's attention; recency is exactly the right rule for it.

**Do not set "Skip the first".** 04A proposed `offset: 4`; with page-level deduplication it
is redundant — the resolver applies the offset to this query's own result *before*
deduplication by design, so the two never compound — and it becomes wrong the moment a
section above changes its count. Deduplication alone does the work and adapts.

### 5.6 Championship Calendar — Homepage section `calendar` ("Championship timeline")

| Attribute | Value |
|---|---|
| **Enabled** | **DISABLED** — preserved as approved |
| Order | position 7, kept in place |
| Section type | `editionTimeline` (SS-DEV-04D) |
| **Eyebrow** / **Title** | `Calendar & Timetables` / `Championship Calendar` |
| **Editions per month** | `3` |
| Selection | `Automatically`; **which editions may be placed**: tick `Still ahead` and `Running now`, untick `Finished` |
| Behaviour | **Empty-state message**: leave on `hide` |
| Appearance preset | **Premium Panel**, then container width `full` and spacing `Loose` |
| Cards | the timeline's own date badge and image defaults |
| Mobile | horizontal swipe is the section's own behaviour; no override |
| CTA | **'View all' link**: `All Event Editions` → `/events/` (200) |
| Media | edition featured images where present — **live state unverified** (§0B), and not needed while disabled |
| **Change from live** | **new section, switched off** |

**Why disabled.** `/events/` reports **Upcoming (0) · Happening now (0)**. All four live
editions are finished golf editions. A timeline restricted to upcoming and running editions
resolves to nothing; one including finished editions presents a 2026 golf archive as a
calendar.

**Enable when:** ≥ 3 editions with status `upcoming` or `active`, each with a complete
`startDate` and `endDate`, spread across ≥ 2 months — then switch Enabled on and verify in
the Unified Visual Preview before publishing.

### 5.7 Iconic Global Events — Homepage section `events` ("Featured events")

**Corrected (C3): manual curation of eight named events, two per sport.**

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 8 |
| Section type | `featuredEvents` |
| **Eyebrow** / **Title** | `Permanent Sporting Institutions` / `Iconic Global Events` |
| **Items** | **8** |
| **Selection mode** | `I choose every event` |
| **Chosen events** (in this order) | 1. The Masters Tournament `golf/the-masters` · 2. French Open `tennis/french-open` · 3. IRONMAN World Championship `triathlon/ironman-world-championship` · 4. World Athletics Championships `athletics/world-athletics-championships` · 5. The Open Championship `golf/the-open-championship` · 6. Australian Open `tennis/australian-open` · 7. IRONMAN 70.3 World Championship `triathlon/ironman-70-3-world-championship` · 8. BMW Berlin Marathon `athletics/berlin-marathon` |
| **Event pool** | `Any visible event` — **not** `Featured events only` |
| **Order** | `My chosen order` |
| Behaviour | **When the section cannot be filled**: `Replace it from the query`; **Empty-state message**: leave unset |
| Appearance preset | **Dark Feature** — the approved full-bleed inverse band |
| Overrides **after** the preset | **Cards and items** → **Presentation** = `Classic information cards`, `Description` on, `Venue` on. **Grid layout** → `Desktop columns` `4 columns`, `Grid gap` `Normal`. **Responsive overrides** → `Mobile columns` `2 columns` |
| Media | none required by the classic card |
| CTA | **'View all' link**: `All Permanent Events` → `/events/` (200) |
| **Change from live** | keeps the section; replaces the alphabetical pool with a curated eight, and adds the inverse band |

**Why this removes the unverified-flag dependency.** Verified in the resolver: chosen events
are looked up through `eventPickWhere(ids)`, which is `visibleEventWhere({ id: { in: ids } })`
— **public visibility only**. The `featured` scope is applied solely to the *automatic*
candidate query (`eventQueryWhere`). A manual selection therefore never consults
`SportEvent.featured`, so the flag being unknown (§0B) cannot affect the result. Setting
**Event pool** to `Any visible event` removes the flag from the replacement path too, so
even a pick that is later unpublished is replaced from the full pool of 28 rather than from
a featured-only subset. This is also why `Replace it from the query` is safe here and why
the band cannot silently underfill.

**Why these eight.** Two per sport across Tennis, Golf, Athletics and Triathlon, as
required; all eight are among the 28 publicly eligible events; and **each has at least one
published article**, so every card leads somewhere with editorial behind it. The order
alternates sports so each four-column row carries four different sports, and the two-column
mobile layout pairs two different sports per row.

| Order | Event | Sport | Supporting articles |
|---|---|---|---|
| 1 | The Masters Tournament | Golf | #6, #7 |
| 2 | French Open | Tennis | #15 |
| 3 | IRONMAN World Championship | Triathlon | #23 |
| 4 | World Athletics Championships | Athletics | #16 |
| 5 | The Open Championship | Golf | #5 |
| 6 | Australian Open | Tennis | #10 |
| 7 | IRONMAN 70.3 World Championship | Triathlon | #19, #24 |
| 8 | BMW Berlin Marathon | Athletics | #21 |

Racing is absent because it has **0 events** (§2.2); it is represented on the page through
Featured, The Latest and a directory tile.

**Presentation: classic cards at launch, as required.** Exactly **1 of 28** events has Media
Library artwork (§2.3) — and only one of these eight (#7, IRONMAN 70.3) is that event. An
overlay band would be one photograph and seven typographic plates. The classic information
card is complete with what exists: name, sport, description, venue, cadence and the current
edition link.

**Preset caution.** `Dark Feature` carries `cards.variant: 'standard'`, an *article* value.
Applied to an event section the preset system narrows it away (SS-DEV-04E), leaving no
Presentation, which resolves to classic. That is the wanted result — but **Presentation must
be confirmed after the preset, never before**, and re-applying the preset clears it again.

### 5.8 Tennis Editorial — Homepage section `sport-tennis` ("Article list")

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 4 |
| Section type | `articles` |
| **Eyebrow** / **Title** | `Sport Focus` / `Tennis` |
| **Layout** | `Lead story + grid + list` (`lead-grid`) |
| **Items** | **4** |
| Selection | `Automatically` · `Latest articles` · **Order** `Newest first`; **Advanced → Narrow the automatic source → Sports**: `Tennis` |
| Behaviour | `page` · `Replace it from the query` · `Leave the section out of the page` |
| Appearance preset | **Editorial Clean** |
| Overrides **after** the preset | **Cards and items** → **Presentation** = **`Signature Editorial`** (C1), `Image shape` `Widescreen (16:9)`. **Grid layout** → `Grid gap` `Normal` |
| Mobile | `Mobile columns` `1 column` |
| Media | article featured images |
| CTA | **'View all' link**: `All Tennis Coverage` → `/tennis/` (200) |
| **Change from live** | **new section** |
| Fills with | #8, #9, #10, #11 — 4 of 8 tennis articles (§7.1) |

Do **not** use **Groups**: no live article is classified into a tennis group, so a group
filter returns nothing.

### 5.9 Golf Editorial — Homepage section `sport-golf` ("Article list")

**Corrected (C2): count 3 → 4.**

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 5 |
| Section type | `articles` |
| **Eyebrow** / **Title** | `Sport Focus` / `Golf` |
| **Layout** | `Lead story + grid + list` |
| **Items** | **4** |
| Selection | `Automatically` · `Latest articles` · **Order** `Newest first`; **Sports**: `Golf` |
| Behaviour | `page` · `Replace it from the query` · `Leave the section out of the page` |
| Appearance preset | **Editorial Clean** |
| Overrides **after** the preset | **Cards and items** → **Presentation** = **`Signature Editorial`** (C1), `Image shape` `Widescreen (16:9)`. **Grid layout** → `Grid gap` `Normal` |
| Mobile | `1 column` |
| CTA | **'View all' link**: `All Golf Coverage` → `/golf/` (200) |
| **Change from live** | **new section** |
| Fills with | #3, #4, #5, #6 — 4 of 5 golf articles (§7.1) |

**Why 4 and not 3.** Revision 1 reduced this to 3 because an automatic Featured block took
the two newest golf articles. With Featured curated manually (C2) it takes only **one**
(#7, The Masters results), leaving four golf articles for a four-slot section — an exact
fill. The earlier reduction is withdrawn as an avoidable underfill.

### 5.10 Sports Discovery Directory — Homepage section `sports` ("Explore by sport")

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 10 |
| Section type | `sportsGrid` |
| **Eyebrow** / **Title** | `Comprehensive Coverage` / `Explore Every Sport` |
| Selection | **Selection mode** `Automatically`; **Order** `Most articles first`; **Maximum tiles** empty (no limit) |
| **Hide sports with no published articles and no visible events** | **ON** → `selection.hideEmpty: true` |
| Behaviour | **Empty-state message**: leave unset |
| Appearance preset | **Editorial Clean** |
| Overrides **after** the preset | **Grid layout** → `Desktop columns` `4 columns`, `Grid gap` `Tight (16px)`. **Responsive overrides** → `Mobile columns` `2 columns` |
| Card visibility | `Tagline` on, `Event count` on, `Article count` on — all three preserved by Editorial Clean |
| Media | none — the refined directory is typographic |
| CTA | **'View all' link**: `Full Sports Directory` → `/sports/` (200) |
| **Change from live** | enables the section filter and the grid settings |
| Renders | **5 tiles** — Tennis (14 events / 8 articles), Golf (5/5), Athletics (5/5), Triathlon (4/4), Racing (0/2) |

**This is COR-04E-02, applied as approved.** The filter is a *presentation* choice affecting
this section only:

* **Global sports visibility is preserved.** All 15 sports keep `isVisible: true`.
* **Nothing is hidden through Sports administration.** That recommendation was withdrawn at
  04E final acceptance and is not reinstated.
* **Sitemap, indexing and public eligibility are unchanged.** A sport left out of the
  homepage directory keeps its hub at `/{sport}/`, stays crawlable, stays reachable from
  `/sports/` and from the footer, and its sitemap treatment is exactly what it is today.

Do **not** use `Compact News` here: it switches `Tagline` off, and the approved directory
shows the tagline.

### 5.11 Essential Sports Guides — Homepage section `guides` ("Article list")

| Attribute | Value |
|---|---|
| **Enabled** | **DISABLED** — preserved as approved |
| Order | position 11, kept in place |
| Section type | `articles` |
| **Eyebrow** / **Title** | `Reference Library` / `Essential Sports Guides` |
| **Layout** | `Card grid` |
| **Items** | `6` (stored, inert while disabled) |
| Selection | `Automatically` · `Latest articles`; **Categories**: `Event Guide`, `How to Watch`, `History` |
| Behaviour | `page` · `Replace it from the query` · `Leave the section out of the page` |
| Appearance preset | **Editorial Clean** |
| Overrides **after** the preset | **Cards and items** → **Presentation** = **`Signature Editorial`** (C1), stored now so the section is complete the day it is enabled. **Grid layout** → `Desktop columns` `3 columns` |
| CTA | **'View all' link**: `All Articles` → `/latest/` |
| **Change from live** | **new section, switched off** |

**Why disabled.** 18 of 24 live articles sit in these three categories, and the four enabled
article sections consume 20 articles. Only **3** guide-category articles would remain —
#22, #23, #24, all triathlon — so the section would render a thin, single-sport row under a
heading promising a reference library.

**Enable when:** ≥ 6 guide-category articles sit outside the sections above it — in practice
around 32+ published articles, or sooner if Featured's manual picks move further away from
guide categories.

### 5.12 Editorial Commitment — Homepage section `commitment` ("Global block") + area **Global Blocks**

Two objects: the block, authored once in **Global Blocks**, and the *section* that places it.
The eyebrow and the editorial dress live on the section, because a block carries one title
and the same block may be placed elsewhere.

**Global Blocks → add a block**

| Control | Value |
|---|---|
| **Internal name** | `Editorial Commitment` |
| **Type** | `Call to action (button)` |
| **Title** | `Independent. Informed. In Perspective.` |
| **Text** | `SportingSpy is committed to independent sports coverage, reliable sourcing, human editorial responsibility and transparent corrections. Our editorial policy explains how we research, review and publish information, including our use of AI-assisted tools.` |
| **Button** | label `Read our editorial standards`, link `/editorial-policy/` |
| Placements | tick **homepage** — only blocks placed on the homepage are offered to the section |
| **Start / End** | both empty |

**Homepage → add section → Global block**

| Attribute | Value |
|---|---|
| Enabled / order | enabled, position 12 (last) |
| **Block (only blocks placed on the homepage appear)** | `Editorial Commitment` |
| **Presentation** | **`Signature Editorial`** (`editorial`) — a **content** field on the section |
| **Eyebrow (optional)** | `Our Editorial Commitment` |
| Appearance preset | **Premium Panel** — a block accepts only the container and responsive groups, so the preset writes the soft raised surface and nothing else, and **leaves Presentation and Eyebrow untouched** (verified for every preset at 04E) |
| Overrides after the preset | **Background and surface** → `Surface` `Subtle`, `Padding` `Spacious`; width `contained` |
| Cards / grid | — (a block accepts neither) |
| Mobile | **Responsive overrides** → `Mobile inner padding` `Compact` |
| Media | none |
| CTA | `/editorial-policy/` — **200, `noindex, follow`** (D6) |
| **Change from live** | **new block and new section** |

No copy is hardcoded in the renderer: heading, statement and button come from the block;
eyebrow and dress come from the section.

### 5.13 Footer — area **Footer**

**Corrected (C4). The Revision 1 recommendation — reduce the sports column from 6 to 5 — is
withdrawn: it does not select populated sports.**

The automatic column renders `sports.slice(0, sportsCount)` over
`getNavSports()`, which is `isVisible: true` ordered by `Sport.order`. The first five in
that order are **AFL, Combat Sports, Tennis, Football, Golf** — four of them empty. Any
`sportsCount` between 1 and 20 produces a prefix of the admin order; **no count selects by
content.** Two further constraints were verified:

* the validator requires `sportsCount` to be **1–20** for a `sports` column, so 0 is not a
  way to switch the automatic list off;
* **the CMS offers no control to change a column's `kind`.** A `sports` column shows only
  **Sports shown**; a column added with **Add column** is always `kind: 'links'`.

**Verified answer to the question asked: yes, explicit links can provide all six
destinations.** All six hrefs are publicly eligible and return 200, and five of them are in
the sitemap (§2.9): `/tennis/`, `/golf/`, `/athletics/`, `/triathlon/`, `/racing/`,
`/sports/`. The route is therefore to replace the automatic column with an explicit one.

| Attribute | Value |
|---|---|
| Enabled | enabled (site chrome) |
| **Sports Hubs column** | **Remove** the existing automatic column (removable — its single link is not a system link), then **Add column**, set **Column title** `Sports Hubs`, and **Add link** six times: `Tennis` → `/tennis/`, `Golf` → `/golf/`, `Athletics` → `/athletics/`, `Triathlon` → `/triathlon/`, `Racing` → `/racing/`, `All Sports` → `/sports/`. Move it back to first position with the column row controls |
| Column 2 — `Editorial` | **unchanged** — all five links kept; **nothing added for FAQ** while `/faq/` is 404 |
| Column 3 — `Legal & Standards` | **unchanged** — all four kept, including **Privacy choices** (privacy control preserved exactly) |
| **Tagline** | `SportingSpy is an independent multi-sport editorial publication covering major sporting events, championship editions, schedules, results and essential guides.` (C6) |
| Notes | keep both: `Independent multi-sport editorial publication.` · `Manual journalistic curation · No automated live score feeds.` |
| **Copyright line** | `© 2026 SportingSpy. All rights reserved.` (C6) |
| **Status text (empty hides it)** | `Editorial System Online` — keep |
| Social — **Profile URL** / **Show** | keep all four URLs; keep **Show** **off** on all four until the accounts are confirmed (D5). Do not add a profile that does not exist |
| Appearance preset | — (no presets in this area) |
| Media | none |
| Publishing | **Admin** role required |

**What this costs, stated.** The column stops updating itself: a sport that gains its first
article will not appear until someone adds a link. That is the trade the CMS allows — the
alternative, reordering sports in Sports administration so populated sports sit first, is a
**global** change outside Site Experience that would also reorder `/sports/`, the header
sports menu and the directory's curated order. **Global visibility and global order are both
preserved** by the explicit-links route; nothing about any sport changes.

**Maintenance note for 04F.05:** add a review step — whenever a sport's first article
publishes, add its footer link.

The 04E footer refinement is presentation only and needs deployment, not configuration.

### 5.14 Existing advertisement placements

| Slot | Homepage section | Recommended state | Note |
|---|---|---|---|
| `HOMEPAGE_TOP` | `ad-top`, position 1 | section **enabled**; the slot's own **enabled** flag stays the owner's | **live slot state unverified** (§0B). With the slot off the section renders nothing and costs nothing |
| `HOMEPAGE_MIDDLE` | `ad-middle`, position 6 | section **disabled** | nothing renders live and no creative is attached locally; enabling an empty slot adds a gap between the sport bands |
| `ARTICLE_*`, `EVENT_*`, `SIDEBAR_*` | not homepage | **untouched** | out of scope |

**Advertisement and privacy controls are preserved.** No provider change, no consent change,
no AdSense switch, and the footer's **Privacy choices** control stays exactly as published.

---

## 6. Proposed editorial copy, collected

All hero, commitment, tagline and copyright wording below is the approved Revision A text
(C6).

**Hero**

> **Eyebrow** The Global Sports Editorial
> **Headline** The World of Sport. In Perspective.
> **Text** Explore sports schedules, results, championship editions and essential event guides — independently researched and organised for sports fans worldwide.
> **Buttons** Explore Major Events → `/events/` · Browse All Sports → `/sports/`

**Section headings**

| Section | Eyebrow | Title | 'View all' |
|---|---|---|---|
| Featured Editorial | — (label `Featured Editorial`) | — | View All Articles → `/latest/` |
| Tennis Editorial | Sport Focus | Tennis | All Tennis Coverage → `/tennis/` |
| Golf Editorial | Sport Focus | Golf | All Golf Coverage → `/golf/` |
| Iconic Global Events | Permanent Sporting Institutions | Iconic Global Events | All Permanent Events → `/events/` |
| The Latest | Editorial Wire | The Latest | View All Articles → `/latest/` |
| Sports Discovery Directory | Comprehensive Coverage | Explore Every Sport | Full Sports Directory → `/sports/` |
| Championship Calendar *(disabled)* | Calendar & Timetables | Championship Calendar | All Event Editions → `/events/` |
| Essential Sports Guides *(disabled)* | Reference Library | Essential Sports Guides | All Articles → `/latest/` |

**Editorial Commitment**

> **Eyebrow** (section) Our Editorial Commitment
> **Title** (block) Independent. Informed. In Perspective.
> **Text** (block) SportingSpy is committed to independent sports coverage, reliable sourcing, human editorial responsibility and transparent corrections. Our editorial policy explains how we research, review and publish information, including our use of AI-assisted tools.
> **Button** Read our editorial standards → `/editorial-policy/`

Clause-by-clause support in the published policy (§2.9): *independent sports coverage* →
"Editorial Independence and Commercial Relationships"; *reliable sourcing* → "Source
Standards and Attribution" and "Primary and Secondary Sources"; *human editorial
responsibility* → "Human Editorial Responsibility" and the two author pages in the sitemap;
*transparent corrections* → "Corrections, Clarifications and Updates"; *how we research,
review and publish* → the six-step process; *AI-assisted tools* → "Our Use of Artificial
Intelligence". No accuracy figure, award, certification or readership claim appears, and
nothing is asserted that the policy does not already commit to.

**In Focus announcement** — **none authored** (C6, §5.2).

**Footer tagline**

> SportingSpy is an independent multi-sport editorial publication covering major sporting
> events, championship editions, schedules, results and essential guides.

**Footer copyright**

> © 2026 SportingSpy. All rights reserved.

---

## 7. Revised content allocation and duplication analysis

**Policy: page-level deduplication on every article section**, as required. `dedupe: 'page'`
is also the shipped default, so this confirms behaviour rather than adding it. Sections
resolve top to bottom.

### 7.1 Exact allocation of the 24 live articles

| Position | Section | Mode | Count | Filter | Resolves to | Repeats |
|---|---|---|---|---|---|---|
| 3 | Featured Editorial | **manual** | 4 | — | **#15** French Open · **#1** Melbourne Cup · **#7** Masters Results · **#16** World Athletics | — |
| 4 | Tennis Editorial | auto | 4 | Sports = Tennis | **#8** Nordic Open · **#9** Davis Cup · **#10** Australian Open · **#11** Paris Masters | — |
| 5 | Golf Editorial | auto | **4** | Sports = Golf | **#3** Butterfield Bermuda · **#4** Presidents Cup · **#5** The Open · **#6** Masters TV | — |
| 8 | Iconic Global Events | **manual** | 8 | events, not articles | 8 curated event hubs (§5.7) | n/a |
| 9 | The Latest | auto | 8 | — | **#2** Japan Cup · **#12** Miami · **#13** BNP Paribas · **#14** US Open · **#17** Sydney · **#18** Chicago · **#19** IRONMAN 70.3 Marbella · **#20** NYC Marathon | — |
| 10 | Sports Directory | auto | — | `hideEmpty` | 5 tiles | n/a |
| 12 | Editorial Commitment | — | — | — | n/a | n/a |

**20 of 24 articles placed. Zero repeats. Every enabled section fills to its exact count.**

Four articles stay off the homepage — **#21** Berlin Marathon, **#22** World Triathlon
Finals, **#23** IRONMAN Nice, **#24** IRONMAN 70.3 Taupō. All four remain reachable at
`/latest/`, their sport hubs, their event hubs and search. (#21 and #23 are also *linked
from* the events band through the Berlin Marathon and IRONMAN World Championship cards.)

**Underfill check, section by section:** Featured 4/4 · Tennis 4/4 (8 tennis articles
available, 1 taken above) · Golf 4/4 (5 available, 1 taken above) · Latest 8/8 (12
undeduplicated candidates remain, 8 needed) · Events 8/8 (all eight publicly eligible
today). **No section is underfilled, and none is underfilled avoidably.**

### 7.2 Sport balance on the rendered page — recomputed (C5)

Twenty article cards are rendered. Shares are of those 20.

| Sport | Cards on the page | Share of page | Share of inventory | Difference |
|---|---|---|---|---|
| Tennis | 8 — #15, #8, #9, #10, #11, #12, #13, #14 | **40.0 %** | 33.3 % | +6.7 |
| Golf | 5 — #7, #3, #4, #5, #6 | **25.0 %** | 20.8 % | +4.2 |
| Athletics | 4 — #16, #17, #18, #20 | **20.0 %** | 20.8 % | −0.8 |
| Racing | 2 — #1, #2 | **10.0 %** | 8.3 % | +1.7 |
| Triathlon | 1 — #19 | **5.0 %** | 16.7 % | **−11.7** |
| **Total** | **20** | **100.0 %** | **100.0 %** | |

Tennis and Golf are over-represented because they are the two sports with explicit bands;
**Triathlon is the one materially under-represented sport** at a single article card. It is
not invisible: the events band carries **two triathlon cards of eight (25 %)** and the
directory carries a Triathlon tile showing 4 events / 4 articles. Counting the events band,
triathlon holds 3 of 28 content cards on the page.

If the owner would rather balance the article cards, the cheapest change is to swap one
Featured pick (#7 Masters Results) for #23 IRONMAN World Championship — which raises
Triathlon to 2 cards and drops Golf to 4, and also frees a fifth golf article for the Golf
band. That is offered as D12, not recommended by default: #7 is a major's result story and
leads better.

### 7.3 Why the 04A order was changed

With 04A's order (Featured 4 → Latest 8 → … → Tennis 4 → Golf 4), the first twelve slots
consume **all 5 golf** and **5 of 8 tennis** articles. Golf Editorial then resolves to
**zero** and hides itself; Tennis Editorial renders **three** of four. Moving both sport
sections above The Latest costs nothing editorially and fills all four sections exactly.

### 7.4 Category repetition

15 of 24 articles are Event Guides, so repetition of *kind* is unavoidable. Revision A
manages it in two ways: Featured's manual picks are deliberately **not** all Event Guides —
one Update, one Results, two Event Guides — and no fifth guide-shaped section runs (§5.11).
Filtering guides out of the other sections would only shrink the pool.

### 7.5 Not an article problem

The events band and the directory draw from events and sports, so they neither consume nor
repeat article slots. The Championship Calendar, were it enabled, would draw only from
editions.

---

## 8. Media requirements

| Surface | Needed | Have | Gap |
|---|---|---|---|
| Hero | one landscape ≥ 1600 px with alt text | `1672 × 941`, WebP set derived | **none** |
| Article cards (20 placed) | one featured image each | 24 of 24 have one | **none** |
| Sport tiles (5) | none — typographic | taglines on all | **none** |
| Editorial Commitment | none | — | **none** |
| Footer | none | — | **none** |
| Event classic cards (8) | **none** | — | **none** |
| **Event overlay, if ever enabled** | ≥ 8 events each with a **Media Library** item, landscape ≥ 1600 × 1200, `copyrightReview` not `restricted`, alt text | **1** of 28 — and 1 of the curated 8 | **7 short** |
| Championship Calendar, if ever enabled | edition images optional | **unverified** live (§0B) | none blocking while disabled |

Two specific pieces of work, if the overlay is ever wanted — and note that **both affect the
curated eight**:

1. **`golf/the-masters` and `tennis/french-open` carry legacy URL images**
   (`/src/assets/images/…`, both HTTP 200). They are real files but not Media Library items,
   so the overlay cannot use them. Re-uploading each through the Media Library and setting
   the event's featured image converts two of the seven missing, and both are curated picks
   1 and 2.
2. **The remaining five curated events have no artwork at all** — The Open Championship,
   Australian Open, IRONMAN World Championship, World Athletics Championships, Berlin
   Marathon. Each needs a licensed landscape photograph with credit, licence and alt text.

Everything the recommended launch configuration needs is already present. **No media work
blocks launch.**

---

## 9. Launch-ready versus content-dependent

**Launch-ready — apply as specified, no content judgement needed**

| Section | Why |
|---|---|
| Masthead and navigation | unchanged; styling arrives with deployment |
| Hero | approved copy; media in place |
| Featured Editorial | 4 named articles, all published with images |
| Tennis Editorial | 4 of 8 tennis, exact fill |
| Golf Editorial | 4 of 5 golf, exact fill |
| Iconic Global Events | 8 curated events, all publicly eligible; classic cards need no artwork |
| The Latest | 8 remaining, exact fill |
| Sports Discovery Directory | `hideEmpty` on gives 5 populated tiles |
| Editorial Commitment | every claim backed by published policy |
| Footer | explicit sports links + approved copy; every other control preserved |
| `ad-top` | renders nothing until the owner enables the slot |

**Content-dependent — decide against real inventory, with its trigger**

| Decision | Blocked by | Enable when |
|---|---|---|
| Championship Calendar | 0 upcoming, 0 running editions | ≥ 3 `upcoming`/`active` editions with complete dates across ≥ 2 months |
| Event overlay presentation | 1 of 28 events, and 1 of the curated 8, has Library artwork | ≥ 8 of the band's events have deliverable Library artwork — then set **Presentation** = `Premium image overlay` *after* the preset and preview at 1280 / 390 / 320 before publishing |
| Essential Sports Guides | only 3 guide articles left unplaced | ≥ 6 guide-category articles outside the sections above it |
| In Focus announcement | nothing current and verified to announce | a dated, verified moment exists; author it then, with a Start and End window |
| `ad-middle` | no creative | a creative is attached and the slot enabled |
| Footer social row | four profiles configured, none shown | the owner confirms each account exists and is active |
| A third sport band (Athletics) | 5 articles, 4 already placed | ≥ 8 athletics articles, so a band of 4 fills after Featured |
| Footer sports links | manual from now on | a sport publishes its first article — add its link (§5.13) |

---

## 10. Remaining owner decisions

**D1 — Deployment order (blocking).** `main` is four commits ahead of `origin/main`. Until
04B–04E are deployed, production has neither the refined presentation nor the new fields,
and this configuration cannot be applied. Revision A formalises this as the 04F.01B gate;
**deployment requires separate explicit owner authorization**. *(§1, §11A)*

**D2 — Hero copy.** Approve the Revision A hero wording, replacing published text that
advertises motorsport, rugby and football — none of which has live content. *(§5.3, §6)*

**D3 — The "New section" title.** The live homepage publishes an `<h2>` reading **"New
section"**. Confirm it is renamed to *The Latest* rather than a second section being added
beside it. *(§3, §5.5)*

**D4 — Event presentation.** Accept `Classic information cards` at launch, with the overlay
held until ≥ 8 of the curated events have Media Library artwork? *(§5.7, §9)*

**D5 — Social profiles.** Four URLs are configured and none renders. Confirm which accounts
exist and are active before any is shown; none will be invented. *(§2.8, §5.13)*

**D6 — `/editorial-policy/` is `noindex, follow`.** Confirm the Editorial Commitment should
link to a page excluded from the index. The link works and passes authority; whether the
page should be indexable is `SS-GAP-004`, outside this mission. *(§2.9)*

**D7 — Footer tagline and copyright.** Approve the Revision A wording. *(§6)*

**D8 — Featured picks.** Approve the four curated articles and their order, or substitute.
*(§5.4)*

**D9 — `HOMEPAGE_TOP`.** The live slot state is unverified. Confirm whether the house
creative should serve at launch. *(§2.10, §5.14)*

**D10 — Footer sports column (revised).** Approve **replacing** the automatic column with
six explicit links, accepting that it no longer updates itself. The alternative — reordering
sports in Sports administration — is a global change this blueprint does not recommend.
*(§5.13)*

**D11 — In Focus.** Confirm the Announcements area is left empty at launch, to be authored
when a real dated moment exists. *(§5.2)*

**D12 — Triathlon balance (optional).** Swap Featured pick #7 (Masters Results) for #23
(IRONMAN World Championship) to raise triathlon from 1 article card to 2? Not recommended by
default. *(§7.2)*

---

## 11A. SS-DEV-04F.01B — controlled deployment gate

**Inserted by Revision A, before any production CMS assembly. This is a gate, not a
request to deploy.**

Everything in §5 depends on production running the approved baseline. 04F.01B is the single
controlled step that closes that gap, and it is **separate from this mission and from
04F.02**.

**Entry condition.** This blueprint approved, and **explicit owner authorization to deploy**
— given separately, in its own decision, naming the commit.

**Scope.** Deploy `011af95c7d3b42979c8c712872a6fa203cd72857` to production. Nothing else: no
migration (none exists in 04B–04E), no dependency change, no CMS write, no content change.

**Pre-deployment checks.** `npx tsc --noEmit` clean · `npm run build` compiles · the four
suites of the affected contracts pass locally · the working tree clean at the named commit ·
`origin/main` confirmed at `329ed31` so the deployment is exactly those four commits.

**Deployment risk, stated plainly.** A push to `main` is a production deployment (Render
auto-deploys `main`). Every one of the four commits is additive and every new field is
optional, and 04B–04E each verified that a document stored before them renders byte for
byte unchanged — so the expected visible change on the live site is **presentation only**:
the signature masthead, the refined footer and the refined sports directory. **No content,
no URL, no indexing and no stored document changes.**

**Post-deployment verification, before 04F.02 begins.**

1. The live homepage still renders the same four sections, the same 24 articles and the same
   28 events — content unchanged.
2. The 04B masthead is present.
3. `/sitemap.xml`, `/sitemaps/pages.xml` and `/sitemaps/articles-1.xml` return the same URL
   counts — 53 and 24.
4. The five sport hubs, `/events/`, `/latest/`, `/search/`, `/editorial-policy/`, `/about/`,
   `/contact/` and the three legal pages all still return 200; `/faq/` still 404.
5. No new console error or failed sub-resource on the homepage; media still served from R2
   with its derived variants.
6. The Site Experience console offers the new controls: **Presentation** on an article
   section, **Championship timeline** in *Add a section*, and **Presentation** + **Eyebrow
   (optional)** on a Global block section. **If any control is absent, stop** — the deployment
   did not take, and no configuration may be attempted.

**Rollback.** Redeploy `329ed31`. Because nothing was written to any document and no
migration ran, rollback is a code-only revert with no data consequence.

**Exit condition.** All six checks pass. Only then does 04F.02 begin.

---

## 11. Configuration execution sequence for 04F.02 – 04F.05

Original responsibilities retained. **Every stage ends with Save draft and nothing is
published until the integrated preview of 04F.05 has been reviewed and the owner has
approved it.**

**Prerequisite.** D1 resolved and **04F.01B complete**, all six post-deployment checks
passed (§11A).

**04F.02 — Site chrome.** Areas **Header & Navigation**, **Announcements**, **Footer**.
Navigation: no change, confirm only. Announcements: **author nothing**; leave the area as
published (C6). Footer: remove the automatic Sports Hubs column, add the explicit six-link
column and move it to first position; set the tagline and copyright; leave every other
column, link, group, social row and the privacy control exactly as published. Both chrome
areas need an **Admin** to publish — but **do not publish yet**: save drafts only.

**04F.03 — Homepage structure and content.** Area **Homepage**. Add and order the twelve
rows of §4. For each: enabled state, copy, selection mode, chosen articles or events,
source, order, count, filters, dedupe, fallback and empty state. Leave `calendar`, `guides`
and `ad-middle` disabled. Rename the published "New section" to *The Latest*. No appearance
yet. **Save draft.**

**04F.04 — Appearance.** For each section in order: **Appearance preset** first, then the
individual overrides of §5, then card visibility — and, for the five article sections,
**Presentation = `Signature Editorial` after the preset** (C1, §5.0). Confirm the events
section's Presentation after its preset. Verify in the Unified Visual Preview at 1280 / 834 /
390 / 320 px in both themes: no horizontal overflow, the inverse band full-bleed, four
columns resolving to two on mobile, the directory showing 5 tiles, and the editorial card
dress applied to Featured, Tennis, Golf and The Latest. **Save draft.**

**04F.05 — Global Blocks, integrated preview, owner approval, then publish.** Author the
`Editorial Commitment` block and place it on the homepage; set the section's **Presentation**
and **Eyebrow**. Then, with everything still in draft: enable **draft preview** and walk the
whole page as a reader — desktop and mobile, both themes — checking the allocation of §7.1
card by card for repeats and short rows. **Present the preview for owner approval. Publish
only after it is given**, in the order **Global Blocks → Footer → Header & Navigation →
Announcements → Homepage**, so the homepage never publishes a reference to a block that is
not yet live. After publishing, re-read the public homepage and confirm: one `<h1>`, the five
directory tiles, the six footer sports links, no "New section", every CTA resolving 200, 20
article cards with no repeats, 8 event cards, and the Championship Calendar and Guides absent
rather than empty.

---

## 12. Restrictions honoured

Read-only planning and documentation. No application code change. No stored CMS document
change — local or production. No production database access; the live inventory came from
public pages and sitemaps only, and Revision A repeated no research. No migration, no
dependency change, no new feature. No regression suite was run. No commit, no push, no
deployment.

The two temporary read-only inventory scripts were deleted after use; `git status` reports
no tracked change from this mission.

SS-DEV-04F.01B has not been started and no deployment is requested. SS-DEV-04F.02 has not
been started.

---

## 13. Readiness verdict

**READY TO ASSEMBLE, GATED ON DEPLOYMENT.**

All six Revision A corrections are applied. The configuration is complete and internally
consistent: twelve sections specified field by field in the CMS's own vocabulary, twenty of
twenty-four live articles allocated with **zero repeats and no underfilled section**, eight
curated events that do not depend on any unverified flag, five sections carrying the
Signature Editorial presentation with the preset ordering made explicit, a footer
recommendation that actually selects the five populated sports, and editorial copy whose
every trust claim maps to a published policy section.

Nothing in it depends on an unverified value (§0B), and nothing asks for content that does
not exist. Two sections are deliberately disabled and one area deliberately empty, each with
a stated enabling trigger.

**The single gate is deployment.** Production runs code four commits behind the approved
baseline, so none of these controls exists there yet. With 04F.01B authorized and its six
post-deployment checks passed, 04F.02–04F.05 can assemble the whole page in draft and bring
it to the owner as an integrated preview.

**Stop point:** this corrected blueprint, for owner review.
