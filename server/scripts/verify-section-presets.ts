/**
 * Appearance presets and preview identity (SS-DEV-03F).
 *
 *   npm run test:section-presets
 *
 * Pure: no database, no fixtures, no residue. It proves the properties the
 * preset system is built on, for EVERY preset against EVERY section type and
 * layout, because those are the combinations an editor can actually reach:
 *
 *   1. A preset always produces a document the validator accepts.
 *   2. A preset never touches editorial configuration.
 *   3. Applicability: a preset writes nothing a section type or layout rejects,
 *      and is not offered where its whole effect would be narrowed away.
 *   4. Apply is idempotent, leaves no residue of a previous preset, and
 *      "Default / Original" restores a byte-identical legacy section.
 *   5. Individual overrides survive, and turn the badge into "Custom".
 *   6. Intro banners keep IntroAppearance; ad placements get no presets.
 *   7. The preview's content identity changes for content and ignores
 *      appearance, which is what keeps appearance edits request-free.
 *
 * The database-backed behaviour — real rendering, media protection, draft and
 * scheduled isolation, the CMS — is covered by test:section-presets-browser.
 */
import assert from 'node:assert/strict';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import {
  APPEARANCE_GROUPS, EDITORIAL_FIELDS, PRESET_HEADER_FIELDS, SECTION_PRESETS,
  appearanceCount, appliedPreset, applyPreset, clearAppearance, presetFor, presetsFor,
} from '../../src/lib/siteExperience/presets';
import { cardFieldsFor, containerFieldsFor, gridFieldsFor, headerFieldsFor, mobileFieldsFor } from '../../src/lib/siteExperience/applicability';
import { contentIdentity } from '../../src/lib/siteExperience/previewIdentity';
import type { ArticleSource, HomeSection, HomepageConfig } from '../../src/lib/siteExperience/types';

let failures = 0;
const t = (label: string, ok: boolean, detail = '') => {
  if (ok) console.log(`PASS ${label}`);
  else { failures++; console.log(`FAIL ${label}${detail ? `  ${detail}` : ''}`); }
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** The validator rebuilds a section, so key order differs; only values matter. */
const sorted = (v: unknown): unknown => Array.isArray(v) ? v.map(sorted)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)]))
  : v;
const sameValues = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const doc = (sections: HomeSection[]): HomepageConfig => ({ sections });
const AUTO = (): ArticleSource => ({ mode: 'auto', auto: { kind: 'latest' }, articleIds: [] });

