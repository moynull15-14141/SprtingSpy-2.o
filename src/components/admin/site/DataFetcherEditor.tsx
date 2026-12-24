'use client';

/**
 * The Data Fetcher editor (SS-DEV-02F, Batch 4): one reusable panel that
 * exposes every capability of the shared content resolver to editors.
 *
 * It edits one `ArticleSource` plus the section's `count`, which stays the only
 * content limit. Controls are split into a Basic group, always open, and a
 * collapsible Advanced group, so the common case stays as short as it was
 * before the advanced capabilities existed.
 *
 * Two rules this file keeps to deliberately:
 *   - Optional fields are REMOVED, not set to a default, when the editor turns
 *     them off. A section that uses no advanced capability therefore saves the
 *     same three-key document it always did, and "Reset advanced settings"
 *     restores exactly that shape.
 *   - Controls that cannot apply to the current selection mode are hidden, so
 *     an editor is never offered a setting that would do nothing.
 */

import React, { useId, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { SportGroupPicker } from '../SportGroupPicker';
import { selectableDisciplines } from '../DisciplineManager';
import {
  DEDUPE_POLICIES, FALLBACK_POLICIES, MANUAL_FILTERING, SOURCE_SORTS,
  type ArticleSource, type AutoSource, type DedupePolicy, type FallbackPolicy,
  type ManualFiltering, type SourceFilters, type SourceSort,
} from '../../../lib/siteExperience/types';
import { ArticlePicker, RowControls, Select, Text, iconBtn, inputClass, labelClass, move } from './fields';

const box = 'space-y-3 rounded-lg bg-stone-50 p-3 dark:bg-stone-900/60';
const addBtn = 'inline-flex items-center gap-1.5 rounded-lg border border-dashed border-stone-400 px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:border-amber-500 hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-600 dark:text-stone-200';
const hint = 'text-[11px] leading-snug text-stone-500 dark:text-stone-400';

/** Applies changes, DELETING any key set to undefined so the saved document keeps its legacy shape. */
function patch(source: ArticleSource, changes: Partial<Record<keyof ArticleSource, unknown>>): ArticleSource {
  const next = { ...source } as Record<string, unknown>;
  for (const [k, v] of Object.entries(changes)) { if (v === undefined) delete next[k]; else next[k] = v; }
  return next as unknown as ArticleSource;
}
/** Same, for one group of filters or exclusions: an empty group is removed entirely. */
function subPatch<T extends object>(current: T | undefined, key: string, listOrValue: unknown): T | undefined {
  const next = { ...(current ?? {}) } as Record<string, unknown>;
  const empty = listOrValue === undefined || listOrValue === '' || (Array.isArray(listOrValue) && !listOrValue.length);
  if (empty) delete next[key]; else next[key] = listOrValue;
  return Object.keys(next).length ? (next as T) : undefined;
}

// ── Small shared controls ──

function Fieldset({ legend, children, help }: { legend: string; children: React.ReactNode; help?: string }) {
  return (
    <fieldset className="rounded-lg border border-stone-200 p-3 dark:border-stone-800">
      <legend className="px-1 text-[11px] font-bold uppercase tracking-wide text-stone-600 dark:text-stone-300">{legend}</legend>
      {help && <p className={`mb-2 ${hint}`}>{help}</p>}
      <div className="space-y-3">{children}</div>
    </fieldset>
  );
}

function Describe({ children }: { children: React.ReactNode }) {
  return <p className={hint}>{children}</p>;
}

/** A labelled select whose option list carries a description under it. */
function Policy<T extends string>({ label, value, fallbackValue, options, help, onChange }: {
  label: string; value: T | undefined; fallbackValue: T; options: [T, string, string][]; help?: string; onChange: (v: T | undefined) => void;
}) {
  const current = value ?? fallbackValue;
  const described = options.find(([v]) => v === current)?.[2];
  return (
    <div>
      <Select<T> label={label} value={current} options={options.map(([v, l]) => [v, l] as [T, string])}
        onChange={(v) => onChange(v === fallbackValue ? undefined : v)} />
      {described && <Describe>{described}</Describe>}
      {help && <Describe>{help}</Describe>}
    </div>
  );
}

function NumberField({ label, value, placeholder, min, max, onChange, help }: {
  label: string; value: number | undefined; placeholder: string; min: number; max: number; onChange: (v: number | undefined) => void; help?: string;
}) {
  return (
    <div>
      <label className={labelClass}>{label}
        <input type="number" min={min} max={max} value={value ?? ''} placeholder={placeholder}
          onChange={(e) => { const raw = e.target.value.trim(); onChange(raw === '' ? undefined : Math.max(min, Math.min(max, Number(raw) || min))); }}
          className={`${inputClass} w-28`} />
      </label>
      {help && <Describe>{help}</Describe>}
    </div>
  );
}

/** A date-only field; the resolver reads these as ISO dates. */
function DateField({ label, value, onChange, help }: { label: string; value: string | undefined; onChange: (v: string | undefined) => void; help?: string }) {
  return (
    <div>
      <label className={labelClass}>{label}
        <input type="date" value={value ? value.slice(0, 10) : ''}
          onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T00:00:00Z`).toISOString() : undefined)} className={inputClass} />
      </label>
      {help && <Describe>{help}</Describe>}
    </div>
  );
}

export type Option = { value: string; label: string; group?: string };

/**
 * Several entities chosen from a named list: chips for what is chosen, a
 * filterable picker to add more. Editors never type an id or a slash-encoded
 * reference — the stored value comes from the entity they chose.
 */
function ChipPicker({ label, help, options, value, onChange, max = 20, emptyNote }: {
  label: string; help?: string; options: Option[]; value: string[]; onChange: (v: string[]) => void; max?: number; emptyNote?: string;
}) {
  const [q, setQ] = useState('');
  const listId = useId();
  const labelOf = (v: string) => options.find((o) => o.value === v)?.label ?? v;
  const known = new Set(options.map((o) => o.value));
  const remaining = options.filter((o) => !value.includes(o.value) && (!q.trim() || o.label.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <div className="space-y-1.5">
      <span className={labelClass}>{label} {value.length > 0 && <span className="font-normal text-stone-500 dark:text-stone-400">({value.length}/{max})</span>}</span>
      {help && <Describe>{help}</Describe>}
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <li key={v} className="inline-flex max-w-full items-center gap-1 rounded-full border border-stone-300 bg-white py-0.5 pl-2.5 pr-1 text-[11px] font-semibold dark:border-stone-700 dark:bg-stone-950">
              <span className={`min-w-0 truncate ${known.has(v) ? '' : 'text-rose-700 dark:text-rose-300'}`}>{labelOf(v)}{known.has(v) ? '' : ' (no longer exists)'}</span>
              <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${labelOf(v)} from ${label}`}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full text-stone-500 hover:bg-stone-200 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:hover:bg-stone-800">×</button>
            </li>
          ))}
        </ul>
      ) : emptyNote ? <Describe>{emptyNote}</Describe> : null}
      {value.length < max && (
        <div className="flex flex-wrap items-center gap-1.5">
          {options.length > 12 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" aria-label={`Filter ${label}`} aria-controls={listId} className={`${inputClass} mt-0 w-32`} />}
          <select id={listId} value="" aria-label={`Add to ${label}`} className={`${inputClass} mt-0 w-full min-w-0 sm:max-w-[16rem]`}
            onChange={(e) => { if (e.target.value) { onChange([...value, e.target.value]); setQ(''); } }}>
            <option value="">{remaining.length ? '— add —' : 'nothing left to add'}</option>
            {remaining.map((o) => <option key={o.value} value={o.value}>{o.group ? `${o.group} · ${o.label}` : o.label}</option>)}
          </select>
          {value.length > 0 && <button type="button" onClick={() => onChange([])} className={addBtn}><Trash2 size={12} /> Clear</button>}
        </div>
      )}
    </div>
  );
}

