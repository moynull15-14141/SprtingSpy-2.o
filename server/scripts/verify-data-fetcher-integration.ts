/**
 * Data Fetcher end-to-end integration checks (SS-DEV-02H).
 *
 *   npm run test:data-fetcher-integration
 *
 * Three representative scenarios that run the WHOLE chain — CMS save,
 * validation, persistence, publication, the shared resolver, the authenticated
 * preview and the cached public resolution — and assert all of them agree.
 * The per-capability permutations are covered by the Batch 0-5 suites; this
 * suite exists to catch disagreements BETWEEN those layers.
 *
 * Creates a small fixture set in the CONFIGURED database and removes it again
 * in `finally`. Never point this at production: use .env.local-dev.
 */
import { previewHomepage } from '../siteExperiencePreview';
import { getSiteLayout, getHomepageSections, resolveHomepageSections } from '../services/public/siteLayout';
import { layoutIdentity } from '../services/public/layoutCache';
import { invalidatePublicCache, publicCacheStats } from '../publicCache';
import { saveDraft, publish, schedule, applyDueSchedules, effectiveDocuments } from '../siteExperience';
import { _db as db } from '../services/public/content';
import { canonicalJson } from '../services/public/canonical';
import type { ArticleSource, HomepageConfig, HomeSection } from '../../src/lib/siteExperience/types';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
const eq = (n: string, got: unknown, want: unknown) => t(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? '' : `got=${JSON.stringify(got)} want=${JSON.stringify(want)}`);
/** Same, ignoring property order: the validator rebuilds documents, so key order is not part of the contract. */
const same = (n: string, got: unknown, want: unknown) => t(n, canonicalJson(got) === canonicalJson(want), canonicalJson(got) === canonicalJson(want) ? '' : `got=${canonicalJson(got).slice(0, 300)}`);
const P = 'ssdev02h';
const actor = { userId: `${P}-user`, userName: 'Integration' };
const short = (id: string) => id.replace(`${P}-`, '');

const section = (id: string, source: ArticleSource, count: number, enabled = true): HomeSection =>
  ({ id, type: 'articles', enabled, eyebrow: '', title: id, layout: 'grid', source, count, moreLink: null });
const doc = (...sections: HomeSection[]): HomepageConfig => ({ sections });

/** [sectionId, [articleId, …]] for every rendered article section, in order. */
const shape = (sections: unknown[]) => sections
  .filter((s) => (s as { type: string }).type === 'articles' || (s as { type: string }).type === 'featured')
  .map((s) => { const x = s as { id: string; articles: { id: string }[] }; return [x.id, x.articles.map((a) => short(a.id))]; });

