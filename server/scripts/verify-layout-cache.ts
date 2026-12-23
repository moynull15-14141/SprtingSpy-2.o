/**
 * Data Fetcher cache architecture checks (SS-DEV-02G, Batch 5).
 *
 *   npm run test:layout-cache
 *
 * Covers cache identity, isolation between consumers and configurations,
 * invalidation, bounded growth and freshness — with synthetic consumers for
 * the isolation cases and the real homepage for the behaviour-unchanged case.
 * Creates a small fixture set in the CONFIGURED database and removes it again
 * in `finally`. Never point this at production: use .env.local-dev.
 */
import { layoutIdentity, hasRelativeWindow, cachedLayout, VOLATILE_BUCKET_MS } from '../services/public/layoutCache';
import { canonicalJson } from '../services/public/canonical';
import { invalidatePublicCache, publicCacheStats, beginContentWrite } from '../publicCache';
import { getSiteLayout, getHomepageSections, resolveHomepageSections, cachedSiteLayout } from '../services/public/siteLayout';
import { _db as db } from '../services/public/content';
import type { ArticleSource, HomepageConfig, HomeSection } from '../../src/lib/siteExperience/types';
import type { SelectionDiagnostics } from '../services/public/contentQuery';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const P = 'ssdev02g';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const src = (extra: Partial<ArticleSource> = {}): ArticleSource =>
  ({ mode: 'auto', auto: { kind: 'sport', value: `${P}-alpha` }, articleIds: [], ...extra } as ArticleSource);
const section = (id: string, source: ArticleSource, count = 2, enabled = true): HomeSection =>
  ({ id, type: 'articles', enabled, eyebrow: '', title: id, layout: 'grid', source, count, moreLink: null });
const doc = (...sections: HomeSection[]): HomepageConfig => ({ sections });

