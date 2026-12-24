/**
 * SportingSpy Homepage
 *
 * PHASE F.1: the homepage is a list of sections configured in the Site
 * Experience (order, visibility, titles, article sources, layouts). Each
 * section type renders the same markup the fixed homepage used; the default
 * configuration reproduces the original page. Disabled or empty sections are
 * not rendered.
 */

import React from 'react';
import { ArticleCard } from '../components/editorial/ArticleCard';
import { EventCard } from '../components/editorial/EventCard';
import { SportTile } from '../components/editorial/SportTile';
import { UpcomingEditionCard } from '../components/editorial/UpcomingEditionCard';
import { AdSlot } from '../components/ui/AdSlot';
import { JsonLd } from '../components/seo/JsonLd';
import { GlobalBlock } from '../components/site/GlobalBlocks';
import { SiteLink } from '../components/site/SiteLink';
import { IntroBanner } from '../components/site/IntroBanner';
import { SectionShell } from '../components/site/SectionShell';
import { ItemGrid } from '../components/site/ItemGrid';
import { SectionHeader, eyebrowClass } from '../components/site/SectionHeader';
import { hasContainer, hasMobile } from '../components/site/SectionShell';
import { BRANDING } from '../config/branding';
import { absoluteUrl } from '../lib/paths';
import type { ResolvedSection } from '../../server/services/public/siteLayout';
import type { HomeSection, SectionCards } from '../lib/siteExperience/types';
import { HOMEPAGE_H1 } from '../lib/siteExperience/defaults';
import { DEFAULT_ARCHIVE_LABEL, DEFAULT_SIDEBAR_HEADING, resolveDescription, resolveViewAll } from '../lib/siteExperience/header';

/**
 * SS-DEV-03D: `auto` — and no configuration at all — keeps the variant the
 * layout already chose. `lead`, `standard` and `compact` override it, and the
 * validator only accepts the field on the card grid layout, where every card
 * is a peer and any one variant renders coherently.
 */
function variantOf(cards: SectionCards | undefined, fallback: 'lead' | 'standard' | 'compact') {
  const v = cards?.variant;
  return !v || v === 'auto' ? fallback : v;
}