async function main() {
  const prisma = await db();
  const author = await prisma.author.findFirst({ select: { id: true } });
  const types = await prisma.articleType.findMany({ select: { name: true }, orderBy: { name: 'asc' }, take: 2 });
  if (!author || types.length < 2) throw new Error('local database needs an author and two article types');
  const [TYPE_A, TYPE_B] = types.map((x) => x.name);
  const base = { excerpt: 'x', content: 'x', featuredImage: '/x.png', readingTimeMinutes: 1, seo: {}, authorId: author.id };
  const originalRow = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });

  try {
    await prisma.user.create({ data: { id: actor.userId, name: actor.userName, email: `${P}@example.test`, role: 'Editor', avatar: '', joinedAt: new Date(), passwordHash: 'x' } });
    await prisma.sport.createMany({ data: [
      { id: `${P}-sp1`, slug: `${P}-alpha`, name: 'H Alpha', tagline: 't', description: 'd', order: 950, isVisible: true, seo: {} },
      { id: `${P}-sp2`, slug: `${P}-beta`, name: 'H Beta', tagline: 't', description: 'd', order: 951, isVisible: true, seo: {} },
      { id: `${P}-sp3`, slug: `${P}-hidden`, name: 'H Hidden', tagline: 't', description: 'd', order: 952, isVisible: false, seo: {} },
    ] });
    const day = (n: number) => new Date(Date.UTC(2026, 4, 1 + n, 12));
    await prisma.article.createMany({ data: [
      { ...base, id: `${P}-a1`, slug: `${P}-a1`, title: 'H A1', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(9) },
      { ...base, id: `${P}-a2`, slug: `${P}-a2`, title: 'H A2', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(8) },
      { ...base, id: `${P}-a3`, slug: `${P}-a3`, title: 'H A3', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(7) },
      { ...base, id: `${P}-a4`, slug: `${P}-a4`, title: 'H A4', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(6) },
      { ...base, id: `${P}-b1`, slug: `${P}-b1`, title: 'H B1', sportSlug: `${P}-beta`, articleType: TYPE_A, status: 'published', publishedAt: day(5) },
      { ...base, id: `${P}-b2`, slug: `${P}-b2`, title: 'H B2', sportSlug: `${P}-beta`, articleType: TYPE_A, status: 'published', publishedAt: day(4) },
      // Other category: inside the sport sources, outside a TYPE_A filter.
      { ...base, id: `${P}-o1`, slug: `${P}-o1`, title: 'H O1', sportSlug: `${P}-alpha`, articleType: TYPE_B, status: 'published', publishedAt: day(3) },
      // Never public.
      { ...base, id: `${P}-hd`, slug: `${P}-hd`, title: 'H Hid', sportSlug: `${P}-hidden`, articleType: TYPE_A, status: 'published', publishedAt: day(2) },
    ] });
    invalidatePublicCache('fixtures');

    const alpha = { kind: 'sport' as const, value: `${P}-alpha` };
    const beta = { kind: 'sport' as const, value: `${P}-beta` };

    // Resolve the same document four ways and require agreement.
    const allAgree = async (name: string, document: HomepageConfig, expected: unknown[][]) => {
      // 1. CMS persistence: it must survive save + publish unchanged.
      await saveDraft('homepage', structuredClone(document), actor);
      await publish('homepage', actor);
      invalidatePublicCache('published');
      const stored = (await prisma.siteExperience.findUnique({ where: { area: 'homepage' } }))!.published;
      same(`${name}: the published document holds exactly what was configured`, stored, document);

      // 2. The shared resolver, read directly.
      const layout = await getSiteLayout({ preview: false });
      const direct = shape(await getHomepageSections(layout.docs, layout));
      eq(`${name}: the resolver produces the expected content`, direct, expected);

      // 3. The authenticated CMS preview of the same document.
      const preview = await previewHomepage(structuredClone(document));
      if (preview.error || !preview.preview) { t(`${name}: the preview resolves`, false, preview.error ?? ''); return; }
      const previewShape = preview.preview.sections.filter((s) => s.state === 'rendered').map((s) => [s.id, s.articles.map((a) => short(a.id))]);
      eq(`${name}: the preview agrees with the resolver`, previewShape, direct.filter(([, a]) => (a as string[]).length));

      // 4. The cached public path a visitor actually gets.
      const cachedOut = shape(await resolveHomepageSections(await getSiteLayout({ preview: false })));
      eq(`${name}: the cached public result agrees with the resolver`, cachedOut, direct);
    };

    // ── Scenario A: one page combining every capability ────────────────────
    // lead      two sources OR'd, category filter, newest, dedupe page
    // deep      mixed, manual order, offset, exclusion, backfill
    // strict    manual + strict filtering + leave_gap + empty-state message
    // loose     auto, dedupe none, oldest first — may repeat what is above
    const scenarioA = doc(
      section('lead', { mode: 'auto', auto: alpha, articleIds: [], sources: [alpha, beta], filters: { articleTypes: [TYPE_A] } }, 2),
      section('deep', { mode: 'mixed', auto: alpha, articleIds: [`${P}-a4`, `${P}-a3`], sources: [alpha, beta], filters: { articleTypes: [TYPE_A] }, exclude: { articleIds: [`${P}-b1`] }, offset: 1, sort: 'manual' }, 3),
      section('strict', { mode: 'manual', auto: alpha, articleIds: [`${P}-o1`], filters: { articleTypes: [TYPE_A] }, manualFiltering: 'strict', fallback: 'leave_gap', emptyState: { kind: 'message', text: 'Nothing in this category yet.' } }, 1),
      section('loose', { mode: 'auto', auto: alpha, articleIds: [], filters: { articleTypes: [TYPE_A] }, sort: 'oldest', dedupe: 'none' }, 2),
    );
    await allAgree('scenario A', scenarioA, [
      // newest two across both sports
      ['lead', ['a1', 'a2']],
      // manual order first, then automatic fill skipping one and avoiding repeats
      ['deep', ['a4', 'a3', 'b2']],
      // the only pick fails the category filter under strict filtering; nothing replaces it
      ['strict', []],
      // independent of the page: oldest two of alpha, repeats allowed
      ['loose', ['a4', 'a3']],
    ]);
    const previewA = await previewHomepage(structuredClone(scenarioA));
    const strictSection = previewA.preview?.sections.find((s) => s.id === 'strict');
    t('scenario A: the empty section explains strict filtering and shows its message',
      strictSection?.state === 'empty' && strictSection.emptyMessage === 'Nothing in this category yet.' && strictSection.diagnostics?.filterRejected === 1,
      strictSection?.explanation ?? '');
    // Check the RESOLVED ARTICLES, not the whole payload: a ResolvedSection also
    // carries its own configuration (PHASE F.1), where an excluded id appears by design.
    const shownIds = (sections: unknown[]) => shape(sections).flatMap(([, ids]) => ids as string[]);
    const pageNow = shownIds(await resolveHomepageSections(await getSiteLayout({ preview: false })));
    t('scenario A: an excluded article appears in no section of the page', !pageNow.includes('b1'), pageNow.join(','));
    t('scenario A: no unpublished or hidden content reaches the page', !pageNow.includes('hd'));

    // ── Scenario B: a chosen article stops being public ────────────────────
    // The editor's selection was valid when published; fallback must take over
    // on the live page without any configuration change.
    await prisma.article.update({ where: { id: `${P}-a4` }, data: { status: 'draft' } });
    invalidatePublicCache('article unpublished');
    const afterUnpublish = shape(await resolveHomepageSections(await getSiteLayout({ preview: false })));
    eq('scenario B: unpublishing a chosen article triggers replacement, not a gap',
      afterUnpublish, [['lead', ['a1', 'a2']], ['deep', ['a3', 'b2']], ['strict', []], ['loose', ['a3', 'a2']]]);
    const previewB = await previewHomepage(structuredClone(scenarioA));
    const deep = previewB.preview?.sections.find((s) => s.id === 'deep');
    t('scenario B: the preview attributes the loss and the replacement',
      deep?.diagnostics?.unavailable === 1 && (deep.diagnostics.replacementBackfill ?? 0) + (deep.diagnostics.automaticFill ?? 0) > 0,
      JSON.stringify(deep?.diagnostics));
    await prisma.article.update({ where: { id: `${P}-a4` }, data: { status: 'published' } });
    invalidatePublicCache('article republished');

    // ── Scenario C: draft, published and scheduled isolation ───────────────
    const draftOnly = doc(section('draft-only', { mode: 'auto', auto: beta, articleIds: [] }, 1));
    await saveDraft('homepage', structuredClone(draftOnly), actor);
    invalidatePublicCache('draft saved');
    const publicNow = shape(await resolveHomepageSections(await getSiteLayout({ preview: false })));
    t('scenario C: an unpublished draft never reaches the public page', !JSON.stringify(publicNow).includes('draft-only'));
    const draftPreview = shape(await resolveHomepageSections(await getSiteLayout({ preview: true })));
    eq('scenario C: the staff draft preview resolves the draft', draftPreview, [['draft-only', ['b1']]]);
    const entriesBefore = publicCacheStats().entries;
    await resolveHomepageSections(await getSiteLayout({ preview: true }));
    t('scenario C: a draft preview never fills the shared public cache', publicCacheStats().entries === entriesBefore);
    const unsaved = doc(section('unsaved', { mode: 'auto', auto: alpha, articleIds: [], sort: 'title_az' }, 1));
    const unsavedPreview = await previewHomepage(structuredClone(unsaved));
    eq('scenario C: the CMS preview resolves an unsaved document', unsavedPreview.preview?.sections.map((s) => [s.id, s.articles.map((a) => short(a.id))]), [['unsaved', ['a1']]]);
    const storedAfter = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
    same('scenario C: previewing stored nothing', storedAfter?.draft, draftOnly);

    // Scheduled publication, through the real scheduling path.
    const scheduled = doc(section('scheduled', { mode: 'auto', auto: beta, articleIds: [], sort: 'oldest' }, 1));
    await saveDraft('homepage', structuredClone(scheduled), actor);
    await schedule('homepage', new Date(Date.now() + 120_000), actor);
    // Still in the future: warm the cache on the configuration that is live now.
    invalidatePublicCache('before schedule');
    const beforeSchedule = shape(await resolveHomepageSections(await getSiteLayout({ preview: false })));
    const identityBefore = layoutIdentity('homepage', (await effectiveDocuments()).homepage);
    t('scenario C: the scheduled document is not live before its time', !beforeSchedule.some(([id]) => id === 'scheduled'), JSON.stringify(beforeSchedule));
    // Now let it fall due, as the clock would.
    await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { scheduledFor: new Date(Date.now() - 1000) } });
    const applied = await applyDueSchedules();
    // Deliberately NO invalidation: this is how a schedule applied in another
    // process looks to this one, and the identity must still move.
    const identityAfter = layoutIdentity('homepage', (await effectiveDocuments()).homepage);
    t('scenario C: the schedule applied', applied === 1, String(applied));
    t('scenario C: the cache identity moves with the newly published document', identityBefore !== identityAfter);
    const afterSchedule = shape(await resolveHomepageSections(await getSiteLayout({ preview: false })));
    eq('scenario C: the scheduled configuration is served without an explicit invalidation', afterSchedule, [['scheduled', ['b2']]]);

    // ── Scenario D: a stored legacy document still works ───────────────────
    // Written straight to the row in the pre-Batch-1 shape, with no optional
    // source fields at all, exactly as it would have been saved before.
    const legacy = { sections: [{ id: 'legacy', type: 'articles', enabled: true, eyebrow: '', title: 'Legacy', layout: 'grid', count: 2, moreLink: null, source: { mode: 'auto', auto: { kind: 'sport', value: `${P}-alpha` }, articleIds: [] } }] };
    await prisma.siteExperience.update({ where: { area: 'homepage' }, data: { published: legacy as object, draft: legacy as object } });
    invalidatePublicCache('legacy document');
    eq('scenario D: a pre-Batch-1 stored document resolves unchanged',
      shape(await resolveHomepageSections(await getSiteLayout({ preview: false }))), [['legacy', ['a1', 'a2']]]);
    const legacyPreview = await previewHomepage(structuredClone(legacy));
    t('scenario D: the preview accepts a pre-Batch-1 document', !legacyPreview.error, legacyPreview.error ?? '');
    same('scenario D: previewing it added no field to the stored document',
      (await prisma.siteExperience.findUnique({ where: { area: 'homepage' } }))?.published, legacy);
  } finally {
    // Restore the site document before the fixtures go, so nothing references them.
    if (originalRow) {
      await prisma.siteExperience.update({ where: { area: 'homepage' }, data: {
        published: (originalRow.published ?? undefined) as object, draft: (originalRow.draft ?? undefined) as object,
        scheduled: (originalRow.scheduled ?? undefined) as object, scheduledFor: originalRow.scheduledFor,
        publishedAt: originalRow.publishedAt, publishedBy: originalRow.publishedBy, version: originalRow.version,
        draftUpdatedAt: originalRow.draftUpdatedAt, draftUpdatedBy: originalRow.draftUpdatedBy,
      } });
    } else await prisma.siteExperience.deleteMany({ where: { area: 'homepage' } });
    await prisma.auditLog.deleteMany({ where: { userId: actor.userId } });
    await prisma.article.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.sport.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.user.deleteMany({ where: { id: actor.userId } });
    invalidatePublicCache('cleanup');
    const residue = await prisma.article.count({ where: { id: { startsWith: P } } })
      + await prisma.sport.count({ where: { id: { startsWith: P } } })
      + await prisma.user.count({ where: { id: actor.userId } });
    const restored = await prisma.siteExperience.findUnique({ where: { area: 'homepage' } });
    console.log(`fixtures removed; residue=${residue} homepageRestored=${JSON.stringify(restored?.published) === JSON.stringify(originalRow?.published)}`);
    if (residue) failures++;
  }
  console.log(failures ? `\n${failures} FAILED` : '\nAll Data Fetcher integration checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
