/**
 * SS-DEV-04D — one Event Edition on the championship timeline.
 *
 * A separate component from UpcomingEditionCard, which carries no imagery at
 * all: the timeline is image-led by design, and widening the existing card
 * would change the upcoming-editions panel that is already live. Both read the
 * same `SectionCards` flags, so an editor configures them the same way.
 *
 * No 'use client': plain markup, so it renders in the public server tree and
 * in the CMS preview's client tree alike, and works with JavaScript disabled.
 */

import React from 'react';
import Link from 'next/link';
import { ResponsiveImage } from './ResponsiveImage';
import styles from './TimelineEditionCard.module.css';
import type { ResolvedSection } from '../../../server/services/public/siteLayout';
import type { SectionCards } from '../../lib/siteExperience/types';
import { cardAppearance, type CardResponsive } from './cardAppearance';
import { editionDateParts } from '../../lib/siteExperience/timeline';

export type TimelineEditionItem = Extract<ResolvedSection, { type: 'editionTimeline' }>['editions'][number];

export const TimelineEditionCard: React.FC<{ edition: TimelineEditionItem; cards?: SectionCards; responsive?: CardResponsive }> = ({ edition: ed, cards, responsive }) => {
  const dates = editionDateParts(ed.startDate, ed.endDate);
  const showImage = cards?.showImage !== false;
  /* SS-DEV-04X-P01: shared card appearance; empty when unconfigured. */
  const a = cardAppearance(cards, responsive);
  return (
    <Link href={ed.url} className={`${styles.card}${a.className ? ` ${a.className}` : ''}`}
      data-aspect={cards?.aspect && cards.aspect !== 'auto' ? cards.aspect : undefined} {...a.attrs} style={a.style}>
      {cards?.showDates !== false && dates && (
        <p className={styles.date}>
          <span className={styles.day}>{dates.day}</span>
          <span className={styles.range}>{dates.range}</span>
        </p>
      )}
      {showImage && (
        <div className={styles.frame}>
          {ed.image
            ? <ResponsiveImage asset={ed.image} alt={ed.image.alt || ed.title} sizes="(min-width: 1024px) 320px, 80vw" />
            : <div className={styles.plate} aria-hidden="true">{ed.sportName}</div>}
        </div>
      )}
      <div className={styles.body}>
        <span className={styles.sport}>{ed.sportName}</span>
        <h3 className={styles.title}>{ed.title}</h3>
        {cards?.showVenue !== false && (ed.venue || ed.location) && (
          <p className={styles.meta}>{[ed.venue, ed.location].filter(Boolean).join(' · ')}</p>
        )}
        {cards?.showPurse !== false && ed.prizeMoneyTotal && (
          <p className={`${styles.meta} ${styles.purse}`}><strong>Purse:</strong> {ed.prizeMoneyTotal}</p>
        )}
      </div>
    </Link>
  );
};
