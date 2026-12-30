/**
 * The homepage's per-section renderer (SS-DEV-03F).
 *
 * Extracted verbatim from HomePage.tsx — a move, not a redesign — so that the
 * CMS visual preview renders through exactly the same components as the public
 * page instead of a second engine. The only difference is the ad placement:
 * `AdSlot` is an async server component, so the caller renders it (the public
 * page) or a labelled placeholder (the preview).
 *
 * Deliberately carries NO 'use client' directive. It is imported by a server
 * component (the public homepage) and by a client one (the CMS preview), and a
 * module with no directive compiles into whichever graph imports it. A
 * directive here would make the public homepage's whole section tree a client
 * boundary and ship its cards as JavaScript: a page-weight regression for no
 * benefit. It imports nothing server-only, which is what makes this safe.
 */

import React from 'react';
import { ArticleCard } from '../editorial/ArticleCard';
import { EventCard } from '../editorial/EventCard';
import { SportTile } from '../editorial/SportTile';
import { UpcomingEditionCard } from '../editorial/UpcomingEditionCard';
import { EditionTimeline } from './EditionTimeline';
import { GlobalBlock } from './GlobalBlock';
import { SiteLink } from './SiteLink';
import { IntroBanner } from './IntroBanner';
import { SectionShell, hasContainer, hasMobile } from './SectionShell';
import { ItemGrid } from './ItemGrid';
import { SectionHeader, eyebrowClass } from './SectionHeader';
import type { CardResponsive } from '../editorial/cardAppearance';
import styles from './HomepageSection.module.css';
import type { ResolvedSection } from '../../../server/services/public/siteLayout';
import type { HomeSection, SectionCards } from '../../lib/siteExperience/types';
import { DEFAULT_ARCHIVE_LABEL, DEFAULT_SIDEBAR_HEADING, resolveDescription, resolveViewAll } from '../../lib/siteExperience/header';

/**
 * SS-DEV-03D: `auto` — and no configuration at all — keeps the variant the
 * layout already chose. `lead`, `standard` and `compact` override it, and the
 * validator only accepts the field on the card grid layout, where every card
 * is a peer and any one variant renders coherently.
 */
/**
 * SS-DEV-04C: the furniture around the cards — the lead-grid sidebar and the
 * list wrapper — follows the section's card presentation. `dress` appends a
 * CSS-Module hook only in the editorial presentation, so a section with no
 * presentation, or the classic one, emits the class strings it always did.
 */
function dress(cards: SectionCards | undefined, key: 'panel' | 'panelHeading' | 'rows' | 'list' | 'archive' | 'leadGrid' | 'secondary') {
  return cards?.presentation === 'editorial' ? ` ${styles[key]}` : '';
}

/** Whether a section asked for the editorial presentation at all. */
const isEditorial = (cards: SectionCards | undefined) => cards?.presentation === 'editorial';

function variantOf(cards: SectionCards | undefined, fallback: 'lead' | 'standard' | 'compact') {
  const v = cards?.variant;
  // SS-DEV-04E: `variant` now also names an event-card dress. An article
  // section never stores one — the validator rejects it — so anything that is
  // not an article shape falls back, rather than reaching ArticleCard.
  return v === 'lead' || v === 'standard' || v === 'compact' ? v : fallback;
}

/**
 * SS-DEV-04X-P02 — the breakpoint overrides a section hands to its cards. One
 * helper rather than two props at every call site, and `undefined` when the
 * section configures neither, so an unconfigured card is untouched.
 */
const rp = (s: { tablet?: CardResponsive['tablet']; mobile?: CardResponsive['mobile'] }): CardResponsive | undefined =>
  s.tablet || s.mobile ? { tablet: s.tablet, mobile: s.mobile } : undefined;

