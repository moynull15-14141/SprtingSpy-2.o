/**
 * Visual evidence for SS-DEV-04X-P02.
 *
 *   npm run build && npm run capture:cms-advanced
 *
 * Captures the public page BEFORE any Phase 02 configuration and AFTER it, at
 * the phone, tablet and desktop presets, in light and in dark:
 *
 *   before-<w>-<theme>.png  the page with no header, footer, block or
 *                           responsive configuration at all
 *   after-<w>-<theme>.png   the same page with a configured masthead, footer,
 *                           global block and per-breakpoint section overrides
 *   responsive-<w>.png      the one section whose tablet and phone overrides
 *                           differ, so the three widths can be compared
 *   heading-right.png       the right alignment completed for G11
 *
 * Writes to verification/ss-dev-04x-p02/. Restores every site document and
 * removes its own fixtures in `finally`. Local database only.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { chromium, type Browser, type Page } from 'playwright-core';
import { prisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { checkDatabaseUrlIsLocalDev } from '../dbSafety';
import { validateHomepage, validateNavigation, validateFooter, validateBlocks } from '../../src/lib/siteExperience/validate';
import { DEFAULT_SITE_EXPERIENCE } from '../../src/lib/siteExperience/defaults';
import type { HomeSection } from '../../src/lib/siteExperience/types';

assert(checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe, 'Requires a local non-production database.');
assert(fs.existsSync('.next/BUILD_ID'), 'Run npm run build first.');
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
assert(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_EXECUTABLE_PATH to installed Chromium.');

const outDir = 'verification/ss-dev-04x-p02';
fs.mkdirSync(outDir, { recursive: true });
const prefix = `p02cap-${crypto.randomUUID().slice(0, 8)}`;
const shots: string[] = [];

const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
const port = (probe.address() as { port: number }).port; await new Promise<void>((r) => probe.close(() => r()));
const base = `http://127.0.0.1:${port}`;

const originalDocs = await prisma.siteExperience.findMany();
let child: ReturnType<typeof spawn> | undefined;
let browser: Browser | undefined;
let output = '';

const articleSection = (extra: Partial<HomeSection> = {}): HomeSection => ({
  id: 'news', type: 'articles', enabled: true, eyebrow: 'Latest', title: 'Latest stories', layout: 'grid',
  count: 4, moreLink: null, source: { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] }, ...extra,
} as HomeSection);

const write = async (area: string, document: object) => {
  await prisma.siteExperience.upsert({
    where: { area },
    create: { area, draft: document as object, published: document as object, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
    update: { draft: document as object, published: document as object, scheduled: Prisma.DbNull, scheduledFor: null, publishedAt: new Date(), publishedBy: prefix, draftUpdatedAt: new Date(), draftUpdatedBy: prefix },
  });
};

const shoot = async (page: Page, name: string, selector?: string) => {
  const file = path.join(outDir, `${name}.png`);
  const target = selector ? page.locator(selector).first() : page;
  await target.screenshot({ path: file, ...(selector ? {} : { fullPage: false }) });
  shots.push(file);
  console.log(`captured ${file}`);
};

try {
  const plain = validateHomepage({ sections: [articleSection(), { id: 'statement', type: 'block', enabled: true, blockId: `${prefix}-block` } as HomeSection] });
  await write('blocks', validateBlocks({ items: [{
    id: `${prefix}-block`, name: 'Phase 02 statement', type: 'cta', enabled: true, title: 'A configurable statement',
    text: 'Every control here is one the editor chose.', cta: { label: 'Read more', href: '/latest/' },
    articleId: '', placements: ['homepage'], startAt: null, endAt: null,
  }] }));
  await write('navigation', DEFAULT_SITE_EXPERIENCE.navigation);
  await write('footer', DEFAULT_SITE_EXPERIENCE.footer);
  await write('homepage', plain);

  child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', NODE_ENV: 'production', APP_ENV: 'production', AUTH_MODE: 'production', DEV_LOGIN_BYPASS: 'false', PUBLIC_CACHE_TTL_SECONDS: '0', ALLOWED_ORIGIN: base, TRUST_PROXY: 'false', GEMINI_API_KEY: '' },
  });
  child.stdout?.on('data', (c) => output += c); child.stderr?.on('data', (c) => output += c);
  for (let i = 0; i < 160; i++) {
    if (child.exitCode !== null) throw new Error(output);
    try { if ((await fetch(`${base}/api/health`)).status === 200) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }

  browser = await chromium.launch({ executablePath });
  const widths = [390, 834, 1280];

  for (const theme of ['light', 'dark'] as const) {
    const ctx = await browser.newContext({ colorScheme: theme, viewport: { width: 1280, height: 1000 } });
    const page = await ctx.newPage();
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 1000 });
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      await shoot(page, `before-${w}-${theme}`);
    }
    await ctx.close();
  }

  // Everything Phase 02 added, configured at once.
  await write('navigation', validateNavigation({
    ...DEFAULT_SITE_EXPERIENCE.navigation,
    appearance: {
      surface: 'inverse', height: 'tall', padding: 'spacious', brandSize: 'lg', navSize: 'md',
      navSpacing: 'loose', navCase: 'upper', activeStyle: 'underline', hoverStyle: 'color',
      divider: 'standard', dropdownSurface: 'raised', mobile: { height: 'compact', navSize: 'sm' },
    },
  }));
  await write('footer', validateFooter({
    ...DEFAULT_SITE_EXPERIENCE.footer,
    appearance: {
      surface: 'inverse', columns: 3, gap: 'loose', headingSize: 'lg', linkSize: 'sm',
      socialSize: 'lg', socialStyle: 'outlined', divider: 'standard', mobile: { columns: 1, gap: 'tight' },
    },
  }));
  await write('blocks', validateBlocks({ items: [{
    id: `${prefix}-block`, name: 'Phase 02 statement', type: 'cta', enabled: true, title: 'A configurable statement',
    text: 'Every control here is one the editor chose.', cta: { label: 'Read more', href: '/latest/' },
    articleId: '', placements: ['homepage'], startAt: null, endAt: null,
    appearance: { surface: 'inverse', padding: 'spacious', radius: 'lg', shadow: 'md', titleSize: 'xl', ctaStyle: 'button', ctaSize: 'lg' },
  }] }));
  await write('homepage', validateHomepage({ sections: [
    articleSection({
      header: { align: 'center', size: 'lg' },
      container: { background: { kind: 'subtle' }, padding: 'spacious', width: 'wide' },
      grid: { columns: 4, gap: 'loose' },
      cards: { surface: 'raised', padding: 'spacious', radius: 'lg', border: 'hairline' },
      tablet: { columns: 2, gap: 'tight', padding: 'normal' },
      mobile: { columns: 1, gap: 'tight', padding: 'compact', align: 'left' },
    } as Partial<HomeSection>),
    { id: 'statement', type: 'block', enabled: true, blockId: `${prefix}-block`,
      appearance: { padding: 'spacious', align: 'center' } } as HomeSection,
  ] }));

  for (const theme of ['light', 'dark'] as const) {
    const ctx = await browser.newContext({ colorScheme: theme, viewport: { width: 1280, height: 1000 } });
    const page = await ctx.newPage();
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 1000 });
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      await shoot(page, `after-${w}-${theme}`);
      if (theme === 'light') await shoot(page, `responsive-${w}`, '[data-section-id="news"], section');
    }
    await ctx.close();
  }

  // G11: the alignment completed in this phase, beside the two that existed.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    for (const align of ['left', 'center', 'right'] as const) {
      await write('homepage', validateHomepage({ sections: [articleSection({ header: { align, size: 'lg' } } as Partial<HomeSection>)] }));
      await page.goto(`${base}/`, { waitUntil: 'networkidle' });
      await shoot(page, `heading-${align}`, 'section');
    }
    await ctx.close();
  }

  console.log(`\n${shots.length} screenshots in ${outDir}`);
} catch (e) {
  console.log(`capture failed: ${e instanceof Error ? `${e.message}\n${e.stack}` : String(e)}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (child) { child.kill(); await new Promise((r) => setTimeout(r, 500)); }
  for (const row of originalDocs) {
    const { area, ...rest } = row;
    await prisma.siteExperience.upsert({
      where: { area },
      create: { area, ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
      update: { ...rest, draft: (rest.draft ?? Prisma.DbNull) as object, published: (rest.published ?? Prisma.DbNull) as object, scheduled: (rest.scheduled ?? Prisma.DbNull) as object },
    });
  }
  const known = new Set(originalDocs.map((d) => d.area));
  await prisma.siteExperience.deleteMany({ where: { area: { notIn: [...known] }, draftUpdatedBy: prefix } });
  const restored = (await prisma.siteExperience.findMany()).filter((r) => known.has(r.area))
    .every((r) => JSON.stringify(r.draft) === JSON.stringify(originalDocs.find((o) => o.area === r.area)?.draft));
  console.log(`cleanup: documentsRestored=${restored}`);
  await prisma.$disconnect();
}
