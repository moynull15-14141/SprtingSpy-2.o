/**
 * SportingSpy Sport Tile
 *
 * SS-DEV-03B: extracted verbatim from the `sportsGrid` arm of HomePage.tsx.
 * The markup, classes and copy are unchanged — this is a move, not a redesign,
 * so that later batches can give the tile configurable metadata without
 * editing the homepage renderer.
 */

import React from 'react';
import Link from 'next/link';
import { SportIcon } from '../ui/SportIcon';
import type { ResolvedSection } from '../../../server/services/public/siteLayout';
import type { SectionCards } from '../../lib/siteExperience/types';

export type SportTileItem = Extract<ResolvedSection, { type: 'sportsGrid' }>['sports'][number];

/** SS-DEV-03D: metadata visibility from the owning section. Absent = shown. */
export const SportTile: React.FC<{ sport: SportTileItem; cards?: SectionCards }> = ({ sport: sp, cards }) => (
  <Link href={`/${sp.slug}/`} className="group p-5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121417] hover:border-amber-500/60 dark:hover:border-amber-500/60 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between">
    <div>
      <div className="flex items-center justify-between text-xs text-stone-500 mb-2 dark:text-stone-400">
        <SportIcon slug={sp.slug} name={sp.name} icon={sp.icon} iconImage={sp.iconImage} size="lg" />
        {cards?.showEventCount !== false && <span className="tabular-nums font-mono text-[11px]">{sp.eventCount} {sp.eventCount === 1 ? 'Event' : 'Events'}</span>}
      </div>
      <h3 className="font-serif text-lg font-bold text-stone-900 dark:text-stone-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">{sp.name}</h3>
      {cards?.showTagline !== false && <p className="mt-1.5 text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">{sp.tagline}</p>}
    </div>
    <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
      {cards?.showArticleCount !== false && <span>{sp.articleCount} Articles</span>}
      <span className="group-hover:translate-x-1 transition-transform text-amber-700 dark:text-amber-400 font-semibold">Explore &rarr;</span>
    </div>
  </Link>
);
