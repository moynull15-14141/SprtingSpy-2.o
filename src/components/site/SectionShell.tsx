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
import type { SectionContainer, SectionMobile } from '../../lib/siteExperience/types';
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
export function spacingProps(c?: SectionContainer, m?: SectionMobile): Record<string, string | undefined> {
  const wants = (c && (c.spaceAbove || c.spaceBelow)) || (m && (m.spaceAbove || m.spaceBelow || m.hidden));
  if (!wants) return {};
  return {
    className: styles.spacing,
    ...(c?.spaceAbove ? { 'data-space-above': c.spaceAbove } : {}),
    ...(c?.spaceBelow ? { 'data-space-below': c.spaceBelow } : {}),
    ...(m?.spaceAbove ? { 'data-mobile-space-above': m.spaceAbove } : {}),
    ...(m?.spaceBelow ? { 'data-mobile-space-below': m.spaceBelow } : {}),
    ...(m?.hidden ? { 'data-mobile-hidden': 'true' } : {}),
  };
}

/** The numeric background controls, as typed CSS custom properties. Clamped by the validator. */
function backgroundVariables(c?: SectionContainer, m?: SectionMobile): React.CSSProperties | undefined {
  const bg = c?.background;
  if (!bg) return undefined;
  const vars: Record<string, string> = {};
  if (bg.focalX !== undefined) vars['--focal-x'] = `${bg.focalX}%`;
  if (bg.focalY !== undefined) vars['--focal-y'] = `${bg.focalY}%`;
  if (bg.overlay !== undefined) vars['--scrim'] = String(bg.overlay / 100);
  if (bg.zoom !== undefined) vars['--zoom'] = String(bg.zoom / 100);
  if (m?.focalX !== undefined) vars['--mobile-focal-x'] = `${m.focalX}%`;
  if (m?.focalY !== undefined) vars['--mobile-focal-y'] = `${m.focalY}%`;
  return Object.keys(vars).length ? (vars as React.CSSProperties) : undefined;
}

export function SectionShell({ id, container, mobile, background, label, labelledBy, className, children }: {
  id: string;
  container?: SectionContainer;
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
  const active = hasContainer(c) || hasMobile(mobile);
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
      data-mobile-padding={mobile?.padding}
      data-mobile-space-above={mobile?.spaceAbove}
      data-mobile-space-below={mobile?.spaceBelow}
      data-mobile-align={mobile?.align}
      data-mobile-focal={mobile?.focalX !== undefined || mobile?.focalY !== undefined ? 'true' : undefined}
      data-mobile-hidden={mobile?.hidden ? 'true' : undefined}
      style={backgroundVariables(c, mobile)}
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
