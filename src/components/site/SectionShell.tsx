/**
 * SS-DEV-03B — the shared homepage section container.
 *
 * Replaces the `<section>` element each homepage section type used to write by
 * hand. With no container configuration it emits exactly the markup those
 * sections emitted before: the same `data-section`, the same single `aria-label`
 * or `aria-labelledby`, the same `className` (or none at all), in the same
 * attribute order. Container configuration adds `data-*` attributes whose
 * values come from validated enums and are matched by SectionShell.module.css.
 *
 * No class name, length, colour or style string is ever composed from stored
 * configuration, so a section's appearance cannot carry arbitrary CSS.
 */

import React from 'react';
import type { SectionContainer } from '../../lib/siteExperience/types';
import styles from './SectionShell.module.css';

/** True when a container object actually asks for something. `{}` is treated as absent. */
export const hasContainer = (c?: SectionContainer): boolean => !!c && Object.keys(c).length > 0;

/**
 * Spacing attributes for a section that renders its own element and therefore
 * cannot use the shell — currently only the intro banner, whose frame belongs
 * to IntroAppearance. Returns an empty object when no spacing is configured,
 * so the element's markup is unchanged.
 */
export function spacingProps(c?: SectionContainer): { className?: string; 'data-space-above'?: string; 'data-space-below'?: string } {
  if (!c || (!c.spaceAbove && !c.spaceBelow)) return {};
  return {
    className: styles.spacing,
    ...(c.spaceAbove ? { 'data-space-above': c.spaceAbove } : {}),
    ...(c.spaceBelow ? { 'data-space-below': c.spaceBelow } : {}),
  };
}

export function SectionShell({ id, container, label, labelledBy, className, children }: {
  id: string;
  container?: SectionContainer;
  /** Exactly one of label / labelledBy, matching what the section emitted before. */
  label?: string;
  labelledBy?: string;
  /** The section's own existing classes, kept verbatim. */
  className?: string;
  children: React.ReactNode;
}) {
  const c = container;
  const active = hasContainer(c);
  const classes = [active ? styles.shell : null, className].filter(Boolean).join(' ');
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
    >
      {children}
    </section>
  );
}
