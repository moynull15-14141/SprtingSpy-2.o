/**
 * SS-DEV-03D — the item grid inside a homepage section.
 *
 * Wraps the grid `<div>` each section already wrote. With no grid or mobile
 * configuration it emits exactly that div, with exactly its original classes
 * and no attributes — so an unconfigured homepage renders byte-identically.
 * Configuration adds a class and `data-*` attributes matched by
 * ItemGrid.module.css; no class name is ever composed from stored values.
 */

import React from 'react';
import type { SectionGrid, SectionMobile, SectionResponsive } from '../../lib/siteExperience/types';
import styles from './ItemGrid.module.css';

export const hasGrid = (grid?: SectionGrid, mobile?: SectionMobile, tablet?: SectionResponsive): boolean =>
  !!(grid && (grid.columns !== undefined || grid.gap !== undefined))
  || !!(mobile && (mobile.columns !== undefined || mobile.gap !== undefined))
  || !!(tablet && (tablet.columns !== undefined || tablet.gap !== undefined));

export function ItemGrid({ base, grid, tablet, mobile, children }: {
  /** The section's own Tailwind grid classes, kept verbatim. */
  base: string;
  grid?: SectionGrid;
  tablet?: SectionResponsive;
  mobile?: SectionMobile;
  children: React.ReactNode;
}) {
  const active = hasGrid(grid, mobile, tablet);
  return (
    <div
      className={active ? `${base} ${styles.grid}` : base}
      data-columns={grid?.columns}
      data-gap={grid?.gap}
      data-tablet-columns={tablet?.columns}
      data-tablet-gap={tablet?.gap}
      data-mobile-columns={mobile?.columns}
      data-mobile-gap={mobile?.gap}
    >
      {children}
    </div>
  );
}
