/**
 * SS-DEV-03B/03D — the shared homepage section container.
 *
 * Replaces the `<section>` element each homepage section type used to write by
 * hand. With no container configuration it emits exactly the markup those
 * sections emitted before: the same `data-section`, the same single `aria-label`
 * or `aria-labelledby`, the same `className` (or none at all), in the same
 * attribute order. Container configuration adds `data-*` attributes whose
 * values come from validated enums and are matched by SectionShell.module.css,
 * plus — for an image background — a picture layer, a scrim and a gradient.
 *
 * No class name, length, colour or style string is ever composed from stored
 * configuration, so a section's appearance cannot carry arbitrary CSS.
 */

import React from 'react';
import type { SectionContainer, SectionMobile, SectionResponsive } from '../../lib/siteExperience/types';
import { readableInk, LIGHT_INK } from '../../lib/siteExperience/contrast';
import type { MediaAsset } from '../../lib/media';
import { ResponsiveImage } from '../editorial/ResponsiveImage';
import styles from './SectionShell.module.css';

/** True when a container object actually asks for something. `{}` is treated as absent. */
export const hasContainer = (c?: SectionContainer): boolean => !!c && Object.keys(c).length > 0;
/** True when a mobile override object actually asks for something. */
export const hasMobile = (m?: SectionMobile): boolean => !!m && Object.keys(m).length > 0;

/**
 * Spacing attributes for a section that renders its own element and therefore
 * cannot use the shell — currently only the intro banner, whose frame belongs
 * to IntroAppearance. Returns an empty object when nothing is configured, so
 * the element's markup is unchanged.
 */
export function spacingProps(c?: SectionContainer, m?: SectionMobile, t?: SectionResponsive): Record<string, string | undefined> {
  const wants = (c && (c.spaceAbove || c.spaceBelow)) || (m && (m.spaceAbove || m.spaceBelow || m.hidden))
    || (t && (t.spaceAbove || t.spaceBelow || t.hidden));
  if (!wants) return {};
  return {
    className: styles.spacing,
    ...(c?.spaceAbove ? { 'data-space-above': c.spaceAbove } : {}),
    ...(c?.spaceBelow ? { 'data-space-below': c.spaceBelow } : {}),
    ...(m?.spaceAbove ? { 'data-mobile-space-above': m.spaceAbove } : {}),
    ...(m?.spaceBelow ? { 'data-mobile-space-below': m.spaceBelow } : {}),
    ...(m?.hidden ? { 'data-mobile-hidden': 'true' } : {}),
    ...(t?.spaceAbove ? { 'data-tablet-space-above': t.spaceAbove } : {}),
    ...(t?.spaceBelow ? { 'data-tablet-space-below': t.spaceBelow } : {}),
    ...(t?.hidden ? { 'data-tablet-hidden': 'true' } : {}),
  };
}

/** The numeric background controls, as typed CSS custom properties. Clamped by the validator. */
function backgroundVariables(c?: SectionContainer, m?: SectionMobile, t?: SectionResponsive): React.CSSProperties | undefined {
  const bg = c?.background ?? ({} as NonNullable<SectionContainer['background']>);
  const vars: Record<string, string> = {};
  if (bg.focalX !== undefined) vars['--focal-x'] = `${bg.focalX}%`;
  if (bg.focalY !== undefined) vars['--focal-y'] = `${bg.focalY}%`;
  if (bg.overlay !== undefined) vars['--scrim'] = String(bg.overlay / 100);
  if (bg.zoom !== undefined) vars['--zoom'] = String(bg.zoom / 100);
  if (m?.focalX !== undefined) vars['--mobile-focal-x'] = `${m.focalX}%`;
  if (m?.focalY !== undefined) vars['--mobile-focal-y'] = `${m.focalY}%`;
  if (t?.focalX !== undefined) vars['--tablet-focal-x'] = `${t.focalX}%`;
  if (t?.focalY !== undefined) vars['--tablet-focal-y'] = `${t.focalY}%`;
  /*
   * SS-DEV-04X-P01 — validated colours reach the page only here, as the value
   * of a custom property. The validator has already proved each is exactly
   * `#` + six hex digits, so nothing can close the declaration or open
   * another; and because no class name or selector is ever composed from
   * configuration, a colour cannot reach anything but the property it names.
   */
  if (bg.surfaceColor) vars['--ss-surface-custom'] = bg.surfaceColor;
  if (bg.opacity !== undefined) vars['--ss-surface-opacity'] = String(bg.opacity / 100);
  if (bg.gradientFrom) vars['--ss-gradient-from'] = bg.gradientFrom;
  if (bg.gradientTo) vars['--ss-gradient-to'] = bg.gradientTo;
  if (bg.gradientOpacity !== undefined) vars['--ss-gradient-opacity'] = String(bg.gradientOpacity / 100);
  if (c?.borderColor) vars['--ss-border-custom'] = c.borderColor;
  if (c?.borderWidth !== undefined) vars['--ss-border-width'] = `${c.borderWidth}px`;
  return Object.keys(vars).length ? (vars as React.CSSProperties) : undefined;
}

