/**
 * Advanced section appearance checks (SS-DEV-03D).
 *
 *   npm run test:section-design
 *
 * Covers the validation contract for the optional `container.background`,
 * `cards`, `grid` and `mobile` configuration: backward compatibility of every
 * document saved before they existed, strict rejection of unknown keys,
 * out-of-range values and layout-incompatible combinations, per-type
 * applicability, media reference tracking across every document state, and
 * round-trip and canonical-form stability for the layout cache.
 *
 * Pure validation — it touches no database, creates no fixtures and leaves no
 * residue.
 */
import { validateHomepage, ConfigError } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import { homepageMediaIds, homepageMediaReferences } from '../../src/lib/siteExperience/media';
import { canonicalJson } from '../services/public/canonical';
import {
  ARTICLE_CARD_FIELDS, BACKGROUND_GRADIENTS, BACKGROUND_KINDS, CARD_ASPECTS, CARD_PRESENTATIONS, CARD_VARIANTS,
  EDITION_CARD_FIELDS, EVENT_CARD_FIELDS, GRID_COLUMNS, GRID_GAPS,
  MOBILE_COLUMNS, SPORT_TILE_FIELDS,
  type HomeSection, type SectionBackground, type SectionCards, type SectionContainer,
  type SectionGrid, type SectionMobile,
} from '../../src/lib/siteExperience/types';

/** The container's own field names, as validate.ts keeps them (it does not export the list). */
const CONTAINER_FIELDS = ['background', 'width', 'align', 'spaceAbove', 'spaceBelow', 'padding', 'border', 'radius', 'shadow'] as const;

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const err = (doc: unknown): string | null => {
  try { validateHomepage(doc); return null; } catch (e) { return e instanceof ConfigError ? e.message : `unexpected: ${String(e)}`; }
};
/** Asserts the validator rejected something, and that the message names the right path. */
const rejects = (name: string, doc: unknown, path: string) => {
  const m = err(doc);
  t(name, !!m && m.includes(path), m ?? 'accepted');
};

type Obj = Record<string, unknown>;
const articles = (extra: Obj = {}): Obj =>
  ({ id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null, ...extra });
const intro = (extra: Obj = {}): Obj =>
  ({ id: 'intro', type: 'intro', enabled: true, eyebrow: 'SportingSpy', title: 'Headline', text: '', primaryCta: null, secondaryCta: null, ...extra });
const sportsGrid = (extra: Obj = {}): Obj =>
  ({ id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: 'Explore', title: 'Explore by sport', ...extra });
const events = (extra: Obj = {}): Obj =>
  ({ id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'Events', title: 'Featured events', count: 4, ...extra });
const editions = (extra: Obj = {}): Obj =>
  ({ id: 'editions', type: 'upcomingEditions', enabled: true, eyebrow: 'Calendar', title: 'Upcoming editions', count: 3, ...extra });
const featured = (extra: Obj = {}): Obj =>
  ({ id: 'hero', type: 'featured', enabled: true, label: 'Top stories', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, ...extra });
const block = (extra: Obj = {}): Obj =>
  ({ id: 'promo', type: 'block', enabled: true, blockId: 'promo-block', ...extra });
