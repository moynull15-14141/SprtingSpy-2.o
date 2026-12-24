/**
 * Shared section header checks (SS-DEV-03C).
 *
 *   npm run test:section-header
 *
 * Covers the validation contract for the optional `header` configuration and
 * the default-resolution helpers: backward compatibility of documents saved
 * before it existed, strict rejection of unknown keys, invalid values and
 * unsafe link destinations, per-type applicability, and the rule that no
 * section gains a link it did not already have. Pure validation — no database,
 * no fixtures, no residue.
 */
import { validateHomepage, ConfigError } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { canonicalJson } from '../services/public/canonical';
import {
  DEFAULT_ARCHIVE_LABEL, DEFAULT_DESCRIPTION, DEFAULT_SIDEBAR_HEADING, DEFAULT_VIEW_ALL,
  resolveDescription, resolveViewAll,
} from '../../src/lib/siteExperience/header';
import {
  HEADER_ACCENT_ROLES, HEADER_ALIGNMENTS, HEADER_FONTS, HEADER_LAYOUTS, HEADER_SIZES, HEADER_TEXT_ROLES,
  type HomeSection, type SectionHeaderConfig,
} from '../../src/lib/siteExperience/types';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const err = (doc: unknown): string | null => {
  try { validateHomepage(doc); return null; } catch (e) { return e instanceof ConfigError ? e.message : `unexpected: ${String(e)}`; }
};
const headerOf = (doc: unknown): SectionHeaderConfig | undefined =>
  (validateHomepage(doc).sections[0] as HomeSection & { header?: SectionHeaderConfig }).header;

