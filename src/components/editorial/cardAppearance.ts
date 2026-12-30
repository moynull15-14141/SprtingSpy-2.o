/**
 * SS-DEV-04X-P01 — the shared card appearance contract.
 *
 * One helper, used by every card family (article, event, sport tile, edition
 * and timeline edition), so a card's surface, geometry, typography and
 * metadata layout are described in exactly one place and behave identically
 * wherever they are configured. This is an extension of the existing
 * `SectionCards` contract, not a second design system: the fields come from
 * the same validated schema, the applicability layer still decides which type
 * may carry which, and preset narrowing still applies before anything is
 * written.
 *
 * Two rules this file exists to enforce:
 *
 *   1. A card that paints its own surface must also re-point the foreground
 *      tokens for its subtree, so its text resolves against the surface it is
 *      actually on. That is what SS-DEV-04X.02 recorded as the nested-card
 *      failure (G02): patching descendants' `color` can never express this,
 *      because a card's children cannot know what their parent painted.
 *   2. A colour reaches the page only as the value of a custom property, and
 *      only after the validator has proved it is `#` + six hex digits.
 */

import type React from 'react';
import type { SectionCards, SectionResponsive } from '../../lib/siteExperience/types';
import styles from './CardAppearance.module.css';
import { readableInk, LIGHT_INK } from '../../lib/siteExperience/contrast';

export interface CardAppearance {
  /** Appended to the card's existing class list; empty when nothing is configured. */
  className: string;
  /** data-* attributes matched by CardAppearance.module.css. */
  attrs: Record<string, string | undefined>;
  /** Custom properties for the validated colours. Undefined when none are set. */
  style?: React.CSSProperties;
}

const EMPTY: CardAppearance = { className: '', attrs: {}, style: undefined };

/**
 * SS-DEV-04X-P02 — the breakpoint overrides a section passes down to its
 * cards. Each is applied in a media query of its own, so a tablet value never
 * reaches a phone and a phone value never reaches a tablet.
 */
export interface CardResponsive {
  tablet?: SectionResponsive;
  mobile?: SectionResponsive;
}
/** The responsive keys that reach a card. */
const RESPONSIVE_KEYS = ['cardPadding', 'cardGap', 'titleSize', 'bodySize', 'lineHeight', 'metaLayout', 'metaAlign'] as const;
const wantsResponsive = (r?: SectionResponsive) => !!r && RESPONSIVE_KEYS.some((k) => r[k] !== undefined);

/** Which keys make a card paint or re-point anything at all. */
const APPEARANCE_KEYS = [
  'surface', 'surfaceColor', 'textColor', 'padding', 'border', 'borderColor',
  'radius', 'shadow', 'gap', 'titleSize', 'titleWeight', 'bodySize', 'lineHeight',
  'metaLayout', 'metaAlign', 'showMetaLabels',
] as const;

/**
 * Builds the appearance for one card from its owning section's `cards` block.
 *
 * Returns `EMPTY` when nothing is configured, so a card with no appearance
 * configuration emits byte-identical markup: no extra class, no attribute and
 * no inline style. Every existing document therefore renders exactly as it did
 * before this batch.
 */
export function cardAppearance(cards?: SectionCards, responsive?: CardResponsive): CardAppearance {
  const t = responsive?.tablet;
  const m = responsive?.mobile;
  const configured = (!!cards && APPEARANCE_KEYS.some((k) => cards[k] !== undefined)) || wantsResponsive(t) || wantsResponsive(m);
  if (!configured) return EMPTY;
  if (!cards) cards = {};

  const vars: Record<string, string> = {};
  if (cards.surfaceColor) vars['--ss-card-surface'] = cards.surfaceColor;
  if (cards.textColor) vars['--ss-card-ink'] = cards.textColor;
  if (cards.borderColor) vars['--ss-card-border'] = cards.borderColor;
  /* SS-DEV-04X-P02 §9: where the card's crop keeps its subject. Each axis is
     independent, so setting one leaves the other centred, and a card whose
     focal point is the default emits nothing. */
  if (cards.focalX !== undefined) vars['--ss-card-focal-x'] = `${cards.focalX}%`;
  if (cards.focalY !== undefined) vars['--ss-card-focal-y'] = `${cards.focalY}%`;

  return {
    className: styles.card,
    attrs: {
      'data-card-surface': cards.surfaceColor ? 'custom' : cards.surface,
      /* SS-DEV-04X-P01: a custom card colour classifies itself, so its text is
         readable with nothing else configured. */
      'data-card-tone': cards.surfaceColor ? (readableInk(cards.surfaceColor) === LIGHT_INK ? 'dark' : 'light') : undefined,
      'data-card-ink': cards.textColor ? 'custom' : undefined,
      'data-card-focal': cards.focalX !== undefined || cards.focalY !== undefined ? 'set' : undefined,
      'data-card-padding': cards.padding,
      'data-card-border': cards.borderColor ? 'custom' : cards.border,
      'data-card-radius': cards.radius,
      'data-card-shadow': cards.shadow,
      'data-card-gap': cards.gap,
      'data-title-size': cards.titleSize,
      'data-title-weight': cards.titleWeight,
      'data-body-size': cards.bodySize,
      'data-line-height': cards.lineHeight,
      'data-meta-layout': cards.metaLayout,
      'data-meta-align': cards.metaAlign,
      /* SS-DEV-04X-P02 — breakpoint overrides, matched inside media queries. */
      'data-tablet-card-padding': t?.cardPadding,
      'data-tablet-card-gap': t?.cardGap,
      'data-tablet-title-size': t?.titleSize,
      'data-tablet-body-size': t?.bodySize,
      'data-tablet-line-height': t?.lineHeight,
      'data-tablet-meta-layout': t?.metaLayout,
      'data-tablet-meta-align': t?.metaAlign,
      'data-mobile-card-padding': m?.cardPadding,
      'data-mobile-card-gap': m?.cardGap,
      'data-mobile-title-size': m?.titleSize,
      'data-mobile-body-size': m?.bodySize,
      'data-mobile-line-height': m?.lineHeight,
      'data-mobile-meta-layout': m?.metaLayout,
      'data-mobile-meta-align': m?.metaAlign,
    },
    style: Object.keys(vars).length ? (vars as React.CSSProperties) : undefined,
  };
}

/**
 * The metadata layout a card should use when its section has not chosen one.
 * `auto` is the responsive default fixed in this batch: inline while the card
 * is wide enough for a label and a value side by side, stacked once it is not.
 */
export const metaLayoutOf = (cards?: SectionCards): string => cards?.metaLayout ?? 'auto';

/** Whether metadata labels are shown. Absent means shown, as they always were. */
export const showMetaLabelsOf = (cards?: SectionCards): boolean => cards?.showMetaLabels !== false;

/** The shared class names a card's interior uses, so every family names them identically. */
export const cardParts = {
  title: styles.title,
  body: styles.body,
  meta: styles.meta,
  metaRow: styles.metaRow,
  metaLabel: styles.metaLabel,
  metaValue: styles.metaValue,
};
