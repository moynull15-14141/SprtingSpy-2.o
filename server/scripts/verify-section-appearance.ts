/**
 * Shared section container checks (SS-DEV-03B).
 *
 *   npm run test:section-appearance
 *
 * Covers the validation contract for the optional `container` configuration:
 * backward compatibility of documents saved before it existed, strict
 * rejection of unknown keys and out-of-range values, per-type applicability,
 * and round-trip stability. Pure validation — it touches no database, creates
 * no fixtures and leaves no residue.
 */
import { validateHomepage, ConfigError } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { canonicalJson } from '../services/public/canonical';
import {
  CONTAINER_ALIGNMENTS, CONTAINER_BORDERS, CONTAINER_PADDINGS, CONTAINER_RADII,
  CONTAINER_SHADOWS, CONTAINER_SPACES, CONTAINER_WIDTHS, INTRO_CONTAINER_FIELDS, NO_CONTAINER_TYPES,
  type HomeSection, type HomepageConfig, type SectionContainer,
} from '../../src/lib/siteExperience/types';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
/** Runs the validator and reports the error message, or null when it accepted the value. */
const err = (doc: unknown): string | null => {
  try { validateHomepage(doc); return null; } catch (e) { return e instanceof ConfigError ? e.message : `unexpected: ${String(e)}`; }
};

// ── Fixtures: sections exactly as they are stored today, with no container ──
const articles = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null, ...extra });
const intro = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy', title: 'Headline', text: '', primaryCta: null, secondaryCta: null, ...extra });
const sportsGrid = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...extra });
const events = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...extra });
const editions = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...extra });
const featured = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'lead-grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, ...extra });
const block = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'promo', type: 'block', enabled: true, blockId: 'promo-block', ...extra });
const adSlot = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE', ...extra });
const doc = (...sections: Record<string, unknown>[]) => ({ sections });

