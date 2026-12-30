/**
 * Schema and validator verification of the SS-DEV-04X-P01 design engine.
 *
 *   npm run test:design-engine
 *
 * No browser and no server: this proves the configuration contract alone —
 * which values are accepted, which are rejected, what a legacy document still
 * validates to, and that every new field is optional. The browser suite
 * (verify-design-engine-browser.ts) proves what the page renders.
 *
 * No database at all: pure validation, leaving no residue.
 */
import { checkDocument, validateCustomPresets, ConfigError } from '../../src/lib/siteExperience/validate';
import { STATUS_LABEL, STATUS_TONE, friendlyConfigError, itemStatus } from '../../src/lib/siteExperience/editorStatus';
import {
  announcementVariables, blockAttributes, blockVariables, footerAttributes, footerVariables,
  headerAttributes, headerVariables, resolveBlockAppearance,
} from '../../src/lib/siteExperience/headerAppearance';
import {
  appearanceDiff, appearanceSize, applyAppearance, clearAllAppearance, clearAppearanceField,
  clearAppearanceGroup, duplicateSection, extractAppearance, hasAppearance, narrowAppearance,
} from '../../src/lib/siteExperience/appearance';
import { SECTION_PRESETS, applyPreset, clearAppearance, presetFor } from '../../src/lib/siteExperience/presets';
import { cardFieldsFor, headerFieldsFor, containerFieldsFor, gridFieldsFor, mobileFieldsFor, tabletFieldsFor } from '../../src/lib/siteExperience/applicability';
import { composite, contrastRatio, judgeContrast, readableInk, GRADIENT_WASHES, SURFACE_COLORS, AA_NORMAL } from '../../src/lib/siteExperience/contrast';
import {
  CARD_SURFACES, CARD_PADDINGS, CARD_BORDERS, CARD_RADII, CARD_SHADOWS, CARD_GAPS,
  META_LAYOUTS, META_ALIGNMENTS, TEXT_SIZES, TEXT_WEIGHTS, LINE_HEIGHTS, TEXT_MEASURES,
  TEXT_COLOR_ROLES, GRADIENT_DIRECTIONS, CONTAINER_PADDINGS,
  HEADER_SURFACES, HEADER_HEIGHTS, HEADER_PADDINGS, BRAND_SIZES, NAV_SIZES, NAV_SPACINGS, NAV_CASES,
  NAV_ACTIVE_STYLES, NAV_HOVER_STYLES, HEADER_DIVIDERS, DROPDOWN_SURFACES,
  FOOTER_SURFACES, FOOTER_COLUMN_COUNTS, FOOTER_GAPS, SOCIAL_SIZES, SOCIAL_STYLES,
  BLOCK_SURFACES, CTA_STYLES, CTA_SIZES, CONTAINER_ALIGNMENTS, HEADER_ALIGNMENTS,
} from '../../src/lib/siteExperience/types';
import { readFileSync } from 'node:fs';
import type { HomeSection, HomeSectionType, HomepageConfig } from '../../src/lib/siteExperience/types';

let passed = 0, failed = 0;
const pass = (l: string) => { passed++; console.log(`PASS ${l}`); };
const check = (ok: boolean, l: string, detail = '') => { if (ok) pass(l); else { failed++; console.log(`FAIL ${l}${detail ? `  ${detail}` : ''}`); } };

const doc = (sections: HomeSection[]): HomepageConfig => ({ sections });
const ok = (sections: HomeSection[]) => checkDocument('homepage', doc(sections));
const events = (extra: object = {}): HomeSection =>
  ({ id: 'events', type: 'featuredEvents', enabled: true, eyebrow: 'E', title: 'Events', count: 4, ...extra }) as HomeSection;
const articles = (extra: object = {}): HomeSection =>
  ({ id: 'news', type: 'articles', enabled: true, eyebrow: 'L', title: 'Latest', layout: 'grid', count: 4, moreLink: null,
     source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...extra }) as HomeSection;

// ── 1. Legacy compatibility: a document with no new field still validates ──
{
  const legacy = ok([articles(), events({ cards: { variant: 'classic', showVenue: true } })]);
  check(legacy.ok, 'a document carrying no SS-DEV-04X-P01 field still validates');
  if (legacy.ok) {
    const json = JSON.stringify(legacy.value);
    const introduced = ['surface', 'surfaceColor', 'textColor', 'metaLayout', 'headingColor', 'borderColor', 'measure'];
    check(!introduced.some((k) => json.includes(`"${k}"`)),
      'validating a legacy document introduces none of the new keys', json.slice(0, 160));
  }
}

// ── 2. Every new field is optional, on every type that accepts it ──────────
for (const type of ['featured', 'articles', 'featuredEvents', 'sportsGrid', 'editionTimeline', 'upcomingEditions'] as const) {
  const fields = cardFieldsFor(type);
  check(fields.includes('surface') && fields.includes('metaLayout'),
    `${type} accepts the shared card surface and metadata layout`, fields.join(','));
}
check(headerFieldsFor('articles').includes('headingColor'), 'an article section accepts independent heading colour');
check(headerFieldsFor('featured').includes('linkColor'), 'a featured section accepts independent link colour');
check(headerFieldsFor('intro').length === 0, 'an intro banner still accepts no header configuration');
/* SS-DEV-04X-P02: an ad placement takes a frame of its own, and nothing that
   could reach inside the slot. */
check(containerFieldsFor('adSlot').includes('background') && containerFieldsFor('adSlot').includes('spaceAbove'),
  'an ad placement accepts a frame around the slot');
check(!containerFieldsFor('adSlot').includes('measure'),
  'an ad placement accepts no control that would reach inside the slot');

