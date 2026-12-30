/**
 * SS-DEV-04D — the Championship Event Timeline.
 *
 * A calendar of Event Editions, rendered entirely on the server. The month
 * track is a list of ordinary links to the same homepage with a different,
 * validated month parameter, so navigation needs no JavaScript, no hydration
 * and no history manipulation; `rel="nofollow"` and the absence of any month
 * parameter from the canonical URL keep the combinations out of the index.
 *
 * Deliberately carries NO 'use client', for the same reason HomepageSection
 * does not: it is imported by the public server tree and by the CMS preview's
 * client tree, and a directive here would ship the whole section as JavaScript.
 */

import React from 'react';
import { TimelineEditionCard } from '../editorial/TimelineEditionCard';
import { SectionShell } from './SectionShell';
import { SectionHeader } from './SectionHeader';
import styles from './EditionTimeline.module.css';
import type { ResolvedSection } from '../../../server/services/public/siteLayout';
import { resolveDescription, resolveViewAll } from '../../lib/siteExperience/header';
import { monthHref, monthLabel } from '../../lib/siteExperience/timeline';

export type TimelineSection = Extract<ResolvedSection, { type: 'editionTimeline' }>;

export function EditionTimeline({ section, linkMonths = true }: {
  section: TimelineSection;
  /**
   * False inside the CMS visual preview: the month track renders as inert
   * labels there, so a click can neither leave the console nor discard the
   * editor's unsaved work. The month shown is still whatever the preview
   * resolved, so the presentation is the public one in every other respect.
   */
  linkMonths?: boolean;
}) {
  const s = section.section;
  const current = monthLabel(section.month);
  const first = section.months[0]?.month;
  const last = section.months[section.months.length - 1]?.month;
  // Prev and next move one month at a time and stay inside the rendered track,
  // so December to January is an ordinary step and needs no special case here.
  const prev = section.months.find((m, i) => section.months[i + 1]?.month === section.month)?.month;
  const next = section.months[section.months.findIndex((m) => m.month === section.month) + 1]?.month;

  const step = (month: string | undefined, label: string, arrow: string) => {
    if (!month || !linkMonths) return null;
    return (
      <a className={styles.step} href={monthHref(s.id, month)} rel="nofollow" aria-label={`${label}: ${monthLabel(month).long} ${monthLabel(month).year}`}>
        <span aria-hidden="true">{arrow}</span>
      </a>
    );
  };

  const monthItem = (entry: { month: string; count: number }) => {
    const label = monthLabel(entry.month);
    const selected = entry.month === section.month;
    const attrs = {
      className: styles.month,
      ...(selected ? { 'data-selected': '', 'aria-current': 'true' as const } : {}),
      ...(entry.count === 0 ? { 'data-empty': '' } : {}),
    };
    const inner = (
      <>
        <span>{label.short}</span>
        <span className={styles.year}>{label.year}</span>
        {entry.count > 0 && <span className={styles.dot} aria-hidden="true" />}
        <span className="sr-only">
          {`${label.long} ${label.year}: ${entry.count === 0 ? 'no championships' : `${entry.count} championship${entry.count === 1 ? '' : 's'}`}`}
        </span>
      </>
    );
    // A plain anchor, so the keyboard reaches it and the browser navigates it
    // without a single line of script. In the preview it is a span instead.
    return linkMonths
      ? <a key={entry.month} {...attrs} href={monthHref(s.id, entry.month)} rel="nofollow">{inner}</a>
      : <span key={entry.month} {...attrs}>{inner}</span>;
  };

  return (
    <SectionShell id={s.id} container={s.container} tablet={s.tablet} mobile={s.mobile} background={section.background} labelledBy={`${s.id}-heading`}>
      <SectionHeader id={s.id} eyebrow={s.eyebrow} title={s.title} config={s.header}
        description={resolveDescription(s.type, s.header)} link={resolveViewAll(s.type, s.header)} />
      <nav className={styles.track} aria-label={`${s.title || 'Championship'} months, ${monthLabel(first ?? section.month).long} ${monthLabel(first ?? section.month).year} to ${monthLabel(last ?? section.month).long} ${monthLabel(last ?? section.month).year}`}>
        {step(prev, 'Previous month', '\u2190')}
        {section.months.map(monthItem)}
        {step(next, 'Next month', '\u2192')}
      </nav>
      <p className={styles.caption}>{`${current.long} ${current.year}`}</p>
      {section.editions.length > 0 ? (
        <div className={styles.grid}>
          {section.editions.map((ed) => <TimelineEditionCard key={ed.id} edition={ed} cards={s.cards} responsive={s.tablet || s.mobile ? { tablet: s.tablet, mobile: s.mobile } : undefined} />)}
        </div>
      ) : (
        <p className={styles.empty}>
          {section.emptyMessage ?? `No championships are scheduled for ${current.long} ${current.year}. Use the month track above to look ahead.`}
        </p>
      )}
    </SectionShell>
  );
}
