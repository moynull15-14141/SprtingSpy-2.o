/**
 * SS-DEV-03C — the built-in header values each homepage section type used to
 * hardcode in the renderer. They are the defaults the shared header falls back
 * to, so a section with no `header` configuration renders exactly as before.
 */
import type { CtaLink, HomeSection, SectionHeaderConfig } from './types';

/** The view-all link featured events and the sports grid have always shown. */
export const DEFAULT_VIEW_ALL: Partial<Record<HomeSection['type'], CtaLink>> = {
  featuredEvents: { label: 'All Permanent Events', href: '/events/' },
  sportsGrid: { label: 'Full Sports Directory', href: '/sports/' },
  // SS-DEV-04D: the timeline's archive call to action, the same /events/ index.
  editionTimeline: { label: 'All Permanent Events', href: '/events/' },
};
/** The strapline the upcoming editions panel has always shown beside its heading. */
export const DEFAULT_DESCRIPTION: Partial<Record<HomeSection['type'], string>> = {
  upcomingEditions: 'Official tournament dates & session matrices',
  editionTimeline: 'Official tournament dates & session matrices',
};
/** The article lead-grid sidebar heading and its archive button label. */
export const DEFAULT_SIDEBAR_HEADING = 'Quick Editorial Reference';
export const DEFAULT_ARCHIVE_LABEL = 'Browse Full Editorial Archive';

/**
 * The view-all link to render. `undefined` in the configuration keeps the
 * section's built-in link; `null` hides it; a link replaces it. Returns null
 * when nothing should be rendered — no section ever gains a link it did not
 * already have unless an editor adds one.
 */
export function resolveViewAll(type: HomeSection['type'], header?: SectionHeaderConfig): CtaLink | null {
  if (!header || !Object.hasOwn(header, 'viewAll')) return DEFAULT_VIEW_ALL[type] ?? null;
  return header.viewAll ?? null;
}

/** The description to render: configured text, else the section's built-in strapline, else none. */
export function resolveDescription(type: HomeSection['type'], header?: SectionHeaderConfig): string {
  if (header && Object.hasOwn(header, 'description')) return header.description ?? '';
  return DEFAULT_DESCRIPTION[type] ?? '';
}
