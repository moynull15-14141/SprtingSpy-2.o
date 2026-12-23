/**
 * Content Query policy checks (SS-DEV-02E, Batch 3).
 *
 *   npm run test:content-query-policies
 *
 * Creates a small fixture set in the CONFIGURED database and removes it again
 * in `finally`. Never point this at production: use .env.local-dev.
 */
import { queryOf, queryKey, loadQueries, createDedupeScope, resolveSelection } from '../services/public/contentQuery';
import { _db as db, _publishedArticleWhere as publishedArticleWhere, _summarySelect as summarySelect, _summarize as summarize } from '../services/public/content';
import { validateHomepage } from '../../src/lib/siteExperience/validate';
import type { ArticleSource } from '../../src/lib/siteExperience/types';
import type { ArticleSummary } from '../services/public/content';

let fail = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) fail++; };
const seq = (n: string, got: string[], want: string[]) => t(n, JSON.stringify(got) === JSON.stringify(want), `got=[${got}] want=[${want}]`);
const P = 'ssdev02e';
const short = (a: { id: string }) => a.id.slice(P.length + 1);

async function main() {
  const prisma = await db();
  const author = await prisma.author.findFirst({ select: { id: true } });
  const types = await prisma.articleType.findMany({ select: { name: true }, orderBy: { name: 'asc' }, take: 2 });
  if (!author || types.length < 2) throw new Error('local database needs an author and two article types');
  const [TYPE_A, TYPE_B] = types.map((x) => x.name);
  const base = { excerpt: 'x', content: 'x', featuredImage: '/x.png', readingTimeMinutes: 1, seo: {}, authorId: author.id };

  try {
    await prisma.sport.createMany({ data: [
      { id: `${P}-sp1`, slug: `${P}-alpha`, name: 'Alpha', tagline: 't', description: 'd', order: 920, isVisible: true, seo: {} },
      { id: `${P}-sp2`, slug: `${P}-hidden`, name: 'Hid', tagline: 't', description: 'd', order: 921, isVisible: false, seo: {} },
    ] });
    const day = (n: number) => new Date(Date.UTC(2026, 1, 1 + n, 12));
    await prisma.article.createMany({ data: [
      { ...base, id: `${P}-p1`, slug: `${P}-p1`, title: 'P1', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(9) },
      { ...base, id: `${P}-p2`, slug: `${P}-p2`, title: 'P2', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(8) },
      { ...base, id: `${P}-p3`, slug: `${P}-p3`, title: 'P3', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(7) },
      { ...base, id: `${P}-p4`, slug: `${P}-p4`, title: 'P4', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(6) },
      { ...base, id: `${P}-p5`, slug: `${P}-p5`, title: 'P5', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(5) },
      // other type: outside a TYPE_A-filtered query, used for strict filtering
      { ...base, id: `${P}-o1`, slug: `${P}-o1`, title: 'O1', sportSlug: `${P}-alpha`, articleType: TYPE_B, status: 'published', publishedAt: day(4) },
      // never public
      { ...base, id: `${P}-d1`, slug: `${P}-d1`, title: 'D1', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'draft', publishedAt: day(3) },
      { ...base, id: `${P}-h1`, slug: `${P}-h1`, title: 'H1', sportSlug: `${P}-hidden`, articleType: TYPE_A, status: 'published', publishedAt: day(2) },
    ] });

    const src = (s: Partial<ArticleSource>): ArticleSource =>
      ({ mode: 'auto', auto: { kind: 'sport', value: `${P}-alpha` }, articleIds: [], ...s } as ArticleSource);

    const load = async (s: ArticleSource, budget = 50) => {
      const q = queryOf(s);
      const strictManual = s.manualFiltering === 'strict' && s.mode !== 'auto' ? new Map([[queryKey(q), s.articleIds]]) : new Map<string, string[]>();
      const r = await loadQueries([q], new Map([[queryKey(q), budget]]), new Set(), strictManual);
      return { pool: r.candidates.get(queryKey(q)) ?? [], strictAllowed: r.strictAllowed.get(queryKey(q)) };
    };
    const manualMap = async (ids: string[]): Promise<Map<string, ArticleSummary>> => {
      const rows = await prisma.article.findMany({ where: await publishedArticleWhere({ id: { in: ids } }), select: summarySelect });
      return new Map((await summarize(rows)).map((a) => [a.id, a])) as never;
    };
    const resolve = async (s: ArticleSource, count: number, scope = createDedupeScope()) => {
      const { pool, strictAllowed } = await load(s);
      const manual = await manualMap(s.articleIds);
      return resolveSelection({ source: s, count, manual, automatic: pool, scope, ...(strictAllowed ? { strictAllowed } : {}) });
    };

    console.log('\n— baseline (no policies set): unchanged behaviour —');
    seq('auto section', (await resolve(src({}), 3)).articles.map(short), ['p1', 'p2', 'p3']);
    {
      const scope = createDedupeScope();
      await resolve(src({}), 3, scope);
      seq('page-wide dedup still on by default', (await resolve(src({}), 2, scope)).articles.map(short), ['p4', 'p5']);
    }

    console.log('\n— deduplication policies: read / contribute matrix —');
    {
      const scope = createDedupeScope();
      await resolve(src({}), 2, scope);                                    // page: shows p1,p2 and contributes
      const sec = await resolve(src({ dedupe: 'section' }), 2, scope);
      seq('section does NOT read the page set (repeats p1,p2)', sec.articles.map(short), ['p1', 'p2']);
      t('section DOES contribute (set still holds p1,p2)', scope.ids.has(`${P}-p1`) && scope.ids.has(`${P}-p2`));
      const after = await resolve(src({}), 2, scope);
      seq('a later page section skips what section contributed', after.articles.map(short), ['p3', 'p4']);
    }
    {
      const scope = createDedupeScope();
      await resolve(src({}), 2, scope);
      const none = await resolve(src({ dedupe: 'none' }), 2, scope);
      seq('none does NOT read the page set', none.articles.map(short), ['p1', 'p2']);
      t('none does NOT contribute (set unchanged at 2)', scope.ids.size === 2);
      seq('a later page section is unaffected by none', (await resolve(src({}), 2, scope)).articles.map(short), ['p3', 'p4']);
    }
    {
      const s = src({ mode: 'mixed', articleIds: [`${P}-p3`], dedupe: 'none' });
      const r = await resolve(s, 3);
      t('a manual pick is never also used as automatic fill, even with none', new Set(r.articles.map((a) => a.id)).size === r.articles.length, `[${r.articles.map(short)}]`);
      seq('pick first, then fill skipping it', r.articles.map(short), ['p3', 'p1', 'p2']);
    }

    console.log('\n— manual selections: missing, unavailable, excluded —');
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-d1`, `${P}-h1`] }), 3);
      t('draft and hidden-sport picks are unavailable', r.diagnostics.unavailable === 2, JSON.stringify(r.diagnostics));
      seq('backfill replaces them (default)', r.articles.map(short), ['p1', 'p2', 'p3']);
      t('replacement is counted as replacement, not intentional fill', r.diagnostics.replacementBackfill === 2 && r.diagnostics.automaticFill === 0);
    }
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-p2`], exclude: { articleIds: [`${P}-p2`] } }), 2);
      t('an excluded pick is counted as excluded, not unavailable', r.diagnostics.excluded === 1 && r.diagnostics.unavailable === 0);
      t('exclusion still applies under every policy', !r.articles.some((a) => a.id === `${P}-p2`));
    }
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-nope`] }), 2);
      t('a pick that does not exist is unavailable', r.diagnostics.unavailable === 1);
    }

    console.log('\n— strict versus independent manual filtering —');
    {
      const ids = [`${P}-p1`, `${P}-o1`];                                   // o1 is TYPE_B
      const indep = await resolve(src({ mode: 'manual', articleIds: ids, filters: { articleTypes: [TYPE_A] } }), 2);
      seq('independent (default): a pick outside the filter is kept', indep.articles.map(short), ['p1', 'o1']);
      t('independent records no filter rejection', indep.diagnostics.filterRejected === 0);
      const strict = await resolve(src({ mode: 'manual', articleIds: ids, filters: { articleTypes: [TYPE_A] }, manualFiltering: 'strict' }), 2);
      t('strict rejects the pick outside the filter', strict.diagnostics.filterRejected === 1, JSON.stringify(strict.diagnostics));
      t('strict replaces it under backfill', strict.articles.length === 2 && !strict.articles.some((a) => a.id === `${P}-o1`), `[${strict.articles.map(short)}]`);
      const strictGap = await resolve(src({ mode: 'manual', articleIds: ids, filters: { articleTypes: [TYPE_A] }, manualFiltering: 'strict', fallback: 'leave_gap' }), 2);
      seq('strict + leave_gap keeps only the valid pick', strictGap.articles.map(short), ['p1']);
      const strictSrc = await resolve(src({ mode: 'manual', articleIds: ids, sources: [{ kind: 'type', value: TYPE_B }], manualFiltering: 'strict', fallback: 'leave_gap' }), 2);
      seq('strict applies the SOURCE too, not only filters', strictSrc.articles.map(short), ['o1']);
      const stillExcluded = await resolve(src({ mode: 'manual', articleIds: ids, manualFiltering: 'strict', exclude: { articleIds: [`${P}-p1`] }, fallback: 'leave_gap' }), 2);
      t('exclusions remain mandatory in strict mode', !stillExcluded.articles.some((a) => a.id === `${P}-p1`));
    }

    console.log('\n— mixed-mode filling versus replacement backfill —');
    {
      const r = await resolve(src({ mode: 'mixed', articleIds: [`${P}-p3`], fallback: 'leave_gap' }), 3);
      seq('leave_gap does NOT suppress intentional mixed filling', r.articles.map(short), ['p3', 'p1', 'p2']);
      t('mixed fill is counted as automaticFill', r.diagnostics.automaticFill === 2 && r.diagnostics.replacementBackfill === 0);
    }
    {
      const r = await resolve(src({ mode: 'mixed', articleIds: [`${P}-d1`], fallback: 'leave_gap' }), 3);
      t('an unavailable pick in mixed mode is still reported', r.diagnostics.unavailable === 1);
      t('mixed still fills to count (by design, not replacement)', r.articles.length === 3 && r.diagnostics.automaticFill === 3);
    }
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-d1`], fallback: 'leave_gap' }), 4);
      seq('manual + leave_gap: no replacement', r.articles.map(short), ['p1']);
      t('leave_gap records the gap without filling it', r.diagnostics.replacementBackfill === 0 && r.diagnostics.unavailable === 1);
    }
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-p2`, `${P}-p3`] }), 2);
      t('replacement never exceeds the section count', r.articles.length === 2);
    }

    console.log('\n— underfilled and empty sections, and precedence —');
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-d1`], fallback: 'hide_section' }), 2);
      t('hide_section suppresses an underfilled section', r.hidden && r.articles.length === 0);
      t('its outcome is hidden/underfilled', r.diagnostics.outcome.state === 'hidden' && r.diagnostics.finalCount === 0);
    }
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-p2`], fallback: 'hide_section' }), 2);
      t('a fully filled section is not hidden', !r.hidden && r.articles.length === 2 && r.diagnostics.outcome.state === 'rendered');
    }
    {
      const r = await resolve(src({ filters: { sports: [`${P}-nothing-here`] } }), 3);
      t('a section with no candidates reports empty', r.articles.length === 0 && r.diagnostics.outcome.state === 'empty');
    }
    {
      const hidden = await resolve(src({ mode: 'manual', articleIds: [`${P}-d1`], fallback: 'hide_section', emptyState: { kind: 'message', text: 'Nothing yet' } }), 2);
      t('hide_section outranks an empty-state message', hidden.hidden && hidden.diagnostics.outcome.state === 'hidden');
    }
    {
      const scope = createDedupeScope();
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-d1`], fallback: 'hide_section' }), 2, scope);
      t('a hidden section contributes nothing to the page set', r.hidden && scope.ids.size === 0);
    }

    console.log('\n— diagnostics completeness —');
    {
      const scope = createDedupeScope();
      await resolve(src({}), 1, scope);                                     // claims p1
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-p1`, `${P}-p2`, `${P}-d1`, `${P}-o1`], filters: { articleTypes: [TYPE_A] }, manualFiltering: 'strict', exclude: { articleIds: [`${P}-p2`] } }), 4, scope);
      const d = r.diagnostics;
      t('every drop reason is attributed exactly once', d.deduplicated === 1 && d.excluded === 1 && d.unavailable === 1 && d.filterRejected === 1, JSON.stringify(d));
      t('requested, selected and final counts are coherent', d.requestedCount === 4 && d.selectedManual === 0 && d.finalCount === r.articles.length, JSON.stringify(d));
      t('all ten diagnostic fields are present', ['requestedCount', 'selectedManual', 'unavailable', 'excluded', 'filterRejected', 'deduplicated', 'automaticFill', 'replacementBackfill', 'finalCount', 'outcome'].every((k) => k in d));
      t('diagnostics carry counts only, no article data', Object.values(d).every((v) => typeof v === 'number' || (typeof v === 'object' && v !== null && 'state' in v)));
    }

    console.log('\n— policies x sorting, offsets, dedup —');
    seq('policies do not disturb sorting', (await resolve(src({ sort: 'oldest', dedupe: 'none' }), 3)).articles.map(short), ['o1', 'p5', 'p4']);
    seq('offset still applies under section policy', (await resolve(src({ offset: 2, dedupe: 'section' }), 2)).articles.map(short), ['p3', 'p4']);
    {
      const scope = createDedupeScope();
      await resolve(src({}), 2, scope);
      seq('offset + page dedup together do not double-skip', (await resolve(src({ offset: 2 }), 2, scope)).articles.map(short), ['p3', 'p4']);
    }
    t('policies do not change the query key', queryKey(queryOf(src({ dedupe: 'none', fallback: 'hide_section', emptyState: { kind: 'hide' } }))) === queryKey(queryOf(src({}))));

    console.log('\n— public eligibility —');
    for (const policy of ['page', 'section', 'none'] as const) {
      const r = await resolve(src({ dedupe: policy }), 20);
      t(`dedupe:${policy} never returns a draft or hidden-sport article`, !r.articles.some((a) => a.id === `${P}-d1` || a.id === `${P}-h1`));
    }
    {
      const r = await resolve(src({ mode: 'manual', articleIds: [`${P}-d1`, `${P}-h1`], fallback: 'leave_gap', manualFiltering: 'strict' }), 3);
      t('strict + leave_gap cannot smuggle non-public picks through', r.articles.length === 0);
    }

    console.log('\n— validation and legacy compatibility —');
    {
      const section = { id: 'latest', enabled: true, type: 'articles', eyebrow: 'E', title: 'T', layout: 'grid', source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 4, moreLink: null };
      const legacy = validateHomepage({ sections: [section] }) as { sections: { source: ArticleSource }[] };
      const ls = legacy.sections[0].source;
      t('a legacy source gains no policy field', !('dedupe' in ls) && !('fallback' in ls) && !('emptyState' in ls) && !('manualFiltering' in ls));
      const bad = (patch: Record<string, unknown>) => { try { validateHomepage({ sections: [{ ...section, source: { ...section.source, ...patch } }] }); return ''; } catch (e) { return e instanceof Error ? e.message : String(e); } };
      t('unknown dedupe rejected', bad({ dedupe: 'global' }).includes('dedupe'));
      t('unknown fallback rejected', bad({ fallback: 'retry' }).includes('fallback'));
      t('emptyState requires a kind', bad({ emptyState: {} }).includes('kind'));
      t('emptyState message requires text', bad({ emptyState: { kind: 'message' } }).includes('text'));
      t('emptyState message text is bounded and plain', bad({ emptyState: { kind: 'message', text: '<b>x</b>' } }).includes('plain text'));
      t('emptyState hide takes no text', bad({ emptyState: { kind: 'hide', text: 'x' } }).includes('unknown field'));
      t('strict manual filtering rejected in auto mode', bad({ manualFiltering: 'strict' }).includes('strict filtering needs chosen articles'));
      t('strict accepted in manual mode', bad({ mode: 'manual', articleIds: ['abc'], manualFiltering: 'strict' }) === '');
      t('valid policies accepted', bad({ dedupe: 'section', fallback: 'leave_gap', emptyState: { kind: 'message', text: 'Nothing yet' } }) === '');
      t('still no competing selection or limit field', bad({ include: ['a'] }).includes('unknown field') && bad({ limit: 2 }).includes('unknown field'));
    }
  } finally {
    await prisma.article.deleteMany({ where: { id: { startsWith: P } } });
    await prisma.sport.deleteMany({ where: { id: { startsWith: P } } });
    const left = await prisma.article.count({ where: { id: { startsWith: P } } }) + await prisma.sport.count({ where: { id: { startsWith: P } } });
    console.log(`\nfixtures removed; residue=${left}`);
  }
  console.log(fail ? `\n${fail} CHECK(S) FAILED` : '\nAll Batch 3 checks passed');
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error('ERROR', e instanceof Error ? e.stack : e); process.exit(2); });
