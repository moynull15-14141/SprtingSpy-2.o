/**
 * SportingSpy Metadata Row
 * Enforces Zero-Pill discipline: unboxed clean text with subtle typographic separators.
 *
 * SS-DEV-04X-P01: the colours are the semantic ink tokens rather than fixed
 * stone values, so a row inside a card or a section that paints its own surface
 * resolves against that surface. On the page surface the tokens hold the
 * colours this component used before.
 */

import React from 'react';

interface MetadataItem {
  label?: string;
  value: React.ReactNode;
  isEmphasized?: boolean;
}

interface MetadataRowProps {
  items: (MetadataItem | string | number | null | undefined)[];
  separator?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'base';
}

export const MetadataRow: React.FC<MetadataRowProps> = ({
  items,
  separator = '·',
  className = '',
  size = 'xs',
}) => {
  const filteredItems = items.filter(
    (item): item is MetadataItem | string | number => item !== null && item !== undefined && item !== ''
  );

  const sizeClasses = {
    xs: 'text-xs',
    sm: 'text-sm',
    base: 'text-base',
  };

  return (
    <div
      className={`flex items-center flex-wrap gap-x-2 gap-y-1 font-medium text-ink-muted ${sizeClasses[size]} ${className}`}
    >
      {filteredItems.map((item, index) => {
        const isObject = typeof item === 'object';
        const label = isObject ? item.label : undefined;
        const value = isObject ? item.value : item;
        const isEmphasized = isObject ? item.isEmphasized : false;

        return (
          <React.Fragment key={index}>
            <span
              className={`inline-flex items-center gap-1 ${
                isEmphasized ? 'text-accent font-semibold' : ''
              }`}
            >
              {label && <span className="text-ink-muted font-normal">{label}:</span>}
              <span className="tabular-nums">{value}</span>
            </span>
            {index < filteredItems.length - 1 && (
              <span className="text-line-strong select-none" aria-hidden="true">
                {separator}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
