/**
 * Global Events & Sports Discovery checks (SS-DEV-04E).
 *
 *   npm run test:global-events
 *
 * Covers the three optional presentation capabilities this phase introduced —
 * the event card's `cards.variant`, the block section's `presentation` and its
 * `eyebrow` — together with their applicability, their preset narrowing and
 * the backward compatibility of every document stored before them.
 *
 * Pure: it touches no database, creates no fixtures and leaves no residue.
 * The database-backed behaviour (media eligibility, the rendered overlay, the
 * sports directory, the footer and the CMS) is covered by
 * test:global-events-browser.
 */
import { validateHomepage, ConfigError } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { canonicalJson } from '../services/public/canonical';
import { cardFieldsFor, cardVariantsFor, layoutRejects } from '../../src/lib/siteExperience/applicability';
import { applyPreset, SECTION_PRESETS } from '../../src/lib/siteExperience/presets';
import {
  ARTICLE_CARD_FIELDS, CARD_PRESENTATIONS, CARD_VARIANTS, EVENT_CARD_FIELDS, EVENT_CARD_VARIANTS,
  type HomeSection,
} from '../../src/lib/siteExperience/types';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const err = (doc: unknown): string | null => {
  try { validateHomepage(doc); return null; } catch (e) { return e instanceof ConfigError ? e.message : `unexpected: ${String(e)}`; }
};
const rejects = (name: string, doc: unknown, path: string) => {
  const m = err(doc);
  t(name, !!m && m.includes(path), m ?? 'accepted');
};