// ── 2b. Every value of every new vocabulary is actually accepted ──────────
const cardVocab: [string, readonly string[]][] = [
  ['surface', CARD_SURFACES], ['padding', CARD_PADDINGS], ['border', CARD_BORDERS],
  ['radius', CARD_RADII], ['shadow', CARD_SHADOWS], ['gap', CARD_GAPS],
  ['metaLayout', META_LAYOUTS], ['metaAlign', META_ALIGNMENTS],
  ['titleSize', TEXT_SIZES], ['titleWeight', TEXT_WEIGHTS], ['bodySize', TEXT_SIZES], ['lineHeight', LINE_HEIGHTS],
];
for (const [field, values] of cardVocab) {
  const bad = values.filter((v) => !ok([events({ cards: { [field]: v } })]).ok);
  check(bad.length === 0, `every ${field} value is accepted (${values.length})`, bad.join(','));
  const r = ok([events({ cards: { [field]: 'nonsense' } })]);
  check(!r.ok, `an unknown ${field} value is rejected`, r.ok ? 'accepted' : '');
}
const headerVocab: [string, readonly string[]][] = [
  ['headingColor', TEXT_COLOR_ROLES], ['eyebrowColor', TEXT_COLOR_ROLES],
  ['descriptionColor', TEXT_COLOR_ROLES], ['linkColor', TEXT_COLOR_ROLES],
  ['weight', TEXT_WEIGHTS], ['lineHeight', LINE_HEIGHTS], ['measure', TEXT_MEASURES],
];
for (const [field, values] of headerVocab) {
  const bad = values.filter((v) => !ok([articles({ header: { [field]: v } })]).ok);
  check(bad.length === 0, `every header ${field} value is accepted (${values.length})`, bad.join(','));
}
{
  const bad = GRADIENT_DIRECTIONS.filter((d) => !ok([events({ container: { background: { kind: 'subtle', gradient: 'custom', gradientFrom: '#111111', gradientTo: '#222222', gradientDirection: d } } })]).ok);
  check(bad.length === 0, `every gradient direction is accepted (${GRADIENT_DIRECTIONS.length})`, bad.join(','));
  const m = TEXT_MEASURES.filter((v) => !ok([events({ container: { measure: v } })]).ok);
  check(m.length === 0, `every container text measure is accepted (${TEXT_MEASURES.length})`, m.join(','));
}

// ── 3. Colour validation: only #rrggbb is accepted ────────────────────────
const badColours = ['#fff', 'red', 'rgb(0,0,0)', 'var(--ss-ink)', 'url(x)', '#1c1917;color:red', '#12345g', '', '  ', '#1c1917 #ffffff'];
for (const bad of badColours) {
  const r = ok([events({ cards: { surfaceColor: bad } })]);
  check(!r.ok, `a card background of ${JSON.stringify(bad)} is rejected`, r.ok ? 'accepted' : r.error);
}
{
  const spaced = ok([events({ cards: { surfaceColor: '  #1C1917  ' } })]);
  check(spaced.ok, 'surrounding whitespace is trimmed rather than rejected', spaced.ok ? '' : spaced.error);
  const r = ok([events({ cards: { surfaceColor: '#1C1917' } })]);
  check(r.ok, 'a valid #RRGGBB card background is accepted');
  if (r.ok) {
    const stored = (r.value as HomepageConfig).sections[0] as { cards?: { surfaceColor?: string } };
    check(stored.cards?.surfaceColor === '#1c1917', 'a stored colour is normalised to lower case', String(stored.cards?.surfaceColor));
  }
}

// ── 4. Bounded numerics ───────────────────────────────────────────────────
for (const [value, want] of [[9, false], [10, true], [100, true], [101, false], [0, false], [-5, false]] as const) {
  const r = ok([events({ container: { background: { kind: 'subtle', opacity: value } } })]);
  check(r.ok === want, `surface opacity ${value} is ${want ? 'accepted' : 'rejected'}`, r.ok ? '' : r.error);
}
for (const [value, want] of [[0, false], [1, true], [4, true], [5, false]] as const) {
  const r = ok([events({ container: { border: 'hairline', borderWidth: value as 1 } })]);
  check(r.ok === want, `border width ${value} is ${want ? 'accepted' : 'rejected'}`, r.ok ? '' : r.error);
}

// ── 5. Gradient contract: both stops, and only for a custom gradient ──────
{
  const missing = ok([events({ container: { background: { kind: 'subtle', gradient: 'custom', gradientFrom: '#111111' } } })]);
  check(!missing.ok, 'a custom gradient with only one stop is rejected', missing.ok ? 'accepted' : missing.error);
  const stray = ok([events({ container: { background: { kind: 'subtle', gradient: 'warm', gradientFrom: '#111111', gradientTo: '#222222' } } })]);
  check(!stray.ok, 'gradient stops on a named wash are rejected', stray.ok ? 'accepted' : stray.error);
  const good = ok([events({ container: { background: { kind: 'subtle', gradient: 'custom', gradientFrom: '#111111', gradientTo: '#222222', gradientDirection: 'diagonal' } } })]);
  check(good.ok, 'a complete custom gradient is accepted', good.ok ? '' : good.error);
  const onImage = ok([events({ container: { background: { kind: 'image', mediaId: 'media-1', surfaceColor: '#111111' } } })]);
  check(!onImage.ok, 'a surface colour on an image background is rejected', onImage.ok ? 'accepted' : onImage.error);
}

