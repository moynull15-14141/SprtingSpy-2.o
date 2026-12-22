/**
 * Content Query filter checks (SS-DEV-02C, Batch 1).
 *
 *   npm run test:content-query-filters
 *
 * Creates a small fixture set in the CONFIGURED database and removes it again
 * in `finally`. Never point this at production: use .env.local-dev.
 */
import { queryOf, queryKey, prepareQueries, loadQueries, sourceBudgets, createDedupeScope, resolveSelection, isExcluded } from '../services/public/contentQuery';
import { _db as db, _publishedArticleWhere as publishedArticleWhere } from '../services/public/content';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import type { ArticleSource, AutoSource } from '../../src/lib/siteExperience/types';

let fail = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) fail++; };
const P = 'ssdev02c';
const q = (s: Partial<ArticleSource> & { auto?: AutoSource }) => queryOf({ mode: 'auto', auto: { kind: 'latest' }, articleIds: [], ...s } as ArticleSource);

async function main() {
  const prisma = await db();
  const base = { excerpt: 'x', content: 'x', featuredImage: '/x.png', readingTimeMinutes: 1, seo: {}, status: 'published' as const };
  const author = await prisma.author.findFirst({ select: { id: true } });
  if (!author) throw new Error('no author in local database');
  // articleType is a foreign key to ArticleType.name: use two that exist here.
  const types = await prisma.articleType.findMany({ select: { name: true }, orderBy: { name: 'asc' }, take: 2 });
  if (types.length < 2) throw new Error('need two article types in the local database');
  const [TYPE_A, TYPE_B] = types.map((x) => x.name);
  console.log(`article types under test: "${TYPE_A}" and "${TYPE_B}"`);

  try {
    // ── fixtures: 2 sports, 1 group with events, 1 hidden sport, 1 hidden event, 1 draft ──
    await prisma.sport.createMany({ data: [
      { id: `${P}-sp1`, slug: `${P}-alpha`, name: 'Alpha', tagline: 't', description: 'd', order: 900, isVisible: true, seo: {} },
      { id: `${P}-sp2`, slug: `${P}-beta`, name: 'Beta', tagline: 't', description: 'd', order: 901, isVisible: true, seo: {} },
      { id: `${P}-sp3`, slug: `${P}-hidden`, name: 'Hidden', tagline: 't', description: 'd', order: 902, isVisible: false, seo: {} },
    ] });
    await prisma.discipline.createMany({ data: [{ id: `${P}-d1`, sportSlug: `${P}-alpha`, slug: `${P}-grp`, name: 'Grp', isVisible: true, isActive: true, order: 1, seo: {} }] });
    await prisma.sportEvent.createMany({ data: [
      { id: `${P}-e1`, slug: `${P}-ev1`, sportSlug: `${P}-alpha`, disciplineSlug: `${P}-grp`, name: 'Ev1', shortName: 'Ev1', description: 'd', isVisible: true, seo: {} },
      { id: `${P}-e2`, slug: `${P}-ev2`, sportSlug: `${P}-alpha`, name: 'Ev2', shortName: 'Ev2', description: 'd', isVisible: true, seo: {} },
      { id: `${P}-e3`, slug: `${P}-evh`, sportSlug: `${P}-beta`, name: 'EvH', shortName: 'EvH', description: 'd', isVisible: false, seo: {} },
    ] });
    await prisma.eventEdition.createMany({ data: [
      { id: `${P}-ed1`, sportSlug: `${P}-alpha`, eventSlug: `${P}-ev2`, year: 2026, title: 'Ed 2026', description: 'd', seo: {} },
    ] });
    const day = (n: number) => new Date(Date.now() - n * 86_400_000);
    await prisma.article.createMany({ data: [
      // alpha, in the group via its own disciplineSlug
      { ...base, id: `${P}-a1`, slug: `${P}-a1`, title: 'A1', sportSlug: `${P}-alpha`, disciplineSlug: `${P}-grp`, articleType: TYPE_A, authorId: author.id, publishedAt: day(1) },
      // alpha, in the group via an event of the group (disciplineSlug null)
      { ...base, id: `${P}-a2`, slug: `${P}-a2`, title: 'A2', sportSlug: `${P}-alpha`, eventSlug: `${P}-ev1`, articleType: TYPE_B, authorId: author.id, publishedAt: day(2) },
      // alpha, outside the group
      { ...base, id: `${P}-a3`, slug: `${P}-a3`, title: 'A3', sportSlug: `${P}-alpha`, eventSlug: `${P}-ev2`, editionYear: 2026, articleType: TYPE_A, authorId: author.id, publishedAt: day(100) },
      // beta
      { ...base, id: `${P}-a4`, slug: `${P}-a4`, title: 'A4', sportSlug: `${P}-beta`, articleType: TYPE_A, authorId: author.id, publishedAt: day(3) },
      // hidden sport  -> must never appear
      { ...base, id: `${P}-a5`, slug: `${P}-a5`, title: 'A5', sportSlug: `${P}-hidden`, articleType: TYPE_A, authorId: author.id, publishedAt: day(1) },
      // hidden event  -> must never appear
      { ...base, id: `${P}-a6`, slug: `${P}-a6`, title: 'A6', sportSlug: `${P}-beta`, eventSlug: `${P}-evh`, articleType: TYPE_A, authorId: author.id, publishedAt: day(1) },
      // draft         -> must never appear
      { ...base, id: `${P}-a7`, slug: `${P}-a7`, title: 'A7', sportSlug: `${P}-alpha`, articleType: TYPE_A, authorId: author.id, publishedAt: day(1), status: 'draft' },
    ] });

    const run = async (query: ReturnType<typeof queryOf>) => {
      const { candidates } = await loadQueries([query], new Map([[queryKey(query), 50]]));
      return (candidates.get(queryKey(query)) ?? []).filter((a) => a.id.startsWith(P)).map((a) => a.id.slice(P.length + 1)).sort();
    };
    const same = (name: string, got: string[], want: string[]) => t(name, JSON.stringify(got) === JSON.stringify(want.sort()), `got=[${got}] want=[${want.sort()}]`);

    console.log('\n— public eligibility across every selection path —');
    same('hidden sport, hidden event and draft never appear', await run(q({ filters: { sports: [`${P}-alpha`, `${P}-beta`, `${P}-hidden`] } })), ['a1', 'a2', 'a3', 'a4']);

    console.log('\n— individual filters —');
    same('sports', await run(q({ filters: { sports: [`${P}-beta`] } })), ['a4']);
    same('groups (non-empty discipline scope: own + event-less-discipline)', await run(q({ filters: { groups: [`${P}-alpha/${P}-grp`] } })), ['a1', 'a2']);
    same('events', await run(q({ filters: { events: [`${P}-alpha/${P}-ev2`] } })), ['a3']);
    same('editions', await run(q({ filters: { editions: [`${P}-alpha/${P}-ev2/2026`] } })), ['a3']);
    same('articleTypes', await run(q({ filters: { articleTypes: [TYPE_B] } })), ['a2']);
    same('authors', await run(q({ filters: { authors: [author.id], sports: [`${P}-beta`] } })), ['a4']);
    same('publishedWithinDays (relative)', await run(q({ filters: { sports: [`${P}-alpha`], publishedWithinDays: 30 } })), ['a1', 'a2']);
    same('publishedAfter/Before (absolute)', await run(q({ filters: { sports: [`${P}-alpha`], publishedAfter: new Date(Date.now() - 2.5 * 86400000).toISOString().slice(0, 10) } })), ['a1', 'a2']);

    console.log('\n— OR within a field, AND across fields —');
    same('sports OR', await run(q({ filters: { sports: [`${P}-alpha`, `${P}-beta`] } })), ['a1', 'a2', 'a3', 'a4']);
    same('sports AND articleTypes', await run(q({ filters: { sports: [`${P}-alpha`, `${P}-beta`], articleTypes: [TYPE_A] } })), ['a1', 'a3', 'a4']);
    same('sports AND type AND date', await run(q({ filters: { sports: [`${P}-alpha`, `${P}-beta`], articleTypes: [TYPE_A], publishedWithinDays: 30 } })), ['a1', 'a4']);

    console.log('\n— multiple sources: OR —');
    same('two sport sources OR', await run(q({ sources: [{ kind: 'sport', value: `${P}-alpha` }, { kind: 'sport', value: `${P}-beta` }] })), ['a1', 'a2', 'a3', 'a4']);
    same('overlapping sources do not duplicate', await run(q({ sources: [{ kind: 'sport', value: `${P}-alpha` }, { kind: 'sport', value: `${P}-alpha/${P}-grp` }] })), ['a1', 'a2', 'a3']);
    same('source OR then filter AND', await run(q({ sources: [{ kind: 'sport', value: `${P}-alpha` }, { kind: 'sport', value: `${P}-beta` }], filters: { articleTypes: [TYPE_A] } })), ['a1', 'a3', 'a4']);

    console.log('\n— exclusions (null-safe, and overriding inclusion) —');
    same('exclude articleIds', await run(q({ filters: { sports: [`${P}-alpha`] }, exclude: { articleIds: [`${P}-a1`] } })), ['a2', 'a3']);
    same('exclude sports', await run(q({ filters: { sports: [`${P}-alpha`, `${P}-beta`] }, exclude: { sports: [`${P}-beta`] } })), ['a1', 'a2', 'a3']);
    same('exclude articleTypes', await run(q({ filters: { sports: [`${P}-alpha`] }, exclude: { articleTypes: [TYPE_A] } })), ['a2']);
    same('exclude events KEEPS event-less articles (nullable-field safety)', await run(q({ filters: { sports: [`${P}-alpha`] }, exclude: { events: [`${P}-alpha/${P}-ev2`] } })), ['a1', 'a2']);
    same('exclusion overrides an explicit inclusion filter', await run(q({ filters: { events: [`${P}-alpha/${P}-ev2`] }, exclude: { events: [`${P}-alpha/${P}-ev2`] } })), []);

    console.log('\n— exclusions override manual selection —');
    {
      const manualRows = await prisma.article.findMany({ where: await publishedArticleWhere({ id: { in: [`${P}-a1`, `${P}-a3`] } }), select: { id: true, sportSlug: true, eventSlug: true, articleType: true } });
      t('fixture manual picks are public', manualRows.length === 2);
      const manual = new Map(manualRows.map((a) => [a.id, a as never]));
      const scope = createDedupeScope();
      const r = resolveSelection({ source: { mode: 'manual', auto: { kind: 'latest' }, articleIds: [`${P}-a1`, `${P}-a3`], exclude: { articleIds: [`${P}-a1`] } }, count: 4, manual, automatic: [], scope });
      t('an excluded article is dropped from a manual selection', r.articles.length === 1 && r.articles[0].id === `${P}-a3`);
      const scope2 = createDedupeScope();
      const r2 = resolveSelection({ source: { mode: 'manual', auto: { kind: 'latest' }, articleIds: [`${P}-a1`, `${P}-a3`], exclude: { events: [`${P}-alpha/${P}-ev2`] } }, count: 4, manual, automatic: [], scope: scope2 });
      t('an event exclusion also applies to manual picks', r2.articles.length === 1 && r2.articles[0].id === `${P}-a1`);
      t('a filter does NOT apply to manual picks (legacy behaviour)', resolveSelection({ source: { mode: 'manual', auto: { kind: 'latest' }, articleIds: [`${P}-a1`, `${P}-a3`], filters: { articleTypes: [TYPE_B] } }, count: 4, manual, automatic: [], scope: createDedupeScope() }).articles.length === 2);
      t('isExcluded ignores an unrelated article', !isExcluded({ id: 'other', sportSlug: 's', eventSlug: null, articleType: TYPE_A }, { articleIds: [`${P}-a1`] }));
    }

    console.log('\n— canonical query keys —');
    t('source order does not change the key (OR is unordered)', queryKey(q({ sources: [{ kind: 'sport', value: 'a' }, { kind: 'sport', value: 'b' }] })) === queryKey(q({ sources: [{ kind: 'sport', value: 'b' }, { kind: 'sport', value: 'a' }] })));
    t('a filter changes the key', queryKey(q({ filters: { sports: ['a'] } })) !== queryKey(q({})));
    t('an exclusion changes the key', queryKey(q({ exclude: { sports: ['a'] } })) !== queryKey(q({})));
    t('a different filter value changes the key', queryKey(q({ filters: { sports: ['a'] } })) !== queryKey(q({ filters: { sports: ['b'] } })));
    t('equal queries share a key', queryKey(q({ filters: { sports: ['a'], articleTypes: [TYPE_A] } })) === queryKey(q({ filters: { articleTypes: [TYPE_A], sports: ['a'] } })));
    t('legacy auto-only query equals an explicit single source', queryKey(q({ auto: { kind: 'sport', value: 'tennis' } })) === queryKey(q({ auto: { kind: 'latest' }, sources: [{ kind: 'sport', value: 'tennis' }] })));
    t('budgets are keyed per query', sourceBudgets([{ key: queryKey(q({})), count: 3 }, { key: queryKey(q({ filters: { sports: ['a'] } })), count: 2 }]).size === 2);

    console.log('\n— legacy configuration compatibility —');
    {
      const legacy = { sections: [{ id: 'latest', enabled: true, type: 'articles', eyebrow: 'E', title: 'T', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null }] };
      const parsed = validateHomepage(legacy) as { sections: { source: ArticleSource }[] };
      const src = parsed.sections[0].source;
      t('a stored legacy source still validates', !!src && src.mode === 'auto');
      t('no new field is invented on a legacy source', !('sources' in src) && !('filters' in src) && !('exclude' in src));
      t('legacy query resolves to exactly its one source', JSON.stringify(queryOf(src).sources) === JSON.stringify([{ kind: 'latest' }]));
      let rejected = '';
      try { validateHomepage({ sections: [{ ...legacy.sections[0], source: { ...legacy.sections[0].source, nonsense: 1 } }] }); } catch (e) { rejected = e instanceof Error ? e.message : String(e); }
      t('an unknown field is still rejected (no mass assignment)', rejected.includes('unknown field'), rejected);
      let badFilter = '';
      try { validateHomepage({ sections: [{ ...legacy.sections[0], source: { ...legacy.sections[0].source, filters: { sports: ['NOT A SLUG'] } } }] }); } catch (e) { badFilter = e instanceof Error ? e.message : String(e); }
      t('an invalid filter value is rejected', badFilter.includes('sports[0]'), badFilter);
      let emptyList = '';
      try { validateHomepage({ sections: [{ ...legacy.sections[0], source: { ...legacy.sections[0].source, filters: { sports: [] } } }] }); } catch (e) { emptyList = e instanceof Error ? e.message : String(e); }
      t('an empty filter list is rejected rather than silently ignored', emptyList.includes('must not be empty'), emptyList);
      const good = validateHomepage({ sections: [{ ...legacy.sections[0], source: { ...legacy.sections[0].source, filters: { sports: ['tennis'], publishedWithinDays: 30 }, exclude: { events: ['tennis/wimbledon'] }, sources: [{ kind: 'sport', value: 'tennis' }, { kind: 'latest' }] } }] }) as { sections: { source: ArticleSource }[] };
      t('a full Batch 1 configuration validates and round-trips', good.sections[0].source.filters?.publishedWithinDays === 30 && good.sections[0].source.sources?.length === 2);
    }

    console.log('\n— batching —');
    {
      const qs = [q({ sources: [{ kind: 'sport', value: `${P}-alpha/${P}-grp` }] }), q({ filters: { groups: [`${P}-alpha/${P}-grp`] } }), q({ sources: [{ kind: 'sport', value: `${P}-beta` }] })];
      const { whereForQuery } = await prepareQueries(qs);   // ONE group lookup for all three
      t('three queries prepared from a single group lookup', qs.every((x) => !!whereForQuery(x)));
      const budgets = new Map(qs.map((x) => [queryKey(x), 50]));
      const { candidates } = await loadQueries(qs, budgets);
      t('each query gets its own candidate list', candidates.size === 3);
    }
  } finally {
    await prisma.article.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.eventEdition.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.sportEvent.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.discipline.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.sport.deleteMany({ where: { id: { startsWith: P } } });
    const left = await prisma.article.count({ where: { id: { startsWith: P } } }) + await prisma.sport.count({ where: { id: { startsWith: P } } });
    console.log(`\nfixtures removed; residue=${left}`);
  }
  console.log(fail ? `\n${fail} CHECK(S) FAILED` : '\nAll Batch 1 checks passed');
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error('ERROR', e instanceof Error ? e.stack : e); process.exit(2); });
