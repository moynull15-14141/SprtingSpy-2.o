/**
 * SportingSpy Sport Tile
 *
 * SS-DEV-03B: extracted from the `sportsGrid` arm of HomePage.tsx so that
 * later batches could give the tile configurable metadata without editing the
 * homepage renderer.
 *
 * SS-DEV-04E: refined to the approved Signature Editorial directory — a
 * hairline-ruled row rather than a boxed card. Every field, every link and
 * every `cards` visibility toggle is unchanged; only the dress is. The tile is
 * rendered by the homepage `sportsGrid` section and nowhere else, so this is
 * that section's presentation and not a sitewide card redesign.
 */

import React from 'react';
import Link from 'next/link';
import { SportIcon } from '../ui/SportIcon';
import styles from './SportTile.module.css';
import { cardAppearance, type CardResponsive } from './cardAppearance';
import type { ResolvedSection } from '../../../server/services/public/siteLayout';
import type { SectionCards } from '../../lib/siteExperience/types';

export type SportTileItem = Extract<ResolvedSection, { type: 'sportsGrid' }>['sports'][number];

/** SS-DEV-03D: metadata visibility from the owning section. Absent = shown. */
export const SportTile: React.FC<{ sport: SportTileItem; cards?: SectionCards; responsive?: CardResponsive }> = ({ sport: sp, cards, responsive }) => {
  /* SS-DEV-04X-P01: the shared card appearance. Absent configuration returns
     an empty appearance, so the tile's markup is unchanged. */
  const a = cardAppearance(cards, responsive);
  return (
  <Link href={`/${sp.slug}/`} className={`${styles.tile}${a.className ? ` ${a.className}` : ''}`} data-card="sport" {...a.attrs} style={a.style}>
    <div>
      <div className={styles.head}>
        <SportIcon slug={sp.slug} name={sp.name} icon={sp.icon} iconImage={sp.iconImage} size="lg" />
        {cards?.showEventCount !== false && <span className={styles.count}>{sp.eventCount} {sp.eventCount === 1 ? 'Event' : 'Events'}</span>}
      </div>
      <h3 className={styles.name}>{sp.name}</h3>
      {cards?.showTagline !== false && <p className={styles.tagline}>{sp.tagline}</p>}
    </div>
    <div className={styles.foot}>
      {cards?.showArticleCount !== false ? <span>{sp.articleCount} Articles</span> : <span />}
      <span className={styles.go}>Explore <span aria-hidden="true">&rarr;</span></span>
    </div>
  </Link>
  );
};
