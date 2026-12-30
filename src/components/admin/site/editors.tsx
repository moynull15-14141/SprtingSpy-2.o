'use client';

/** Area editors for the Site Experience Control Center (PHASE F.1). Each edits one draft document. */

import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { pagePath } from '../../../lib/pages';
import { IntroAppearanceEditor } from './IntroAppearanceEditor';
import { SportGroupPicker } from '../SportGroupPicker';
import {
  BLOCK_PLACEMENTS, SOCIAL_PLATFORMS,
  type AnnouncementsConfig, type ArticleSource, type AutoSource, type BlocksConfig, type FooterConfig, type GlobalBlock,
  type HomeSection, type HomepageConfig, type NavItem, type NavigationConfig, type SocialPlatform,
} from '../../../lib/siteExperience/types';
import { ArticlePicker, DateTimeField, LinkFields, Pill, RowControls, Select, Text, Toggle, iconBtn, inputClass, labelClass, move, newId } from './fields';
import { DataFetcherEditor } from './DataFetcherEditor';
import { SectionPreview } from './SectionPreview';
import { SectionAppearanceEditor } from './SectionAppearanceEditor';
import { SectionHeaderEditor } from './SectionHeaderEditor';
import { SectionDesignEditor } from './SectionDesignEditor';
import { SectionContentEditor } from './SectionContentEditor';
import { SectionPresetPicker } from './SectionPresetPicker';
import { HomepageVisualPreview } from './HomepageVisualPreview';
import { SectionAppearanceToolbar, useAppearanceClipboard } from './SectionAppearanceToolbar';
import { GlobalBlockPreview } from './GlobalBlockPreview';
import { HeaderAppearanceEditor } from './HeaderAppearanceEditor';
import { FooterAppearanceEditor } from './FooterAppearanceEditor';
import { BlockAppearanceEditor } from './BlockAppearanceEditor';
import { useCustomPresets } from './useCustomPresets';
import { duplicateSection } from '../../../lib/siteExperience/appearance';
import { STATUS_LABEL, STATUS_TONE, itemStatus } from '../../../lib/siteExperience/editorStatus';
import { useHomepagePreview } from './SectionPreview';

const card = 'rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-950';
const addBtn = 'inline-flex items-center gap-1.5 rounded-lg border border-dashed border-stone-400 px-3 py-2 text-xs font-semibold text-stone-700 hover:border-amber-500 hover:text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-stone-600 dark:text-stone-200';

// ── Homepage ──
const SECTION_LABEL: Record<HomeSection['type'], string> = {
  intro: 'Intro banner', featured: 'Hero / top stories', articles: 'Article list', featuredEvents: 'Featured events',
  sportsGrid: 'Explore by sport', upcomingEditions: 'Upcoming editions', editionTimeline: 'Championship timeline',
  block: 'Global block', adSlot: 'Ad placement',
};
const autoLabel = (a: AutoSource) => (a.kind === 'latest' ? 'Latest articles' : `${a.kind === 'type' ? 'Category' : a.kind === 'sport' ? (a.value.includes('/') ? 'Group' : 'Sport') : 'Event'}: ${a.value}`);

function newSection(type: HomeSection['type']): HomeSection {
  const id = newId(type.toLowerCase());
  const source: ArticleSource = { mode: 'auto', auto: { kind: 'latest' }, articleIds: [] };
  switch (type) {
    case 'intro': return { id, type, enabled: true, eyebrow: '', title: 'New intro', text: '', primaryCta: null, secondaryCta: null };
    case 'featured': return { id, type, enabled: true, label: 'Top stories', layout: 'lead-grid', source: { ...source, mode: 'manual' }, count: 4 };
    case 'articles': return { id, type, enabled: true, eyebrow: '', title: 'New section', layout: 'grid', source, count: 4, moreLink: null };
    case 'featuredEvents': return { id, type, enabled: true, eyebrow: '', title: 'Featured events', count: 4 };
    case 'sportsGrid': return { id, type, enabled: true, eyebrow: '', title: 'Explore by sport' };
    case 'upcomingEditions': return { id, type, enabled: true, eyebrow: '', title: 'Upcoming editions', count: 3 };
    // SS-DEV-04D: a new timeline starts on the current month, automatic, with
    // no timing filter — every eligible edition of the month on screen.
    case 'editionTimeline': return { id, type, enabled: true, eyebrow: '', title: 'Championship calendar', count: 6 };
    case 'block': return { id, type, enabled: true, blockId: '' };
    case 'adSlot': return { id, type, enabled: true, slot: 'HOMEPAGE_MIDDLE' };
  }
}

function Count({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return <label className={labelClass}>{label}<input type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))} className={`${inputClass} w-24`} /></label>;
}

