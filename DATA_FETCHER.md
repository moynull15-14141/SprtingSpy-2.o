# Data Fetcher

How the public site decides which articles a configured section shows. This is the current code path; it replaces nothing in `ARCHITECTURE.md` and assumes it.

One resolver serves every consumer. There is no second fetcher, and adding a consumer must not create one.

## Files

| File | Responsibility |
|---|---|
| `server/services/public/contentQuery.ts` | The shared resolver. Query construction, public eligibility, source scopes, query keys, row budgets, deduplication, selection and diagnostics. **Cache-agnostic.** |
| `server/services/public/canonical.ts` | The deterministic serializer behind every key. Sorts object keys recursively, drops `undefined`, preserves array order. |
| `server/services/public/layoutCache.ts` | Consumer-scoped identity for a resolved layout, and the `cachedLayout` helper. |
| `server/services/public/siteLayout.ts` | The homepage consumer: resolves sections, and owns its caching. |
| `server/publicCache.ts` | The one in-process cache. `cached` keys on serialized arguments; `cachedWithKey` keys by a supplied function. |
| `src/lib/siteExperience/types.ts` | The configuration shape and every documented default. |
| `src/lib/siteExperience/validate.ts` | Strict allow-list validation. Unknown fields are rejected. |
| `src/components/admin/site/DataFetcherEditor.tsx` | The CMS editor. |
| `src/components/admin/site/SectionPreview.tsx` | The live preview panel. |
| `server/siteExperiencePreview.ts` + `server/siteExperienceRoutes.ts` | The authenticated preview endpoint. |

## Configuration fields

A section's `source` is an `ArticleSource`. Three fields are required; every other field is optional, and **absent means the behaviour that existed before that field was added**, so a document saved before any of them still means exactly what it meant then.

| Field | Values | Default when absent |
|---|---|---|
| `mode` | `auto` · `manual` · `mixed` | required |
| `auto` | one `AutoSource`: `latest`, `sport` (`<sport>` or `<sport>/<group>`), `event` (`<sport>/<event>`), `type` (category name) | required |
| `articleIds` | up to 12 article ids, unique, order significant | required (`[]` in `auto` mode) |
| `sources` | 1–8 `AutoSource`, combined with OR; replaces `auto` for querying when present | the single `auto` |
| `filters` | see below | no narrowing |
| `exclude` | see below | no removals |
| `sort` | `newest` · `oldest` · `recently_updated` · `title_az` · `manual` | `newest` |
| `offset` | 0–50 | `0` |
| `dedupe` | `page` · `section` · `none` | `page` |
| `fallback` | `backfill` · `leave_gap` · `hide_section` | `backfill` |
| `emptyState` | `{kind:'hide'}` · `{kind:'message', text}` (≤160 chars) | hide |
| `manualFiltering` | `independent` · `strict` | `independent` |

The section's own `count` is the **only** limit on how much a section shows — 1–4 for `featured`, 1–12 for `articles`. There is deliberately no second limit field and no second manual-selection field.

Mode guards the validator enforces, and the editor mirrors by hiding the control: `sort: 'manual'` and `manualFiltering: 'strict'` are rejected in `auto` mode, where there are no picks for them to act on.

### Filters — narrowing the automatic query

`sports`, `groups` (`<sport>/<group>`), `events` (`<sport>/<event>`), `editions` (`<sport>/<event>/<year>`), `articleTypes`, `authors` — each a list of at most 20 unique entries. Plus `publishedAfter` / `publishedBefore` (ISO, inclusive from / exclusive to, and `before` must be later than `after`) and `publishedWithinDays` (1–3650).

**Semantics, fixed:** selections *within* one list are OR'd; separate lists are AND'd. A sport and a category means both must match.

**Filters narrow the automatic query only.** An editor's explicit pick is never dropped for falling outside them — unless `manualFiltering: 'strict'`, which additionally requires a pick to satisfy the section's sources and filters. Use `exclude` to remove an article from every path.

### Exclusions — absolute

`articleIds`, `sports`, `events`, `articleTypes`. Exclusions override the automatic query **and** manual selections, in every mode and under every policy. An event exclusion is written so that an article with no event of its own is unaffected (SQL `NOT (eventSlug = x)` is NULL, not true, for a NULL column).

Public eligibility — published status, visible sport, visible event — is not a filter and cannot be configured away.

### Sorting and offsets

