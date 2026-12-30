/**
 * SS-DEV-04X-P02 — durable storage for custom design presets.
 *
 * Presets are editor tooling, not public content: nothing a visitor receives
 * depends on them, so they have one state rather than the draft / published /
 * scheduled triple the public areas carry. They live in the existing
 * `SiteExperience` table under the reserved key `presets`, which means **no
 * schema change and no migration** — the same row shape, the same connection
 * and the same validation path as every other site document.
 *
 * Rollback is to delete that one row; nothing else reads it, and the homepage
 * document never references a preset, only the values a preset wrote.
 */
import { prisma } from './db';
import { ConfigError, validateCustomPresets } from '../src/lib/siteExperience/validate';
import { PRESET_AREA, type CustomPresetsConfig } from '../src/lib/siteExperience/types';
import { SiteExperienceError } from './siteExperience';

const EMPTY: CustomPresetsConfig = { items: [] };

/** Every saved preset. An absent row means none have been saved yet. */
export async function readCustomPresets(): Promise<CustomPresetsConfig> {
  const row = await prisma.siteExperience.findUnique({ where: { area: PRESET_AREA } });
  if (!row?.draft) return EMPTY;
  try {
    return validateCustomPresets(row.draft);
  } catch {
    /* A document that no longer validates is reported as empty rather than
       breaking the editor: presets are tooling, and a stale one must never
       stop someone editing the homepage. */
    return EMPTY;
  }
}

/** Replaces the whole set, validated. */
export async function writeCustomPresets(document: unknown, actor: { userId: string; userName: string }): Promise<CustomPresetsConfig> {
  let value: CustomPresetsConfig;
  try {
    value = validateCustomPresets(document);
  } catch (e) {
    throw new SiteExperienceError(e instanceof ConfigError ? e.message : 'The presets could not be saved.', 400);
  }
  const stamped: CustomPresetsConfig = {
    items: value.items.map((p) => ({ ...p, updatedBy: actor.userName, updatedAt: new Date().toISOString() })),
  };
  const now = new Date();
  await prisma.siteExperience.upsert({
    where: { area: PRESET_AREA },
    create: { area: PRESET_AREA, draft: stamped as object, draftUpdatedAt: now, draftUpdatedBy: actor.userId },
    update: { draft: stamped as object, draftUpdatedAt: now, draftUpdatedBy: actor.userId },
  });
  return stamped;
}
