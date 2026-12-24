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

export type UpcomingEditionItem = Extract<ResolvedSection, { type: 'upcomingEditions' }>['editions'][number];

/** SS-DEV-03D: metadata visibility from the owning section. Absent = shown. */
export const UpcomingEditionCard: React.FC<{ edition: UpcomingEditionItem; cards?: SectionCards }> = ({ edition: ed, cards }) => (
  <Link href={ed.url} className="group p-5 rounded-xl bg-white dark:bg-[#121417] border border-stone-200 dark:border-stone-800 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between">
    <div>
      <div className="flex items-center justify-between text-xs text-amber-700 dark:text-amber-500 font-semibold mb-2">
        <span>{ed.sportName}</span>
        <span className="font-mono text-stone-500 text-[11px] dark:text-stone-400">{ed.status.toUpperCase()}</span>
      </div>
      <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">{ed.title}</h3>
      <div className="mt-3 space-y-1 text-xs text-stone-600 dark:text-stone-400">
        {cards?.showDates !== false && (ed.startDate || ed.endDate) && <p className="tabular-nums"><strong className="text-stone-800 dark:text-stone-200">{ed.startDate && ed.endDate ? 'Dates:' : ed.startDate ? 'Start:' : 'End:'}</strong> {ed.startDate && ed.endDate ? `${ed.startDate} to ${ed.endDate}` : ed.startDate || ed.endDate}</p>}
        {cards?.showVenue !== false && ed.venue && <p><strong className="text-stone-800 dark:text-stone-200">Venue:</strong> {ed.venue}</p>}
        {cards?.showPurse !== false && ed.prizeMoneyTotal && <p className="tabular-nums"><strong className="text-stone-800 dark:text-stone-200">Purse:</strong> {ed.prizeMoneyTotal}</p>}
      </div>
    </div>
    <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-400">
      <span>View Edition Guide</span>
      <span>&rarr;</span>
    </div>
  </Link>
);