function SectionFields({ s, set, blocks, document, unsaved }: { s: HomeSection; set: (s: HomeSection) => void; blocks: GlobalBlock[]; document: HomepageConfig; unsaved: boolean }) {
  switch (s.type) {
    case 'intro': return (
      <div className="grid grid-cols-1 gap-3">
        <Text label="Eyebrow (use ' · ' to split into two parts)" value={s.eyebrow} max={120} onChange={(eyebrow) => set({ ...s, eyebrow })} />
        <Text label="Headline" value={s.title} max={200} onChange={(title) => set({ ...s, title })} />
        <Text label="Text" value={s.text} max={600} multiline onChange={(text) => set({ ...s, text })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <LinkFields label="Primary button" optional value={s.primaryCta} onChange={(primaryCta) => set({ ...s, primaryCta })} />
          <LinkFields label="Secondary button" optional value={s.secondaryCta} onChange={(secondaryCta) => set({ ...s, secondaryCta })} />
        </div>
        <IntroAppearanceEditor section={s} onChange={set} />
      </div>
    );
    case 'featured': return (
      <div className="grid grid-cols-1 gap-3">
        <Text label="Label (optional)" value={s.label} max={60} onChange={(label) => set({ ...s, label })} />
        <Select label="Hero layout" value={s.layout ?? 'lead-grid'} onChange={(layout) => set({ ...s, layout })} options={[['lead-grid', 'Lead story with secondary stories'], ['grid', 'Equal story cards']]} />
        <DataFetcherEditor value={s.source} onChange={(source) => set({ ...s, source })}
          count={s.count} onCount={(count) => set({ ...s, count })} countLabel="Stories (1 main + up to 3)" countMax={4} />
        <SectionPreview document={document} sectionId={s.id} unsaved={unsaved} />
      </div>
    );
    case 'articles': return (
      <div className="grid grid-cols-1 gap-3">
        <div className="grid gap-3 sm:grid-cols-2"><Text label="Eyebrow" value={s.eyebrow} max={80} onChange={(eyebrow) => set({ ...s, eyebrow })} /><Text label="Title" value={s.title} max={120} onChange={(title) => set({ ...s, title })} /></div>
        <Select label="Layout" value={s.layout} onChange={(layout) => set({ ...s, layout })} options={[['lead-grid', 'Lead story + grid + list'], ['grid', 'Card grid'], ['list', 'Compact list']]} />
        <DataFetcherEditor value={s.source} onChange={(source) => set({ ...s, source })}
          count={s.count} onCount={(count) => set({ ...s, count })} countLabel="Articles" countMax={12} />
        <LinkFields label="'View all' link" optional value={s.moreLink} onChange={(moreLink) => set({ ...s, moreLink })} />
        <SectionPreview document={document} sectionId={s.id} unsaved={unsaved} />
      </div>
    );
    case 'featuredEvents': case 'upcomingEditions': return (
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Text label="Eyebrow" value={s.eyebrow} max={80} onChange={(eyebrow) => set({ ...s, eyebrow })} />
        <Text label="Title" value={s.title} max={120} onChange={(title) => set({ ...s, title })} />
        <Count label="Items" value={s.count} min={1} max={12} onChange={(count) => set({ ...s, count } as HomeSection)} />
      </div>
    );
    case 'editionTimeline': return (
      <div className="grid grid-cols-1 gap-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Text label="Eyebrow" value={s.eyebrow} max={80} onChange={(eyebrow) => set({ ...s, eyebrow })} />
          <Text label="Title" value={s.title} max={120} onChange={(title) => set({ ...s, title })} />
          <Count label="Editions per month" value={s.count} min={1} max={12} onChange={(count) => set({ ...s, count } as HomeSection)} />
        </div>
        <p className="text-[11px] text-stone-500 dark:text-stone-400">The timeline shows one month at a time, starting on the current month, and places each edition under the month it STARTS in. Visitors move between months with the month track; the archive link beside the heading is set under &ldquo;Header&rdquo; and points at /events/ unless you change it.</p>
      </div>
    );
    case 'sportsGrid': return (
      <div className="grid gap-3 sm:grid-cols-2"><Text label="Eyebrow" value={s.eyebrow} max={80} onChange={(eyebrow) => set({ ...s, eyebrow })} /><Text label="Title" value={s.title} max={120} onChange={(title) => set({ ...s, title })} /></div>
    );
    case 'block': return (
      <div className="space-y-3">
        <Select label="Block (only blocks placed on the homepage appear)" value={s.blockId} onChange={(blockId) => set({ ...s, blockId })} options={[['', '— choose —'], ...blocks.map((b): [string, string] => [b.id, `${b.name}${b.placements.includes('homepage') ? '' : ' (not placed on homepage)'}`])]} />
        {/* SS-DEV-04E: how this placement presents the block. The block's own
            heading, text and call to action stay in Global Blocks; only the
            dress and the eyebrow above it belong to the placement. */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Presentation"
            value={s.presentation ?? ''}
            onChange={(v) => { const { presentation: _drop, ...rest } = s; set(v === 'editorial' ? { ...rest, presentation: 'editorial' } : rest); }}
            options={[['', 'Default (panel)'], ['editorial', 'Signature Editorial statement']]}
          />
          <Text label="Eyebrow (optional)" value={s.eyebrow ?? ''} max={80} onChange={(v) => { const { eyebrow: _drop, ...rest } = s; set(v ? { ...rest, eyebrow: v } : rest); }} />
        </div>
        <p className="text-[11px] text-stone-500 dark:text-stone-400">The Signature Editorial statement sets the block’s heading in the display serif over hairline rules, with the eyebrow above it. The block’s wording is edited in Global Blocks.</p>
        {/* SS-DEV-04X-P02 §7: this placement's override of the block's dress. */}
        <BlockAppearanceEditor scope="placement" value={s.appearance} hasCta={blocks.find((b) => b.id === s.blockId)?.type === 'cta'}
          inherited={blocks.find((b) => b.id === s.blockId)?.appearance}
          onChange={(appearance) => { const { appearance: _drop, ...rest } = s; set(appearance ? { ...rest, appearance } : rest); }} />
      </div>
    );
    case 'adSlot': return (
      <div className="space-y-2">
        <Select label="Ad placement" value={s.slot} onChange={(slot) => set({ ...s, slot })} options={[['HOMEPAGE_TOP', 'Homepage top'], ['HOMEPAGE_MIDDLE', 'Homepage middle']]} />
        <p className="text-[11px] text-stone-500 dark:text-stone-400">Only the position is set here. What the slot shows (sponsor or AdSense) and whether it is on is managed in Ad Placements, with its labelling and consent rules.</p>
      </div>
    );
  }
}

function sectionSummary(s: HomeSection): string {
  if ('source' in s) {
    const src = s.source;
    const sources = src.sources?.length ? `${autoLabel(src.sources[0])} +${src.sources.length - 1} more` : autoLabel(src.auto);
    const advanced = (['filters', 'exclude', 'sort', 'offset', 'dedupe', 'fallback', 'emptyState', 'manualFiltering'] as const).filter((k) => k in src).length;
    return `${src.mode} · ${sources}${src.mode !== 'auto' && src.articleIds.length ? ` · ${src.articleIds.length} chosen` : ''} · ${s.count}${advanced ? ` · ${advanced} advanced` : ''}`;
  }
  if (s.type === 'adSlot') return s.slot;
  if (s.type === 'block') return `${s.blockId || 'no block chosen'}${s.presentation === 'editorial' ? ' · editorial' : ''}`;
  if (s.type === 'editionTimeline') {
    const sel = s.selection;
    const timing = sel?.timing?.length ? ` · ${sel.timing.join('/')}` : '';
    return `${sel?.mode ?? 'auto'} · ${s.count}/month${sel?.editionIds?.length ? ` · ${sel.editionIds.length} chosen` : ''}${timing}`;
  }
  return 'title' in s ? s.title : '';
}

/**
 * SS-DEV-04X-P02 §8 — what a section is doing right now.
 *
 * A placement's own switch, and — for a global block placement — the block's
 * window, which is what G27 found reported separately: a placement can be
 * "Visible" while the block it shows has expired, and the badge says so.
 */
function sectionStatus(s: HomeSection, blocks: GlobalBlock[]): { label: string; tone: 'emerald' | 'stone' | 'amber' | 'violet'; hint?: string } {
  if (!s.enabled) return { label: 'Hidden', tone: 'stone' };
  if (s.type === 'block') {
    const b = blocks.find((x) => x.id === s.blockId);
    if (!b) return { label: 'No block', tone: 'amber', hint: 'This placement has no block chosen, so it shows nothing.' };
    const st = itemStatus(b);
    if (st !== 'live') return { label: `Block ${STATUS_LABEL[st].toLowerCase()}`, tone: STATUS_TONE[st], hint: `The placement is visible, but “${b.name}” is ${STATUS_LABEL[st].toLowerCase()} and shows nothing.` };
  }
  return { label: 'Live', tone: 'emerald' };
}

export function HomepageEditor({ value, onChange, blocks, unsaved = false, chrome, status }: {
  value: HomepageConfig; onChange: (v: HomepageConfig) => void; blocks: GlobalBlock[]; unsaved?: boolean;
  /** SS-DEV-04X-P02 §3: the header and footer drafts, previewable with the page. */
  chrome?: { navigation: NavItem[]; footer: FooterConfig; siteName?: string } | null;
  status?: { hasDraftChanges: boolean; version: number; usingDefaults: boolean; scheduledFor: string | null } | null;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<HomeSection['type']>('articles');
  /** SS-DEV-04X-P02 §8: find a section in a long page without scrolling it. */
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const matches = (s: HomeSection) =>
    !needle || [SECTION_LABEL[s.type], s.id, 'title' in s ? s.title : '', 'eyebrow' in s ? s.eyebrow ?? '' : '', sectionSummary(s)]
      .join(' ').toLowerCase().includes(needle);
  const setAt = (i: number, s: HomeSection) => onChange({ sections: value.sections.map((x, j) => (j === i ? s : x)) });
  /*
   * SS-DEV-04X-P02 §4 — the copy held between sections, and the saved presets,
   * fetched once for the whole editor rather than once per open section.
   */
  const [clip, setClip] = useAppearanceClipboard();
  const presets = useCustomPresets();
  /** A copy of one section, placed directly beneath it with an id of its own. */
  const duplicate = (i: number) => {
    const copy = duplicateSection(value.sections[i], value.sections.map((x) => x.id));
    onChange({ sections: [...value.sections.slice(0, i + 1), copy, ...value.sections.slice(i + 1)] });
    setOpen(copy.id);
  };
  /*
   * SS-DEV-04X-P02 §3 — the hidden-section preview mode.
   *
   * The resolver drops a disabled section, exactly as the public page does, so
   * previewing one means resolving a copy of the document in which it is
   * visible. Only `enabled` is changed, and only in the copy that is sent: the
   * editor's document — and therefore what gets saved and published — is
   * untouched, and each such section is labelled in the preview.
   */
  const [includeHidden, setIncludeHidden] = useState(false);
  const previewDoc: HomepageConfig = includeHidden
    ? { ...value, sections: value.sections.map((s) => (s.enabled ? s : { ...s, enabled: true })) }
    : value;
  // SS-DEV-03F: one resolve for the whole page, shared by the visual preview.
  // The per-section content and article previews keep their own, as before.
  const visual = useHomepagePreview(previewDoc, { eager: false });
  const { sports } = useApp();
  const previewSports = useMemo(() => sports.map((s) => ({ id: s.id, slug: s.slug, name: s.name, icon: s.icon ?? null })), [sports]);
  return (
    <div className="space-y-3">
      <HomepageVisualPreview document={previewDoc} unsaved={unsaved} preview={visual.data} loading={visual.loading}
        error={visual.error} stale={visual.contentStale} onRefresh={() => void visual.refresh(JSON.stringify(previewDoc))}
        includeHidden={includeHidden} onIncludeHidden={setIncludeHidden} status={status ?? null}
        hiddenIds={value.sections.filter((s) => !s.enabled).map((s) => s.id)}
        chrome={chrome ? { ...chrome, sports: previewSports } : null} />
      {/* ── SS-DEV-04X-P02 §8: the outline, with jump-to and search ───── */}
      <details data-section-outline className="rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950">
        <summary className="cursor-pointer px-3 py-2.5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
          Page outline
          <span className="ml-2 font-normal text-[11px] text-stone-500 dark:text-stone-400">
            {value.sections.length} section{value.sections.length === 1 ? '' : 's'} · {value.sections.filter((s) => s.enabled).length} visible
          </span>
        </summary>
        <div className="space-y-2 border-t border-stone-200 p-3 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} data-section-search
              placeholder="Find a section by name, heading or id…" aria-label="Find a section"
              className={`${inputClass} mt-0 max-w-xs`} />
            <button type="button" className={addBtn} onClick={() => setOpen(null)}>Collapse all</button>
            {needle && <span className="text-[11px] text-stone-500 dark:text-stone-400">{value.sections.filter(matches).length} of {value.sections.length} match</span>}
          </div>
          <ol className="space-y-1">
            {value.sections.filter(matches).map((s) => {
              const i = value.sections.findIndex((x) => x.id === s.id);
              const st = sectionStatus(s, blocks);
              return (
                <li key={s.id} className="flex items-center gap-2">
                  <span className="w-5 text-right text-[11px] tabular-nums text-stone-500 dark:text-stone-400">{i + 1}</span>
                  <button type="button" onClick={() => { setOpen(s.id); requestAnimationFrame(() => document.querySelector(`[data-section-row="${s.id}"]`)?.scrollIntoView({ block: 'center' })); }}
                    className="min-w-0 flex-1 truncate rounded px-1 text-left text-xs font-semibold hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:hover:bg-stone-800">
                    {SECTION_LABEL[s.type]}{'title' in s && s.title ? ` — ${s.title}` : ''}
                  </button>
                  <Pill tone={st.tone}>{st.label}</Pill>
                </li>
              );
            })}
            {!value.sections.filter(matches).length && <li className="text-xs text-stone-500 dark:text-stone-400">No section matches.</li>}
          </ol>
        </div>
      </details>
      <ol className="space-y-2">
        {value.sections.filter(matches).map((s) => {
          const i = value.sections.findIndex((x) => x.id === s.id);
          return (
          <li key={s.id} data-section-row={s.id} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const from = value.sections.findIndex((x) => x.id === e.dataTransfer.getData('text/site-section')); if (from >= 0 && from !== i) onChange({ sections: move(value.sections, from, i) }); }} className={`${card} ${s.enabled ? '' : 'opacity-70'}`}>
            <div className="flex flex-wrap items-center gap-3">
              <span draggable onDragStart={(e) => { e.dataTransfer.setData('text/site-section', s.id); e.dataTransfer.effectAllowed = 'move'; }} title="Drag to reorder; move buttons also support keyboard ordering" className="w-6 cursor-grab text-center text-xs font-bold text-stone-500 dark:text-stone-400">☰ {i + 1}</span>
              <button type="button" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)} className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded">
                <span className="block text-sm font-semibold">{SECTION_LABEL[s.type]}{'title' in s && s.title ? ` — ${s.title}` : ''}</span>
                <span className="block truncate text-[11px] text-stone-500 dark:text-stone-400">{sectionSummary(s)}</span>
              </button>
              {/* SS-DEV-04X-P02 §8: the switch, and what the section is actually doing. */}
              <Toggle label={s.enabled ? 'Visible' : 'Hidden'} checked={s.enabled} onChange={(enabled) => setAt(i, { ...s, enabled })} />
              <span title={sectionStatus(s, blocks).hint}><Pill tone={sectionStatus(s, blocks).tone}>{sectionStatus(s, blocks).label}</Pill></span>
              <button type="button" className={iconBtn} onClick={() => duplicate(i)} aria-label={`Duplicate ${SECTION_LABEL[s.type]}`} title="Duplicate this section"><Copy size={15} /></button>
              <RowControls index={i} count={value.sections.length} label={SECTION_LABEL[s.type]}
                confirmRemove={`Remove the ${SECTION_LABEL[s.type].toLowerCase()}${'title' in s && s.title ? ` “${s.title}”` : ''} from the homepage? Its settings and content selection go with it. Nothing is published until you publish.`}
                onMove={(to) => onChange({ sections: move(value.sections, i, to) })} onRemove={() => onChange({ sections: value.sections.filter((_, j) => j !== i) })} />
            </div>
            {open === s.id && (
              <div className="mt-4 space-y-4 border-t border-stone-200 pt-4 dark:border-stone-800">
                <SectionFields s={s} blocks={blocks} document={value} unsaved={unsaved} set={(n) => setAt(i, n)} />
                {/* SS-DEV-03F: appearance presets, above the groups they fill in. */}
                <SectionPresetPicker section={s} onChange={(n) => setAt(i, n)} />
                {/* SS-DEV-04X-P02: copy, paste, saved presets and resets. */}
                <SectionAppearanceToolbar section={s} onChange={(n) => setAt(i, n)} presets={presets}
                  clipboard={clip} onCopy={setClip} sectionLabel={SECTION_LABEL[s.type]} />
                {/* SS-DEV-03E: content selection for the three entity sections. */}
                <SectionContentEditor section={s} document={value} unsaved={unsaved} onChange={(n) => setAt(i, n)} />
                {/* SS-DEV-03C: shared heading and header controls, collapsed, where supported. */}
                <SectionHeaderEditor section={s} onChange={(n) => setAt(i, n)} />
                {/* SS-DEV-03B: shared container controls, collapsed, for every type that supports them. */}
                <SectionAppearanceEditor section={s} onChange={(n) => setAt(i, n)} />
                {/* SS-DEV-03D: background and surface, cards, grid and responsive overrides. */}
                <SectionDesignEditor section={s} onChange={(n) => setAt(i, n)} />
              </div>
            )}
          </li>
          );
        })}
      </ol>
      {needle && value.sections.filter(matches).length < value.sections.length && (
        <p className="text-[11px] text-stone-500 dark:text-stone-400">
          {value.sections.length - value.sections.filter(matches).length} section(s) hidden by the search. Clear it to see the whole page and to reorder.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Select<HomeSection['type']> label="Add a section" value={adding} onChange={setAdding} options={(Object.keys(SECTION_LABEL) as HomeSection['type'][]).map((t) => [t, SECTION_LABEL[t]])} />
        <button type="button" className={addBtn} onClick={() => { const s = newSection(adding); onChange({ sections: [...value.sections, s] }); setOpen(s.id); }}><Plus size={14} /> Add</button>
      </div>
    </div>
  );
}

// ── Navigation ──
export function NavigationEditor({ value, onChange }: { value: NavigationConfig; onChange: (v: NavigationConfig) => void }) {
  const setAt = (i: number, patch: Partial<NavigationConfig['items'][number]>) => onChange({ ...value, items: value.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <div className="space-y-3">
      {/* SS-DEV-04X-P02 §5: how the masthead looks, above the links it holds. */}
      <HeaderAppearanceEditor value={value} onChange={onChange} />
      <ol className="space-y-2">
        {value.items.map((item, i) => (
          <li key={item.id} className={card}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold">{item.label || '(no label)'} {item.kind === 'sportsMenu' && <Pill tone="sky">Sports menu</Pill>}</span>
              <RowControls index={i} count={value.items.length} label={item.label}
                confirmRemove={`Remove “${item.label || 'this link'}” from the site navigation? Visitors see no change until an Admin publishes the header.`}
                onMove={(to) => onChange({ ...value, items: move(value.items, i, to) })} onRemove={() => onChange({ ...value, items: value.items.filter((_, j) => j !== i) })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Text label="Label" value={item.label} max={40} onChange={(label) => setAt(i, { label })} />
              <Text label="Mobile label (optional)" value={item.mobileLabel} max={60} onChange={(mobileLabel) => setAt(i, { mobileLabel })} />
              <Text label={item.kind === 'sportsMenu' ? '“View directory” link' : 'Link (/path or https://…)'} value={item.href} max={500} onChange={(href) => setAt(i, { href })} />
            </div>
            <div className="mt-3 flex flex-wrap gap-4">
              <Toggle label="Desktop" checked={item.desktop} onChange={(desktop) => setAt(i, { desktop })} />
              <Toggle label="Mobile" checked={item.mobile} onChange={(mobile) => setAt(i, { mobile })} />
              {/* SS-DEV-04X-P02 §8 (G26): the magnifier opens the search box, so
                  it is offered on a link that points at search and nowhere else.
                  A document that already carries it elsewhere keeps the control,
                  so the value can still be turned off. */}
              {item.kind === 'link' && (item.href.startsWith('/search') || item.icon === 'search') && (
                <Toggle label="Search icon" checked={item.icon === 'search'} onChange={(on) => setAt(i, { icon: on ? 'search' : 'none' })} />
              )}
              {item.kind === 'link' && /^https:\/\//.test(item.href) && <Toggle label="Open in new tab" checked={item.newTab} onChange={(newTab) => setAt(i, { newTab })} />}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={addBtn} onClick={() => onChange({ ...value, items: [...value.items, { id: newId('link'), kind: 'link', label: 'New link', mobileLabel: '', href: '/', icon: 'none', desktop: true, mobile: true, newTab: false }] })}><Plus size={14} /> Add link</button>
        {!value.items.some((i) => i.kind === 'sportsMenu') && <button type="button" className={addBtn} onClick={() => onChange({ ...value, items: [{ id: 'sports', kind: 'sportsMenu', label: 'Sports', mobileLabel: 'All Sports Directory', href: '/sports/', icon: 'none', desktop: true, mobile: true, newTab: false }, ...value.items] })}><Plus size={14} /> Add sports menu</button>}
      </div>
    </div>
  );
}

// ── Footer ──
const PLATFORM_LABEL: Record<SocialPlatform, string> = { x: 'X (Twitter)', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', bluesky: 'Bluesky', tiktok: 'TikTok' };

/** PHASE PAGES: published CMS pages a footer link can point at. */
function usePublishedPages() {
  const { apiCall } = useApp();
  const [pages, setPages] = useState<{ id: string; slug: string; title: string; shortTitle: string | null }[]>([]);
  useEffect(() => {
    let active = true;
    void apiCall<{ pages: { id: string; slug: string; title: string; shortTitle: string | null }[] }>('/api/pages?status=published').then((res) => { if (active && res.data) setPages(res.data.pages); });
    return () => { active = false; };
  }, []);
  return pages;
}

export function FooterEditor({ value, onChange }: { value: FooterConfig; onChange: (v: FooterConfig) => void }) {
  const setCol = (i: number, patch: Partial<FooterConfig['columns'][number]>) => onChange({ ...value, columns: value.columns.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const pages = usePublishedPages();
  const missing = SOCIAL_PLATFORMS.filter((p) => !value.social.some((s) => s.platform === p));
  return (
    <div className="space-y-4">
      {/* SS-DEV-04X-P02 §6: how the footer looks, above the content it holds. */}
      <FooterAppearanceEditor value={value} onChange={onChange} />
      <div className={`${card} grid gap-3`}>
        <h3 className="text-sm font-bold">Identity</h3>
        <Text label="Tagline" value={value.tagline} max={400} multiline onChange={(tagline) => onChange({ ...value, tagline })} />
        {value.notes.map((n, i) => <Text key={i} label={`Note ${i + 1}`} value={n} max={160} onChange={(t) => onChange({ ...value, notes: value.notes.map((x, j) => (j === i ? t : x)) })} />)}
        <div className="flex gap-2">
          {value.notes.length < 3 && <button type="button" className={addBtn} onClick={() => onChange({ ...value, notes: [...value.notes, ''] })}><Plus size={14} /> Add note</button>}
          {value.notes.length > 0 && <button type="button" className={addBtn} onClick={() => onChange({ ...value, notes: value.notes.slice(0, -1) })}>Remove last note</button>}
        </div>
        <Text label="Copyright line" value={value.copyright} max={300} onChange={(copyright) => onChange({ ...value, copyright })} />
        <Text label="Status text (empty hides it)" value={value.statusText} max={60} onChange={(statusText) => onChange({ ...value, statusText })} />
      </div>

      {value.columns.map((col, i) => (
        <div key={col.id} className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold">{col.title} {col.kind === 'sports' && <Pill tone="sky">Lists sports</Pill>}</span>
            <div className="flex items-center gap-3">
              <Toggle label={col.enabled ? 'Visible' : 'Hidden'} checked={col.enabled} onChange={(enabled) => { if (!enabled && col.links.some((l) => l.system && l.enabled) && !confirm(`“${col.title}” contains required site links (e.g. Privacy Policy). Hide the whole column anyway? The pages themselves stay online.`)) return; setCol(i, { enabled }); }} />
              <RowControls index={i} count={value.columns.length} label={col.title} onMove={(to) => onChange({ ...value, columns: move(value.columns, i, to) })} onRemove={col.links.some((l) => l.system) ? undefined : () => onChange({ ...value, columns: value.columns.filter((_, j) => j !== i) })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Text label="Column title" value={col.title} max={60} onChange={(title) => setCol(i, { title })} />
            {col.kind === 'sports' && <label className={labelClass}>Sports shown<input type="number" min={1} max={20} value={col.sportsCount} onChange={(e) => setCol(i, { sportsCount: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} className={`${inputClass} w-24`} /></label>}
          </div>
          <ul className="mt-3 space-y-2">
            {col.links.map((l, j) => (
              <li key={l.id} className="grid items-end gap-2 rounded-lg bg-stone-50 p-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto] dark:bg-stone-900/60">
                <Text label="Label" value={l.label} max={60} onChange={(label) => setCol(i, { links: col.links.map((x, k) => (k === j ? { ...x, label } : x)) })} />
                {l.kind === 'privacyChoices' ? <p className="pb-2 text-[11px] text-stone-500 dark:text-stone-400">Opens the privacy preferences (no link).</p> : <Text label="Link" value={l.href} max={500} onChange={(href) => setCol(i, { links: col.links.map((x, k) => (k === j ? { ...x, href } : x)) })} />}
                {l.kind === 'privacyChoices' ? <span /> : (
                  <label className={labelClass}>Page
                    <select className={inputClass} value={pages.find((p) => pagePath(p.slug) === l.href)?.id ?? ''} aria-label={`Link “${l.label}” to a page`}
                      onChange={(e) => { const p = pages.find((x) => x.id === e.target.value); if (!p) return; setCol(i, { links: col.links.map((x, k) => (k === j ? { ...x, href: pagePath(p.slug), label: x.label === 'New link' || !x.label.trim() ? p.shortTitle || p.title : x.label } : x)) }); }}>
                      <option value="">Custom link</option>
                      {pages.map((p) => <option key={p.id} value={p.id}>{p.title} ({pagePath(p.slug)})</option>)}
                    </select>
                  </label>
                )}
                <Toggle label={l.system ? 'Visible (required)' : 'Visible'} checked={l.enabled} onChange={(enabled) => { if (!enabled && l.system && !confirm(`“${l.label}” is a required site link. Hiding it removes it from the footer only — the page stays online. Hide it?`)) return; setCol(i, { links: col.links.map((x, k) => (k === j ? { ...x, enabled } : x)) }); }} />
                <RowControls index={j} count={col.links.length} label={l.label} onMove={(to) => setCol(i, { links: move(col.links, j, to) })} onRemove={l.system ? undefined : () => setCol(i, { links: col.links.filter((_, k) => k !== j) })} />
              </li>
            ))}
          </ul>
          <button type="button" className={`${addBtn} mt-2`} onClick={() => setCol(i, { links: [...col.links, { id: newId('link'), label: 'New link', href: '/', enabled: true, kind: 'link', system: false }] })}><Plus size={14} /> Add link</button>
        </div>
      ))}
      {value.columns.length < 6 && <button type="button" className={addBtn} onClick={() => onChange({ ...value, columns: [...value.columns, { id: newId('column'), title: 'New column', enabled: true, kind: 'links', sportsCount: 0, links: [] }] })}><Plus size={14} /> Add column</button>}

      <div className={card}>
        <h3 className="mb-3 text-sm font-bold">Social profiles</h3>
        <ul className="space-y-2">
          {value.social.map((s, i) => (
            <li key={s.platform} className="grid items-end gap-2 sm:grid-cols-[10rem_1fr_auto_auto]">
              <span className="pb-2 text-xs font-semibold">{PLATFORM_LABEL[s.platform]}</span>
              <Text label="Profile URL (https://)" value={s.url} max={500} onChange={(url) => onChange({ ...value, social: value.social.map((x, j) => (j === i ? { ...x, url } : x)) })} />
              <Toggle label="Show" checked={s.enabled} onChange={(enabled) => onChange({ ...value, social: value.social.map((x, j) => (j === i ? { ...x, enabled } : x)) })} />
              <RowControls index={i} count={value.social.length} label={PLATFORM_LABEL[s.platform]} onMove={(to) => onChange({ ...value, social: move(value.social, i, to) })} onRemove={() => onChange({ ...value, social: value.social.filter((_, j) => j !== i) })} />
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {missing.map((p) => <button key={p} type="button" className={addBtn} onClick={() => onChange({ ...value, social: [...value.social, { platform: p, url: 'https://', enabled: false }] })}><Plus size={14} /> {PLATFORM_LABEL[p]}</button>)}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Announcements ──
export function AnnouncementsEditor({ value, onChange }: { value: AnnouncementsConfig; onChange: (v: AnnouncementsConfig) => void }) {
  const setAt = (i: number, patch: Partial<AnnouncementsConfig['items'][number]>) => onChange({ items: value.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <div className="space-y-3">
      <p className="text-xs text-stone-600 dark:text-stone-400">Shown in a bar under the header on every public page: the two highest-priority announcements that are on and inside their start/end window. Expired announcements disappear automatically.</p>
      {value.items.map((a, i) => (
        <div key={a.id} className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold">{a.variant === 'breaking' ? <Pill tone="amber">Breaking</Pill> : <Pill>Info</Pill>} {a.text || '(no text)'}</span>
            <div className="flex items-center gap-3"><Toggle label={a.enabled ? 'On' : 'Off'} checked={a.enabled} onChange={(enabled) => setAt(i, { enabled })} /><RowControls index={i} count={value.items.length} label="announcement"
              confirmRemove="Delete this announcement? It is removed from the draft; visitors see no change until you publish."
              onMove={(to) => onChange({ items: move(value.items, i, to) })} onRemove={() => onChange({ items: value.items.filter((_, j) => j !== i) })} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem_6rem]">
            <Text label="Text" value={a.text} max={200} onChange={(text) => setAt(i, { text })} />
            <Select label="Style" value={a.variant} onChange={(variant) => setAt(i, { variant })} options={[['breaking', 'Breaking news'], ['info', 'Information']]} />
            <label className={labelClass}>Priority<input type="number" min={0} max={100} value={a.priority} onChange={(e) => setAt(i, { priority: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className={inputClass} /></label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {/* SS-DEV-04B: the short label the In Focus bar prints before the
                text. Left empty, a breaking item still reads "Breaking" and an
                information item still shows no label, exactly as before. */}
            <Text label="Label (optional, e.g. In Focus)" value={a.label ?? ''} max={24} onChange={(label) => setAt(i, { label })} />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <ArticlePicker label="Link to an article (optional)" value={a.articleId ? [a.articleId] : []} max={1} onChange={(ids) => setAt(i, { articleId: ids[0] ?? '', href: ids[0] ? '' : a.href })} />
            {!a.articleId && <Text label="…or a link (/path or https://…, optional)" value={a.href} max={500} onChange={(href) => setAt(i, { href })} />}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <DateTimeField label="Start (empty = now)" value={a.startAt} onChange={(startAt) => setAt(i, { startAt })} />
            <DateTimeField label="End (empty = until turned off)" value={a.endAt} onChange={(endAt) => setAt(i, { endAt })} />
          </div>
        </div>
      ))}
      <button type="button" className={addBtn} onClick={() => onChange({ items: [...value.items, { id: newId('announcement'), enabled: true, variant: 'info', text: '', href: '', articleId: '', priority: 50, startAt: null, endAt: null }] })}><Plus size={14} /> Add announcement</button>
    </div>
  );
}

// ── Global blocks ──
const PLACEMENT_LABEL: Record<(typeof BLOCK_PLACEMENTS)[number], string> = { homepage: 'Homepage (add a “Global block” section)', article_end: 'End of every article', sport_top: 'Top of sport pages', footer_top: 'Above the footer (all pages)' };

export function BlocksEditor({ value, onChange }: { value: BlocksConfig; onChange: (v: BlocksConfig) => void }) {
  const setAt = (i: number, patch: Partial<GlobalBlock>) => onChange({ items: value.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <div className="space-y-3">
      <p className="text-xs text-stone-600 dark:text-stone-400">Reusable editorial blocks: plain text and links only. Advertising belongs in Ad Placements.</p>
      {value.items.map((b, i) => (
        <div key={b.id} className={card}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            {/* SS-DEV-04X-P02 §8 (G27): the switch and the window, reported as
                one state — an enabled block whose window has passed is Expired. */}
            <span className="text-sm font-semibold">{b.name || '(unnamed)'} <Pill>{b.type}</Pill> <Pill tone={STATUS_TONE[itemStatus(b)]}>{STATUS_LABEL[itemStatus(b)]}</Pill></span>
            <div className="flex items-center gap-3"><Toggle label={b.enabled ? 'On' : 'Off'} checked={b.enabled} onChange={(enabled) => setAt(i, { enabled })} /><RowControls index={i} count={value.items.length} label={b.name}
              confirmRemove={`Delete the global block “${b.name || 'unnamed'}”? Any placement that shows it will show nothing until another block is chosen.`}
              onMove={(to) => onChange({ items: move(value.items, i, to) })} onRemove={() => onChange({ items: value.items.filter((_, j) => j !== i) })} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Text label="Internal name" value={b.name} max={80} onChange={(name) => setAt(i, { name })} />
            <Select label="Type" value={b.type} onChange={(type) => setAt(i, { type, cta: type === 'cta' ? b.cta ?? { label: 'Learn more', href: '/' } : null, articleId: type === 'featuredStory' ? b.articleId : '' })} options={[['message', 'Editorial message'], ['cta', 'Call to action (button)'], ['featuredStory', 'Featured story']]} />
            <Text label={b.type === 'featuredStory' ? 'Label (optional)' : 'Title'} value={b.title} max={120} onChange={(title) => setAt(i, { title })} />
            {b.type !== 'featuredStory' && <Text label="Text" value={b.text} max={500} multiline onChange={(text) => setAt(i, { text })} />}
          </div>
          {b.type === 'cta' && <div className="mt-3"><LinkFields label="Button" value={b.cta} onChange={(cta) => setAt(i, { cta })} /></div>}
          {b.type === 'featuredStory' && <div className="mt-3"><ArticlePicker label="Featured article" value={b.articleId ? [b.articleId] : []} max={1} onChange={(ids) => setAt(i, { articleId: ids[0] ?? '' })} /></div>}
          <fieldset className="mt-3">
            <legend className={labelClass}>Placements</legend>
            <div className="mt-1 flex flex-wrap gap-4">
              {BLOCK_PLACEMENTS.map((p) => <Toggle key={p} label={PLACEMENT_LABEL[p]} checked={b.placements.includes(p)} onChange={(on) => setAt(i, { placements: on ? [...b.placements, p] : b.placements.filter((x) => x !== p) })} />)}
            </div>
          </fieldset>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <DateTimeField label="Start (empty = now)" value={b.startAt} onChange={(startAt) => setAt(i, { startAt })} />
            <DateTimeField label="End (empty = no end)" value={b.endAt} onChange={(endAt) => setAt(i, { endAt })} />
          </div>
          {/* SS-DEV-04X-P02 §7: the block's own dress, wherever it is placed. */}
          <div className="mt-3">
            <BlockAppearanceEditor scope="block" value={b.appearance} hasCta={b.type === 'cta'}
              onChange={(appearance) => setAt(i, { appearance })} />
          </div>
          {/* SS-DEV-04X-P02 §3: the block as the public components render it. */}
          <GlobalBlockPreview block={b} />
        </div>
      ))}
      <button type="button" className={addBtn} onClick={() => onChange({ items: [...value.items, { id: newId('block'), name: 'New block', type: 'message', enabled: true, title: '', text: '', cta: null, articleId: '', placements: [], startAt: null, endAt: null }] })}><Plus size={14} /> Add block</button>
    </div>
  );
}