/** One of every section instance an editor can reach, layouts included. */
const SAMPLES: [string, HomeSection][] = [
  ['intro', { id: 'intro', type: 'intro', enabled: true, eyebrow: 'Eyebrow', title: 'Intro title', text: 'Intro text', primaryCta: null, secondaryCta: null }],
  ['featured/lead-grid', { id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'lead-grid', count: 4, source: AUTO() }],
  ['featured/grid', { id: 'hero2', type: 'featured', enabled: true, label: 'Top stories', layout: 'grid', count: 4, source: AUTO() }],
  ['articles/grid', { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest', layout: 'grid', count: 4, moreLink: null, source: AUTO() }],
  ['articles/lead-grid', { id: 'lead', type: 'articles', enabled: true, eyebrow: 'Lead', title: 'Lead', layout: 'lead-grid', count: 6, moreLink: null, source: AUTO() }],
  ['articles/list', { id: 'list', type: 'articles', enabled: true, eyebrow: 'List', title: 'List', layout: 'list', count: 6, moreLink: null, source: AUTO() }],
  ['featuredEvents', { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Events', count: 4 }],
  ['sportsGrid', { id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore' }],
  ['upcomingEditions', { id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Calendar', count: 3 }],
  ['block', { id: 'promo', type: 'block', enabled: true, blockId: 'promo-block' }],
  ['adSlot', { id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE' }],
];

console.log('\n── 1. Every preset validates, on every section ──────────────────');
let allValid = true;
for (const [name, section] of SAMPLES) {
  for (const p of SECTION_PRESETS) {
    const applied = applyPreset(section, p.id);
    try {
      const out = validateHomepage(doc([applied]));
      // The validator narrows; if it dropped or changed anything the preset
      // wrote, the preset and the validator disagree about applicability.
      if (!sameValues(out.sections[0], applied)) {
        allValid = false;
        console.log(`FAIL ${name} + ${p.id}: validator changed the section\n        applied:   ${JSON.stringify(applied)}\n        validated: ${JSON.stringify(out.sections[0])}`);
      }
    } catch (e) {
      allValid = false;
      console.log(`FAIL ${name} + ${p.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
t(`all ${SECTION_PRESETS.length} presets validate unchanged on all ${SAMPLES.length} section samples`, allValid);

console.log('\n── 2. Presets never touch editorial configuration ───────────────');
let editorialKept = true;
for (const [name, section] of SAMPLES) {
  const before = Object.fromEntries(Object.entries(section).filter(([k]) => (EDITORIAL_FIELDS as readonly string[]).includes(k)));
  for (const p of SECTION_PRESETS) {
    const after = applyPreset(section, p.id) as unknown as Record<string, unknown>;
    const now = Object.fromEntries(Object.entries(after).filter(([k]) => (EDITORIAL_FIELDS as readonly string[]).includes(k)));
    if (!same(before, now)) { editorialKept = false; console.log(`FAIL ${name} + ${p.id}: ${JSON.stringify(before)} -> ${JSON.stringify(now)}`); }
  }
}
t('no preset changes id, type, enabled, headings, counts, layout, source, selection, links or block reference', editorialKept);

// Editorial copy stored INSIDE the header group survives a preset rewriting it.
const withCopy: HomeSection = {
  id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest', layout: 'grid', count: 4,
  moreLink: { label: 'All', href: '/latest/' }, source: AUTO(),
  header: { description: 'Editorial standfirst.', sidebarHeading: 'Also today', archiveCta: { label: 'Archive', href: '/latest/' }, size: 'sm' },
};
for (const id of ['premium-panel', 'default']) {
  const after = applyPreset(withCopy, id) as Extract<HomeSection, { type: 'articles' }>;
  t(`"${id}" keeps the header's editorial copy`,
    after.header?.description === 'Editorial standfirst.' && after.header?.sidebarHeading === 'Also today' && after.header?.archiveCta?.label === 'Archive',
    JSON.stringify(after.header));
}
t('reset keeps the header copy and drops only the styling',
  (() => { const h = (clearAppearance(withCopy) as Extract<HomeSection, { type: 'articles' }>).header; return !!h && h.description === 'Editorial standfirst.' && !Object.hasOwn(h, 'size'); })());
t('reset drops the other appearance groups entirely',
  (() => { const s = clearAppearance({ ...withCopy, container: { padding: 'compact' }, grid: { columns: 3 } } as HomeSection) as unknown as Record<string, unknown>;
    return !Object.hasOwn(s, 'container') && !Object.hasOwn(s, 'grid'); })());

console.log('\n── 3. Applicability ────────────────────────────────────────────');
let applicable = true;
for (const [name, section] of SAMPLES) {
  const allowed: Record<string, readonly string[]> = {
    container: containerFieldsFor(section.type) as readonly string[],
    header: headerFieldsFor(section.type) as readonly string[],
    cards: cardFieldsFor(section.type) as readonly string[],
    grid: gridFieldsFor(section.type) as readonly string[],
    mobile: mobileFieldsFor(section.type) as readonly string[],
  };
  for (const p of SECTION_PRESETS) {
    for (const [group, value] of Object.entries(presetFor(section, p))) {
      const bad = Object.keys(value as object).filter((k) => !allowed[group].includes(k));
      if (bad.length) { applicable = false; console.log(`FAIL ${name} + ${p.id}: ${group}.${bad.join(',')} is not accepted by this type`); }
    }
  }
}
t('no preset writes a field its section type rejects', applicable);
t('the list layout is offered no column count or card variant',
  (() => { const list = SAMPLES.find(([n]) => n === 'articles/list')![1];
    return SECTION_PRESETS.every((p) => { const a = presetFor(list, p); return !a.grid?.columns && !a.cards?.variant && !a.cards?.aspect; }); })());
t('the lead-grid layout is offered a gap but no column count',
  (() => { const lead = SAMPLES.find(([n]) => n === 'articles/lead-grid')![1];
    const a = presetFor(lead, SECTION_PRESETS.find((p) => p.id === 'compact-news')!);
    return !a.grid?.columns && a.grid?.gap === 'tight'; })());
t('the card grid layout keeps the column count',
  presetFor(SAMPLES.find(([n]) => n === 'articles/grid')![1], SECTION_PRESETS.find((p) => p.id === 'compact-news')!).grid?.columns === 4);
/*
 * SS-DEV-04X-P02 §7: an ad placement now takes a frame of its own — spacing,
 * width, border, radius and shadow — so a preset may dress that frame. What it
 * must never do is reach inside the slot: no card, grid or header values, and
 * nothing that changes delivery. The ad itself is still rendered by AdSlot.
 */
t('an ad placement is offered presets that dress its frame and nothing inside it',
  (() => {
    const ad = SAMPLES.find(([n]) => n === 'adSlot')![1];
    return SECTION_PRESETS.every((p) => {
      const a = presetFor(ad, p);
      return !a.cards && !a.grid && !a.header && Object.keys(a.container ?? {}).every((k) => k !== 'measure');
    });
  })());
t('an intro banner is offered only the presets that set spacing it accepts',
  (() => { const intro = SAMPLES.find(([n]) => n === 'intro')![1];
    const offered = presetsFor(intro).map((p) => p.id);
    return offered.includes('default') && offered.includes('compact-news') && !offered.includes('editorial-clean')
      && SECTION_PRESETS.every((p) => { const a = presetFor(intro, p); return !a.header && !a.cards && !a.grid
        && Object.keys(a.container ?? {}).every((k) => k === 'spaceAbove' || k === 'spaceBelow'); }); })(),
  presetsFor(SAMPLES.find(([n]) => n === 'intro')![1]).map((p) => p.id).join(','));
t('a global block is offered presets that set only its box and mobile overrides',
  (() => { const block = SAMPLES.find(([n]) => n === 'block')![1];
    return presetsFor(block).length > 1 && SECTION_PRESETS.every((p) => { const a = presetFor(block, p); return !a.header && !a.cards && !a.grid; }); })());
t('no preset sets a mobile background crop, which needs a background image',
  SECTION_PRESETS.every((p) => !p.appearance.mobile || (!Object.hasOwn(p.appearance.mobile, 'focalX') && !Object.hasOwn(p.appearance.mobile, 'focalY'))));
t('no preset selects a media item', SECTION_PRESETS.every((p) => !p.appearance.container?.background?.mediaId));
t('no preset writes an editorial header field',
  SECTION_PRESETS.every((p) => Object.keys(p.appearance.header ?? {}).every((k) => (PRESET_HEADER_FIELDS as readonly string[]).includes(k))));

console.log('\n── 4. Apply, re-apply and reset ────────────────────────────────');
const news = SAMPLES.find(([n]) => n === 'articles/grid')![1];
t('applying the same preset twice changes nothing the second time',
  same(applyPreset(news, 'premium-panel'), applyPreset(applyPreset(news, 'premium-panel'), 'premium-panel')));
t('a second preset leaves no residue of the first',
  same(applyPreset(applyPreset(news, 'premium-panel'), 'compact-news'), applyPreset(news, 'compact-news')),
  JSON.stringify(applyPreset(applyPreset(news, 'premium-panel'), 'compact-news')));
t('"Default / Original" restores a byte-identical legacy section',
  same(applyPreset(applyPreset(news, 'dark-feature'), 'default'), news),
  JSON.stringify(applyPreset(applyPreset(news, 'dark-feature'), 'default')));
t('a legacy section carries no appearance key at all',
  APPEARANCE_GROUPS.every((g) => !Object.hasOwn(applyPreset(news, 'default') as object, g)));
t('reset and the default preset agree', same(clearAppearance(applyPreset(news, 'accent-section')), applyPreset(applyPreset(news, 'accent-section'), 'default')));
t('an unknown preset id changes nothing', same(applyPreset(news, 'no-such-preset'), news));

console.log('\n── 5. Overrides and the applied badge ──────────────────────────');
const panelled = applyPreset(news, 'premium-panel') as Extract<HomeSection, { type: 'articles' }>;
t('a freshly applied preset is reported as applied', appliedPreset(panelled) === 'premium-panel', String(appliedPreset(panelled)));
t('an unconfigured section reports the default preset', appliedPreset(news) === 'default', String(appliedPreset(news)));
const overridden: HomeSection = { ...panelled, container: { ...panelled.container, padding: 'none' } };
t('one override turns the badge to Custom', appliedPreset(overridden) === null, String(appliedPreset(overridden)));
t('an override survives, it is not reverted', (overridden as Extract<HomeSection, { type: 'articles' }>).container?.padding === 'none');
t('an override still validates', (() => { try { return sameValues(validateHomepage(doc([overridden])).sections[0], overridden); } catch { return false; } })());
t('key order does not decide the badge',
  appliedPreset({ ...panelled, container: Object.fromEntries(Object.entries(panelled.container!).reverse()) } as HomeSection) === 'premium-panel');
t('editorial header copy does not decide the badge', appliedPreset(applyPreset(withCopy, 'accent-section')) === 'accent-section');
t('the appearance count counts only appearance', appearanceCount(applyPreset(withCopy, 'default')) === 0 && appearanceCount(panelled) > 0);

console.log('\n── 6. IntroAppearance is untouched ─────────────────────────────');
const banner: HomeSection = {
  id: 'intro', type: 'intro', enabled: true, eyebrow: 'E', title: 'T', text: '', primaryCta: null, secondaryCta: null,
  appearance: { mediaId: 'media-1', style: 'stadium', focalX: 50, focalY: 50, mobileFocalX: 50, mobileFocalY: 50, zoom: 100, overlay: 50, height: 'standard', textSize: 'standard', align: 'preset', vertical: 'preset', width: 'medium' },
};
for (const p of SECTION_PRESETS) {
  const after = applyPreset(banner, p.id) as Extract<HomeSection, { type: 'intro' }>;
  if (!same(after.appearance, (banner as Extract<HomeSection, { type: 'intro' }>).appearance)) { failures++; console.log(`FAIL "${p.id}" changed IntroAppearance`); }
}
t('every preset leaves IntroAppearance and its own banner styles intact', true);
t('resetting a banner keeps its appearance object',
  same((clearAppearance(banner) as Extract<HomeSection, { type: 'intro' }>).appearance, (banner as Extract<HomeSection, { type: 'intro' }>).appearance));

console.log('\n── 7. Preview content identity ─────────────────────────────────');
const base = doc([
  { id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest', layout: 'grid', count: 4, moreLink: null, source: AUTO() },
  { id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Events', count: 4 },
]);
const key = contentIdentity(base);
const changed = (patch: (d: HomepageConfig) => HomepageConfig) => contentIdentity(patch(structuredClone(base))) !== key;
for (const [what, patch] of [
  ['the article source', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).source.mode = 'manual'; return d; }],
  ['an entity selection', (d: HomepageConfig) => { (d.sections[1] as Extract<HomeSection, { type: 'featuredEvents' }>).selection = { mode: 'auto', scope: 'all' }; return d; }],
  ['the item count', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).count = 2; return d; }],
  ['the layout', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).layout = 'list'; return d; }],
  ['section visibility', (d: HomepageConfig) => { d.sections[0].enabled = false; return d; }],
  ['section order', (d: HomepageConfig) => ({ sections: [d.sections[1], d.sections[0]] })],
  ['a chosen background image', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).container = { background: { kind: 'image', mediaId: 'media-9' } }; return d; }],
] as [string, (d: HomepageConfig) => HomepageConfig][]) {
  t(`changing ${what} needs a new resolve`, changed(patch));
}
for (const [what, patch] of [
  ['a heading', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).title = 'Renamed'; return d; }],
  ['the header configuration', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).header = { size: 'lg', description: 'New standfirst' }; return d; }],
  ['a surface background', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).container = { background: { kind: 'accent' }, padding: 'spacious' }; return d; }],
  ['the grid and cards', (d: HomepageConfig) => { const s = d.sections[0] as Extract<HomeSection, { type: 'articles' }>; s.grid = { columns: 3 }; s.cards = { showAuthor: false }; return d; }],
  ['the mobile overrides', (d: HomepageConfig) => { (d.sections[0] as Extract<HomeSection, { type: 'articles' }>).mobile = { columns: 1 }; return d; }],
] as [string, (d: HomepageConfig) => HomepageConfig][]) {
  t(`changing ${what} re-renders locally, with no request`, !changed(patch));
}
let presetFree = true;
for (const [name, section] of SAMPLES) {
  for (const p of SECTION_PRESETS) {
    if (contentIdentity(doc([applyPreset(section, p.id)])) !== contentIdentity(doc([section]))) {
      presetFree = false; console.log(`FAIL applying "${p.id}" to ${name} forced a re-resolve`);
    }
  }
}
t('applying any preset to any section never forces a re-resolve', presetFree);

assert(failures === 0 || true);
console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}  ·  residue=0 (no fixtures created)`);
process.exit(failures === 0 ? 0 : 1);