type Obj = Record<string, unknown>;
const events = (extra: Obj = {}): Obj =>
  ({ id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Iconic', title: 'Iconic global events', count: 4, ...extra });
const articles = (extra: Obj = {}): Obj =>
  ({ id: 'stories', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest', layout: 'grid', count: 4, moreLink: null,
    source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...extra });
const sports = (extra: Obj = {}): Obj =>
  ({ id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Sports', ...extra });
const block = (extra: Obj = {}): Obj => ({ id: 'commitment', type: 'block', enabled: true, blockId: 'blk-1', ...extra });
const doc = (...sections: Obj[]) => ({ sections });
const first = (...sections: Obj[]) => validateHomepage(doc(...sections)).sections[0];

function main() {
  // ── 1. Backward compatibility ──────────────────────────────────────────
  const live = DEFAULT_SITE_EXPERIENCE.homepage;
  t('the shipped default homepage validates unchanged', same(live, validateHomepage(structuredClone(live))));
  for (const legacy of [events(), sports(), block(), articles()]) {
    t(`a ${legacy.type} section stored before this phase round-trips byte for byte`, same(legacy, first(legacy)));
  }
  t('an event section with no cards group stores none', !Object.hasOwn(first(events()) as object, 'cards'));
  t('a block section with no presentation stores none', !Object.hasOwn(first(block()) as object, 'presentation'));
  t('a block section with no eyebrow stores none', !Object.hasOwn(first(block()) as object, 'eyebrow'));

  // ── 2. The event card's variant ────────────────────────────────────────
  for (const variant of EVENT_CARD_VARIANTS) {
    const s = first(events({ cards: { variant } })) as Extract<HomeSection, { type: 'featuredEvents' }>;
    t(`an event section accepts cards.variant: '${variant}'`, s.cards?.variant === variant);
  }
  for (const variant of ['auto', 'lead', 'standard', 'compact']) {
    rejects(`an event section rejects the article shape '${variant}'`, doc(events({ cards: { variant } })), 'cards.variant');
  }
  rejects('an event section rejects an invented variant', doc(events({ cards: { variant: 'cinematic' } })), 'cards.variant');
  rejects('an article section rejects the event dress \'overlay\'', doc(articles({ cards: { variant: 'overlay' } })), 'cards.variant');
  rejects('an article section rejects \'classic\' as a card shape', doc(articles({ cards: { variant: 'classic' } })), 'cards.variant');
  t('the two vocabularies stay disjoint except by intent',
    !CARD_VARIANTS.some((v) => (EVENT_CARD_VARIANTS as readonly string[]).includes(v)));
  t('cardVariantsFor answers the event vocabulary for an event section',
    same([...cardVariantsFor('featuredEvents')], [...EVENT_CARD_VARIANTS]));
  for (const type of ['articles', 'featured', 'upcomingEditions', 'editionTimeline', 'sportsGrid'] as const) {
    t(`cardVariantsFor keeps the article vocabulary for ${type}`, same([...cardVariantsFor(type)], [...CARD_VARIANTS]));
  }

  // ── 3. Applicability ───────────────────────────────────────────────────
  t('an event card accepts exactly variant, showImage, showDescription and showVenue',
    same([...cardFieldsFor('featuredEvents')], [...EVENT_CARD_FIELDS]));
  t('the article card fields are unchanged', same([...cardFieldsFor('articles')], [...ARTICLE_CARD_FIELDS]));
  /* SS-DEV-04X-P01 added the shared appearance fields to every card type; a
     sport tile still takes none of the content toggles of another type. */
  t('a sport tile still accepts its three counts and tagline, and no other type\'s toggles',
    ['showTagline', 'showEventCount', 'showArticleCount'].every((f) => (cardFieldsFor('sportsGrid') as readonly string[]).includes(f))
    && !['showVenue', 'showExcerpt', 'showAuthor', 'variant'].some((f) => (cardFieldsFor('sportsGrid') as readonly string[]).includes(f)));
  rejects('an event section still rejects an article-only toggle', doc(events({ cards: { showExcerpt: false } })), 'cards');
  rejects('an event section still rejects a sport-tile toggle', doc(events({ cards: { showTagline: false } })), 'cards');
  rejects('a sport tile section rejects a variant', doc(sports({ cards: { variant: 'overlay' } })), 'cards');
  rejects('a timeline section rejects a variant', doc({ id: 'cal', type: 'editionTimeline', enabled: true, eyebrow: '', title: 'Calendar', count: 6, cards: { variant: 'overlay' } }), 'cards');
  t('the lead grid still rejects an article variant, untouched by this phase',
    layoutRejects('lead-grid').cards.includes('variant'));

  // ── 4. Event card visibility ───────────────────────────────────────────
  for (const k of ['showImage', 'showDescription', 'showVenue'] as const) {
    const s = first(events({ cards: { variant: 'overlay', [k]: false } })) as Extract<HomeSection, { type: 'featuredEvents' }>;
    t(`an overlay event section accepts ${k}: false`, s.cards?.[k] === false);
  }
  t('showImage is accepted beside the classic variant too, and simply does nothing there',
    (first(events({ cards: { variant: 'classic', showImage: false } })) as Extract<HomeSection, { type: 'featuredEvents' }>).cards?.showImage === false);

  // ── 5. The block section's editorial presentation ──────────────────────
  for (const presentation of CARD_PRESENTATIONS) {
    const s = first(block({ presentation })) as Extract<HomeSection, { type: 'block' }>;
    t(`a block section accepts presentation: '${presentation}'`, s.presentation === presentation);
  }
  rejects('a block section rejects an invented presentation', doc(block({ presentation: 'immersive' })), 'presentation');
  const eyebrowed = first(block({ eyebrow: 'Our Editorial Commitment', presentation: 'editorial' })) as Extract<HomeSection, { type: 'block' }>;
  t('a block section carries the eyebrow the owner configures', eyebrowed.eyebrow === 'Our Editorial Commitment');
  t('the eyebrow is stored on the section, not on the global block', !Object.hasOwn(eyebrowed, 'blockId') === false && eyebrowed.blockId === 'blk-1');
  rejects('a block eyebrow is bounded', doc(block({ eyebrow: 'x'.repeat(81) })), 'eyebrow');
  t('an 80-character eyebrow is accepted', (first(block({ eyebrow: 'x'.repeat(80) })) as Extract<HomeSection, { type: 'block' }>).eyebrow?.length === 80);
  rejects('a block section still rejects a header group', doc(block({ header: { description: 'x' } })), 'unknown field');
  rejects('a block section still rejects a cards group', doc(block({ cards: { showImage: false } })), 'unknown field');
  rejects('a block section still rejects a grid', doc(block({ grid: { columns: 3 } })), 'unknown field');
  rejects('no other section type accepts a presentation of its own', doc(events({ presentation: 'editorial' })), 'unknown field');
  rejects('an event section rejects a stray eyebrow-shaped presentation value', doc(events({ presentation: 'classic' })), 'unknown field');
  t('a block section keeps its container and mobile groups',
    !err(doc(block({ presentation: 'editorial', container: { background: { kind: 'subtle' }, padding: 'spacious' }, mobile: { padding: 'compact' } }))));

  // ── 6. Presets ─────────────────────────────────────────────────────────
  // A preset writes the whole group it owns (the contract recorded in 04C L6
  // and 04D L5). What matters here is that it cannot write a value the type
  // does not accept, and cannot reach the block's new section-level fields.
  for (const preset of SECTION_PRESETS) {
    const applied = applyPreset(first(events({ cards: { variant: 'overlay' } })) as HomeSection, preset.id);
    const variant = (applied as Extract<HomeSection, { type: 'featuredEvents' }>).cards?.variant;
    t(`preset '${preset.id}' leaves an event section valid`, !err(doc(applied as unknown as Obj)), String(variant));
    t(`preset '${preset.id}' never writes an article shape onto an event card`,
      variant === undefined || (EVENT_CARD_VARIANTS as readonly string[]).includes(variant));
  }
  for (const preset of SECTION_PRESETS) {
    const applied = applyPreset(first(block({ presentation: 'editorial', eyebrow: 'Our Editorial Commitment' })) as HomeSection, preset.id) as Extract<HomeSection, { type: 'block' }>;
    t(`preset '${preset.id}' leaves the block's editorial presentation alone`, applied.presentation === 'editorial' && applied.eyebrow === 'Our Editorial Commitment');
  }

  // ── 7. Nothing else moved ──────────────────────────────────────────────
  t('the event section still bounds its count', !!err(doc(events({ count: 13 }))));
  t('the event selection contract is untouched',
    !err(doc(events({ selection: { mode: 'manual', eventIds: ['e1'], sort: 'name_az', fallback: 'leave_gap' } }))));
  rejects('an unknown event selection field is still refused', doc(events({ selection: { mode: 'auto', timing: ['past'] } })), 'selection');
  t('the sports grid selection contract is untouched',
    !err(doc(sports({ selection: { mode: 'auto', sort: 'name_az', hideEmpty: true, limit: 8, exclude: ['darts'] } }))));

  console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS  ·  residue=0 (no fixtures created)');
  process.exit(failures ? 1 : 0);
}

main();