export function HomepageSection({ section, firstHeading = false, atTop = false, linkMonths = true }: {
  section: ResolvedSection;
  firstHeading?: boolean;
  atTop?: boolean;
  /** SS-DEV-04D: false in the CMS preview, where month navigation is inert. */
  linkMonths?: boolean;
}) {
  // SS-DEV-02E: an article section reaches the renderer with no articles only
  // when its empty state is set to show a message; otherwise the resolver drops
  // it. Without this the lead-grid layouts would render an undefined article.
  if ((section.type === 'featured' || section.type === 'articles') && !section.articles.length) {
    if (!section.emptyMessage) return null;
    const heading = section.type === 'featured'
      ? (section.section as Extract<HomeSection, { type: 'featured' }>).label
      : (section.section as Extract<HomeSection, { type: 'articles' }>).title;
    return (
      <SectionShell id={section.id} container={section.section.container} tablet={section.section.tablet} mobile={section.section.mobile} label={heading || 'Stories'}>
        {heading && <p className={`${eyebrowClass} mb-3`}>{heading}</p>}
        <p className="text-sm text-stone-600 dark:text-stone-400">{section.emptyMessage}</p>
      </SectionShell>
    );
  }
  // SS-DEV-03E: the same empty-state contract for the three entity sections.
  // A section with no items reaches the renderer only when its empty state is
  // set to show a message; otherwise the resolver drops it, as before.
  if ((section.type === 'featuredEvents' || section.type === 'sportsGrid' || section.type === 'upcomingEditions') && section.emptyMessage) {
    const items = section.type === 'featuredEvents' ? section.events : section.type === 'sportsGrid' ? section.sports : section.editions;
    if (!items.length) {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} config={s.header}
            description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
          <p className="text-sm text-stone-600 dark:text-stone-400">{section.emptyMessage}</p>
        </SectionShell>
      );
    }
  }
  switch (section.type) {
    case 'adSlot':
      // Handled by the caller: an ad placement is a server component, so the
      // public page renders it and the CMS preview shows a labelled placeholder.
      return null;

    case 'block': {
      // SS-DEV-03D D.2: a global block can use the shared container and mobile
      // overrides, but its interior is still entirely the block's own — the
      // shell only wraps it, and with no configuration no shell is rendered at
      // all, so an unconfigured block is byte-identical to before.
      // SS-DEV-04E: the editorial dress and the eyebrow are the SECTION's
      // presentation fields, not the block's, so an unconfigured block section
      // still renders the block exactly as before.
      const s = section.section;
      const block = <GlobalBlock block={section.block} presentation={s.presentation} eyebrow={s.eyebrow} />;
      if (!hasContainer(s.container) && !hasMobile(s.mobile)) return block;
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} label={section.block.name}>
          {block}
        </SectionShell>
      );
    }

    case 'intro':
      return <IntroBanner section={section.section} image={section.image} firstHeading={firstHeading} atTop={atTop} />;

    case 'featured': {
      const s = section.section as Extract<HomeSection, { type: 'featured' }>;
      const [lead, ...others] = section.articles;
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} label={s.label || 'Featured stories'}>
          <SectionHeader id={s.id} eyebrow={s.label} title="" variant="label" config={s.header}
            description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
          {s.layout === 'grid' ? <ItemGrid base="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" grid={s.grid} tablet={s.tablet} mobile={s.mobile}>{section.articles.map((a) => <ArticleCard key={a.id} article={a} variant={variantOf(s.cards, 'standard')} cards={s.cards} responsive={rp(s)} />)}</ItemGrid> : <>
          <div className="mb-6"><ArticleCard article={lead} variant="lead" cards={s.cards} responsive={rp(s)} /></div>
          {others.length > 0 && (
            <ItemGrid base="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" grid={s.grid} tablet={s.tablet} mobile={s.mobile}>
              {others.map((a) => <ArticleCard key={a.id} article={a} variant="standard" cards={s.cards} responsive={rp(s)} />)}
            </ItemGrid>
          )}
          </>}
        </SectionShell>
      );
    }

    case 'articles': {
      const s = section.section as Extract<HomeSection, { type: 'articles' }>;
      const link = s.moreLink ? { label: `${s.moreLink.label}${section.total ? ` (${section.total})` : ''}`, href: s.moreLink.href } : null;
      if (s.layout === 'lead-grid') {
        const [leadArticle, ...rest] = section.articles;
        const secondary = rest.slice(0, 3), compact = rest.slice(3);
        // The sidebar archive button: a configured link wins, null hides it, and with no
        // configuration it stays exactly as before — shown only when moreLink is set.
        const archive = s.header && Object.hasOwn(s.header, 'archiveCta')
          ? s.header.archiveCta ?? null
          : s.moreLink && { label: DEFAULT_ARCHIVE_LABEL, href: s.moreLink.href };
        return (
          <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
            <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={link} config={s.header}
              description={resolveDescription(s.type, s.header)} />
            {leadArticle && <div className="mb-8"><ArticleCard article={leadArticle} variant="lead" cards={s.cards} responsive={rp(s)} /></div>}
            {/* COR-04C-02: with no supporting links to carry, an editorial
                sidebar stops being a column and becomes a strip under the
                secondary grid, so the archive call to action and any
                empty-state line keep their place without holding open an
                empty quarter of the page. Classic keeps its 8/4 split. */}
            {rest.length > 0 && (
              <div
                className={`grid grid-cols-1 lg:grid-cols-12 gap-8${dress(s.cards, 'leadGrid')}`}
                {...(isEditorial(s.cards) && compact.length === 0
                  ? { 'data-empty-sidebar': '', 'data-secondary': String(secondary.length) }
                  : {})}
              >
                {/* The 8/4 split and the 2-up secondary grid are this layout's
                    definition, so only the gaps are configurable here. */}
                <ItemGrid base={`lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6${dress(s.cards, 'secondary')}`} grid={s.grid} tablet={s.tablet} mobile={s.mobile}>
                  {secondary.map((a) => <ArticleCard key={a.id} article={a} variant="standard" cards={s.cards} responsive={rp(s)} />)}
                </ItemGrid>
                <div className={`lg:col-span-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121417] p-5${dress(s.cards, 'panel')}`}>
                  <h3 className={`text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-200 mb-4 pb-2 border-b border-stone-100 dark:border-stone-800${dress(s.cards, 'panelHeading')}`}>{s.header?.sidebarHeading ?? DEFAULT_SIDEBAR_HEADING}</h3>
                  <div className={`divide-y divide-stone-100 dark:divide-stone-800/80${dress(s.cards, 'rows')}`}>
                    {compact.length > 0
                      ? compact.map((a) => <ArticleCard key={a.id} article={a} variant="compact" cards={s.cards} responsive={rp(s)} />)
                      : <p className="text-xs text-stone-500 py-3 dark:text-stone-400">Explore additional sport sections below.</p>}
                  </div>
                  {archive && (
                    <SiteLink href={archive.href} className={`block w-full mt-4 py-2 text-xs font-semibold text-center text-stone-700 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 border border-stone-200 dark:border-stone-800 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors${dress(s.cards, 'archive')}`}>
                      {archive.label} &rarr;
                    </SiteLink>
                  )}
                </div>
              </div>
            )}
          </SectionShell>
        );
      }
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={link} config={s.header}
            description={resolveDescription(s.type, s.header)} />
          {s.layout === 'grid' ? (
            <ItemGrid base="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" grid={s.grid} tablet={s.tablet} mobile={s.mobile}>
              {section.articles.map((a) => <ArticleCard key={a.id} article={a} variant={variantOf(s.cards, 'standard')} cards={s.cards} responsive={rp(s)} />)}
            </ItemGrid>
          ) : (
            <div className={`rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121417] px-5 divide-y divide-stone-100 dark:divide-stone-800/80${dress(s.cards, 'list')}${dress(s.cards, 'rows')}`}>
              {section.articles.map((a) => <ArticleCard key={a.id} article={a} variant="compact" cards={s.cards} responsive={rp(s)} />)}
            </div>
          )}
        </SectionShell>
      );
    }

    case 'featuredEvents': {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={resolveViewAll(s.type, s.header)} config={s.header}
            description={resolveDescription(s.type, s.header)} />
          <ItemGrid base="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" grid={s.grid} tablet={s.tablet} mobile={s.mobile}>
            {section.events.map((evt) => <EventCard key={evt.id} event={evt} cards={s.cards} responsive={rp(s)} />)}
          </ItemGrid>
        </SectionShell>
      );
    }

    case 'sportsGrid': {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={resolveViewAll(s.type, s.header)} config={s.header}
            description={resolveDescription(s.type, s.header)} />
          <ItemGrid base="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" grid={s.grid} tablet={s.tablet} mobile={s.mobile}>
            {section.sports.map((sp) => <SportTile key={sp.id} sport={sp} cards={s.cards} responsive={rp(s)} />)}
          </ItemGrid>
        </SectionShell>
      );
    }

    // SS-DEV-04D: the timeline owns enough furniture of its own — a month
    // track, a caption and its own empty-month behaviour — to be its own
    // component rather than a seventh arm of this switch.
    case 'editionTimeline':
      return <EditionTimeline section={section} linkMonths={linkMonths} />;

    case 'upcomingEditions': {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`} className="rounded-2xl bg-stone-100 dark:bg-stone-900/60 p-6 sm:p-8 border border-stone-200 dark:border-stone-800">
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} variant="panel" config={s.header}
            description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
          <ItemGrid base="grid grid-cols-1 md:grid-cols-3 gap-6" grid={s.grid} tablet={s.tablet} mobile={s.mobile}>
            {section.editions.map((ed) => <UpcomingEditionCard key={ed.id} edition={ed} cards={s.cards} responsive={rp(s)} />)}
          </ItemGrid>
        </SectionShell>
      );
    }
  }
}