// ── 6. Applicability is still enforced for the new fields ─────────────────
{
  const onAd = checkDocument('homepage', doc([{ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_TOP', container: { measure: 'narrow' } } as unknown as HomeSection]));
  check(!onAd.ok, 'a text measure on an ad placement is rejected', onAd.ok ? 'accepted' : onAd.error);
  const adFrame = checkDocument('homepage', doc([{ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_TOP', container: { background: { kind: 'subtle' }, spaceAbove: 'loose' }, mobile: { hidden: true } } as unknown as HomeSection]));
  check(adFrame.ok, 'an ad placement accepts its own frame and breakpoint visibility', adFrame.ok ? '' : adFrame.error);
  const tileTypography = ok([{ id: 'sports', type: 'sportsGrid', enabled: true, eyebrow: '', title: 'Sports', cards: { titleSize: 'lg', metaLayout: 'stacked' } } as unknown as HomeSection]);
  check(tileTypography.ok, 'a sport tile accepts the shared typography and metadata fields', tileTypography.ok ? '' : tileTypography.error);
}

// ── 7. Presets still narrow, and still do not touch the new fields ────────
for (const preset of SECTION_PRESETS) {
  const applied = applyPreset(events({ cards: { surfaceColor: '#123456', metaLayout: 'stacked' } }), preset.id) as { cards?: Record<string, unknown> };
  check(applied.cards?.surfaceColor === undefined && applied.cards?.metaLayout === undefined,
    `preset ${preset.id} clears the card group it owns, new fields included`, JSON.stringify(applied.cards));
  const written = presetFor(events(), preset);
  const cardKeys = Object.keys(written.cards ?? {});
  check(!cardKeys.some((k) => ['surfaceColor', 'textColor', 'metaLayout', 'metaAlign'].includes(k)),
    `preset ${preset.id} writes no validated colour or metadata layout`, cardKeys.join(','));
  const r = checkDocument('homepage', doc([applyPreset(events(), preset.id)]));
  check(r.ok, `preset ${preset.id} still produces a valid event section`, r.ok ? '' : r.error);
}
{
  const cleared = clearAppearance(events({ cards: { surfaceColor: '#123456' }, container: { background: { kind: 'inverse' } } })) as unknown as Record<string, unknown>;
  check(cleared.cards === undefined && cleared.container === undefined,
    'clearing appearance removes the new fields with the rest', JSON.stringify(Object.keys(cleared)));
}

// ── 7b. SS-DEV-04X-P02: the responsive contract ───────────────────────────
{
  const both = ok([articles({ tablet: { columns: 3, cardPadding: 'compact' }, mobile: { columns: 1, cardPadding: 'spacious' } })]);
  check(both.ok, 'a section may carry tablet and mobile overrides at once', both.ok ? '' : both.error);
  if (both.ok) {
    const sec = (both.value as HomepageConfig).sections[0] as unknown as { tablet?: Record<string, unknown>; mobile?: Record<string, unknown> };
    check(sec.tablet?.columns === 3 && sec.mobile?.columns === 1,
      'the two breakpoints are stored separately, so neither can overwrite the other', JSON.stringify(sec));
  }
  check(!ok([articles({ mobile: { columns: 3 } })]).ok, 'three columns are rejected on a phone');
  check(ok([articles({ tablet: { columns: 3 } })]).ok, 'three columns are accepted on a tablet');
  check(ok([articles({ mobile: { columns: 2 } })]).ok, 'two columns are still accepted on a phone');

  for (const field of ['width', 'cardPadding', 'cardGap', 'titleSize', 'bodySize', 'lineHeight', 'metaLayout', 'metaAlign'] as const) {
    const sample: Record<string, string> = { width: 'wide', cardPadding: 'compact', cardGap: 'tight', titleSize: 'lg', bodySize: 'sm', lineHeight: 'snug', metaLayout: 'stacked', metaAlign: 'end' };
    for (const bp of ['tablet', 'mobile'] as const) {
      const r = ok([articles({ [bp]: { [field]: sample[field] } })]);
      check(r.ok, `${bp} accepts ${field}`, r.ok ? '' : r.error);
    }
    check(!ok([articles({ tablet: { [field]: 'nonsense' } })]).ok, `an unknown tablet ${field} is rejected`);
  }

  const legacy = ok([articles({ mobile: { columns: 1, gap: 'tight', hidden: true } })]);
  check(legacy.ok && !JSON.stringify(legacy.ok ? legacy.value : {}).includes('"tablet"'),
    'a document with only the original mobile group validates and gains no tablet key');

  check(!ok([articles({ tablet: { focalX: 20 } })]).ok, 'a tablet crop without a background image is rejected');
  check(ok([articles({ container: { background: { kind: 'image', mediaId: 'media-1' } }, tablet: { focalX: 20, focalY: 80 } })]).ok,
    'a tablet crop is accepted once there is an image to crop');

  const introFields = mobileFieldsFor('intro');
  check(introFields.includes('width') && !introFields.includes('columns'),
    'an intro banner takes frame-level responsive overrides only', introFields.join(','));
  const adFields = mobileFieldsFor('adSlot');
  check(adFields.includes('hidden') && !adFields.includes('cardPadding'),
    'an ad placement takes visibility and spacing only', adFields.join(','));
  check([...tabletFieldsFor('articles')].join() === [...mobileFieldsFor('articles')].join(),
    'both breakpoints offer the same fields, so neither can drift from the other');
}

// ── 8. The contrast engine itself ─────────────────────────────────────────
check(Math.round((contrastRatio('#ffffff', '#000000') ?? 0)) === 21, 'black on white measures 21:1');
check(contrastRatio('#1c1917', '#1c1917') === 1, 'a colour against itself measures 1:1');
check(contrastRatio('red', '#ffffff') === null, 'an unparseable colour yields no ratio');
check(judgeContrast('#1c1917', '#1c1917').verdict === 'fail', 'identical colours are judged a failure');
check(judgeContrast(null, null, { overImage: true }).verdict === 'unknown', 'contrast over a photograph is reported as undeterminable');
check(judgeContrast('#ffffff', '#767676').verdict !== 'unknown', 'a solid pair is always determinable');
check(readableInk('#1c1917') === '#f5f5f4', 'a dark surface automatically takes the light ink');
check(readableInk('#ffffff') === '#1c1917', 'a light surface automatically takes the dark ink');

/*
 * The historical G01/G02 failure, expressed as arithmetic. These are the exact
 * colours the removed rules produced: the `strong` heading role resolved to
 * light-theme ink over the inverse surface, and `color: initial` resolved to
 * black. Both are proved to fail, and the values the token engine now resolves
 * are proved to pass, so the regression is measurable without a browser.
 */
{
  const inverse = SURFACE_COLORS.inverse.light;
  const before = [
    ['heading at light-theme strong ink', '#0c0a09'],
    ['view-all link at color: initial', '#000000'],
    ['card text inheriting the band ink onto a white card', '#f5f5f4'],
  ] as const;
  for (const [what, colour] of before) {
    const bg = what.includes('white card') ? '#ffffff' : inverse;
    const r = contrastRatio(colour, bg) ?? 0;
    check(r < AA_NORMAL, `BEFORE — ${what} fails AA on its surface`, `${r.toFixed(2)}:1`);
  }
  const after = [
    ['heading', '#ffffff'],
    ['eyebrow', '#fbbf24'],
    ['description', '#d6d3d1'],
    ['view-all link', '#fbbf24'],
  ] as const;
  for (const [what, colour] of after) {
    const r = contrastRatio(colour, inverse) ?? 0;
    check(r >= AA_NORMAL, `AFTER — the ${what} token passes AA on the inverse surface`, `${r.toFixed(2)}:1`);
  }
}

// ── 9. Every named surface keeps a readable automatic foreground ──────────
for (const [role, pair] of Object.entries(SURFACE_COLORS)) {
  for (const theme of ['light', 'dark'] as const) {
    const bg = pair[theme];
    const ink = readableInk(bg);
    const r = contrastRatio(ink, bg) ?? 0;
    check(r >= AA_NORMAL, `the ${role} surface (${theme}) has a readable automatic ink`, `${ink} on ${bg} = ${r.toFixed(2)}:1`);
  }
}


// ── 10. SS-DEV-04X-P02 §4: the design-reuse contract ──────────────────────
{
  const dressed = articles({
    container: { width: 'wide', background: { kind: 'inverse' } },
    header: { align: 'center' },
    cards: { variant: 'lead', surface: 'raised', showAuthor: false },
    grid: { columns: 3, gap: 'loose' },
    tablet: { columns: 2 },
    mobile: { columns: 1, hidden: true },
  }) as HomeSection;

  // Extraction sees every group and nothing outside them.
  const a = extractAppearance(dressed);
  check(hasAppearance(a) && appearanceSize(a) === 11,
    'an appearance is read back control by control across all six groups', String(appearanceSize(a)));
  check(!('source' in (a as object)) && !('id' in (a as object)) && !('count' in (a as object)),
    'an extracted appearance carries no content, id or selection');

  // Copy → paste onto another section of the same type changes appearance only.
  const plain = articles({ title: 'Other', source: { mode: 'manual', auto: { kind: 'latest' }, articleIds: ['x'] }, count: 9 }) as HomeSection;
  const pasted = applyAppearance(plain, a);
  check(pasted.dropped.length === 0, 'pasting between two sections of one type drops nothing', pasted.dropped.join(','));
  check(JSON.stringify(extractAppearance(pasted.section)) === JSON.stringify(a), 'the pasted appearance matches the copy exactly');
  const kept = pasted.section as unknown as Record<string, unknown>;
  check(kept.id === 'news' && kept.title === 'Other' && kept.count === 9
    && JSON.stringify(kept.source) === JSON.stringify((plain as unknown as Record<string, unknown>).source),
    'pasting appearance leaves the id, wording, item count and article selection untouched');
  check(ok([pasted.section]).ok, 'a pasted appearance still validates');

  // Cross-type reuse is narrowed, and what it drops is reported.
  const toTiles = applyAppearance({ id: 'tiles', type: 'sportsGrid', enabled: true, eyebrow: '', title: 'Sports' } as HomeSection, a);
  check(toTiles.dropped.includes('cards.variant'),
    'an article card style is dropped when the appearance is reused on sport tiles', toTiles.dropped.join(','));
  check(ok([toTiles.section]).ok, 'the narrowed cross-type appearance validates');
  const events2 = applyAppearance(events(), { cards: { variant: 'lead' } } as never);
  check(events2.dropped.includes('cards.variant'),
    'an article variant is dropped on an event section even though both accept the key');
  const events3 = applyAppearance(events(), { cards: { variant: 'overlay' } } as never);
  check(events3.dropped.length === 0 && ok([events3.section]).ok,
    'an event dress is kept when it is reused on another event section');

  // Resets.
  check(appearanceSize(extractAppearance(clearAppearanceField(dressed, 'grid', 'gap'))) === 10,
    'resetting one control leaves the rest of its group in place');
  const noGrid = clearAppearanceGroup(dressed, 'grid');
  check(!('grid' in (noGrid as object)) && appearanceSize(extractAppearance(noGrid)) === 9,
    'resetting one group removes the key outright');
  const bare = clearAllAppearance(dressed);
  check(!hasAppearance(extractAppearance(bare)), 'resetting the whole appearance clears every group');
  check(JSON.stringify(bare) === JSON.stringify(articles()), 'a fully reset section is byte-identical to one never configured');

  // The change summary.
  const changes = appearanceDiff(extractAppearance(dressed), { grid: { columns: 2 } });
  const byField = Object.fromEntries(changes.map((c) => [`${c.group}.${c.field}`, c.kind]));
  check(byField['grid.columns'] === 'changed' && byField['grid.gap'] === 'removed' && byField['cards.variant'] === 'removed',
    'the change summary names every control a preset would replace or clear', JSON.stringify(byField));
  check(appearanceDiff(a, a).length === 0, 'applying the appearance a section already has reports no change');

  // Duplication.
  const ids = ['news', 'news-copy'];
  const copy = duplicateSection(dressed, ids);
  check(copy.id === 'news-copy-2', 'a duplicate takes the first id not already in the document', copy.id);
  check(JSON.stringify({ ...copy, id: 'news' }) === JSON.stringify(dressed), 'a duplicate differs from its original in its id alone');
  check(ok([dressed, copy]).ok, 'a document holding a section and its duplicate validates');
  const twice = duplicateSection(copy, [...ids, copy.id]);
  check(twice.id !== copy.id && !ids.includes(twice.id), 'duplicating a duplicate collides with nothing', twice.id);

  // Narrowing never invents a value.
  const narrowed = narrowAppearance({ container: { width: 'wide' }, cards: { surface: 'raised' } }, 'adSlot');
  check(!hasAppearance(narrowed.appearance) || Object.keys(narrowed.appearance).length === 1,
    'an ad placement takes the frame and nothing that reaches inside it', JSON.stringify(narrowed));
}

// ── 11. SS-DEV-04X-P02 §4: custom preset storage validates like a document ─
{
  const good = {
    items: [{ id: 'preset-abc', name: 'House dark band', appearance: { container: { background: { kind: 'inverse' } }, cards: { surface: 'raised' } } }],
  };
  let parsed: unknown = null;
  try { parsed = validateCustomPresets(good); } catch (e) { parsed = e; }
  check(!(parsed instanceof Error), 'a well-formed preset document validates', String(parsed));
  const hostile: [string, unknown][] = [
    ['a preset with no id', { items: [{ name: 'x', appearance: {} }] }],
    ['a preset with no name', { items: [{ id: 'p', appearance: {} }] }],
    ['an unknown appearance group', { items: [{ id: 'p', name: 'x', appearance: { nonsense: { a: 1 } } }] }],
    ['an unknown control', { items: [{ id: 'p', name: 'x', appearance: { cards: { nonsense: 'y' } } }] }],
    ['a value outside the vocabulary', { items: [{ id: 'p', name: 'x', appearance: { cards: { surface: 'neon' } } }] }],
    ['an unknown top-level key', { items: [], extra: 1 }],
    ['a preset that is not an object', { items: ['x'] }],
  ];
  for (const [what, value] of hostile) {
    let threw = false;
    try { validateCustomPresets(value); } catch (e) { threw = e instanceof ConfigError; }
    check(threw, `the preset store rejects ${what}`);
  }
}

// ── 12. SS-DEV-04X-P02 §5/§6: the header and footer appearance contract ───
{
  const nav = (appearance?: object) => checkDocument('navigation', {
    items: [{ id: 'home', kind: 'link', label: 'Home', mobileLabel: '', href: '/', icon: 'none', desktop: true, mobile: true, newTab: false }],
    ...(appearance ? { appearance } : {}),
  });
  const foot = (appearance?: object) => checkDocument('footer', {
    tagline: 'T', notes: [], copyright: 'C', statusText: 'S', columns: [], social: [],
    ...(appearance ? { appearance } : {}),
  });

  // Legacy compatibility: no appearance in, no appearance out.
  const legacyNav = nav();
  check(legacyNav.ok && !('appearance' in (legacyNav.value as object)),
    'a navigation document with no appearance gains no appearance key');
  const legacyFoot = foot();
  check(legacyFoot.ok && !('appearance' in (legacyFoot.value as object)),
    'a footer document with no appearance gains no appearance key');
  check(nav({}).ok && !('appearance' in (nav({}).value as object)),
    'an empty header appearance group is stored as nothing at all');
  check(foot({}).ok && !('appearance' in (foot({}).value as object)),
    'an empty footer appearance group is stored as nothing at all');

  // Every value of every header vocabulary is accepted.
  const headerVocab: [string, readonly string[]][] = [
    ['surface', HEADER_SURFACES], ['height', HEADER_HEIGHTS], ['padding', HEADER_PADDINGS],
    ['brandSize', BRAND_SIZES], ['navSize', NAV_SIZES], ['navSpacing', NAV_SPACINGS],
    ['navWeight', TEXT_WEIGHTS], ['navCase', NAV_CASES], ['activeStyle', NAV_ACTIVE_STYLES],
    ['hoverStyle', NAV_HOVER_STYLES], ['divider', HEADER_DIVIDERS], ['dropdownSurface', DROPDOWN_SURFACES],
  ];
  let headerOk = true;
  for (const [field, values] of headerVocab) for (const v of values) if (!nav({ [field]: v }).ok) { headerOk = false; console.log(`   header ${field}=${v} rejected: ${nav({ [field]: v }).error}`); }
  check(headerOk, 'every value of every header vocabulary is accepted');
  for (const [field] of headerVocab) check(!nav({ [field]: 'nonsense' }).ok, `the header rejects a nonsense ${field}`);
  check(!nav({ nonsense: 'x' }).ok, 'the header rejects an unknown appearance field');
  for (const k of ['surfaceColor', 'textColor', 'accentColor', 'borderColor', 'dropdownSurfaceColor', 'dropdownTextColor', 'announcementSurfaceColor', 'announcementTextColor']) {
    check(nav({ [k]: '#1C1917' }).ok, `the header accepts a validated ${k}`);
    check(!nav({ [k]: 'red' }).ok, `the header rejects a non-hex ${k}`);
  }
  const lowered = nav({ surfaceColor: '#1C1917' });
  check(lowered.ok && (lowered.value as { appearance?: { surfaceColor?: string } }).appearance?.surfaceColor === '#1c1917',
    'a header colour is stored lower-case');

  // The phone group is independent and stored separately.
  const both = nav({ height: 'tall', mobile: { height: 'compact' } });
  const ha = (both.value as { appearance?: { height?: string; mobile?: { height?: string } } }).appearance;
  check(both.ok && ha?.height === 'tall' && ha?.mobile?.height === 'compact',
    'a header phone override is stored beside the desktop value, not instead of it');
  check(nav({ mobile: {} }).ok && !('mobile' in ((nav({ mobile: {} }).value as { appearance?: object }).appearance ?? {})),
    'an empty header phone group is stored as nothing');
  check(!nav({ mobile: { navCase: 'upper' } }).ok,
    'the header phone group takes only the five responsive controls');

  // Footer vocabularies.
  const footerVocab: [string, readonly string[]][] = [
    ['surface', FOOTER_SURFACES], ['gap', FOOTER_GAPS], ['padding', CONTAINER_PADDINGS], ['divider', HEADER_DIVIDERS],
    ['headingSize', TEXT_SIZES], ['headingWeight', TEXT_WEIGHTS], ['linkSize', TEXT_SIZES], ['linkSpacing', FOOTER_GAPS],
    ['brandSize', BRAND_SIZES], ['taglineSize', TEXT_SIZES], ['socialSize', SOCIAL_SIZES], ['socialStyle', SOCIAL_STYLES],
  ];
  let footerOk = true;
  for (const [field, values] of footerVocab) for (const v of values) if (!foot({ [field]: v }).ok) { footerOk = false; console.log(`   footer ${field}=${v} rejected: ${foot({ [field]: v }).error}`); }
  check(footerOk, 'every value of every footer vocabulary is accepted');
  check(FOOTER_COLUMN_COUNTS.every((n) => foot({ columns: n }).ok), 'the footer accepts each supported column count');
  check(!foot({ columns: 5 }).ok && !foot({ columns: '3' }).ok, 'the footer rejects an unsupported column count');
  check(foot({ mobile: { columns: 2, align: 'center' } }).ok, 'the footer accepts its phone overrides');
  check(!foot({ mobile: { columns: 3 } }).ok, 'a phone footer takes one or two columns, never three');
  check(!foot({ nonsense: 1 }).ok, 'the footer rejects an unknown appearance field');

  // The renderers emit nothing for an absent appearance, and never a class.
  check(Object.keys(headerAttributes(undefined)).length === 0 && Object.keys(headerVariables(undefined)).length === 0,
    'an unconfigured header emits no attribute and no variable');
  check(Object.keys(footerAttributes(undefined)).length === 0 && Object.keys(footerVariables(undefined)).length === 0,
    'an unconfigured footer emits no attribute and no variable');
  const attrs = headerAttributes({ surface: 'inverse', textColor: '#ffffff', navSize: 'md', mobile: { height: 'compact' } });
  const emitted = Object.entries(attrs).filter(([, v]) => v !== undefined);
  check(emitted.length === 4, 'only the controls that are set emit an attribute', JSON.stringify(emitted));
  check(attrs['data-header-surface'] === 'inverse' && attrs['data-header-ink'] === 'custom' && attrs['data-mobile-height'] === 'compact',
    'a colour emits "custom" and a vocabulary emits its own value');
  check(headerVariables({ textColor: '#1c1917' })['--ss-header-ink-custom'] === '#1c1917',
    'a validated header colour reaches the stylesheet as a custom property');
  check(Object.keys(announcementVariables({ surface: 'inverse' })).length === 0
    && announcementVariables({ announcementSurfaceColor: '#1c1917' })['--ss-announce-surface'] === '#1c1917',
    'the announcement bar takes only its own two colours');
  const fattrs = footerAttributes({ columns: 3, mobile: { columns: 2 } });
  check(fattrs['data-footer-columns'] === '3' && fattrs['data-mobile-columns'] === '2',
    'a footer column count reaches the stylesheet as a string attribute');
}

// ── 13. SS-DEV-04X-P02 §7: the global block dress and its precedence ──────
{
  const blocksDoc = (appearance?: object) => checkDocument('blocks', {
    items: [{ id: 'b1', name: 'B', type: 'cta', enabled: true, title: 'T', text: '', cta: { label: 'Go', href: '/' }, articleId: '', placements: ['homepage'], startAt: null, endAt: null, ...(appearance ? { appearance } : {}) }],
  });
  const placement = (appearance?: object) => ok([{ id: 'blk', type: 'block', enabled: true, blockId: 'b1', ...(appearance ? { appearance } : {}) } as HomeSection]);

  check(blocksDoc().ok && !('appearance' in ((blocksDoc().value as { items: object[] }).items[0])),
    'a block saved before these controls gains no appearance key');
  check(blocksDoc({}).ok && !('appearance' in ((blocksDoc({}).value as { items: object[] }).items[0])),
    'an empty block appearance is stored as nothing at all');
  check(placement().ok && !('appearance' in ((placement().value as HomepageConfig).sections[0] as object)),
    'a block placement saved before these controls gains no appearance key');

  const vocab: [string, readonly string[]][] = [
    ['surface', BLOCK_SURFACES], ['padding', CARD_PADDINGS], ['border', CARD_BORDERS], ['radius', CARD_RADII],
    ['shadow', CARD_SHADOWS], ['align', CONTAINER_ALIGNMENTS], ['measure', TEXT_MEASURES],
    ['titleSize', TEXT_SIZES], ['titleWeight', TEXT_WEIGHTS], ['bodySize', TEXT_SIZES], ['lineHeight', LINE_HEIGHTS],
    ['ctaStyle', CTA_STYLES], ['ctaSize', CTA_SIZES],
  ];
  let allOk = true;
  for (const [field, values] of vocab) for (const v of values) {
    if (!blocksDoc({ [field]: v }).ok) { allOk = false; console.log(`   block ${field}=${v} rejected: ${blocksDoc({ [field]: v }).error}`); }
    if (!placement({ [field]: v }).ok) { allOk = false; console.log(`   placement ${field}=${v} rejected: ${placement({ [field]: v }).error}`); }
  }
  check(allOk, 'every value of every block vocabulary is accepted in both scopes');
  for (const [field] of vocab) {
    check(!blocksDoc({ [field]: 'nonsense' }).ok, `a block rejects a nonsense ${field}`);
    check(!placement({ [field]: 'nonsense' }).ok, `a placement rejects a nonsense ${field}`);
  }
  check(!blocksDoc({ nonsense: 1 }).ok && !placement({ nonsense: 1 }).ok, 'both scopes reject an unknown field');
  check(blocksDoc({ surfaceColor: '#1C1917', textColor: '#ffffff' }).ok, 'a block takes validated colours');
  check(!blocksDoc({ surfaceColor: 'teal' }).ok, 'a block rejects a non-hex colour');
  check(blocksDoc({ mobile: { padding: 'compact', align: 'center' } }).ok, 'a block takes its phone overrides');
  check(!blocksDoc({ mobile: { surface: 'inverse' } }).ok, 'the block phone group takes only the four responsive controls');

  // Precedence: the placement wins field by field; what it leaves alone stays.
  const merged = resolveBlockAppearance(
    { surface: 'inverse', titleSize: 'lg', padding: 'spacious', mobile: { align: 'center', padding: 'compact' } },
    { surface: 'accent', mobile: { padding: 'normal' } },
  );
  check(merged?.surface === 'accent', 'the placement wins where both set the same control', String(merged?.surface));
  check(merged?.titleSize === 'lg' && merged?.padding === 'spacious', 'what the placement leaves unset keeps the block’s own value');
  check(merged?.mobile?.padding === 'normal' && merged?.mobile?.align === 'center',
    'the phone group is merged the same way, control by control', JSON.stringify(merged?.mobile));
  check(resolveBlockAppearance(undefined, undefined) === undefined, 'two unconfigured scopes resolve to no dress at all');
  check(resolveBlockAppearance({ surface: 'inverse' }, undefined)?.surface === 'inverse',
    'a block with no placement override keeps its own dress');

  check(Object.keys(blockAttributes(undefined)).length === 0, 'an unconfigured block emits no attribute');
  const ba = blockAttributes({ surface: 'inverse', textColor: '#ffffff', border: 'hairline', borderColor: '#ffffff' });
  check(ba['data-block-surface'] === 'inverse' && ba['data-block-ink'] === 'custom'
    && ba['data-block-border'] === 'hairline' && ba['data-block-border-color'] === 'custom',
    'a border step and a border colour are separate attributes, so neither hides the other');
  check(blockVariables({ accentColor: '#fbbf24' })['--ss-block-accent-custom'] === '#fbbf24',
    'a validated block colour reaches the stylesheet as a custom property');
}

// ── 14. §7: the four listed section types offer their presentation controls ─
{
  const expect: [HomeSectionType, string[]][] = [
    ['sportsGrid', ['showTagline', 'showEventCount', 'showArticleCount', 'surface', 'padding', 'radius', 'titleSize', 'metaLayout']],
    ['editionTimeline', ['showImage', 'aspect', 'showVenue', 'showPurse', 'showDates', 'surface', 'padding', 'titleSize']],
    ['upcomingEditions', ['showVenue', 'showPurse', 'showDates', 'surface', 'padding', 'titleSize']],
    ['featuredEvents', ['variant', 'aspect', 'showImage', 'showDescription', 'showVenue', 'surface', 'padding', 'titleSize']],
  ];
  for (const [type, fields] of expect) {
    const have = cardFieldsFor(type) as readonly string[];
    const missing = fields.filter((f) => !have.includes(f));
    check(missing.length === 0, `${type} offers its full card presentation set`, missing.join(','));
    check((containerFieldsFor(type) as readonly string[]).includes('background'), `${type} takes a container surface`);
    check((mobileFieldsFor(type) as readonly string[]).length > 0 && (tabletFieldsFor(type) as readonly string[]).length > 0,
      `${type} takes both breakpoint groups`);
  }
  // The advertisement container frames the slot and reaches nothing inside it,
  // and nothing about delivery is configurable from the document at all.
  const ad = containerFieldsFor('adSlot') as readonly string[];
  check(ad.includes('width') && ad.includes('spaceAbove') && ad.includes('border') && ad.includes('radius') && ad.includes('shadow'),
    'an advertisement placement takes a frame');
  check(!ad.includes('measure') && (cardFieldsFor('adSlot') as readonly string[]).length === 0
    && (gridFieldsFor('adSlot') as readonly string[]).length === 0 && (headerFieldsFor('adSlot') as readonly string[]).length === 0,
    'no advertisement control reaches inside the slot');
  const adDoc = ok([{ id: 'ad', type: 'adSlot', enabled: true, slot: 'HOMEPAGE_TOP', container: { width: 'wide' } } as HomeSection]);
  check(adDoc.ok, 'an advertisement frame validates');
  check(JSON.stringify(adDoc.value).includes('"slot":"HOMEPAGE_TOP"')
    && !JSON.stringify(adDoc.value).includes('provider') && !JSON.stringify(adDoc.value).includes('consent'),
    'the document carries the placement only — never provider, delivery or tracking');
}

// ── 15. SS-DEV-04X-P02 §8: what the CMS tells an editor ───────────────────
{
  const day = 86_400_000;
  const iso = (offset: number) => new Date(Date.now() + offset).toISOString();
  const cases: [string, { enabled: boolean; startAt: string | null; endAt: string | null }, string][] = [
    ['an enabled item inside its window', { enabled: true, startAt: null, endAt: null }, 'live'],
    ['an enabled item whose window has not started', { enabled: true, startAt: iso(day), endAt: null }, 'scheduled'],
    ['an enabled item whose window has passed', { enabled: true, startAt: iso(-2 * day), endAt: iso(-day) }, 'expired'],
    ['a disabled item inside its window', { enabled: false, startAt: null, endAt: null }, 'disabled'],
    ['a disabled item whose window has passed', { enabled: false, startAt: null, endAt: iso(-day) }, 'disabled'],
  ];
  for (const [what, item, expected] of cases) {
    check(itemStatus(item) === expected, `${what} reads as ${expected}`, itemStatus(item));
  }
  check(STATUS_LABEL.expired === 'Expired' && STATUS_TONE.expired === 'amber',
    'an expired item is labelled and toned as such rather than as "On"');

  // G25: the validator's path becomes the words the CMS itself uses, and the
  // original is kept rather than discarded.
  const friendly = friendlyConfigError('homepage.sections[2].cards.surface: must be one of raised, sunken');
  check(friendly.friendly === 'Homepage → Section 3 → Cards → surface: must be one of raised, sunken',
    'a validation path is reported in the words the CMS uses', friendly.friendly);
  check(friendly.technical === 'homepage.sections[2].cards.surface: must be one of raised, sunken',
    'the technical path is preserved exactly, for the editor who wants it');
  check(friendlyConfigError('navigation.appearance.mobile.height: must be one of compact').friendly
    === 'Header & Navigation → Appearance → Phone → height: must be one of compact',
    'the header appearance path is reported in the same words');
  check(friendlyConfigError('something went wrong').friendly === 'something went wrong',
    'a message with no path is passed through unchanged');
}

// ── 16. SS-DEV-04X-P02 §9: contrast over what is actually painted ─────────
{
  // A translucent surface is composited over what sits behind it.
  check(composite('#ffffff', 0.5, '#000000') === '#808080', 'a 50% white over black composites to mid grey', String(composite('#ffffff', 0.5, '#000000')));
  check(composite('#ffffff', 1, '#000000') === '#ffffff', 'an opaque surface composites to itself');
  check(composite('#ffffff', 0, '#1c1917') === '#1c1917', 'a fully transparent surface composites to its backdrop');
  check(composite('not a colour', 0.5, '#000000') === null && composite('#ffffff', 1.5, '#000000') === null,
    'an unparseable colour or an impossible alpha composites to nothing');

  // White text on a white band at 20% over the page is NOT a pass, and the
  // judgement says so rather than measuring the colour that was typed.
  const typed = judgeContrast('#ffffff', '#1c1917');
  const composited = judgeContrast('#ffffff', '#1c1917', { opacity: 0.2, behind: '#ffffff' });
  check(typed.verdict === 'pass', 'white on the dark surface itself passes');
  check(composited.verdict !== 'pass', 'the same text over that surface at 20% opacity is not reported as a pass', composited.verdict);
  check((composited.ratio ?? 99) < (typed.ratio ?? 0), 'the composited ratio is the weaker one', `${typed.ratio?.toFixed(2)} → ${composited.ratio?.toFixed(2)}`);

  // A supported wash is judged at its weaker end, and a custom one is not
  // judged at all — it is reported as undeterminable.
  for (const wash of Object.keys(GRADIENT_WASHES)) {
    const r = judgeContrast('#f5f5f4', '#1c1917', { gradient: wash, onDark: true });
    check(r.verdict !== 'unknown' && r.reason.includes('weaker end'),
      `the ${wash} wash is measured at its weaker end`, `${r.verdict} ${r.reason}`);
    const plain = judgeContrast('#f5f5f4', '#1c1917');
    check((r.ratio ?? 99) <= (plain.ratio ?? 0) + 0.001, `the ${wash} wash never reports better than the bare surface`,
      `${plain.ratio?.toFixed(2)} vs ${r.ratio?.toFixed(2)}`);
  }
  const custom = judgeContrast('#ffffff', '#1c1917', { customGradient: true });
  check(custom.verdict === 'unknown' && custom.ratio === null, 'a custom gradient is reported as undeterminable, never as a pass');
  const unknownWash = judgeContrast('#ffffff', '#1c1917', { gradient: 'not-a-wash' });
  check(unknownWash.verdict === 'unknown', 'an unrecognised wash is reported as undeterminable');
  check(judgeContrast('#ffffff', null, { overImage: true }).verdict === 'unknown',
    'contrast over a photograph stays undeterminable');
  check(judgeContrast('#ffffff', 'rgb(0,0,0)').verdict === 'unknown',
    'a background this engine cannot parse is undeterminable rather than assumed');

  // No unsupported case may ever be a PASS. Swept, not spot-checked.
  const hostile: Parameters<typeof judgeContrast>[2][] = [
    { overImage: true }, { customGradient: true }, { gradient: 'invented' },
    { opacity: 0.4, behind: null }, { opacity: -1 },
  ];
  for (const opts of hostile) {
    check(judgeContrast('#ffffff', '#ffffff', opts).verdict !== 'pass',
      `an unsupported case (${JSON.stringify(opts)}) is never reported as PASS`);
  }

  // The automatic readable foreground is unchanged by any of this.
  for (const bg of ['#ffffff', '#1c1917', '#fffbeb', '#2b1d06']) {
    const r = contrastRatio(readableInk(bg), bg) ?? 0;
    check(r >= AA_NORMAL, `the automatic ink still clears AA on ${bg}`, `${r.toFixed(2)}:1`);
  }

  // §9: the crop's focal point exists only where a card renders an image.
  for (const type of ['featured', 'articles', 'featuredEvents', 'editionTimeline'] as HomeSectionType[]) {
    check((cardFieldsFor(type) as readonly string[]).includes('focalX'), `${type} offers a card crop focal point`);
  }
  for (const type of ['sportsGrid', 'upcomingEditions'] as HomeSectionType[]) {
    check(!(cardFieldsFor(type) as readonly string[]).includes('focalX'),
      `${type} is offered no crop control, because its card renders no image`);
  }
  check(ok([articles({ cards: { focalX: 0, focalY: 100 } })]).ok, 'a card focal point validates at its extremes');
  check(!ok([articles({ cards: { focalX: 101 } })]).ok && !ok([articles({ cards: { focalX: '50' } })]).ok,
    'a card focal point rejects an out-of-range or non-numeric value');
  check(!ok([{ id: 'tiles', type: 'sportsGrid', enabled: true, eyebrow: '', title: 'S', cards: { focalX: 50 } } as HomeSection]).ok,
    'a sport tile rejects a crop control it could not honour');

  // §1 (G11 / C2): the third heading alignment the register asked for, offered
  // wherever a heading is, validated, and actually dressed by the stylesheet.
  check((HEADER_ALIGNMENTS as readonly string[]).includes('right'), 'a section heading offers a right alignment');
  check(ok([articles({ header: { align: 'right' } })]).ok, 'a right-aligned heading validates');
  check(!ok([articles({ header: { align: 'end' } })]).ok, 'an alignment outside the vocabulary is still refused');
  {
    const css = readFileSync('src/components/site/SectionHeader.module.css', 'utf8');
    check(/\.header\[data-align='right'\][^{]*\{[^}]*text-align: right/.test(css),
      'the stylesheet ends a right-aligned heading on the right');
    check(/\.header\[data-align='right'\] \.headGroup \{[^}]*align-items: flex-end/.test(css),
      'and carries its eyebrow and description with it');
  }
}

console.log(`\n${failed === 0 ? 'ALL PASS' : 'FAILURES'}  PASS=${passed} FAIL=${failed}`);
process.exit(failed === 0 ? 0 : 1);
