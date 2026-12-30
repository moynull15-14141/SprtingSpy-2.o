/**
 * SS-DEV-03C — the shared homepage section header.
 *
 * Moved out of HomePage.tsx and given optional, validated configuration. With
 * no `header` configuration it emits exactly the markup the renderer wrote
 * before: the same wrapper classes, the same eyebrow span, the same
 * `<h2 id="{id}-heading">`, the same view-all link, and no extra class or
 * attribute. Configuration adds `data-*` attributes matched by
 * SectionHeader.module.css, plus the element hooks those rules target.
 *
 * Three shapes, matching what the homepage already had:
 *   standard — articles, featured events, sports grid
 *   panel    — upcoming editions, whose description sits beside the heading
 *   label    — featured, which shows a label and no heading
 */

import React from 'react';
import type { CtaLink, SectionHeaderConfig } from '../../lib/siteExperience/types';
import { SiteLink } from './SiteLink';
import styles from './SectionHeader.module.css';

export const eyebrowClass = 'text-xs uppercase tracking-wider font-bold text-amber-700 dark:text-amber-500';
export const titleClass = 'font-serif text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100';
const panelTitleClass = 'font-serif text-2xl font-bold text-stone-900 dark:text-stone-100';
const linkClass = 'text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer';
const descriptionClass = 'mt-2 text-sm text-stone-600 dark:text-stone-400';
const panelDescriptionClass = 'text-xs text-stone-600 dark:text-stone-400';
const standardWrapper = 'flex items-end justify-between mb-6 pb-2 border-b border-stone-200 dark:border-stone-800';
const panelWrapper = 'flex flex-col sm:flex-row sm:items-end justify-between mb-6 pb-2 border-b border-stone-200 dark:border-stone-800 gap-2';

export type HeaderVariant = 'standard' | 'panel' | 'label';

/** True when a header object actually asks for something. `{}` is treated as absent. */
export const hasHeader = (h?: SectionHeaderConfig): boolean => !!h && Object.keys(h).length > 0;

/**
 * The data-* attributes a configured header carries. `align` is emitted only
 * when it overrides the container: `inherit` deliberately emits nothing so the
 * container's alignment cascades.
 */
function headerAttributes(h?: SectionHeaderConfig) {
  if (!hasHeader(h)) return {};
  const align = h!.align === 'inherit' ? undefined : h!.align;
  return {
    'data-layout': h!.layout,
    'data-size': h!.size,
    'data-font': h!.font,
    'data-align': align,
    'data-text-role': h!.textRole,
    'data-accent-role': h!.accentRole,
    'data-divider': h!.divider === undefined ? undefined : h!.divider ? 'on' : 'off',
    /* SS-DEV-04X-P01: independent colour roles and typography. A role of
       `auto`, or an absent role, emits nothing, so the element keeps resolving
       from the surface it sits on — which is the readable default. */
    'data-heading-color': h!.headingHex ? 'custom' : h!.headingColor === 'auto' ? undefined : h!.headingColor,
    'data-eyebrow-color': h!.eyebrowHex ? 'custom' : h!.eyebrowColor === 'auto' ? undefined : h!.eyebrowColor,
    'data-description-color': h!.descriptionHex ? 'custom' : h!.descriptionColor === 'auto' ? undefined : h!.descriptionColor,
    'data-link-color': h!.linkHex ? 'custom' : h!.linkColor === 'auto' ? undefined : h!.linkColor,
    'data-weight': h!.weight,
    'data-line-height': h!.lineHeight,
    'data-measure': h!.measure,
  };
}

/**
 * SS-DEV-04X-P01 — the validated hex overrides, as custom properties.
 *
 * Each value has already been proved to be `#` + six hexadecimal digits by the
 * validator, and reaches the page only as a property value. No selector or
 * class name is composed from configuration.
 */
function headerVariables(h?: SectionHeaderConfig): React.CSSProperties | undefined {
  if (!hasHeader(h)) return undefined;
  const vars: Record<string, string> = {};
  if (h!.headingHex) vars['--ss-heading-custom'] = h!.headingHex;
  if (h!.eyebrowHex) vars['--ss-eyebrow-custom'] = h!.eyebrowHex;
  if (h!.descriptionHex) vars['--ss-description-custom'] = h!.descriptionHex;
  if (h!.linkHex) vars['--ss-link-custom'] = h!.linkHex;
  return Object.keys(vars).length ? (vars as React.CSSProperties) : undefined;
}

export function SectionHeader({ id, eyebrow, title, link, config, variant = 'standard', description = '' }: {
  id: string;
  eyebrow: string;
  title: string;
  link?: CtaLink | null;
  config?: SectionHeaderConfig;
  variant?: HeaderVariant;
  description?: string;
}) {
  const active = hasHeader(config);
  const attrs = { ...headerAttributes(config), style: headerVariables(config) };
  const showEyebrow = config?.showEyebrow !== false && !!eyebrow;
  const cx = (base: string, hook?: string) => (active && hook ? `${base} ${hook}` : base);
  /**
   * SS-DEV-04X-P01 — the four text elements always carry their module class,
   * configured or not, so the base colour rules in SectionHeader.module.css
   * resolve them from the tokens of whatever surface the section paints. On the
   * page surface those tokens hold exactly the colours the Tailwind utilities
   * held before (stone-900/100, amber-700/500, stone-600/400, amber-700/400),
   * so nothing changes visually; on an inverse or image band the heading,
   * eyebrow, description and view-all link become readable with no CMS
   * configuration at all, which the removed descendant patch rules used to do
   * by overwriting the colour of every element underneath.
   */
  const ink = (base: string, hook: string) => `${base} ${hook}`;
  // An inactive header must emit no class attribute at all on the inner group:
  // className="" is not the same markup as no attribute.
  const group = active ? styles.headGroup : undefined;

  const eyebrowEl = showEyebrow ? <span className={ink(eyebrowClass, styles.eyebrow)}>{eyebrow}</span> : null;
  const linkEl = link
    ? <SiteLink href={link.href} className={ink(linkClass, styles.link)}>{link.label} &rarr;</SiteLink>
    : null;

  if (variant === 'label') {
    // A featured section's label, unchanged when nothing else is configured.
    if (!active && !description && !link) {
      return eyebrow ? <p className={ink(`${eyebrowClass} mb-3`, styles.eyebrow)}>{eyebrow}</p> : null;
    }
    return (
      <div className={cx('flex items-end justify-between mb-3', styles.header)} {...attrs}>
        <div className={group}>
          {showEyebrow && <p className={ink(eyebrowClass, styles.eyebrow)}>{eyebrow}</p>}
          {description && <p className={ink(descriptionClass, styles.description)}>{description}</p>}
        </div>
        {linkEl}
      </div>
    );
  }

  if (variant === 'panel') {
    // Upcoming editions: the description sits beside the heading, as it always has.
    return (
      <div className={cx(panelWrapper, styles.header)} {...attrs}>
        <div className={group}>
          {eyebrowEl}
          <h2 id={`${id}-heading`} className={ink(panelTitleClass, styles.title)}>{title}</h2>
        </div>
        {description && <span className={ink(panelDescriptionClass, styles.description)}>{description}</span>}
        {linkEl}
      </div>
    );
  }

  return (
    <div className={cx(standardWrapper, styles.header)} {...attrs}>
      <div className={group}>
        {eyebrowEl}
        <h2 id={`${id}-heading`} className={ink(titleClass, styles.title)}>{title}</h2>
        {description && <p className={ink(descriptionClass, styles.description)}>{description}</p>}
      </div>
      {linkEl}
    </div>
  );
}
