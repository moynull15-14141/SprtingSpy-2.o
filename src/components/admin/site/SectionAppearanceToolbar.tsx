'use client';

/**
 * SS-DEV-04X-P02 §4 — design reuse and custom preset management.
 *
 * One panel per section offering: copy and paste appearance between sections
 * (including between section types, narrowed to what the destination accepts
 * and reporting whatever could not carry over), save the current appearance as
 * a named preset, apply / update / rename / delete those presets with a
 * control-by-control change summary before anything is replaced, and reset one
 * control, one group or the whole appearance.
 *
 * Everything here moves the six appearance groups and nothing else: the shared
 * `applyAppearance` carries every other key of the section through untouched,
 * which is the guarantee that reusing a design cannot alter editorial content,
 * the section id, article or entity selections, CTA destinations, content
 * filters or publishing state.
 */

import React, { useEffect, useState } from 'react';
import { ClipboardCopy, ClipboardPaste, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  APPEARANCE_GROUPS, appearanceDiff, appearanceSize, applyAppearance, clearAllAppearance, clearAppearanceField,
  clearAppearanceGroup, extractAppearance, hasAppearance, narrowAppearance,
  type AppearanceGroup, type SectionAppearance,
} from '../../../lib/siteExperience/appearance';
import {
  cardFieldsFor, containerFieldsFor, gridFieldsFor, headerFieldsFor, mobileFieldsFor, tabletFieldsFor,
} from '../../../lib/siteExperience/applicability';
import type { CustomPreset, HomeSection, HomeSectionType } from '../../../lib/siteExperience/types';
import type { CustomPresetStore } from './useCustomPresets';
import { inputClass, labelClass, newId } from './fields';

/** What one copy holds: the appearance, plus where it came from. */
export interface AppearanceClipboard {
  appearance: SectionAppearance;
  fromType: HomeSectionType;
  fromLabel: string;
}

const CLIP_KEY = 'ss.appearance.clipboard';

/**
 * The copied appearance, kept for the tab's session.
 *
 * `sessionStorage` is editor scratch space, not storage of record: it holds
 * one in-flight copy so paste survives a reload, while the presets that must
 * persist and be shared live on the server.
 */
export function useAppearanceClipboard(): [AppearanceClipboard | null, (c: AppearanceClipboard) => void] {
  const [clip, setClip] = useState<AppearanceClipboard | null>(null);
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(CLIP_KEY);
      if (raw) setClip(JSON.parse(raw) as AppearanceClipboard);
    } catch { /* an unreadable copy is simply no copy */ }
  }, []);
  const put = (c: AppearanceClipboard) => {
    setClip(c);
    try { window.sessionStorage.setItem(CLIP_KEY, JSON.stringify(c)); } catch { /* private mode: the copy stays in memory */ }
  };
  return [clip, put];
}

const GROUP_LABEL: Record<AppearanceGroup, string> = {
  container: 'Box', header: 'Heading', cards: 'Cards', grid: 'Grid', tablet: 'Tablet', mobile: 'Phone',
};

/** `titleSize` → `Title size`, for controls the editor names in its own panels. */
const fieldLabel = (f: string) => f.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
const valueLabel = (v: unknown) =>
  v === undefined ? 'default' : typeof v === 'object' ? 'a group of settings' : String(v);

const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:border-amber-500 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-600 dark:text-stone-200';
const chip = 'inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200';

type Pending = { preset: CustomPreset; changes: ReturnType<typeof appearanceDiff>; dropped: string[] } | null;

