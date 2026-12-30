/**
 * SportingSpy Permanent Event Card
 * Represents an iconic sporting event (French Open, The Masters, Monaco GP).
 * Links to permanent event hub and latest active edition. Server-rendered.
 */

import React from 'react';
import Link from 'next/link';
import type { EventSummary } from '../../../server/services/public/content';
import { ResponsiveImage } from './ResponsiveImage';
import styles from './EventCard.module.css';
import { cardAppearance } from './cardAppearance';
import { eventPath } from '../../lib/paths';
import type { SectionCards } from '../../lib/siteExperience/types';
import type { MediaAsset } from '../../lib/media';

interface EventCardProps {
  /**
   * SS-DEV-04E: the homepage passes an event whose eligible Media Library
   * asset the resolver has already attached. Every other route passes the
   * plain summary, where `image` is simply absent.
   */
  event: EventSummary & { image?: MediaAsset | null };
  className?: string;
  /** SS-DEV-03D: optional appearance from the owning section. Absent = shown. */
  cards?: SectionCards;
}

export const EventCard: React.FC<EventCardProps> = ({ event, className = '', cards }) => {
  const href = eventPath(event.sportSlug, event.slug);
  const showDescription = cards?.showDescription !== false;
  const showVenue = cards?.showVenue !== false;
  /* SS-DEV-04X-P01: metadata layout. Absent means `auto`, the responsive
     default fixed in this batch — inline while the card is wide enough, and
     stacked once it is not. Labels are shown unless switched off. */
  const metaLayout = cards?.metaLayout ?? 'auto';
  const showMetaLabels = cards?.showMetaLabels !== false;
  /* SS-DEV-04X-P01: shared surface, geometry and typography. Empty when the
     section configures none of them, so existing markup is unchanged. */
  const a = cardAppearance(cards);

  /*
   * SS-DEV-04E — the premium overlay presentation. Opt-in: reached only when
   * the owning homepage section stores `cards.variant: 'overlay'`. With no
   * configuration, or `classic`, the bordered panel below renders exactly the
   * markup it always has, which is what keeps `/events/`, the sport hubs and
   * the event pages untouched.
   *
   * One link, not three: the card itself is the event's canonical destination,
   * because an anchor cannot nest another anchor. The current edition is still
   * named, as a badge rather than a second link.
   */
  if (cards?.variant === 'overlay') {
    const image = cards?.showImage === false ? null : event.image ?? null;
    const meta = [showVenue ? event.defaultVenue : null, event.defaultLocation, event.frequency].filter(Boolean) as string[];
    return (
      <Link
        href={href}
        data-card="event"
        data-variant="overlay"
        data-content-type="event"
        data-content-id={event.id}
        className={`${styles.card} ${className} ${a.className}`.trim()}
        data-aspect={cards?.aspect && cards.aspect !== 'auto' ? cards.aspect : undefined}
        {...a.attrs}
        style={a.style}
      >
        <div className={styles.frame}>
          {image
            ? <ResponsiveImage asset={image} alt={image.alt || event.name} sizes="(min-width: 1280px) 320px, (min-width: 768px) 45vw, 92vw" />
            : <div className={styles.plate} aria-hidden="true"><span className={styles.plateText}>{event.sportName}</span></div>}
          <div className={styles.scrim} aria-hidden="true" />
        </div>
        <div className={styles.body}>
          <span className={styles.sport}>{event.sportName}</span>
          <h3 className={styles.title}>{event.name}</h3>
          {showDescription && event.description && <p className={styles.description}>{event.description}</p>}
          {(meta.length > 0 || event.currentEditionUrl) && (
            <p className={styles.meta}>
              {event.currentEditionUrl && <span className={styles.edition}>{event.currentEditionYear} Edition</span>}
              {meta.map((m) => <span key={m}>{m}</span>)}
            </p>
          )}
          <span className={styles.go}>Explore the event <span aria-hidden="true">&rarr;</span></span>
        </div>
      </Link>
    );
  }

  return (
    <div
      data-card="event"
      className={`group rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#121417] p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${className} ${a.className}`.trim()}
      {...a.attrs}
      style={a.style}
    >
      <div>
        <div className={`flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 mb-2 ${styles.classicKicker}`}>
          <span className="font-semibold text-amber-700 dark:text-amber-500 uppercase tracking-wider">{event.sportName}</span>
          {event.currentEditionUrl && <span className="tabular-nums font-mono text-[11px] bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded text-stone-700 dark:text-stone-300">{event.currentEditionYear} Edition</span>}
        </div>

        <h3 className="font-serif text-xl font-bold text-stone-900 dark:text-stone-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors cursor-pointer">
          <Link href={href} data-content-type="event" data-content-id={event.id}>{event.name}</Link>
        </h3>

        {showDescription && event.description && <p className="mt-2 text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">{event.description}</p>}

        {/* SS-DEV-04X-P01 (G05): the rows are described by EventCard.module.css,
            which gives each value a shrink floor and lets a row stack when the
            card is narrow. The Tailwind colour utilities are unchanged. */}
        <div
          className={`mt-4 pt-3 border-t border-stone-100 dark:border-stone-800/80 space-y-1 text-xs text-stone-600 dark:text-stone-400 ${styles.metaList}`}
          data-meta-layout={metaLayout}
        >
          {showVenue && event.defaultVenue && <div className={styles.metaRow}>
            {showMetaLabels && <span className={`text-stone-500 dark:text-stone-400 ${styles.metaLabel}`}>Permanent Venue:</span>}
            <span className={`font-medium text-stone-800 dark:text-stone-200 ${styles.metaValue}`}>{event.defaultVenue}</span>
          </div>}
          {event.defaultLocation && <div className={styles.metaRow}>
            {showMetaLabels && <span className={`text-stone-500 dark:text-stone-400 ${styles.metaLabel}`}>Location:</span>}
            <span className={`font-medium text-stone-800 dark:text-stone-200 ${styles.metaValue}`}>{event.defaultLocation}</span>
          </div>}
          {event.frequency && <div className={styles.metaRow}>
            {showMetaLabels && <span className={`text-stone-500 dark:text-stone-400 ${styles.metaLabel}`}>Cadence:</span>}
            <span className={`font-medium text-stone-800 dark:text-stone-200 ${styles.metaValue}`}>{event.frequency}</span>
          </div>}
        </div>
      </div>

      <div className={`mt-5 pt-3 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between gap-2 ${styles.classicFoot}`}>
        <Link
          href={href}
          data-content-type="event"
          data-content-id={event.id}
          className="text-xs font-semibold text-stone-700 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
        >
          Event History &rarr;
        </Link>

        {event.currentEditionUrl && (
          <Link href={event.currentEditionUrl} data-content-type="edition" className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer">
            {event.currentEditionYear} Guide &rarr;
          </Link>
        )}
      </div>
    </div>
  );
};
