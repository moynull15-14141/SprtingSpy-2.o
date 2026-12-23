/**
 * Content Query sorting and offset checks (SS-DEV-02D, Batch 2).
 *
 *   npm run test:content-query-sorting
 *
 * Creates a small fixture set in the CONFIGURED database and removes it again
 * in `finally`. Never point this at production: use .env.local-dev.
 */
import { queryOf, queryKey, loadQueries, sourceBudgets, createDedupeScope, resolveSelection, orderFor } from '../services/public/contentQuery';
import { _db as db, _publishedArticleWhere as publishedArticleWhere } from '../services/public/content';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import type { ArticleSource } from '../../src/lib/siteExperience/types';

let fail = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) fail++; };
const P = 'ssdev02d';
const src = (s: Partial<ArticleSource>): ArticleSource => ({ mode: 'auto', auto: { kind: 'sport', value: `${P}-alpha` }, articleIds: [], ...s } as ArticleSource);

async function main() {
  const prisma = await db();
  const author = await prisma.author.findFirst({ select: { id: true } });
  if (!author) throw new Error('no author in local database');
  const type = (await prisma.articleType.findFirst({ select: { name: true } }))?.name;
  if (!type) throw new Error('no article type in local database');
  const base = { excerpt: 'x', content: 'x', featuredImage: '/x.png', readingTimeMinutes: 1, seo: {}, status: 'published' as const, articleType: type, authorId: author.id };

  try {
    await prisma.sport.createMany({ data: [{ id: `${P}-sp1`, slug: `${P}-alpha`, name: 'Alpha', tagline: 't', description: 'd', order: 910, isVisible: true, seo: {} }] });
    const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 12));
    // b1..b6 ordered by publishedAt; t1/t2 share a publication instant (tie-break);
    // titles deliberately inverse to publication order.
    await prisma.article.createMany({ data: [
      { ...base, id: `${P}-b1`, slug: `${P}-b1`, title: 'Foxtrot', sportSlug: `${P}-alpha`, publishedAt: day(1), updatedAt: day(6) },
      { ...base, id: `${P}-b2`, slug: `${P}-b2`, title: 'Echo', sportSlug: `${P}-alpha`, publishedAt: day(2), updatedAt: day(5) },
      { ...base, id: `${P}-b3`, slug: `${P}-b3`, title: 'Delta', sportSlug: `${P}-alpha`, publishedAt: day(3), updatedAt: day(4) },
      { ...base, id: `${P}-b4`, slug: `${P}-b4`, title: 'Charlie', sportSlug: `${P}-alpha`, publishedAt: day(4), updatedAt: day(3) },
      { ...base, id: `${P}-b5`, slug: `${P}-b5`, title: 'Bravo', sportSlug: `${P}-alpha`, publishedAt: day(5), updatedAt: day(2) },
      { ...base, id: `${P}-b6`, slug: `${P}-b6`, title: 'Alpha', sportSlug: `${P}-alpha`, publishedAt: day(6), updatedAt: day(1) },
      { ...base, id: `${P}-t1`, slug: `${P}-t1`, title: 'Tie One', sportSlug: `${P}-alpha`, publishedAt: day(9), updatedAt: day(9) },
      { ...base, id: `${P}-t2`, slug: `${P}-t2`, title: 'Tie Two', sportSlug: `${P}-alpha`, publishedAt: day(9), updatedAt: day(9) },
    ] });

    const run = async (s: ArticleSource, budget = 50) => {
      const q = queryOf(s);
      const { candidates } = await loadQueries([q], new Map([[queryKey(q), budget]]));
      return (candidates.get(queryKey(q)) ?? []).map((a) => a.id.slice(P.length + 1));
    };
    const seq = (name: string, got: string[], want: string[]) => t(name, JSON.stringify(got) === JSON.stringify(want), `got=[${got}] want=[${want}]`);

    console.log('\n— sorting modes —');
    seq('newest (default, no sort field)', await run(src({})), ['t1', 't2', 'b6', 'b5', 'b4', 'b3', 'b2', 'b1']);
    seq('newest (explicit)', await run(src({ sort: 'newest' })), ['t1', 't2', 'b6', 'b5', 'b4', 'b3', 'b2', 'b1']);
    seq('oldest', await run(src({ sort: 'oldest' })), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 't1', 't2']);
    seq('recently_updated', await run(src({ sort: 'recently_updated' })), ['t1', 't2', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6']);
    seq('title_az', await run(src({ sort: 'title_az' })), ['b6', 'b5', 'b4', 'b3', 'b2', 'b1', 't1', 't2']);
    seq('manual sort leaves the automatic order at newest', await run(src({ mode: 'mixed', articleIds: [`${P}-b1`], sort: 'manual' })), ['t1', 't2', 'b6', 'b5', 'b4', 'b3', 'b2', 'b1']);

    console.log('\n— deterministic tie-breaking —');
    t('every sort ends with id asc', ['newest', 'oldest', 'recently_updated', 'title_az', 'manual', undefined].every((srt) => {
      const o = orderFor(srt as never); return JSON.stringify(o[o.length - 1]) === JSON.stringify({ id: 'asc' });
    }));
    {
      const a = await run(src({}));
      const b = await run(src({}));
      t('equal publication instants keep a repeatable order', JSON.stringify(a) === JSON.stringify(b) && a.indexOf('t1') < a.indexOf('t2'), `t1@${a.indexOf('t1')} t2@${a.indexOf('t2')}`);
    }
    {
      const a = await run(src({ sort: 'recently_updated' }));
      t('tie on updatedAt also breaks by id', a.indexOf('t1') < a.indexOf('t2'));
    }

    console.log('\n— offset semantics —');
    const pick = async (s: ArticleSource, count: number) => {
      const q = queryOf(s);
      const { candidates } = await loadQueries([q], new Map([[queryKey(q), 50]]));
      return resolveSelection({ source: s, count, manual: new Map() as never, automatic: candidates.get(queryKey(q)) ?? [], scope: createDedupeScope() }).articles.map((a) => a.id.slice(P.length + 1));
    };
    seq('offset 0 (default)', await pick(src({}), 3), ['t1', 't2', 'b6']);
    seq('offset 3 skips this query\u2019s own first three', await pick(src({ offset: 3 }), 3), ['b5', 'b4', 'b3']);
    seq('offset beyond the result is empty, not an error', await pick(src({ offset: 50 }), 3), []);
    seq('offset with a sort applies after ordering', await pick(src({ sort: 'oldest', offset: 2 }), 2), ['b3', 'b4']);

    console.log('\n— offset x deduplication: no double skip, no duplicates, no starvation —');
    {
      const scope = createDedupeScope();
      const q = queryOf(src({}));
      const { candidates } = await loadQueries([q], new Map([[queryKey(q), 50]]));
      const pool = candidates.get(queryKey(q)) ?? [];
      const lead = resolveSelection({ source: src({}), count: 3, manual: new Map() as never, automatic: pool, scope }).articles.map((a) => a.id.slice(P.length + 1));
      const next = resolveSelection({ source: src({ offset: 3 }), count: 3, manual: new Map() as never, automatic: pool, scope }).articles.map((a) => a.id.slice(P.length + 1));
      seq('lead section', lead, ['t1', 't2', 'b6']);
      seq('offset 3 continues exactly where the lead stopped', next, ['b5', 'b4', 'b3']);
      t('no article appears twice across the two sections', new Set([...lead, ...next]).size === lead.length + next.length);
    }
    {
      // Same query, no offset: deduplication alone must continue the sequence.
      const scope = createDedupeScope();
      const q = queryOf(src({}));
      const { candidates } = await loadQueries([q], new Map([[queryKey(q), 50]]));
      const pool = candidates.get(queryKey(q)) ?? [];
      resolveSelection({ source: src({}), count: 3, manual: new Map() as never, automatic: pool, scope });
      const second = resolveSelection({ source: src({}), count: 3, manual: new Map() as never, automatic: pool, scope }).articles.map((a) => a.id.slice(P.length + 1));
      seq('deduplication alone advances without an offset', second, ['b5', 'b4', 'b3']);
    }
    {
      // Offset AND an earlier section: the offset is honoured, dedup removes the rest.
      const scope = createDedupeScope();
      const q = queryOf(src({}));
      const { candidates } = await loadQueries([q], new Map([[queryKey(q), 50]]));
      const pool = candidates.get(queryKey(q)) ?? [];
      resolveSelection({ source: src({}), count: 5, manual: new Map() as never, automatic: pool, scope });
      const after = resolveSelection({ source: src({ offset: 3 }), count: 3, manual: new Map() as never, automatic: pool, scope }).articles.map((a) => a.id.slice(P.length + 1));
      seq('offset window minus already-shown articles, still filled', after, ['b3', 'b2', 'b1']);
    }

    console.log('\n— filtering x offset —');
    seq('offset applies after filters', await pick(src({ filters: { articleTypes: [type] }, offset: 6 }), 3), ['b2', 'b1']);
    seq('offset applies after exclusions', await pick(src({ exclude: { articleIds: [`${P}-t1`, `${P}-t2`] }, offset: 2 }), 2), ['b4', 'b3']);

    console.log('\n— manual and mixed modes —');
    {
      const rows = await prisma.article.findMany({ where: await publishedArticleWhere({ id: { in: [`${P}-b1`, `${P}-b4`, `${P}-b6`] } }), select: { id: true, sportSlug: true, eventSlug: true, articleType: true } });
      const manual = new Map(rows.map((a) => [a.id, a as never]));
      const q = queryOf(src({}));
      const { candidates } = await loadQueries([q], new Map([[queryKey(q), 50]]));
      const pool = candidates.get(queryKey(q)) ?? [];
      const ids = [`${P}-b4`, `${P}-b1`, `${P}-b6`]; // deliberately NOT publication order
      const manualOut = resolveSelection({ source: src({ mode: 'manual', articleIds: ids, sort: 'manual' }), count: 5, manual, automatic: pool, scope: createDedupeScope() }).articles.map((a) => a.id.slice(P.length + 1));
      seq('manual picks keep their configured articleIds order', manualOut, ['b4', 'b1', 'b6']);
      const sortedOut = resolveSelection({ source: src({ mode: 'manual', articleIds: ids, sort: 'title_az' }), count: 5, manual, automatic: pool, scope: createDedupeScope() }).articles.map((a) => a.id.slice(P.length + 1));
      seq('a sort does not reorder manual picks either', sortedOut, ['b4', 'b1', 'b6']);
      const mixed = resolveSelection({ source: src({ mode: 'mixed', articleIds: [`${P}-b1`], offset: 1 }), count: 3, manual, automatic: pool, scope: createDedupeScope() }).articles.map((a) => a.id.slice(P.length + 1));
      seq('mixed: picks first, then the offset window backfills', mixed, ['b1', 't2', 'b6']);
    }

    console.log('\n— budgets —');
    {
      const k = queryKey(queryOf(src({})));
      t('offset is added on top of the prefix total', sourceBudgets([{ key: k, count: 4, offset: 20 }]).get(k) === 24);
      t('the deepest offset of several consumers wins', sourceBudgets([{ key: k, count: 3, offset: 0 }, { key: k, count: 3, offset: 10 }]).get(k) === 16);
      t('no offset behaves exactly as Batch 0', sourceBudgets([{ key: 'A', count: 3 }, { key: 'B', count: 4 }, { key: 'A', count: 5 }]).get('A') === 12);
      t('a budget covers its deepest window (offset 3 + count 3)', (sourceBudgets([{ key: k, count: 3, offset: 3 }]).get(k) ?? 0) >= 6);
    }
    {
      // Multi-section budgeting end to end: adjacent sections, same query, offsets.
      const s1 = src({}), s2 = src({ offset: 3 });
      const q = queryOf(s1);
      t('sections differing only by offset share ONE query', queryKey(queryOf(s1)) === queryKey(queryOf(s2)));
      const budgets = sourceBudgets([{ key: queryKey(q), count: 3, offset: 0 }, { key: queryKey(q), count: 3, offset: 3 }]);
      const { candidates } = await loadQueries([q], budgets);
      const pool = candidates.get(queryKey(q)) ?? [];
      t('the shared budget fetches enough for the deeper window', pool.length >= 6, `budget=${budgets.get(queryKey(q))} fetched=${pool.length}`);
      const scope = createDedupeScope();
      const a = resolveSelection({ source: s1, count: 3, manual: new Map() as never, automatic: pool, scope }).articles;
      const b = resolveSelection({ source: s2, count: 3, manual: new Map() as never, automatic: pool, scope }).articles;
      t('both sections are filled to their count (no starvation)', a.length === 3 && b.length === 3, `a=${a.length} b=${b.length}`);
    }
    {
      t('a different sort splits the query', queryKey(queryOf(src({ sort: 'oldest' }))) !== queryKey(queryOf(src({}))));
      t('manual sort does not split the query (same automatic order)', queryKey(queryOf(src({ mode: 'mixed', articleIds: ['x'], sort: 'manual' }))) === queryKey(queryOf(src({ mode: 'mixed', articleIds: ['x'] }))));
      t('an offset does not split the query', queryKey(queryOf(src({ offset: 9 }))) === queryKey(queryOf(src({}))));
    }

    console.log('\n— validation and legacy compatibility —');
    {
      const section = { id: 'latest', enabled: true, type: 'articles', eyebrow: 'E', title: 'T', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null };
      const legacy = validateHomepage({ sections: [section] }) as { sections: { source: ArticleSource }[] };
      t('a legacy source still validates with no sort or offset', !('sort' in legacy.sections[0].source) && !('offset' in legacy.sections[0].source));
      t('a legacy query is unchanged by Batch 2', queryKey(queryOf(legacy.sections[0].source)) === queryKey({ sources: [{ kind: 'latest' }] }));
      const bad = (patch: Record<string, unknown>) => { try { validateHomepage({ sections: [{ ...section, source: { ...section.source, ...patch } }] }); return ''; } catch (e) { return e instanceof Error ? e.message : String(e); } };
      t('offset -1 rejected', bad({ offset: -1 }).includes('offset'), bad({ offset: -1 }));
      t('offset 51 rejected', bad({ offset: 51 }).includes('offset'), bad({ offset: 51 }));
      t('offset 0 accepted', bad({ offset: 0 }) === '');
      t('offset 50 accepted', bad({ offset: 50 }) === '');
      t('fractional offset rejected', bad({ offset: 1.5 }).includes('offset'));
      t('unknown sort rejected', bad({ sort: 'popular' }).includes('sort'), bad({ sort: 'popular' }));
      t('manual sort rejected in auto mode', bad({ sort: 'manual' }).includes('manual order needs chosen articles'), bad({ sort: 'manual' }));
      t('manual sort accepted in mixed mode', bad({ mode: 'mixed', articleIds: ['abc'], sort: 'manual' }) === '', bad({ mode: 'mixed', articleIds: ['abc'], sort: 'manual' }));
      t('count ceiling unchanged (articles 1-12)', (() => { try { validateHomepage({ sections: [{ ...section, count: 13 }] }); return false; } catch { return true; } })());
      t('no competing limit field exists', (() => { try { validateHomepage({ sections: [{ ...section, source: { ...section.source, limit: 3 } }] }); return false; } catch (e) { return (e instanceof Error ? e.message : '').includes('unknown field'); } })());
    }
  } finally {
    await prisma.article.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.sport.deleteMany({ where: { id: { startsWith: P } } });
    const left = await prisma.article.count({ where: { id: { startsWith: P } } }) + await prisma.sport.count({ where: { id: { startsWith: P } } });
    console.log(`\nfixtures removed; residue=${left}`);
  }
  console.log(fail ? `\n${fail} CHECK(S) FAILED` : '\nAll Batch 2 checks passed');
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error('ERROR', e instanceof Error ? e.stack : e); process.exit(2); });
