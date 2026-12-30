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
import { AdSlot } from '../components/ui/AdSlot';
import { JsonLd } from '../components/seo/JsonLd';
import { SectionShell, hasContainer, hasMobile } from '../components/site/SectionShell';
import { HomepageSection } from '../components/site/HomepageSection';
import { BRANDING } from '../config/branding';
import { absoluteUrl } from '../lib/paths';
import type { ResolvedSection } from '../../server/services/public/siteLayout';
import { HOMEPAGE_H1 } from '../lib/siteExperience/defaults';

/** The public page renders the ad placement itself; everything else is the shared renderer. */
function Section({ section, firstHeading, atTop }: { section: ResolvedSection; firstHeading: boolean; atTop: boolean }) {
  if (section.type === 'adSlot') {
    /* SS-DEV-04X-P02: the placement's own frame, when it has one. With no
       container and no breakpoint override the slot renders exactly as it
       always did, with no wrapper element at all. */
    const s = section.section;
    const framed = hasContainer(s?.container) || hasMobile(s?.mobile) || hasMobile(s?.tablet);
    return framed
      ? <SectionShell id={section.id} container={s.container} tablet={s.tablet} mobile={s.mobile} label="Advertisement"><AdSlot id={section.slot} /></SectionShell>
      : <AdSlot id={section.slot} />;
  }
  return <HomepageSection section={section} firstHeading={firstHeading} atTop={atTop} />;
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
    /* SS-DEV-04B: the marker the ivory editorial surface keys off. The rule
       lives in src/index.css as `.site-shell:has([data-home-surface])`, so the
       paper colour is scoped to the homepage and no other public page changes
       background (approved decision: ivory on the homepage, not globally).
       Dark mode resolves --ss-ivory to the existing near-black, so the dark
       homepage keeps exactly the colour it had. */
    <div className="space-y-12" data-home-surface>
      <JsonLd data={structuredData} />
      {/* Without an intro section the page still has exactly one <h1> (Spec v1.1 §7.1 wording). */}
      {!hasH1 && <h1 className="sr-only">{HOMEPAGE_H1}</h1>}
      {sections.map((s, i) => <Section key={s.id} section={s} firstHeading={s.id === firstIntro} atTop={i === 0} />)}
    </div>
  );
};
