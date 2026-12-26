'use client';

/**
 * SS-DEV-03E — content selection editor for the three non-article sections.
 *
 * One collapsed panel per section, beside the Data Fetcher panel that article
 * sections get. Everything it offers, the validator accepts and the resolver
 * honours: a control the chosen mode cannot use is not shown at all.
 *
 * Candidates come from the data the CMS already loads (sports, events,
 * editions, groups), so no new endpoint is needed, and only publicly eligible
 * entities are offered — a hidden event or a past edition can never be chosen
 * here, and the server rejects one anyway if it ever were.
 *
 * "Reset content selection" removes the stored `selection` object entirely, so
 * a reset section resolves exactly as it did before this batch. It touches
 * neither the appearance groups nor the heading configuration.
 */

import React from 'react';
import { useApp } from '../../../context/AppContext';
import { editionTiming } from '../../../lib/eventTiming';
import {
  EDITION_SORTS, EDITION_TIMINGS, EVENT_SCOPES, EVENT_SORTS, SELECTION_MODES, SPORT_SORTS,
  type EditionSelection, type EditionTimingChoice, type EventSelection, type HomepageConfig, type HomeSection,
  type SportSelection, type TimelineSelection,
} from '../../../lib/siteExperience/types';
import { EntityPicker, Select, Text, Toggle, inputClass, labelClass, type PickerOption } from './fields';
import { ContentPreview } from './SectionPreview';

type Selectable = Extract<HomeSection, { type: 'featuredEvents' | 'sportsGrid' | 'upcomingEditions' | 'editionTimeline' }>;
type AnySelection = EventSelection | SportSelection | EditionSelection | TimelineSelection;

const MAX_SELECTED = 24;
const opts = <T extends string>(values: readonly T[], labels: Record<T, string>): [string, string][] =>
  values.map((v): [string, string] => [v, labels[v]]);

const MODE_OPTIONS = opts(SELECTION_MODES, {
  auto: 'Automatic — fill from the query',
  manual: 'Manual — only the items I choose',
  mixed: 'Mixed — my items first, then fill',
});
const SPORT_MODE_OPTIONS = MODE_OPTIONS.filter(([v]) => v !== 'mixed');
const SCOPE_OPTIONS = opts(EVENT_SCOPES, { featured: 'Featured events only (default)', all: 'Any visible event' });
const EVENT_SORT_OPTIONS = opts(EVENT_SORTS, {
  featured: 'Featured first, then name (default)', name_az: 'Name A–Z', sport: 'By sport, then name',
  recent_edition: 'Most recent edition first', manual: 'My chosen order',
});
const SPORT_SORT_OPTIONS = opts(SPORT_SORTS, {
  curated: 'Curated order from Sports (default)', name_az: 'Name A–Z',
  most_articles: 'Most articles first', most_events: 'Most events first',
});
const EDITION_SORT_OPTIONS = opts(EDITION_SORTS, { soonest: 'Soonest first (default)', latest: 'Latest first', manual: 'My chosen order' });
/** SS-DEV-04D: which editions a timeline may place at all. */
const TIMING_LABELS: Record<EditionTimingChoice, string> = {
  past: 'Finished',
  ongoing: 'Running now',
  upcoming: 'Still ahead',
};
const FALLBACK_OPTIONS: [string, string][] = [
  ['backfill', 'Replace it from the query (default)'],
  ['leave_gap', 'Leave the gap'],
  ['hide_section', 'Hide the whole section'],
];

