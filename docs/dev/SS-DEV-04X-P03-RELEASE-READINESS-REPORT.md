# SS-DEV-04X-P03 — Integration & Production Release
## Release Readiness Report

**Verdict: READY WITH LIMITATIONS**

The release candidate is integrated, verified and safe to deploy **provided
the backup in §8 is taken first**. The limitation is not a defect in the
code: it is that rolling this release back requires a data step, which until
this phase was documented wrongly. That step now has a verified tool.

---

## 1. Verified repository state

### Start (checkpoint of 30 December 2026, verified before any work)

| | Expected | Actual |
|---|---|---|
| Branch | `main` | `main` ✓ |
| Local HEAD | `abf256b1aeb1cbb5456c5b3d353ce75586e0ab12` | identical ✓ |
| Remote baseline | `011af95c7d3b42979c8c712872a6fa203cd72857` | identical ✓ |
| Commits ahead of `origin/main` | 16 | 16 ✓ |

### Final

| | |
|---|---|
| Branch | `main` |
| **Release candidate HEAD** | **`429d2db`** (plus this report's own commit — see §7) |
| Commits ahead of `origin/main` | 17 before this report |
| Working tree | ten regenerated `verification/site-experience/*.png` and four untracked `docs/` items, **all pre-existing and all left untouched** |
| Git-ignored evidence | `verification/ss-dev-04x-p02/` — 18 PNGs, 6.7 MB, intact |
| Nothing was reset, stashed, cleaned, switched or staged by accident | ✓ |

---

## 2. Release blocker resolutions

### BLOCKER 1 — the reports contradicted each other on rollback. **Resolved.**

- **P01 said** an older build's validator *would reject* a document holding a
  new field, and that the remedy is the CMS reset buttons.
- **P02 said** the reverted code *ignores* the keys it no longer knows and
  *drops them on the next save*, so no document is made invalid.

These cannot both be true. Measured — not argued — against the baseline's own
validator, **P01 is right about the rejection and P02 is wrong**, and neither
states the consequence that actually matters.

**What actually happens.** `server/siteExperience.ts` validates stored
documents **on every read**:

```ts
const checked = candidate == null ? null : checkDocument(area, candidate);
if (checked && !checked.ok) console.error(`[SiteExperience] Stored ${area} document is invalid; serving defaults.`);
out[area] = checked?.ok ? checked.value : DEFAULT_SITE_EXPERIENCE[area];
```

So an older build does not ignore the new fields and does not strip them. It
**refuses the whole document and serves the built-in defaults for that entire
area** — the live homepage would lose its sections, its content selection and
its copy, not merely its new styling, and the only signal would be one line
in the server log.

**Resolution.** Both reports now carry the corrected statement, and the
rollback has a verified tool rather than a paragraph (§3, §8).

### BLOCKER 2 — P02's final HEAD was wrong. **Resolved.**

`da87070` was the tip while §12 was being written; committing the report
advanced it to `abf256b`. Corrected in the P02 report, with the reason.

---

## 3. Rollback compatibility evidence

**Method.** The baseline's `src/lib/siteExperience/` and `server/validation.ts`
were taken verbatim out of git at `011af95` and run, unmodified, against
documents produced by the **current** validators. No production data was
involved; every fixture is local and isolated.

### Does the older build reject, ignore or strip?

| Document | Baseline verdict |
|---|---|
| homepage, no new fields | **ACCEPTED**, unchanged |
| navigation, no appearance | **ACCEPTED**, unchanged |
| footer, no appearance | **ACCEPTED**, unchanged |
| blocks, no appearance | **ACCEPTED**, unchanged |
| homepage with **P01** fields | **REJECTED** — `homepage.sections[0].container: unknown field(s): borderColor` |
| homepage with **P02** fields | **REJECTED** — `homepage.sections[0]: unknown field(s): tablet` |
| navigation with appearance | **REJECTED** — `navigation: unknown field(s): appearance` |
| footer with appearance | **REJECTED** — `footer: unknown field(s): appearance` |
| blocks with appearance | **REJECTED** — `blocks.items[0]: unknown field(s): appearance` |
| custom presets row | **not an area for the baseline — never read** |

**It rejects. It never ignores and never strips.** A document written before
either phase is accepted byte-for-byte, so documents that were never edited
after the release are safe on their own.

### The downgrade, proved end to end

A local database was seeded with post-P02 **draft, published and scheduled**
documents in every area, then `npm run site:rollback -- strip --baseline 011af95`:

```
homepage.draft      8 fields removed   sections[0].tablet, sections[0].header.align,
homepage.published  8 fields removed   sections[0].cards.focalX / .focalY / .surface,
homepage.scheduled  8 fields removed   sections[1].appearance, sections[2].tablet,
                                       sections[2].container
navigation.draft / .published   1 each  navigation.appearance
footer.draft / .published       1 each  footer.appearance
blocks.draft / .published        1 each  blocks.items[0].appearance
presets                                  left alone — the baseline never reads it

9 documents rewritten, 0 could not be made readable.
```

Every one of those rows was then re-checked against the baseline validator:

> **Every stored document is readable by the baseline build.**

The database was then restored from the backup the tool had taken, and
confirmed identical to its pre-test state. All three commands — `backup`,
`restore`, `strip` — are therefore verified, not merely written.

Note what `strip` removes and why. It never guesses: it runs the baseline
validator, removes exactly what that validator objects to, and runs it again
until the baseline accepts the document. That covers both kinds of
incompatibility — a field the baseline has no name for (`tablet`,
`appearance`), and a **value** outside a vocabulary the baseline had
(`header.align: 'right'`, added for G11 in Phase 02).

---

## 4. Custom preset safety assessment

| Question | Finding |
|---|---|
| Does `area = 'presets'` interfere with initialization? | **No.** `effectiveDocuments` iterates `SITE_AREAS`, which is unchanged — `presets` is not a member. |
| With publishing or scheduling? | **No, and it is guarded twice.** The scheduler selects on `scheduledFor <= now`, which the preset row never sets, and then re-checks `SITE_AREAS.includes(row.area)`. |
| With validation? | **No.** `areaStates()` maps over `SITE_AREAS`. The preset row has its own validator and is never offered to an area validator. |
| With the layout cache? | **No.** Cache identity is derived from the resolved documents themselves; presets never enter `layout.docs`. |
| With `liveSiteLinksTo` (link checking), which walks every row? | **No.** It walks `published` and `scheduled`, both `null` on the preset row, and a preset holds no `href` field in any case. |
| Authorization | Both routes sit behind the existing `staff` guard (Admin, Editor), registered **before** the `/:area/...` routes. Verified in the browser: anonymous → 401, signed-in Editor → 200. |
| CSRF | Covered. `requireCsrfToken` is applied app-wide before the router mounts and exempts only safe methods, so the `PUT` is protected exactly like a draft save. |
| Validation | `writeCustomPresets` validates and maps a `ConfigError` to HTTP 400; `readCustomPresets` returns an empty set rather than throwing if the stored row ever stops validating, so a stale preset can never block someone editing the homepage. |
| Server-stamped fields | `updatedBy` and `updatedAt` are written by the server; a client cannot forge either. |
| Backup and rollback | Included in the §8 backup like any other row. Rollback **keeps** it: the baseline never reads it, so it survives a downgrade and is still there if the release is rolled forward again. |

**Two limitations, neither release-blocking:**

1. **Last-write-wins.** A `PUT` replaces the whole preset set with no version
   check, so two editors saving presets in the same minute can cost one of
   them a preset. This is the platform's existing model — `saveDraft` upserts
   the same way for every area — so presets are *consistent with* the system,
   not weaker than it. The editor re-reads the set when the panel opens.
2. **No audit entry.** Every area draft save writes an audit row; a preset
   save does not. Accountability gap only; nothing a visitor sees depends on
   a preset.

---

## 5. Integration and build results

All run at the release candidate, against isolated local fixtures only.

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run build` | ✓ compiled successfully |
| **Homepage Assembly contract** (SS-DEV-04F.01 §4/§5, built as a document and validated) | **17 PASS, 0 FAIL** |
| `test:design-engine` | 346 PASS, 0 FAIL |
| `test:cms-advanced-browser` | 71 PASS, 0 FAIL |
| `test:design-engine-browser` | 57 PASS, 0 FAIL |
| `test:section-presets-browser` | 78 PASS, 0 FAIL |
| `test:site-experience` | 38 PASS, 0 FAIL |
| `test:section-design` | ALL PASS |
| `test:section-presets` | ALL PASS |
| `test:edition-timeline` | ALL PASS |
| `test:global-events` | ALL PASS |
| `test:layout-cache` | ALL PASS |

Every browser suite reported `residue=0` and its documents restored.

**Reused rather than repeated**, per the directive: the remaining P01/P02
browser suites (`section-appearance`, `section-header`, `section-content`,
`global-events-browser`, `edition-timeline-browser`, `sport-hero`,
`disciplines`, `nav-groups` — 580 checks between them) were run green at
`abf256b` and **no product code has changed since**. Phase 03 touched three
files: a new standalone script, `package.json` scripts, and two reports.

### The approved Homepage Assembly contract, checked against the implementation

The twelve-row launch order of SS-DEV-04F.01 §4, with the §5 controls each row
names, was built as a homepage document and validated by the current
validator. It validates; all twelve rows survive; the three rows the contract
disables stay disabled. Every control the contract names still exists where it
names it — Signature Editorial presentation on article lists and on featured,
classic cards on featured events, `aspect`, `showExcerpt`, grid `columns` and
`gap`, Mobile columns, the Editorial Clean preset — and the contract's own
order of operations (apply the preset, **then** the overrides) still produces
and stores exactly the values it specifies. Navigation and footer kept "as
published" validate unchanged under the new validator.

**One documentation delta, not a defect.** SS-DEV-04F.01 §5 tells the editor
that appearance lives in four panels. Phase 02 added, above and around them,
the section outline with search and jump-to, the appearance toolbar, the
visual preview, and a **Phone / Tablet** selector inside *Responsive
overrides*. Someone following the blueprint will find more on the screen than
it describes; nothing it tells them to set has moved or been renamed. Carried
into the acceptance checklist in §10 rather than silently fixed, since the
blueprint is an approved document.

---

## 6. Remaining limitations

| | |
|---|---|
| **Rollback needs a data step** | Not optional, and the reason this is READY *WITH LIMITATIONS*. If an editor saves any new field, a code rollback without §8's data step replaces that area with defaults. The tool makes it one command; it still has to be run. |
| **G13** Intro Banner advanced controls | Partially resolved; non-blocking backlog, as approved. |
| **G15** Split grid gaps, equal-height cards | Partially resolved; non-blocking backlog, as approved. |
| **G23** Timeline month-track styling | Partially resolved; non-blocking backlog, as approved. |
| **G30** Change history and visual diff | Partially resolved; non-blocking backlog, as approved. |
| Preset concurrency and audit | §4, items 1 and 2. |
| Blueprint documentation delta | §5. |
| Muse AI acceptance | Can only be performed against the deployed production CMS; checklist in §10. |

No approved scope was silently deferred and no development scope was expanded.

---

## 7. Final release candidate

**`429d2db` — `fix(release): make a rollback of the design work safe, and say
so truthfully`** is the last code-bearing commit. This report's own commit
follows it and changes no code; the SHA of the tip after it is the one to
deploy, and the deploying session should read it with `git rev-parse HEAD`
rather than trusting a SHA written inside the file it is committing. (That is
exactly the mistake corrected in §2, BLOCKER 2.)

| | |
|---|---|
| Commit range to release | `011af95c7d3b42979c8c712872a6fa203cd72857..HEAD` |
| Commits | 18 (5 Phase 01, 10 Phase 02, 2 Phase 03, 1 earlier docs commit) |
| Files changed | 241 — of which 194 are documentation and evidence images from earlier phases |
| **Dependencies** | **byte-identical.** `dependencies`, `devDependencies` and `engines` are unchanged between the baseline and the candidate; only `scripts` entries were added. |
| **Migrations** | **none.** No file under `prisma/` changed. `preDeployCommand: npm run db:migrate:deploy` will be a no-op. |
| **Secrets** | none. No `.env`, key, certificate or credential file is in the range; the only matches for secret-shaped patterns are test harnesses setting `GEMINI_API_KEY: ''` to blank it. |
| `render.yaml` | unchanged in the range. |
| Unrelated files staged | none. The ten regenerated screenshots and four untracked `docs/` items were deliberately left out of every commit. |

---

## 8. Production backup and rollback procedure

### Before deploying — mandatory

```bash
# 1. Full database backup, the existing production path.
npm run db:backup:live

# 2. Site Experience configuration backup specifically — small, fast, and
#    exactly what a rollback needs to put back.
npm run site:rollback -- backup --out site-experience-pre-04x.json --confirm-production
```

Keep `site-experience-pre-04x.json` with the release notes. It holds every
area's draft, published and scheduled document plus the preset row.

### Rolling back

**Order matters: the data step comes BEFORE the code goes back.** The older
build cannot read the newer documents, so if the code lands first the site
serves defaults until the data is fixed.

**Path A — discard configuration made since the release (simplest, exact).**

```bash
npm run site:rollback -- restore --in site-experience-pre-04x.json --confirm-production          # dry run
npm run site:rollback -- restore --in site-experience-pre-04x.json --confirm-production --apply
```
Then deploy `011af95c7d3b42979c8c712872a6fa203cd72857`.

**Path B — keep configuration made since the release.**

```bash
npm run site:rollback -- backup --out pre-downgrade.json --confirm-production
npm run site:rollback -- strip --baseline 011af95 --confirm-production            # dry run: prints every field it would remove
npm run site:rollback -- strip --baseline 011af95 --confirm-production --apply
```
`strip` reports `0 could not be made readable` on success and exits non-zero
otherwise. **Do not deploy the older code until it does.** Then deploy the
baseline.

### Custom presets

Preserved on every path. The preset row is never touched by `strip`, and the
baseline build has no `presets` area, so it neither reads nor disturbs it. The
presets are waiting if the release is rolled forward again. If the row must go
for an unrelated reason, deleting it is safe and loses only saved presets.

### What rolling back costs

Every control added by Phase 01 and Phase 02 is removed from whatever has been
configured — appearance only. Section order, content selection, copy, links,
publishing state and schedules all survive both paths intact.

---

## 9. Deployment instructions

**Nothing in this phase has been pushed or deployed. Deployment needs the
owner's explicit approval.**

1. **Confirm the deploy trigger.** `render.yaml` carries `autoDeploy: false`,
   but a push to `main` on 2026-10-13 was live on production about three
   minutes later with no manual step, so the dashboard setting overrides the
   file. **Treat `git push origin main` as the deployment.** Confirm this is
   still true before pushing, and do not push until the backups in §8 exist.
2. **Backups first** — §8, both of them.
3. **Push.** Build command `npm ci --include=dev && npm run build`; pre-deploy
   `npm run db:migrate:deploy` (a no-op, no migrations); start
   `npm run start:production`; health check `/api/health/ready`. Node `>=22 <23`.
4. **No environment variable changes.** Nothing added in these phases reads a
   new variable.
5. **Production drafts are preserved.** This release writes nothing to the
   database on deploy. The existing Homepage and Global Blocks drafts are
   untouched; nothing publishes or schedules by itself.

### Post-deployment verification checklist

Public page, signed out:

- [ ] `/` returns 200 and renders with its **existing published configuration** — same sections, same order, same articles. Any area falling back to defaults means a document failed validation: check the server log for `[SiteExperience] Stored … document is invalid`.
- [ ] The masthead looks exactly as it did — the production navigation document carries no appearance, so the Signature Editorial default must be unchanged.
- [ ] The footer likewise, with its privacy controls, legal links and social icons present.
- [ ] A sport hub, an event page and an article page each return 200.
- [ ] Dark mode on the homepage: headings and card text readable on every band.
- [ ] 390px and 834px: no horizontal overflow, event metadata not overlapping.
- [ ] `/api/health/ready` returns 200.
- [ ] `/sitemap.xml` and `robots.txt` unchanged.

Signed in, as Admin:

- [ ] Site Experience opens; **Overview** shows every area with its real version and no unexpected "draft changes".
- [ ] The Homepage draft is the one that was there before the deploy.
- [ ] **Save draft** is disabled until something changes.
- [ ] Nothing was published or scheduled by the deploy.

---

## 10. Muse AI production acceptance checklist

To be run by Muse against the **deployed, authenticated** CMS, one line per
finding it raised. Each item is a control that must now exist and work.

**Resolved — verify present and effective**

- [ ] **G01 / G02 / G29** A Dark Feature band: heading, view-all link and nested card text all readable; repeat in light and dark.
- [ ] **G03** Inverted heading colour available and applied.
- [ ] **G04 / G22** Cards and items: surface, text colour, padding, border, radius, shadow, gap, title and body typography — on an article list and on the sports directory.
- [ ] **G05 / G06** An event section at 390px: venue, location and cadence wrap or stack, never overlap; metadata layout and alignment configurable.
- [ ] **G07 / G08** Preview offers 320, 360, 390, 430, 768, 834, 1024, 1280 and a custom width; shows ad placeholders, hidden sections and the draft header and footer.
- [ ] **G09a** Section surface and background controls.
- [ ] **G09b** Custom colour, gradient, opacity and border colour, with live contrast feedback. *(Rejected in the register, built under the P01 directive — confirm whether it is wanted.)*
- [ ] **G10** Spacing and typography at a usable granularity, including per-breakpoint.
- [ ] **G11** Heading alignment offers **left, centred and right**.
- [ ] **G12** Image aspect **and** a per-card focal point where a card renders an image.
- [ ] **G14** Independent **tablet** and **mobile** overrides: change the tablet, confirm the phone is unaffected, and the reverse.
- [ ] **G16** Duplicate a section (new unique id); copy an appearance and paste it onto another section, including one of a different type.
- [ ] **G17** Modified controls are marked; a preset shows its change summary before it is applied; individual, group and whole-appearance resets all work.
- [ ] **G18** An advertisement placement is dressable as a frame — and delivery, provider configuration and tracking are unchanged.
- [ ] **G19** Global Block appearance, and a placement override that beats the block's own value per control.
- [ ] **G20** Header and navigation appearance, with the Signature Editorial masthead still the default and keyboard access, search, account, theme and mobile menu all intact.
- [ ] **G21** Footer appearance, with existing content, privacy controls and legal links intact.
- [ ] **G24** No duplicate image-shape options.
- [ ] **G25** A validation failure reads `Homepage → Section 3 → Cards → …`, with the technical path behind a disclosure.
- [ ] **G26** The search-icon control appears only on a search link.
- [ ] **G27** An expired global block shows **Expired**, not a contradictory state.
- [ ] **G28** Outline, search, collapse-all and jump-to make a twelve-section page navigable.
- [ ] **G30 (part)** Appearance copy, paste and saved custom presets; presets persist across a sign-out and are visible to another authorized editor.

**Accepted as backlog — confirm, do not re-raise**

- [ ] **G13** Intro Banner advanced controls — partially resolved.
- [ ] **G15** Split row/column gaps and equal-height cards — deferred.
- [ ] **G23** Timeline month-track styling — deferred.
- [ ] **G30 (rest)** Change history and visual diff — deferred.

**Documentation**

- [ ] SS-DEV-04F.01 §5's "four collapsible panels" now sits inside a larger editor (outline, appearance toolbar, visual preview, Phone/Tablet selector). Confirm the blueprint should be updated rather than the editor.

---

## Verdict

**READY WITH LIMITATIONS.** Integration is verified, the build is clean, the
approved Homepage Assembly contract is honoured, no migration or dependency
changes ship, and no secret is in the range. The limitation is the rollback
data step in §8 — mandatory, now verified and tooled rather than merely
described.

**STOP. Awaiting explicit owner deployment approval. Homepage Assembly has not
been begun.**