const make = {
  intro: (x: Record<string, unknown> = {}) => ({ id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy', title: 'Headline', text: '', primaryCta: null, secondaryCta: null, ...x }),
  featured: (x: Record<string, unknown> = {}) => ({ id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'lead-grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, ...x }),
  articles: (x: Record<string, unknown> = {}) => ({ id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null, ...x }),
  featuredEvents: (x: Record<string, unknown> = {}) => ({ id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...x }),
  sportsGrid: (x: Record<string, unknown> = {}) => ({ id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...x }),
  upcomingEditions: (x: Record<string, unknown> = {}) => ({ id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...x }),
  block: (x: Record<string, unknown> = {}) => ({ id: 'promo', type: 'block', enabled: true, blockId: 'promo-block', ...x }),
  adSlot: (x: Record<string, unknown> = {}) => ({ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE', ...x }),
};
const doc = (...sections: Record<string, unknown>[]) => ({ sections });
const HEADER_TYPES = ['featured', 'articles', 'featuredEvents', 'sportsGrid', 'upcomingEditions'] as const;

function main() {
  // ── 1. Backward compatibility ──────────────────────────────────────────
  const live = DEFAULT_SITE_EXPERIENCE.homepage;
  t('the shipped default homepage validates unchanged', same(live, validateHomepage(structuredClone(live))));
  t('no header key is invented for a document without one', !JSON.stringify(validateHomepage(structuredClone(live))).includes('"header"'));
  const legacy = doc(make.intro(), make.featured(), make.articles(), make.featuredEvents(), make.sportsGrid(), make.upcomingEditions(), make.block(), make.adSlot());
  t('a document saved before 03C validates unchanged for all eight types', same(legacy, validateHomepage(structuredClone(legacy))));

  // A document carrying 03B containers but no header is still untouched.
  const withContainers = doc(make.articles({ container: { padding: 'normal' } }), make.featuredEvents({ container: { radius: 'lg' } }));
  t('an 03B document with containers and no header validates unchanged', same(withContainers, validateHomepage(structuredClone(withContainers))));

  // ── 2. Shared controls are accepted everywhere a header renders ────────
  const shared: SectionHeaderConfig = { layout: 'accent', align: 'center', showEyebrow: false, description: 'A subtitle', divider: false, textRole: 'muted', accentRole: 'neutral' };
  for (const type of HEADER_TYPES) {
    const extra = type === 'featured' ? {} : { size: 'lg' as const, font: 'display' as const };
    const want = { ...shared, ...extra };
    const got = headerOf(doc(make[type]({ header: want })));
    t(`${type} accepts its shared header controls`, same(got, want), same(got, want) ? '' : JSON.stringify(got));
  }
  t('one control alone is stored alone', same(headerOf(doc(make.articles({ header: { divider: false } }))), { divider: false }));
  t('an empty header object is accepted and stays empty', same(headerOf(doc(make.articles({ header: {} }))), {}));

  // ── 3. Every enumerated value round-trips ──────────────────────────────
  const enums: [keyof SectionHeaderConfig, readonly string[]][] = [
    ['layout', HEADER_LAYOUTS], ['size', HEADER_SIZES], ['font', HEADER_FONTS],
    ['align', HEADER_ALIGNMENTS], ['textRole', HEADER_TEXT_ROLES], ['accentRole', HEADER_ACCENT_ROLES],
  ];
  let allValues = true;
  for (const [key, values] of enums) for (const v of values) {
    if (!same(headerOf(doc(make.articles({ header: { [key]: v } }))), { [key]: v })) { allValues = false; console.log(`        ${key}=${v} did not round-trip`); }
  }
  t(`all ${enums.reduce((n, [, v]) => n + v.length, 0)} enumerated header values round-trip`, allValues);

  // ── 4. Strict rejection ────────────────────────────────────────────────
  t('an unknown header field is rejected', (err(doc(make.articles({ header: { colour: 'red' } }))) ?? '').includes('unknown field'));
  t('an invalid control value is rejected', (err(doc(make.articles({ header: { layout: 'fancy' } }))) ?? '').includes('must be one of'));
  t('a non-boolean divider is rejected', err(doc(make.articles({ header: { divider: 'yes' } }))) !== null);
  t('a string header is rejected', err(doc(make.articles({ header: 'big' }))) !== null);
  t('a null header is rejected', err(doc(make.articles({ header: null }))) !== null);
  t('a raw CSS payload is rejected', err(doc(make.articles({ header: { style: 'color:red' } }))) !== null);

  // Descriptions stay plain text.
  t('markup in a description is rejected', (err(doc(make.articles({ header: { description: '<b>hi</b>' } }))) ?? '').includes('plain text'));
  t('an over-long description is rejected', (err(doc(make.articles({ header: { description: 'x'.repeat(201) } }))) ?? '').includes('200 characters'));
  t('a 200-character description is accepted', err(doc(make.articles({ header: { description: 'x'.repeat(200) } }))) === null);
  t('markup in a sidebar heading is rejected', err(doc(make.articles({ header: { sidebarHeading: '<i>x</i>' } }))) !== null);

  // Links go through the existing CtaLink validation.
  t('a javascript: view-all destination is rejected', err(doc(make.featuredEvents({ header: { viewAll: { label: 'Go', href: 'javascript:alert(1)' } } }))) !== null);
  t('an admin view-all destination is rejected', (err(doc(make.sportsGrid({ header: { viewAll: { label: 'Go', href: '/admin/' } } }))) ?? '').includes('public page'));
  t('a protocol-relative view-all destination is rejected', err(doc(make.sportsGrid({ header: { viewAll: { label: 'Go', href: '//evil.test/' } } }))) !== null);
  t('a site-path view-all destination is accepted', err(doc(make.sportsGrid({ header: { viewAll: { label: 'Directory', href: '/sports/' } } }))) === null);
  t('an unsafe archive destination is rejected', err(doc(make.articles({ header: { archiveCta: { label: 'Archive', href: 'javascript:void 0' } } }))) !== null);
  t('a null view-all is accepted and means hidden', same(headerOf(doc(make.featuredEvents({ header: { viewAll: null } }))), { viewAll: null }));
  t('a null archive button is accepted and means hidden', same(headerOf(doc(make.articles({ header: { archiveCta: null } }))), { archiveCta: null }));

  // ── 5. Per-type applicability ──────────────────────────────────────────
  for (const field of ['size', 'font', 'sidebarHeading', 'archiveCta'] as const) {
    const value = field === 'size' ? 'lg' : field === 'font' ? 'sans' : field === 'sidebarHeading' ? 'Panel' : null;
    t(`featured rejects header.${field}`, (err(doc(make.featured({ header: { [field]: value } }))) ?? '').includes('unknown field'));
  }
  t('articles rejects header.viewAll (moreLink owns it)',
    (err(doc(make.articles({ header: { viewAll: { label: 'All', href: '/latest/' } } }))) ?? '').includes('unknown field'));
  t('articles accepts the two lead-grid fields',
    err(doc(make.articles({ header: { sidebarHeading: 'Reference', archiveCta: { label: 'Archive', href: '/latest/' } } }))) === null);
  for (const type of ['featuredEvents', 'sportsGrid', 'upcomingEditions'] as const) {
    t(`${type} rejects the lead-grid sidebar fields`, (err(doc(make[type]({ header: { sidebarHeading: 'Panel' } }))) ?? '').includes('unknown field'));
    t(`${type} accepts a view-all link`, err(doc(make[type]({ header: { viewAll: { label: 'More', href: '/events/' } } }))) === null);
  }
  for (const type of ['intro', 'block', 'adSlot'] as const) {
    t(`${type} rejects header entirely`, (err(doc(make[type]({ header: { divider: false } }))) ?? '').includes('unknown field'));
  }

  // ── 6. Container and header never conflict ─────────────────────────────
  const both = validateHomepage(doc(make.articles({ container: { align: 'center', padding: 'normal' }, header: { align: 'left', divider: false } })));
  const section = both.sections[0] as HomeSection & { container?: unknown; header?: unknown };
  t('container and header are stored as separate objects',
    same(section.container, { align: 'center', padding: 'normal' }) && same(section.header, { align: 'left', divider: false }));
  const containerKeys = ['width', 'spaceAbove', 'spaceBelow', 'padding', 'border', 'radius', 'shadow'];
  t('no container field name is reused inside the header',
    containerKeys.every((k) => err(doc(make.articles({ header: { [k]: 'normal' } }))) !== null));

  // ── 7. Default resolution: no new links, existing ones preserved ───────
  t('featured events keeps its built-in view-all by default', same(resolveViewAll('featuredEvents'), DEFAULT_VIEW_ALL.featuredEvents));
  t('the sports grid keeps its built-in view-all by default', same(resolveViewAll('sportsGrid'), DEFAULT_VIEW_ALL.sportsGrid));
  for (const type of ['featured', 'articles', 'upcomingEditions'] as const) {
    t(`${type} gains no view-all link by default`, resolveViewAll(type) === null);
  }
  t('an explicit null hides a built-in view-all', resolveViewAll('featuredEvents', { viewAll: null }) === null);
  t('a configured view-all replaces the built-in one',
    same(resolveViewAll('sportsGrid', { viewAll: { label: 'Browse sports', href: '/sports/' } }), { label: 'Browse sports', href: '/sports/' }));
  t('upcoming editions keeps its built-in strapline by default',
    resolveDescription('upcomingEditions') === DEFAULT_DESCRIPTION.upcomingEditions);
  t('clearing the strapline hides it', resolveDescription('upcomingEditions', { description: '' }) === '');
  t('a configured strapline replaces the built-in one', resolveDescription('upcomingEditions', { description: 'New text' }) === 'New text');
  for (const type of ['featured', 'articles', 'featuredEvents', 'sportsGrid'] as const) {
    t(`${type} shows no description by default`, resolveDescription(type) === '');
  }
  t('the sidebar heading and archive label defaults are the strings the renderer used',
    DEFAULT_SIDEBAR_HEADING === 'Quick Editorial Reference' && DEFAULT_ARCHIVE_LABEL === 'Browse Full Editorial Archive');

  // ── 8. Round-trip stability ────────────────────────────────────────────
  const mixed = validateHomepage(doc(
    make.featured({ header: { layout: 'centered', divider: true } }),
    make.articles({ header: { size: 'lg', description: 'Subtitle', sidebarHeading: 'Reference' }, container: { padding: 'compact' } }),
    make.sportsGrid({ header: { viewAll: null } }),
    make.upcomingEditions({ header: { description: '' } }),
  ));
  t('validate(validate(x)) equals validate(x)', same(validateHomepage(structuredClone(mixed)), mixed));
  const reordered = { sections: mixed.sections.map((s) => Object.fromEntries(Object.entries(s).reverse())) };
  t('key order does not change the canonical form', same(validateHomepage(reordered), mixed));
  const nudged = structuredClone(mixed) as { sections: { header?: SectionHeaderConfig }[] };
  nudged.sections[1].header = { ...nudged.sections[1].header, size: 'sm' };
  t('a header change changes the canonical form', canonicalJson(nudged) !== canonicalJson(mixed));

  // ── 9. Data Fetcher configuration is unaffected ────────────────────────
  const fetcher = make.articles({
    header: { size: 'sm' },
    source: { mode: 'auto', auto: { kind: 'sport', value: 'tennis' }, articleIds: [], sort: 'newest', dedupe: 'section' },
  });
  t('an advanced Data Fetcher source survives beside a header',
    same((validateHomepage(doc(fetcher)).sections[0] as { source?: unknown }).source, (fetcher as { source: unknown }).source));
  t('moreLink survives beside a header',
    same((validateHomepage(doc(make.articles({ header: { size: 'sm' }, moreLink: { label: 'All', href: '/latest/' } }))).sections[0] as { moreLink?: unknown }).moreLink,
      { label: 'All', href: '/latest/' }));

  console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}  ·  residue=0 (no fixtures created)`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