// ── Automatic sources ──

const autoRefLabel = (a: AutoSource, names: { sport: Map<string, string>; event: Map<string, string>; group: Map<string, string> }) => {
  if (a.kind === 'latest') return 'Latest articles (whole site)';
  if (a.kind === 'type') return `Category: ${a.value}`;
  if (a.kind === 'event') return `Event: ${names.event.get(a.value) ?? a.value}`;
  const [sport, group] = a.value.split('/');
  return group ? `Group: ${names.group.get(a.value) ?? group} (${names.sport.get(sport) ?? sport})` : `Sport: ${names.sport.get(sport) ?? sport}`;
};

/** One automatic source's own fields. */
function SourceRow({ value, onChange }: { value: AutoSource; onChange: (v: AutoSource) => void }) {
  const { sports, events, articleTypes, disciplines } = useApp();
  const types = articleTypes.filter((t) => t.isActive || (value.kind === 'type' && t.name === value.value)).map((t) => t.name);
  const setKind = (kind: AutoSource['kind']) => onChange(kind === 'latest' ? { kind } : {
    kind,
    value: kind === 'type' ? types[0] ?? '' : kind === 'sport' ? sports[0]?.slug ?? '' : events[0] ? `${events[0].sportSlug}/${events[0].slug}` : '',
  } as AutoSource);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Select label="Source" value={value.kind} onChange={setKind}
        options={[['latest', 'Latest articles'], ['sport', 'Latest from a sport or group'], ['event', 'Latest from an event'], ['type', 'Latest in a category']]} />
      {value.kind === 'sport' && (
        <div className={labelClass}>Sport / Group
          <SportGroupPicker className="mt-1 font-normal" label="Sport or group" sports={sports} groups={disciplines}
            sportSlug={value.value.split('/')[0]} groupSlug={value.value.split('/')[1] ?? ''}
            onChange={(sport, group) => onChange({ kind: 'sport', value: group ? `${sport}/${group}` : sport })} />
        </div>
      )}
      {value.kind === 'event' && <Select label="Event" value={value.value} onChange={(v) => onChange({ kind: 'event', value: v })} options={events.map((e) => [`${e.sportSlug}/${e.slug}`, e.name] as [string, string])} />}
      {value.kind === 'type' && <Select label="Category" value={value.value} onChange={(v) => onChange({ kind: 'type', value: v })} options={types.map((t) => [t, t] as [string, string])} />}
    </div>
  );
}

