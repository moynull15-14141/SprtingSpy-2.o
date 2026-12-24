'use client';

/**
 * Appearance presets for one section (SS-DEV-03F).
 *
 * Applying a preset writes into the existing appearance groups and stores
 * nothing of its own, so every control below it still edits the result and
 * "Default / Original" is a true reset. The badge is read back from the groups
 * by `appliedPreset`, never from a stored field.
 *
 * Only presets that still set something for this section type and layout are
 * offered, so an ad placement gets none, and a global block or intro banner
 * gets only the ones whose effect survives on a container it accepts.
 */

import React from 'react';
import { RotateCcw } from 'lucide-react';
import { appearanceCount, appliedPreset, applyPreset, clearAppearance, presetFor, presetsFor } from '../../../lib/siteExperience/presets';
import type { HomeSection } from '../../../lib/siteExperience/types';

const GROUP_LABEL: Record<string, string> = { container: 'box', header: 'heading', cards: 'cards', grid: 'grid', mobile: 'mobile' };

export function SectionPresetPicker({ section, onChange }: { section: HomeSection; onChange: (s: HomeSection) => void }) {
  const presets = presetsFor(section);
  // Nothing to offer: an ad placement carries no appearance at all.
  if (presets.length <= 1) return null;

  const active = appliedPreset(section);
  const count = appearanceCount(section);

  return (
    <details data-section-preset={section.type} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Appearance preset
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {count === 0 ? 'Using the site default'
            : active ? presets.find((p) => p.id === active)?.name ?? 'Custom'
            : `Custom — ${count} appearance value${count === 1 ? '' : 's'} set`}
        </span>
      </summary>
      <div className="space-y-3 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          A preset fills in the appearance controls below — the box, heading, cards, grid and mobile groups. It never changes this
          section’s heading, description, links, item count or the content it selects. Change any control afterwards and the preset
          simply becomes “Custom”; nothing is locked.
        </p>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {presets.map((p) => {
            const groups = Object.keys(presetFor(section, p)).map((g) => GROUP_LABEL[g] ?? g);
            const current = active === p.id;
            return (
              <li key={p.id}>
                <button type="button" aria-pressed={current} onClick={() => onChange(applyPreset(section, p.id))}
                  className={`w-full rounded-lg border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${current ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-stone-200 hover:border-amber-400 dark:border-stone-800'}`}>
                  <span className="block text-xs font-bold">{p.name}{current && <span className="ml-1.5 font-normal text-[10px] uppercase text-amber-700 dark:text-amber-400">applied</span>}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-stone-600 dark:text-stone-400">{p.description}</span>
                  <span className="mt-1 block text-[10px] uppercase tracking-wide text-stone-500 dark:text-stone-500">
                    {groups.length ? `Sets: ${groups.join(', ')}` : 'Clears every appearance group'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" disabled={count === 0} onClick={() => onChange(clearAppearance(section))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-600 dark:text-stone-200">
          <RotateCcw size={13} aria-hidden /> Reset appearance to default
        </button>
      </div>
    </details>
  );
}