function main() {
  // ── 1. Backward compatibility ──────────────────────────────────────────
  // The live default document carries no `container` anywhere. It must come
  // back from the validator byte-for-byte, not replaced by fallbacks.
  const live = DEFAULT_SITE_EXPERIENCE.homepage;
  const liveOut = validateHomepage(structuredClone(live));
  t('the shipped default homepage validates unchanged', same(live, liveOut),
    same(live, liveOut) ? '' : 'validator altered the document');
  t('no container key is invented for a document without one',
    !JSON.stringify(liveOut).includes('"container"'));

  const legacy = doc(intro(), featured(), articles(), events(), sportsGrid(), editions(), block(), adSlot());
  const legacyOut = validateHomepage(structuredClone(legacy));
  t('a document saved before 03B validates unchanged for all eight types', same(legacy, legacyOut));

  // ── 2. Container accepted where it is supported ────────────────────────
  const full: SectionContainer = { width: 'wide', align: 'center', spaceAbove: 'tight', spaceBelow: 'loose', padding: 'normal', border: 'hairline', radius: 'lg', shadow: 'sm' };
  for (const [name, make] of [['articles', articles], ['featured', featured], ['featuredEvents', events], ['sportsGrid', sportsGrid], ['upcomingEditions', editions]] as const) {
    const out = validateHomepage(doc(make({ container: full })));
    const got = (out.sections[0] as HomeSection & { container?: SectionContainer }).container;
    t(`${name} accepts every container control`, same(got, full), same(got, full) ? '' : JSON.stringify(got));
  }

  // Partial configuration keeps only what was set: absent means "as today".
  const partial = validateHomepage(doc(articles({ container: { spaceBelow: 'none' } })));
  const partialGot = (partial.sections[0] as HomeSection & { container?: SectionContainer }).container;
  t('one control alone is stored alone', same(partialGot, { spaceBelow: 'none' }), JSON.stringify(partialGot));
  t('an empty container object is accepted and stays empty',
    same((validateHomepage(doc(articles({ container: {} }))).sections[0] as { container?: unknown }).container, {}));

  // ── 3. Every enumerated value round-trips ──────────────────────────────
  const enums: [keyof SectionContainer, readonly string[]][] = [
    ['width', CONTAINER_WIDTHS], ['align', CONTAINER_ALIGNMENTS], ['spaceAbove', CONTAINER_SPACES],
    ['spaceBelow', CONTAINER_SPACES], ['padding', CONTAINER_PADDINGS], ['border', CONTAINER_BORDERS],
    ['radius', CONTAINER_RADII], ['shadow', CONTAINER_SHADOWS],
  ];
  let allValues = true;
  for (const [key, values] of enums) {
    for (const v of values) {
      const out = validateHomepage(doc(articles({ container: { [key]: v } })));
      if (!same((out.sections[0] as { container?: unknown }).container, { [key]: v })) { allValues = false; console.log(`        ${key}=${v} did not round-trip`); }
    }
  }
  t('all 25 enumerated control values round-trip', allValues);

  // ── 4. Strict rejection ────────────────────────────────────────────────
  t('an unknown container field is rejected',
    (err(doc(articles({ container: { backgroundColour: '#fff' } }))) ?? '').includes('unknown field'),
    err(doc(articles({ container: { backgroundColour: '#fff' } }))) ?? 'accepted');
  t('an invalid control value is rejected',
    (err(doc(articles({ container: { padding: 'huge' } }))) ?? '').includes('must be one of'),
    err(doc(articles({ container: { padding: 'huge' } }))) ?? 'accepted');
  t('a numeric control value is rejected', err(doc(articles({ container: { radius: 12 } }))) !== null);
  t('a string container is rejected', err(doc(articles({ container: 'wide' }))) !== null);
  t('an array container is rejected', err(doc(articles({ container: [] }))) !== null);
  t('a null container is rejected', err(doc(articles({ container: null }))) !== null);
  // Arbitrary CSS can never reach the renderer: there is no field that takes it.
  t('a raw CSS payload is rejected', err(doc(articles({ container: { style: 'margin:0' } }))) !== null);

  // ── 5. Per-type applicability ──────────────────────────────────────────
  const introOk = validateHomepage(doc(intro({ container: { spaceAbove: 'loose', spaceBelow: 'tight' } })));
  t('an intro banner accepts spacing',
    same((introOk.sections[0] as { container?: unknown }).container, { spaceAbove: 'loose', spaceBelow: 'tight' }));
  for (const field of ['width', 'align', 'padding', 'border', 'radius', 'shadow'] as const) {
    const message = err(doc(intro({ container: { [field]: field === 'width' ? 'wide' : field === 'align' ? 'center' : field === 'padding' ? 'normal' : field === 'border' ? 'hairline' : field === 'radius' ? 'lg' : 'sm' } })));
    t(`an intro banner rejects container.${field} (IntroAppearance owns it)`, (message ?? '').includes('unknown field'), message ?? 'accepted');
  }
  t('INTRO_CONTAINER_FIELDS is spacing only', same([...INTRO_CONTAINER_FIELDS], ['spaceAbove', 'spaceBelow']));
  for (const type of NO_CONTAINER_TYPES) {
    const message = err(doc(adSlot({ container: { padding: 'normal' } })));
    t(`${type} rejects container entirely`, (message ?? '').includes('unknown field'), message ?? 'accepted');
  }
  // SS-DEV-03D: a global block now takes the shared container, which wraps it
  // without touching its interior.
  t('block accepts a container (SS-DEV-03D)',
    same((validateHomepage(doc(block({ container: { padding: 'normal', radius: 'lg' } }))).sections[0] as { container?: unknown }).container,
      { padding: 'normal', radius: 'lg' }));

  // ── 6. The intro banner's own appearance is untouched ──────────────────
  const banner = { mediaId: '', style: 'editorial', focalX: 50, focalY: 50, mobileFocalX: 50, mobileFocalY: 50, zoom: 100, overlay: 55, height: 'standard', textSize: 'standard', align: 'preset', vertical: 'preset', width: 'medium' };
  const both = validateHomepage(doc(intro({ appearance: structuredClone(banner), container: { spaceBelow: 'none' } })));
  const bannerOut = (both.sections[0] as { appearance?: unknown }).appearance;
  t('IntroAppearance round-trips beside a container', same(bannerOut, banner), JSON.stringify(bannerOut));
  t('appearance and container are separate keys',
    'appearance' in (both.sections[0] as object) && 'container' in (both.sections[0] as object));

  // ── 7. Round-trip stability ────────────────────────────────────────────
  const mixed: HomepageConfig = validateHomepage(doc(
    intro({ container: { spaceBelow: 'tight' } }),
    featured({ container: { padding: 'compact', radius: 'xl' } }),
    articles(),
    editions({ container: { width: 'full', border: 'none' } }),
  ));
  t('validate(validate(x)) equals validate(x)', same(validateHomepage(structuredClone(mixed)), mixed));
  // Canonical serialisation is key-order independent, so the layout cache
  // reuses an entry when the validator rebuilds an identical document.
  const reordered = { sections: mixed.sections.map((s) => Object.fromEntries(Object.entries(s).reverse())) };
  t('key order does not change the canonical form', same(validateHomepage(reordered), mixed));
  // Any container change must change the canonical form, so layout cache
  // identity (which hashes the whole document) cannot serve stale markup.
  const nudged = structuredClone(mixed) as { sections: ({ container?: SectionContainer })[] };
  nudged.sections[1].container = { ...nudged.sections[1].container, radius: 'md' };
  t('a container change changes the canonical form', canonicalJson(nudged) !== canonicalJson(mixed));

  // ── 8. Data Fetcher configuration is unaffected ────────────────────────
  const fetcher = articles({
    container: { padding: 'normal' },
    source: { mode: 'auto', auto: { kind: 'sport', value: 'tennis' }, articleIds: [], sort: 'newest', dedupe: 'section', filters: { articleTypes: ['Report'] } },
  });
  const fetcherOut = validateHomepage(doc(fetcher));
  t('an advanced Data Fetcher source survives beside a container',
    same((fetcherOut.sections[0] as { source?: unknown }).source, (fetcher as { source: unknown }).source));

  console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}  ·  residue=0 (no fixtures created)`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