/**
 * The list of automatic sources. One source is stored on `auto` alone, which is
 * the shape every document used before several sources existed; two or more also
 * fill `sources`, which the resolver reads as OR.
 */
function SourceList({ value, onChange, label }: { value: ArticleSource; onChange: (v: ArticleSource) => void; label: string }) {
  const { sports, events, disciplines } = useApp();
  const names = {
    sport: new Map(sports.map((s) => [s.slug, s.name])),
    event: new Map(events.map((e) => [`${e.sportSlug}/${e.slug}`, e.name])),
    group: new Map(disciplines.map((d) => [`${d.sportSlug}/${d.slug}`, d.name])),
  };
  const list: AutoSource[] = value.sources?.length ? value.sources : [value.auto];
  const commit = (next: AutoSource[]) => onChange(patch(value, { auto: next[0], sources: next.length > 1 ? next : undefined }));
  return (
    <div className="space-y-2">
      <span className={labelClass}>{label}</span>
      {list.length > 1 && <Describe>Articles from any of these sources qualify. Add a second source instead of creating a second section.</Describe>}
      <ol className="space-y-2">
        {list.map((a, i) => (
          <li key={i} className="rounded-lg border border-stone-200 bg-white p-2 dark:border-stone-800 dark:bg-stone-950">
            <div className="mb-1.5 flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-stone-600 dark:text-stone-300">{list.length > 1 ? `${i + 1}. ` : ''}{autoRefLabel(a, names)}</span>
              {list.length > 1 && <RowControls index={i} count={list.length} label="source" onMove={(to) => commit(move(list, i, to))} onRemove={() => commit(list.filter((_, j) => j !== i))} />}
            </div>
            <SourceRow value={a} onChange={(next) => commit(list.map((x, j) => (j === i ? next : x)))} />
          </li>
        ))}
      </ol>
      {list.length < 8 && <button type="button" className={addBtn} onClick={() => commit([...list, { kind: 'latest' }])}><Plus size={12} /> Add another source</button>}
    </div>
  );
}

// ── The editor ──