function Section({ section, firstHeading, atTop }: { section: ResolvedSection; firstHeading: boolean; atTop: boolean }) {
  // SS-DEV-02E: an article section reaches the renderer with no articles only
  // when its empty state is set to show a message; otherwise the resolver drops
  // it. Without this the lead-grid layouts would render an undefined article.
  if ((section.type === 'featured' || section.type === 'articles') && !section.articles.length) {
    if (!section.emptyMessage) return null;
    const heading = section.type === 'featured'
      ? (section.section as Extract<HomeSection, { type: 'featured' }>).label
      : (section.section as Extract<HomeSection, { type: 'articles' }>).title;
    return (
      <SectionShell id={section.id} container={section.section.container} mobile={section.section.mobile} label={heading || 'Stories'}>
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
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} config={s.header}
            description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
          <p className="text-sm text-stone-600 dark:text-stone-400">{section.emptyMessage}</p>
        </SectionShell>
      );
    }
  }
  switch (section.type) {
    case 'adSlot':
      return <AdSlot id={section.slot} />;

    case 'block': {
      // SS-DEV-03D D.2: a global block can use the shared container and mobile
      // overrides, but its interior is still entirely the block's own — the
      // shell only wraps it, and with no configuration no shell is rendered at
      // all, so an unconfigured block is byte-identical to before.
      const s = section.section;
      const block = <GlobalBlock block={section.block} />;
      if (!hasContainer(s.container) && !hasMobile(s.mobile)) return block;
      return (
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} label={section.block.name}>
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
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} label={s.label || 'Featured stories'}>
          <SectionHeader id={s.id} eyebrow={s.label} title="" variant="label" config={s.header}
            description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
          {s.layout === 'grid' ? <ItemGrid base="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" grid={s.grid} mobile={s.mobile}>{section.articles.map((a) => <ArticleCard key={a.id} article={a} variant={variantOf(s.cards, 'standard')} cards={s.cards} />)}</ItemGrid> : <>
          <div className="mb-6"><ArticleCard article={lead} variant="lead" cards={s.cards} /></div>
          {others.length > 0 && (
            <ItemGrid base="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" grid={s.grid} mobile={s.mobile}>
              {others.map((a) => <ArticleCard key={a.id} article={a} variant="standard" cards={s.cards} />)}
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
          <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
            <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={link} config={s.header}
              description={resolveDescription(s.type, s.header)} />
            {leadArticle && <div className="mb-8"><ArticleCard article={leadArticle} variant="lead" cards={s.cards} /></div>}
            {rest.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* The 8/4 split and the 2-up secondary grid are this layout's
                    definition, so only the gaps are configurable here. */}
                <ItemGrid base="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6" grid={s.grid} mobile={s.mobile}>
                  {secondary.map((a) => <ArticleCard key={a.id} article={a} variant="standard" cards={s.cards} />)}
                </ItemGrid>
                <div className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121417] p-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-200 mb-4 pb-2 border-b border-stone-100 dark:border-stone-800">{s.header?.sidebarHeading ?? DEFAULT_SIDEBAR_HEADING}</h3>
                  <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
                    {compact.length > 0
                      ? compact.map((a) => <ArticleCard key={a.id} article={a} variant="compact" cards={s.cards} />)
                      : <p className="text-xs text-stone-500 py-3 dark:text-stone-400">Explore additional sport sections below.</p>}
                  </div>
                  {archive && (
                    <SiteLink href={archive.href} className="block w-full mt-4 py-2 text-xs font-semibold text-center text-stone-700 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 border border-stone-200 dark:border-stone-800 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors">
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
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={link} config={s.header}
            description={resolveDescription(s.type, s.header)} />
          {s.layout === 'grid' ? (
            <ItemGrid base="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6" grid={s.grid} mobile={s.mobile}>
              {section.articles.map((a) => <ArticleCard key={a.id} article={a} variant={variantOf(s.cards, 'standard')} cards={s.cards} />)}
            </ItemGrid>
          ) : (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121417] px-5 divide-y divide-stone-100 dark:divide-stone-800/80">
              {section.articles.map((a) => <ArticleCard key={a.id} article={a} variant="compact" cards={s.cards} />)}
            </div>
          )}
        </SectionShell>
      );
    }

    case 'featuredEvents': {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={resolveViewAll(s.type, s.header)} config={s.header}
            description={resolveDescription(s.type, s.header)} />
          <ItemGrid base="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6" grid={s.grid} mobile={s.mobile}>
            {section.events.map((evt) => <EventCard key={evt.id} event={evt} cards={s.cards} />)}
          </ItemGrid>
        </SectionShell>
      );
    }

    case 'sportsGrid': {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} link={resolveViewAll(s.type, s.header)} config={s.header}
            description={resolveDescription(s.type, s.header)} />
          <ItemGrid base="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" grid={s.grid} mobile={s.mobile}>
            {section.sports.map((sp) => <SportTile key={sp.id} sport={sp} cards={s.cards} />)}
          </ItemGrid>
        </SectionShell>
      );
    }

    case 'upcomingEditions': {
      const s = section.section;
      return (
        <SectionShell id={s.id} container={s.container} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`} className="rounded-2xl bg-stone-100 dark:bg-stone-900/60 p-6 sm:p-8 border border-stone-200 dark:border-stone-800">
          <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} variant="panel" config={s.header}
            description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
          <ItemGrid base="grid grid-cols-1 md:grid-cols-3 gap-6" grid={s.grid} mobile={s.mobile}>
            {section.editions.map((ed) => <UpcomingEditionCard key={ed.id} edition={ed} cards={s.cards} />)}
          </ItemGrid>
        </SectionShell>
      );
    }
  }
}

export const HomePage: React.FC<{ sections: ResolvedSection[]; identity?: { name: string; description: string } }> = ({ sections, identity = { name: BRANDING.name, description: BRANDING.description } }) => {
  // Schema.org Organization + WebSite (Spec §15); name/description from Admin → Settings (PHASE H).
  const structuredData = [
    { '@context': 'https://schema.org', '@type': 'Organization', '@id': `${absoluteUrl('/')}#organization`, name: identity.name, url: absoluteUrl('/'), description: identity.description },
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${absoluteUrl('/')}#website`, name: identity.name, url: absoluteUrl('/'), publisher: { '@id': `${absoluteUrl('/')}#organization` } },
  ];
  const firstIntro = sections.find((s) => s.type === 'intro')?.id;
  const hasH1 = !!firstIntro;

  return (
    <div className="space-y-12">
      <JsonLd data={structuredData} />
      {/* Without an intro section the page still has exactly one <h1> (Spec v1.1 §7.1 wording). */}
      {!hasH1 && <h1 className="sr-only">{HOMEPAGE_H1}</h1>}
      {sections.map((s, i) => <Section key={s.id} section={s} firstHeading={s.id === firstIntro} atTop={i === 0} />)}
    </div>
  );
};