async function main() {
  const prisma = await db();
  const author = await prisma.author.findFirst({ select: { id: true } });
  const type = await prisma.articleType.findFirst({ select: { name: true }, orderBy: { name: 'asc' } });
  if (!author || !type) throw new Error('local database needs an author and an article type');
  const base = { excerpt: 'x', content: 'x', featuredImage: '/x.png', readingTimeMinutes: 1, seo: {}, authorId: author.id };
  const ttlBefore = process.env.PUBLIC_CACHE_TTL_SECONDS;

  try {
    // ── 1. Identity: equal configurations share a key ──────────────────────
    const a = doc(section('one', src()));
    t('the same consumer and configuration give the same key', layoutIdentity('homepage', a) === layoutIdentity('homepage', structuredClone(a)));
    // Key order is not part of the identity: a document rebuilt by the
    // validator must reuse the entry its stored form produced.
    const reordered = { sections: [{ source: a.sections[0].type === 'articles' ? a.sections[0].source : null, count: 2, moreLink: null, layout: 'grid', title: 'one', eyebrow: '', enabled: true, type: 'articles', id: 'one' }] };
    t('property order does not change the identity', layoutIdentity('homepage', a) === layoutIdentity('homepage', reordered));
    t('the canonical serializer sorts keys but keeps array order',
      canonicalJson({ b: 1, a: [2, 1] }) === '{"a":[2,1],"b":1}', canonicalJson({ b: 1, a: [2, 1] }));

    // ── 2. Identity: consumers cannot collide ──────────────────────────────
    t('different consumers never share a key', layoutIdentity('homepage', a) !== layoutIdentity('sportPage:tennis', a));
    t('the consumer is part of the key, not only its prefix',
      layoutIdentity('homepage', a).split('/')[1] !== layoutIdentity('sportPage:tennis', a).split('/')[1]);
    // A configuration that contains another consumer's name cannot forge its key.
    t('a configuration cannot spoof another consumer',
      layoutIdentity('a', { consumer: 'b', config: a }) !== layoutIdentity('b', a));

    // ── 3. Identity: every output-affecting field changes the key ──────────
    const baseline = layoutIdentity('homepage', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'] }), 3)));
    const variants: [string, HomepageConfig][] = [
      ['section order', doc(section('two', src()), section('one', src()))],
      ['an added section', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'] }), 3), section('two', src()))],
      ['enabled', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'] }), 3, false))],
      ['count', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'] }), 4))],
      ['manual selection order', doc(section('one', src({ mode: 'mixed', articleIds: ['x2', 'x1'] }), 3))],
      ['sort', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], sort: 'oldest' }), 3))],
      ['offset', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], offset: 2 }), 3))],
      ['filters', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], filters: { sports: ['a'] } }), 3))],
      ['exclusions', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], exclude: { sports: ['a'] } }), 3))],
      ['sources', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], sources: [{ kind: 'latest' }] }), 3))],
      ['dedupe policy', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], dedupe: 'none' }), 3))],
      ['fallback policy', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], fallback: 'leave_gap' }), 3))],
      ['empty-state policy', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], emptyState: { kind: 'message', text: 'hi' } }), 3))],
      ['manual filtering policy', doc(section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'], manualFiltering: 'strict' }), 3))],
      ['a heading', doc({ ...section('one', src({ mode: 'mixed', articleIds: ['x1', 'x2'] }), 3), title: 'changed' } as HomeSection)],
    ];
    const clashes = variants.filter(([, v]) => layoutIdentity('homepage', v) === baseline).map(([n]) => n);
    t(`all ${variants.length} output-affecting changes produce a different key`, !clashes.length, clashes.join(', '));
    t('the variants are distinct from each other too',
      new Set(variants.map(([, v]) => layoutIdentity('homepage', v))).size === variants.length);

    // ── 4. Freshness: relative date windows are time-bucketed ──────────────
    const stable = doc(section('one', src({ filters: { sports: ['a'] } })));
    const volatile_ = doc(section('one', src({ filters: { publishedWithinDays: 7 } })));
    t('a relative window is detected anywhere in the configuration', hasRelativeWindow(volatile_) && !hasRelativeWindow(stable));
    const now = Date.now();
    t('a stable configuration carries no time bucket',
      layoutIdentity('homepage', stable, now) === layoutIdentity('homepage', stable, now + VOLATILE_BUCKET_MS * 10));
    t('a relative window carries a time bucket', layoutIdentity('homepage', volatile_, now).includes('@'));
    t('the bucket holds within its window',
      layoutIdentity('homepage', volatile_, now) === layoutIdentity('homepage', volatile_, now + 1));
    t('the bucket rotates on a schedule the TTL cannot extend',
      layoutIdentity('homepage', volatile_, now) !== layoutIdentity('homepage', volatile_, now + VOLATILE_BUCKET_MS * 2));

    // ── 5. Synthetic consumers: isolation and reuse ────────────────────────
    process.env.PUBLIC_CACHE_TTL_SECONDS = '60';
    invalidatePublicCache('test');
    let runs = 0;
    // A synthetic consumer: identity and work derived from one input, as a real one is.
    const synthetic = cachedLayout(
      'syntheticLayout',
      (input: { consumer: string; config: unknown }) => layoutIdentity(input.consumer, input.config),
      async (input: { consumer: string; config: unknown }) => { runs++; return { identity: layoutIdentity(input.consumer, input.config), run: runs }; },
    );
    const home = { consumer: 'homepage', config: a };
    const block = { consumer: 'block:promo', config: a };
    const idHome = layoutIdentity('homepage', a);
    const idBlock = layoutIdentity('block:promo', a);
    await synthetic(home);
    const second = await synthetic(home);
    t('an equivalent configuration reuses the entry', runs === 1 && second.run === 1);
    const other = await synthetic(block);
    t('a second consumer with an identical configuration gets its own entry', runs === 2 && other.identity === idBlock);
    t('the first consumer still holds its own result', (await synthetic(home)).identity === idHome && runs === 2);
    await synthetic({ consumer: 'homepage', config: doc(section('one', src({ offset: 1 }))) });
    t('a changed configuration never reads the old entry', runs === 3);

    // ── 6. Invalidation and write isolation ────────────────────────────────
    invalidatePublicCache('test');
    await synthetic(home);
    t('invalidation forces a rebuild', runs === 4);
    const endWrite = beginContentWrite('test write');
    const before = runs;
    await synthetic(home); await synthetic(home);
    t('the cache is bypassed entirely while a write is in flight', runs === before + 2);
    endWrite();
    await synthetic(home);
    t('the entry is rebuilt after the write ends', runs === before + 3);
    const after = runs;
    await synthetic(home);
    t('and is reused once more', runs === after);

    // ── 7. TTL and disabled cache ──────────────────────────────────────────
    process.env.PUBLIC_CACHE_TTL_SECONDS = '0';
    const off = runs;
    await synthetic(home); await synthetic(home);
    t('PUBLIC_CACHE_TTL_SECONDS=0 disables caching completely', runs === off + 2);
    process.env.PUBLIC_CACHE_TTL_SECONDS = '1';
    invalidatePublicCache('test');
    const ttlRuns = runs;
    await synthetic(home); await synthetic(home);
    t('within the TTL the entry is reused', runs === ttlRuns + 1);
    await sleep(1100);
    await synthetic(home);
    t('after the TTL the entry expires', runs === ttlRuns + 2);
    process.env.PUBLIC_CACHE_TTL_SECONDS = '60';

    // ── 8. Bounded growth ──────────────────────────────────────────────────
    invalidatePublicCache('test');
    for (let i = 0; i < 2600; i++) await synthetic({ consumer: 'bulk', config: { i } });
    const stats = publicCacheStats();
    t('cache entries stay bounded', stats.entries <= 2000, `entries=${stats.entries}`);
    t('keys are fixed length, so growth comes from distinct configurations only',
      layoutIdentity('homepage', a).length === layoutIdentity('homepage', { huge: 'x'.repeat(100_000) }).length);
    invalidatePublicCache('test');

    // ── 9. The real homepage resolves unchanged ────────────────────────────
    await prisma.sport.createMany({ data: [
      { id: `${P}-sp1`, slug: `${P}-alpha`, name: 'G Alpha', tagline: 't', description: 'd', order: 940, isVisible: true, seo: {} },
      { id: `${P}-sp2`, slug: `${P}-hidden`, name: 'G Hidden', tagline: 't', description: 'd', order: 941, isVisible: false, seo: {} },
    ] });
    const day = (n: number) => new Date(Date.UTC(2026, 3, 1 + n, 12));
    await prisma.article.createMany({ data: [
      { ...base, id: `${P}-a1`, slug: `${P}-a1`, title: 'G A1', sportSlug: `${P}-alpha`, articleType: type.name, status: 'published', publishedAt: day(9) },
      { ...base, id: `${P}-a2`, slug: `${P}-a2`, title: 'G A2', sportSlug: `${P}-alpha`, articleType: type.name, status: 'published', publishedAt: day(8) },
      { ...base, id: `${P}-a3`, slug: `${P}-a3`, title: 'G A3', sportSlug: `${P}-alpha`, articleType: type.name, status: 'published', publishedAt: day(7) },
      { ...base, id: `${P}-dr`, slug: `${P}-dr`, title: 'G Draft', sportSlug: `${P}-alpha`, articleType: type.name, status: 'draft', publishedAt: day(6) },
      { ...base, id: `${P}-hd`, slug: `${P}-hd`, title: 'G Hid', sportSlug: `${P}-hidden`, articleType: type.name, status: 'published', publishedAt: day(5) },
    ] });
    invalidatePublicCache('fixtures');

    const live = await cachedSiteLayout();
    const ids = (sections: unknown[]) => JSON.stringify(sections.map((s) => {
      const x = s as { id: string; articles?: { id: string }[] };
      return [x.id, (x.articles ?? []).map((art) => art.id)];
    }));
    const direct = await getHomepageSections(live.docs, live);
    const viaCache = await resolveHomepageSections(live);
    t('the stored homepage configuration resolves exactly as before', ids(viaCache) === ids(direct), ids(viaCache).slice(0, 80));

    const hitsBefore = publicCacheStats().hits;
    await resolveHomepageSections(live);
    t('a second request is served from the cache', publicCacheStats().hits > hitsBefore);

    // A payload that reached the cache must never carry resolution diagnostics.
    const leaked = JSON.stringify(viaCache).includes('requestedCount') || (viaCache as unknown as { diagnostics?: SelectionDiagnostics }[]).some((s) => 'diagnostics' in s);
    t('the cached payload carries no resolution diagnostics', !leaked);

    // ── 10. A published change cannot be served from the old entry ─────────
    // Written straight to the row, with NO invalidation, exactly as a schedule
    // applied by another process would look to this one.
    const originalRow = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
    const configA = doc(section('ss-a', src(), 2));
    const configB = doc(section('ss-b', src({ sort: 'oldest' }), 1));
    const put = async (document: HomepageConfig) => prisma.siteExperience.upsert({
      where: { area: 'homepage' },
      create: { area: 'homepage', published: document as object, draft: document as object, publishedAt: new Date(), publishedBy: P, draftUpdatedAt: new Date(), draftUpdatedBy: P },
      update: { published: document as object, draft: document as object, publishedAt: new Date(), publishedBy: P, draftUpdatedAt: new Date(), draftUpdatedBy: P },
    });
    await put(configA);
    invalidatePublicCache('fixture document A');
    const layoutA = await getSiteLayout({ preview: false });
    const outA = await resolveHomepageSections(layoutA);
    await put(configB);
    const layoutB = await getSiteLayout({ preview: false }); // fresh read, no invalidation
    const outB = await resolveHomepageSections(layoutB);
    t('a configuration change alone produces a different identity',
      layoutIdentity('homepage', layoutA.docs.homepage) !== layoutIdentity('homepage', layoutB.docs.homepage));
    t('a published change is never served from the previous entry, without any invalidation',
      ids(outA) !== ids(outB) && ids(outB).includes('ss-b'), `${ids(outA)} -> ${ids(outB)}`);

    // ── 11. Drafts and previews bypass the shared cache ────────────────────
    await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { draft: doc(section('ss-draft', src(), 1)) as object } });
    const entriesBefore = publicCacheStats().entries;
    const previewLayout = await getSiteLayout({ preview: true });
    const previewOut = await resolveHomepageSections(previewLayout);
    t('a draft preview resolves the draft, not the published document', ids(previewOut).includes('ss-draft'));
    t('a draft preview adds no entry to the shared cache', publicCacheStats().entries === entriesBefore, `${entriesBefore} -> ${publicCacheStats().entries}`);
    const publishedAgain = await resolveHomepageSections(await getSiteLayout({ preview: false }));
    t('the published result is unaffected by the preview', ids(publishedAgain) === ids(outB));

    // ── 12. Public eligibility survives caching ────────────────────────────
    const served = JSON.stringify(await resolveHomepageSections(await getSiteLayout({ preview: false })));
    t('no unpublished article reaches a cached payload', !served.includes(`${P}-dr`));
    t('no article of a hidden sport reaches a cached payload', !served.includes(`${P}-hd`));

    // Restore the site document before the fixtures go.
    if (originalRow) {
      await prisma.siteExperience.update({ where: { area: 'homepage' }, data: {
        published: (originalRow.published ?? undefined) as object, draft: (originalRow.draft ?? undefined) as object,
        publishedAt: originalRow.publishedAt, publishedBy: originalRow.publishedBy,
        draftUpdatedAt: originalRow.draftUpdatedAt, draftUpdatedBy: originalRow.draftUpdatedBy, version: originalRow.version,
      } });
    } else await prisma.siteExperience.deleteMany({ where: { area: 'homepage', draftUpdatedBy: P } });
    const restored = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
    t('the stored homepage document is restored', JSON.stringify(restored?.published) === JSON.stringify(originalRow?.published));
  } finally {
    if (ttlBefore === undefined) delete process.env.PUBLIC_CACHE_TTL_SECONDS; else process.env.PUBLIC_CACHE_TTL_SECONDS = ttlBefore;
    await prisma.article.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.sport.deleteMany({ where: { id: { startsWith: P } } });
    invalidatePublicCache('cleanup');
    const residue = await prisma.article.count({ where: { id: { startsWith: P } } }) + await prisma.sport.count({ where: { id: { startsWith: P } } });
    console.log(`fixtures removed; residue=${residue}`);
    if (residue) failures++;
  }
  console.log(failures ? `\n${failures} FAILED` : '\nAll Batch 5 cache checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
