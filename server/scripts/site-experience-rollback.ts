/**
 * SS-DEV-04X-P03 — Site Experience backup, restore and downgrade.
 *
 *   npm run site:rollback -- backup  --out <file>
 *   npm run site:rollback -- restore --in  <file> [--apply]
 *   npm run site:rollback -- strip   --baseline <git-ref> [--apply]
 *
 * WHY THIS EXISTS. Every field SS-DEV-04X added is optional going forward,
 * but it is NOT optional going backward: the validator refuses a document
 * carrying a field it does not know, and `effectiveDocuments` answers an
 * invalid stored document by serving the built-in DEFAULTS for that whole
 * area. So rolling the code back with new fields still in the database does
 * not "ignore" them — it silently replaces the live homepage, header, footer
 * or blocks with the shipped default. This tool is how a rollback is made
 * safe:
 *
 *   backup   take a copy of every Site Experience row before releasing.
 *   restore  put that copy back, exactly, if the release is rolled back.
 *   strip    keep edits made since the release: remove just the fields the
 *            older build cannot read, verified against that build's OWN
 *            validator, taken from the git ref you are rolling back to.
 *
 * `strip` never guesses. It runs the baseline validator, reads what it
 * objects to, removes exactly that, and runs it again, until the baseline
 * accepts the document — so what it leaves behind is what the older build
 * will actually load.
 *
 * The custom-preset row (`area = 'presets'`) is NEVER touched: it is not one
 * of the older build's SITE_AREAS, so that build never reads it, and keeping
 * it means the presets are still there if the release is rolled forward.
 *
 * Both writing commands are a DRY RUN unless `--apply` is given, and refuse a
 * database that is not local unless `--confirm-production` is given too.
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { prisma } from '../db';
import { Prisma } from '../generated/prisma/client';
import { checkDatabaseUrlIsLocalDev } from '../dbSafety';

const argv = process.argv.slice(2);
const command = argv[0];
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
};
const has = (name: string) => argv.includes(`--${name}`);
const apply = has('apply');

const PRESET_AREA = 'presets';
/** Columns that carry a document; the rest are metadata we copy verbatim. */
const DOCUMENT_COLUMNS = ['draft', 'published', 'scheduled'] as const;

function guardDatabase() {
  const local = checkDatabaseUrlIsLocalDev(process.env.DATABASE_URL).safe;
  if (local || has('confirm-production')) return local;
  console.error(
    'This DATABASE_URL is not a local development database.\n' +
    'Re-run with --confirm-production if you really mean to work on it.',
  );
  process.exit(2);
}