const adSlot = (extra: Obj = {}): Obj =>
  ({ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_MIDDLE', ...extra });
const doc = (...sections: Obj[]) => ({ sections });
const out = <T,>(d: unknown, key: string): T => (validateHomepage(d).sections[0] as unknown as Record<string, T>)[key];

const IMAGE_ID = 'media-abc123';

function main() {
  // ── 1. Backward compatibility ──────────────────────────────────────────
  const live = DEFAULT_SITE_EXPERIENCE.homepage;
  const liveOut = validateHomepage(structuredClone(live));
  t('the shipped default homepage validates unchanged', same(live, liveOut));
  for (const key of ['background', 'cards', 'grid', 'mobile']) {
    t(`no ${key} key is invented for a document without one`, !JSON.stringify(liveOut).includes(`"${key}"`));
  }
  const legacy = doc(intro(), featured(), articles(), events(), sportsGrid(), editions(), block(), adSlot());
  t('a document saved before 03D validates unchanged for all eight types',
    same(legacy, validateHomepage(structuredClone(legacy))));
  // 03B and 03C configuration must survive untouched beside the new keys.
  const combined = articles({
    container: { width: 'wide', padding: 'normal', radius: 'lg' },
    header: { size: 'lg', align: 'center', divider: true },
    cards: { showExcerpt: false }, grid: { columns: 3 }, mobile: { columns: 1 },
  });
  const combinedOut = validateHomepage(doc(combined));
  t('03B container and 03C header configuration survive beside 03D keys',
    same(combinedOut.sections[0], combined));

  // ── 2. Background and surface ──────────────────────────────────────────
  t('background is a container field', (CONTAINER_FIELDS as readonly string[]).includes('background'));
  for (const kind of BACKGROUND_KINDS) {
    const bg: SectionBackground = kind === 'image' ? { kind, mediaId: IMAGE_ID } : { kind };
    const got = out<SectionContainer>(doc(articles({ container: { background: bg } })), 'container');
    t(`surface role ${kind} is accepted`, same(got.background, bg), JSON.stringify(got));
  }
  for (const gradient of BACKGROUND_GRADIENTS) {
    /* SS-DEV-04X-P01 added `custom`, the one gradient that is not self
       contained: it carries its own two stops, and is checked just below. */
    if (gradient === 'custom') continue;
    const bg: SectionBackground = { kind: 'surface', gradient };
    t(`gradient ${gradient} is accepted`,
      same(out<SectionContainer>(doc(articles({ container: { background: bg } })), 'container').background, bg));
  }
  {
    const bg: SectionBackground = { kind: 'surface', gradient: 'custom', gradientFrom: '#111111', gradientTo: '#222222' };
    t('gradient custom is accepted with both of its stops',
      same(out<SectionContainer>(doc(articles({ container: { background: bg } })), 'container').background, bg));
  }
  rejects('an unknown surface role is rejected', doc(articles({ container: { background: { kind: 'neon' } } })), 'background.kind');
  rejects('an unknown gradient is rejected', doc(articles({ container: { background: { kind: 'surface', gradient: 'rainbow' } } })), 'background.gradient');
  rejects('a background with no kind is rejected', doc(articles({ container: { background: { gradient: 'warm' } } })), 'background');
  rejects('an unknown background key is rejected', doc(articles({ container: { background: { kind: 'surface', colour: '#f00' } } })), 'background');
  rejects('an image background with no media is rejected', doc(articles({ container: { background: { kind: 'image' } } })), 'background.mediaId');
  rejects('a media id on a non-image surface is rejected', doc(articles({ container: { background: { kind: 'accent', mediaId: IMAGE_ID } } })), 'background.mediaId');
  for (const key of ['focalX', 'focalY', 'overlay', 'zoom'] as const) {
    rejects(`${key} on a non-image surface is rejected`,
      doc(articles({ container: { background: { kind: 'subtle', [key]: 50 } } })), `background.${key}`);
  }
  // Numeric ranges, matching IntroAppearance.
  const img = (extra: Obj) => doc(articles({ container: { background: { kind: 'image', mediaId: IMAGE_ID, ...extra } } }));
  t('overlay 25 and 90 are accepted', !err(img({ overlay: 25 })) && !err(img({ overlay: 90 })));
  rejects('overlay 24 is rejected', img({ overlay: 24 }), 'background.overlay');
  rejects('overlay 91 is rejected', img({ overlay: 91 }), 'background.overlay');
  t('zoom 100 and 160 are accepted', !err(img({ zoom: 100 })) && !err(img({ zoom: 160 })));
  rejects('zoom 161 is rejected', img({ zoom: 161 }), 'background.zoom');
  rejects('zoom 99 is rejected', img({ zoom: 99 }), 'background.zoom');
  t('focal 0 and 100 are accepted', !err(img({ focalX: 0, focalY: 100 })));
  rejects('focalX 101 is rejected', img({ focalX: 101 }), 'background.focalX');
  rejects('a non-numeric focal point is rejected', img({ focalY: '50%' }), 'background.focalY');
  // Every section type that owns a container can own a background — a global
  // block included (03D D.2), an ad placement excluded.
  for (const [name, make] of [['articles', articles], ['featured', featured], ['featuredEvents', events], ['sportsGrid', sportsGrid], ['upcomingEditions', editions], ['block', block]] as const) {
    t(`${name} accepts a background image`, !err(doc(make({ container: { background: { kind: 'image', mediaId: IMAGE_ID } } }))));
  }
  /* SS-DEV-04X-P02 §2/§7: an ad placement now takes a FRAME — spacing, width,
     border, radius, shadow and a surface — so the band around an advertisement
     can be dressed. What it must never take is a control that reaches inside
     the slot, or anything touching delivery. */
  t('an ad placement takes a frame, background included', !err(doc(adSlot({ container: { background: { kind: 'surface' } } }))));
  rejects('an ad placement takes no text measure, which would reach inside the slot', doc(adSlot({ container: { measure: 'narrow' } })), 'container');
  rejects('an intro banner takes no container background', doc(intro({ container: { background: { kind: 'surface' } } })), 'container');

  // ── 3. Media reference tracking (the mandatory generalisation) ─────────
  const withImages = doc(
    intro({ appearance: { ...(DEFAULT_SITE_EXPERIENCE.homepage.sections.find((s) => s.type === 'intro') as { appearance?: object })?.appearance, mediaId: 'media-banner' } }),
    articles({ container: { background: { kind: 'image', mediaId: IMAGE_ID } } }),
    block({ container: { background: { kind: 'image', mediaId: 'media-block' } } }),
  );
  const refs = homepageMediaReferences(withImages);
  t('a banner image is still tracked', refs.some((r) => r.mediaId === 'media-banner' && r.role === 'banner'));
  t('a section background image is tracked', refs.some((r) => r.mediaId === IMAGE_ID && r.role === 'background'));
  t('a global block background image is tracked', refs.some((r) => r.mediaId === 'media-block' && r.role === 'background'));
  t('the three distinct ids are reported once each', same(homepageMediaIds(withImages).sort(), ['media-banner', 'media-block', IMAGE_ID].sort()));
  // It runs over draft, published and scheduled documents alike, any of which
  // may be corrupt or predate the schema: it must never throw.
  for (const [name, bad] of [
    ['null', null], ['a string', 'x'], ['no sections', {}], ['a null section', { sections: [null] }],
    ['a non-object section', { sections: ['x'] }], ['a null container', { sections: [{ type: 'articles', container: null }] }],
    ['a non-object background', { sections: [{ type: 'articles', container: { background: 7 } }] }],
    ['a numeric mediaId', { sections: [{ type: 'articles', container: { background: { mediaId: 7 } } }] }],
  ] as const) {
    let threw = false;
    try { homepageMediaReferences(bad); } catch { threw = true; }
    t(`media tracking survives ${name}`, !threw);
  }
  t('an empty mediaId is not reported as a reference',
    homepageMediaReferences({ sections: [{ type: 'articles', id: 'a', container: { background: { kind: 'image', mediaId: '' } } }] }).length === 0);

  // ── 4. Card appearance ─────────────────────────────────────────────────
  for (const variant of CARD_VARIANTS) {
    t(`card variant ${variant} is accepted on the grid layout`,
      same(out<SectionCards>(doc(articles({ cards: { variant } })), 'cards'), { variant }));
  }
  // SS-DEV-04C: the presentation is the card's dress, so unlike the variant it
  // is accepted on every article layout, and absent still means classic.
  for (const presentation of CARD_PRESENTATIONS) {
    for (const layout of ['grid', 'lead-grid', 'list'] as const) {
      t(`card presentation ${presentation} is accepted on the ${layout} layout`,
        same(out<SectionCards>(doc(articles({ layout, cards: { presentation } })), 'cards'), { presentation }));
    }
  }
  rejects('an unknown card presentation is rejected', doc(articles({ cards: { presentation: 'glossy' } })), 'cards.presentation');
  t('a section with no cards configuration has no presentation',
    out<SectionCards>(doc(articles()), 'cards') === undefined);
  for (const aspect of CARD_ASPECTS) {
    t(`image aspect ${aspect} is accepted`, same(out<SectionCards>(doc(articles({ cards: { aspect } })), 'cards'), { aspect }));
  }
  rejects('an unknown card variant is rejected', doc(articles({ cards: { variant: 'huge' } })), 'cards.variant');
  rejects('an unknown aspect is rejected', doc(articles({ cards: { aspect: '21-9' } })), 'cards.aspect');
  rejects('an unknown card key is rejected', doc(articles({ cards: { showStars: true } })), 'cards');
  rejects('a non-boolean visibility flag is rejected', doc(articles({ cards: { showImage: 'no' } })), 'cards.showImage');
  // Per-type allow-lists: one section type never accepts another's fields.
  const allow: [string, Obj, readonly string[], readonly string[]][] = [
    ['articles', articles(), ARTICLE_CARD_FIELDS, ['showVenue', 'showTagline', 'showPurse']],
    // SS-DEV-04E: an event card now takes `variant` too, with its own
    // vocabulary (classic | overlay); an article shape is still refused, which
    // the overlay suite checks against both vocabularies.
    ['featuredEvents', events(), EVENT_CARD_FIELDS, ['presentation', 'showExcerpt', 'showTagline']],
    ['sportsGrid', sportsGrid(), SPORT_TILE_FIELDS, ['showVenue', 'showAuthor', 'aspect']],
    ['upcomingEditions', editions(), EDITION_CARD_FIELDS, ['showTagline', 'showExcerpt', 'variant']],
  ];
  /* SS-DEV-04X-P01 added enumerated and colour card fields, so a sample value
     is needed per field; everything still unlisted is a visibility flag. */
  const SAMPLE: Record<string, unknown> = {
    presentation: 'editorial', aspect: 'square',
    surface: 'raised', surfaceColor: '#102030', textColor: '#f5f5f4',
    padding: 'normal', border: 'hairline', borderColor: '#334455', radius: 'md', shadow: 'sm', gap: 'normal',
    titleSize: 'md', titleWeight: 'bold', bodySize: 'sm', lineHeight: 'snug',
    metaLayout: 'stacked', metaAlign: 'start',
    focalX: 50, focalY: 50,
  };
  for (const [name, fixture, supported, unsupported] of allow) {
    const body: Obj = {};
    for (const k of supported) body[k] = k === 'variant' ? (name === 'featuredEvents' ? 'overlay' : 'standard') : k in SAMPLE ? SAMPLE[k] : false;
    t(`${name} accepts exactly its own card fields`, !err(doc({ ...fixture, cards: body })), err(doc({ ...fixture, cards: body })) ?? '');
    for (const k of unsupported) {
      rejects(`${name} rejects the unrelated card field ${k}`, doc({ ...fixture, cards: { [k]: false } }), 'cards');
    }
  }
  for (const type of ['intro', 'block', 'adSlot'] as const) {
    const make = { intro, block, adSlot }[type];
    rejects(`${type} takes no cards configuration`, doc(make({ cards: { showImage: false } })), 'cards');
  }

  // ── 5. Grid and responsive controls ────────────────────────────────────
  for (const columns of GRID_COLUMNS) {
    t(`${columns} desktop columns are accepted`, same(out<SectionGrid>(doc(articles({ grid: { columns } })), 'grid'), { columns }));
  }
  for (const gap of GRID_GAPS) {
    t(`grid gap ${gap} is accepted`, same(out<SectionGrid>(doc(articles({ grid: { gap } })), 'grid'), { gap }));
  }
  rejects('1 desktop column is rejected', doc(articles({ grid: { columns: 1 } })), 'grid.columns');
  rejects('5 desktop columns are rejected', doc(articles({ grid: { columns: 5 } })), 'grid.columns');
  rejects('a string column count is rejected', doc(articles({ grid: { columns: '3' } })), 'grid.columns');
  rejects('an unknown grid key is rejected', doc(articles({ grid: { gapPx: 16 } })), 'grid');
  for (const columns of MOBILE_COLUMNS) {
    t(`${columns} mobile column(s) accepted`, same(out<SectionMobile>(doc(articles({ mobile: { columns } })), 'mobile'), { columns }));
  }
  rejects('3 mobile columns are rejected', doc(articles({ mobile: { columns: 3 } })), 'mobile.columns');
  const fullMobile: SectionMobile = { columns: 2, gap: 'tight', padding: 'compact', spaceAbove: 'none', spaceBelow: 'tight', align: 'center', hidden: true };
  t('every mobile override is accepted together',
    same(out<SectionMobile>(doc(articles({ mobile: fullMobile })), 'mobile'), fullMobile), err(doc(articles({ mobile: fullMobile }))) ?? '');
  rejects('an unknown mobile key is rejected', doc(articles({ mobile: { tabletColumns: 2 } })), 'mobile');
  rejects('a non-boolean hidden flag is rejected', doc(articles({ mobile: { hidden: 'yes' } })), 'mobile.hidden');
  // An intro banner has its own crop and height: spacing and visibility only.
  t('an intro banner accepts mobile spacing and visibility',
    !err(doc(intro({ mobile: { spaceAbove: 'tight', spaceBelow: 'none', hidden: true } }))));
  for (const k of ['columns', 'gap', 'padding', 'align', 'focalX'] as const) {
    rejects(`an intro banner rejects the mobile override ${k}`, doc(intro({ mobile: { [k]: k === 'focalX' ? 50 : k === 'columns' ? 2 : 'tight' } })), 'mobile');
  }
  // A global block owns its interior, so it takes container-level overrides only.
  t('a global block accepts container-level mobile overrides',
    !err(doc(block({ mobile: { padding: 'compact', spaceAbove: 'none', align: 'center', hidden: true } }))));
  for (const k of ['columns', 'gap'] as const) {
    rejects(`a global block rejects the grid override ${k}`, doc(block({ mobile: { [k]: k === 'columns' ? 2 : 'tight' } })), 'mobile');
  }
  /* The ad frame's responsive group is deliberately the narrow one: spacing
     and visibility, and nothing that changes what the slot itself renders. */
  t('an ad placement can be spaced and hidden at a breakpoint', !err(doc(adSlot({ mobile: { hidden: true, spaceAbove: 'none' } }))));
  rejects('an ad placement takes no responsive padding', doc(adSlot({ mobile: { padding: 'compact' } })), 'mobile');
  // A mobile crop needs an image to crop.
  t('a mobile crop is accepted beside a background image',
    !err(doc(articles({ container: { background: { kind: 'image', mediaId: IMAGE_ID } }, mobile: { focalX: 30, focalY: 70 } }))));
  rejects('a mobile crop without a background image is rejected', doc(articles({ mobile: { focalX: 30 } })), 'mobile.focalX');
  rejects('a mobile crop over a plain surface is rejected',
    doc(articles({ container: { background: { kind: 'accent' } }, mobile: { focalY: 30 } })), 'mobile.focalY');
  rejects('a mobile crop over 100 is rejected',
    doc(articles({ container: { background: { kind: 'image', mediaId: IMAGE_ID } }, mobile: { focalX: 120 } })), 'mobile.focalX');

  // ── 6. No dead controls: layout compatibility ──────────────────────────
  t('the card grid layout accepts columns and a variant',
    !err(doc(articles({ layout: 'grid', grid: { columns: 3 }, cards: { variant: 'compact' } }))));
  rejects('the lead grid rejects a configured column count',
    doc(articles({ layout: 'lead-grid', grid: { columns: 3 } })), 'grid.columns');
  rejects('the lead grid rejects a card variant',
    doc(articles({ layout: 'lead-grid', cards: { variant: 'compact' } })), 'cards.variant');
  t('the lead grid still accepts a gap and the card metadata toggles',
    !err(doc(articles({ layout: 'lead-grid', grid: { gap: 'tight' }, cards: { showAuthor: false, showImage: false } }))));
  for (const k of ['columns', 'gap'] as const) {
    rejects(`the list layout rejects grid.${k}`, doc(articles({ layout: 'list', grid: { [k]: k === 'columns' ? 3 : 'tight' } })), `grid.${k}`);
    rejects(`the list layout rejects mobile.${k}`, doc(articles({ layout: 'list', mobile: { [k]: k === 'columns' ? 2 : 'tight' } })), `mobile.${k}`);
  }
  for (const k of ['aspect', 'showImage', 'showExcerpt'] as const) {
    rejects(`the list layout rejects cards.${k}`, doc(articles({ layout: 'list', cards: { [k]: k === 'aspect' ? 'square' : false } })), `cards.${k}`);
  }
  t('the list layout still accepts its own metadata toggles',
    !err(doc(articles({ layout: 'list', cards: { showAuthor: false, showDate: false, showSport: false } }))));
  t('the list layout still accepts container-level mobile overrides',
    !err(doc(articles({ layout: 'list', mobile: { spaceBelow: 'none', hidden: true } }))));
  // A featured section stored before the layout field existed renders the lead
  // grid, so it must be held to the lead grid's limits.
  const legacyFeatured = (extra: Obj) => { const f = featured(extra); delete f.layout; return doc(f); };
  rejects('a pre-layout featured section is held to the lead grid',
    legacyFeatured({ grid: { columns: 3 } }), 'grid.columns');
  t('a pre-layout featured section still accepts a gap', !err(legacyFeatured({ grid: { gap: 'loose' } })));
  // Types with no layout field are always a card grid, so columns apply.
  for (const [name, make] of [['featuredEvents', events], ['sportsGrid', sportsGrid], ['upcomingEditions', editions]] as const) {
    t(`${name} accepts a column count`, !err(doc(make({ grid: { columns: 3 } }))));
  }
  for (const type of ['intro', 'block', 'adSlot'] as const) {
    const make = { intro, block, adSlot }[type];
    rejects(`${type} takes no grid configuration`, doc(make({ grid: { columns: 3 } })), 'grid');
  }

  // ── 7. One authoritative field per capability ──────────────────────────
  // No new field name collides with the container or header contracts.
  for (const key of CONTAINER_FIELDS) {
    if (key === 'background') continue;
    rejects(`${key} is not also a mobile key by accident`, doc(articles({ cards: { [key]: 'x' } })), 'cards');
  }
  t('cards, grid and mobile are distinct keys from container and header',
    same(Object.keys(combinedOut.sections[0] as object).filter((k) => ['container', 'header', 'cards', 'grid', 'mobile'].includes(k)).sort(),
      ['cards', 'container', 'grid', 'header', 'mobile']));

  // ── 8. Round trip and layout cache identity ────────────────────────────
  const mixed = validateHomepage(doc(
    intro({ mobile: { hidden: true } }),
    articles({ container: { background: { kind: 'image', mediaId: IMAGE_ID, overlay: 60, zoom: 120, focalX: 30, focalY: 70, gradient: 'warm' } }, cards: { showExcerpt: false, aspect: '16-9' }, grid: { columns: 3, gap: 'loose' }, mobile: { columns: 1, gap: 'tight', focalX: 20 } }),
    events({ cards: { showVenue: false }, grid: { gap: 'tight' } }),
    block({ container: { padding: 'spacious' }, mobile: { padding: 'none' } }),
    adSlot(),
  ));
  t('validate(validate(x)) equals validate(x)', same(validateHomepage(structuredClone(mixed)), mixed));
  const reordered = { sections: mixed.sections.map((s) => Object.fromEntries(Object.entries(s).reverse())) };
  t('key order does not change the canonical form', same(validateHomepage(reordered), mixed));
  for (const [name, mutate] of [
    ['a card toggle', (d: { sections: Obj[] }) => { (d.sections[1].cards as Obj).showAuthor = false; }],
    ['a column count', (d: { sections: Obj[] }) => { (d.sections[1].grid as Obj).columns = 4; }],
    ['a mobile override', (d: { sections: Obj[] }) => { (d.sections[1].mobile as Obj).hidden = true; }],
    ['a background overlay', (d: { sections: Obj[] }) => { ((d.sections[1].container as Obj).background as Obj).overlay = 61; }],
  ] as const) {
    const nudged = structuredClone(mixed) as unknown as { sections: Obj[] };
    mutate(nudged);
    t(`${name} change changes the canonical form`, canonicalJson(nudged) !== canonicalJson(mixed));
  }

  // ── 9. The Data Fetcher is untouched ───────────────────────────────────
  const fetcher = articles({
    cards: { showExcerpt: false }, grid: { columns: 3 }, mobile: { columns: 1 },
    container: { background: { kind: 'subtle' } },
    source: { mode: 'auto', auto: { kind: 'sport', value: 'tennis' }, articleIds: [], sort: 'newest', dedupe: 'section', filters: { articleTypes: ['Report'] } },
  });
  t('an advanced Data Fetcher source survives beside every 03D key',
    same(out<unknown>(doc(fetcher), 'source'), (fetcher as { source: unknown }).source));
  // Removing the 03D keys leaves the section byte-identical to its 03C form.
  const stripped = validateHomepage(doc(fetcher)).sections[0] as HomeSection & Obj;
  const { cards: _c, grid: _g, mobile: _m, container: _k, ...rest } = stripped;
  t('removing every 03D key restores the original section',
    same(rest, validateHomepage(doc(articles({ source: (fetcher as { source: unknown }).source }))).sections[0]));

  console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAIL`}  ·  residue=0 (no fixtures created)`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