const SORT_LABEL: Record<SourceSort, [string, string]> = {
  newest: ['Newest first', 'Most recently published first. The long-standing default.'],
  oldest: ['Oldest first', 'Earliest published first.'],
  recently_updated: ['Recently updated first', 'Ordered by when the article was last edited, not when it was published.'],
  title_az: ['Title A–Z', 'Alphabetical by headline.'],
  manual: ['My chosen order', 'The chosen articles keep the order below. Any automatic articles follow, newest first.'],
};
const DEDUPE_LABEL: Record<DedupePolicy, [string, string]> = {
  page: ['Never repeat anything already on the page', 'Skips articles shown by a section above, and stops sections below from repeating this one. The default.'],
  section: ['May repeat earlier sections, but not be repeated', 'This section can show an article that appeared above it; sections below will not show it again.'],
  none: ['Independent of the rest of the page', 'Ignores what other sections show and does not affect them. An article can appear in two sections; it still never appears twice inside this one.'],
};
const FALLBACK_LABEL: Record<FallbackPolicy, [string, string]> = {
  backfill: ['Fill the gap automatically', 'If a chosen article cannot be shown, the automatic source stands in for it. The default.'],
  leave_gap: ['Show fewer articles', 'If a chosen article cannot be shown, the section simply shows one fewer.'],
  hide_section: ['Hide the whole section', 'If the section cannot fill every slot it asked for, it does not appear at all — and shows no empty-state message.'],
};
const MANUAL_FILTER_LABEL: Record<ManualFiltering, [string, string]> = {
  independent: ['Always show my chosen articles', 'Filters narrow the automatic source only, so a chosen article is never dropped for falling outside them. The default.'],
  strict: ['Chosen articles must match the filters too', 'A chosen article is dropped unless it also matches this section\u2019s sources and filters. Exclusions and public visibility always apply either way.'],
};

