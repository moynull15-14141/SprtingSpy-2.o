/**
 * SS-DEV-04X-P02 §5 — the header's appearance, as attributes and variables.
 *
 * Pure: no React, no DOM, no styling import, so the contract suites can read
 * it without a browser. The same shape as the section design engine — a closed
 * vocabulary becomes a `data-*` attribute that a CSS-Module rule matches, and
 * a validated colour becomes a custom property. **No class name is ever
 * composed from stored configuration**, and an absent field emits nothing, so
 * a navigation document saved before these fields renders the Signature
 * Editorial masthead byte for byte.
 */

import type { FooterAppearance, HeaderAppearance } from './types';

export const hasHeaderAppearance = (a?: HeaderAppearance | null): boolean => !!a && Object.keys(a).length > 0;

/** `undefined` entries are dropped by React, so an unset control emits nothing. */
export function headerAttributes(a?: HeaderAppearance | null): Record<string, string | undefined> {
  if (!a) return {};
  const m = a.mobile ?? {};
  return {
    'data-header-surface': a.surface,
    'data-header-ink': a.textColor ? 'custom' : undefined,
    'data-header-accent': a.accentColor ? 'custom' : undefined,
    'data-header-border': a.borderColor ? 'custom' : undefined,
    'data-header-height': a.height,
    'data-header-padding': a.padding,
    'data-brand-size': a.brandSize,
    'data-nav-size': a.navSize,
    'data-nav-spacing': a.navSpacing,
    'data-nav-weight': a.navWeight,
    'data-nav-case': a.navCase,
    'data-nav-active-style': a.activeStyle,
    'data-nav-hover-style': a.hoverStyle,
    'data-header-divider': a.divider,
    'data-dropdown-surface': a.dropdownSurface,
    'data-dropdown-ink': a.dropdownTextColor ? 'custom' : undefined,
    'data-dropdown-custom': a.dropdownSurfaceColor ? 'set' : undefined,
    'data-mobile-height': m.height,
    'data-mobile-padding': m.padding,
    'data-mobile-brand-size': m.brandSize,
    'data-mobile-nav-size': m.navSize,
    'data-mobile-nav-spacing': m.navSpacing,
  };
}

/** The custom properties the module rules read for validated colours. */
export function headerVariables(a?: HeaderAppearance | null): Record<string, string> {
  if (!a) return {};
  const out: Record<string, string> = {};
  if (a.surfaceColor) out['--ss-header-surface-custom'] = a.surfaceColor;
  if (a.textColor) out['--ss-header-ink-custom'] = a.textColor;
  if (a.accentColor) out['--ss-header-accent-custom'] = a.accentColor;
  if (a.borderColor) out['--ss-header-border-custom'] = a.borderColor;
  if (a.dropdownSurfaceColor) out['--ss-dropdown-surface-custom'] = a.dropdownSurfaceColor;
  if (a.dropdownTextColor) out['--ss-dropdown-ink-custom'] = a.dropdownTextColor;
  return out;
}

/** The announcement bar sits outside the header, so it carries its own pair. */
export function announcementVariables(a?: HeaderAppearance | null): Record<string, string> {
  if (!a) return {};
  const out: Record<string, string> = {};
  if (a.announcementSurfaceColor) out['--ss-announce-surface'] = a.announcementSurfaceColor;
  if (a.announcementTextColor) out['--ss-announce-ink'] = a.announcementTextColor;
  return out;
}

/* ── SS-DEV-04X-P02 §6: the footer, by the same contract ─────────────────── */

export const hasFooterAppearance = (a?: FooterAppearance | null): boolean => !!a && Object.keys(a).length > 0;

export function footerAttributes(a?: FooterAppearance | null): Record<string, string | undefined> {
  if (!a) return {};
  const m = a.mobile ?? {};
  return {
    'data-footer-surface': a.surface,
    'data-footer-custom': a.surfaceColor ? 'set' : undefined,
    'data-footer-ink': a.textColor ? 'custom' : undefined,
    'data-footer-accent': a.accentColor ? 'custom' : undefined,
    'data-footer-border': a.borderColor ? 'custom' : undefined,
    'data-footer-columns': a.columns === undefined ? undefined : String(a.columns),
    'data-footer-gap': a.gap,
    'data-footer-padding': a.padding,
    'data-footer-divider': a.divider,
    'data-footer-heading-size': a.headingSize,
    'data-footer-heading-weight': a.headingWeight,
    'data-footer-link-size': a.linkSize,
    'data-footer-link-spacing': a.linkSpacing,
    'data-footer-brand-size': a.brandSize,
    'data-footer-tagline-size': a.taglineSize,
    'data-social-size': a.socialSize,
    'data-social-style': a.socialStyle,
    'data-mobile-columns': m.columns === undefined ? undefined : String(m.columns),
    'data-mobile-gap': m.gap,
    'data-mobile-align': m.align,
  };
}

export function footerVariables(a?: FooterAppearance | null): Record<string, string> {
  if (!a) return {};
  const out: Record<string, string> = {};
  if (a.surfaceColor) out['--ss-footer-surface-custom'] = a.surfaceColor;
  if (a.textColor) out['--ss-footer-ink-custom'] = a.textColor;
  if (a.accentColor) out['--ss-footer-accent-custom'] = a.accentColor;
  if (a.borderColor) out['--ss-footer-border-custom'] = a.borderColor;
  return out;
}