export function SectionContentEditor({ section, document, unsaved, onChange }: {
  section: HomeSection;
  document: HomepageConfig;
  unsaved: boolean;
  onChange: (s: HomeSection) => void;
}) {
  const { sports, events, editions, disciplines } = useApp();
  if (section.type !== 'featuredEvents' && section.type !== 'sportsGrid' && section.type !== 'upcomingEditions' && section.type !== 'editionTimeline') return null;
  const s = section as Selectable;
  const sel = (s.selection ?? {}) as Partial<AnySelection> & { mode?: string };
  const configured = s.selection ? Object.keys(s.selection).length : 0;
  const mode = sel.mode ?? 'auto';

  /** Writes one field, dropping it when cleared and the whole object when empty. */
  const set = (patch: Record<string, unknown>) => {
    const next: Record<string, unknown> = { ...(s.selection ?? {}), ...patch };
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete next[k];
    }
    // `mode` is the one required field: a selection without it means nothing,
    // so clearing back to automatic with nothing else set removes the object.
    const meaningful = Object.keys(next).filter((k) => k !== 'mode');
    const rest = { ...s } as Record<string, unknown>;
    delete rest.selection;
    if (!meaningful.length && (next.mode ?? 'auto') === 'auto') { onChange(rest as unknown as HomeSection); return; }
    onChange({ ...rest, selection: { ...next, mode: next.mode ?? 'auto' } } as unknown as HomeSection);
  };
  const reset = () => { const rest = { ...s } as Record<string, unknown>; delete rest.selection; onChange(rest as unknown as HomeSection); };

  // ── Candidates: publicly eligible entities only ────────────────────────
  const visibleSportSlugs = new Set(sports.filter((x) => x.isVisible).map((x) => x.slug));
  const sportOptions: PickerOption[] = sports.filter((x) => x.isVisible)
    .map((x) => ({ id: x.slug, label: x.name, detail: `/${x.slug}/` }));
  const groupOptions: PickerOption[] = disciplines.filter((d) => visibleSportSlugs.has(d.sportSlug))
    .map((d) => ({ id: d.slug, label: d.name, detail: sports.find((x) => x.slug === d.sportSlug)?.name ?? d.sportSlug }));
  const eligibleEvents = events.filter((e) => e.isVisible && visibleSportSlugs.has(e.sportSlug));
  const eventOptions: PickerOption[] = eligibleEvents
    .map((e) => ({ id: e.id, label: e.name, detail: `${sports.find((x) => x.slug === e.sportSlug)?.name ?? e.sportSlug}${e.featured ? ' · Featured' : ''}` }));
  const eventSlugOptions: PickerOption[] = eligibleEvents.map((e) => ({ id: e.slug, label: e.name, detail: sports.find((x) => x.slug === e.sportSlug)?.name ?? e.sportSlug }));
  const eligibleEditions = editions.filter((ed) => {
    const event = events.find((e) => e.sportSlug === ed.sportSlug && e.slug === ed.eventSlug);
    return !!event && event.isVisible && visibleSportSlugs.has(ed.sportSlug) && editionTiming(ed) === 'upcoming';
  });
  const editionOptions: PickerOption[] = eligibleEditions
    .map((ed) => ({ id: ed.id, label: ed.title, detail: `${sports.find((x) => x.slug === ed.sportSlug)?.name ?? ed.sportSlug} · ${ed.startDate ?? 'no start date'}` }));
  // SS-DEV-04D: a calendar is not restricted to what is still ahead — it shows
  // the month on screen, past months included — but an edition with no start
  // date cannot be placed on a calendar at all, so it is never offered.
  const timelineEditionOptions: PickerOption[] = editions
    .filter((ed) => {
      const event = events.find((e) => e.sportSlug === ed.sportSlug && e.slug === ed.eventSlug);
      return !!event && event.isVisible && visibleSportSlugs.has(ed.sportSlug) && !!ed.startDate;
    })
    .map((ed) => ({ id: ed.id, label: ed.title, detail: `${sports.find((x) => x.slug === ed.sportSlug)?.name ?? ed.sportSlug} · ${ed.startDate}` }));

  const hint = {
    featuredEvents: 'Which permanent events this section shows. With nothing set it shows the events flagged Featured, newest-looking first — exactly as before.',
    sportsGrid: 'Which sports this grid shows. With nothing set it shows every visible sport in the Sports admin order, unlimited — exactly as before.',
    upcomingEditions: 'Which upcoming editions this section shows. With nothing set it shows the soonest upcoming editions of visible events — exactly as before.',
    editionTimeline: 'Which editions the championship calendar may place. With nothing set it places every edition of a visible event under the month it starts in, newest month first on screen. The calendar is always chronological, so there is no ordering to choose here.',
  }[s.type];
  const noun = { featuredEvents: 'event', sportsGrid: 'sport', upcomingEditions: 'edition', editionTimeline: 'edition' }[s.type];
  const isTimeline = s.type === 'editionTimeline';
  const timing = (sel as TimelineSelection).timing ?? [];

  const empty = (sel as { emptyState?: { kind: string; text?: string } }).emptyState;

  return (
    <details data-section-content={s.type} className="min-w-0 rounded-xl border border-stone-300 dark:border-stone-700">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        Content selection
        <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
          {configured ? `${configured} control${configured === 1 ? '' : 's'} set` : 'Using the site default'}
        </span>
      </summary>
      <div className="space-y-4 border-t border-stone-200 p-4 dark:border-stone-800">
        <p className="text-xs text-stone-500 dark:text-stone-400">{hint}</p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select label="Selection mode" value={mode} onChange={(v) => set({ mode: v, ...(v === 'auto' ? { fallback: undefined, sort: (sel as { sort?: string }).sort === 'manual' ? undefined : (sel as { sort?: string }).sort } : {}) })}
            options={s.type === 'sportsGrid' ? SPORT_MODE_OPTIONS : MODE_OPTIONS} />
          {s.type === 'featuredEvents' && (
            <Select label="Event pool" value={(sel as EventSelection).scope ?? 'featured'} onChange={(v) => set({ scope: v === 'featured' ? undefined : v })} options={SCOPE_OPTIONS} />
          )}
          {mode !== 'manual' && !isTimeline && (
            <Select label="Order"
              value={(sel as { sort?: string }).sort ?? { featuredEvents: 'featured', sportsGrid: 'curated', upcomingEditions: 'soonest', editionTimeline: 'soonest' }[s.type]}
              onChange={(v) => set({ sort: v })}
              options={(s.type === 'featuredEvents' ? EVENT_SORT_OPTIONS : s.type === 'sportsGrid' ? SPORT_SORT_OPTIONS : EDITION_SORT_OPTIONS)
                // "My chosen order" needs chosen items to order.
                .filter(([v]) => v !== 'manual' || mode === 'mixed')} />
          )}
          {s.type === 'sportsGrid' && (
            <label className={labelClass}>Maximum tiles
              <input type="number" min={1} max={MAX_SELECTED} value={(sel as SportSelection).limit ?? ''} placeholder="No limit"
                onChange={(e) => set({ limit: e.target.value ? Number(e.target.value) : undefined })} className={inputClass} />
            </label>
          )}
          {s.type === 'upcomingEditions' && (
            <label className={labelClass}>Starting within (days)
              <input type="number" min={1} max={730} value={(sel as EditionSelection).withinDays ?? ''} placeholder="No limit"
                onChange={(e) => set({ withinDays: e.target.value ? Number(e.target.value) : undefined })} className={inputClass} />
            </label>
          )}
          {s.type === 'upcomingEditions' && (
            <label className={labelClass}>Starting on or after
              <input type="date" value={(sel as EditionSelection).fromDate ?? ''} onChange={(e) => set({ fromDate: e.target.value || undefined })} className={inputClass} />
            </label>
          )}
          {s.type === 'upcomingEditions' && (
            <label className={labelClass}>Starting on or before
              <input type="date" value={(sel as EditionSelection).toDate ?? ''} onChange={(e) => set({ toDate: e.target.value || undefined })} className={inputClass} />
            </label>
          )}
        </div>

        {isTimeline && (
          <fieldset className="min-w-0">
            <legend className={labelClass}>Which editions may appear</legend>
            <div className="mt-1 flex flex-wrap gap-4">
              {EDITION_TIMINGS.map((t) => (
                <label key={t} className="inline-flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={timing.length === 0 || timing.includes(t)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...new Set([...(timing.length ? timing : EDITION_TIMINGS), t])]
                        : (timing.length ? timing : EDITION_TIMINGS).filter((x) => x !== t);
                      // All three, or none left, means "no filter at all".
                      set({ timing: next.length === 0 || next.length === EDITION_TIMINGS.length ? undefined : next });
                    }} />
                  {TIMING_LABELS[t]}
                </label>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
              With all three ticked the calendar places every edition of the month on screen. Untick one to keep that kind out of every month.
            </p>
          </fieldset>
        )}

        {s.type === 'sportsGrid' && (
          <Toggle label="Hide sports with no published articles and no visible events"
            checked={!!(sel as SportSelection).hideEmpty} onChange={(hideEmpty) => set({ hideEmpty: hideEmpty || undefined })} />
        )}

        {/* ── Chosen items ─────────────────────────────────────────────── */}
        {mode !== 'auto' && (
          <>
            {s.type === 'featuredEvents' && (
              <EntityPicker label="Chosen events" noun="event" max={MAX_SELECTED} options={eventOptions}
                value={(sel as EventSelection).eventIds ?? []} onChange={(eventIds) => set({ eventIds })} />
            )}
            {s.type === 'sportsGrid' && (
              <EntityPicker label="Chosen sports" noun="sport" max={MAX_SELECTED} options={sportOptions}
                value={(sel as SportSelection).sportSlugs ?? []} onChange={(sportSlugs) => set({ sportSlugs })} />
            )}
            {s.type === 'upcomingEditions' && (
              <EntityPicker label="Chosen editions" noun="edition" max={MAX_SELECTED} options={editionOptions}
                value={(sel as EditionSelection).editionIds ?? []} onChange={(editionIds) => set({ editionIds })} />
            )}
            {isTimeline && (
              <>
                <EntityPicker label="Chosen editions" noun="edition" max={MAX_SELECTED} options={timelineEditionOptions}
                  value={(sel as TimelineSelection).editionIds ?? []} onChange={(editionIds) => set({ editionIds })} />
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  A chosen edition appears only in the month it starts in, and the calendar still orders it by date: choosing editions decides WHICH appear, never where they sit.
                </p>
              </>
            )}
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Only publicly visible {noun}s are offered{s.type === 'upcomingEditions' ? ', and only editions that are still upcoming' : isTimeline ? ', and only editions that have a start date to place them on' : ''}. A chosen {noun} that later stops qualifying is skipped, never shown.
            </p>
          </>
        )}

        {/* ── Filters, for the automatic query only ─────────────────────── */}
        {mode !== 'manual' && s.type === 'featuredEvents' && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <EntityPicker label="Only these sports" noun="sport" ordered={false} max={20} options={sportOptions}
              value={(sel as EventSelection).sports ?? []} onChange={(v) => set({ sports: v })} />
            <EntityPicker label="Only these groups" noun="group" ordered={false} max={20} options={groupOptions}
              value={(sel as EventSelection).groups ?? []} onChange={(v) => set({ groups: v })} />
          </div>
        )}
        {mode !== 'manual' && (s.type === 'upcomingEditions' || isTimeline) && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <EntityPicker label="Only these sports" noun="sport" ordered={false} max={20} options={sportOptions}
              value={(sel as EditionSelection).sports ?? []} onChange={(v) => set({ sports: v })} />
            <EntityPicker label="Only these events" noun="event" ordered={false} max={20} options={eventSlugOptions}
              value={(sel as EditionSelection).events ?? []} onChange={(v) => set({ events: v })} />
          </div>
        )}

        {/* ── Exclusions: always win, in every mode ────────────────────── */}
        <EntityPicker label={`Never show these ${noun}s`} noun={noun} ordered={false} max={MAX_SELECTED}
          options={s.type === 'featuredEvents' ? eventOptions : s.type === 'sportsGrid' ? sportOptions : isTimeline ? timelineEditionOptions : editionOptions}
          value={(sel as { exclude?: string[] }).exclude ?? []} onChange={(exclude) => set({ exclude })} />

        {/* ── Policies ─────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {mode !== 'auto' && s.type !== 'sportsGrid' && (
            <Select label={`If a chosen ${noun} cannot be shown`} value={(sel as EventSelection).fallback ?? 'backfill'}
              onChange={(v) => set({ fallback: v === 'backfill' ? undefined : v })} options={FALLBACK_OPTIONS} />
          )}
          <Select label={isTimeline ? 'If a month has nothing in it' : 'If the section ends up empty'} value={empty?.kind ?? (isTimeline ? 'default' : 'hide')}
            onChange={(v) => set({
              emptyState: v === 'message' ? { kind: 'message', text: empty?.text || 'Nothing to show right now.' }
                // Only a timeline stores `hide` explicitly: everywhere else hide
                // IS the absence of the field, which is how it has always been
                // stored, so an existing section keeps writing the same document.
                : v === 'hide' && isTimeline ? { kind: 'hide' }
                : undefined,
            })}
            options={isTimeline
              ? [['default', 'Keep the calendar and say the month is empty (default)'], ['message', 'Show my own message'], ['hide', 'Hide the whole calendar']]
              : [['hide', 'Hide the section (default)'], ['message', 'Show a short message']]} />
        </div>
        {empty?.kind === 'message' && (
          <Text label="Empty-state message" max={160} value={empty.text ?? ''} onChange={(text) => set({ emptyState: { kind: 'message', text } })} />
        )}

        {/* The resolved content, through the same authenticated resolve endpoint
            the Data Fetcher preview uses — no second resolver, no second route. */}
        <ContentPreview document={document} sectionId={s.id} unsaved={unsaved} />

        <div>
          <button type="button" onClick={reset} disabled={!configured}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-700">
            Reset content selection
          </button>
          <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
            Clears only the content selection. The section’s heading and appearance settings are left alone.
          </p>
        </div>
      </div>
    </details>
  );
}