export function DataFetcherEditor({ value, onChange, count, onCount, countLabel, countMax, countMin = 1 }: {
  value: ArticleSource;
  onChange: (v: ArticleSource) => void;
  count: number;
  onCount: (v: number) => void;
  countLabel: string;
  countMax: number;
  countMin?: number;
}) {
  const { sports, events, editions, authors, articleTypes, disciplines } = useApp();
  const [advanced, setAdvanced] = useState(false);
  const f = value.filters;
  const x = value.exclude;
  const manualUsed = value.mode !== 'auto';
  const autoUsed = value.mode !== 'manual';

  const setFilters = (key: keyof SourceFilters, v: unknown) => onChange(patch(value, { filters: subPatch(f, key, v) }));
  const setExclude = (key: string, v: unknown) => onChange(patch(value, { exclude: subPatch(x, key, v) }));
  const advancedKeys = (['sources', 'filters', 'exclude', 'sort', 'offset', 'dedupe', 'fallback', 'emptyState', 'manualFiltering'] as const).filter((k) => k in value);

  // Entity option lists. Events and editions narrow to the sports and events
  // already chosen, so the lists stay short and the combinations make sense.
  const sportOptions: Option[] = sports.map((s) => ({ value: s.slug, label: s.name }));
  // Every sport's selectable groups, plus any already chosen here even if retired.
  const chosenGroups = new Set(f?.groups ?? []);
  const groupOptions: Option[] = sports.flatMap((s) =>
    selectableDisciplines(disciplines, s.slug).concat(disciplines.filter((d) => d.sportSlug === s.slug && !d.isActive && chosenGroups.has(`${d.sportSlug}/${d.slug}`)))
      .map((d) => ({ value: `${d.sportSlug}/${d.slug}`, label: d.name, group: s.name })));
  const eventPool = events.filter((e) => !f?.sports?.length || f.sports.includes(e.sportSlug));
  const eventOptions: Option[] = eventPool.map((e) => ({ value: `${e.sportSlug}/${e.slug}`, label: e.name, group: sports.find((s) => s.slug === e.sportSlug)?.name }));
  const editionPool = editions.filter((ed) => (f?.events?.length ? f.events.includes(`${ed.sportSlug}/${ed.eventSlug}`) : !f?.sports?.length || f.sports.includes(ed.sportSlug)));
  const editionOptions: Option[] = editionPool.map((ed) => ({ value: `${ed.sportSlug}/${ed.eventSlug}/${ed.year}`, label: ed.title || `${ed.year} ${ed.eventSlug}`, group: events.find((e) => e.sportSlug === ed.sportSlug && e.slug === ed.eventSlug)?.name }));
  const typeOptions: Option[] = articleTypes.filter((t) => t.isActive).map((t) => ({ value: t.name, label: t.name }));
  const authorOptions: Option[] = authors.map((a) => ({ value: a.id, label: a.name }));
  const allEventOptions: Option[] = events.map((e) => ({ value: `${e.sportSlug}/${e.slug}`, label: e.name, group: sports.find((s) => s.slug === e.sportSlug)?.name }));

  const dateError = f?.publishedAfter && f?.publishedBefore && Date.parse(f.publishedAfter) >= Date.parse(f.publishedBefore)
    ? 'The “published before” date must be later than the “published after” date.' : '';

  return (
    <div className={`${box} min-w-0`}>
      {/* ── Basic ── */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="How articles are chosen" value={value.mode}
          onChange={(mode) => onChange(patch(value, {
            mode,
            // Settings that only mean something with chosen articles are
            // removed when the mode no longer has any, so nothing invalid is saved.
            ...(mode === 'auto' ? { manualFiltering: undefined, ...(value.sort === 'manual' ? { sort: undefined } : {}) } : {}),
          }))}
          options={[['auto', 'Automatically'], ['manual', 'I choose every article'], ['mixed', 'My chosen articles first, then automatic']]} />
        <label className={labelClass}>{countLabel}
          <input type="number" min={countMin} max={countMax} value={count} className={`${inputClass} w-24`}
            onChange={(e) => onCount(Math.max(countMin, Math.min(countMax, Number(e.target.value) || countMin)))} />
        </label>
      </div>
      <Describe>{countLabel} is the only limit on how much this section shows.</Describe>

      {manualUsed && <ArticlePicker label="Chosen articles" value={value.articleIds} max={countMax} onChange={(articleIds) => onChange({ ...value, articleIds })} />}

      {(autoUsed || value.mode === 'manual') && (
        <SourceList value={value} onChange={onChange} label={value.mode === 'manual' ? 'Source used if a chosen article is unavailable' : 'Automatic source'} />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Select<SourceSort> label="Order" value={value.sort ?? 'newest'}
            options={SOURCE_SORTS.filter((s) => s !== 'manual' || manualUsed).map((s) => [s, SORT_LABEL[s][0]] as [SourceSort, string])}
            onChange={(sort) => onChange(patch(value, { sort: sort === 'newest' ? undefined : sort }))} />
          <Describe>{SORT_LABEL[value.sort ?? 'newest'][1]}</Describe>
        </div>
        <NumberField label="Skip the first" value={value.offset} placeholder="0" min={0} max={50}
          onChange={(offset) => onChange(patch(value, { offset: offset ? offset : undefined }))}
          help={`Skips this many automatic articles before filling the section — for a second section that continues where another left off.${value.mode === 'manual' ? ' Applies to the fallback source.' : ''}`} />
      </div>

      {/* ── Advanced ── */}
      <details data-fetcher-advanced open={advanced} onToggle={(e) => setAdvanced((e.currentTarget as HTMLDetailsElement).open)} className="rounded-lg border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950">
        <summary className="cursor-pointer select-none rounded-lg px-3 py-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
          Advanced{advancedKeys.length > 0 && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900 dark:bg-amber-950 dark:text-amber-300">{advancedKeys.length} in use</span>}
        </summary>
        <div className="space-y-3 border-t border-stone-200 p-3 dark:border-stone-800">

          <Fieldset legend="Narrow the automatic source" help="Within one list the choices are combined with “or”. Separate lists are combined with “and”: a sport AND a category means both must match. Leave a list empty to not narrow by it.">
            <ChipPicker label="Sports" options={sportOptions} value={f?.sports ?? []} onChange={(v) => setFilters('sports', v)} />
            <ChipPicker label="Groups" options={groupOptions} value={f?.groups ?? []} onChange={(v) => setFilters('groups', v)}
              help="A group of a sport, with the same membership as its own landing page." />
            <ChipPicker label="Events" options={eventOptions} value={f?.events ?? []} onChange={(v) => setFilters('events', v)}
              help={f?.sports?.length ? 'Showing only events of the sports chosen above.' : undefined} />
            <ChipPicker label="Event editions" options={editionOptions} value={f?.editions ?? []} onChange={(v) => setFilters('editions', v)}
              help={f?.events?.length ? 'Showing only editions of the events chosen above.' : 'Choose events above to shorten this list.'} />
            <ChipPicker label="Categories" options={typeOptions} value={f?.articleTypes ?? []} onChange={(v) => setFilters('articleTypes', v)} />
            <ChipPicker label="Authors" options={authorOptions} value={f?.authors ?? []} onChange={(v) => setFilters('authors', v)} />
            <div className="grid gap-3 sm:grid-cols-3">
              <DateField label="Published after" value={f?.publishedAfter} onChange={(v) => setFilters('publishedAfter', v)} />
              <DateField label="Published before" value={f?.publishedBefore} onChange={(v) => setFilters('publishedBefore', v)} />
              <NumberField label="Published in the last … days" value={f?.publishedWithinDays} placeholder="any" min={1} max={3650}
                onChange={(v) => setFilters('publishedWithinDays', v)} help="A rolling window, applied on top of any fixed dates above." />
            </div>
            {dateError && <p role="alert" className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">{dateError}</p>}
            {f && <button type="button" className={addBtn} onClick={() => onChange(patch(value, { filters: undefined }))}><RotateCcw size={12} /> Clear all filters</button>}
          </Fieldset>

          <Fieldset legend="Never show" help="Exclusions are absolute: they override the automatic source and the chosen articles alike, in every mode.">
            <ArticlePicker label="Excluded articles" value={x?.articleIds ?? []} max={12} onChange={(v) => setExclude('articleIds', v)} />
            <ChipPicker label="Excluded sports" options={sportOptions} value={x?.sports ?? []} onChange={(v) => setExclude('sports', v)} />
            <ChipPicker label="Excluded events" options={allEventOptions} value={x?.events ?? []} onChange={(v) => setExclude('events', v)}
              help="Articles with no event of their own are unaffected." />
            <ChipPicker label="Excluded categories" options={typeOptions} value={x?.articleTypes ?? []} onChange={(v) => setExclude('articleTypes', v)} />
            {x && <button type="button" className={addBtn} onClick={() => onChange(patch(value, { exclude: undefined }))}><RotateCcw size={12} /> Clear all exclusions</button>}
          </Fieldset>

          <Fieldset legend="Behaviour">
            <Policy<DedupePolicy> label="Repeats elsewhere on the page" value={value.dedupe} fallbackValue="page"
              options={DEDUPE_POLICIES.map((p) => [p, DEDUPE_LABEL[p][0], DEDUPE_LABEL[p][1]] as [DedupePolicy, string, string])}
              onChange={(dedupe) => onChange(patch(value, { dedupe }))} />
            <Policy<FallbackPolicy> label="When the section cannot be filled" value={value.fallback} fallbackValue="backfill"
              options={FALLBACK_POLICIES.map((p) => [p, FALLBACK_LABEL[p][0], FALLBACK_LABEL[p][1]] as [FallbackPolicy, string, string])}
              onChange={(fallback) => onChange(patch(value, { fallback }))}
              help={value.mode === 'mixed' ? 'In this mode the automatic source fills the remaining slots by design; this setting governs only what happens to a chosen article that cannot be shown.' : undefined} />
            {manualUsed && (
              <Policy<ManualFiltering> label="Do filters apply to my chosen articles?" value={value.manualFiltering} fallbackValue="independent"
                options={MANUAL_FILTERING.map((p) => [p, MANUAL_FILTER_LABEL[p][0], MANUAL_FILTER_LABEL[p][1]] as [ManualFiltering, string, string])}
                onChange={(manualFiltering) => onChange(patch(value, { manualFiltering }))} />
            )}
          </Fieldset>

          <Fieldset legend="When there is nothing to show">
            <Select label="Empty section" value={value.emptyState?.kind ?? 'hide'}
              options={[['hide', 'Leave the section out of the page'], ['message', 'Show a short message instead']]}
              onChange={(kind) => onChange(patch(value, { emptyState: kind === 'hide' ? undefined : { kind: 'message', text: value.emptyState?.kind === 'message' ? value.emptyState.text : 'No stories here yet. Check back soon.' } }))} />
            {value.emptyState?.kind === 'message' && (
              <Text label="Message" value={value.emptyState.text} max={160}
                onChange={(text) => onChange(patch(value, { emptyState: { kind: 'message', text } }))} />
            )}
            <Describe>“Hide the whole section” above takes precedence: a section hidden that way never shows this message.</Describe>
          </Fieldset>

          {advancedKeys.length > 0 && (
            <button type="button" className={addBtn} onClick={() => onChange({ mode: value.mode, auto: value.auto, articleIds: value.articleIds })}>
              <RotateCcw size={12} /> Reset advanced settings to the simple default
            </button>
          )}
        </div>
      </details>
    </div>
  );
}
