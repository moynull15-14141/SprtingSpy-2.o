/**
 * SportingSpy Upcoming Edition Card (homepage)
 *
 * SS-DEV-03B: extracted verbatim from the `upcomingEditions` arm of
 * HomePage.tsx. The markup, classes and copy are unchanged — this is a move,
 * not a redesign, so that later batches can make its metadata rows
 * configurable without editing the homepage renderer.
 *
 * Named UpcomingEditionCard, not EditionCard: an unrelated EditionCard already
 * exists in this folder for Event discovery (PHASE E5) and is untouched.
 */

import React from 'react';
import Link from 'next/link';
import type { ResolvedSection } from '../../../server/services/public/siteLayout';
import type { SectionCards } from '../../lib/siteExperience/types';
import { cardAppearance, type CardResponsive } from './cardAppearance';

export type UpcomingEditionItem = Extract<ResolvedSection, { type: 'upcomingEditions' }>['editions'][number];

/** SS-DEV-03D: metadata visibility from the owning section. Absent = shown. */
export const UpcomingEditionCard: React.FC<{ edition: UpcomingEditionItem; cards?: SectionCards; responsive?: CardResponsive }> = ({ edition: ed, cards, responsive }) => {
  const a = cardAppearance(cards, responsive);
  return (
  <Link href={ed.url} className={`group p-5 rounded-xl bg-surface-raised border border-stone-200 dark:border-stone-800 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between ${a.className}`.trim()} {...a.attrs} style={a.style}>
    <div>
      <div className="flex items-center justify-between text-xs text-accent font-semibold mb-2">
        <span>{ed.sportName}</span>
        <span className="font-mono text-ink-muted text-[11px]">{ed.status.toUpperCase()}</span>
      </div>
      <h3 className="font-serif text-lg font-bold text-ink group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">{ed.title}</h3>
      <div className="mt-3 space-y-1 text-xs text-ink-soft">
        {cards?.showDates !== false && (ed.startDate || ed.endDate) && <p className="tabular-nums"><strong className="text-ink">{ed.startDate && ed.endDate ? 'Dates:' : ed.startDate ? 'Start:' : 'End:'}</strong> {ed.startDate && ed.endDate ? `${ed.startDate} to ${ed.endDate}` : ed.startDate || ed.endDate}</p>}
        {cards?.showVenue !== false && ed.venue && <p><strong className="text-ink">Venue:</strong> {ed.venue}</p>}
        {cards?.showPurse !== false && ed.prizeMoneyTotal && <p className="tabular-nums"><strong className="text-ink">Purse:</strong> {ed.prizeMoneyTotal}</p>}
      </div>
    </div>
    <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs font-semibold text-accent">
      <span>View Edition Guide</span>
      <span>&rarr;</span>
    </div>
  </Link>
);
};
