/**
 * Consumer-scoped identity for cached, resolved layouts (SS-DEV-02G, Batch 5).
 *
 * The Data Fetcher has two different notions of identity, and conflating them
 * is what would make reuse unsafe:
 *
 *   QUERY identity   (`queryKey` in contentQuery.ts) — which ARTICLE ROWS a
 *                    query needs. Shared between sections within one
 *                    resolution so two sections with the same query read the
 *                    database once. It covers sources, filters, exclusions and
 *                    sort, because nothing else changes the rows.
 *
 *   LAYOUT identity  (here) — which RESOLVED OUTPUT a consumer may reuse
 *                    across requests. It covers the WHOLE configuration, not
 *                    just the query: section order, counts, offsets, policies,
 *                    manual selections, headings and layouts all change the
 *                    output even when the rows are identical.
 *
 * The homepage has one cache entry today because it has one document. The
 * moment a second consumer exists — an editorial layout, a page builder, a
 * global block — "one entry per name" stops being safe, in two ways this
 * module closes:
 *
 *   - CROSS-CONSUMER COLLISION. Every key is namespaced by the consumer, and
 *     the namespace is part of the hashed input as well as the prefix, so two
 *     consumers cannot produce the same key even by accident.
 *
 *   - STALE CONFIGURATION REUSE. The key is a digest of the configuration
 *     itself rather than a fixed string, so a changed configuration simply
 *     cannot read an entry built from the old one. That matters beyond tidy
 *     design: the cache is per process (see ARCHITECTURE.md), and a Site
 *     Experience change published by the scheduler, or by another instance,
 *     invalidates only its own process. A configuration-derived key makes the
 *     other processes correct as soon as they see the new document.
 *
 * This module adds no caching layer: it produces a key for the existing
 * `cached()` in server/publicCache.ts, and nothing else.
 */

import { createHash } from 'node:crypto';
import { cachedWithKey } from '../../publicCache';
import { canonicalJson } from './canonical';

/**
 * How long a layout whose content depends on "now" may be reused, whatever
 * PUBLIC_CACHE_TTL_SECONDS is set to. A relative window ("published in the
 * last 7 days") moves continuously, so its identity carries a time bucket of
 * this size; raising the TTL can no longer extend its staleness.
 */
export const VOLATILE_BUCKET_MS = 60_000;

/**
 * True when any part of the configuration makes the result depend on the
 * current time to the minute: a rolling window measured in days from now.
 *
 * SS-DEV-03E adds `withinDays`, the edition equivalent of
 * `publishedWithinDays`. Both are listed explicitly rather than matched by
 * name shape, so a future field that merely contains "days" cannot make every
 * homepage volatile by accident.
 */
const RELATIVE_WINDOW_KEYS = ['publishedWithinDays', 'withinDays'];
export function hasRelativeWindow(config: unknown): boolean {
  if (!config || typeof config !== 'object') return false;
  if (Array.isArray(config)) return config.some(hasRelativeWindow);
  for (const [key, value] of Object.entries(config as Record<string, unknown>)) {
    if (RELATIVE_WINDOW_KEYS.includes(key) && value != null) return true;
    if (hasRelativeWindow(value)) return true;
  }
  return false;
}

/**
 * True when the result depends on the CALENDAR DAY rather than on the minute.
 *
 * An upcoming-editions section is defined by `editionTimingWhere('upcoming')`,
 * which compares against today's UTC date: at midnight an edition stops being
 * upcoming whether or not the configuration changed. A per-minute bucket would
 * be wasteful for that, and no bucket at all would let a cached entry outlive
 * the day it was built for, so such a layout carries the date it was resolved
 * against. A homepage without one of these sections keeps a stable key.
 */
export function hasCalendarWindow(config: unknown): boolean {
  if (!config || typeof config !== 'object') return false;
  if (Array.isArray(config)) return config.some(hasCalendarWindow);
  const o = config as Record<string, unknown>;
  // SS-DEV-04D: a timeline is a calendar by definition — its month window and
  // its timing buckets are both measured against today's UTC date.
  if (o.type === 'upcomingEditions' || o.type === 'editionTimeline') return true;
  for (const value of Object.values(o)) if (hasCalendarWindow(value)) return true;
  return false;
}

const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 32);

/**
 * The cache identity of one consumer's resolved layout.
 *
 * `consumer` names what is being resolved ("homepage", "sportPage:tennis", a
 * block id). It is both the key's prefix, so entries are readable in a dump,
 * and part of the hashed input, so it cannot be spoofed by a configuration
 * that happens to contain the next consumer's name.
 *
 * `config` is everything that changes the output. Pass the whole document, not
 * a hand-picked subset: a key that is built by listing fields goes wrong the
 * first time a field is added and nobody updates the list.
 */
export function layoutIdentity(consumer: string, config: unknown, now = Date.now()): string {
  const body = digest(canonicalJson({ consumer, config }));
  // A volatile layout rotates on a bounded schedule; a stable one never does.
  const bucket = hasRelativeWindow(config) ? `@${Math.floor(now / VOLATILE_BUCKET_MS)}` : '';
  // A calendar-dependent layout additionally carries the UTC date it describes.
  const day = hasCalendarWindow(config) ? `#${new Date(now).toISOString().slice(0, 10)}` : '';
  return `${consumer}/${body}${bucket}${day}`;
}

/**
 * Wraps a resolver so its output is cached per layout identity, through the
 * existing public cache: the same write invalidation, the same TTL, the same
 * entry bound, the same bypass while a write is in flight. No second layer.
 *
 * `identityOf` and `loader` are given the SAME input, so the key and the work
 * can never describe different configurations. A loader that re-fetched its
 * own input could disagree with its key — for instance by reading a layout
 * that another cache entry still holds from before a published change — and
 * would then serve the old result under the new key. Deriving both from one
 * value removes that possibility rather than documenting it away.
 *
 * Callers that must neither read nor fill the shared cache — staff draft
 * previews and the CMS resolve endpoint — call the resolver directly.
 */
export function cachedLayout<I, R>(
  name: string,
  identityOf: (input: I) => string,
  loader: (input: I) => Promise<R>,
): (input: I) => Promise<R> {
  return cachedWithKey(name, identityOf, loader);
}
