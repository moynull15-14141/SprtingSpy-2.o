/**
 * Content Query resolver checks (SS-DEV-02B Batch 0).
 *
 *   npm run test:content-query
 *
 * Pure-logic checks need no database. The clause-parity and resolved-homepage
 * checks use the configured database READ-ONLY and are skipped when none is
 * reachable. Never point this at production: use .env.local-dev.
 */
import { sourceKey, sourceBudgets, createDedupeScope, resolveSelection, prepareSources } from '../services/public/contentQuery';
import type { ArticleSource, AutoSource, HomeSection } from '../../src/lib/siteExperience/types';

let fail = 0;
const t = (name: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  ' + extra : '')); if (!ok) fail++; };
const eq = (name: string, a: unknown, b: unknown) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  t(name, ok);
  if (!ok) console.log('   got:      ' + JSON.stringify(a) + '\n   expected: ' + JSON.stringify(b));
};
type A = { id: string };

/** The resolver exactly as it was before the Batch 0 extraction, for differential testing. */
function legacyResolve(source: ArticleSource, count: number, manual: Map<string, A>, automatic: Map<string, A[]>, shown: Set<string>): A[] {
  const key = (s: AutoSource) => JSON.stringify(s);
  const picked = source.mode === 'auto' ? [] : source.articleIds.map((id) => manual.get(id)).filter((a): a is A => !!a && !shown.has(a.id));
  let fill: A[] = [];
  if (source.mode !== 'manual' && picked.length < count) {
    const exclude = [...shown, ...picked.map((a) => a.id)];
    fill = (automatic.get(key(source.auto)) ?? []).filter((a) => !exclude.includes(a.id)).slice(0, count - picked.length);
  } else if (source.mode === 'manual' && picked.length < source.articleIds.length) {
    const exclude = [...shown, ...picked.map((a) => a.id)];
    fill = (automatic.get(key(source.auto)) ?? []).filter((a) => !exclude.includes(a.id)).slice(0, Math.max(0, Math.min(count, source.articleIds.length) - picked.length));
  }
  const articles = [...picked, ...fill].slice(0, count);
  articles.forEach((a) => shown.add(a.id));
  return articles;
}