Every automatic sort carries a deterministic tie-break on `id`, so equal sort values never reorder between requests. `manual` keeps the editor's `articleIds` order for the chosen articles and appends automatic content newest-first; it adds no second selection field.

`offset` skips that many results of **this section's own ordered, filtered, exclusion-applied query**, before page-wide deduplication applies to what remains. It lets a second section continue where another left off without double-skipping.

### Resolution policies

**Deduplication** — what a section reads from, and contributes to, the page-wide set of articles already shown:

| Policy | Reads | Contributes |
|---|---|---|
| `page` (default) | yes | yes |
| `section` | no | yes |
| `none` | no | no |

Within one section an article never appears twice under any policy: the query returns each article once however many sources match, and a pick is never also used as automatic fill. A hidden section contributes nothing.

**Fallback** governs **replacement only**. The automatic filling that `mixed` and `auto` perform by design is intentional fill, is counted separately, and is never suppressed. `backfill` replaces an unusable pick from the automatic query, never beyond `min(count, articleIds.length)`; `leave_gap` replaces nothing; `hide_section` drops the section when it resolves below its requested count.

**Precedence:** a disabled section never renders → `hide_section` outranks the empty state, so a suppressed section shows no message → an empty section shows its message if one is set → otherwise it is left out of the page.

### Order of operations

1. Picks are read in `articleIds` order. A pick is dropped when it is not public, is excluded, fails strict filtering, or — under `page` — was already shown. Each reason is counted separately.
2. The automatic window is taken: ordered query result, offset applied, then deduplication per policy, then the picks themselves.
3. `mixed` and `auto` fill to `count` by design. `manual` fills only to replace dropped picks, and only when the fallback policy says to.
4. The result is capped at `count` and, under `page` or `section`, contributed to the page-wide set.

Sections resolve top to bottom, so "already shown" means shown higher up.

## CMS editor

`DataFetcherEditor` edits one `ArticleSource` plus the section's `count`, inside the Site Experience homepage editor. A Basic group is always open; an Advanced group is collapsed and badged with how many optional fields are in use.

Two rules it keeps to:

- **Optional fields are removed, not defaulted,** when switched off. A section using nothing advanced saves the same three-key source it always did, and "Reset advanced settings" restores exactly that shape. This is what keeps stored documents and cache identities stable.
- **Controls that cannot apply to the current mode are hidden,** and switching to `auto` strips the settings that would then be invalid, rather than leaving the document unsavable.

Entities are chosen by name through dependent selectors — events narrow to the chosen sports, editions to the chosen events — so an editor never types an id or a slash-encoded reference.

## Preview endpoint

`POST /api/site-experience/homepage/resolve` → `{ document }`

Behind the Site Experience router's `Admin`/`Editor` gate, CSRF protection and per-user rate limit. **401** anonymous · **403** Reader · **400** unknown body key, missing document, or a validation failure (returning the field path) · **200** staff.

It validates the submitted document, resolves it with `getHomepageSections` — the same shared resolver the public page uses — and returns ordered article summaries with per-section diagnostics and a plain-language explanation of each outcome. It is read-only: nothing is saved, published or cached, and the document is discarded afterwards. It resolves the **whole** document so the section being edited inherits the real page-wide deduplication context.

Articles are projected to nine public fields (`id`, `title`, `url`, `sportName`, `eventName`, `articleType`, `authorName`, `publishedAt`). Diagnostics are counts only — never article identities — and reach the CMS through an optional sink on `getHomepageSections`, never through the public payload.

## Cache identity, invalidation and freshness

Two identities, deliberately separate:

- **Query identity** (`queryKey`) — *which article rows a query needs*. Shared between sections within one resolution so two sections with the same query read the database once. Covers sources, filters, exclusions and sort.
- **Layout identity** (`layoutIdentity`) — *which resolved output a consumer may reuse across requests*. Covers the whole configuration: section order, counts, offsets, policies, manual selections, headings and layouts all change the output even when the rows are identical.

Key shape: `<consumer>/<sha256(canonical({consumer, config}))[0:32]>[@<60s bucket>]`

The consumer is both the prefix and part of the hashed input, so a configuration containing another consumer's name cannot forge its key. The whole configuration is hashed rather than a hand-listed subset — a key assembled by listing fields goes wrong the first time a field is added and nobody updates the list. Keys are fixed length whatever the configuration's size.

