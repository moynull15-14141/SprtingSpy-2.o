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
import { checkDocument } from '../../src/lib/siteExperience/validate';
import { SECTION_PRESETS, applyPreset, clearAppearance, presetFor } from '../../src/lib/siteExperience/presets';
import { cardFieldsFor, headerFieldsFor, containerFieldsFor, mobileFieldsFor, tabletFieldsFor } from '../../src/lib/siteExperience/applicability';
import { contrastRatio, judgeContrast, readableInk, SURFACE_COLORS, AA_NORMAL } from '../../src/lib/siteExperience/contrast';
import {
  CARD_SURFACES, CARD_PADDINGS, CARD_BORDERS, CARD_RADII, CARD_SHADOWS, CARD_GAPS,
  META_LAYOUTS, META_ALIGNMENTS, TEXT_SIZES, TEXT_WEIGHTS, LINE_HEIGHTS, TEXT_MEASURES,
  TEXT_COLOR_ROLES, GRADIENT_DIRECTIONS,
} from '../../src/lib/siteExperience/types';
import type { HomeSection, HomepageConfig } from '../../src/lib/siteExperience/types';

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

console.log(`\n${failed === 0 ? 'ALL PASS' : 'FAILURES'}  PASS=${passed} FAIL=${failed}`);
process.exit(failed === 0 ? 0 : 1);