function pureChecks() {
  console.log('\n— canonical source keys —');
  t('identical sources share a key', sourceKey({ kind: 'sport', value: 'tennis' }) === sourceKey({ kind: 'sport', value: 'tennis' }));
  t('property order does not change the key', sourceKey({ kind: 'event', value: 'golf/the-masters' }) === sourceKey(JSON.parse('{"value":"golf/the-masters","kind":"event"}') as AutoSource));
  t('JSON.stringify lacked that property (why this exists)', JSON.stringify({ kind: 'event', value: 'x' }) !== JSON.stringify({ value: 'x', kind: 'event' }));
  t('every source shape has a distinct key', new Set([
    sourceKey({ kind: 'latest' }), sourceKey({ kind: 'sport', value: 'tennis' }), sourceKey({ kind: 'sport', value: 'tennis/grand-slam' }),
    sourceKey({ kind: 'event', value: 'tennis/wimbledon' }), sourceKey({ kind: 'type', value: 'preview' }),
  ]).size === 5);
  t('undefined fields are ignored', sourceKey({ kind: 'latest' }) === sourceKey({ kind: 'latest', value: undefined } as AutoSource));

  console.log('\n— per-source budgets —');
  const demands = [{ key: 'A', count: 3 }, { key: 'B', count: 4 }, { key: 'A', count: 5 }, { key: 'C', count: 2 }];
  const legacyTake = Math.max(1, demands.reduce((n, d) => n + d.count, 0));
  const budgets = sourceBudgets(demands, 0);
  t('no budget exceeds the previous shared take', [...budgets.values()].every((v) => v <= legacyTake), `legacy=${legacyTake} now=${JSON.stringify([...budgets])}`);
  t('a source covers every section up to its last consumer', budgets.get('A') === 12 && budgets.get('B') === 7);
  t('a trailing source still gets the full prefix', budgets.get('C') === legacyTake);
  t('at least one row is always requested', sourceBudgets([{ key: 'A', count: 0 }]).get('A') === 1);
  t('headroom is additive (future offsets/exclusions)', sourceBudgets(demands, 5).get('A') === 17);

  console.log('\n— selection: differential against the pre-extraction resolver —');
  let seed = 12345;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const keys: AutoSource[] = [{ kind: 'latest' }, { kind: 'sport', value: 'tennis' }, { kind: 'type', value: 'preview' }];
  let runs = 0, mismatches = 0;
  for (let run = 0; run < 3000; run++) {
    const pool: A[] = Array.from({ length: 12 }, (_, i) => ({ id: `a${i}` }));
    const automatic = new Map(keys.map((k) => [sourceKey(k), pool.filter(() => rnd(10) > 2)]));
    const legacyAutomatic = new Map(keys.map((k) => [JSON.stringify(k), automatic.get(sourceKey(k))!]));
    const manual = new Map(pool.filter(() => rnd(10) > 3).map((a) => [a.id, a]));
    const sections = Array.from({ length: 1 + rnd(4) }, () => ({
      source: {
        mode: (['auto', 'manual', 'mixed'] as const)[rnd(3)],
        auto: keys[rnd(keys.length)],
        articleIds: Array.from({ length: 1 + rnd(4) }, () => `a${rnd(12)}`).filter((v, i, arr) => arr.indexOf(v) === i),
      } as ArticleSource,
      count: 1 + rnd(5),
    }));
    const shown = new Set<string>(); const scope = createDedupeScope();
    const legacyOut: string[][] = []; const out: string[][] = [];
    for (const s of sections) {
      legacyOut.push(legacyResolve(s.source, s.count, manual, legacyAutomatic, shown).map((a) => a.id));
      out.push(resolveSelection({ source: s.source, count: s.count, manual: manual as never, automatic: (automatic.get(sourceKey(s.source.auto)) ?? []) as never, scope }).articles.map((a) => a.id));
    }
    runs++;
    if (JSON.stringify(legacyOut) !== JSON.stringify(out) || JSON.stringify([...shown].sort()) !== JSON.stringify([...scope.ids].sort())) {
      mismatches++;
      if (mismatches === 1) console.log('   first mismatch: ' + JSON.stringify({ sections, legacyOut, out }));
    }
  }
  t(`${runs} randomized scenarios resolve identically`, mismatches === 0, `mismatches=${mismatches}`);

  console.log('\n— legacy manual backfill (preserved until the policy batch) —');
  {
    const scope = createDedupeScope();
    const r = resolveSelection({ source: { mode: 'manual', auto: { kind: 'latest' }, articleIds: ['gone1', 'gone2'] }, count: 4, manual: new Map() as never, automatic: [{ id: 'x1' }, { id: 'x2' }, { id: 'x3' }] as never, scope });
    t('a manual slot whose article went away backfills', r.articles.length === 2 && r.backfilled === 2);
  }
  {
    const scope = createDedupeScope();
    const r = resolveSelection({ source: { mode: 'manual', auto: { kind: 'latest' }, articleIds: ['k1'] }, count: 3, manual: new Map([['k1', { id: 'k1' }]]) as never, automatic: [{ id: 'x1' }] as never, scope });
    t('an intact manual selection is not padded up to count', r.articles.length === 1 && r.backfilled === 0);
  }
  {
    const scope = createDedupeScope();
    resolveSelection({ source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 2, manual: new Map() as never, automatic: [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }] as never, scope });
    const second = resolveSelection({ source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, count: 2, manual: new Map() as never, automatic: [{ id: 'd1' }, { id: 'd2' }, { id: 'd3' }] as never, scope });
    t('page-wide dedup: a later section skips what is already shown', JSON.stringify(second.articles.map((a) => a.id)) === JSON.stringify(['d3']));
  }
}