**Invalidation** is the existing mechanism, unchanged: every content-bearing `/api` write bumps the generation through `invalidateOnWrite`, and the scheduler wraps scheduled article publication and scheduled Site Experience publication in `beginContentWrite`, which clears the cache and bypasses it for the duration. Entries also expire after `PUBLIC_CACHE_TTL_SECONDS` (default 60) and are bounded at 2000.

**Freshness beyond invalidation:**

- The cache is per process, so a change published by the scheduler or by another instance invalidates only its own process. Because the key is a digest of the configuration, every other process stops reading the old entry as soon as it sees the new document — at most one `siteLayout` TTL later.
- A configuration containing `publishedWithinDays` gets a key carrying a 60 s bucket, so its staleness is bounded **independently of** the configured TTL.

**Previews bypass the shared cache entirely.** `resolveHomepageSections` resolves live when `layout.preview` is set, and the preview endpoint calls the resolver directly. An unpublished draft can never be served to a visitor, and a preview never fills a shared entry.

## Adding a consumer

A second consumer — an editorial layout, a page builder, a global block — should need no new resolver and no new cache.

1. **Resolve** with the shared resolver. Build `ResolvedQuery` values with `queryOf`, give them row budgets with `sourceBudgets`, load them with `loadQueries`, and select per section with `resolveSelection` against one `createDedupeScope()` for the whole page. Follow `siteLayout.ts`; do not reimplement eligibility, scopes or deduplication.
2. **Cache** with `cachedLayout(name, identityOf, loader)`. Give `identityOf` and `loader` the **same input** — that is what makes it impossible for the key and the work to describe different configurations. A loader that re-fetches its own input can disagree with its key and serve the previous result under the new one.
3. **Name** the consumer distinctly in `layoutIdentity`, scoped if it is per-entity (`sportPage:tennis`).
4. **Validate** new configuration with strictly validated named fields in `validate.ts`. No arbitrary query objects and no open maps: unknown keys must be rejected.
5. **Bypass** the shared cache for any draft or unsaved path.
6. **Keep diagnostics out** of whatever the consumer returns to the browser.

## Verification

Each suite creates fixtures in the configured database and removes them in `finally`, reporting `residue=`. Local database only (`.env.local-dev`); they share it and must run sequentially.

| Command | Covers |
|---|---|
| `npm run test:content-query` | The shared resolver, including a 3,000-scenario differential against the pre-extraction behaviour |
| `npm run test:content-query-filters` | Multiple sources, filters, exclusions |
| `npm run test:content-query-sorting` | Sorting, offsets, content limits |
| `npm run test:content-query-policies` | Deduplication, fallback, empty state, manual filtering, diagnostics |
| `npm run test:data-fetcher-cms` | Configuration round-trip, mode guards, preview agreement, authorization, no-write |
| `npm run test:data-fetcher-ui` | The CMS editor and preview in a real browser, through to public rendering (needs `npm run build`) |
| `npm run test:layout-cache` | Cache identity, consumer isolation, invalidation, bounded growth, freshness |
| `npm run test:data-fetcher-integration` | End-to-end scenarios across CMS, resolver, preview, cache and the draft/published/scheduled lifecycle |

## Known limitations and deferred capabilities

1. **One production consumer.** The homepage. Cross-consumer isolation is proven by synthetic consumers, not by live traffic.
2. **Per-process cache.** Inherent to in-process memory. Configuration changes now propagate without invalidation; a *content* change still relies on each process's own generation bump or TTL.
3. **Time-sensitivity beyond relative date filters is TTL-bound only.** Edition timing and scheduled publication depend on the 60 s TTL; only `publishedWithinDays` has the stronger bucket guarantee.
4. **Eviction is FIFO, not LRU** — entries are not reordered on a hit. Bounded and correct, but a hot entry can be evicted by a burst of cold ones.
5. **The whole document is the cache key input,** so an editorial-only change such as a section heading also discards the entry.
6. **A resolved section carries its own configuration** to the browser (PHASE F.1), so an exclusion list is visible in the page payload. Article ids only; no article content.
7. **The preview lists resolved articles, not the rendered section.** The staff draft preview of the public site remains the way to see the rendering.
8. **`hide_section` uses one condition**, `resolved < requested`. It does not distinguish "picks vanished" from "the query is thin"; the diagnostics do.
9. **Deferred, needing migrations:** `most_read` sorting, and tag, athlete, team and organization filters — there are no such models yet.
10. **A desktop navigation item with the search icon ignores its configured `href`** and opens an expanding search panel instead. Deliberate UX; the mobile drawer offers both the configured link and the quick search.
