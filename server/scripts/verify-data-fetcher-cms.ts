/**
 * CMS Data Fetcher interface and live preview checks (SS-DEV-02F, Batch 4).
 *
 *   npm run test:data-fetcher-cms
 *
 * Covers the server half of Batch 4 — configuration round-trip, the resolve
 * endpoint's authorization, and the preview's agreement with the shared
 * resolver. Creates a small fixture set in the CONFIGURED database and removes
 * it again in `finally`. Never point this at production: use .env.local-dev.
 */
import http from 'node:http';
import express from 'express';
import { validateHomepage, checkDocument } from '../../src/lib/siteExperience/validate';
import type { ArticleSource, HomepageConfig, HomeSection } from '../../src/lib/siteExperience/types';
import { previewHomepage } from '../siteExperiencePreview';
import { getHomepageSections, getSiteLayout } from '../services/public/siteLayout';
import { _db as db } from '../services/public/content';
import { siteExperienceRouter } from '../siteExperienceRoutes';
import type { AuthLookup, ResolvedIdentity } from '../auth';

let failures = 0;
const t = (n: string, ok: boolean, extra = '') => { console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (extra ? '  ' + extra : '')); if (!ok) failures++; };
/** Key-order-independent serialization: the validator rebuilds objects, so key order is not part of the contract. */
const canon = (v: unknown): string => {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  return `{${Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`).join(',')}}`;
};
const eq = (n: string, got: unknown, want: unknown) => t(n, canon(got) === canon(want), canon(got) === canon(want) ? '' : `got=${canon(got)} want=${canon(want)}`);
const P = 'ssdev02f';

/** The homepage document the editor would save, as a plain object. */
const section = (id: string, source: ArticleSource, count: number, enabled = true): HomeSection =>
  ({ id, type: 'articles', enabled, eyebrow: '', title: id, layout: 'grid', source, count, moreLink: null });

async function main() {
  const prisma = await db();
  const author = await prisma.author.findFirst({ select: { id: true } });
  const types = await prisma.articleType.findMany({ select: { name: true }, orderBy: { name: 'asc' }, take: 2 });
  if (!author || types.length < 2) throw new Error('local database needs an author and two article types');
  const [TYPE_A, TYPE_B] = types.map((x) => x.name);
  const base = { excerpt: 'x', content: 'x', featuredImage: '/x.png', readingTimeMinutes: 1, seo: {}, authorId: author.id };
  let server: http.Server | null = null;

  try {
    // ── Fixtures ──────────────────────────────────────────────────────────
    await prisma.sport.createMany({ data: [
      { id: `${P}-sp1`, slug: `${P}-alpha`, name: 'F Alpha', tagline: 't', description: 'd', order: 930, isVisible: true, seo: {} },
      { id: `${P}-sp2`, slug: `${P}-hidden`, name: 'F Hidden', tagline: 't', description: 'd', order: 931, isVisible: false, seo: {} },
    ] });
    const day = (n: number) => new Date(Date.UTC(2026, 2, 1 + n, 12));
    await prisma.article.createMany({ data: [
      { ...base, id: `${P}-a1`, slug: `${P}-a1`, title: 'F A1', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(9) },
      { ...base, id: `${P}-a2`, slug: `${P}-a2`, title: 'F A2', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(8) },
      { ...base, id: `${P}-a3`, slug: `${P}-a3`, title: 'F A3', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(7) },
      { ...base, id: `${P}-a4`, slug: `${P}-a4`, title: 'F A4', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'published', publishedAt: day(6) },
      { ...base, id: `${P}-b1`, slug: `${P}-b1`, title: 'F B1', sportSlug: `${P}-alpha`, articleType: TYPE_B, status: 'published', publishedAt: day(5) },
      // Never public: a draft, and one on a hidden sport.
      { ...base, id: `${P}-dr`, slug: `${P}-dr`, title: 'F Draft', sportSlug: `${P}-alpha`, articleType: TYPE_A, status: 'draft', publishedAt: day(4) },
      { ...base, id: `${P}-hd`, slug: `${P}-hd`, title: 'F Hid', sportSlug: `${P}-hidden`, articleType: TYPE_A, status: 'published', publishedAt: day(3) },
    ] });
    const sportSource = (extra: Partial<ArticleSource> = {}): ArticleSource =>
      ({ mode: 'auto', auto: { kind: 'sport', value: `${P}-alpha` }, articleIds: [], ...extra } as ArticleSource);
    const ids = (list: { id: string }[]) => list.map((a) => a.id.replace(`${P}-`, ''));

    // ── 1. Configuration round-trip ───────────────────────────────────────
    // A section that uses nothing advanced must save the same three-key
    // document it always did: the editor removes optional keys, never defaults them.
    const legacy: HomepageConfig = { sections: [section('legacy', { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, 4)] };
    eq('legacy source round-trips with no added keys', validateHomepage(structuredClone(legacy)), legacy);

    // Every advanced field at once, as the Advanced panel can produce them.
    const everything: ArticleSource = {
      mode: 'mixed',
      auto: { kind: 'sport', value: `${P}-alpha` },
      articleIds: [`${P}-a1`],
      sources: [{ kind: 'sport', value: `${P}-alpha` }, { kind: 'type', value: TYPE_A }, { kind: 'latest' }],
      filters: {
        sports: [`${P}-alpha`], groups: [`${P}-alpha/x`], events: [`${P}-alpha/e`], editions: [`${P}-alpha/e/2026`],
        articleTypes: [TYPE_A], authors: [author.id],
        publishedAfter: '2026-01-01T00:00:00.000Z', publishedBefore: '2026-12-01T00:00:00.000Z', publishedWithinDays: 90,
      },
      exclude: { articleIds: [`${P}-a4`], sports: [`${P}-hidden`], events: [`${P}-alpha/e`], articleTypes: [TYPE_B] },
      sort: 'title_az', offset: 3, dedupe: 'section', fallback: 'leave_gap',
      emptyState: { kind: 'message', text: 'Nothing yet.' }, manualFiltering: 'strict',
    };
    const full: HomepageConfig = { sections: [section('full', everything, 6)] };
    eq('every advanced field round-trips unchanged', validateHomepage(structuredClone(full)), full);
    t('round-trip covers all 9 optional source fields',
      Object.keys(everything).filter((k) => !['mode', 'auto', 'articleIds'].includes(k)).length === 9);

    // ── 2. Mode guards the interface mirrors ──────────────────────────────
    // The editor hides these controls in automatic mode; the validator is what
    // enforces it, so the two cannot drift apart.
    const guard = (label: string, src: Partial<ArticleSource>, shouldPass: boolean) => {
      const r = checkDocument('homepage', { sections: [section('g', sportSource(src), 4)] });
      t(label, r.ok === shouldPass, r.ok ? '' : r.error.slice(0, 80));
    };
    guard('auto mode rejects sort=manual', { sort: 'manual' }, false);
    guard('auto mode rejects manualFiltering=strict', { manualFiltering: 'strict' }, false);
    guard('mixed mode accepts sort=manual', { mode: 'mixed', articleIds: [`${P}-a1`], sort: 'manual' }, true);
    guard('mixed mode accepts manualFiltering=strict', { mode: 'mixed', articleIds: [`${P}-a1`], manualFiltering: 'strict' }, true);
    guard('publishedBefore must be after publishedAfter', { filters: { publishedAfter: '2026-06-01T00:00:00.000Z', publishedBefore: '2026-01-01T00:00:00.000Z' } }, false);
    guard('offset is bounded at 50', { offset: 51 }, false);
    guard('an unknown source key is rejected', { anything: 1 } as Partial<ArticleSource>, false);

    // ── 3. Preview agrees with the shared resolver ────────────────────────
    const docUnder = (sections: HomeSection[]): HomepageConfig => ({ sections });
    const compare = async (name: string, doc: HomepageConfig) => {
      const layout = await getSiteLayout({ preview: true });
      const direct = await getHomepageSections({ ...layout.docs, homepage: validateHomepage(structuredClone(doc)) }, layout);
      const res = await previewHomepage(structuredClone(doc));
      if (res.error || !res.preview) { t(name, false, res.error ?? 'no preview'); return null; }
      const directIds = new Map(direct.filter((s) => s.type === 'articles' || s.type === 'featured').map((s) => [s.id, ids((s as { articles: { id: string }[] }).articles)]));
      const previewIds = new Map(res.preview.sections.filter((s) => s.state === 'rendered').map((s) => [s.id, ids(s.articles)]));
      eq(name, [...previewIds.entries()].sort(), [...directIds.entries()].filter(([, v]) => v.length).sort());
      return res.preview;
    };

    const twoSections = docUnder([
      section('top', sportSource({ filters: { articleTypes: [TYPE_A] } }), 2),
      section('next', sportSource({ filters: { articleTypes: [TYPE_A] } }), 2),
    ]);
    const p1 = await compare('preview matches the resolver for two sections sharing a query', twoSections);

    // ── 4. Page-wide deduplication is represented accurately ──────────────
    if (p1) {
      const [top, next] = p1.sections;
      eq('the second section continues where the first stopped', [ids(top.articles), ids(next.articles)], [['a1', 'a2'], ['a3', 'a4']]);
      t('the continuing section reports a full, undeduplicated fill', next.diagnostics?.finalCount === 2 && next.diagnostics?.deduplicated === 0, next.explanation);
      t('both sections report their diagnostics', !!top.diagnostics && !!next.diagnostics);
    }
    const noDedupe = docUnder([
      section('top2', sportSource({ filters: { articleTypes: [TYPE_A] } }), 2),
      section('next2', sportSource({ filters: { articleTypes: [TYPE_A] }, dedupe: 'none' }), 2),
    ]);
    const p2 = await compare('preview matches the resolver with mixed dedupe policies', noDedupe);
    if (p2) eq('an independent section repeats the top of the page', ids(p2.sections[1].articles), ['a1', 'a2']);

    // ── 5. Private content cannot surface ─────────────────────────────────
    const privateDoc = docUnder([section('priv', sportSource({ mode: 'manual', articleIds: [`${P}-dr`, `${P}-hd`, `${P}-a1`] }), 3)]);
    const p3 = await compare('preview matches the resolver with unavailable picks', privateDoc);
    if (p3) {
      const s = p3.sections[0];
      t('a draft article never appears in the preview', !s.articles.some((a) => a.id === `${P}-dr`));
      t('an article on a hidden sport never appears', !s.articles.some((a) => a.id === `${P}-hd`));
      t('both are counted as unavailable', s.diagnostics?.unavailable === 2, String(s.diagnostics?.unavailable));
      const keys = new Set(s.articles.flatMap((a) => Object.keys(a)));
      t('no private field is projected', [...keys].every((k) => ['id', 'title', 'url', 'sportName', 'eventName', 'articleType', 'authorName', 'publishedAt'].includes(k)), [...keys].join(','));
    }

    // ── 6. Empty, hidden and disabled outcomes are explained ──────────────
    const emptySrc = sportSource({ filters: { sports: [`${P}-hidden`] }, emptyState: { kind: 'message', text: 'Nothing yet.' } });
    const outcomes = await previewHomepage(docUnder([
      section('empty', emptySrc, 3),
      section('hidden-sec', sportSource({ mode: 'manual', articleIds: [`${P}-dr`], fallback: 'hide_section' }), 2),
      section('off', sportSource(), 2, false),
    ]));
    if (outcomes.preview) {
      const [e, h, d] = outcomes.preview.sections;
      eq('states are reported for empty, hidden and disabled sections', [e.state, h.state, d.state], ['empty', 'hidden', 'disabled']);
      t('an empty section shows the message it would render', e.emptyMessage === 'Nothing yet.', e.emptyMessage);
      t('the empty explanation says the message renders', e.explanation.includes('empty-state message renders'), e.explanation);
      t('a hidden section explains it shows no message', h.explanation.includes('shows no empty-state message'), h.explanation);
      t('a hidden section reports no articles', !h.articles.length);
      t('a disabled section is explained as never rendering', d.explanation.includes('never renders'), d.explanation);
      t('a disabled section carries no diagnostics', d.diagnostics === undefined);
    } else t('outcome preview built', false, outcomes.error ?? '');

    // ── 7. An invalid document is rejected, not resolved ───────────────────
    const bad = await previewHomepage({ sections: [section('bad', sportSource({ offset: 999 }), 2)] });
    t('an invalid document returns a validation error', !!bad.error && !bad.preview, bad.error?.slice(0, 60) ?? '');

    // ── 8. The preview writes nothing ─────────────────────────────────────
    const snapshot = async () => JSON.stringify([
      await prisma.siteExperience.findMany({ orderBy: { area: 'asc' } }),
      await prisma.article.findMany({ where: { id: { startsWith: P } }, select: { id: true, status: true, updatedAt: true, publishedAt: true }, orderBy: { id: 'asc' } }),
    ]);
    const before = await snapshot();
    await previewHomepage(docUnder([section('w', sportSource({ mode: 'mixed', articleIds: [`${P}-a1`, `${P}-dr`] }), 4)]));
    t('resolving a preview changes no stored row', (await snapshot()) === before);

    // ── 9. Authorization on the endpoint ──────────────────────────────────
    const identity: Record<string, ResolvedIdentity> = {
      editor: { userId: `${P}-ed`, userName: 'Ed', role: 'Editor' },
      reader: { userId: `${P}-rd`, userName: 'Rd', role: 'Reader' },
    };
    const lookup: AuthLookup = {
      resolveSession: async (sid) => identity[sid] ?? null,
      resolveBypassUser: async () => null,
    };
    const app = express();
    app.use(express.json());
    app.use('/api/site-experience', siteExperienceRouter(() => lookup));
    server = http.createServer(app);
    const port = await new Promise<number>((resolve) => server!.listen(0, '127.0.0.1', () => resolve((server!.address() as { port: number }).port)));
    const post = async (cookie: string | null, body: unknown) => {
      const r = await fetch(`http://127.0.0.1:${port}/api/site-experience/homepage/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: JSON.stringify(body),
      });
      return { status: r.status, json: await r.json().catch(() => null) as { error?: string; sections?: unknown[] } | null };
    };
    const payload = { document: docUnder([section('auth', sportSource(), 2)]) };
    t('an anonymous resolve request is rejected', (await post(null, payload)).status === 401);
    t('a Reader resolve request is rejected', (await post('sid=reader', payload)).status === 403);
    const asEditor = await post('sid=editor', payload);
    t('an Editor resolve request succeeds', asEditor.status === 200 && Array.isArray(asEditor.json?.sections), String(asEditor.status));
    t('an unknown body key is rejected', (await post('sid=editor', { document: payload.document, extra: 1 })).status === 400);
    t('a missing document is rejected', (await post('sid=editor', {})).status === 400);
    t('an invalid document is rejected over HTTP', (await post('sid=editor', { document: { sections: 'no' } })).status === 400);
  } finally {
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    const dropped = await prisma.article.deleteMany({ where: { id: { startsWith: P } } });
    const droppedSports = await prisma.sport.deleteMany({ where: { id: { startsWith: P } } });
    const residue = await prisma.article.count({ where: { id: { startsWith: P } } }) + await prisma.sport.count({ where: { id: { startsWith: P } } });
    console.log(`cleanup: articles=${dropped.count} sports=${droppedSports.count} residue=${residue}`);
    if (residue) failures++;
  }
  console.log(failures ? `\n${failures} FAILED` : '\nAll Batch 4 CMS and preview checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