async function dbChecks() {
  const content = await import('../services/public/content');
  const prisma = await content._db();
  await prisma.$queryRaw`SELECT 1`;

  console.log('\n— source clause parity with disciplineArticleScope —');
  const empty: AutoSource = { kind: 'sport', value: 'tennis/no-such-group' };
  const { whereFor } = await prepareSources([empty]);
  eq('group with no events builds the same clause', whereFor(empty), await content._disciplineArticleScope('tennis', 'no-such-group'));
  const others: AutoSource[] = [{ kind: 'latest' }, { kind: 'sport', value: 'tennis' }, { kind: 'event', value: 'tennis/wimbledon' }, { kind: 'type', value: 'preview' }];
  const { whereFor: w } = await prepareSources(others);
  eq('latest', w(others[0]), {});
  eq('sport', w(others[1]), { sportSlug: 'tennis' });
  eq('event', w(others[2]), { sportSlug: 'tennis', eventSlug: 'wimbledon' });
  eq('type', w(others[3]), { articleType: 'preview' });

  const groups = await prisma.sportEvent.findMany({ where: { disciplineSlug: { not: null } }, select: { sportSlug: true, disciplineSlug: true }, distinct: ['sportSlug', 'disciplineSlug'] });
  if (!groups.length) console.log('SKIP  non-empty group scopes: this database has no events with a group');
  else {
    const sources = groups.map((g) => ({ kind: 'sport', value: `${g.sportSlug}/${g.disciplineSlug}` }) as AutoSource);
    const publicWhere = await content._publishedArticleWhere();
    const { whereFor: wg } = await prepareSources(sources);     // ONE batched lookup
    let bad = 0;
    for (const s of sources) {
      const [now, legacy] = await Promise.all([
        prisma.article.findMany({ where: { AND: [publicWhere, wg(s)] }, select: { id: true }, orderBy: { id: 'asc' } }),
        (async () => { const [sp, g] = s.kind === 'sport' ? s.value.split('/') : ['', '']; return prisma.article.findMany({ where: { AND: [publicWhere, await content._disciplineArticleScope(sp, g)] }, select: { id: true }, orderBy: { id: 'asc' } }); })(),
      ]);
      if (now.map((r) => r.id).join(',') !== legacy.map((r) => r.id).join(',')) bad++;
    }
    t(`${sources.length} non-empty group scope(s) match disciplineArticleScope (1 batched lookup vs ${sources.length})`, bad === 0, `differing=${bad}`);
  }

  console.log('\n— resolved homepage sections for the stored configuration —');
  const { getSiteLayout, getHomepageSections } = await import('../services/public/siteLayout');
  const layout = await getSiteLayout({ preview: false });
  const sections = layout.docs.homepage.sections.filter((s) => s.enabled);
  const resolved = await getHomepageSections(layout.docs, layout);
  const byId = new Map(resolved.map((r) => [r.id, r]));
  const articleSections = sections.filter((s): s is Extract<HomeSection, { type: 'featured' | 'articles' }> => 'source' in s);
  t('every non-article section still resolves', sections.filter((s) => !('source' in s)).every((s) => byId.has(s.id)));
  t('article sections resolve to public articles only', articleSections.every((s) => {
    const r = byId.get(s.id);
    return !r || !('articles' in r) || r.articles.every((a) => !!a && !!a.url);
  }), `${articleSections.length} article section(s)`);
  console.log(`   configuration: ${sections.length} enabled section(s) — ${[...new Set(sections.map((s) => s.type))].join(', ')}`);
}

async function main() {
  pureChecks();
  try { await dbChecks(); }
  catch (e) { console.log(`\nSKIP  database checks: ${e instanceof Error ? e.message.split('\n')[0] : e}`); }
  console.log(fail ? `\n${fail} CHECK(S) FAILED` : '\nAll content query checks passed');
  process.exit(fail ? 1 : 0);
}
main();