export function SectionShell({ id, container, tablet, mobile, background, label, labelledBy, className, children }: {
  id: string;
  container?: SectionContainer;
  /** SS-DEV-04X-P02: overrides for 640–1023px, in a media query of their own. */
  tablet?: SectionResponsive;
  mobile?: SectionMobile;
  /**
   * The resolved background image. Null or undefined when none is configured,
   * or when the configured one is missing or copyright-restricted — the
   * section then renders its surface role and gradient and nothing is broken.
   */
  background?: MediaAsset | null;
  /** Exactly one of label / labelledBy, matching what the section emitted before. */
  label?: string;
  labelledBy?: string;
  /** The section's own existing classes, kept verbatim. */
  className?: string;
  children: React.ReactNode;
}) {
  const c = container;
  const bg = c?.background;
  const active = hasContainer(c) || hasMobile(mobile) || hasMobile(tablet);
  const classes = [active ? styles.shell : null, className].filter(Boolean).join(' ');
  const image = bg?.kind === 'image' ? background ?? null : null;
  return (
    <section
      data-section={id}
      aria-label={label}
      aria-labelledby={labelledBy}
      className={classes || undefined}
      data-width={c?.width}
      data-align={c?.align}
      data-space-above={c?.spaceAbove}
      data-space-below={c?.spaceBelow}
      data-padding={c?.padding}
      data-border={c?.border}
      data-radius={c?.radius}
      data-shadow={c?.shadow}
      data-bg={bg?.kind}
      data-gradient={bg?.gradient}
      data-bg-custom={bg?.surfaceColor ? 'true' : undefined}
      data-bg-opacity={bg?.opacity !== undefined ? 'set' : undefined}
      data-surface-tone={bg?.surfaceColor ? (readableInk(bg.surfaceColor) === LIGHT_INK ? 'dark' : 'light') : undefined}
      data-gradient-direction={bg?.gradientDirection}
      data-border-custom={c?.borderColor ? 'true' : undefined}
      data-measure={c?.measure}
      data-tablet-width={tablet?.width}
      data-tablet-padding={tablet?.padding}
      data-tablet-space-above={tablet?.spaceAbove}
      data-tablet-space-below={tablet?.spaceBelow}
      data-tablet-align={tablet?.align}
      data-tablet-focal={tablet?.focalX !== undefined || tablet?.focalY !== undefined ? 'true' : undefined}
      data-tablet-hidden={tablet?.hidden ? 'true' : undefined}
      data-mobile-width={mobile?.width}
      data-mobile-padding={mobile?.padding}
      data-mobile-space-above={mobile?.spaceAbove}
      data-mobile-space-below={mobile?.spaceBelow}
      data-mobile-align={mobile?.align}
      data-mobile-focal={mobile?.focalX !== undefined || mobile?.focalY !== undefined ? 'true' : undefined}
      data-mobile-hidden={mobile?.hidden ? 'true' : undefined}
      style={backgroundVariables(c, mobile, tablet)}
    >
      {image && (
        <div className={styles.background} aria-hidden="true">
          <ResponsiveImage asset={image} alt="" sizes={c?.width === 'full' ? '100vw' : '(max-width: 1536px) 100vw, 1536px'} className={styles.image} />
        </div>
      )}
      {image && <div className={styles.scrim} aria-hidden="true" />}
      {bg?.gradient && bg.gradient !== 'none' && <div className={styles.gradient} aria-hidden="true" />}
      {children}
    </section>
  );
}
