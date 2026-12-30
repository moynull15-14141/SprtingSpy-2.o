/**
 * Site-wide announcements (PHASE F.1): active, in-window announcements from
 * the Site Experience, highest priority first (at most two, so the bar never
 * pushes the page down far). Breaking items are visually distinct.
 *
 * SS-DEV-04B presents the same data as the "In Focus" strip: a hairline band
 * aligned to the page's content column, an uppercase label, a thin accent
 * rule, then the text. Nothing about which announcements appear changed —
 * enablement, scheduling, priority and the two-item cap all still happen in
 * the resolver (server/services/public/siteLayout.ts), and the destination is
 * still the resolved article URL or the configured href. The only new input
 * is the optional per-item `label`, which falls back to the wording each
 * variant already used ("Breaking" for breaking, nothing for info), so a
 * document saved before SS-DEV-04B reads exactly as it did.
 *
 * A breaking item is now marked by a rose label rather than a full-width rose
 * band: at the top of an editorial page the band read as an error state and
 * fought the masthead for attention.
 */
import React from 'react';
import type { ResolvedAnnouncement } from '../../../server/services/public/siteLayout';
import type { HeaderAppearance } from '../../lib/siteExperience/types';
import { announcementVariables } from '../../lib/siteExperience/headerAppearance';
import { SiteLink } from './SiteLink';

/**
 * SS-DEV-04X-P02 §5: the bar can take a surface and a text colour from the
 * header document. Both are optional validated colours; with neither set the
 * bar renders exactly as before, and nothing about WHICH announcements appear
 * is touched — enablement, scheduling, priority and the two-item cap all still
 * happen in the resolver.
 */
export function AnnouncementBar({ items, appearance }: { items: ResolvedAnnouncement[]; appearance?: HeaderAppearance }) {
  if (!items.length) return null;
  const vars = announcementVariables(appearance);
  const custom = Object.keys(vars).length > 0;
  return (
    <div role="region" aria-label="Announcements" data-announce={custom ? 'custom' : undefined}
      style={custom ? (vars as React.CSSProperties) : undefined}
      className="site-announcements border-b border-line">
      {items.slice(0, 2).map((a, index) => {
        const breaking = a.variant === 'breaking';
        // Author-set label first; otherwise the wording this variant has
        // always shown. `info` keeps showing none, as before.
        const label = a.label?.trim() || (breaking ? 'Breaking' : '');
        const body = (
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            {label && (
              <span
                className={`shrink-0 text-[0.6875rem] font-bold uppercase leading-5 tracking-eyebrow ${breaking ? 'text-rose-700 dark:text-rose-400' : 'text-accent'}`}
              >
                {label}
              </span>
            )}
            <span className="min-w-0 text-ink-soft">{a.text}</span>
            {a.href && (
              <span aria-hidden="true" className="shrink-0 text-accent">
                &rarr;
              </span>
            )}
          </span>
        );
        return (
          <div
            key={a.id}
            data-announcement={a.id}
            data-announcement-variant={a.variant}
            /* The second item sits under its own hairline so two stacked
               announcements stay legible without a second background. */
            className={`mx-auto w-full max-w-[98rem] px-4 py-2.5 text-[0.8125rem] font-medium sm:px-6 lg:px-8 ${index > 0 ? 'border-t border-line' : ''}`}
          >
            {a.href ? (
              <SiteLink
                href={a.href}
                className="flex min-w-0 rounded hover:underline hover:decoration-line-strong hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                {body}
              </SiteLink>
            ) : (
              body
            )}
          </div>
        );
      })}
    </div>
  );
}