/** The baseline build's own validator, taken straight from git. */
async function baselineChecker(ref: string) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ss-baseline-'));
  const lib = path.join(dir, 'src', 'lib', 'siteExperience');
  mkdirSync(lib, { recursive: true });
  mkdirSync(path.join(dir, 'server'), { recursive: true });
  const show = (file: string) => execFileSync('git', ['show', `${ref}:${file}`], { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 });
  const files = execFileSync('git', ['ls-tree', '--name-only', ref, 'src/lib/siteExperience/'], { encoding: 'utf8' })
    .split('\n').map((s) => s.trim()).filter(Boolean);
  if (!files.length) throw new Error(`${ref} has no src/lib/siteExperience — is the ref right?`);
  for (const file of files) writeFileSync(path.join(dir, file), show(file));
  writeFileSync(path.join(dir, 'server', 'validation.ts'), show('server/validation.ts'));
  const mod = await import(pathToFileURL(path.join(lib, 'validate.ts')).href) as {
    checkDocument: (area: string, doc: unknown) => { ok: true; value: unknown } | { ok: false; error: string };
  };
  const types = await import(pathToFileURL(path.join(lib, 'types.ts')).href) as { SITE_AREAS: readonly string[] };
  return { check: mod.checkDocument, areas: types.SITE_AREAS, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** `homepage.sections[0].container` → the object at that path, or undefined. */
function at(root: unknown, dotted: string): Record<string, unknown> | undefined {
  let node: unknown = root;
  // The first segment names the document itself, not a key inside it.
  const steps = dotted.split('.').slice(1);
  for (const step of steps) {
    const m = /^([^[]*)((\[\d+\])*)$/.exec(step);
    if (!m) return undefined;
    if (m[1]) {
      if (!node || typeof node !== 'object') return undefined;
      node = (node as Record<string, unknown>)[m[1]];
    }
    for (const idx of m[2].match(/\d+/g) ?? []) {
      if (!Array.isArray(node)) return undefined;
      node = node[Number(idx)];
    }
  }
  return node && typeof node === 'object' ? node as Record<string, unknown> : undefined;
}

/**
 * Removes the least the baseline needs removed, by asking it. Returns the
 * document it accepts and every key path taken out of it.
 */
function stripToBaseline(area: string, doc: unknown, check: (a: string, d: unknown) => { ok: true; value: unknown } | { ok: false; error: string }) {
  const working = structuredClone(doc);
  const removed: string[] = [];
  for (let round = 0; round < 500; round++) {
    const result = check(area, working);
    if (!('error' in result)) return { ok: true as const, document: working, removed };
    const failure: string = result.error;
    const [where, ...rest] = failure.split(': ');
    const message = rest.join(': ');
    const unknown = /^unknown field\(s\): (.+)$/.exec(message);
    if (unknown) {
      const holder = at(working, where);
      if (!holder) return { ok: false as const, error: failure, removed };
      for (const key of unknown[1].split(',').map((s) => s.trim())) {
        delete holder[key];
        removed.push(`${where}.${key}`);
      }
      continue;
    }
    // A value the baseline's vocabulary does not have (a heading alignment it
    // never offered, say). The field goes, and the baseline's default stands.
    const dot = where.lastIndexOf('.');
    const holder = dot === -1 ? undefined : at(working, where.slice(0, dot));
    const key = where.slice(dot + 1);
    if (!holder || !(key in holder)) return { ok: false as const, error: failure, removed };
    delete holder[key];
    removed.push(where);
  }
  return { ok: false as const, error: 'gave up after 500 rounds', removed };
}

async function backup() {
  const out = flag('out') ?? `site-experience-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const rows = await prisma.siteExperience.findMany({ orderBy: { area: 'asc' } });
  writeFileSync(out, JSON.stringify({ takenAt: new Date().toISOString(), rows }, null, 2));
  console.log(`Backed up ${rows.length} rows to ${out}`);
  for (const r of rows) console.log(`  ${r.area.padEnd(14)} version=${r.version} published=${r.published ? 'yes' : 'no'} scheduled=${r.scheduledFor ? r.scheduledFor.toISOString() : 'no'}`);
}

async function restore() {
  guardDatabase();
  const file = flag('in');
  if (!file) { console.error('restore needs --in <file>'); process.exit(2); }
  const { rows } = JSON.parse(readFileSync(file, 'utf8')) as { rows: Record<string, unknown>[] };
  console.log(`${apply ? 'Restoring' : 'DRY RUN: would restore'} ${rows.length} rows from ${file}`);
  for (const row of rows) {
    const { area, ...rest } = row as { area: string } & Record<string, unknown>;
    const data = {
      ...rest,
      draftUpdatedAt: new Date(rest.draftUpdatedAt as string),
      publishedAt: rest.publishedAt ? new Date(rest.publishedAt as string) : null,
      scheduledFor: rest.scheduledFor ? new Date(rest.scheduledFor as string) : null,
      draft: (rest.draft ?? Prisma.DbNull) as object,
      published: (rest.published ?? Prisma.DbNull) as object,
      scheduled: (rest.scheduled ?? Prisma.DbNull) as object,
    };
    console.log(`  ${area}`);
    if (apply) await prisma.siteExperience.upsert({ where: { area }, create: { area, ...data } as never, update: data as never });
  }
  console.log(apply ? 'Done.' : 'Nothing was written. Re-run with --apply.');
}

async function strip() {
  guardDatabase();
  const ref = flag('baseline');
  if (!ref) { console.error('strip needs --baseline <git-ref>'); process.exit(2); }
  const { check, areas, cleanup } = await baselineChecker(ref);
  console.log(`Baseline ${ref} knows these areas: ${areas.join(', ')}`);
  console.log(`${apply ? 'APPLYING' : 'DRY RUN'} — the ${PRESET_AREA} row is never touched.\n`);
  let changed = 0;
  let blocked = 0;
  try {
    for (const row of await prisma.siteExperience.findMany({ orderBy: { area: 'asc' } })) {
      if (row.area === PRESET_AREA || !areas.includes(row.area)) {
        console.log(`${row.area}: left alone — the baseline never reads it`);
        continue;
      }
      const update: Record<string, unknown> = {};
      for (const column of DOCUMENT_COLUMNS) {
        const doc = row[column];
        if (doc == null) continue;
        const before = check(row.area, doc);
        if (before.ok) { console.log(`${row.area}.${column}: already readable by the baseline`); continue; }
        const result = stripToBaseline(row.area, doc, check);
        if (!result.ok) {
          blocked++;
          console.log(`${row.area}.${column}: COULD NOT BE MADE READABLE — ${result.error}`);
          console.log(`  removed before giving up: ${result.removed.join(', ') || 'nothing'}`);
          continue;
        }
        changed++;
        console.log(`${row.area}.${column}: ${result.removed.length} field(s) removed`);
        for (const key of result.removed) console.log(`    - ${key}`);
        update[column] = result.document as object;
      }
      if (apply && Object.keys(update).length) await prisma.siteExperience.update({ where: { area: row.area }, data: update as never });
    }
  } finally { cleanup(); }
  console.log(`\n${changed} document(s) ${apply ? 'rewritten' : 'would be rewritten'}, ${blocked} could not be made readable.`);
  if (!apply) console.log('Nothing was written. Take a backup first, then re-run with --apply.');
  if (blocked) process.exitCode = 1;
}

try {
  if (command === 'backup') await backup();
  else if (command === 'restore') await restore();
  else if (command === 'strip') await strip();
  else {
    console.log('Usage:\n  backup  --out <file>\n  restore --in <file> [--apply]\n  strip   --baseline <git-ref> [--apply]');
    process.exitCode = 2;
  }
} finally {
  await prisma.$disconnect();
}