export function SectionAppearanceToolbar({ section, onChange, presets, clipboard, onCopy, sectionLabel }: {
  section: HomeSection;
  onChange: (s: HomeSection) => void;
  presets: CustomPresetStore;
  clipboard: AppearanceClipboard | null;
  onCopy: (c: AppearanceClipboard) => void;
  sectionLabel: string;
}) {
  const current = extractAppearance(section);
  const set = appearanceSize(current);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTo, setRenameTo] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  /*
   * A section that can carry no appearance at all offers none of this. The
   * answer comes from the one shared applicability table, so the toolbar
   * appears exactly where a control does — and it also appears on a legacy
   * document that somehow carries appearance the type no longer accepts, so
   * that appearance can still be reset.
   */
  const takesAnything = hasAppearance(current) || [
    containerFieldsFor(section.type), headerFieldsFor(section.type), cardFieldsFor(section.type),
    gridFieldsFor(section.type), tabletFieldsFor(section.type), mobileFieldsFor(section.type),
  ].some((f) => f.length > 0);

  const write = (next: HomeSection, dropped: string[] = [], what?: string) => {
    onChange(next);
    setNotice(dropped.length
      ? `${what ?? 'Applied'}. ${dropped.length} setting${dropped.length === 1 ? '' : 's'} did not carry over to a ${sectionLabel.toLowerCase()}: ${dropped.map((d) => fieldLabel(d.split('.')[1])).join(', ')}.`
      : what ?? null);
  };

  const paste = () => {
    if (!clipboard) return;
    const { section: next, dropped } = applyAppearance(section, clipboard.appearance);
    write(next, dropped, `Appearance pasted from ${clipboard.fromLabel}.`);
  };

  const savePreset = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const preset: CustomPreset = { id: newId('preset'), name: trimmed.slice(0, 60), appearance: current };
    if (await presets.save([...presets.items, preset])) setName('');
  };

  const askApply = (preset: CustomPreset) => {
    const { appearance, dropped } = narrowAppearance(preset.appearance, section.type, (section as { layout?: string }).layout);
    setPending({ preset, changes: appearanceDiff(current, appearance), dropped });
  };

  const applyPending = () => {
    if (!pending) return;
    const { section: next, dropped } = applyAppearance(section, pending.preset.appearance);
    setPending(null);
    write(next, dropped, `“${pending.preset.name}” applied.`);
  };

  if (!takesAnything) return null;

  return (
    <details data-appearance-toolbar={section.type} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Reuse &amp; saved designs
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {set ? `${set} control${set === 1 ? '' : 's'} set` : 'Every control on its default'}
        </span>
      </summary>
      <div className="space-y-4 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">
          Copying, pasting and presets move the appearance groups only — the box, heading, cards, grid, tablet and phone settings.
          This section’s wording, its chosen articles or events, its links, its id and whether it is published are never touched.
        </p>

        {/* ── copy / paste ─────────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn} disabled={!set}
            onClick={() => { onCopy({ appearance: current, fromType: section.type, fromLabel: sectionLabel }); setNotice('Appearance copied.'); }}>
            <ClipboardCopy size={13} aria-hidden /> Copy appearance
          </button>
          <button type="button" className={btn} disabled={!clipboard} onClick={paste}>
            <ClipboardPaste size={13} aria-hidden /> Paste appearance
          </button>
          {clipboard && (
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              Copied from {clipboard.fromLabel}
              {clipboard.fromType !== section.type ? ' — settings this section cannot take are left out' : ''}
            </span>
          )}
        </div>

        {/* ── what is set, control by control ──────────────────────────── */}
        <div className="space-y-2">
          <span className={labelClass}>Controls set on this section</span>
          {!set && <p className="text-[11px] text-stone-500 dark:text-stone-400">None — every control is resolved from the site default.</p>}
          {APPEARANCE_GROUPS.filter((g) => Object.keys((current as Record<string, Record<string, unknown>>)[g] ?? {}).length).map((g) => {
            const fields = Object.entries((current as Record<string, Record<string, unknown>>)[g] ?? {});
            return (
              <div key={g} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-stone-500 dark:text-stone-400">{GROUP_LABEL[g]}</span>
                {fields.map(([f, v]) => (
                  <span key={f} className={chip}>
                    {fieldLabel(f)}: {valueLabel(v)}
                    <button type="button" aria-label={`Reset ${GROUP_LABEL[g]} ${fieldLabel(f)} to its default`} title="Reset this control"
                      onClick={() => write(clearAppearanceField(section, g, f), [], `${fieldLabel(f)} reset to its default.`)}
                      className="ml-0.5 rounded px-0.5 font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">×</button>
                  </span>
                ))}
                <button type="button" className="text-[11px] font-semibold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  onClick={() => write(clearAppearanceGroup(section, g), [], `${GROUP_LABEL[g]} settings reset.`)}>
                  reset {GROUP_LABEL[g].toLowerCase()}
                </button>
              </div>
            );
          })}
        </div>

        {/* ── custom presets ──────────────────────────────────────────── */}
        <div className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-800">
          <span className={labelClass}>Saved design presets</span>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Saved for everyone who edits the site, not just this browser. A preset stores appearance values only.
          </p>
          {presets.loading && <p role="status" className="text-[11px]">Loading saved presets…</p>}
          {presets.error && <p role="alert" className="text-[11px] text-rose-700 dark:text-rose-300">{presets.error}</p>}
          {!presets.loading && !presets.items.length && <p className="text-[11px] text-stone-500 dark:text-stone-400">None saved yet.</p>}
          <ul className="space-y-1">
            {presets.items.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 px-2 py-1.5 dark:border-stone-800">
                {renaming === p.id ? (
                  <>
                    <input type="text" value={renameTo} maxLength={60} aria-label={`New name for ${p.name}`}
                      onChange={(e) => setRenameTo(e.target.value)} className={`${inputClass} mt-0 w-48`} />
                    <button type="button" className={btn} disabled={!renameTo.trim() || presets.saving}
                      onClick={async () => { if (await presets.save(presets.items.map((x) => (x.id === p.id ? { ...x, name: renameTo.trim().slice(0, 60) } : x)))) setRenaming(null); }}>Save name</button>
                    <button type="button" className={btn} onClick={() => setRenaming(null)}>Cancel</button>
                  </>
                ) : (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{p.name}</span>
                      <span className="block text-[10px] text-stone-500 dark:text-stone-400">
                        {appearanceSize(p.appearance)} control{appearanceSize(p.appearance) === 1 ? '' : 's'}
                        {p.updatedBy ? ` · last saved by ${p.updatedBy}` : ''}
                      </span>
                    </span>
                    <button type="button" className={btn} onClick={() => askApply(p)}>Apply…</button>
                    <button type="button" className={btn} disabled={!set || presets.saving}
                      onClick={() => void presets.save(presets.items.map((x) => (x.id === p.id ? { ...x, appearance: current } : x)))}>
                      Update from this section
                    </button>
                    <button type="button" className={btn} onClick={() => { setRenaming(p.id); setRenameTo(p.name); }}>Rename</button>
                    <button type="button" className={btn} disabled={presets.saving}
                      onClick={() => { if (window.confirm(`Delete the preset “${p.name}”? Sections already using its values keep them; only the saved preset goes.`)) void presets.save(presets.items.filter((x) => x.id !== p.id)); }}>
                      <Trash2 size={13} aria-hidden /> Delete
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2">
            <label className={labelClass}>Save this section’s appearance as
              <input type="text" value={name} maxLength={60} placeholder="Preset name" onChange={(e) => setName(e.target.value)} className={`${inputClass} w-56`} />
            </label>
            <button type="button" className={btn} disabled={!set || !name.trim() || presets.saving || presets.full} onClick={() => void savePreset()}>
              <Save size={13} aria-hidden /> Save preset
            </button>
          </div>
          {presets.full && <p className="text-[11px] text-amber-700 dark:text-amber-400">The saved-preset limit is reached. Delete one to save another.</p>}
          {!set && <p className="text-[11px] text-stone-500 dark:text-stone-400">Set at least one appearance control before saving a preset.</p>}
        </div>

        {/* ── change summary, before a preset replaces anything ────────── */}
        {pending && (
          <div role="group" aria-label="Preset change summary" className="space-y-2 rounded-lg border border-amber-400 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/30">
            <p className="text-xs font-bold">Applying “{pending.preset.name}” to this section</p>
            {pending.changes.length === 0
              ? <p className="text-[11px]">Nothing would change: this section already matches the preset.</p>
              : (
                <ul className="space-y-0.5 text-[11px]">
                  {pending.changes.map((c) => (
                    <li key={`${c.group}.${c.field}`}>
                      <strong>{GROUP_LABEL[c.group]} · {fieldLabel(c.field)}</strong>{' '}
                      {c.kind === 'added' ? `set to ${valueLabel(c.to)}`
                        : c.kind === 'removed' ? `back to default (was ${valueLabel(c.from)})`
                        : `${valueLabel(c.from)} → ${valueLabel(c.to)}`}
                    </li>
                  ))}
                </ul>
              )}
            {pending.dropped.length > 0 && (
              <p className="text-[11px]">
                {pending.dropped.length} of the preset’s settings do not apply to a {sectionLabel.toLowerCase()} and will be left out.
              </p>
            )}
            <p className="text-[11px]">A preset replaces the appearance groups outright; anything you set that it does not carry goes back to its default.</p>
            <div className="flex gap-2">
              <button type="button" className={btn} onClick={applyPending}>Apply the preset</button>
              <button type="button" className={btn} onClick={() => setPending(null)}>Cancel</button>
            </div>
          </div>
        )}

        {/* ── reset everything ────────────────────────────────────────── */}
        <div>
          {confirmReset ? (
            <div role="group" aria-label="Confirm reset" className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold">Clear all {set} appearance control{set === 1 ? '' : 's'}? The section’s content is untouched.</span>
              <button type="button" className={btn} onClick={() => { setConfirmReset(false); write(clearAllAppearance(section), [], 'Appearance reset to the site default.'); }}>Yes, reset</button>
              <button type="button" className={btn} onClick={() => setConfirmReset(false)}>Cancel</button>
            </div>
          ) : (
            <button type="button" className={btn} disabled={!set} onClick={() => setConfirmReset(true)}>
              <RotateCcw size={13} aria-hidden /> Reset the whole appearance
            </button>
          )}
        </div>

        {notice && <p role="status" className="text-[11px] text-stone-600 dark:text-stone-300">{notice}</p>}
      </div>
    </details>
  );
}
